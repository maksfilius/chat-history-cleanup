import type { Conversation } from '../types/conversation.ts';
import { olderThan, untitled } from './filters.ts';

export type SortKey = 'updated_desc' | 'updated_asc' | 'title_asc' | 'title_desc';
export const SORT_KEYS: readonly SortKey[] = ['updated_desc', 'updated_asc', 'title_asc', 'title_desc'];

/**
 * What the list shows. Filtering never selects or deselects anything by itself, and it is a
 * plain object so a later "saved filter" is just this value in storage.
 */
export interface ViewFilter {
  query: string;
  /** An age chip: the same rule as "Older than N days", so counts and meaning do not drift. */
  olderThanDays?: number;
  /** Last activity at or after this instant (start of the chosen local day). */
  since?: number;
  /** Last activity strictly before this instant (start of the day AFTER the chosen end day). */
  before?: number;
  /** 'any', 'none' (known not to be in a Project) or one Project id. */
  project: string;
  untitledOnly: boolean;
  sort: SortKey;
}

export const defaultFilter = (): ViewFilter =>
  ({ query: '', project: 'any', untitledOnly: false, sort: 'updated_desc' });

/** True when the filter hides anything. Sorting alone hides nothing. */
export const isFiltered = (f: ViewFilter): boolean =>
  f.query.trim() !== '' || f.olderThanDays !== undefined || f.since !== undefined ||
  f.before !== undefined || f.project !== 'any' || f.untitledOnly;

const fold = (s: string, locale: string) => s.normalize('NFKC').toLocaleLowerCase(locale);

export function matches(c: Conversation, f: ViewFilter, locale: string, now = Date.now()): boolean {
  const query = fold(f.query.trim(), locale);
  if (query && !fold(c.title, locale).includes(query)) return false;
  if (f.olderThanDays !== undefined && !olderThan(f.olderThanDays).describe(c, now)) return false;
  if (f.untitledOnly && !untitled.describe(c, now)) return false;
  // An unknown date never matches a date condition: we do not guess a chat's age.
  if (f.since !== undefined && (c.updatedAt === undefined || c.updatedAt < f.since)) return false;
  if (f.before !== undefined && (c.updatedAt === undefined || c.updatedAt >= f.before)) return false;
  // Unknown Project membership (undefined) matches neither 'none' nor a Project.
  if (f.project === 'none' && c.projectId !== null) return false;
  if (f.project !== 'any' && f.project !== 'none' && c.projectId !== f.project) return false;
  return true;
}

/** The rows to draw, filtered and sorted. Ties keep the inventory order (sort is stable). */
export function viewRows(
  conversations: readonly Conversation[],
  f: ViewFilter,
  locale: string,
  now = Date.now(),
): Conversation[] {
  const rows = conversations.filter((c) => matches(c, f, locale, now));
  if (f.sort === 'title_asc' || f.sort === 'title_desc') {
    const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
    const dir = f.sort === 'title_asc' ? 1 : -1;
    return rows.sort((a, b) => dir * collator.compare(a.title, b.title));
  }
  const dir = f.sort === 'updated_desc' ? -1 : 1;
  // Unknown dates go last in both directions: they are neither new nor old.
  return rows.sort((a, b) => {
    if (a.updatedAt === undefined || b.updatedAt === undefined) {
      return Number(a.updatedAt === undefined) - Number(b.updatedAt === undefined);
    }
    return dir * (a.updatedAt - b.updatedAt);
  });
}

/** Local-day bounds for `<input type="date">` values ("YYYY-MM-DD"); '' clears a bound. */
export function dayStart(value: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return undefined;
  const ms = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
  return Number.isFinite(ms) ? ms : undefined;
}

/** Exclusive end of the chosen day: the start of the next local day (correct across DST). */
export function dayEnd(value: string): number | undefined {
  const start = dayStart(value);
  if (start === undefined) return undefined;
  const d = new Date(start);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
}
