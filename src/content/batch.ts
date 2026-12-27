import { apiAdapterFor, assertAccountContext, verify, type Inventory } from '../chatgpt/api.ts';
import { removeRow } from '../chatgpt/dom.ts';
import { protectionCounts, type ProtectionReason } from '../cleanup/protections.ts';
import { formatList, lang, t, tn } from '../i18n.ts';
import {
  acquireLease, currentHolder, HEARTBEAT_MS, releaseLease, renewLease, withExclusiveBatchLock,
} from '../queue/lease.ts';
import { OperationQueue, type OpKind, type Operation, type QueueDeps } from '../queue/operationQueue.ts';
import { clearBatch, loadRestorePoint, sameRecord, saveBatch, type PersistedBatch, type RestorePoint } from '../queue/persistence.ts';
import { readKeyState, writeKey } from '../storage/local.ts';
import { loadProtected } from '../storage/protectedChats.ts';
import { maybeAskForReview, reviewDue } from '../review/reviewRequest.ts';
import { confirmDialog } from './dialog.ts';
import type { progressView } from './progress.ts';

export const CONSENT_KEY = 'privacyConsentVersion';
const CONSENT_VERSION = 1;

type ProgressView = ReturnType<typeof progressView>;
export type Picked = { id: string; title: string };

/** Lives as long as the page, not one opening: a batch outlives closing the panel. */
export interface BatchShared {
  /** Identifies this page as a batch owner, so two tabs cannot run the same work. */
  ownerId: string;
  /**
   * Guards the same page against itself. The lease stops a *different* tab, but closing and
   * reopening the panel reuses the owner id, so the lease would happily be re-taken and a
   * second worker would run over the first.
   */
  inFlight: boolean;
}

/** What the batch code needs from one opening of the panel. Nothing else of the UI. */
export interface BatchUi {
  /** The open panel: dialogs, progress and the report are drawn inside it. */
  el: HTMLElement;
  inventory(): Inventory | null;
  /** A settled conversation leaves the inventory. */
  dropConversation(id: string): void;
  selected: Set<string>;
  protectedBy(): ReadonlyMap<string, ProtectionReason>;
  manual(): ReadonlySet<string>;
  setManual(ids: Set<string>): void;
  /**
   * Shows a warning; `discard` adds the control that forgets the saved batch record, but only
   * that record as it was read (`record`): a record changed meanwhile is never deleted.
   */
  warn(text: string, discard?: { record: unknown }): void;
  /** Reads the recovery record again and shows what it holds now (offer, notice or nothing). */
  recheckRestore(): void;
  storageLost(): void;
  setCancelReview(cancel: (() => void) | null): void;
  /** A confirmation is open: the list and actions must not be used. */
  reviewStarted(): void;
  reviewEnded(): void;
  isReportOpen(): boolean;
  /** Hands the list area to a progress view for this batch; `ids` leave the selection. */
  openReport(kind: OpKind, ids: string[]): ProgressView;
  /** Recomputes protections and redraws the list. */
  refresh(): void;
  refreshSummary(): void;
}

/**
 * Consent, review, resume and the destructive queue for one opening of the panel. Every
 * safeguard of a batch lives here; the panel only decides what is selected and shown.
 */
export function batchController(shared: BatchShared, ui: BatchUi) {
  const { el } = ui;
  let reviewing = false;
  let queueView: { update: (ops: readonly Operation[]) => void } | null = null;
  const verificationDisclosure = t('verification_disclosure');

  async function ensureDataConsent(): Promise<'allowed' | 'declined' | 'blocked'> {
    const stored = await readKeyState<unknown>(CONSENT_KEY);
    if (!stored.ok) {
      ui.storageLost();
      return 'blocked';
    }
    if (stored.value === CONSENT_VERSION) return 'allowed';
    const allowed = await confirmDialog(el, {
      title: t('consent_title'),
      body: t('consent_body'),
      ok: t('consent_ok'),
      cancel: t('close'),
      danger: false,
    }, (cancel) => { ui.setCancelReview(cancel); });
    ui.setCancelReview(null);
    if (!allowed || !el.isConnected) return 'declined';
    if (!(await writeKey(CONSENT_KEY, CONSENT_VERSION))) {
      ui.storageLost();
      return 'blocked';
    }
    return 'allowed';
  }

  async function reviewConfirmation(o: {
    title: string;
    body: string;
    ok: string;
    danger: boolean;
    cancel?: string;
    items: string[];
  }): Promise<boolean> {
    if (reviewing || shared.inFlight || !el.isConnected) return false;
    reviewing = true;
    ui.reviewStarted();
    const answer = await confirmDialog(el, o, (cancel) => { ui.setCancelReview(cancel); });
    ui.setCancelReview(null);
    reviewing = false;
    ui.reviewEnded();
    return answer && el.isConnected;
  }

  /**
   * An interrupted batch is never resumed on its own — the user decides. Discarding only
   * forgets the record; it never undoes what already happened.
   */
  async function offerResume(b: PersistedBatch, record: unknown) {
    const left = b.ops.filter((o) => o.state !== 'done' && o.state !== 'failed').length;
    if (left === 0) {
      // Nothing left to do: forget it, unless another tab has written a different record since.
      await discardRecord(record);
      return;
    }
    const inventory = ui.inventory();
    if (!inventory || b.accountId !== inventory.accountId) {
      ui.warn(t('batch_rejected', { reason: t('batch_rejected_other_account') }), { record });
      return;
    }
    const settled = b.ops.length - left;
    const pending = b.ops.filter((o) => o.state !== 'done' && o.state !== 'failed');
    const resume = await reviewConfirmation({
      title: tn(`resume_${b.kind}_title`, left),
      body:
        t('resume_body', {
          date: new Date(b.startedAt).toLocaleString(lang()), settled, total: b.ops.length,
        }) + `\n\n${verificationDisclosure}`,
      ok: t('resume_ok', { n: left }),
      cancel: t('not_now'),
      danger: b.kind === 'remove',
      items: pending.map((op) => op.title || op.id),
    });
    if (!resume) {
      // Closing the panel or pressing Escape must never discard recovery state. Offer a
      // separate, explicit action after the user has declined to resume.
      if (el.isConnected) ui.warn(t('batch_kept'), { record });
      return;
    }
    // The user approved exactly this record; it is compared again under the locks before
    // anything is sent.
    await runQueue(
      OperationQueue.restore(b.kind, b.ops, queueDeps(b.kind, b.startedAt, b.accountId)),
      b.kind,
      b.startedAt,
      b.accountId,
      { resume: record },
    );
  }

  /**
   * Forgets the recovery record, but only the one the user saw (`expected`), and never while a
   * batch runs anywhere. Under the same cross-tab lock as starting a batch, so a stale panel
   * cannot delete a record another tab has just written, resumed or finished.
   */
  async function discardRecord(expected: unknown): Promise<'discarded' | 'changed' | 'busy' | 'failed'> {
    if (shared.inFlight) return 'busy';
    let result: 'discarded' | 'changed' | 'busy' | 'failed' = 'busy';
    await withExclusiveBatchLock(async () => {
      const holder = await currentHolder();
      if (holder && holder !== shared.ownerId) return;
      const now = await loadRestorePoint();
      if (now.invalid === 'storage_unavailable') result = 'failed';
      else if (!sameRecord(now.record, expected)) result = 'changed';
      else result = (await clearBatch()) ? 'discarded' : 'failed';
    });
    return result;
  }

  /** Appends an explicit warning when the user hand-picked protected conversations. */
  const withOverride = (body: string, picked: { id: string }[]) => {
    const counts = protectionCounts(picked.map((p) => p.id), ui.protectedBy());
    if (!counts.length) return body;
    const list = formatList(counts.map(([why, n]) => tn(`override_${why}`, n)));
    return `${body}\n\n${t('override_note', { list })}`;
  };

  async function protectionsStillMatchReview(
    picked: { id: string }[],
    manualAtReview: ReadonlySet<string>,
  ): Promise<boolean> {
    let latest: Set<string>;
    try {
      latest = await loadProtected();
    } catch {
      ui.storageLost();
      return false;
    }
    const newlyProtected = picked.filter((item) =>
      latest.has(item.id) && !manualAtReview.has(item.id));
    ui.setManual(latest);
    if (!newlyProtected.length) return true;
    for (const item of newlyProtected) ui.selected.delete(item.id);
    ui.warn(tn('became_protected', newlyProtected.length));
    ui.refresh();
    return false;
  }

  /** Review the exact list, re-check protection, then run. The only way a batch starts. */
  async function confirmAndRun(kind: OpKind, picked: Picked[]) {
    // A new batch writes the one recovery record. While an unfinished batch is saved there, it
    // must be resumed or discarded on purpose first, never silently replaced. (A record that can
    // never be resumed, i.e. unreadable, is not held back this way; the panel reports it.)
    const kept = await unfinishedSaved();
    if (kept) {
      // Saved by a batch still running in another tab: say so, rather than "resume it here".
      const holder = await currentHolder();
      if (holder && holder !== shared.ownerId) ui.warn(t('other_tab_running'));
      else ui.warn(t('batch_kept'), { record: kept.record });
      return;
    }
    const manualAtReview = new Set(ui.manual());
    const yes = await reviewConfirmation(kind !== 'remove'
      ? {
        title: tn(`${kind}_title`, picked.length),
        // Restoring a chat cannot lose anything, so protection needs no override note there.
        body: kind === 'unarchive'
          ? `${t('unarchive_body')}\n\n${verificationDisclosure}`
          : withOverride(`${t('archive_body')}\n\n${verificationDisclosure}`, picked),
        ok: t(`${kind}_n`, { n: picked.length }),
        danger: false,
        items: picked.map((item) => item.title || item.id),
      }
      : {
        title: tn('delete_title', picked.length),
        body: withOverride(`${t('delete_body')}\n\n${verificationDisclosure}`, picked),
        ok: t('delete_confirm_n', { n: picked.length }),
        danger: true,
        items: picked.map((item) => item.title || item.id),
      });
    if (yes && await protectionsStillMatchReview(picked, manualAtReview)) {
      await runBatch(picked, kind);
    }
  }

  async function runBatch(picked: Picked[], kind: OpKind) {
    const inventory = ui.inventory();
    if (!inventory) return;
    const startedAt = Date.now();
    const accountId = inventory.accountId;
    await runQueue(
      new OperationQueue(picked, kind, queueDeps(kind, startedAt, accountId)),
      kind,
      startedAt,
      accountId,
      { fresh: true },
    );
  }

  const unfinished = (b: PersistedBatch | null) =>
    b?.ops.some((o) => o.state !== 'done' && o.state !== 'failed') ?? false;

  /** The recovery record, when it holds a batch with chats still to do; otherwise null. */
  async function unfinishedSaved(): Promise<RestorePoint | null> {
    const prior = await loadRestorePoint();
    return unfinished(prior.batch) ? prior : null;
  }

  /** Shared by a fresh batch and a resumed one, so both persist and report identically. */
  async function runQueue(
    queue: OperationQueue,
    kind: OpKind,
    startedAt: number,
    accountId: string,
    /**
     * A new batch may only replace a record with nothing left to do; a resumed one only runs
     * while the record is still exactly the one the user approved.
     */
    expect: { fresh: true } | { resume: unknown },
  ) {
    // One writer at a time across every tab. Two panels running the same restored batch would
    // overwrite each other's progress and could send the same delete twice.
    if (shared.inFlight) {
      ui.warn(t('already_running_here'));
      return;
    }
    try {
      await assertAccountContext(accountId);
    } catch {
      ui.warn(t('account_changed_review'));
      return;
    }
    let leaseBusy = false;
    let stale: RestorePoint | null = null;
    const locked = await withExclusiveBatchLock(async () => {
      if (!(await acquireLease(shared.ownerId))) {
        leaseBusy = true;
        return;
      }
      // Checked again under both locks: another tab may have saved, discarded, finished or
      // replaced the record after this one's review began. Then nothing is sent or written.
      const now = await loadRestorePoint();
      if ('resume' in expect ? !sameRecord(now.record, expect.resume) : unfinished(now.batch)) {
        stale = now;
        await releaseLease(shared.ownerId);
        return;
      }
      shared.inFlight = true;
      const heartbeat = setInterval(() => {
        void renewLease(shared.ownerId).then((held) => {
          if (!held) queue.stop(); // someone took over; stop rather than double-write
        });
      }, HEARTBEAT_MS);

      const view = ui.openReport(kind, queue.ops.map((o) => o.id));
      queueView = view;
      view.onStop(() => queue.stop());
      try {
        await queue.run();
        // Finalize storage while this queue still owns both locks, after every worker/save.
        if (queue.pending === 0) await clearBatch();
        else if (!(await saveBatch({ kind, startedAt, accountId, ops: queue.ops }))) {
          ui.storageLost();
        }
      } catch (err) {
        ui.warn(t('unexpected_error', { error: String(err) }));
        await saveBatch({ kind, startedAt, accountId, ops: queue.ops });
      } finally {
        clearInterval(heartbeat);
        await releaseLease(shared.ownerId);
        shared.inFlight = false;
      }
      // Leave the report standing until the user dismisses it with "Back to list".
      view.finish(queue.done, queue.failed, queue.haltedBy);
      queueView = null;
      ui.refreshSummary();
      // Only a finished operation that did something (partial success included); never a
      // stopped one or one where every chat failed. Awaited inside the cross-tab lock, so two
      // tabs cannot both read "not asked yet" and both ask.
      const result = el.querySelector<HTMLElement>('.cc-result');
      if (reviewDue(queue.done, queue.pending) && result && ui.isReportOpen()) await maybeAskForReview(result);
    });
    if (!locked.acquired || leaseBusy) ui.warn(t('other_tab_running'));
    else if (stale && 'fresh' in expect) ui.warn(t('batch_kept'), { record: (stale as RestorePoint).record });
    else if (stale) {
      ui.warn(t('batch_changed'));
      ui.recheckRestore();
    }
  }

  function queueDeps(kind: OpKind, startedAt: number, accountId: string): QueueDeps {
    return {
      adapter: apiAdapterFor(accountId),
      verify: (id) => verify(id, accountId),
      concurrency: kind === 'remove' ? 2 : 1,
      // Awaited before each write: an intent we could not record is one we could not tell
      // from an unsent write on the next open, and the queue stops rather than risk that.
      persist: (ops: readonly Operation[]) =>
        saveBatch({ kind, startedAt, accountId, ops: [...ops] }),
      onChange: (ops: readonly Operation[]) => {
        queueView?.update(ops);
        // The queue owns ordered persistence; UI writes could overwrite newer snapshots.
      },
      // Do not simulate a sidebar update for archive: detail confirmation can precede
      // list visibility. Let ChatGPT render its own archive state; the report explains it.
      onSettled: (id: string) => {
        if (kind === 'remove') removeRow(id);
        ui.selected.delete(id);
        ui.dropConversation(id);
      },
    };
  }

  return {
    ensureDataConsent,
    offerResume,
    discardRecord,
    confirmAndRun,
    get reviewing() { return reviewing; },
  };
}
