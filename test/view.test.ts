import assert from 'node:assert/strict';
import test from 'node:test';
import { DAY_MS } from '../src/cleanup/age.ts';
import { dayEnd, dayStart, defaultFilter, isFiltered, viewRows, type ViewFilter } from '../src/cleanup/view.ts';
import type { Conversation } from '../src/types/conversation.ts';

const NOW = Date.UTC(2026, 11, 4, 12);
const chat = (id: string, title: string, daysAgo: number | undefined, extra: Partial<Conversation> = {}):
  Conversation => ({
  id, title, source: 'api', isPinned: false, projectId: null,
  updatedAt: daysAgo === undefined ? undefined : NOW - daysAgo * DAY_MS, ...extra,
});
const all = [
  chat('a', 'Docker compose issue', 10),
  chat('b', 'docker: networking', 200),
  chat('c', 'JS array test', 400),
  chat('d', '', 50),
  chat('e', 'Ｄｏｃｋｅｒ full-width', 5),
  chat('f', 'Project chat', 300, { projectId: 'g-p-one' }),
  chat('g', 'No date', undefined),
  chat('h', 'Unknown membership', 20, { projectId: undefined }),
];
const view = (f: Partial<ViewFilter>) =>
  viewRows(all, { ...defaultFilter(), ...f }, 'en', NOW).map((c) => c.id);

test('the default filter shows everything, newest first, unknown dates last', () => {
  assert.deepEqual(view({}), ['e', 'a', 'h', 'd', 'b', 'f', 'c', 'g']);
  assert.equal(isFiltered(defaultFilter()), false);
  assert.equal(isFiltered({ ...defaultFilter(), sort: 'title_asc' }), false, 'sorting hides nothing');
});

test('search ignores case and width, and matches substrings', () => {
  assert.deepEqual(view({ query: 'DOCKER' }), ['e', 'a', 'b']);
  assert.deepEqual(view({ query: '  array ' }), ['c']);
  assert.deepEqual(view({ query: 'zzz' }), []);
});

test('the age chip uses the same rule as "Older than N days"', () => {
  assert.deepEqual(view({ olderThanDays: 180 }), ['b', 'f', 'c']);
  assert.deepEqual(view({ olderThanDays: 365 }), ['c']);
});

test('a date range is inclusive of both chosen days, and unknown dates never match', () => {
  const day = (daysAgo: number) => new Date(NOW - daysAgo * DAY_MS);
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  assert.deepEqual(view({ since: dayStart(iso(day(50))), before: dayEnd(iso(day(10))) }), ['a', 'h', 'd']);
  assert.ok(!view({ since: 0 }).includes('g'));
  assert.deepEqual(view({ since: dayStart(iso(day(1))), before: dayEnd(iso(day(30))) }), [], 'from after to');
});

test('day bounds follow the local calendar and reject malformed input', () => {
  const start = dayStart('2026-03-29')!;
  assert.equal(new Date(start).getHours(), 0);
  assert.equal(dayEnd('2026-03-29'), new Date(2026, 2, 30).getTime());
  assert.equal(dayStart(''), undefined);
  assert.equal(dayStart('29.03.2026'), undefined);
});

test('Project filter: "none" needs known membership; a Project matches only its chats', () => {
  assert.deepEqual(view({ project: 'g-p-one' }), ['f']);
  assert.ok(!view({ project: 'none' }).includes('f'));
  assert.ok(!view({ project: 'none' }).includes('h'), 'unknown membership is not "none"');
});

test('untitled and combined filters', () => {
  assert.deepEqual(view({ untitledOnly: true }), ['d']);
  assert.deepEqual(view({ query: 'docker', olderThanDays: 30 }), ['b']);
});

test('title sorting is locale-aware, numeric and stable', () => {
  const rows = [chat('1', 'b10', 1), chat('2', 'b9', 2), chat('3', 'B9', 3), chat('4', 'a', 4)];
  const ids = (sort: ViewFilter['sort']) =>
    viewRows(rows, { ...defaultFilter(), sort }, 'en', NOW).map((c) => c.id);
  assert.deepEqual(ids('title_asc'), ['4', '2', '3', '1']);
  assert.deepEqual(ids('title_desc'), ['1', '2', '3', '4']);
  assert.deepEqual(ids('updated_asc'), ['4', '3', '2', '1']);
});
