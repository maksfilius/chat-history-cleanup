// Starts real Chrome with the prototype as an unpacked extension in a throwaway profile, offline.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const profile = mkdtempSync(join(os.tmpdir(), 'export-bench-'));
/** Where this browser saves files. Set as a normal preference: the DevTools override renames them. */
export const downloads = join(profile, 'saved');
mkdirSync(downloads);
mkdirSync(join(profile, 'Default'));
writeFileSync(join(profile, 'Default', 'Preferences'), JSON.stringify({ download: { default_directory: downloads, prompt_for_download: false } }));
const chrome = spawn(process.env.CHROME_BIN ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--enable-unsafe-extension-debugging',
  '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update',
  '--disable-sync', '--disable-default-apps', '--lang=en-US', '--host-resolver-rules=MAP * ~NOTFOUND', 'about:blank',
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

let seq = 0;
let buffer = '';
const pending = new Map();
export const requests = new Set();
export const pageErrors = [];
/** Called with every event, for tests that answer requests or watch new frames. */
export const listeners = [];
chrome.stdio[4].setEncoding('utf8').on('data', (chunk) => {
  const parts = (buffer + chunk).split('\0');
  buffer = parts.pop();
  for (const part of parts) {
    const m = JSON.parse(part);
    if (m.method === 'Network.requestWillBeSent') requests.add(m.params.request.url);
    if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params.exceptionDetails.text);
    if (m.method === 'Target.attachedToTarget') {
      const s = m.params.sessionId;
      Promise.all([send('Network.enable', {}, s), send('Runtime.runIfWaitingForDebugger', {}, s)]).catch(() => {});
    }
    if (m.method) for (const listen of listeners) listen(m);
    const wait = pending.get(m.id);
    if (!wait) continue;
    pending.delete(m.id);
    if (m.error) wait.reject(new Error(m.error.message)); else wait.resolve(m.result);
  }
});
export function send(method, params = {}, sessionId) {
  return new Promise((resolve, reject) => {
    pending.set(++seq, { resolve, reject });
    chrome.stdio[3].write(JSON.stringify({ id: seq, method, params, sessionId }) + '\0');
  });
}

/** Combined resident memory of this Chrome's renderer processes, in MB. */
export const rendererMemory = () => execFileSync('ps', ['-axo', 'ppid=,rss=,command='], { encoding: 'utf8', maxBuffer: 1e8 })
  .split('\n').filter((l) => Number(l.trim().split(/\s+/)[0]) === chrome.pid && l.includes('--type=renderer'))
  .reduce((sum, l) => sum + Number(l.trim().split(/\s+/)[1]), 0) / 1024;

/** Requests that left the extension. Must stay empty. */
export const outside = () => [...requests].filter((u) => !/^(chrome-extension|blob|data|about):/.test(u));

let extension;
/** Opens the prototype page, or `url` (with `before` run first, e.g. to answer its requests). */
export async function openPage(url, before) {
  extension ??= (await send('Extensions.loadUnpacked', { path: fileURLToPath(new URL('dist', import.meta.url)) })).id;
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const cdp = (method, params) => send(method, params, sessionId);
  const evaluate = async (expression) => {
    const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await cdp('Network.enable');
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  await cdp('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  await before?.(cdp);
  await cdp('Page.navigate', { url: url ?? `chrome-extension://${extension}/index.html` });
  for (let i = 0; !url && !(await evaluate('!!globalThis.spike').catch(() => false)); i++) {
    if (i > 100) throw new Error('The prototype page did not load');
    await new Promise((r) => setTimeout(r, 50));
  }
  return { cdp, evaluate, sessionId, close: () => send('Target.closeTarget', { targetId }) };
}

export async function stopChrome() {
  const gone = new Promise((r) => chrome.once('exit', r));
  send('Browser.close').catch(() => chrome.kill());
  await gone;
  // Helper processes may still write for a moment after the browser exits.
  for (let i = 0; i < 20; i++) {
    try { await rm(profile, { recursive: true, force: true }); return; } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  console.warn(`Could not remove the temporary profile ${profile}`);
}
