// Capture the real Chat Cleanup panel in marketing states, per language.
// Source: the offline landing harness, which bundles the production panel, selection, protection
// and queue code and swaps only ChatGPT and chrome.storage for fictional local stand-ins.
// Output: marketing/.panels/<lang>/<state>.png (2x, transparent corners). No network.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from './lib/headless.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
export const LANGS = { en: 'en', de: 'de', ja: 'ja', ko: 'ko', 'zh-tw': 'zh_TW', ru: 'ru', es: 'es', 'pt-br': 'pt_BR', fr: 'fr', tr: 'tr' };
export const PANEL = { width: 440, height: 620 };
const only = process.argv.slice(2);
const langs = only.length ? only : Object.keys(LANGS);

const DAY = 86_400_000;
// Index-aligned with `chats` in marketing/copy/<lang>.json.
const CHATS = [
  { days: 2, pinned: true }, { days: 5, pinned: true }, { days: 3, project: true }, { days: 6, project: true },
  { days: 9, guarded: true }, { days: 16 }, { days: 45 }, { days: 96 },
  { days: 121 }, { days: 126 }, { days: 131 }, { days: 152 },
  { days: 188 }, { days: 201 }, { days: 214 }, { days: 243 },
  { days: 262 }, { days: 301 }, { days: 334 }, { days: 383 },
  { days: 412 }, { days: 425 },
  { days: 150, archived: true }, { days: 210, archived: true }, { days: 250, archived: true },
  { days: 280, archived: true }, { days: 320, archived: true }, { days: 365, archived: true },
  { days: 30, archived: true, project: true },
  { days: 395, archived: true }, { days: 440, archived: true }, { days: 470, archived: true },
];
const PROJECT_ID = 'g-p-marketing-launch';
const id = (i) => `00000000-0000-4000-9000-${String(i + 1).padStart(12, '0')}`;

function seed(lang) {
  const copy = JSON.parse(readFileSync(resolve(root, `marketing/copy/${lang}.json`), 'utf8'));
  if (copy.chats.length !== CHATS.length) throw new Error(`${lang}: expected ${CHATS.length} chat titles`);
  const now = Date.now();
  const conversations = CHATS.map((c, i) => ({
    id: id(i), title: copy.chats[i], updatedAt: now - c.days * DAY, createdAt: now - (c.days + 30) * DAY,
    isPinned: Boolean(c.pinned), projectId: c.project ? PROJECT_ID : null, archived: Boolean(c.archived), source: 'api',
  }));
  return {
    conversations,
    projects: [{ id: PROJECT_ID, name: copy.project }],
    protectedChats: CHATS.flatMap((c, i) => (c.guarded ? [id(i)] : [])),
    language: LANGS[lang],
  };
}

const page = await launch({ width: 1440, height: 900, scale: 2 });
const { evaluate, waitFor, navigate, mouse, shot, sleep } = page;
const landing = pathToFileURL(resolve(root, 'landing/index.html')).href;
await page.cdp('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
await page.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.panelRoots = [];
  const attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (options) {
    const root = attach.call(this, options); panelRoots.push(root); return root;
  };
  const seed = window.name ? JSON.parse(window.name) : null;
  if (seed && location.protocol === 'file:') for (const [key, value] of Object.entries(seed))
    sessionStorage.setItem('chat-cleanup-demo-v2:' + key, JSON.stringify(value));
` });

const ui = (expr) => evaluate(`(() => { const root = window.panelRoots.at(-1); return (${expr}); })()`);
const waitUi = (expr) => waitFor(`(() => { const root = window.panelRoots?.at(-1); return root && (${expr}); })()`);
const click = async (selector, n = 0) => {
  const point = await ui(`(() => {
    const el = root.querySelectorAll(${JSON.stringify(selector)})[${n}];
    if (!el || !el.checkVisibility()) throw new Error('Missing control ${selector}');
    el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  await mouse(point.x, point.y);
};

async function open(lang) {
  // window.name survives navigation, so the seed lands in sessionStorage before the demo reads it.
  await navigate('about:blank');
  await evaluate(`window.name = ${JSON.stringify(JSON.stringify(seed(lang)))}`);
  await navigate(landing);
  await evaluate(`sessionStorage.length`);
  await waitUi(`root.querySelector('.cc-open')`);
  await evaluate(`(() => {
    const style = document.createElement('style');
    style.textContent = 'html,body{background:transparent!important} body>*:not(#demo-extension){display:none!important}';
    document.head.append(style);
  })()`);
  await ui(`(() => {
    const style = document.createElement('style');
    style.textContent = '.cc-root{top:0!important;left:0!important;right:auto!important;bottom:auto!important;width:${PANEL.width}px!important;max-width:none!important;height:${PANEL.height}px!important;box-shadow:none!important} *{transition:none!important;animation:none!important;caret-color:transparent!important}';
    root.append(style);
  })()`);
  await click('.cc-open');
  await waitUi(`root.querySelectorAll('.cc-row').length > 4`);
  await ui(`(() => { const s = document.createElement('style'); s.textContent = '.cc-open{display:none!important}'; root.append(s); })()`);
}

const capture = async (lang, state, element) => {
  await ui(`document.activeElement?.blur?.() ?? root.activeElement?.blur()`);
  await page.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1300, y: 880 });
  await sleep(250);
  const dir = resolve(root, `marketing/.panels/${lang}`);
  mkdirSync(dir, { recursive: true });
  const clip = element
    ? await ui(`(() => { const r = root.querySelector(${JSON.stringify(element)}).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`)
    : { x: 0, y: 0, ...PANEL };
  writeFileSync(resolve(dir, `${state}.png`), await shot(clip));
};

const rowOf = (title) => `[...root.querySelectorAll('.cc-row')].findIndex((r) => r.textContent.includes(${JSON.stringify(title)}))`;
async function tickTitles(titles) {
  for (const title of titles) {
    const n = await ui(rowOf(title));
    if (n < 0) throw new Error('No row: ' + title);
    await click('.cc-row input[type=checkbox]', n);
  }
  // Ticking scrolls rows into view; show the list from its top, as a user opening it would.
  await ui(`root.querySelectorAll('*').forEach((el) => { if (el.scrollTop) el.scrollTop = 0; })`);
}

for (const lang of langs) {
  const copy = JSON.parse(readFileSync(resolve(root, `marketing/copy/${lang}.json`), 'utf8'));
  const t = copy.chats;

  // 1. Overview: the default Chats tab, nothing selected.
  await open(lang);
  await capture(lang, 'overview');

  // 2. Filters: last-activity preset applied, drawer open, chips shown. Filters never select.
  await click('.cc-ftoggle');
  await click('.cc-radio input[value="180"]');
  await sleep(150);
  await capture(lang, 'filters-drawer', `.cc-filters`);
  await click('.cc-done');
  await capture(lang, 'filters');

  // 3. Bulk: several older chats ticked, action bar live.
  await open(lang);
  await tickTitles([t[5], t[6], t[7], t[8], t[9], t[10]]); // all six visible without scrolling
  await capture(lang, 'bulk');

  // 4. Archive: the Archive tab with a few archived chats selected for restore.
  await open(lang);
  await click('.cc-tab', 1);
  await waitUi(`root.querySelectorAll('.cc-row').length >= 5 && root.querySelector('.cc-tab[aria-selected="true"]') === root.querySelectorAll('.cc-tab')[1]`);
  await tickTitles([t[23], t[25], t[26]]);
  await capture(lang, 'archive');

  // 5. Safety: Select all skips protected chats; the delete confirmation states the count.
  await open(lang);
  await click('.cc-all');
  await capture(lang, 'protected');
  await click('.cc-ft button:last-child');
  await waitUi(`root.querySelector('.cc-dlg')`);
  await capture(lang, 'confirm');
  await capture(lang, 'dialog', '.cc-dlg>div');
  // The site shows the bare panel (2x, 880×1240) in its own composition; WebP keeps it small.
  const site = resolve(root, `pages/assets/panels/${lang}`);
  mkdirSync(site, { recursive: true });
  for (const state of ['bulk', 'archive', 'overview', 'filters', 'confirm']) {
    execFileSync('cwebp', ['-quiet', '-q', '86', '-alpha_q', '100', resolve(root, `marketing/.panels/${lang}/${state}.png`), '-o', resolve(site, `${state}.webp`)]);
  }
  console.log(`${lang}: 8 panel states`);
}
if (page.errors.length) throw new Error('Page errors: ' + JSON.stringify(page.errors).slice(0, 800));
const external = page.requests.filter((url) => /^https?:/.test(url));
if (external.length) throw new Error('Unexpected requests: ' + external.join(', '));
page.close();
