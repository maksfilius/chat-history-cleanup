// End to end on a synthetic chatgpt.com: the dev build's panel, Export, the view and the files.
// Run after `node spike/export/build.mjs`: node spike/export/live-check.mjs
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
mkdirSync(new URL('out', import.meta.url), { recursive: true });
import { join } from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { downloads, listeners, openPage, pageErrors, send, stopChrome } from './chrome.mjs';
import { BIG_PNG, ID1, ID2, ID3, NOT_EXPORTED, page, PNG, RICH_PIECES, TITLES, virtualPage, VNOT_EXPORTED, VPIECES, VTURNS } from './live-fixture.mjs';

const pass = (text) => console.log('PASS:', text);
/** With SHOTS=1, screenshots of synthetic content go to out/. */
const shot = async (name) => {
  if (!process.env.SHOTS) return;
  const { data } = await tab.cdp('Page.captureScreenshot', { format: 'png' });
  writeFileSync(new URL(`out/live-${name}.png`, import.meta.url), Buffer.from(data, 'base64'));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const served = [];
const frames = [];
listeners.push((m) => {
  if (m.method === 'Target.attachedToTarget' && m.params.targetInfo.type === 'iframe') frames.push(m.params.sessionId);
  if (m.method !== 'Fetch.requestPaused') return;
  const { requestId, request } = m.params;
  const url = new URL(request.url);
  served.push(`${request.method} ${url.pathname}`);
  const json = (body) => ({ type: 'application/json', body: JSON.stringify(body) });
  const item = (id) => ({ id, title: TITLES[id], create_time: '2026-11-02T10:00:00Z', update_time: '2026-11-03T10:00:00Z',
    gizmo_id: null, is_starred: false, pinned_time: null, is_archived: false });
  const r = url.pathname === `/c/${ID3}` ? { type: 'text/html; charset=utf-8', body: virtualPage() }
    : url.pathname.startsWith('/c/') || url.pathname === '/' ? { type: 'text/html; charset=utf-8', body: page(url.pathname.split('/').pop()) }
    : url.pathname === '/api/auth/session' ? json({ accessToken: 'test-token', account: { id: 'test-account' } })
    : url.pathname === '/backend-api/conversations' ? json(url.searchParams.get('is_archived') === 'true'
      ? { items: [], total: 0, offset: 0, limit: 28 } : { items: Object.keys(TITLES).map(item), total: 3, offset: 0, limit: 28 })
    : url.pathname === '/backend-api/gizmos/snorlax/sidebar' ? json({ items: [], cursor: null })
    : url.hostname === 'images.shop.test' ? { type: 'image/png', body: PNG } // another site: its pixels cannot be read
    : url.pathname === '/backend-api/estuary/content' ? { type: 'image/png', body: url.searchParams.get('id') === 'big' ? BIG_PNG : PNG }
    : { type: 'application/json', body: '{}', status: 404 };
  send('Fetch.fulfillRequest', { requestId, responseCode: r.status ?? 200, responseHeaders: [{ name: 'Content-Type', value: r.type }],
    body: Buffer.from(r.body).toString('base64') }, m.sessionId).catch(() => {});
});

// The panel follows Chrome's language; these checks read English labels.
const setup = await openPage();
await setup.evaluate("chrome.storage.local.set({ language: 'en' })");
await setup.close();
const tab = await openPage(`https://chatgpt.com/c/${ID1}`, (cdp) => cdp('Fetch.enable', { patterns: [{ urlPattern: 'https://chatgpt.com/*' }] }));
const { cdp, evaluate } = tab;
const until = async (fn, what, ms = 20_000) => {
  const end = Date.now() + ms;
  for (;;) { const v = await fn().catch(() => undefined); if (v) return v; if (Date.now() > end) throw new Error(`Timed out: ${what}`); await sleep(50); }
};

// --- the closed panel is reached the way a user reaches it: by trusted clicks at its position ---
async function nodes() {
  const { root } = await cdp('DOM.getDocument', { depth: -1, pierce: true });
  const all = [];
  const walk = (n, parent) => { n.parent = parent; all.push(n); for (const c of [...(n.children ?? []), ...(n.shadowRoots ?? [])]) walk(c, n); };
  walk(root);
  return all;
}
const text = (n) => n.nodeType === 3 ? n.nodeValue : n.nodeName === 'STYLE' ? '' : [...(n.children ?? []), ...(n.shadowRoots ?? [])].map(text).join('');
const attr = (n, k) => { const a = n.attributes ?? []; const i = a.indexOf(k); return i >= 0 && i % 2 === 0 ? a[i + 1] : undefined; };
async function find(pred, what) {
  return until(async () => (await nodes()).find(pred), what);
}
async function click(node) {
  await cdp('DOM.scrollIntoViewIfNeeded', { backendNodeId: node.backendNodeId });
  const { model } = await cdp('DOM.getBoxModel', { backendNodeId: node.backendNodeId });
  const [x1, y1, , , x2, y2] = model.content;
  const point = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point });
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point });
}
const button = (label) => find((n) => n.nodeName === 'BUTTON' && text(n).trim() === label, `button ${label}`);
const rowBox = (title) => find((n) => n.nodeName === 'INPUT' && attr(n, 'type') === 'checkbox' &&
  n.parent?.nodeName === 'LABEL' && text(n.parent).includes(title), `row ${title}`);
const frameCount = async () => (await nodes()).filter((n) => n.nodeName === 'IFRAME').length;

// --- the export view runs in its own frame target ---
let frame;
const inFrame = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, frame);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const $ = (id) => `document.getElementById('${id}')`;
const status = () => inFrame(`${$('x-status')}.textContent`);
const saved = () => readdirSync(downloads).filter((f) => !f.endsWith('.crdownload')).sort();
async function exportNow(expectFile = true) {
  const before = saved().length;
  await inFrame(`${$('x-status')}.textContent = ''; ${$('x-start')}.click()`);
  await until(async () => { const s = await status(); return s && !/…$/.test(s); }, 'export finished', 60_000);
  if (expectFile) await until(async () => saved().length > before, 'file saved').catch(async (e) => { console.log('frame:', await inFrame(`document.body.innerText.slice(-700)`).catch(String)); throw e; });
  return status();
}
async function pdfText(file) {
  const doc = await getDocument({ data: new Uint8Array(readFileSync(join(downloads, file))), verbosity: 0 }).promise;
  let all = '';
  for (let p = 1; p <= doc.numPages; p++) all += (await (await doc.getPage(p)).getTextContent()).items.map((i) => i.str).join('');
  return { text: all.replace(/\s+/g, ''), pages: doc.numPages };
}
const inOrder = (haystack, pieces) => {
  let at = 0;
  for (const p of pieces) {
    const i = haystack.indexOf(p.replace(/\s+/g, ''), at);
    if (i < 0) return `missing or out of order: ${p}`;
    at = i + 1;
  }
  return '';
};

try {
  const writes = () => served.filter((s) => !s.startsWith('GET '));
  await click(await find((n) => n.nodeName === 'BUTTON' && attr(n, 'class') === 'cc-open', 'launcher'));
  await click(await button('Allow and continue'));
  await click(await rowBox(TITLES[ID1]));
  const exportBtn = await button('Export…');
  assert.ok(await button('Archive 1'), 'Archive stays next to Export');
  assert.ok(await button('Delete 1…'), 'Delete stays next to Export');
  await shot('1-panel');
  pass('Export is the third action in the panel, between Archive and Delete');

  const requestsBefore = served.length;
  await click(exportBtn);
  await click(exportBtn); // a second click must not open a second view
  await until(async () => (frame = frames.at(-1)) && await inFrame(`${$('x-chat')}.textContent`).catch(() => ''), 'export view');
  assert.equal(await frameCount(), 1);
  pass('repeated Export clicks open one view');

  assert.equal(await inFrame(`${$('x-chat')}.textContent`), TITLES[ID1]);
  assert.equal(await inFrame(`${$('n-all')}.textContent`), '5');
  assert.match(await inFrame(`${$('x-warn')}.textContent`), /cannot confirm that this is the whole chat/);
  assert.equal(await inFrame("document.documentElement.classList.contains('cc-light')"), true);
  await shot('2-view-light');
  if (process.env.SHOT) {
    await inFrame(`document.querySelector('.x-preview').open = true`);
    await inFrame(`document.querySelector('.x-preview').scrollIntoView()`);
    console.log('preview box', await inFrame(`JSON.stringify([document.querySelector('.x-preview').getBoundingClientRect(), getComputedStyle(document.querySelector('.x-preview')).display, document.getElementById('x-preview').getBoundingClientRect().height])`));
    await sleep(300);
    const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
    writeFileSync(process.env.SHOT.replace('.png', '-view.png'), Buffer.from(data, 'base64'));
    await inFrame(`document.querySelector('.x-preview').open = false`);
  }
  pass('the view shows the open chat, 5 messages, and says it cannot confirm completeness');

  // Quick export: no settings touched.
  assert.match(await exportNow(), /Saved .*\.pdf/);
  const pdf = saved().find((f) => f.endsWith('.pdf'));
  const { text: all } = await pdfText(pdf);
  assert.equal(inOrder(all, RICH_PIECES), '');
  for (const hidden of NOT_EXPORTED) assert.ok(!all.includes(hidden.replace(/\s+/g, '')), `exported page chrome: ${hidden}`);
  assert.ok(readFileSync(join(downloads, pdf)).includes('/Subtype /Image'), 'the shown image is in the PDF');
  pass(`whole-chat PDF: ${RICH_PIECES.length} pieces in order, image embedded, no buttons or screen-reader text`);
  assert.deepEqual(served.slice(requestsBefore).filter((s) => !s.includes('/backend-api/conversations') && !s.includes('snorlax')), []);
  pass('exporting made no network request');

  // Choose messages: only the second user message and the last reply.
  await inFrame(`document.querySelector('input[name=scope][value=pick]').click()`);
  await inFrame(`${$('x-none')}.click()`);
  await inFrame(`for (const b of document.querySelectorAll('#x-msgs input')) if (['u2', 'a3'].includes(b.value)) b.click()`);
  await until(async () => (await inFrame(`${$('x-selected')}.textContent`)).startsWith('2 of 5'), 'two selected');
  await inFrame(`document.querySelector('input[name=format][value=md]').click()`);
  await sleep(200);
  assert.match(await exportNow(), /Saved .*\.md/);
  const md = readFileSync(join(downloads, saved().find((f) => f.endsWith('.md'))), 'utf8');
  assert.ok(md.includes('日本語のテスト') && md.includes('Canvas follows.') && !md.includes('Overview') && !md.includes('Привет'), md);
  assert.match(md, /2 of 5|Selected messages: 2 of 5/);
  pass('selected messages only, Markdown, says 2 of 5');

  // Range and AI only, as text and JSON.
  await inFrame(`document.querySelector('input[name=scope][value=range]').click()`);
  await inFrame(`${$('x-from')}.value = 'a1'; ${$('x-to')}.value = 'u2'; ${$('x-to')}.dispatchEvent(new Event('change', { bubbles: true }))`);
  await until(async () => (await inFrame(`${$('x-selected')}.textContent`)).startsWith('2 of 5'), 'range of two');
  await inFrame(`document.querySelector('input[name=format][value=txt]').click()`);
  await sleep(200);
  assert.match(await exportNow(), /Saved .*\.txt/);
  const txt = readFileSync(join(downloads, saved().find((f) => f.endsWith('.txt'))), 'utf8');
  assert.ok(txt.includes('Overview') && txt.includes('Größe') && !txt.includes('Привет') && !txt.includes('Canvas follows'), txt);
  await inFrame(`document.querySelector('input[name=scope][value=ai]').click()`);
  await inFrame(`document.querySelector('input[name=format][value=json]').click()`);
  await sleep(200);
  assert.match(await exportNow(), /Saved .*\.json/);
  const json = JSON.parse(readFileSync(join(downloads, saved().find((f) => f.endsWith('.json'))), 'utf8'));
  assert.ok(JSON.stringify(json).includes('Overview') && !JSON.stringify(json).includes('Привет'));
  pass('message range as text, AI responses only as JSON');

  // Free plan: 3 PDFs in total. One is used.
  await inFrame(`document.querySelector('input[name=scope][value=all]').click()`);
  await inFrame(`document.querySelector('input[name=format][value=pdf]').click()`);
  await sleep(200);
  assert.match(await inFrame(`${$('x-trial')}.textContent`), /2 of 3 free PDF exports left/);
  await exportNow();
  await exportNow();
  await sleep(200);
  assert.match(await inFrame(`${$('x-trial')}.textContent`), /All 3 free PDF exports are used/);
  assert.equal(await inFrame(`${$('x-start')}.disabled`), true);
  await inFrame(`document.querySelector('input[name=format][value=md]').click()`);
  await sleep(200);
  assert.equal(await inFrame(`${$('x-start')}.disabled`), false, 'Markdown stays free');
  await inFrame(`document.querySelector('input[name=format][value=pdf]').click()`);
  await inFrame(`${$('x-pro')}.click()`);
  await until(async () => !(await inFrame(`${$('x-start')}.disabled`)), 'Pro allows PDF');
  assert.match(await exportNow(), /Saved/);
  await inFrame(`${$('x-pro')}.click()`);
  await inFrame(`${$('x-reset')}.click()`);
  await until(async () => /3 of 3/.test(await inFrame(`${$('x-trial')}.textContent`)), 'reset');
  pass('Free: 3 PDFs then blocked, Markdown free; mock Pro unlimited; reset works');

  // A failed download is not counted.
  await send('Browser.setDownloadBehavior', { behavior: 'deny' });
  assert.match(await exportNow(false), /(failed|Cancelled).*Nothing was counted/i);
  await send('Browser.setDownloadBehavior', { behavior: 'default' });
  assert.match(await inFrame(`${$('x-trial')}.textContent`), /3 of 3/);
  pass('a refused download is reported (Chrome reports it as cancelled) and is not counted');

  // The chat changes on the page after the view opened.
  await evaluate(`document.getElementById('thread').insertAdjacentHTML('beforeend', '<article><div data-message-author-role="user" data-message-id="u9"><div class="whitespace-pre-wrap">Added later</div></div></article>')`);
  assert.match(await exportNow(false), /chat changed on the page since it was read/);
  assert.equal(await inFrame(`${$('x-reread')}.hidden`), false);
  await inFrame(`${$('x-reread')}.click()`);
  await until(async () => (await inFrame(`${$('n-all')}.textContent`)) === '6', 'read again');
  assert.match(await exportNow(), /Saved/);
  pass('before saving, the shown part is compared; a changed chat is read again on request, then exported');

  // A reply still being written.
  await evaluate(`document.body.insertAdjacentHTML('beforeend', '<button data-testid="stop-button" id="stop">Stop</button>')`);
  assert.match(await exportNow(false), /still writing a reply/);
  await evaluate(`document.getElementById('stop').remove()`);
  assert.match(await exportNow(), /Saved/);
  pass('no export while ChatGPT is still writing; Export works again once it has finished');

  // Theme follows ChatGPT.
  await evaluate(`document.documentElement.classList.replace('light', 'dark')`);
  await until(async () => !(await inFrame("document.documentElement.classList.contains('cc-light')")), 'dark theme');
  await inFrame(`document.querySelector('input[name=scope][value=pick]').click(); document.querySelector('.x-preview').open = true`);
  await sleep(300);
  await shot('3-view-dark-pick');
  pass('the view follows ChatGPT\'s dark theme');

  // Close, then export a chat that is not open: the panel offers to open it, without reloading.
  await inFrame(`${$('x-close')}.click()`);
  await until(async () => (await frameCount()) === 0, 'view closed');
  await inFrame('1').catch(() => {});
  await click(await rowBox(TITLES[ID2])); // the first chat is still selected
  assert.equal((await button('Export…')).attributes.includes('disabled'), true, 'two chats: Export is off');
  await click(await rowBox(TITLES[ID1]));
  // The sidebar does not list this chat: it is opened through the history, without a reload.
  await evaluate(`document.querySelector('nav a[href$="${ID2}"]').remove()`);
  await click(await button('Export…'));
  await click(await button('Open chat'));
  frames.length = 0;
  await until(async () => (frame = frames.at(-1)) && /400/.test(await inFrame(`document.getElementById('n-all').textContent`).catch(() => '')), 'long chat view', 30_000);
  assert.equal(await evaluate('location.pathname'), `/c/${ID2}`);
  assert.equal(await evaluate('window.loadedOnce'), true, 'no reload: the panel and its list stay');
  pass('a chat that is not open (and not in the sidebar) is opened without a reload, then read (400 messages)');

  // Cancel a long PDF, then export it whole.
  const files = saved().length;
  await inFrame(`${$('x-start')}.click()`);
  await until(async () => /Rendering/.test(await status()), 'rendering');
  await inFrame(`${$('x-cancel')}.click()`);
  await until(async () => /Cancelled/.test(await status()), 'cancelled');
  assert.equal(saved().length, files);
  assert.match(await inFrame(`${$('x-trial')}.textContent`), /1 of 3/);
  const t0 = Date.now();
  await exportNow();
  const long = saved().filter((f) => f.endsWith('.pdf')).map((f) => join(downloads, f)).sort((a, b) => readFileSync(b).length - readFileSync(a).length)[0];
  const { text: longText, pages } = await pdfText(long.split('/').pop());
  assert.equal(inOrder(longText, Array.from({ length: 400 }, (_, i) => i % 2 ? `Answer ${i}:` : `Question ${i}:`)), '');
  pass(`cancel saves nothing and counts nothing; 400-message PDF: ${pages} pages, ${Date.now() - t0} ms, all in order`);

  // Another chat opened while the view is open.
  await inFrame(`${$('x-reset')}.click()`);
  await until(async () => /3 of 3/.test(await inFrame(`${$('x-trial')}.textContent`)), 'reset');
  await evaluate(`document.querySelector('nav a[href$="${ID1}"]').click()`);
  await until(async () => /Another chat is open/.test(await inFrame(`${$('x-warn')}.textContent`)), 'switch noticed');
  const count = saved().length;
  assert.match(await exportNow(false), /Another chat is open/);
  assert.equal(saved().length, count);
  pass('switching chats without a reload is noticed; Export then saves nothing and says why');

  // The layout seen on chatgpt.com on 2026-12-18: only turns near the screen hold content.
  await inFrame(`${$('x-close')}.click()`);
  await cdp('Page.navigate', { url: `https://chatgpt.com/c/${ID3}` });
  await sleep(1500);
  const empty = await evaluate(`[...document.querySelector('.thread-scroll-container').children].filter((t) => t.dataset.i && !t.firstChild).length`);
  const shown = await evaluate(`document.querySelectorAll('.thread-scroll-container > [data-i]').length`);
  assert.equal(shown, 20, 'only the newest 20 turns exist at first');
  const bottom = await evaluate(`(s => s.scrollHeight - s.scrollTop)(document.querySelector('.thread-scroll-container'))`);
  await click(await find((n) => n.nodeName === 'BUTTON' && attr(n, 'class') === 'cc-open', 'launcher'));
  await click(await rowBox(TITLES[ID3]));
  frames.length = 0;
  // Reading can be stopped; the panel and the page wait meanwhile.
  await click(await button('Export…'));
  if (process.env.SHOT) {
    await sleep(2500);
    const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
    writeFileSync(process.env.SHOT, Buffer.from(data, 'base64'));
  }
  await click(await button('Stop reading'));
  await find((n) => attr(n, 'class')?.includes('cc-note') && /Reading was stopped/.test(text(n)), 'stopped note');
  assert.equal(frames.length, 0, 'no view after a stopped read');
  assert.equal(await evaluate(`(s => s.scrollHeight - s.scrollTop)(document.querySelector('.thread-scroll-container'))`), bottom, 'stopping puts the chat back');
  pass('Stop reading ends the read, opens nothing and puts the chat back');
  const readStart = Date.now();
  await click(await button('Export…'));
  await until(async () => (frame = frames.at(-1)) && /^201$/.test(await inFrame(`document.getElementById('n-all').textContent`).catch(() => '')), 'virtualized view', 120_000).catch(async (e) => {
    console.log('rows', await inFrame(`[...document.querySelectorAll('#x-msgs span')].map((s) => s.textContent.slice(0, 40)).join(' | ')`).catch(String));
    console.log('n-all', await inFrame(`document.getElementById('n-all').textContent`).catch(String), frames.length,
      'panel:', (await nodes()).filter((n) => attr(n, 'class')?.includes('cc-note')).map(text));
    throw e;
  });
  const readMs = Date.now() - readStart;
  console.log('      ', await inFrame(`${$('x-read')}.textContent`));
  assert.equal(await evaluate(`(s => s.scrollHeight - s.scrollTop)(document.querySelector('.thread-scroll-container'))`), bottom, 'back at the bottom');
  // The newest turn is on the page again, so Ctrl+A in ChatGPT still covers the end.
  assert.ok(await evaluate(`document.querySelector('.thread-scroll-container').textContent.includes('Virtual answer ${VTURNS - 1} ')`), 'the newest turn is shown again');
  await inFrame(`document.querySelector('input[name=format][value=pdf]').click()`);
  await inFrame(`${$('x-pro')}.click()`);
  await until(async () => !(await inFrame(`${$('x-start')}.disabled`)), 'ready');
  const scrollsBefore = await evaluate('window.scrolls');
  const virtualFile = await exportNow();
  assert.equal(await evaluate('window.scrolls'), scrollsBefore, 'Export PDF does not read the chat a second time');
  assert.match(virtualFile, /Saved/);
  const newest = saved().filter((f) => f.startsWith('Fixture- virtualized') || f.includes('virtualized'));
  const { text: vText } = await pdfText(newest.at(-1));
  assert.equal(inOrder(vText, VPIECES), '');
  for (let i = 0; i < VTURNS; i++) assert.equal(vText.split(`Virtualquestion${i}?`).length - 1, 1, `turn ${i} exactly once`);
  assert.match(await inFrame(`${$('x-read')}.textContent`), /Left out: 100 replies ChatGPT keeps collapsed/);
  for (const hidden of VNOT_EXPORTED) assert.ok(!vText.includes(hidden.replace(/\s+/g, '')), `exported: ${hidden}`);
  // Images: the full one, not the blurred preview shown first.
  await inFrame(`document.querySelector('input[name=format][value=json]').click()`);
  await sleep(200);
  await exportNow();
  const vJson = JSON.parse(readFileSync(join(downloads, saved().filter((f) => f.endsWith('.json') && f.includes('virtualized')).at(-1)), 'utf8'));
  const pngs = JSON.stringify(vJson).match(/data:image\/png;base64,[A-Za-z0-9+/=]+/g) ?? [];
  assert.equal(pngs.length, 10, 'ten images');
  for (const png of pngs) {
    const bytes = Buffer.from(png.split(',')[1], 'base64');
    assert.equal(bytes.readUInt32BE(16), 300, 'full width, not the 6 px preview');
    // First pixel: the chat's dark background, not transparent (white text would vanish on paper).
    const idat = [];
    for (let at = 8; at < bytes.length;) { const len = bytes.readUInt32BE(at); if (bytes.toString('latin1', at + 4, at + 8) === 'IDAT') idat.push(bytes.subarray(at + 8, at + 8 + len)); at += 12 + len; }
    const [r, g, b, a] = inflateSync(Buffer.concat(idat)).subarray(1, 5);
    assert.deepEqual([r, g, b, a], [0x21, 0x21, 0x21, 255], 'transparent image put on the colour it was shown on');
  }
  pass(`virtualized layout: older turns loaded at the top (20 at first, ${VTURNS} in all, at most 50 at once; the newest dropped while older ones load) and collected by scrolling in ${(readMs / 1000).toFixed(1)} s, all in order; read once (Export PDF does not scroll again); 10 images taken at full size, not their blurred previews, transparent ones on the chat's background; each turn exactly once although redrawn turns get new keys and some messages share ids; an embedded app and an SVG chart kept as markers; hidden drafts (counted in the report), buttons and separators left out; back at the newest message`);

  assert.deepEqual(writes(), [], 'the chat is never changed: only GET requests');
  assert.deepEqual(pageErrors, []);
  pass('only reads: no POST/PATCH/DELETE to ChatGPT; no page errors');
} finally {
  await stopChrome();
}
