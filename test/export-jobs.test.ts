import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import { marked } from 'marked';
import { BranchChoiceError, DEFAULT_OPTIONS, parseConversation, type Conversation } from '../src/export/domain.ts';
import { createPlan, isStale, selectedIds, type Format, type Selection } from '../src/export/plan.ts';
import { renderText, safeFilename, validateOutput } from '../src/export/output.ts';
import { buildZip, runBatch } from '../src/export/batch.ts';
import { createQuota, FREE_PDF_TOTAL, type Grant } from '../src/export/quota.ts';
import { runExport } from '../src/export/job.ts';

const message = (id: string, text = `text-${id}`) =>
  ({ id, role: id.startsWith('u') ? 'user' : 'assistant', blocks: [{ kind: 'markdown', text }] });
const source = (extra = {}) => ({
  schemaVersion: 1, id: 's', platform: 'fixture', title: 'Chat S', expectedMessageCount: 6,
  messages: ['u1', 'a1', 'u2', 'a2', 'u3', 'a3'].map((id) => message(id)), ...extra,
});
const S = () => parseConversation(source());
const one = (text: string, extra = {}) => parseConversation(source({ messages: [message('a1', text)], expectedMessageCount: 1, ...extra }));
const plan = (c: Conversation, selection: Selection = { kind: 'all' }, format: Format = 'md') =>
  createPlan(c, selection, format, DEFAULT_OPTIONS);
const printed = async (c: Conversation, format: Format) => strFromU8(renderText(await plan(c, { kind: 'all' }, format)).bytes);

// --- source ---------------------------------------------------------------------------------

const node = (id: string, parent: string | null) => ({ ...message(id), parent });
const tree = (extra = {}) => source({
  messages: undefined, expectedMessageCount: undefined,
  nodes: [node('u1', null), node('a1', 'u1'), node('a1b', 'u1'), node('u2', 'a1b'), node('u2b', 'a1b')], ...extra,
});
test('export branch: only the selected branch is exported, in order', () => {
  const c = parseConversation(tree({ branchId: 'u2b' }));
  assert.deepEqual(c.messages.map((m) => m.id), ['u1', 'a1b', 'u2b']);
  assert.match(c.warnings.join(), /other versions/i);
});
test('export branch: an unknown branch asks instead of merging', () => {
  assert.throws(() => parseConversation(tree()), (e) => e instanceof BranchChoiceError && e.leafIds.join() === 'a1,u2,u2b');
  assert.throws(() => parseConversation(tree({ branchId: 'zzz' })), /branch/i);
  assert.throws(() => parseConversation(tree({ nodes: [node('u1', 'gone')] })), /broken/i);
  assert.throws(() => parseConversation(tree({ nodes: [node('u1', 'a1'), node('a1', 'u1')], branchId: 'a1' })), /broken/i);
});

// --- selection (S01–S08) --------------------------------------------------------------------

test('export selection: whole chat, ids, AI only and ranges keep source order', () => {
  const ids = (s: Selection) => selectedIds(S(), s).join();
  assert.equal(ids({ kind: 'all' }), 'u1,a1,u2,a2,u3,a3');
  assert.equal(ids({ kind: 'ids', ids: ['a3', 'u2', 'a1', 'a3'] }), 'a1,u2,a3');
  assert.equal(ids({ kind: 'roles', roles: ['assistant'] }), 'a1,a2,a3');
  assert.equal(ids({ kind: 'range', fromId: 'u2', toId: 'a3' }), 'u2,a2,u3,a3');
  assert.equal(ids({ kind: 'range', fromId: 'a3', toId: 'u2' }), 'u2,a2,u3,a3');
});
test('export selection: empty and unknown selections are errors', () => {
  assert.throws(() => selectedIds(S(), { kind: 'ids', ids: [] }), /nothing is selected/i);
  assert.throws(() => selectedIds(S(), { kind: 'ids', ids: ['a1', 'x9'] }), /x9/);
  assert.throws(() => selectedIds(S(), { kind: 'range', fromId: 'x9', toId: 'a1' }), /x9/);
});
test('export selection: every text format prints exactly the selected messages', async () => {
  for (const format of ['md', 'json', 'txt'] as const) {
    const out = strFromU8(renderText(await plan(S(), { kind: 'ids', ids: ['a3', 'u2', 'a1'] }, format)).bytes);
    assert.deepEqual(out.match(/text-[ua]\d/g), ['text-a1', 'text-u2', 'text-a3'], format);
    if (format !== 'json') assert.match(out, /3 of 6 messages/);
  }
});
test('export plan: is a snapshot and notices a changed source', async () => {
  const c = S();
  const p = await plan(c);
  assert.equal(await isStale(p, c), false);
  c.messages[0]!.blocks = [{ kind: 'markdown', text: 'edited' }];
  assert.equal(await isStale(p, c), true);
  assert.match(strFromU8(renderText(p).bytes), /text-u1/);
  assert.throws(() => { p.conversation.messages.pop(); }, TypeError);
});

// --- formats --------------------------------------------------------------------------------

test('export md: keeps the source and stays parseable across messages', async () => {
  const c = parseConversation(source({ expectedMessageCount: 2, messages: [
    message('u1', '# H\n\n```js\nlet a = `x`;\n\tb();'), message('a1', '| a | b |\n|---|---|\n| 1 | 2 |\n\n\\(x_1\\)\n\n<!-- open'),
  ] }));
  const out = await printed(c, 'md');
  const tokens = marked.lexer(out);
  assert.deepEqual(tokens.filter((t) => t.type === 'heading').map((t) => 'text' in t && t.text), ['Chat S', 'User', 'H', 'Assistant']);
  assert.equal((tokens.find((t) => t.type === 'code') as { text: string }).text, 'let a = `x`;\n\tb();');
  assert.equal(tokens.filter((t) => t.type === 'table').length, 1);
  assert.ok(out.includes('\\(x_1\\)'));
  assert.ok(out.includes('&lt;!-- open'), 'an open comment would hide the rest of the file');
});
test('export json: reads back as the same messages', async () => {
  const c = S();
  const back = parseConversation(JSON.parse(await printed(c, 'json')));
  assert.deepEqual(back.messages, c.messages);
  assert.equal(back.coverage, 'complete');
  const part = JSON.parse(strFromU8(renderText(await plan(c, { kind: 'ids', ids: ['a1'] }, 'json')).bytes));
  assert.equal(part.source.availableMessageCount, 6);
  assert.equal(parseConversation(part).coverage, 'unknown', 'a part must not read back as a whole chat');
});
test('export txt: readable without markup', async () => {
  const out = await printed(one('## Head\n\n**b** [site](https://e.com/x) &amp; $a_1$\n\n- one\n  - two\n\n1. n\n\n```\nif x:\n\ty\n```\n\n| k | v |\n|---|---|\n| 1 | 2 |'), 'txt');
  for (const part of ['Head\n', 'b site (https://e.com/x) & $a_1$', '- one\n  - two', '1. n', 'if x:\n\ty', 'k | v\n1 | 2']) {
    assert.ok(out.includes(part), `${part}\n---\n${out}`);
  }
  assert.doesNotMatch(out, /\*\*|##/);
});
test('export formats: omitted content is marked and reported everywhere', async () => {
  const c = parseConversation(source({ expectedMessageCount: 1, messages: [{ id: 'a1', role: 'assistant', blocks: [
    { kind: 'markdown', text: 'See 【1】.', citations: [{ marker: '【1】', title: 'Paper [x]', url: 'https://e.com/p' }] },
    { kind: 'image', alt: 'Lost photo' }, { kind: 'attachment', description: 'report.xlsx' },
  ] }] }));
  for (const format of ['md', 'txt'] as const) {
    const r = renderText(await plan(c, { kind: 'all' }, format));
    const out = strFromU8(r.bytes);
    assert.match(out, /Image not included: Lost photo/);
    assert.match(out, /not included: attachment.*report\.xlsx/);
    assert.ok(out.includes('https://e.com/p'));
    assert.ok(out.includes(format === 'txt' ? 'Paper [x]' : 'Paper &#91;x&#93;'), 'the brackets must not start a formula');
    assert.match(r.warnings.join(), /1 image.*1 attachment/);
  }
});
test('export formats: partial and unknown sources are told apart', async () => {
  const partial = parseConversation(source({ expectedMessageCount: 100 }));
  const p = await plan(partial, { kind: 'ids', ids: ['a1'] });
  assert.match(strFromU8(renderText(p).bytes), /6 of 100 messages were available/, 'not "1 of 100"');
  const unknown = parseConversation(source({ expectedMessageCount: undefined }));
  assert.equal((await plan(unknown)).conversation.coverage, 'unknown');
});

// --- files ----------------------------------------------------------------------------------

test('export filenames: unsafe, reserved, long and duplicate titles', () => {
  const taken = new Set<string>();
  const name = (t: string) => safeFilename(t, 'pdf', taken);
  assert.equal(name('../../etc/passwd'), 'etc passwd.pdf');
  assert.equal(name('a/b\\c:d*?"<>|\u0000\u202e'), 'a b c d.pdf');
  assert.equal(name('CON'), 'CON_.pdf');
  assert.equal(name(' .. '), 'conversation.pdf');
  assert.equal(name('Отчёт 日本語'), 'Отчёт 日本語.pdf');
  assert.equal(name('отчёт 日本語'), 'отчёт 日本語 (2).pdf', 'some disks ignore case');
  assert.ok(Buffer.byteLength(name('語'.repeat(500))) < 250);
});
test('export validation: broken files are refused', () => {
  const b = (s: string) => new TextEncoder().encode(s);
  assert.throws(() => validateOutput('pdf', b('<html>')), /not a valid/);
  assert.throws(() => validateOutput('pdf', b('%PDF-1.3 truncated')), /not a valid/);
  assert.throws(() => validateOutput('json', b('{')), /not a valid/);
  assert.throws(() => validateOutput('txt', b('')), /not a valid/);
  validateOutput('pdf', b('%PDF-1.3\n...\n%%EOF\n'));
});

// --- batch (J04–J06) ------------------------------------------------------------------------

const chats = () => ['Same', 'Same', '日本語', 'manifest', '../up'].map((title, i) => parseConversation(source({ id: `c${i}`, title })));
const plans = () => Promise.all(chats().map((c) => plan(c, { kind: 'all' }, 'json')));
const live = () => new AbortController().signal;
test('export zip: one file per chat plus a matching manifest', async () => {
  const items = await runBatch(await plans(), async (p) => renderText(p), live());
  const files = unzipSync(buildZip(items, 'json'));
  const manifest = JSON.parse(strFromU8(files['manifest.json']!));
  assert.deepEqual([manifest.requested, manifest.exported, manifest.failed], [5, 5, 0]);
  assert.deepEqual(manifest.chats.map((c: { file: string }) => c.file), ['Same.json', 'Same (2).json', '日本語.json', 'manifest (2).json', 'up.json']);
  assert.deepEqual(Object.keys(files).sort(), ['manifest.json', ...manifest.chats.map((c: { file: string }) => c.file)].sort());
  assert.equal(JSON.parse(strFromU8(files['Same (2).json']!)).id, 'c1');
});
test('export zip: a failure is listed and retry renders only that chat', async () => {
  const rendered: string[] = [];
  let broken = true;
  const render = async (p: Awaited<ReturnType<typeof plan>>) => {
    rendered.push(p.conversation.id);
    if (broken && p.conversation.id === 'c2') throw new Error('boom');
    return renderText(p);
  };
  const all = await plans();
  const first = await runBatch(all, render, live());
  const manifest = JSON.parse(strFromU8(unzipSync(buildZip(first, 'json'))['manifest.json']!));
  assert.deepEqual([manifest.exported, manifest.failed, manifest.chats[2].error], [4, 1, 'boom']);
  broken = false;
  rendered.length = 0;
  const second = await runBatch(all, render, live(), undefined, first);
  assert.deepEqual(rendered, ['c2']);
  assert.equal(Object.keys(unzipSync(buildZip(second, 'json'))).length, 6);
});
test('export batch: cancelling stops before the next chat and gives no result', async () => {
  const stop = new AbortController();
  let count = 0;
  await assert.rejects(runBatch(await plans(), async (p) => { if (++count === 2) stop.abort(); return renderText(p); }, stop.signal), { name: 'AbortError' });
  assert.equal(count, 2);
});

// --- free limit (Q01–Q15) -------------------------------------------------------------------

function quotaWorld() {
  const world = { stored: undefined as unknown, running: new Set<string>(), grants: [] as Grant[] };
  let tail: Promise<unknown> = Promise.resolve();
  const open = () => createQuota({
    read: async () => structuredClone(world.stored),
    write: async (v) => { world.stored = structuredClone(v); },
    exclusive: (fn) => { const next = tail.then(fn); tail = next.catch(() => {}); return next; },
    isRunning: async (id) => world.running.has(id),
    grants: async () => world.grants,
  });
  const file = async () => ({ bytes: new TextEncoder().encode('%PDF-1.3\n%%EOF'), warnings: [] as string[] });
  const run = async (overrides: Record<string, unknown> = {}, format: Format = 'pdf', quota = open()) => {
    const p = await plan(S(), { kind: 'all' }, format);
    world.running.add(p.jobId);
    const { signal = live(), ...deps } = overrides as { signal?: AbortSignal };
    try { return await runExport(p, { quota, render: file, deliver: async () => {}, ...deps }, signal); } finally { world.running.delete(p.jobId); }
  };
  return { world, open, run, left: async () => (await open().status()).remaining };
}
test('export limit: three successful PDFs in total, then none, on any day', async () => {
  const { run, left } = quotaWorld();
  assert.equal(FREE_PDF_TOTAL, 3);
  const seen = [await left()];
  for (let i = 0; i < 3; i++) { assert.equal((await run()).status, 'completed'); seen.push(await left()); }
  assert.deepEqual(seen, [3, 2, 1, 0]);
  let rendered = false;
  assert.equal((await run({ render: async () => { rendered = true; } })).status, 'limit');
  assert.equal(rendered, false, 'the limit is told before any work');
  assert.equal((await run({}, 'md', undefined)).status, 'completed');
  const realNow = Date.now;
  try { Date.now = () => realNow() + 400 * 864e5; assert.equal(await left(), 0); } finally { Date.now = realNow; }
});
test('export limit: failed, invalid and cancelled exports are free', async () => {
  const { run, left } = quotaWorld();
  const fail = (e: Error) => async () => { throw e; };
  assert.equal((await run({ render: fail(new Error('x')) })).status, 'failed');
  assert.equal((await run({ render: async () => ({ bytes: new Uint8Array(), warnings: [] }) })).status, 'failed');
  assert.equal((await run({ deliver: fail(new Error('disk full')) })).status, 'failed');
  assert.equal((await run({ deliver: fail(new DOMException('no', 'AbortError')) })).status, 'cancelled');
  const stop = new AbortController();
  stop.abort();
  assert.equal((await run({ signal: stop.signal })).status, 'cancelled');
  assert.equal(await left(), 3);
});
test('export limit: repeating one job never counts twice', async () => {
  const { open, left } = quotaWorld();
  const q = open();
  for (let i = 0; i < 2; i++) { assert.equal(await q.reserve('job'), true); await q.commit('job'); await q.commit('job'); }
  assert.equal(await left(), 2);
});
test('export limit: two tabs cannot both take the last slot', async () => {
  const { world, open, run, left } = quotaWorld();
  await run(); await run();
  world.running.add('x').add('y');
  assert.deepEqual((await Promise.all([open().reserve('x'), open().reserve('y')])).sort(), [false, true]);
  assert.equal(await left(), 0);
});
test('export limit: a crashed export gives its slot back once and is reported', async () => {
  const { world, open, left } = quotaWorld();
  world.running.add('dead');
  await open().reserve('dead');
  assert.equal(await left(), 2);
  world.running.delete('dead');
  const after = await open().status();
  assert.deepEqual([after.remaining, after.interrupted], [3, 1]);
  assert.equal((await open().status()).interrupted, 0);
});
test('export limit: Pro has no count, and losing it restores the old balance', async () => {
  const { world, open, run, left } = quotaWorld();
  await run();
  world.grants = ['pdf.unlimited', 'bulk.zip'];
  for (let i = 0; i < 5; i++) assert.equal((await run()).status, 'completed');
  assert.equal(await left(), Infinity);
  world.grants = [];
  assert.equal(await left(), 2);
  assert.deepEqual((await open().status()).grants, []);
});
test('export limit: damaged storage does not crash or go negative', async () => {
  const { world, left } = quotaWorld();
  for (const bad of ['x', { used: 5 }, { used: ['a', 'b', 'c', 'd'], reserved: null }]) {
    world.stored = bad;
    assert.ok(await left() >= 0);
  }
});
