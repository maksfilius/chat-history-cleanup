import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strToU8, zipSync, type Zippable } from 'fflate';
import { BranchChoiceError, parseConversation, type Block } from '../src/export/domain.ts';
import { openArchive } from '../src/export/archive.ts';
import { openZip } from '../src/export/zip.ts';

// The shapes follow public descriptions of the export, not a real archive.
type Raw = Record<string, unknown>;
const say = (role: string, content: Raw | string, extra: Raw = {}) => ({
  author: { role }, recipient: 'all', create_time: 1767348000.5, metadata: {},
  content: typeof content === 'string' ? { content_type: 'text', parts: [content] } : content, ...extra,
});
/** A chat whose messages follow one another. */
const chat = (messages: (Raw | null)[], extra: Raw = {}) => {
  const mapping = Object.fromEntries(messages.map((message, i) =>
    [`n${i}`, { id: `n${i}`, parent: i ? `n${i - 1}` : null, children: [], message }]));
  return { conversation_id: 'c1', title: 'Chat', create_time: 1767348000, current_node: `n${messages.length - 1}`, mapping, ...extra };
};
const zip = (files: Zippable) => new Blob([zipSync(files) as BlobPart]);
const json = (v: unknown) => strToU8(JSON.stringify(v));
const open = async (...chats: unknown[]) => openArchive(zip({ 'conversations.json': json(chats) }));
const parsed = async (messages: (Raw | null)[], extra?: Raw) => parseConversation((await open(chat(messages, extra))).chats[0]!.source());
const text = (blocks: Block[]) => blocks.map((b) => b.kind === 'markdown' ? b.text : b.kind).join('|');

test('archive: visible messages of the current branch, in order', async () => {
  const c = await parsed([null, say('system', ''), say('user', 'Hi'), say('assistant', 'Hello')]);
  assert.deepEqual(c.messages.map((m) => [m.role, text(m.blocks)]), [['user', 'Hi'], ['assistant', 'Hello']]);
  assert.equal(c.createdAt, '2026-01-02T10:00:00.000Z');
  assert.equal(c.messages[0]!.createdAt, '2026-01-02T10:00:00.500Z');
  assert.equal(c.coverage, 'unknown');
  assert.doesNotMatch(c.warnings.join(), /Left out|other versions/i);
});

test('archive: an edited question keeps only the shown version; no current_node asks', async () => {
  const c = chat([null, say('user', 'old'), say('assistant', 'old answer')]);
  Object.assign(c.mapping, {
    e1: { id: 'e1', parent: 'n0', message: say('user', 'new') }, e2: { id: 'e2', parent: 'e1', message: say('assistant', 'new answer') },
  });
  const shown = parseConversation((await open({ ...c, current_node: 'e2' })).chats[0]!.source());
  assert.deepEqual(shown.messages.map((m) => text(m.blocks)), ['new', 'new answer']);
  assert.match(shown.warnings.join(), /other versions/i);
  const { chats } = await open({ ...c, current_node: null });
  assert.throws(() => parseConversation(chats[0]!.source()), BranchChoiceError);
});

test('archive: hidden content never reaches the document but is counted', async () => {
  const c = await parsed([
    say('user', { content_type: 'user_editable_context', user_profile: 'SECRET' }),
    say('user', 'SECRET', { metadata: { is_visually_hidden_from_conversation: true } }),
    say('user', 'Question'),
    say('assistant', { content_type: 'thoughts', thoughts: [{ summary: 'SECRET', content: 'SECRET' }] }),
    say('assistant', 'SECRET', { channel: 'analysis' }),
    say('assistant', { content_type: 'code', language: 'python', text: 'SECRET' }, { recipient: 'python' }),
    say('tool', { content_type: 'execution_output', text: 'SECRET' }),
    say('assistant', 'Answer'),
  ]);
  assert.deepEqual(c.messages.map((m) => text(m.blocks)), ['Question', 'Answer']);
  assert.doesNotMatch(JSON.stringify(c), /SECRET/);
  assert.match(c.warnings.join(), /Left out: 2 hidden message, 2 reasoning note, 2 tool step/);
});

test('archive: images, files, canvas and unknown content become blocks or markers', async () => {
  const c = await parsed([
    say('user', { content_type: 'multimodal_text', parts: [
      { content_type: 'image_asset_pointer', asset_pointer: 'file-service://file-Ab1' }, 'Look', { content_type: 'audio_transcription', text: 'spoken' }, { content_type: 'hologram' },
    ] }, { metadata: { attachments: [{ id: 'file-Ab1', name: 'cat.png' }, { id: 'file-Zz9', name: 'report.pdf' }] } }),
    say('tool', { content_type: 'multimodal_text', parts: [{ content_type: 'image_asset_pointer', asset_pointer: 'sediment://file_00ff?x=1', metadata: { dalle: { prompt: 'a dog' } } }] }),
    say('assistant', { content_type: 'code', text: '{"name":"Letter","type":"document","content":"x"}' }, { recipient: 'canmore.create_textdoc' }),
    say('assistant', { content_type: 'brand_new', data: 1 }),
    say('assistant', { content_type: 'code', language: 'js', text: 'a = `b`' }),
  ]);
  assert.deepEqual(c.messages[0]!.blocks, [
    { kind: 'image', alt: 'cat.png', assetId: 'file-Ab1' }, { kind: 'markdown', text: 'Look' }, { kind: 'markdown', text: 'spoken' },
    { kind: 'unsupported', originalType: 'hologram' }, { kind: 'unsupported', originalType: 'attachment', description: 'report.pdf' },
  ]);
  assert.deepEqual([c.messages[1]!.role, ...c.messages[1]!.blocks], ['assistant', { kind: 'image', alt: 'a dog', assetId: 'file_00ff' }]);
  assert.deepEqual(c.messages[2]!.blocks, [{ kind: 'unsupported', originalType: 'canvas', description: 'Letter' }]);
  assert.deepEqual(c.messages[3]!.blocks, [{ kind: 'unsupported', originalType: 'brand_new' }]);
  assert.equal(text(c.messages[4]!.blocks), '```js\na = `b`\n```');
});

test('archive: citation codes become numbered sources', async () => {
  const cite = '\ue200cite\ue202turn0search0\ue202turn0search1\ue201';
  const entity = '\ue200entity\ue202["city","Paris"]\ue201';
  const c = await parsed([
    say('assistant', `In ${entity} it rains ${cite}. Lost \ue200cite\ue202turn9\ue201`, { metadata: { content_references: [
      { matched_text: cite, type: 'grouped_webpages', items: [{ title: 'One', url: 'https://e.com/1' }, { title: 'Two', url: 'https://e.com/2' }] },
      { matched_text: entity, type: 'entity', name: 'Paris' }, { matched_text: ' ', type: 'sources_footnote' },
    ] } }),
    say('assistant', 'Old 【3†source】 style', { metadata: { citations: [{ start_ix: 4, end_ix: 14, metadata: { title: 'Three', url: 'https://e.com/3' } }] } }),
  ]);
  const [first, second] = c.messages.map((m) => m.blocks[0] as Block & { kind: 'markdown' });
  assert.equal(first!.text, 'In Paris it rains 【1】【2】. Lost [source not available]');
  assert.deepEqual(first!.citations, [{ marker: '【1】', title: 'One', url: 'https://e.com/1' }, { marker: '【2】', title: 'Two', url: 'https://e.com/2' }]);
  assert.equal(second!.text, 'Old 【1】 style');
  assert.equal(second!.citations![0]!.url, 'https://e.com/3');
});

test('archive: split files, folders and repeated chats', async () => {
  const c = (id: string, title: string, update_time = 1) => chat([say('user', 'x')], { conversation_id: id, title, update_time });
  const a = await openArchive(zip({
    'export/conversations-10.json': json([c('c', 'C')]), 'export/conversations-2.json': json([c('a', 'old'), c('b', 'B')]),
    'export/conversations-11.json': json([c('a', 'A', 5), 'junk']), 'export/shared_conversations.json': json([{ id: 'no' }]),
    'export_manifest.json': json({ export_files: [{ path: 'conversations-2.json' }, { path: 'conversations-12.json' }] }),
  }));
  assert.deepEqual(a.chats.map((x) => x.title).sort(), ['A', 'B', 'C']);
  assert.match(a.warnings.join(), /1 entr.*not a chat/);
  assert.match(a.warnings.join(), /conversations-12\.json/);
});

test('archive: labels and a plain JSON file', async () => {
  const a = await openArchive(new Blob([JSON.stringify([chat([say('user', 'x')], { is_archived: true, gizmo_id: 'g-p-1' })])]));
  assert.deepEqual([a.chats[0]!.archived, a.chats[0]!.inProject], [true, true]);
});

test('archive: an image is found by its id anywhere in the ZIP', async () => {
  const a = await openArchive(zip({
    'conversations.json': json([chat([say('user', 'x')])]),
    'file-Ab1-cat.png': strToU8('cat'), 'file-Ab12-dog.png': strToU8('dog'), 'dalle/file_00ff.dat': strToU8('raw'),
  }));
  const read = async (id: string) => { const b = await a.readAsset(id); return b && new TextDecoder().decode(b); };
  assert.equal(await read('file-Ab1'), 'cat');
  assert.equal(await read('file_00ff'), 'raw');
  assert.equal(await read('file-Ab'), undefined, 'a part of an id is another file');
});

test('archive: wrong and damaged files are explained', async () => {
  await assert.rejects(openArchive(new Blob(['hello'])), /not a ChatGPT export/i);
  await assert.rejects(openArchive(new Blob(['[]'])), /no chats/i);
  await assert.rejects(openArchive(zip({ 'photo.txt': strToU8('x') })), /no conversations/i);
  const whole = new Uint8Array(await zip({ 'conversations.json': json([chat([say('user', 'x')])]) }).arrayBuffer());
  await assert.rejects(openArchive(new Blob([whole.slice(0, -30)])), /damaged|incomplete/i);
});

test('zip: a file larger than it declares is refused', async () => {
  const bytes = zipSync({ 'a.txt': new Uint8Array(100_000) });
  const z = await openZip(new Blob([bytes as BlobPart]));
  assert.equal((await z.read('a.txt', 100_000)).length, 100_000);
  await assert.rejects(z.read('a.txt', 1000), /too large/);
  // Lie about the size in the central directory: the unpacked stream must still be cut off.
  const at = Buffer.from(bytes).lastIndexOf(Buffer.from([0x50, 0x4b, 1, 2]));
  new DataView(bytes.buffer, bytes.byteOffset).setUint32(at + 24, 10, true);
  await assert.rejects((await openZip(new Blob([bytes as BlobPart]))).read('a.txt', 1000), /damaged/);
});
