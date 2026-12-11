import { AGE_PRESETS } from '../cleanup/filters.ts';
import { dayEnd, dayStart, defaultFilter, type ViewFilter } from '../cleanup/view.ts';
import { formatNumber, lang, t } from '../i18n.ts';
import { icons } from './icons.ts';

type Age = 'any' | 'custom' | (typeof AGE_PRESETS)[number];

/** True when a filter beyond the search box is set. Sorting is not a filter. */
export const hasAdvancedFilter = (f: ViewFilter) =>
  f.olderThanDays !== undefined || f.since !== undefined || f.before !== undefined ||
  f.project !== 'any' || f.untitledOnly;

/** "YYYY-MM-DD" of a local day, for `<input type="date">`. */
const isoDay = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Search, the filters panel and the chips that show which filters are on. It only edits the
 * filter; it never selects anything (filtering and selecting are separate gestures).
 */
export function toolbar(o: {
  get(): ViewFilter;
  /** The panel stores the filter and redraws; this component repaints from `get()`. */
  set(next: ViewFilter): void;
  counts(): { age: ReadonlyMap<number, number>; untitled: number };
  projects(): readonly { id: string; name: string }[];
}) {
  const el = document.createElement('div');
  el.className = 'cc-sum';
  el.innerHTML = `
    <div class="cc-search"><span class="cc-search-ico">${icons.search}</span><input type="search" class="cc-q" autocomplete="off" spellcheck="false"><button type="button" class="cc-ftoggle" aria-expanded="false" aria-controls="cc-filters">${icons.filter}</button></div>
    <div class="cc-filters" id="cc-filters" hidden>
      <fieldset class="cc-fset"><legend></legend><div class="cc-ages"></div>
        <div class="cc-range" hidden>
          <label><span class="cc-l-from"></span><input type="date" class="cc-since" required></label>
          <label><span class="cc-l-to"></span><input type="date" class="cc-before" required></label>
        </div>
      </fieldset>
      <label class="cc-fproj"><span class="cc-l-project"></span><select class="cc-project"></select></label>
      <label class="cc-fcheck"><input type="checkbox" class="cc-untitled"><span class="cc-l-untitled"></span><b class="cc-n"></b></label>
      <div class="cc-fbtns"><button type="button" class="cc-reset"></button><button type="button" class="cc-done"></button></div>
    </div>
    <div class="cc-active" hidden></div>`;
  const $ = <T extends HTMLElement>(s: string) => el.querySelector(s) as T;
  const search = $<HTMLInputElement>('.cc-q');
  const toggle = $<HTMLButtonElement>('.cc-ftoggle');
  const panel = $<HTMLElement>('.cc-filters');
  const ageBox = $<HTMLElement>('.cc-ages');
  const range = $<HTMLElement>('.cc-range');
  const since = $<HTMLInputElement>('.cc-since');
  const before = $<HTMLInputElement>('.cc-before');
  const projectRow = $<HTMLElement>('.cc-fproj');
  const project = $<HTMLSelectElement>('.cc-project');
  const untitledBox = $<HTMLInputElement>('.cc-untitled');
  const untitledCount = $<HTMLElement>('.cc-fcheck .cc-n');
  const chips = $<HTMLElement>('.cc-active');

  search.placeholder = t('search_placeholder');
  search.setAttribute('aria-label', t('search_aria'));
  toggle.title = t('filters_toggle');
  toggle.setAttribute('aria-label', t('filters_toggle'));
  panel.setAttribute('aria-label', t('filters_toggle'));
  $<HTMLElement>('legend').textContent = t('filter_last_active');
  $<HTMLElement>('.cc-l-from').textContent = t('filter_range_from');
  $<HTMLElement>('.cc-l-to').textContent = t('filter_range_to');
  $<HTMLElement>('.cc-l-project').textContent = t('filter_project');
  $<HTMLElement>('.cc-l-untitled').textContent = t('filter_untitled_only');
  $<HTMLElement>('.cc-reset').textContent = t('filters_reset_short');
  $<HTMLElement>('.cc-done').textContent = t('filters_done');

  /** Custom range chosen but no day typed yet: nothing is filtered, the fields stay open. */
  let rangeOpen = false;
  const ages: Age[] = ['any', ...AGE_PRESETS, 'custom'];
  const radios = ages.map((age) => {
    const label = document.createElement('label');
    label.className = 'cc-radio';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'cc-age';
    input.value = String(age);
    const text = document.createElement('span');
    text.textContent = age === 'any' ? t('filter_age_any')
      : age === 'custom' ? t('filter_age_custom') : t(`rule_name_age_${age}`);
    const count = document.createElement('b');
    count.className = 'cc-n';
    label.append(input, text, count);
    input.onchange = () => chooseAge(age);
    return { age, input, count };
  });
  ageBox.replaceChildren(...radios.map((r) => r.input.parentElement as HTMLElement));

  const update = (patch: Partial<ViewFilter>) => o.set({ ...o.get(), ...patch });

  function chooseAge(age: Age) {
    rangeOpen = age === 'custom';
    if (age === 'custom') {
      update({ olderThanDays: undefined });
      since.focus();
      return;
    }
    since.value = '';
    before.value = '';
    update({ olderThanDays: age === 'any' ? undefined : age, since: undefined, before: undefined });
  }

  search.oninput = () => update({ query: search.value });
  since.onchange = () => update({ since: dayStart(since.value) });
  before.onchange = () => update({ before: dayEnd(before.value) });
  project.onchange = () => update({ project: project.value });
  untitledBox.onchange = () => update({ untitledOnly: untitledBox.checked });
  const setOpen = (open: boolean) => {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.onclick = () => setOpen(panel.hidden);
  $<HTMLButtonElement>('.cc-done').onclick = () => {
    setOpen(false);
    toggle.focus();
  };
  /** Clears the filters but keeps what the user typed and how the list is sorted. */
  const clearFilters = () => {
    rangeOpen = false;
    const f = o.get();
    o.set({ ...defaultFilter(), query: f.query, sort: f.sort });
    sync();
  };
  $<HTMLButtonElement>('.cc-reset').onclick = clearFilters;

  let projectKey = '';
  const fillProjects = () => {
    const list = o.projects();
    const key = list.map((p) => p.id).join(',');
    if (key === projectKey && project.options.length) return;
    projectKey = key;
    project.replaceChildren(
      new Option(t('filter_project_any'), 'any'),
      new Option(t('filter_project_none'), 'none'),
      ...list.map((p) => new Option(p.name, p.id)),
    );
  };

  const dateLabel = (ms: number) =>
    new Intl.DateTimeFormat(lang(), { dateStyle: 'medium' }).format(ms);

  function paintChips(f: ViewFilter) {
    const items: { text: string; remove: () => void }[] = [];
    if (f.olderThanDays !== undefined) {
      items.push({ text: t(`rule_name_age_${f.olderThanDays}`), remove: () => update({ olderThanDays: undefined }) });
    }
    if (f.since !== undefined || f.before !== undefined) {
      // `before` is the start of the day after the chosen one; show the chosen day.
      const from = f.since !== undefined ? dateLabel(f.since) : '';
      const to = f.before !== undefined ? dateLabel(f.before - 1) : '';
      const text = from && to ? `${from} – ${to}` : from ? t('chip_since', { date: from }) : t('chip_until', { date: to });
      items.push({
        text,
        remove: () => {
          rangeOpen = false;
          since.value = '';
          before.value = '';
          update({ since: undefined, before: undefined });
        },
      });
    }
    if (f.project !== 'any') {
      const name = f.project === 'none' ? t('filter_project_none')
        : t('chip_project', { name: o.projects().find((p) => p.id === f.project)?.name ?? f.project });
      items.push({ text: name, remove: () => update({ project: 'any' }) });
    }
    if (f.untitledOnly) items.push({ text: t('filter_untitled_only'), remove: () => update({ untitledOnly: false }) });

    chips.hidden = items.length === 0;
    chips.replaceChildren(...items.map((item) => {
      const chip = document.createElement('span');
      chip.className = 'cc-fchip';
      const text = document.createElement('span');
      text.textContent = item.text;
      const x = document.createElement('button');
      x.type = 'button';
      x.innerHTML = icons.x;
      x.setAttribute('aria-label', t('chip_remove', { name: item.text }));
      x.title = x.getAttribute('aria-label')!;
      x.onclick = () => {
        item.remove();
        sync();
        // The chip is gone; keep keyboard focus in the toolbar rather than losing it.
        (chips.querySelector<HTMLButtonElement>('.cc-fchip button') ?? search).focus({ preventScroll: true });
      };
      chip.append(text, x);
      return chip;
    }));
    if (items.length > 1) {
      const all = document.createElement('button');
      all.type = 'button';
      all.className = 'cc-fclear';
      all.textContent = t('filters_clear_all');
      all.onclick = () => {
        clearFilters();
        search.focus({ preventScroll: true });
      };
      chips.append(all);
    }
  }

  /** Repaints state that depends on the filter or the inventory. Never moves the caret. */
  function paint() {
    const f = o.get();
    toggle.setAttribute('aria-pressed', String(hasAdvancedFilter(f)));
    const age: Age = f.olderThanDays !== undefined ? f.olderThanDays as Age
      : rangeOpen || f.since !== undefined || f.before !== undefined ? 'custom' : 'any';
    const counts = o.counts();
    for (const r of radios) {
      r.input.checked = r.age === age;
      const n = typeof r.age === 'number' ? counts.age.get(r.age) : undefined;
      r.count.textContent = n === undefined ? '' : formatNumber(n);
    }
    range.hidden = age !== 'custom';
    fillProjects();
    projectRow.hidden = o.projects().length === 0 && f.project === 'any';
    project.value = f.project;
    untitledBox.checked = f.untitledOnly;
    untitledCount.textContent = formatNumber(counts.untitled);
    paintChips(f);
  }

  /** Puts every input back in line with the filter (after a reset from outside). */
  function sync() {
    const f = o.get();
    search.value = f.query;
    since.value = f.since !== undefined ? isoDay(f.since) : '';
    before.value = f.before !== undefined ? isoDay(f.before - 1) : '';
    if (f.since === undefined && f.before === undefined) rangeOpen = false;
    paint();
  }

  return {
    el,
    search,
    paint,
    sync,
    /** Closes the filters panel; false when it was already closed. */
    closeFilters(): boolean {
      if (panel.hidden) return false;
      setOpen(false);
      toggle.focus();
      return true;
    },
  };
}
