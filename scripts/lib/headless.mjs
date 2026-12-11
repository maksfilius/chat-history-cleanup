// Disposable headless Chrome over the DevTools pipe. Network is blocked unless `allowNetwork`.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function launch({ width = 1280, height = 800, scale = 1, timeout = 120_000 } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'chat-cleanup-render-'));
  const browser = spawn(process.env.CHROME_BIN ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
    '--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--hide-scrollbars',
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--font-render-hinting=none',
    '--disable-background-networking', '--disable-component-update', '--disable-sync',
    '--disable-default-apps', '--host-resolver-rules=MAP * ~NOTFOUND', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
  let seq = 0;
  let buffer = '';
  const pending = new Map();
  const errors = [];
  const requests = [];
  browser.stdio[4].on('data', (chunk) => {
    buffer += chunk.toString();
    let end;
    while ((end = buffer.indexOf('\0')) >= 0) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
      if (message.method === 'Network.requestWillBeSent') requests.push(message.params.request.url);
      const callback = pending.get(message.id);
      if (callback) {
        pending.delete(message.id);
        message.error ? callback.reject(new Error(JSON.stringify(message.error))) : callback.resolve(message.result);
      }
    }
  });
  browser.stderr.on('data', () => {});
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
  const timer = setTimeout(() => { browser.kill(); console.error('Headless Chrome timed out'); process.exit(1); }, timeout);
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const cdp = (method, params) => send(method, params, sessionId);
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Network.enable');
  await cdp('Network.setBlockedURLs', { urls: ['http://*', 'https://*'] });
  const viewport = (w, h, s = scale) =>
    cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: s, mobile: false });
  await viewport(width, height);
  const evaluate = async (expression) => {
    const result = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails).slice(0, 600));
    return result.result.value;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (expression, ms = 10_000) => {
    const expires = Date.now() + ms;
    while (!(await evaluate(expression))) {
      if (Date.now() > expires) throw new Error('Timed out: ' + expression);
      await sleep(40);
    }
  };
  const navigate = async (url) => {
    await cdp('Page.navigate', { url });
    await waitFor(`document.readyState === 'complete'`);
  };
  const mouse = async (x, y, modifiers = 0) => {
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, modifiers, x, y });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, modifiers, x, y });
    await sleep(60);
  };
  const shot = async (clip) => {
    const result = await cdp('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
    return Buffer.from(result.data, 'base64');
  };
  const close = () => {
    clearTimeout(timer);
    browser.kill();
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold files. */ }
  };
  return { cdp, evaluate, waitFor, navigate, mouse, shot, viewport, sleep, close, errors, requests };
}
