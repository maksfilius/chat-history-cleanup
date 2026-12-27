// Real Chromium DOM/isolated-world checks with synthetic data and blocked page networking.
// Run after npm run build: CHROME_BIN=/path/to/chrome node test/browser-safety.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const baseline = process.argv.includes('--baseline');
const installCheck = process.argv.includes('--check-install');
const ownershipCheck = !process.argv.includes('--skip-queue-ownership');
const screenshots = process.argv.includes('--screenshots');
const profile = mkdtempSync(join(tmpdir(), 'chat-cleanup-browser-audit-'));
const browser = spawn(process.env.CHROME_BIN ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check',
  ...(installCheck ? ['--enable-unsafe-extension-debugging'] : ['--disable-extensions']),
  '--disable-background-networking', '--disable-component-update', '--disable-sync',
  '--disable-default-apps', '--host-resolver-rules=MAP * ~NOTFOUND', 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
const pending = new Map();
let seq = 0;
let buffer = '';
browser.stdio[4].on('data', chunk => {
  buffer += chunk.toString();
  let end;
  while ((end = buffer.indexOf('\0')) >= 0) {
    const message = JSON.parse(buffer.slice(0, end));
    buffer = buffer.slice(end + 1);
    if (message.method === 'Fetch.requestPaused') {
      // Give both worlds a real, identical web origin while serving no remote content.
      send('Fetch.fulfillRequest', { requestId: message.params.requestId, responseCode: 200,
        responseHeaders: [{ name: 'Content-Type', value: 'text/html' }],
        body: Buffer.from('<!doctype html><html><body></body></html>').toString('base64'),
      }, message.sessionId).catch(() => {});
      continue;
    }
    const callback = pending.get(message.id);
    if (callback) {
      pending.delete(message.id);
      message.error ? callback.reject(new Error(JSON.stringify(message.error))) : callback.resolve(message.result);
    }
  }
});
browser.stderr.on('data', () => {});
function send(method, params = {}, sessionId) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
}
const deadline = setTimeout(() => { browser.kill(); throw new Error('Browser audit timed out'); }, 30_000);
const bundle = readFileSync(new URL('../dist/content.js', import.meta.url), 'utf8');
// Archiving leaves for the page's own world; the harness runs both halves in one world so the
// postMessage protocol is still exercised end to end against the synthetic ChatGPT.
const bridgeBundle = readFileSync(new URL('../dist/pageBridge.js', import.meta.url), 'utf8');

try {
  console.log(JSON.stringify(await send('Browser.getVersion')));
  if (installCheck) {
    const installed = await send('Extensions.loadUnpacked', {
      path: fileURLToPath(new URL('../dist', import.meta.url)),
    });
    assert.equal(typeof installed.id, 'string');
    console.log('PASS: production manifest/bundle accepted as an unpacked Chrome extension');
  }
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const cdp = (method, params) => send(method, params, sessionId);
  await cdp('Network.enable');
  await cdp('Page.enable');
  await cdp('Fetch.enable', { patterns: [{ urlPattern: 'https://chatgpt.com/*' }] });
  await cdp('Page.navigate', { url: 'https://chatgpt.com/' });
  // Permit bundled data-URL images while continuing to block all remote page traffic.
  await cdp('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*'] });
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 800, deviceScaleFactor: 1, mobile: false,
  });
  const { frameTree } = await cdp('Page.getFrameTree');
  const { executionContextId } = await cdp('Page.createIsolatedWorld', {
    frameId: frameTree.frame.id, worldName: 'chat-cleanup-test',
  });
  const evaluate = async (expression, isolated = true) => {
    const result = await cdp('Runtime.evaluate', {
      expression, awaitPromise: true, returnByValue: true,
      ...(isolated ? { contextId: executionContextId } : {}),
    });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const waitFor = (expression, timeout = 2_000) => evaluate(`new Promise((resolve, reject) => {
    const started = performance.now();
    const check = () => {
      if (${expression}) return resolve(true);
      if (performance.now() - started >= ${timeout}) return reject(new Error('Timed out: ' + ${JSON.stringify(expression)}));
      setTimeout(check, 10);
    };
    check();
  })`);
  await evaluate(`
    globalThis.testRoots = [];
    const attach = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (options) {
      const root = attach.call(this, options); testRoots.push(root); return root;
    };
    globalThis.mem = {};
    // about:blank has an opaque origin, so native Web Locks reject even in Chrome. Model the
    // exclusive semantics used by the extension while keeping this audit fully offline.
    const heldLocks = new Set();
    const lockWaiters = new Map();
    Object.defineProperty(navigator, 'locks', { configurable: true, value: {
      request: async (name, options, callback) => {
        if (options?.ifAvailable && heldLocks.has(name)) return callback(null);
        while (heldLocks.has(name)) {
          await new Promise(resolve => {
            const waiters = lockWaiters.get(name) ?? [];
            waiters.push(resolve); lockWaiters.set(name, waiters);
          });
        }
        heldLocks.add(name);
        try { return await callback({ name, mode: 'exclusive' }); }
        finally {
          heldLocks.delete(name);
          for (const resolve of lockWaiters.get(name) ?? []) resolve();
          lockWaiters.delete(name);
        }
      },
    } });
    // Hold the initial language lookup to exercise an immediate click before storage resolves.
    globalThis.languageRead = new Promise(resolve => { globalThis.finishLanguageRead = resolve; });
    globalThis.chrome = { runtime: { id: 'synthetic-extension' }, storage: { local: {
      get: async key => {
        if (key === 'language') await languageRead;
        return structuredClone({ [key]: mem[key] });
      },
      set: async values => { Object.assign(mem, structuredClone(values)); },
      remove: async key => { delete mem[key]; },
    } } };
    globalThis.writes = [];
    globalThis.inventorySize = 2;
    // The first load deliberately reports one unavailable item. The usable rows and their
    // stable IDs must remain selectable while the omission is disclosed.
    globalThis.reportedInventorySize = 3;
    globalThis.rejectId = null;
    globalThis.archivedIds = new Set();
    globalThis.holdWrites = false;
    globalThis.releaseWrites = [];
    globalThis.fetch = async (path, init = {}) => {
      const url = String(path);
      const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
      if (url.includes('/api/auth/session')) return json({
        accessToken: 'synthetic-token', account: { id: 'synthetic-account' },
      });
      if (init.method === 'PATCH') {
        if (JSON.parse(init.body).is_archived) throw new Error('Archive must run in MAIN');
        writes.push({ url, body: JSON.parse(init.body) });
        if (holdWrites) await new Promise(resolve => releaseWrites.push(resolve));
        if (rejectId && url.endsWith(rejectId)) return json({ detail: { code: 'conversation_not_found' } }, 404);
        if (JSON.parse(init.body).is_archived) archivedIds.add(url.split('/').at(-1));
        if (JSON.parse(init.body).is_visible === false) {
          archivedIds.delete(url.split('/').at(-1));
          document.documentElement.dataset.testArchived = JSON.stringify(
            JSON.parse(document.documentElement.dataset.testArchived ?? '[]').filter(id => id !== url.split('/').at(-1)),
          );
        }
        return json({ success: true });
      }
      if (url.includes('/gizmos/snorlax/sidebar')) return json({ items: [], cursor: null });
      if (url.includes('/conversations?')) {
        const offset = Number(new URL(url).searchParams.get('offset'));
        return json({ total: reportedInventorySize ?? inventorySize, offset, limit: 28, items: offset ? [] : Array.from({ length: inventorySize }, (_, i) => i + 1).map(n => ({
        id: '00000000-0000-4000-8000-' + String(n).padStart(12, '0'),
        title: n === 1 ? '<img src=x onerror=alert(1)>' : 'Synthetic B',
        create_time: '2025-01-01T00:00:00Z', update_time: '2025-01-01T00:00:00Z', gizmo_id: null,
        is_starred: false, pinned_time: null, is_archived: false,
      })) });
      }
      if (url.includes('/conversation/')) {
        const id = url.split('/').at(-1);
        return (JSON.parse(document.documentElement.dataset.testArchived ?? '[]').includes(id) || archivedIds.has(id))
          ? json({ conversation_id: id, is_archived: true })
          : json({ detail: { code: 'conversation_deleted' } }, 404);
      }
      throw new Error('Unexpected synthetic request');
    };
  `);
  await evaluate(`document.body.style.background = '#212121'`);
  // A separate fetch in MAIN is essential: evaluating both bundles in the isolated world
  // used to let this test pass even when the production bridge could not work.
  await evaluate(`
    globalThis.archiveWrites = [];
    globalThis.fetch = async (path, init = {}) => {
      const json = value => new Response(JSON.stringify(value));
      if (path === '/api/auth/session') return json({
        accessToken: 'synthetic-token', account: { id: 'synthetic-account' },
      });
      if (init.method !== 'PATCH' || JSON.parse(init.body).is_archived !== true)
        throw new Error('Unexpected MAIN request');
      if (new Headers(init.headers).get('ChatGPT-Account-ID') !== 'synthetic-account')
        throw new Error('Missing account binding');
      archiveWrites.push({ path, body: JSON.parse(init.body) });
      document.documentElement.dataset.testArchived = JSON.stringify([
        ...JSON.parse(document.documentElement.dataset.testArchived ?? '[]'), path.split('/').at(-1),
      ]);
      return json({ success: true });
    };
  `, false);
  await evaluate(bridgeBundle, false);
  await evaluate(bundle);
  const snapshot = async name => {
    if (!screenshots) return;
    await evaluate(`Promise.all([...testRoots.at(-1).querySelectorAll('img.cc-logo')].map(img => img.decode()))`);
    await evaluate(`Promise.all(testRoots.at(-1).getAnimations().map(animation => animation.finished.catch(() => {})))`);
    const shot = await cdp('Page.captureScreenshot', { format: 'png' });
    const path = join(profile, name + '.png');
    writeFileSync(path, Buffer.from(shot.data, 'base64'));
    console.log('Screenshot: ' + path);
  };
  const click = async selector => {
    const point = await evaluate(`(() => {
      const el = testRoots.at(-1).querySelector(${JSON.stringify(selector)});
      if (!el) throw new Error('Missing test control');
      const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point });
    await evaluate('new Promise(resolve => setTimeout(resolve, 0))');
  };
  await click('.cc-open');
  await evaluate(`document.getElementById('chat-cleanup-root').dispatchEvent(new Event('cc-open'))`);
  assert.equal(await evaluate(`testRoots.at(-1).querySelectorAll('.cc-root').length`), 0,
    'both opening paths must wait for the persisted language');
  await evaluate('finishLanguageRead()');
  await waitFor(`testRoots.at(-1).querySelector('.cc-dlg h3') !== null`);
  assert.equal(await evaluate(`testRoots.at(-1).querySelectorAll('.cc-root').length`), 1);
  assert.equal(await evaluate(`testRoots.at(-1).host.lang`), 'en');
  assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-dlg h3').textContent`),
    'Allow access to your ChatGPT history?');
  assert.match(await evaluate(`testRoots.at(-1).querySelector('.cc-dlg p').textContent`),
    /Data is sent only to ChatGPT, never to the developer/);
  await evaluate(`testRoots.at(-1).querySelector('.cc-ok').click()`);
  assert.equal(await evaluate(`testRoots.at(-1).querySelectorAll('.cc-row').length`), 0,
    'synthetic consent must not authorize history access');
  await click('.cc-ok');
  try {
    await waitFor(`testRoots.at(-1).querySelectorAll('.cc-row').length === 2`);
  } catch (error) {
    console.log(JSON.stringify(await evaluate(`({
      consent: mem.privacyConsentVersion,
      total: testRoots.at(-1).querySelector('.cc-total')?.textContent,
      warning: testRoots.at(-1).querySelector('.cc-warn')?.textContent,
      dialog: testRoots.at(-1).querySelector('.cc-dlg h3')?.textContent,
    })`)));
    throw error;
  }
  assert.equal(await evaluate('testRoots.at(-1).querySelectorAll(".cc-row").length'), 2);
  // A first run gets no release news, but the closable first-run tip in the same place.
  await waitFor(`testRoots.at(-1).querySelector('.cc-news').hidden === false`);
  assert.match(await evaluate(`testRoots.at(-1).querySelector('.cc-news span').textContent`), /^Tip: /, 'first-run tip, not news');
  await waitFor(`mem.newsSeen === '0.3.0' && mem.firstTip === 'open'`);
  assert.match(await evaluate(`testRoots.at(-1).querySelector('.cc-warn').textContent`),
    /partial list.*2 verified conversations.*cannot be selected.*Try again$/i);
  assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-warn .cc-retry').textContent`), 'Try again');
  await click('.cc-news button');
  assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-news').hidden`), true);
  await waitFor(`mem.firstTip === 'closed'`);
  assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-ftoggle').disabled`), false,
    'age filters must remain available for safely loaded rows');
  assert.equal(await evaluate('testRoots.at(-1).querySelectorAll(".cc-t img").length'), 0, 'titles must be text');
  // ChatGPT focuses its composer from a document-level key listener. Keystrokes typed into our
  // search must reach the field and never that listener.
  await evaluate(`globalThis.pageKeys = 0; document.addEventListener('keydown', () => pageKeys++, true)`, false);
  const key = async (key, code, keyCode, text) => {
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, ...(text ? { text } : {}) });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
  };
  await click('.cc-q');
  await key('S', 'KeyS', 83, 'S');
  assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-q').value`), 'S');
  await key('Backspace', 'Backspace', 8);
  assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-q').value`), '');
  assert.equal(await evaluate('pageKeys', false), 0, 'keystrokes in our search must not reach the page');
  assert.equal(await evaluate('testRoots.at(-1).querySelectorAll(".cc-row").length'), 2);
  // Execute in the PAGE world: isolated JS globals must not be visible, shared DOM still is.
  const pageResult = await evaluate(`(async () => {
    const root = document.getElementById('chat-cleanup-root').shadowRoot;
    if (!root) return { accessible: false, devHook: typeof window.__chatCleanup };
    root.querySelector('.cc-all').click();
    root.querySelector('.cc-ft button:last-child').click();
    root.querySelector('.cc-ok').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    return { accessible: true, devHook: typeof window.__chatCleanup };
  })()`, false);
  const forgedWrites = await evaluate('writes.length');
  console.log(JSON.stringify({ pageResult, forgedWrites }));
  if (!baseline) {
    assert.equal(forgedWrites, 0, 'page-generated events must never authorize a destructive write');
    // Also exercise the event gate with a root reference obtained by the test-only harness.
    await evaluate(`testRoots.at(-1).querySelector('.cc-all').click()`);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-sel').textContent`), '0 selected');
    await click('.cc-all');
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-sel').textContent`), '2 selected');
    await snapshot('selection-buttons');
    await click('.cc-ft button:last-child');
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-dlg h3').textContent`), 'Delete 2 conversations permanently?');
    assert.equal(await evaluate(`testRoots.at(-1).querySelectorAll('.cc-dlg-items li').length`), 2);
    await evaluate(`testRoots.at(-1).querySelector('.cc-ok').click()`);
    assert.equal(await evaluate('writes.length'), 0, 'synthetic confirmation must be ignored');
    await click('.cc-cancel');
    assert.equal(await evaluate('writes.length'), 0, 'cancel must not act');
    assert.equal(await evaluate(`Boolean(testRoots.at(-1).querySelector('.cc-dlg'))`), false,
      'cancel must close the review');
    await click('.cc-row');
    await click('.cc-ft button:last-child');
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-dlg h3').textContent`), 'Delete 1 conversation permanently?');
    await click('.cc-ok');
    await waitFor('writes.length === 1');
    const writes = await evaluate('globalThis.writes');
    assert.equal(writes.length, 1);
    assert.ok(writes[0].url.endsWith('00000000-0000-4000-8000-000000000002'));
    assert.deepEqual(writes[0].body, { is_visible: false });
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-sum').checkVisibility()`), false);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-sum').inert`), true);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-all').disabled`), true);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-lhd').inert`), true);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-stat').textContent`), '1 chat deleted');
    assert.equal(await evaluate(`Boolean(testRoots.at(-1).querySelector('.cc-success .cc-check'))`), true);
    assert.equal(await evaluate(`testRoots.at(-1).activeElement?.className`), 'cc-back');
    // Exercise the selection guard directly: even a stale handler cannot select hidden chats.
    await evaluate(`testRoots.at(-1).querySelector('.cc-all').onchange()`);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-all').checked`), false);
    await snapshot('deletion-complete');
    await click('.cc-back');
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-sum').checkVisibility()`), true);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-sum').inert`), false);
    assert.equal(await evaluate(`testRoots.at(-1).querySelectorAll('.cc-row').length`), 1);
    assert.equal(await evaluate(`testRoots.at(-1).querySelectorAll('.cc-row input:checked').length`), 0);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-ft').hidden`), true, 'no action bar with nothing selected');
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-all').disabled`), false);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-note').hidden`), true);
    assert.equal(await evaluate(`testRoots.at(-1).activeElement?.className`), 'cc-all');
    await evaluate('reportedInventorySize = null');
    console.log('PASS: success report hides and guards selection; Back to list restores remaining chats with no hidden selection');
    // A saved record we refuse to trust must not be resumed — and must not disable the panel
    // either. Refusing the record and refusing to work are different answers; a user cannot
    // reach chrome.storage, so an unusable record has to be dismissible from here.
    await evaluate('mem.activeBatch = { version: 99 }; delete mem.newsSeen');
    await click('.cc-x');
    await click('.cc-open');
    // A returning user (consent already given) sees the release line once, until dismissed.
    await waitFor(`!testRoots.at(-1).querySelector('.cc-news').hidden`);
    await click('.cc-news button');
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-news').hidden`), true);
    await waitFor(`mem.newsSeen === '0.3.0'`);
    // Opening loads asynchronously; wait for the notice instead of assuming one tick suffices.
    await waitFor(`testRoots.at(-1).querySelector('.cc-warn').textContent.includes('could not be verified')`);
    assert.match(await evaluate(`testRoots.at(-1).querySelector('.cc-warn').textContent`), /could not be verified/);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-warn').hidden`), false);
    // No resume was offered for it.
    assert.equal(await evaluate(`Boolean(testRoots.at(-1).querySelector('.cc-dlg'))`), false);
    // Cleaning still works: selection and the destructive control stay available.
    await click('.cc-all');
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-ft button:last-child').disabled`), false,
      'a refused saved record must not brick the panel');
    assert.equal(await evaluate('globalThis.writes.length'), 1, 'and it must not act on its own');
    // Discard removes the record and only then hides the notice.
    await click('.cc-warn button');
    assert.equal(await evaluate(`'activeBatch' in mem`), false, 'discard must actually clear storage');
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-warn').hidden`), true);
    await click('.cc-lmore');
    await click('.cc-none');
    console.log('PASS: malicious title, isolated globals, synthetic selection/confirmation rejection, trusted selection, cancel, exact count and target');
    console.log('PASS: a refused saved record is not resumed, does not disable the panel, and is dismissible');
    if (ownershipCheck) {
      // Closing and reopening the panel must never create a second destructive worker: the
      // cross-tab lease cannot catch this, because the reopened panel is the same owner.
      // All requests here remain synthetic.
      await evaluate('writes = []; holdWrites = true; inventorySize = 4');
      await click('.cc-x');
      await click('.cc-open');
      await waitFor(`testRoots.at(-1).querySelectorAll('.cc-row').length === 4`);
      await click('.cc-all');
      await click('.cc-ft button:last-child');
      await click('.cc-ok');
      await waitFor('writes.length === 2');
      assert.equal(await evaluate('writes.length'), 2, 'the panel enables two deletion slots');
      assert.equal(await evaluate('new Set(writes.map(write => write.url)).size'), 2);
      assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-sum').checkVisibility()`), false,
        'selection must also be hidden while work is running');
      await click('.cc-stop');
      assert.match(await evaluate(`testRoots.at(-1).querySelector('.cc-stat').textContent`), /Stopping/);
      await click('.cc-x');
      await click('.cc-open');
      const resumeTitle = await evaluate(`testRoots.at(-1).querySelector('.cc-dlg h3')?.textContent`);
      if (resumeTitle?.startsWith('Resume')) await click('.cc-ok');
      const inFlight = await evaluate('writes');
      console.log(JSON.stringify({ ownershipCheck: 'active requests after reopen/resume', inFlight }));
      assert.equal(inFlight.length, 2, 'closing/reopening must not start another queue');
      await evaluate('holdWrites = false; releaseWrites.splice(0).forEach(resolve => resolve())');
      await waitFor(`mem.activeBatch?.ops?.filter(op => op.state === 'done').length === 2`);
      assert.equal(await evaluate('writes.length'), 2, 'Stop prevents dispatch of the other two chats');
      assert.deepEqual(await evaluate('mem.activeBatch.ops.map(op => op.state)'), ['done', 'done', 'queued', 'queued']);
      await click('.cc-x');
      await click('.cc-open');
      await waitFor(`testRoots.at(-1).querySelector('.cc-dlg h3')`);
      assert.match(await evaluate(`testRoots.at(-1).querySelector('.cc-dlg h3').textContent`), /^Resume/);
      await click('.cc-ok');
      await waitFor('writes.length === 4');
      assert.equal(await evaluate('writes.length'), 4, 'Resume sends only the remaining chats');
      assert.equal(await evaluate('new Set(writes.map(write => write.url)).size'), 4, 'no target is repeated');
      assert.equal(await evaluate(`'activeBatch' in mem`), false, 'the completed record is removed after all saves');
      assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-stat').textContent`), '4 chats deleted');
      console.log('PASS: two deletion slots, Stop, reopen ownership, durable progress and Resume without repeated targets');
    }

    await click('.cc-x');
    await evaluate(`inventorySize = 2; rejectId = '00000000-0000-4000-8000-000000000002'`);
    await click('.cc-open');
    await click('.cc-all');
    await click('.cc-ft button:last-child');
    await click('.cc-ok');
    await waitFor(`testRoots.at(-1).querySelector('.cc-result-kicker')?.textContent === 'Cleanup needs attention'`);
    assert.equal(await evaluate(`Boolean(testRoots.at(-1).querySelector('.cc-success'))`), false);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-result-kicker').textContent`), 'Cleanup needs attention');
    assert.match(await evaluate(`testRoots.at(-1).querySelector('.cc-result-copy').textContent`), /1 of 2 chats deleted. 1 failed/);
    assert.match(await evaluate(`testRoots.at(-1).querySelector('.cc-fail').textContent`), /Synthetic B — conversation no longer exists/);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-report').href`),
      'mailto:chatcleanup.support@gmail.com?subject=Chat%20Cleanup', 'a failure offers the support email');
    assert.equal(await evaluate(`Boolean(testRoots.at(-1).querySelector('.cc-review'))`), false, 'no review prompt after a failure');
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-sum').checkVisibility()`), false);
    await snapshot('partial-failure');
    await click('.cc-back');
    assert.equal(await evaluate(`testRoots.at(-1).querySelectorAll('.cc-row').length`), 1);

    // Archive gets its own accurate success copy and honors reduced-motion preferences.
    await evaluate('rejectId = null');
    await evaluate(`{
      const nav = document.createElement('nav');
      nav.id = 'archive-sidebar-fixture';
      const link = document.createElement('a');
      link.href = '/c/00000000-0000-4000-8000-000000000002';
      link.textContent = 'Synthetic B';
      nav.append(link); document.body.append(nav);
    }`);
    await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await click('.cc-all');
    await click('.cc-ft button:first-child');
    await click('.cc-ok');
    await waitFor(`testRoots.at(-1).querySelector('.cc-stat')?.textContent === '1 archive request accepted by ChatGPT'`);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-stat').textContent`), '1 archive request accepted by ChatGPT');
    assert.equal(await evaluate(`!!document.querySelector('#archive-sidebar-fixture a')`), true,
      'archive must not fake removal from ChatGPT sidebar');
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-result-kicker').textContent`), 'Wait for the chat list to update');
    assert.equal(await evaluate('archiveWrites.length', false), 1, 'archive write ran in MAIN');
    assert.equal(await evaluate('writes.some(write => write.body.is_archived)'), false,
      'isolated world never sends an archive PATCH');
    assert.match(await evaluate(`testRoots.at(-1).querySelector('.cc-result-notice').textContent`), /remain visible for several minutes/);
    assert.match(await evaluate(`testRoots.at(-1).querySelector('.cc-result-notice').textContent`), /Do not archive them again/);
    assert.match(await evaluate(`testRoots.at(-1).querySelector('.cc-result-notice').textContent`), /Archived chats/);
    assert.equal(await evaluate(`getComputedStyle(testRoots.at(-1).querySelector('.cc-check')).animationName`), 'none');
    await snapshot('archive-complete');
    await evaluate(`document.getElementById('archive-sidebar-fixture').remove()`);
    await click('.cc-back');
    assert.equal(await evaluate(`testRoots.at(-1).querySelectorAll('.cc-row').length`), 0);
    assert.equal(await evaluate(`Boolean(testRoots.at(-1).querySelector('.cc-empty'))`), true);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-all').disabled`), true);

    // A stopped batch must show the unprocessed count and must never celebrate completion.
    await click('.cc-x');
    await evaluate('inventorySize = 4; holdWrites = true');
    await click('.cc-open');
    await click('.cc-all');
    await click('.cc-ft button:last-child');
    await click('.cc-ok');
    await waitFor('releaseWrites.length === 2');
    await click('.cc-stop');
    await evaluate('holdWrites = false; releaseWrites.splice(0).forEach(resolve => resolve())');
    await waitFor(`testRoots.at(-1).querySelector('.cc-result-kicker')?.textContent === 'Cleanup paused'`);
    assert.equal(await evaluate(`Boolean(testRoots.at(-1).querySelector('.cc-success'))`), false);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-result-kicker').textContent`), 'Cleanup paused');
    assert.match(await evaluate(`testRoots.at(-1).querySelector('.cc-result-copy').textContent`), /2 of 4 chats deleted. 2 not processed/);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-sum').checkVisibility()`), false);
    await snapshot('cleanup-paused');
    console.log('PASS: partial failure and Stop show truthful reports; archive success, reduced motion and empty list work');

    // Safeguards that live in the panel's batch code, pinned before that code moves.
    const writesBefore = await evaluate('writes.length');
    const noProgress = `!testRoots.at(-1).querySelector('.cc-prog')`;
    // "Not now" keeps the unfinished batch; Discard forgets only the record and sends nothing.
    await click('.cc-x');
    await click('.cc-open');
    await waitFor(`testRoots.at(-1).querySelector('.cc-dlg h3')?.textContent.startsWith('Resume')`);
    await click('.cc-cancel');
    await waitFor(`testRoots.at(-1).querySelector('.cc-warn')?.textContent.includes('was kept')`);
    assert.equal(await evaluate(`mem.activeBatch.ops.filter(op => op.state === 'queued').length`), 2,
      'Not now keeps the saved batch');
    const savedBatch = await evaluate('mem.activeBatch');
    // A kept batch is never silently replaced: a new batch is refused before any review.
    await waitFor(`testRoots.at(-1).querySelectorAll('.cc-row input:not(:checked)').length > 0`);
    await click('.cc-row input');
    await click('.cc-ft button:last-child');
    await new Promise((resolve) => setTimeout(resolve, 400));
    assert.equal(await evaluate(`Boolean(testRoots.at(-1).querySelector('.cc-dlg'))`), false, 'no review over a kept batch');
    assert.deepEqual(await evaluate('mem.activeBatch'), savedBatch, 'the kept batch is untouched');
    assert.equal(await evaluate('writes.length'), writesBefore);
    assert.match(await evaluate(`testRoots.at(-1).querySelector('.cc-warn').textContent`), /was kept/);
    await click('.cc-row input:checked');
    await click('.cc-warn button');
    assert.equal(await evaluate(`'activeBatch' in mem`), false, 'Discard removes the record');
    assert.equal(await evaluate('writes.length'), writesBefore, 'declining and discarding send nothing');
    // A saved batch from another account is refused, never offered, and kept until discarded.
    await evaluate(`mem.activeBatch = ${JSON.stringify({ ...savedBatch, accountId: 'other-account' })}`);
    await click('.cc-x');
    await click('.cc-open');
    await waitFor(`testRoots.at(-1).querySelector('.cc-warn')?.textContent.includes('different ChatGPT account')`);
    assert.equal(await evaluate(`Boolean(testRoots.at(-1).querySelector('.cc-dlg'))`), false);
    assert.equal(await evaluate(`mem.activeBatch.accountId`), 'other-account');
    await click('.cc-warn button');
    assert.equal(await evaluate(`'activeBatch' in mem`), false);
    // Protection added (e.g. in another tab) between review and confirmation stops the batch.
    const firstId = '00000000-0000-4000-8000-000000000001';
    await waitFor(`testRoots.at(-1).querySelectorAll('.cc-row').length === 4`);
    await click('.cc-row input');
    await click('.cc-ft button:last-child');
    await evaluate(`mem.protectedChats = ['${firstId}']`);
    await click('.cc-ok');
    await waitFor(`testRoots.at(-1).querySelector('.cc-warn')?.textContent.includes('became protected')`);
    assert.equal(await evaluate('writes.length'), writesBefore, 'a newly protected chat is never sent');
    assert.equal(await evaluate(noProgress), true);
    assert.equal(await evaluate(`testRoots.at(-1).querySelector('.cc-sel').textContent`), '0 selected');
    await evaluate('mem.protectedChats = []');
    // A cleanup running in another tab (live lease) blocks this one before any write.
    await click('.cc-x');
    await click('.cc-open');
    await waitFor(`testRoots.at(-1).querySelectorAll('.cc-row').length === 4`);
    await evaluate(`mem.batchLease = { owner: 'another-tab', renewedAt: Date.now() }`);
    await click('.cc-row input');
    await click('.cc-ft button:last-child');
    await click('.cc-ok');
    await waitFor(`testRoots.at(-1).querySelector('.cc-warn')?.textContent.includes('Another ChatGPT tab')`);
    assert.equal(await evaluate('writes.length'), writesBefore, 'a held lease prevents every write');
    assert.equal(await evaluate(noProgress), true);
    assert.equal(await evaluate(`'activeBatch' in mem`), false, 'and nothing is recorded as started');
    await evaluate('delete mem.batchLease');
    // Two-tab race: another tab saves an unfinished batch while this review is open. The check
    // repeated under the exclusive lock refuses to start, and the saved record is untouched.
    await waitFor(`testRoots.at(-1).querySelectorAll('.cc-row').length === 4`);
    if (!(await evaluate(`Boolean(testRoots.at(-1).querySelector('.cc-row input:checked'))`))) await click('.cc-row input');
    await click('.cc-ft button:last-child');
    await waitFor(`testRoots.at(-1).querySelector('.cc-dlg h3')?.textContent.startsWith('Delete')`);
    await evaluate(`mem.activeBatch = ${JSON.stringify(savedBatch)}`);
    await click('.cc-ok');
    await waitFor(`testRoots.at(-1).querySelector('.cc-warn')?.textContent.includes('was kept')`);
    assert.deepEqual(await evaluate('mem.activeBatch'), savedBatch, 'a batch saved meanwhile is never overwritten');
    assert.equal(await evaluate('writes.length'), writesBefore, 'and nothing is sent');
    assert.equal(await evaluate(noProgress), true);
    assert.equal(await evaluate(`'batchLease' in mem`), false, 'the lease is given back');
    await click('.cc-warn button');
    assert.equal(await evaluate(`'activeBatch' in mem`), false);
    // A saved batch survives a failed first load: "Try again" still offers to resume it.
    await evaluate(`mem.activeBatch = ${JSON.stringify(savedBatch)}; globalThis.failLists = 1;
      { const real = fetch; fetch = (path, init) => String(path).includes('/conversations?') && failLists-- > 0
        ? Promise.resolve(new Response('{}', { status: 403 })) : real(path, init); }`);
    await click('.cc-x');
    await click('.cc-open');
    await waitFor(`testRoots.at(-1).querySelector('.cc-warn .cc-retry')`);
    assert.equal(await evaluate(`Boolean(testRoots.at(-1).querySelector('.cc-dlg'))`), false, 'nothing offered without a list');
    assert.deepEqual(await evaluate('mem.activeBatch'), savedBatch);
    await click('.cc-warn .cc-retry');
    await waitFor(`testRoots.at(-1).querySelector('.cc-dlg h3')?.textContent.startsWith('Resume')`);
    await click('.cc-cancel');
    await waitFor(`testRoots.at(-1).querySelector('.cc-warn')?.textContent.includes('was kept')`);
    assert.deepEqual(await evaluate('mem.activeBatch'), savedBatch, 'still kept after Try again and Not now');
    await click('.cc-warn button');
    assert.equal(await evaluate(`'activeBatch' in mem`), false);
    assert.equal(await evaluate('writes.length'), writesBefore);
    // Stale recovery across tabs: the record is re-read under the lock before Resume or Discard
    // acts. Another tab's discard, completion or replacement is never undone or overwritten.
    const offered = async (record) => {
      await evaluate(`mem.activeBatch = ${JSON.stringify(record)}`);
      await click('.cc-x');
      await click('.cc-open');
      await waitFor(`testRoots.at(-1).querySelector('.cc-dlg h3')?.textContent.startsWith('Resume')`);
    };
    const changedNotice = `testRoots.at(-1).querySelector('.cc-warn')?.textContent.includes('changed in another ChatGPT tab')`;
    // 1. Discarded in another tab while this Resume dialog was open.
    await offered(savedBatch);
    await evaluate(`delete mem.activeBatch`);
    await click('.cc-ok');
    await waitFor(changedNotice);
    assert.equal(await evaluate('writes.length'), writesBefore, 'no write for a discarded batch');
    assert.equal(await evaluate(`'activeBatch' in mem`), false, 'a discarded batch is not resurrected');
    assert.equal(await evaluate(noProgress), true);
    // 2. Finished in another tab: every chat settled.
    const finished = { ...savedBatch, ops: savedBatch.ops.map((op) => ({ ...op, state: 'done' })) };
    await offered(savedBatch);
    await evaluate(`mem.activeBatch = ${JSON.stringify(finished)}`);
    await click('.cc-ok');
    await waitFor(changedNotice);
    assert.equal(await evaluate('writes.length'), writesBefore, 'no write for a finished batch');
    await waitFor(`!('activeBatch' in mem) || mem.activeBatch.ops.every((op) => op.state === 'done')`);
    assert.equal(await evaluate(`Boolean(mem.activeBatch?.ops.some((op) => op.state === 'queued'))`), false,
      'its queued state is never written back');
    // 3. Replaced in another tab by a different batch: it is offered for a fresh decision.
    const replacement = { ...savedBatch, startedAt: savedBatch.startedAt + 60_000 };
    await offered(savedBatch);
    await evaluate(`mem.activeBatch = ${JSON.stringify(replacement)}`);
    await click('.cc-ok');
    await waitFor(`${changedNotice} || testRoots.at(-1).querySelector('.cc-dlg h3')?.textContent.startsWith('Resume')`);
    assert.equal(await evaluate('writes.length'), writesBefore, 'no write for a replaced batch');
    assert.deepEqual(await evaluate('mem.activeBatch'), replacement, 'the replacement is not overwritten');
    await waitFor(`testRoots.at(-1).querySelector('.cc-dlg h3')?.textContent.startsWith('Resume')`);
    await click('.cc-cancel'); // Not now: the replacement is kept, with its own Discard
    await waitFor(`testRoots.at(-1).querySelector('.cc-warn')?.textContent.includes('was kept')`);
    // 4. Stale Discard: another tab replaced the kept record, then another runs a batch.
    const newer = { ...replacement, startedAt: replacement.startedAt + 60_000 };
    await evaluate(`mem.activeBatch = ${JSON.stringify(newer)}`);
    await click('.cc-warn button');
    await waitFor(changedNotice);
    assert.deepEqual(await evaluate('mem.activeBatch'), newer, 'a stale Discard never deletes a newer record');
    await waitFor(`testRoots.at(-1).querySelector('.cc-dlg h3')?.textContent.startsWith('Resume')`);
    await click('.cc-cancel');
    await waitFor(`testRoots.at(-1).querySelector('.cc-warn')?.textContent.includes('was kept')`);
    await evaluate(`mem.batchLease = { owner: 'another-tab', renewedAt: Date.now() }`);
    await click('.cc-warn button');
    await waitFor(`testRoots.at(-1).querySelector('.cc-warn')?.textContent.includes('Another ChatGPT tab')`);
    assert.deepEqual(await evaluate('mem.activeBatch'), newer, 'no Discard while a batch runs elsewhere');
    await evaluate('delete mem.batchLease');
    await evaluate('delete mem.activeBatch');
    assert.equal(await evaluate('writes.length'), writesBefore);
    // Declining the data-access disclosure closes the panel without reading history.
    await evaluate(`delete mem.privacyConsentVersion; globalThis.listCalls = 0;
      { const real = fetch; fetch = (path, init) => {
        if (String(path).includes('/conversations?')) listCalls++; return real(path, init); }; }`);
    await click('.cc-x');
    await click('.cc-open');
    await waitFor(`testRoots.at(-1).querySelector('.cc-dlg h3')?.textContent.startsWith('Allow access')`);
    await click('.cc-cancel');
    await waitFor(`!testRoots.at(-1).querySelector('.cc-root')`);
    assert.equal(await evaluate('listCalls'), 0, 'no history request without consent');
    assert.equal(await evaluate(`'privacyConsentVersion' in mem`), false);
    console.log('PASS: Not now keeps and Discard forgets a batch; a kept batch blocks a new one, also when saved by another tab during review; Try again after a failed load still offers resume; Resume and Discard refuse a record another tab discarded, finished or replaced; other-account record refused; protection changed during review, a held lease and declined consent all prevent action');
  }
} finally {
  clearTimeout(deadline);
  await send('Browser.close').catch(() => {});
  browser.kill();
  console.log(`Disposable browser profile retained at ${profile}`);
}
