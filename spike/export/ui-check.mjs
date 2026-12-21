// Clicks through the prototype in real Chrome and checks the files that land on disk.
import assert from 'node:assert/strict';
import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { downloads, openPage, outside, pageErrors, rendererMemory, send, stopChrome } from './chrome.mjs';
import { FIXTURES } from './fixtures.ts';
import { verify } from './verify.mjs';

const saved = () => readdirSync(downloads).sort();
const pass = (text) => console.log('PASS:', text);
const allow = (behavior) => send('Browser.setDownloadBehavior', { behavior });
const timings = {};

const drive = ({ evaluate, ...tab }) => {
  const until = async (condition, ms = 20_000) => {
    const end = Date.now() + ms;
    while (!(await evaluate(condition))) {
      if (Date.now() > end) throw new Error(`Timed out: ${condition}; status: ${await evaluate("document.getElementById('status').textContent")}`);
      await new Promise((r) => setTimeout(r, 10));
    }
  };
  const click = (id) => evaluate(`document.getElementById('${id}').click()`);
  const status = () => evaluate("document.getElementById('status').textContent");
  const ready = () => until("document.getElementById('dialog').open && !document.getElementById('start').disabled");
  return {
    ...tab, evaluate, until, click, status, ready,
    trial: () => evaluate("document.getElementById('trial').textContent"),
    preview: () => evaluate("document.getElementById('preview').shadowRoot.textContent"),
    openChat: async (id) => {
      await evaluate(`[...document.querySelectorAll('#chats button')].find((b) => b.textContent.startsWith('${id} ·')).click()`);
      await until("!document.getElementById('quick').disabled || !document.getElementById('branch').hidden");
    },
    format: async (f) => {
      await evaluate(`document.querySelector('input[value=${f}]').click()`);
      await new Promise((r) => setTimeout(r, 150));
    },
    start: async (expected) => { await click('start'); await until(`/${expected}/.test(document.getElementById('status').textContent)`); },
  };
};
const left = (tab) => tab.evaluate('spike.quota.status().then((s) => s.remaining)');

try {
  const tab = drive(await openPage());

  // --- single chat, quick export
  await tab.openChat('S');
  await tab.click('quick');
  await tab.ready();
  assert.match(await tab.trial(), /3 free PDF exports in total\. 3 left/);
  await tab.start('Saved');
  assert.deepEqual(saved(), ['Selection.pdf']);
  let check = await verify(readFileSync(join(downloads, 'Selection.pdf')), FIXTURES.S());
  assert.deepEqual(check.problems, []);
  assert.equal(await left(tab), 2);
  pass('quick export saves a verified PDF after two clicks and counts one');

  // --- selection, preview and format changes
  await tab.click('close');
  await tab.click('customize');
  await tab.evaluate(`for (const i of [5, 2, 1]) document.querySelectorAll('#messages input')[i].click()`);
  await tab.click('export-picked');
  await tab.ready();
  const ids = ['MSG-0002-ASSISTANT', 'MSG-0003-USER', 'MSG-0006-ASSISTANT'];
  const inOrder = (text) => [...text.matchAll(/MSG-\d{4}-[A-Z]+(?=-BEGIN)/g)].map((m) => m[0]);
  for (const format of ['md', 'txt', 'json', 'pdf']) {
    await tab.format(format);
    await tab.ready();
    assert.deepEqual(inOrder(await tab.preview()), ids, `preview for ${format}`);
    await tab.start('Saved');
    const file = saved().find((f) => f.endsWith(format === 'pdf' ? '(1).pdf' : `.${format}`));
    if (format === 'pdf') {
      const part = FIXTURES.S();
      part.expected = part.expected.filter((e) => !e.message || ids.includes(e.message));
      part.extra.push('2026-01-02 Selected messages: 3 of 6 messages.');
      check = await verify(readFileSync(join(downloads, file)), part);
      assert.deepEqual(check.problems, []);
    } else assert.deepEqual(inOrder(readFileSync(join(downloads, file), 'utf8')), ids, file);
  }
  assert.equal(await left(tab), 1, 'only the PDF counts');
  pass('three picked messages: same set and order in preview, MD, TXT, JSON and PDF; format changes keep it');

  await tab.click('close');
  await tab.evaluate(`document.querySelector('[data-pick=none]').click()`);
  assert.equal(await tab.evaluate("document.getElementById('export-picked').disabled"), true);
  await tab.evaluate(`document.querySelector('[data-pick=ai]').click()`);
  assert.match(await tab.evaluate("document.getElementById('export-picked').textContent"), /\(3\)/);
  await tab.evaluate(`document.getElementById('from').selectedIndex = 5; document.getElementById('to').selectedIndex = 2; document.querySelector('[data-pick=range]').click()`);
  assert.match(await tab.evaluate("document.getElementById('export-picked').textContent"), /\(4\)/);
  pass('clear disables export; AI only and a reversed range select the right messages');

  await tab.click('quick');
  await tab.ready();
  const { data } = await tab.cdp('Page.captureScreenshot');
  writeFileSync(new URL('out/dialog.png', import.meta.url), Buffer.from(data, 'base64'));
  await tab.click('close');

  // --- changed source
  await tab.click('quick');
  await tab.ready();
  await tab.click('edit');
  const before = saved().length;
  await tab.start('has changed');
  assert.equal(saved().length, before);
  assert.match(await tab.preview(), /Added later/);
  pass('a chat changed after the preview is not exported; the new preview is shown');

  // --- refused download
  await allow('deny');
  await tab.start('Cancelled|failed');
  assert.equal(await left(tab), 1);
  console.log('     browser refused the download:', await tab.status());
  await allow('default');
  pass('a download the browser did not finish is not counted');

  // --- cancel a long render
  await tab.click('close');
  await tab.openChat('F3');
  await tab.click('quick');
  await tab.ready();
  await tab.click('start');
  await tab.until("document.getElementById('status').textContent.startsWith('rendering')");
  await new Promise((r) => setTimeout(r, 200));
  timings.cancelMs = await tab.evaluate(`(async () => { const t = performance.now(); document.getElementById('cancel').click();
    while (!document.getElementById('status').textContent.startsWith('Cancelled')) await new Promise((r) => setTimeout(r, 1)); return Math.round(performance.now() - t); })()`);
  assert.equal(saved().length, before);
  assert.equal(await left(tab), 1);
  pass(`cancelling a 500-message PDF took ${timings.cancelMs} ms and cost nothing`);

  // --- tab closed in the middle of a job
  await tab.until("!document.getElementById('start').disabled");
  await tab.click('start');
  await tab.until("document.getElementById('status').textContent.startsWith('rendering')");
  await tab.close();
  const second = drive(await openPage());
  await second.openChat('S');
  await second.click('quick');
  await second.ready();
  assert.match(await second.trial(), /1 left/);
  assert.match(await second.status(), /interrupted/);
  pass('closing the tab during an export gives the slot back and says it was interrupted');

  // --- two tabs, one slot
  const third = drive(await openPage());
  await third.openChat('F3');
  await third.click('quick');
  await third.ready();
  await third.click('start');
  await third.until("document.getElementById('status').textContent.startsWith('rendering')");
  await second.start('used up');
  await third.until("document.getElementById('status').textContent.startsWith('Saved')");
  assert.equal(await left(second), 0);
  await second.format('md');
  await second.ready();
  await second.format('pdf');
  assert.match(await second.trial(), /All 3 free PDF exports are used/);
  assert.equal(await second.evaluate("document.getElementById('start').disabled"), true);
  pass('two tabs cannot both use the last slot; at zero PDF is blocked and Markdown still works');
  await third.close();

  // --- bulk
  await second.click('close');
  await second.evaluate(`for (const b of document.querySelectorAll('#chats input')) if (b.value.startsWith('bulk')) b.click()`);
  await second.click('bulk');
  await second.until("/needs Pro/.test(document.getElementById('trial').textContent)");
  assert.equal(await second.evaluate("document.getElementById('start').disabled"), true);
  await second.click('close');
  await second.click('pro');
  await second.until("/Pro/.test(document.getElementById('plan-label').textContent)");
  assert.match(await second.evaluate("document.getElementById('bulk').textContent"), /\(5\)/, 'the selection survives the upgrade');
  await second.click('break');
  await second.click('bulk');
  await second.ready();
  await second.start('4 of 5 chats are ready');
  assert.equal(saved().filter((f) => f.endsWith('.zip')).length, 0);
  await second.click('retry');
  await second.until("/Saved a ZIP with 5 chats/.test(document.getElementById('status').textContent)");
  const zip = unzipSync(readFileSync(join(downloads, 'Chat export.zip')));
  const manifest = JSON.parse(strFromU8(zip['manifest.json']));
  assert.deepEqual([manifest.requested, manifest.exported, manifest.failed], [5, 5, 0]);
  assert.deepEqual(Object.keys(zip).sort(), ['manifest.json', ...manifest.chats.map((c) => c.file)].sort());
  assert.equal(new Set(manifest.chats.map((c) => c.file)).size, 5);
  console.log('     files:', manifest.chats.map((c) => c.file).join(', '));
  pass('five chats with equal titles: failure reported, only it retried, ZIP matches its manifest');
  await second.click('break');
  await second.start('4 of 5 chats are ready');
  await second.click('save-partial');
  await second.until("/Saved a ZIP with 4 of 5/.test(document.getElementById('status').textContent)");
  pass('a partial ZIP is saved only when asked, and says so');
  await second.click('close');
  await second.click('pro');
  assert.equal(await left(second), 0);
  pass('losing Pro restores the used-up free balance');

  // --- unknown branch
  await second.openChat('F7?');
  assert.equal(await second.evaluate("document.getElementById('quick').disabled"), true);
  await second.evaluate(`const l = document.getElementById('leaf'); l.value = 'old-answer'; l.dispatchEvent(new Event('change'))`);
  await second.until("!document.getElementById('quick').disabled");
  assert.equal(await second.evaluate("document.querySelectorAll('#messages input').length"), 4);
  pass('an unknown branch asks which version to export');
  await second.close();

  // --- official archive, in the publicly described shape
  const image = (kind) => Buffer.from(FIXTURES.F8().source.messages[0].blocks.find((b) => b.data?.includes(kind)).data.split(',')[1], 'base64');
  const imported = drive(await openPage());
  // ChatGPT stores generated pictures as WebP, which PDF cannot hold.
  const webp = Buffer.from(await imported.evaluate(`(async () => { const c = new OffscreenCanvas(40, 20); c.getContext('2d').fillRect(0, 0, 40, 20);
    const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp' })).arrayBuffer()); return btoa(String.fromCharCode(...b)); })()`), 'base64');
  const say = (role, content, metadata = {}) => ({ author: { role }, recipient: 'all', create_time: 1767348000, metadata, content });
  const pointer = (id) => ({ content_type: 'image_asset_pointer', asset_pointer: id });
  const messages = [null,
    say('user', { content_type: 'multimodal_text', parts: [pointer('file-service://file-Aa1'), 'What is this?'] }, { attachments: [{ id: 'file-Aa1', name: 'photo.png' }] }),
    say('assistant', { content_type: 'thoughts', thoughts: [] }),
    say('tool', { content_type: 'multimodal_text', parts: [pointer('sediment://file_0b'), pointer('sediment://file_gone')] }),
    say('assistant', { content_type: 'text', parts: ['Squares, see 【5†source】.'] }, { citations: [{ start_ix: 13, end_ix: 23, metadata: { title: 'Source', url: 'https://example.com/s' } }] })];
  const shard = (from, to) => strToU8(JSON.stringify(Array.from({ length: to - from }, (_, i) => ({
    conversation_id: `real-${from + i}`, title: `Imported ${from + i}`, create_time: 1767348000, update_time: 9999 - from - i, current_node: 'n4',
    mapping: Object.fromEntries(messages.map((message, n) => [`n${n}`, { id: `n${n}`, parent: n ? `n${n - 1}` : null, children: [], message }])),
  }))));
  const exportZip = join(downloads, 'chatgpt-export.zip');
  writeFileSync(exportZip, zipSync({ 'conversations-000.json': shard(0, 1000), 'conversations-001.json': shard(1000, 2000), 'file-Aa1-photo.png': image('png'), 'dalle-generations/file_0b-x.webp': webp }));
  const choose = async (path) => {
    const { root } = await imported.cdp('DOM.getDocument');
    const { nodeId } = await imported.cdp('DOM.querySelector', { nodeId: root.nodeId, selector: '#file' });
    await imported.cdp('DOM.setFileInputFiles', { nodeId, files: [path] });
  };
  const note = "document.getElementById('import-status').textContent";
  await choose(join(downloads, 'Selection.txt'));
  await imported.until(`/not a ChatGPT export/.test(${note})`);
  assert.equal(await imported.evaluate("document.querySelectorAll('#chats input').length"), 19, 'a wrong file changes nothing');
  await choose(exportZip);
  await imported.until(`/2000 chats/.test(${note})`);
  await imported.evaluate("const s = document.getElementById('search'); s.value = 'imported 1500'; s.dispatchEvent(new Event('input'))");
  assert.equal(await imported.evaluate("[...document.querySelectorAll('#chats > div')].filter((d) => !d.hidden).length"), 1);
  await imported.evaluate("[...document.querySelectorAll('#chats > div')].find((d) => !d.hidden).querySelector('button').click()");
  await imported.until("!document.getElementById('quick').disabled");
  assert.match(await imported.evaluate("document.getElementById('chat-notes').textContent"), /Left out: 1 reasoning note.*1 image/);
  await imported.click('reset');
  await imported.click('quick');
  await imported.ready();
  await imported.start('Saved');
  check = await verify(readFileSync(join(downloads, 'Imported 1500.pdf')), {
    expected: ['Imported 1500', 'User', 'photo.png', 'What is this?', 'Assistant', '[Image not included]', 'Assistant', 'Squares, see 【1】.', '【1】 Source'].map((text) => ({ kind: 'text', text })),
    links: ['https://example.com/s'], extra: ['2026-01-02'], images: 2,
  });
  assert.deepEqual(check.problems, []);
  pass('a ChatGPT export with 2,000 chats in two files: search, open, PDF with PNG and WebP images and sources');
  await imported.close();

  // --- speed and memory of repeated and large batches
  const load = drive(await openPage());
  const memory = [];
  for (let i = 0; i < 5; i++) { await load.evaluate("spike.pdf('F1', spike.DEFAULT_OPTIONS).then(() => 0)"); memory.push(Math.round(rendererMemory())); }
  timings.repeatedF1MemoryMB = memory;
  for (const count of [5, 25, 100]) {
    const [kB, ms] = await load.evaluate(`(async () => { const t = performance.now(); const n = await spike.zip(${count}); return [Math.round(n / 1024), Math.round(performance.now() - t)]; })()`);
    timings[`zip${count}`] = { ms, kB, memoryMB: Math.round(rendererMemory()) };
  }
  console.log(JSON.stringify(timings));
  assert.deepEqual(outside(), []);
  assert.deepEqual(pageErrors, []);
  pass('no request left the extension and no page error occurred');
} finally {
  // Sample files for review.
  cpSync(downloads, new URL('out/samples', import.meta.url), { recursive: true });
  await stopChrome();
}
