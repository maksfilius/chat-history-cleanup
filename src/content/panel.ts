import { selectors } from '../chatgpt/selectors.ts';
import { openReviewPage } from '../review/reviewRequest.ts';
import { asApiError, listAll, listArchived, type Inventory } from '../chatgpt/api.ts';
import { AGE_PRESETS, olderThan, ruleCount, untitled } from '../cleanup/filters.ts';
import { defaultFilter, isFiltered, SORT_KEYS, viewRows } from '../cleanup/view.ts';
import { protectionMap, type ProtectionReason } from '../cleanup/protections.ts';
import { invertSelection, projectGroups, selectAll, selectRange } from '../cleanup/selection.ts';
import { extensionAlive, onKeyChange, readKey, readKeyState, removeKey, writeKey } from '../storage/local.ts';
import { loadProtected, setProtected } from '../storage/protectedChats.ts';
import type { OpKind } from '../queue/operationQueue.ts';
import { newOwnerId } from '../queue/lease.ts';
import { loadRestorePoint, type RestorePoint } from '../queue/persistence.ts';
import type { Conversation } from '../types/conversation.ts';
import { batchController, CONSENT_KEY, type BatchShared } from './batch.ts';
import { links, loadFailure } from './messages.ts';
import { chosenLanguage, formatList, formatNumber, lang, LANGUAGES, setLanguage, t, tn, type Language } from '../i18n.ts';
import { progressView } from './progress.ts';
import { icons } from './icons.ts';
import { menuButton } from './menu.ts';
import { groupHeader, row } from './rows.ts';
import { toolbar } from './toolbar.ts';
import logo from '../../public/branding/logo.svg';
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
  host.lang = lang();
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
        // Stopping here also hides Escape from the panel's own handler, so hand it over. A
        // search box with text keeps it: its native Escape clears the query first.
        const field = root.activeElement as HTMLInputElement;
        if (event.type === 'keydown' && (event as KeyboardEvent).key === 'Escape' &&
          !(field.type === 'search' && field.value)) onEscape?.();
      }
    }, { capture: true });
  }
  /** The open panel's Escape handler; null while closed. */
  let onEscape: (() => void) | null = null;
  root.innerHTML = `<style>${CSS}${extraStyles}</style><button class="cc-open"></button>`;
  // Follow ChatGPT's theme: it marks <html> with `light` or `dark`; otherwise the OS decides.
  const scheme = matchMedia('(prefers-color-scheme: light)');
  const syncTheme = () => {
    const html = document.documentElement.classList;
    host.classList.toggle('cc-light', html.contains('light') || (!html.contains('dark') && scheme.matches));
  };
  syncTheme();
  new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  scheme.addEventListener('change', syncTheme);

  const selected = new Set<string>();
  /** Outlives an opening: a batch keeps running after the panel is closed. */
  const shared: BatchShared = { ownerId: newOwnerId(), inFlight: false };
  let inventory: Inventory | null = null;

  const openBtn = root.querySelector('.cc-open') as HTMLButtonElement;
  openBtn.textContent = t('launcher');
  // Same distance from the bottom as ChatGPT's message box, so the two sit on one line.
  const alignLauncher = () => {
    const box = document.querySelector(selectors.composer)?.getBoundingClientRect();
    const gap = box && box.height ? innerHeight - box.bottom : -1;
    openBtn.style.bottom = gap >= 8 && gap <= 120 ? `${Math.round(gap)}px` : '';
  };
  alignLauncher();
  addEventListener('resize', alignLauncher);
  setInterval(alignLauncher, 1500); // ponytail: polling; the composer moves without a resize event
  // Read the saved language before building any panel, even if the user opens it immediately.
  // Otherwise its static labels use Chrome's language while later renders use the saved one.
  const languageReady = readKey<unknown>(LANGUAGE_KEY).then((value) => {
    setLanguage(value);
    host.lang = lang();
    openBtn.textContent = t('launcher');
  });
  const requestOpen = () => {
    void languageReady.then(() => {
      const current = root.querySelector<HTMLElement>('.cc-root');
      if (current) current.querySelector<HTMLElement>('.cc-x')?.focus({ preventScroll: true });
      else open();
    });
  };
  openBtn.onclick = requestOpen;

  // The toolbar icon uses the same language-ready path as the launcher.
  host.addEventListener('cc-open', requestOpen);

  function open() {
    if (root.querySelector('.cc-root')) return;
    openBtn.style.display = 'none';
    const el = document.createElement('div');
    el.className = 'cc-root';
    el.innerHTML = `
      <div class="cc-hd"><span class="cc-logo" aria-hidden="true">${logo}</span><b></b><button type="button" class="cc-x">${icons.close}</button></div>
      <div class="cc-tabs" role="tablist"></div>
      <div class="cc-news" role="note" hidden><span></span><button type="button"></button></div>
      <div class="cc-warn" hidden></div>
      <div class="cc-lhd"><label class="cc-allwrap"><input type="checkbox" class="cc-all" disabled><span class="cc-total"></span></label><select class="cc-sort"></select></div>
      <div class="cc-list"></div>
      <div class="cc-ft" hidden></div>`;
    root.appendChild(el);
    // Text is set as text, never interpolated into markup: translations are data too.
    (el.querySelector('.cc-hd b') as HTMLElement).textContent = t('panel_title');
    const closeBtn = el.querySelector('.cc-x') as HTMLButtonElement;
    closeBtn.title = t('close');
    closeBtn.setAttribute('aria-label', t('close'));
    (el.querySelector('.cc-total') as HTMLElement).textContent = t('loading');
    showSkeleton(el.querySelector('.cc-list') as HTMLElement);
    const sortSelect = el.querySelector('.cc-sort') as HTMLSelectElement;
    sortSelect.setAttribute('aria-label', t('filter_sort'));
    sortSelect.title = t('filter_sort');
    for (const key of SORT_KEYS) sortSelect.append(new Option(t(`sort_${key}`), key));

    const bar = toolbar({
      get: () => filter,
      set: (next) => {
        setFilter(next);
        setNote('');
        render();
      },
      counts: () => ({
        age: new Map(AGE_PRESETS.map((d) => [d, ruleCount(conversations(), olderThan(d))])),
        untitled: ruleCount(conversations(), untitled),
      }),
      projects: () => inventory?.projects ?? [],
    });
    const lhd = el.querySelector('.cc-lhd') as HTMLElement;
    el.insertBefore(bar.el, lhd);

    // The action bar keeps one info line; the buttons are rebuilt after a batch report.
    const info = document.createElement('div');
    info.className = 'cc-ft-info';
    info.innerHTML = '<span class="cc-sel"></span><span class="cc-hidden" hidden></span><span class="cc-note" hidden></span>';
    const ft = el.querySelector('.cc-ft') as HTMLElement;
    /** The panel's sections. Each lists one ChatGPT place; the primary action moves chats out. */
    type Section = 'chats' | 'archive';
    let section: Section = 'chats';
    /** Archive moves a history chat away; unarchive brings an archived one back. */
    const primaryKind = (): OpKind => (section === 'archive' ? 'unarchive' : 'archive');
    const footerButtons = () => {
      const archive = document.createElement('button');
      archive.className = 'cc-primary';
      archive.disabled = true;
      archive.textContent = t(primaryKind());
      const remove = document.createElement('button');
      remove.disabled = true;
      remove.textContent = t('delete');
      const actions = document.createElement('div');
      actions.className = 'cc-ft-btns';
      actions.append(archive, remove);
      ft.replaceChildren(info, actions);
      return [archive, remove];
    };

    const list = el.querySelector('.cc-list') as HTMLElement;
    const summary = bar.el;
    const total = el.querySelector('.cc-total') as HTMLElement;
    const selCount = info.querySelector('.cc-sel') as HTMLElement;
    const hiddenCount = info.querySelector('.cc-hidden') as HTMLElement;
    const note = info.querySelector('.cc-note') as HTMLElement;
    const allBox = el.querySelector('.cc-all') as HTMLInputElement;
    const warn = el.querySelector('.cc-warn') as HTMLElement;
    const tabs = el.querySelector('.cc-tabs') as HTMLElement;
    let [archiveBtn, deleteBtn] = footerButtons();
    let cancelReview: (() => void) | null = null;
    let detachProtectionListener = () => {};
    const closePanel = () => {
      cancelReview?.();
      detachProtectionListener();
      el.remove();
      onEscape = null;
      openBtn.style.display = '';
    };
    closeBtn.onclick = closePanel;
    // Escape closes the topmost layer: a dialog and a menu answer it themselves, then the
    // filters panel, then the panel. In our fields createUi's key guard calls it instead.
    const escape = () => {
      if (el.querySelector('.cc-dlg, .cc-menu:popover-open')) return;
      if (bar.closeFilters()) return;
      closePanel();
      openBtn.focus({ preventScroll: true });
    };
    onEscape = escape;
    el.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) escape();
    });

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
    /** How many conversations pass the filter (folders included, open or not). */
    let matching = 0;
    /** Whether the header checkbox showed "every shown chat selected" when last painted. */
    let allChecked = false;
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

    /** Toolbar, list header and action bar. Never touches the list area. */
    const paintSummary = () => {
      const filtered = isFiltered(filter);
      const count = conversations().length;
      total.textContent = filtered
        ? t('shown_of', { shown: formatNumber(matching), total: formatNumber(count) })
        : tn(section === 'archive' ? 'total_archived' : 'total_conversations', count);
      selCount.textContent = t('selected_count', { n: selected.size });
      summary.hidden = reportOpen;
      lhd.hidden = reportOpen;
      tabs.hidden = reportOpen;
      tabs.inert = batch.reviewing;
      summary.inert = reportOpen || batch.reviewing;
      lhd.inert = reportOpen || batch.reviewing;
      const shownIds = new Set(visible.map((c) => c.id));
      const notShown = [...selected].filter((id) => !shownIds.has(id)).length;
      hiddenCount.hidden = notShown === 0;
      hiddenCount.textContent = t('selected_hidden', { n: notShown });
      // The header checkbox speaks for the rows a bulk gesture would act on.
      const pool = filtered ? visible : conversations();
      const open = pool.filter((c) => !protectedBy.has(c.id));
      allChecked = open.length > 0 && open.every((c) => selected.has(c.id));
      allBox.checked = allChecked;
      allBox.indeterminate = !allChecked && pool.some((c) => selected.has(c.id));
      allBox.disabled = !canSelect() || pool.length === 0;
      const label = allChecked ? t('deselect_shown')
        : filtered ? t('select_shown', { n: visible.length }) : t('select_all');
      allBox.setAttribute('aria-label', label);
      allBox.title = label;
      sortSelect.value = filter.sort;
      // Actions appear once there is something to act on; the report owns the bar meanwhile.
      ft.hidden = !reportOpen && selected.size === 0 && note.hidden;
      bar.paint();
    };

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
      allBox.disabled = true;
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
      // The bar already counts the selection; the note only says what the gesture left out.
      setNote(
        [
          ...(project !== undefined ? [tn('note_selected_in', r.ids.length, { name: project })] : []),
          ...(r.skipped ? [tn('note_skipped_hint', r.skipped)] : []),
        ].join('\n'),
      );
      anchor = null;
      render();
    };

    /** Every filter change goes through here, so dependent state cannot be forgotten. */
    const setFilter = (next: typeof filter) => {
      filter = next;
      collapsedWhileFiltered.clear();
      anchor = null;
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
      archiveBtn.textContent = selected.size ? t(`${primaryKind()}_n`, { n: selected.size }) : t(primaryKind());
      deleteBtn.textContent = selected.size ? t('delete_n', { n: selected.size }) : t('delete');

      const convs = conversations();
      const filtered = isFiltered(filter);
      const rows = viewRows(convs, filter, lang());
      matching = rows.length;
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
              inArchive: section === 'archive',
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
        list.replaceChildren(section === 'archive'
          ? emptyState(t('empty_archive_title'), t('empty_archive_body'))
          : emptyState(t('empty_title'), t('empty_body')));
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

    /**
     * The header checkbox: select every shown unprotected chat, or, when they all are, deselect
     * the shown ones. Bulk gestures act on what is drawn while filtered, on everything otherwise.
     */
    allBox.onchange = () => {
      if (!canSelect()) {
        paintSummary();
        return;
      }
      const pool = isFiltered(filter) ? visible : conversations();
      if (!allChecked) {
        applyBulk(selectAll(pool, protectedBy));
        return;
      }
      const dropped = pool.filter((c) => selected.delete(c.id)).length;
      setNote(tn('note_deselected', dropped));
      anchor = null;
      render();
    };
    const invert = () => {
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
    const clearSelection = () => {
      if (!canSelect()) return;
      selected.clear();
      anchor = null;
      setNote('');
      render();
    };
    const more = menuButton({
      className: 'cc-lmore',
      label: t('selection_more'),
      icon: icons.more,
      items: [
        { className: 'cc-inv', label: t('invert_selection'), title: t('invert_title'), run: invert,
          disabled: () => !canSelect() || visible.length === 0 },
        { className: 'cc-none', label: t('clear_selection'), run: clearSelection,
          disabled: () => !canSelect() || selected.size === 0 },
      ],
    });
    lhd.append(more.button);
    el.append(more.menu);

    /** Header menu: help and the panel's language. Never offered mid-batch: it reopens the panel. */
    const busy = () => reportOpen || batch.reviewing || shared.inFlight;
    const chooseLanguage = async (next: Language | null) => {
      if (busy() || next === chosenLanguage()) return;
      const saved = next ? await writeKey(LANGUAGE_KEY, next) : await removeKey(LANGUAGE_KEY);
      if (!saved) warnStorageLost();
      setLanguage(next);
      host.lang = lang();
      openBtn.textContent = t('launcher');
      // Every string is set when the panel is built, so build it again in the new language.
      closePanel();
      open();
    };
    const headerMenu = menuButton({
      className: 'cc-hmore',
      label: t('panel_menu'),
      icon: icons.more,
      items: [
        { label: t('report_problem'), title: t('report_problem_aria'),
          run: () => { window.location.href = links.support; } },
        { label: t('review_leave'), className: 'cc-leave-review', run: () => void openReviewPage() },
        { label: t('language_auto'), className: 'cc-lang-auto', section: t('language_heading'), checked: () => chosenLanguage() === null,
          disabled: busy, run: () => void chooseLanguage(null) },
        ...(Object.keys(LANGUAGES) as Language[]).map((code) => ({
          label: LANGUAGES[code].name, locale: code.replace('_', '-'), className: `cc-lang-${code}`, checked: () => chosenLanguage() === code,
          disabled: busy, run: () => void chooseLanguage(code),
        })),
      ],
    });
    el.querySelector('.cc-hd')!.insertBefore(headerMenu.button, closeBtn);
    el.append(headerMenu.menu);

    /** Everything back to the full list: search, filters and sort. */
    function resetFilters() {
      setFilter(defaultFilter());
      bar.sync();
      setNote('');
      render();
    }
    sortSelect.onchange = () => {
      // Sorting hides nothing, so folder state stays; the Shift anchor's index would now
      // point at a different row, so it resets.
      filter = { ...filter, sort: sortSelect.value as typeof filter.sort };
      anchor = null;
      render();
    };

    /**
     * A warning about a saved batch, with the one control that forgets its record. Never
     * resumed, never silently deleted: the user discards it deliberately.
     */
    function warnWithDiscard(text: string, record: unknown) {
      warn.hidden = false;
      warn.replaceChildren(document.createTextNode(`${text} `));
      const discard = document.createElement('button');
      discard.textContent = t('discard_batch');
      discard.style.cssText =
        'background:none;border:none;color:#ffb782;text-decoration:underline;cursor:pointer;padding:0;font:inherit';
      discard.onclick = async () => {
        const result = await batch.discardRecord(record);
        if (result === 'discarded') {
          warn.hidden = true;
          warn.textContent = '';
          return;
        }
        if (result === 'busy') {
          warn.textContent = t('other_tab_running');
          return;
        }
        if (result === 'changed') {
          // Another tab discarded, finished or replaced it: show what is saved now instead.
          warn.textContent = t('batch_changed');
          void recheckRestore();
          return;
        }
        // Storage is gone (usually an extension update orphaned this page). Saying "discarded"
        // when the record is still there would be a lie the user discovers on the next open.
        discard.disabled = true;
        discard.textContent = t('discard_failed');
      };
      warn.append(discard);
    }
    const showRejectedBatch = (reason: 'storage_unavailable' | 'invalid_record' | 'other_account', record: unknown) =>
      warnWithDiscard(t('batch_rejected', { reason: t(`batch_rejected_${reason}`) }), record);
    /** Shows what the recovery record holds: a notice for a refused one, an offer for a valid one. */
    const showRestorePoint = (restored: RestorePoint) => {
      if (restored.invalid) showRejectedBatch(restored.invalid, restored.record);
      else if (restored.batch) void batch.offerResume(restored.batch, restored.record);
    };
    async function recheckRestore() {
      const restored = await loadRestorePoint();
      if (el.isConnected && !reportOpen && !batch.reviewing && !shared.inFlight) showRestorePoint(restored);
    }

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
        if (discard) return warnWithDiscard(text, discard.record);
        warn.hidden = false;
        warn.textContent = text;
      },
      storageLost: warnStorageLost,
      recheckRestore: () => void recheckRestore(),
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
    archiveBtn.onclick = () => startBatch(primaryKind());
    deleteBtn.onclick = () => startBatch('remove');

    const restoreList = () => {
      reportOpen = false;
      const [a, d] = footerButtons();
      a.onclick = archiveBtn.onclick;
      d.onclick = deleteBtn.onclick;
      archiveBtn = a;
      deleteBtn = d;
      render();
      if (!allBox.disabled) allBox.focus();
      else closeBtn.focus();
    };

    /** Section tabs. Two places to manage: ChatGPT's history and its archive. */
    const tabButtons = (['chats', 'archive'] as const).map((key) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'cc-tab';
      tab.dataset.section = key;
      tab.setAttribute('role', 'tab');
      tab.textContent = t(`section_${key}`);
      tab.onclick = () => switchSection(key);
      return tab;
    });
    tabs.setAttribute('aria-label', t('sections_aria'));
    tabs.append(...tabButtons);
    tabs.onkeydown = (event) => {
      const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!move) return;
      event.preventDefault();
      const at = tabButtons.findIndex((b) => b.dataset.section === section);
      // Not .click(): the root's trusted-event guard rightly drops synthetic clicks.
      switchSection(tabButtons[(at + move + tabButtons.length) % tabButtons.length].dataset.section as Section);
    };
    const paintTabs = () => {
      for (const tab of tabButtons) {
        const on = tab.dataset.section === section;
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
      }
      bar.search.placeholder = t(section === 'archive' ? 'search_archive_placeholder' : 'search_placeholder');
    };

    /** A load warning belongs to the list it describes; a batch warning outlives a switch. */
    let loadWarning = false;
    /** Only the latest load may install its result: switching tabs quickly must not mix lists. */
    let loadSeq = 0;
    /**
     * The saved batch is read with the first list that loads, not merely the first attempt: a
     * failed first load followed by "Try again" or a tab switch must still offer it.
     */
    let restoreChecked = false;
    async function loadSection() {
      const checkRestore = !restoreChecked;
      const seq = ++loadSeq;
      const reading = section;
      try {
        const [inv, saved, restored] = await Promise.all([
          (reading === 'archive' ? listArchived : listAll)((loaded) => {
            if (seq === loadSeq) total.textContent = tn('loading_count', loaded);
          }),
          loadProtected(),
          // Settles either way: a record we refuse to trust must not brick the panel.
          checkRestore ? loadRestorePoint() : Promise.resolve(null),
        ]);
        if (seq !== loadSeq || !el.isConnected) return;
        inventory = inv;
        manual = saved;
        if (checkRestore) restoreChecked = true;
        bar.sync();
        ready = true;
        if (restored) showRestorePoint(restored);
        if (!extensionAlive()) warnStorageLost();
        if (!inv.complete) {
          loadWarning = true;
          warn.hidden = false;
          warn.textContent = [
            tn('partial_list', inv.total),
            ...inv.issues.map((issue) => t(`issue_${issue}`)),
            ...(inv.unreadProjects.length
              ? [t('partial_unread', { names: formatList(inv.unreadProjects) })] : []),
          ].join(' ');
          warn.append(' ', retryButton());
        }
        refresh();
      } catch (err) {
        if (seq !== loadSeq) return;
        total.textContent = '';
        list.replaceChildren();
        loadWarning = true;
        warn.hidden = false;
        warn.textContent = loadFailure(asApiError(err));
        warn.append(' ', retryButton());
      }
    }

    /** Loads the list again in place: the honest next step after a failed or partial load. */
    function retryButton() {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'cc-retry';
      retry.textContent = t('load_retry');
      retry.onclick = () => {
        if (reportOpen || batch.reviewing || shared.inFlight) return;
        warn.hidden = true;
        warn.textContent = '';
        loadWarning = false;
        ready = false;
        inventory = null;
        visible = [];
        showSkeleton(list);
        total.textContent = t('loading');
        paintSummary();
        void loadSection();
      };
      return retry;
    }

    /** Another list: nothing selected carries over, and filters start fresh. */
    function switchSection(next: Section) {
      if (next === section || reportOpen || batch.reviewing || !el.isConnected) return;
      section = next;
      selected.clear();
      anchor = null;
      expanded.clear();
      setFilter(defaultFilter());
      setNote('');
      if (loadWarning) {
        warn.hidden = true;
        warn.textContent = '';
        loadWarning = false;
      }
      // Until the new list arrives nothing may be selected or acted on.
      if (ready) ready = false;
      inventory = null;
      visible = [];
      showSkeleton(list);
      total.textContent = t('loading');
      archiveBtn.textContent = t(primaryKind());
      archiveBtn.disabled = true;
      deleteBtn.disabled = true;
      paintTabs();
      paintSummary();
      tabButtons.find((b) => b.dataset.section === next)?.focus({ preventScroll: true });
      void loadSection();
    }
    paintTabs();

    /**
     * One line about what changed, once per announced release, for people who used an earlier
     * version. A first run has nothing to compare with, so it only records the release.
     */
    async function whatsNew(returning: boolean) {
      if (!returning) await writeKey(TIP_KEY, 'open');
      const seen = await readKeyState<unknown>(NEWS_KEY);
      if (seen.ok && seen.value !== NEWS_RELEASE && !returning) await writeKey(NEWS_KEY, NEWS_RELEASE);
      if (!seen.ok || seen.value === NEWS_RELEASE || !returning) return firstTip();
      const news = el.querySelector('.cc-news') as HTMLElement;
      const dismiss = news.querySelector('button') as HTMLButtonElement;
      (news.querySelector('span') as HTMLElement).textContent = t('news_030');
      dismiss.textContent = t('news_dismiss');
      dismiss.onclick = () => {
        news.hidden = true;
        void writeKey(NEWS_KEY, NEWS_RELEASE);
      };
      news.hidden = false;
    }

    /**
     * For people new to Chat Cleanup: one closable line on how it works, in the same slot as the
     * news, until they close it. It selects nothing and teaches nothing step by step.
     */
    async function firstTip() {
      const tip = await readKeyState<unknown>(TIP_KEY);
      if (!tip.ok || tip.value !== 'open') return;
      const news = el.querySelector('.cc-news') as HTMLElement;
      const dismiss = news.querySelector('button') as HTMLButtonElement;
      (news.querySelector('span') as HTMLElement).textContent = t('tip_first');
      dismiss.textContent = t('news_dismiss');
      dismiss.onclick = () => {
        news.hidden = true;
        void writeKey(TIP_KEY, 'closed');
      };
      news.hidden = false;
    }

    void (async () => {
      const prior = await readKeyState<unknown>(CONSENT_KEY);
      const returning = prior.ok && prior.value !== undefined;
      const consent = await batch.ensureDataConsent();
      if (consent === 'declined') closePanel();
      if (consent !== 'allowed') return;
      detachProtectionListener = onKeyChange('protectedChats', protectionChange);
      void whatsNew(returning);
      await loadSection();
    })();
  }

  return host;
}

/** The release the "what's new" line announces; bump it only when there is news to tell. */
const NEWS_RELEASE = '0.3.0';
const NEWS_KEY = 'newsSeen';
/** The first-run tip: 'open' until closed; never set for people who used an earlier version. */
const TIP_KEY = 'firstTip';
/** A language picked by hand ("en", "de", …); absent means "follow Chrome". */
const LANGUAGE_KEY = 'language';

function emptyState(title: string, body: string): HTMLElement {
  const box = document.createElement('div');
  box.className = 'cc-empty';
  const heading = document.createElement('b');
  heading.textContent = title;
  box.append(heading, body);
  return box;
}

/** Placeholder rows while the list loads: the shape of what is coming, not an empty box. */
function showSkeleton(list: HTMLElement) {
  const box = document.createElement('div');
  box.className = 'cc-skel';
  box.setAttribute('aria-hidden', 'true');
  // Shaped like real rows (box, title, age) and enough of them to fill a tall panel; the list
  // clips the rest and fades it out, so it never scrolls.
  const widths = [62, 44, 71, 53, 38, 66, 49, 57, 74, 41, 60, 35];
  for (let i = 0; i < 30; i++) {
    const row = document.createElement('div');
    row.className = 'cc-skel-row';
    row.innerHTML = `<i></i><b style="width:${widths[i % widths.length]}%"></b><em></em>`;
    box.append(row);
  }
  list.replaceChildren(box);
}
