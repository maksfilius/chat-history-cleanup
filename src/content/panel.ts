import { asApiError, listAll, type Inventory } from '../chatgpt/api.ts';
import { allRules, ruleCount, type CleanupRule } from '../cleanup/filters.ts';
import { dayEnd, dayStart, defaultFilter, isFiltered, SORT_KEYS, viewRows } from '../cleanup/view.ts';
import { protectionMap, type ProtectionReason } from '../cleanup/protections.ts';
import { invertSelection, projectGroups, selectAll, selectRange } from '../cleanup/selection.ts';
import { extensionAlive, onKeyChange } from '../storage/local.ts';
import { loadProtected, setProtected } from '../storage/protectedChats.ts';
import type { OpKind } from '../queue/operationQueue.ts';
import { newOwnerId } from '../queue/lease.ts';
import { clearBatch, loadRestorePoint } from '../queue/persistence.ts';
import type { Conversation } from '../types/conversation.ts';
import { batchController, type BatchShared } from './batch.ts';
import { links, loadFailure } from './messages.ts';
import { formatList, lang, t, tn } from '../i18n.ts';
import { progressView } from './progress.ts';
import { groupHeader, row } from './rows.ts';
import { CSS } from './styles.ts';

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
  // ChatGPT moves focus to its composer on any keystroke it believes lands outside a text field,
  // and a closed root hides our fields from that check. Window capture runs before ChatGPT's
  // document listeners; typing itself is a default action and does not need propagation.
  // Only while one of our fields has focus, so keyboard handlers on our other controls still run.
  for (const type of ['keydown', 'keypress', 'keyup']) {
    window.addEventListener(type, (event) => {
      if (event.target === host && root.activeElement?.matches('input, select, textarea')) {
        event.stopImmediatePropagation();
      }
    }, { capture: true });
  }
  root.innerHTML = `<style>${CSS}${extraStyles}</style><button class="cc-open"></button>`;

  const selected = new Set<string>();
  /** Outlives an opening: a batch keeps running after the panel is closed. */
  const shared: BatchShared = { ownerId: newOwnerId(), inFlight: false };
  let inventory: Inventory | null = null;

  const openBtn = root.querySelector('.cc-open') as HTMLButtonElement;
  openBtn.textContent = t('launcher');
  openBtn.onclick = () => open();

  function open() {
    openBtn.style.display = 'none';
    const el = document.createElement('div');
    el.className = 'cc-root';
    el.innerHTML = `
      <div class="cc-hd"><b></b><span class="cc-total"></span><a class="cc-help" target="_blank" rel="noopener noreferrer">?</a><button class="cc-x">×</button></div>
      <div class="cc-warn" hidden></div>
      <div class="cc-sum">
        <div class="cc-search"><input type="search" class="cc-q" autocomplete="off" spellcheck="false">
          <button class="cc-ftoggle" aria-expanded="false"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M2 4.5h7M13 4.5h1M2 11.5h1M7 11.5h7"/><circle cx="11" cy="4.5" r="2"/><circle cx="5" cy="11.5" r="2"/></svg></button></div>
        <div class="cc-filters" hidden>
          <div class="cc-frow"><select class="cc-project"></select><select class="cc-sort"></select></div>
          <div class="cc-frow"><span class="cc-flabel"></span>
            <span class="cc-date"><input type="date" class="cc-since" required></span><span aria-hidden="true">–</span>
            <span class="cc-date"><input type="date" class="cc-before" required></span>
            <button class="cc-reset"></button></div>
        </div>
        <div class="cc-selrow"><div class="cc-selinfo"><span class="cc-sel"></span><span class="cc-hidden" hidden></span></div>
          <button class="cc-inv" disabled></button><button class="cc-none" disabled></button><button class="cc-all" disabled></button></div>
        <div class="cc-rules"></div>
        <div class="cc-note" hidden></div>
      </div>
      <div class="cc-list"></div>
      <div class="cc-ft"></div>`;
    root.appendChild(el);
    // Text is set as text, never interpolated into markup: translations are data too.
    (el.querySelector('.cc-hd b') as HTMLElement).textContent = t('panel_title');
    (el.querySelector('.cc-x') as HTMLElement).title = t('close');
    (el.querySelector('.cc-total') as HTMLElement).textContent = t('loading');
    (el.querySelector('.cc-sel') as HTMLElement).textContent = t('selected_count', { n: 0 });
    (el.querySelector('.cc-none') as HTMLElement).textContent = t('clear');
    (el.querySelector('.cc-all') as HTMLElement).textContent = t('select_all');
    (el.querySelector('.cc-inv') as HTMLElement).textContent = t('invert_selection');
    (el.querySelector('.cc-inv') as HTMLElement).title = t('invert_title');
    const help = el.querySelector('.cc-help') as HTMLAnchorElement;
    help.href = links.issues;
    help.title = t('report_problem');
    help.setAttribute('aria-label', t('report_problem_aria'));
    const search = el.querySelector('.cc-q') as HTMLInputElement;
    search.placeholder = t('search_placeholder');
    search.setAttribute('aria-label', t('search_aria'));
    const filtersToggle = el.querySelector('.cc-ftoggle') as HTMLButtonElement;
    filtersToggle.title = t('filters_toggle');
    filtersToggle.setAttribute('aria-label', t('filters_toggle'));
    const filtersEl = el.querySelector('.cc-filters') as HTMLElement;
    const sinceInput = el.querySelector('.cc-since') as HTMLInputElement;
    const beforeInput = el.querySelector('.cc-before') as HTMLInputElement;
    const projectSelect = el.querySelector('.cc-project') as HTMLSelectElement;
    const sortSelect = el.querySelector('.cc-sort') as HTMLSelectElement;
    const resetBtn = el.querySelector('.cc-reset') as HTMLButtonElement;
    const hiddenCount = el.querySelector('.cc-hidden') as HTMLElement;
    const invBtn = el.querySelector('.cc-inv') as HTMLButtonElement;
    (el.querySelector('.cc-flabel') as HTMLElement).textContent = t('filter_last_active');
    sinceInput.setAttribute('aria-label', t('filter_from'));
    beforeInput.setAttribute('aria-label', t('filter_to'));
    // Our own placeholder: Chrome's empty date field shows the locale mask (dd.mm.yyyy).
    (sinceInput.parentElement as HTMLElement).dataset.ph = t('filter_from_ph');
    (beforeInput.parentElement as HTMLElement).dataset.ph = t('filter_to_ph');
    projectSelect.setAttribute('aria-label', t('filter_project'));
    sortSelect.setAttribute('aria-label', t('filter_sort'));
    resetBtn.textContent = t('filters_reset_short');
    for (const key of SORT_KEYS) sortSelect.append(new Option(t(`sort_${key}`), key));
    el.querySelector('.cc-rules')!.setAttribute('aria-label', t('rules_aria'));
    const footerButtons = () => {
      const archive = document.createElement('button');
      archive.className = 'cc-primary';
      archive.disabled = true;
      archive.textContent = t('archive');
      const remove = document.createElement('button');
      remove.disabled = true;
      remove.textContent = t('delete');
      (el.querySelector('.cc-ft') as HTMLElement).replaceChildren(archive, remove);
      return [archive, remove];
    };

    const list = el.querySelector('.cc-list') as HTMLElement;
    const summary = el.querySelector('.cc-sum') as HTMLElement;
    const total = el.querySelector('.cc-total') as HTMLElement;
    const selCount = el.querySelector('.cc-sel') as HTMLElement;
    const note = el.querySelector('.cc-note') as HTMLElement;
    const clearBtn = el.querySelector('.cc-none') as HTMLButtonElement;
    const allBtn = el.querySelector('.cc-all') as HTMLButtonElement;
    const rulesEl = el.querySelector('.cc-rules') as HTMLElement;
    const warn = el.querySelector('.cc-warn') as HTMLElement;
    let [archiveBtn, deleteBtn] = footerButtons();
    let cancelReview: (() => void) | null = null;
    let detachProtectionListener = () => {};
    const closePanel = () => {
      cancelReview?.();
      detachProtectionListener();
      el.remove();
      openBtn.style.display = '';
    };
    (el.querySelector('.cc-x') as HTMLElement).onclick = closePanel;

    let protectedBy = new Map<string, ProtectionReason>();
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
    /** What the list shows. Changing it never selects or deselects anything by itself. */
    let filter = defaultFilter();
    /** Folders the user closed while a filter was active (filters open every matching folder). */
    const collapsedWhileFiltered = new Set<string>();

    const conversations = () => inventory?.conversations ?? [];

    /**
     * True while the batch report owns the list area. Any redraw of the list would wipe a
     * report the user has not dismissed yet, so every path checks this one flag.
     */
    let reportOpen = false;
    const canSelect = () => ready && !reportOpen && !batch.reviewing && !shared.inFlight;

    /** Header and project chips. Never touches the list area. */
    const paintSummary = () => {
      total.textContent = tn('total_conversations', conversations().length);
      selCount.textContent = t('selected_count', { n: selected.size });
      summary.hidden = reportOpen;
      summary.inert = reportOpen || batch.reviewing;
      const filtered = isFiltered(filter);
      const shownIds = new Set(visible.map((c) => c.id));
      const notShown = [...selected].filter((id) => !shownIds.has(id)).length;
      hiddenCount.hidden = notShown === 0;
      hiddenCount.textContent = t('selected_hidden', { n: notShown });
      clearBtn.disabled = !canSelect() || selected.size === 0;
      allBtn.textContent = filtered ? t('select_shown', { n: visible.length }) : t('select_all');
      allBtn.disabled = !canSelect() ||
        (filtered ? visible.length === 0 : conversations().length === 0);
      invBtn.disabled = !canSelect() || visible.length === 0;
      const advanced = filter.since !== undefined || filter.before !== undefined ||
        filter.project !== 'any' || filter.sort !== 'updated_desc';
      filtersToggle.setAttribute('aria-pressed', String(advanced));
      resetBtn.disabled = !isFiltered(filter) && filter.sort === 'updated_desc';
      paintRules();
    };

    function paintRules() {
      if (!inventory) {
        rulesEl.replaceChildren();
        return;
      }
      // A chip that matches nothing cannot be used, so it is not drawn (an active one stays).
      const buttons = allRules.filter((rule) =>
        ruleActive(rule) || ruleCount(conversations(), rule) > 0).map((rule) => {
        const button = document.createElement('button');
        button.className = 'cc-chip';
        button.type = 'button';
        button.setAttribute('aria-pressed', String(ruleActive(rule)));
        const count = ruleCount(conversations(), rule);
        button.textContent = t(`rule_chip_${rule.key}`);
        const badge = document.createElement('b');
        badge.textContent = String(count);
        button.append(badge);
        button.title = t('rule_title', { rule: t(`rule_name_${rule.key}`).toLocaleLowerCase(lang()) });
        // An active chip stays enabled so it can always be switched off.
        button.disabled = !canSelect() || (count === 0 && !ruleActive(rule));
        button.onclick = () => applyRule(rule);
        return button;
      });
      rulesEl.replaceChildren(...buttons);
      rulesEl.hidden = buttons.length === 0;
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
      warn.textContent = t('storage_lost');
    };

    const setNote = (text: string) => {
      note.hidden = !text;
      note.textContent = text;
    };

    /**
     * Bulk gestures report what they left alone. Silently skipping 27 conversations would
     * look like a bug; saying so turns it into a safety feature the user can see.
     */
    const applyBulk = (r: { ids: string[]; skipped: number }, project?: string) => {
      if (!canSelect()) return;
      for (const id of r.ids) selected.add(id);
      setNote(
        (project === undefined
          ? tn('note_selected', r.ids.length)
          : tn('note_selected_in', r.ids.length, { name: project })) +
          (r.skipped ? `\n${tn('note_skipped_hint', r.skipped)}` : ''),
      );
      anchor = null;
      render();
    };

    const ageDays = (rule: CleanupRule) =>
      rule.key.startsWith('age_') ? Number(rule.key.slice(4)) : undefined;
    const ruleActive = (rule: CleanupRule) => {
      const days = ageDays(rule);
      return days === undefined ? filter.untitledOnly : filter.olderThanDays === days;
    };

    /** Every filter change goes through here, so dependent state cannot be forgotten. */
    const setFilter = (next: typeof filter) => {
      filter = next;
      collapsedWhileFiltered.clear();
      anchor = null;
    };

    /**
     * A rule chip filters the list to its matches and ADDS the shown, unprotected ones to the
     * selection — it never drops chats the user already picked. Pressing it again only removes
     * the filter; the selection stays as it is.
     */
    const applyRule = (rule: CleanupRule) => {
      if (!canSelect() || !inventory) return;
      const days = ageDays(rule);
      const on = !ruleActive(rule);
      setFilter(days === undefined
        ? { ...filter, untitledOnly: on }
        : { ...filter, olderThanDays: on ? days : undefined });
      if (!on) {
        setNote('');
        render();
        return;
      }
      render(); // draws the filtered rows, so `visible` is what the user now sees
      const before = selected.size;
      const r = selectAll(visible, protectedBy);
      for (const id of r.ids) selected.add(id);
      const added = selected.size - before;
      const name = t(`rule_name_${rule.key}`);
      setNote(
        (before === 0
          ? tn('note_selected_by_rule', added, { rule: name })
          : tn('note_added_by_rule', added, { rule: name })) +
          (r.skipped ? `\n${tn('note_skipped', r.skipped)}` : ''),
      );
      render();
    };

    const render = () => {
      if (!inventory || !ready) return;
      if (reportOpen) {
        paintSummary();
        return; // the report is on screen; do not rebuild the list under it
      }
      // A partial read can omit chats, but it cannot retarget the stable IDs already reviewed.
      // The adapter excludes records with conflicting protection metadata before they get here.
      const blocked = selected.size === 0 || !canSelect();
      archiveBtn.disabled = blocked;
      deleteBtn.disabled = blocked;
      archiveBtn.textContent = selected.size ? t('archive_n', { n: selected.size }) : t('archive');
      deleteBtn.textContent = selected.size ? t('delete_n', { n: selected.size }) : t('delete');

      const convs = conversations();
      const filtered = isFiltered(filter);
      const rows = viewRows(convs, filter, lang());
      // One Project chosen: its chats are the whole list, so a folder would only add a click.
      const flat = filter.project !== 'any' && filter.project !== 'none';
      // Otherwise loose chats first — they are the ordinary cleanup work — then one folder per
      // project, holding only that project's rows that pass the filter.
      const groups = flat ? [] : projectGroups(rows, inventory.projects);
      const inAGroup = new Set(groups.flatMap((g) => g.ids));
      const byId = new Map(convs.map((c) => [c.id, c]));
      const recency = (g: { ids: string[] }) =>
        Math.max(...g.ids.map((id) => byId.get(id)?.updatedAt ?? 0));
      if (filter.sort === 'title_asc' || filter.sort === 'title_desc') {
        const collator = new Intl.Collator(lang(), { sensitivity: 'base', numeric: true });
        const dir = filter.sort === 'title_asc' ? 1 : -1;
        groups.sort((a, b) => dir * collator.compare(a.name, b.name));
      } else {
        groups.sort((a, b) => recency(b) - recency(a));
      }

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
                applyBulk(selectRange(visible, anchor, index, protectedBy));
                return;
              }
              on ? selected.add(c.id) : selected.delete(c.id);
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
              if (!r.saved) {
                ready = false;
                warnStorageLost();
              }
              refresh();
            },
          ),
        );
      };

      for (const c of rows) if (!inAGroup.has(c.id)) emit(c, false);

      for (const g of groups) {
        // A filter opens every folder with a match, so a match is never hidden in a closed one.
        const open = filtered ? !collapsedWhileFiltered.has(g.id) : expanded.has(g.id);
        const chosenHere = g.ids.filter((id) => selected.has(id)).length;
        nodes.push(
          groupHeader(g, open, chosenHere, () => {
            const folders = filtered ? collapsedWhileFiltered : expanded;
            folders.has(g.id) ? folders.delete(g.id) : folders.add(g.id);
            anchor = null;
            render();
            // The header was redrawn; keep keyboard focus on it. Project ids are validated
            // to [A-Za-z0-9_-], so the id is safe inside the selector.
            list.querySelector<HTMLElement>(`[data-group="${g.id}"]`)?.focus({ preventScroll: true });
          }, () => {
            if (!canSelect()) return;
            if (chosenHere === g.ids.length) {
              for (const id of g.ids) selected.delete(id);
              setNote(tn('note_deselected_in', g.ids.length, { name: g.name }));
              anchor = null;
              render();
            } else {
              // Chats in a project are protected, so choosing the folder by name is an
              // explicit override. The confirmation still spells that out before anything runs.
              applyBulk({ ids: g.ids, skipped: 0 }, g.name);
            }
          }),
        );
        if (open) for (const id of g.ids) {
          const c = byId.get(id);
          if (c) emit(c, true);
        }
      }

      if (!convs.length) {
        list.replaceChildren(emptyState(t('empty_title'), t('empty_body')));
      } else if (!rows.length) {
        const empty = emptyState(t('no_match_title'), t('no_match_body'));
        const reset = document.createElement('button');
        reset.className = 'cc-empty-reset';
        reset.textContent = t('filters_reset');
        reset.onclick = resetFilters;
        empty.append(reset);
        list.replaceChildren(empty);
      } else {
        list.replaceChildren(...nodes);
      }
      paintSummary(); // after the rows, so "shown" and "not shown" describe what is drawn
    };

    /** Bulk gestures act on what is drawn when a filter is active, on everything otherwise. */
    allBtn.onclick = () => {
      applyBulk(selectAll(isFiltered(filter) ? visible : conversations(), protectedBy));
    };
    invBtn.onclick = () => {
      if (!canSelect()) return;
      const r = invertSelection(visible, selected, protectedBy);
      for (const id of r.remove) selected.delete(id);
      for (const id of r.add) selected.add(id);
      setNote(
        [
          ...(r.add.length ? [tn('note_selected', r.add.length)] : []),
          ...(r.remove.length ? [tn('note_deselected', r.remove.length)] : []),
          ...(r.skipped ? [tn('note_skipped_hint', r.skipped)] : []),
        ].join('\n'),
      );
      anchor = null;
      render();
    };
    clearBtn.onclick = () => {
      if (!canSelect()) return;
      selected.clear();
      anchor = null;
      setNote('');
      render();
    };

    const syncFilterInputs = () => {
      search.value = filter.query;
      sinceInput.value = '';
      beforeInput.value = '';
      projectSelect.value = filter.project;
      sortSelect.value = filter.sort;
    };
    function resetFilters() {
      setFilter(defaultFilter());
      syncFilterInputs();
      setNote('');
      render();
    }
    search.oninput = () => {
      setFilter({ ...filter, query: search.value });
      render();
    };
    sinceInput.onchange = () => {
      setFilter({ ...filter, since: dayStart(sinceInput.value) });
      render();
    };
    beforeInput.onchange = () => {
      setFilter({ ...filter, before: dayEnd(beforeInput.value) });
      render();
    };
    projectSelect.onchange = () => {
      setFilter({ ...filter, project: projectSelect.value });
      render();
    };
    sortSelect.onchange = () => {
      // Sorting hides nothing, so folder state stays; the Shift anchor's index would now
      // point at a different row, so it resets.
      filter = { ...filter, sort: sortSelect.value as typeof filter.sort };
      anchor = null;
      render();
    };
    resetBtn.onclick = resetFilters;
    filtersToggle.onclick = () => {
      filtersEl.hidden = !filtersEl.hidden;
      filtersToggle.setAttribute('aria-expanded', String(!filtersEl.hidden));
    };
    /** Project choices come from the inventory, so they are filled once it has loaded. */
    const fillProjects = (projects: readonly { id: string; name: string }[]) => {
      projectSelect.replaceChildren(
        new Option(t('filter_project_any'), 'any'),
        new Option(t('filter_project_none'), 'none'),
        ...projects.map((p) => new Option(p.name, p.id)),
      );
      projectSelect.value = filter.project;
    };

    /**
     * A warning about a saved batch, with the one control that forgets its record. Never
     * resumed, never silently deleted: the user discards it deliberately.
     */
    function warnWithDiscard(text: string) {
      warn.hidden = false;
      warn.replaceChildren(document.createTextNode(`${text} `));
      const discard = document.createElement('button');
      discard.textContent = t('discard_batch');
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
        discard.textContent = t('discard_failed');
      };
      warn.append(discard);
    }
    const showRejectedBatch = (reason: 'storage_unavailable' | 'invalid_record' | 'other_account') =>
      warnWithDiscard(t('batch_rejected', { reason: t(`batch_rejected_${reason}`) }));

    const chosen = () =>
      (inventory?.conversations ?? []).filter((c) => selected.has(c.id))
        .map((c) => ({ id: c.id, title: c.title }));

    const batch = batchController(shared, {
      el,
      inventory: () => inventory,
      dropConversation: (id) => {
        if (inventory) {
          inventory = { ...inventory, conversations: inventory.conversations.filter((c) => c.id !== id) };
        }
      },
      selected,
      protectedBy: () => protectedBy,
      manual: () => manual,
      setManual: (ids) => { manual = ids; },
      warn: (text, discard) => {
        if (discard) return warnWithDiscard(text);
        warn.hidden = false;
        warn.textContent = text;
      },
      storageLost: warnStorageLost,
      setCancelReview: (cancel) => { cancelReview = cancel; },
      reviewStarted: () => {
        summary.inert = true;
        list.inert = true;
        archiveBtn.disabled = true;
        deleteBtn.disabled = true;
      },
      reviewEnded: () => {
        list.inert = false;
        if (el.isConnected && !reportOpen) render();
      },
      isReportOpen: () => reportOpen,
      openReport: (kind: OpKind, ids: string[]) => {
        reportOpen = true;
        setNote('');
        anchor = null;
        const view = progressView(el, kind, ids.length, restoreList);
        ids.forEach((id) => selected.delete(id));
        paintSummary();
        return view;
      },
      refresh,
      refreshSummary,
    });

    /** Selection is the panel's; everything from review onwards is the batch controller's. */
    const startBatch = (kind: OpKind) => {
      if (!canSelect() || !inventory) return;
      const picked = chosen();
      if (!picked.length) return;
      void batch.confirmAndRun(kind, picked);
    };
    archiveBtn.onclick = () => startBatch('archive');
    deleteBtn.onclick = () => startBatch('remove');

    const restoreList = () => {
      reportOpen = false;
      const [a, d] = footerButtons();
      a.onclick = archiveBtn.onclick;
      d.onclick = deleteBtn.onclick;
      archiveBtn = a;
      deleteBtn = d;
      render();
      if (!allBtn.disabled) allBtn.focus();
      else (el.querySelector('.cc-x') as HTMLButtonElement).focus();
    };

    void (async () => {
      const consent = await batch.ensureDataConsent();
      if (consent === 'declined') closePanel();
      if (consent !== 'allowed') return;
      detachProtectionListener = onKeyChange('protectedChats', protectionChange);
      try {
        const [inv, saved, restored] = await Promise.all([
          listAll((loaded) => {
            total.textContent = tn('loading_count', loaded);
          }),
          loadProtected(),
          // Settles either way: a record we refuse to trust must not brick the panel.
          loadRestorePoint(),
        ]);
        inventory = inv;
        manual = saved;
        fillProjects(inv.projects);
        ready = true;
        if (restored.invalid) showRejectedBatch(restored.invalid);
        else if (restored.batch) void batch.offerResume(restored.batch);
        if (!extensionAlive()) warnStorageLost();
        if (!inv.complete) {
          warn.hidden = false;
          warn.textContent = [
            tn('partial_list', inv.total),
            ...inv.issues.map((issue) => t(`issue_${issue}`)),
            ...(inv.unreadProjects.length
              ? [t('partial_unread', { names: formatList(inv.unreadProjects) })] : []),
            t('partial_retry'),
          ].join(' ');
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

function emptyState(title: string, body: string): HTMLElement {
  const box = document.createElement('div');
  box.className = 'cc-empty';
  const heading = document.createElement('b');
  heading.textContent = title;
  box.append(heading, body);
  return box;
}
