import {
  apiAdapterFor, asApiError, assertAccountContext, listAll, verify, type ApiError, type Inventory,
} from '../chatgpt/api.ts';
import { removeRow } from '../chatgpt/dom.ts';
import { allRules, reviewSet, ruleCount, type CleanupRule } from '../cleanup/filters.ts';
import { protectionMap, protectionSummary } from '../cleanup/protections.ts';
import { projectGroups, selectAll, selectRange } from '../cleanup/selection.ts';
import { extensionAlive, onKeyChange, readKeyState, writeKey } from '../storage/local.ts';
import { loadProtected, setProtected } from '../storage/protectedChats.ts';
import { OperationQueue, type OpKind, type Operation, type QueueDeps } from '../queue/operationQueue.ts';
import {
  acquireLease, HEARTBEAT_MS, newOwnerId, releaseLease, renewLease, withExclusiveBatchLock,
} from '../queue/lease.ts';
import { clearBatch, loadRestorePoint, saveBatch } from '../queue/persistence.ts';
import type { Conversation } from '../types/conversation.ts';
import { confirmDialog } from './dialog.ts';
import { loadFailure, plural } from './messages.ts';
import { progressView } from './progress.ts';
import { groupHeader, row } from './rows.ts';
import { CSS } from './styles.ts';

const CONSENT_KEY = 'privacyConsentVersion';
const CONSENT_VERSION = 1;

/**
 * The user can select manually or start from a deterministic age/untitled rule. Rules never
 * infer importance and never include protected chats by default.
 *
 * The list is our own panel rather than checkboxes overlaid on ChatGPT's sidebar: the sidebar
 * is a subset of the truth — it omits every conversation inside a project.
 *
 * Optional presentation-only styles let the landing highlight the real launch button.
 */
export function createUi(extraStyles = ''): HTMLElement {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'closed' });
  // Content scripts share the DOM with page scripts. Programmatic clicks/change events must
  // never select conversations or authorize an action, even if a control reference leaks.
  for (const type of ['click', 'change', 'input', 'keydown', 'keyup']) {
    root.addEventListener(type, (event) => {
      if (!event.isTrusted) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, { capture: true });
  }
  root.innerHTML = `<style>${CSS}${extraStyles}</style><button class="cc-open">Clean up</button>`;

  const selected = new Set<string>();
  /** Identifies this panel as a batch owner, so two tabs cannot run the same work. */
  const ownerId = newOwnerId();
  /**
   * Guards the same page against itself. The lease stops a *different* tab, but closing and
   * reopening the panel reuses this closure and its owner id, so the lease would happily be
   * re-taken and a second worker would run over the first. This outlives an opening because it
   * lives here rather than inside open().
   */
  let batchInFlight = false;
  let inventory: Inventory | null = null;

  const openBtn = root.querySelector('.cc-open') as HTMLButtonElement;
  openBtn.onclick = () => open();

  function open() {
    openBtn.style.display = 'none';
    const el = document.createElement('div');
    el.className = 'cc-root';
    el.innerHTML = `
      <div class="cc-hd"><b>Chat Cleanup</b><button class="cc-x" title="Close">×</button></div>
      <div class="cc-warn" hidden></div>
      <div class="cc-sum">
        <div class="cc-total">Loading…</div>
        <div class="cc-selrow"><span class="cc-sel">0 selected</span>
          <button class="cc-none" disabled>Clear</button><button class="cc-all" disabled>Select all</button></div>
        <div class="cc-rules" aria-label="Select cleanup candidates by rule"></div>
        <div class="cc-note" hidden></div>
      </div>
      <div class="cc-list"></div>
      <div class="cc-ft"><button class="cc-primary" disabled>Archive</button><button disabled>Delete…</button></div>`;
    root.appendChild(el);

    const list = el.querySelector('.cc-list') as HTMLElement;
    const summary = el.querySelector('.cc-sum') as HTMLElement;
    const total = el.querySelector('.cc-total') as HTMLElement;
    const selCount = el.querySelector('.cc-sel') as HTMLElement;
    const note = el.querySelector('.cc-note') as HTMLElement;
    const clearBtn = el.querySelector('.cc-none') as HTMLButtonElement;
    const allBtn = el.querySelector('.cc-all') as HTMLButtonElement;
    const rulesEl = el.querySelector('.cc-rules') as HTMLElement;
    const warn = el.querySelector('.cc-warn') as HTMLElement;
    let [archiveBtn, deleteBtn] = [...el.querySelectorAll('.cc-ft button')] as HTMLButtonElement[];
    let cancelReview: (() => void) | null = null;
    let detachProtectionListener = () => {};
    const closePanel = () => {
      cancelReview?.();
      detachProtectionListener();
      el.remove();
      openBtn.style.display = '';
    };
    (el.querySelector('.cc-x') as HTMLElement).onclick = closePanel;

    let protectedBy = new Map<string, string>();
    let manual = new Set<string>();
    // A previous opening's inventory must not enable actions before this opening's storage
    // and protection reads succeed, especially when a persisted batch fails validation.
    let ready = false;
    /** Row index of the last checkbox the user clicked, within the RENDERED order. */
    let anchor: number | null = null;
    /** Expanded project groups. Collapsed by default: most rows in a project account are
     *  project rows, and an account is easier to read as folders than as one long list. */
    const expanded = new Set<string>();
    /** Exactly the conversations currently drawn, in draw order — what a shift-range spans. */
    let visible: Conversation[] = [];
    let activeRuleKey: string | null = null;

    const conversations = () => inventory?.conversations ?? [];

    /**
     * True while the batch report owns the list area. Any redraw of the list would wipe a
     * report the user has not dismissed yet, so every path checks this one flag.
     */
    let reportOpen = false;
    let reviewing = false;
    const canSelect = () => ready && !reportOpen && !reviewing && !batchInFlight;

    /** Header and project chips. Never touches the list area. */
    const paintSummary = () => {
      total.textContent = plural(conversations().length, 'conversation');
      selCount.textContent = `${selected.size} selected`;
      summary.hidden = reportOpen;
      summary.inert = reportOpen || reviewing;
      clearBtn.disabled = !canSelect() || selected.size === 0;
      allBtn.disabled = !canSelect() || conversations().length === 0;
      paintRules();
    };

    function paintRules() {
      if (!inventory) {
        rulesEl.replaceChildren();
        return;
      }
      const label = document.createElement('span');
      label.className = 'cc-rules-label';
      label.textContent = 'Select:';
      const buttons = allRules.map((rule) => {
        const button = document.createElement('button');
        button.className = 'cc-chip';
        button.type = 'button';
        button.setAttribute('aria-pressed', String(activeRuleKey === rule.key));
        const count = ruleCount(conversations(), rule);
        const short = rule.key === 'age-30' ? '30d+'
          : rule.key === 'age-90' ? '90d+'
            : rule.key === 'age-180' ? '180d+'
              : rule.key === 'age-365' ? '1y+'
                : rule.label;
        button.textContent = short;
        const badge = document.createElement('b');
        badge.textContent = String(count);
        button.append(badge);
        button.title = `Select ${rule.label.toLowerCase()} (protected chats stay unselected)`;
        button.disabled = !canSelect() || count === 0;
        button.onclick = () => applyRule(rule, count);
        return button;
      });
      rulesEl.replaceChildren(label, ...buttons);
    }

    const refreshSummary = () => {
      protectedBy = protectionMap(conversations(), manual);
      paintSummary();
    };

    /** Recomputes protections and redraws everything, list included. */
    const refresh = () => {
      protectedBy = protectionMap(conversations(), manual);
      render();
    };

    // Protection changes made in another ChatGPT tab must be visible before this tab performs
    // another bulk selection. The Web Lock in setProtected prevents cross-tab lost updates;
    // this listener keeps the already-open review list in sync with the durable value.
    const protectionChange = (value: unknown) => {
      if (value !== undefined &&
        (!Array.isArray(value) || value.some((id) => typeof id !== 'string'))) {
        warnStorageLost();
        return;
      }
      manual = new Set(
        Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [],
      );
      if (ready && el.isConnected) refresh();
    };
    /**
     * The extension was reloaded or auto-updated while this tab stayed open, orphaning the
     * content script. Everything that talks to ChatGPT still works — only chrome.* is gone —
     * so say exactly what is lost and what fixes it.
     */
    const warnStorageLost = () => {
      ready = false;
      archiveBtn.disabled = true;
      deleteBtn.disabled = true;
      clearBtn.disabled = true;
      allBtn.disabled = true;
      warn.hidden = false;
      warn.textContent =
        'Local safety state is unavailable, so cleanup has been disabled. Reload the page before ' +
        'selecting, archiving or deleting chats.';
    };

    const setNote = (text: string) => {
      note.hidden = !text;
      note.textContent = text;
    };

    /**
     * Bulk gestures report what they left alone. Silently skipping 27 conversations would
     * look like a bug; saying so turns it into a safety feature the user can see.
     */
    const applyBulk = (r: { ids: string[]; skipped: number }, what: string) => {
      if (!canSelect()) return;
      activeRuleKey = null;
      for (const id of r.ids) selected.add(id);
      setNote(
        `${plural(r.ids.length, 'chat')} selected${what}` +
          (r.skipped ? `\n${plural(r.skipped, 'protected chat')} skipped — tick them by hand to include them` : ''),
      );
      anchor = null;
      render();
    };

    const applyRule = (rule: CleanupRule, matched: number) => {
      if (!canSelect() || !inventory) return;
      const review = reviewSet(conversations(), [rule], manual);
      selected.clear();
      for (const id of review.suggested.keys()) selected.add(id);
      activeRuleKey = rule.key;
      const skipped = matched - review.suggested.size;
      setNote(
        `${plural(review.suggested.size, 'chat')} selected by “${rule.label}”` +
          (skipped ? `\n${plural(skipped, 'protected chat')} skipped` : ''),
      );
      anchor = null;
      render();
    };

    const render = () => {
      if (!inventory || !ready) return;
      paintSummary();
      if (reportOpen) return; // the report is on screen; do not rebuild the list under it
      // A partial read can omit chats, but it cannot retarget the stable IDs already reviewed.
      // The adapter excludes records with conflicting protection metadata before they get here.
      const blocked = selected.size === 0 || !canSelect();
      archiveBtn.disabled = blocked;
      deleteBtn.disabled = blocked;
      archiveBtn.textContent = selected.size ? `Archive ${selected.size}` : 'Archive';
      deleteBtn.textContent = selected.size ? `Delete ${selected.size}…` : 'Delete…';

      // Loose chats first — they are the ordinary cleanup work — then one folder per project.
      const convs = conversations();
      const groups = projectGroups(convs, inventory.projects);
      const inAGroup = new Set(groups.flatMap((g) => g.ids));
      const byId = new Map(convs.map((c) => [c.id, c]));
      const recency = (g: { ids: string[] }) =>
        Math.max(...g.ids.map((id) => byId.get(id)?.updatedAt ?? 0));
      groups.sort((a, b) => recency(b) - recency(a));

      const nodes: HTMLElement[] = [];
      visible = [];

      const emit = (c: Conversation, inGroup: boolean) => {
        const index = visible.length;
        visible.push(c);
        nodes.push(
          row(
            c,
            {
              checked: selected.has(c.id),
              protectedBy: protectedBy.get(c.id),
              manual: manual.has(c.id),
              inGroup,
            },
            (on, shift) => {
              if (!canSelect()) return;
              if (shift && anchor !== null) {
                // The range spans what the user can actually see, not the underlying
                // inventory: with folders collapsed the two orders are different, and a
                // range that swept up hidden rows would be a nasty surprise.
                applyBulk(selectRange(visible, anchor, index, protectedBy), '');
                return;
              }
              on ? selected.add(c.id) : selected.delete(c.id);
              activeRuleKey = null;
              anchor = index;
              setNote('');
              render();
            },
            async () => {
              if (!canSelect()) return;
              const protecting = !manual.has(c.id);
              let r: Awaited<ReturnType<typeof setProtected>>;
              try {
                r = await setProtected(c.id, protecting);
              } catch {
                warnStorageLost();
                return;
              }
              manual = r.ids;
              if (protecting) selected.delete(c.id);
              activeRuleKey = null;
              if (!r.saved) {
                ready = false;
                warnStorageLost();
              }
              refresh();
            },
          ),
        );
      };

      for (const c of convs) if (!inAGroup.has(c.id)) emit(c, false);

      for (const g of groups) {
        const open = expanded.has(g.id);
        const chosenHere = g.ids.filter((id) => selected.has(id)).length;
        nodes.push(
          groupHeader(g, open, chosenHere, () => {
            open ? expanded.delete(g.id) : expanded.add(g.id);
            anchor = null;
            render();
          }, () => {
            if (!canSelect()) return;
            if (chosenHere === g.ids.length) {
              activeRuleKey = null;
              for (const id of g.ids) selected.delete(id);
              setNote(`Deselected ${plural(g.ids.length, 'chat')} in "${g.name}"`);
              anchor = null;
              render();
            } else {
              // Chats in a project are protected, so choosing the folder by name is an
              // explicit override. The confirmation still spells that out before anything runs.
              applyBulk({ ids: g.ids, skipped: 0 }, ` in "${g.name}"`);
            }
          }),
        );
        if (open) for (const id of g.ids) {
          const c = byId.get(id);
          if (c) emit(c, true);
        }
      }

      list.replaceChildren(...nodes);
      if (!convs.length) {
        list.innerHTML = '<div class="cc-empty"><b>You’re all caught up</b>No chats left in this list.</div>';
      }
    };

    allBtn.onclick = () => {
      applyBulk(selectAll(conversations(), protectedBy), '');
    };
    clearBtn.onclick = () => {
      if (!canSelect()) return;
      selected.clear();
      activeRuleKey = null;
      anchor = null;
      setNote('');
      render();
    };

    /**
     * A saved batch we refuse to trust. Never resumed, never silently deleted: the user is
     * told what happened and discards it deliberately.
     */
    function showRejectedBatch(reason: string) {
      warn.hidden = false;
      warn.replaceChildren(
        document.createTextNode(
          `A saved cleanup batch could not be verified and will not be resumed (${reason}) ` +
            'Nothing was changed. Cleanup still works; discard the record to hide this. ',
        ),
      );
      const discard = document.createElement('button');
      discard.textContent = 'Discard saved batch';
      discard.style.cssText =
        'background:none;border:none;color:#ffb782;text-decoration:underline;cursor:pointer;padding:0;font:inherit';
      discard.onclick = async () => {
        if (await clearBatch()) {
          warn.hidden = true;
          warn.textContent = '';
          return;
        }
        // Storage is gone (usually an extension update orphaned this page). Saying "discarded"
        // when the record is still there would be a lie the user discovers on the next open.
        discard.disabled = true;
        discard.textContent = 'Could not discard — reload the page and try again';
      };
      warn.append(discard);
    }

    /**
     * An interrupted batch is never resumed on its own — the user decides. Discarding only
     * forgets the record; it never undoes what already happened.
     */
    const verificationDisclosure =
      'To verify each result, Chat Cleanup downloads that conversation’s detail response from ' +
      'ChatGPT. The response may contain message content; message content is not stored, analyzed ' +
      'or sent to the developer.';

    async function ensureDataConsent(): Promise<'allowed' | 'declined' | 'blocked'> {
      const stored = await readKeyState<unknown>(CONSENT_KEY);
      if (!stored.ok) {
        warnStorageLost();
        return 'blocked';
      }
      if (stored.value === CONSENT_VERSION) return 'allowed';
      const allowed = await confirmDialog(el, {
        title: 'Allow access to your ChatGPT history?',
        body:
          'Chat Cleanup reads conversation titles, dates, pinned/Project status, your ChatGPT ' +
          'account ID and session authentication to show and process your history. It stores ' +
          'protected conversation IDs and unfinished batch titles/IDs in this Chrome profile.\n\n' +
          'Data is sent only to ChatGPT, never to the developer. After you approve a batch, ' +
          'verification may download conversation details containing messages; message content ' +
          'is not stored or analyzed.',
        ok: 'Allow and continue',
        cancel: 'Close',
        danger: false,
      }, (cancel) => { cancelReview = cancel; });
      cancelReview = null;
      if (!allowed || !el.isConnected) return 'declined';
      if (!(await writeKey(CONSENT_KEY, CONSENT_VERSION))) {
        warnStorageLost();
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
      if (reviewing || batchInFlight || !el.isConnected) return false;
      reviewing = true;
      summary.inert = true;
      list.inert = true;
      archiveBtn.disabled = true;
      deleteBtn.disabled = true;
      const answer = await confirmDialog(el, o, (cancel) => { cancelReview = cancel; });
      cancelReview = null;
      reviewing = false;
      list.inert = false;
      if (el.isConnected && !reportOpen) render();
      return answer && el.isConnected;
    }

    async function offerResume(b: {
      kind: OpKind;
      startedAt: number;
      accountId: string;
      ops: Operation[];
    }) {
      const left = b.ops.filter((o) => o.state !== 'done' && o.state !== 'failed').length;
      if (left === 0) {
        await clearBatch();
        return;
      }
      if (!inventory || b.accountId !== inventory.accountId) {
        showRejectedBatch('the saved batch belongs to a different ChatGPT account or workspace');
        return;
      }
      const settled = b.ops.length - left;
      const verb = b.kind === 'archive' ? 'archiving' : 'deleting';
      const when = b.startedAt ? ` from ${new Date(b.startedAt).toLocaleString()}` : '';
      const pending = b.ops.filter((o) => o.state !== 'done' && o.state !== 'failed');
      const resume = await reviewConfirmation({
        title: `Resume ${verb} ${plural(left, 'conversation')}?`,
        body:
          `An unfinished batch${when} was interrupted. ` +
          `${settled} of ${b.ops.length} already finished and will not be repeated.\n\n` +
          verificationDisclosure,
        ok: `Resume ${left}`,
        cancel: 'Not now',
        danger: b.kind === 'remove',
        items: pending.map((op) => op.title || op.id),
      });
      if (!resume) {
        // Closing the panel or pressing Escape must never discard recovery state. Offer a
        // separate, explicit action after the user has declined to resume.
        if (el.isConnected) {
          warn.hidden = false;
          warn.replaceChildren(document.createTextNode(
            'The unfinished batch was kept. Reopen the panel to resume it, or discard only its saved recovery record. ',
          ));
          const discard = document.createElement('button');
          discard.textContent = 'Discard saved batch';
          discard.style.cssText =
            'background:none;border:none;color:#ffb782;text-decoration:underline;cursor:pointer;padding:0;font:inherit';
          discard.onclick = async () => {
            if (await clearBatch()) {
              warn.hidden = true;
              warn.textContent = '';
            } else {
              discard.disabled = true;
              discard.textContent = 'Could not discard — reload the page and try again';
            }
          };
          warn.append(discard);
        }
        return;
      }
      await runQueue(
        OperationQueue.restore(b.kind, b.ops, queueDeps(b.kind, b.startedAt, b.accountId)),
        b.kind,
        b.startedAt,
        b.accountId,
      );
    }

    const chosen = () =>
      (inventory?.conversations ?? []).filter((c) => selected.has(c.id))
        .map((c) => ({ id: c.id, title: c.title }));

    /** Appends an explicit warning when the user hand-picked protected conversations. */
    const withOverride = (body: string, picked: { id: string }[]) => {
      const summary = protectionSummary(picked.map((p) => p.id), protectedBy);
      return summary ? `${body}\n\nIncludes protected conversations: ${summary}.` : body;
    };

    async function protectionsStillMatchReview(
      picked: { id: string }[],
      manualAtReview: ReadonlySet<string>,
    ): Promise<boolean> {
      let latest: Set<string>;
      try {
        latest = await loadProtected();
      } catch {
        warnStorageLost();
        return false;
      }
      const newlyProtected = picked.filter((item) =>
        latest.has(item.id) && !manualAtReview.has(item.id));
      manual = latest;
      if (!newlyProtected.length) return true;
      for (const item of newlyProtected) selected.delete(item.id);
      activeRuleKey = null;
      warn.hidden = false;
      warn.textContent =
        `${plural(newlyProtected.length, 'conversation')} became protected while you were ` +
        'reviewing. They were removed from the selection; review the list again.';
      refresh();
      return false;
    }

    archiveBtn.onclick = async () => {
      if (!canSelect() || !inventory) return;
      const picked = chosen();
      if (!picked.length) return;
      const manualAtReview = new Set(manual);
      const yes = await reviewConfirmation({
        title: `Archive ${plural(picked.length, 'conversation')}?`,
        body: withOverride(
          'Archived chats stay in your account and can be restored from ChatGPT settings.\n\n' +
            verificationDisclosure,
          picked,
        ),
        ok: `Archive ${picked.length}`,
        danger: false,
        items: picked.map((item) => item.title || item.id),
      });
      if (yes && await protectionsStillMatchReview(picked, manualAtReview)) {
        await runBatch(picked, 'archive');
      }
    };

    deleteBtn.onclick = async () => {
      if (!canSelect() || !inventory) return;
      const picked = chosen();
      if (!picked.length) return;
      const manualAtReview = new Set(manual);
      const yes = await reviewConfirmation({
        title: `Delete ${plural(picked.length, 'conversation')} permanently?`,
        body: withOverride(
          `Deleted chats cannot be recovered.\n\n${verificationDisclosure}`,
          picked,
        ),
        ok: `Delete ${picked.length}`,
        danger: true,
        items: picked.map((item) => item.title || item.id),
      });
      if (yes && await protectionsStillMatchReview(picked, manualAtReview)) {
        await runBatch(picked, 'remove');
      }
    };

    const restoreList = () => {
      reportOpen = false;
      queueView = null;
      (el.querySelector('.cc-ft') as HTMLElement).innerHTML =
        '<button class="cc-primary" disabled>Archive</button><button disabled>Delete…</button>';
      const [a, d] = [...el.querySelectorAll('.cc-ft button')] as HTMLButtonElement[];
      a.onclick = archiveBtn.onclick;
      d.onclick = deleteBtn.onclick;
      archiveBtn = a;
      deleteBtn = d;
      render();
      if (!allBtn.disabled) allBtn.focus();
      else (el.querySelector('.cc-x') as HTMLButtonElement).focus();
    };

    async function runBatch(picked: { id: string; title: string }[], kind: OpKind) {
      if (!inventory) return;
      const startedAt = Date.now();
      const accountId = inventory.accountId;
      await runQueue(
        new OperationQueue(picked, kind, queueDeps(kind, startedAt, accountId)),
        kind,
        startedAt,
        accountId,
      );
    }

    /** Shared by a fresh batch and a resumed one, so both persist and report identically. */
    async function runQueue(
      queue: OperationQueue,
      kind: OpKind,
      startedAt: number,
      accountId: string,
    ) {
      // One writer at a time across every tab. Two panels running the same restored batch would
      // overwrite each other's progress and could send the same delete twice.
      if (batchInFlight) {
        warn.hidden = false;
        warn.textContent =
          'A cleanup is already running in this tab. Wait for it to finish or stop it first — ' +
          'nothing was started twice.';
        return;
      }
      try {
        await assertAccountContext(accountId);
      } catch {
        warn.hidden = false;
        warn.textContent =
          'The ChatGPT account or workspace changed after review. Reload and review the list ' +
          'again. Nothing was changed.';
        return;
      }
      let leaseBusy = false;
      const locked = await withExclusiveBatchLock(async () => {
        if (!(await acquireLease(ownerId))) {
          leaseBusy = true;
          return;
        }
        batchInFlight = true;
        const heartbeat = setInterval(() => {
          void renewLease(ownerId).then((held) => {
            if (!held) queue.stop(); // someone took over; stop rather than double-write
          });
        }, HEARTBEAT_MS);

        reportOpen = true;
        setNote('');
        anchor = null;
        const view = progressView(el, kind, queue.ops.length, restoreList);
        queueView = view;
        queue.ops.forEach((o) => selected.delete(o.id));
        paintSummary();
        view.onStop(() => queue.stop());
        try {
          await queue.run();
          // Finalize storage while this queue still owns both locks, after every worker/save.
          if (queue.pending === 0) await clearBatch();
          else if (!(await saveBatch({ kind, startedAt, accountId, ops: queue.ops }))) {
            warnStorageLost();
          }
        } catch (err) {
          warn.hidden = false;
          warn.textContent = `Cleanup stopped after an unexpected error: ${String(err)}`;
          await saveBatch({ kind, startedAt, accountId, ops: queue.ops });
        } finally {
          clearInterval(heartbeat);
          await releaseLease(ownerId);
          batchInFlight = false;
        }
        // Leave the report standing until the user dismisses it with "Back to list".
        view.finish(queue.done, queue.failed, queue.haltedBy);
        refreshSummary();
      });
      if (!locked.acquired || leaseBusy) {
        warn.hidden = false;
        warn.textContent =
          'Another ChatGPT tab is already running a cleanup. Finish or stop it there, then ' +
          'reopen this panel. Nothing was changed here.';
      }
    }

    let queueView: { update: (ops: readonly Operation[]) => void } | null = null;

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
          selected.delete(id);
          if (inventory) {
            inventory = { ...inventory, conversations: inventory.conversations.filter((c) => c.id !== id) };
          }
        },
      };
    }

    void (async () => {
      const consent = await ensureDataConsent();
      if (consent === 'declined') closePanel();
      if (consent !== 'allowed') return;
      detachProtectionListener = onKeyChange('protectedChats', protectionChange);
      try {
        const [inv, saved, restored] = await Promise.all([
          listAll((loaded) => {
            total.textContent = `Loading ${loaded} conversations…`;
          }),
          loadProtected(),
          // Settles either way: a record we refuse to trust must not brick the panel.
          loadRestorePoint(),
        ]);
        inventory = inv;
        manual = saved;
        ready = true;
        if (restored.invalid) showRejectedBatch(restored.invalid);
        else if (restored.batch) void offerResume(restored.batch);
        if (!extensionAlive()) warnStorageLost();
        if (!inv.complete) {
          warn.hidden = false;
          warn.textContent =
            `ChatGPT returned a partial list. ${plural(inv.total, 'verified conversation')} ` +
            `loaded; unavailable chats were excluded and cannot be selected. ` +
            inv.issues.join(' ') +
            (inv.unreadProjects.length ? ` Unread: ${inv.unreadProjects.join(', ')}.` : '') +
            ' Close and reopen Chat Cleanup to retry.';
        }
        refresh();
      } catch (err) {
        total.textContent = '';
        warn.hidden = false;
        warn.textContent = loadFailure(asApiError(err));
      }
    })();
  }

  return host;
}
