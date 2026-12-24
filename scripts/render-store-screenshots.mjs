// Compose Chrome Web Store screenshots (1280×800 PNG) from real panel captures + localized copy.
//   1. node scripts/capture-panels.mjs [lang…]   → marketing/.panels/<lang>/*.png
//   2. node scripts/render-store-screenshots.mjs [lang…]
// Copy: marketing/copy/<lang>.json → screens. Frame: marketing/screenshots/frame.html.
// Output: docs/store/assets/<lang>/0N-<name>-1280x800.png; the first also becomes pages/assets/og/<lang>.jpg.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from './lib/headless.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const LANGS = ['en', 'de', 'ja', 'ko', 'zh-tw', 'ru', 'es', 'pt-br', 'fr', 'tr'];
const HTML_LANG = { 'zh-tw': 'zh-TW', 'pt-br': 'pt-BR' };
const langs = process.argv.slice(2).length ? process.argv.slice(2) : LANGS;

const PANEL = { x: 686, y: 44, w: 506 };
// One entry per Store slot, in Store order. A future module adds a capture state, a copy block
// and a line here. The first screenshot sells the concrete use case; the last shows the panel
// docked in a quiet ChatGPT-like window.
export const SCREENS = [
  { key: 'bulk', file: '01-bulk-delete-and-archive', panel: 'bulk', layout: { panel: PANEL } },
  { key: 'filters', file: '02-search-and-filter', panel: 'filters', card: 'filters-drawer',
    layout: { copyWidth: 420, panel: PANEL, card: { x: 548, y: 404, w: 414 } } },
  { key: 'archive', file: '03-archive-manager', panel: 'archive', layout: { panel: PANEL } },
  { key: 'safety', file: '04-protection-and-review', panel: 'protected', card: 'dialog',
    layout: { copyWidth: 380, panel: PANEL, card: { x: 500, y: 290, w: 340 } } },
  { key: 'overview', file: '05-overview', panel: 'overview',
    layout: { copyWidth: 400, window: { x: 520, y: 56, w: 720 }, panel: { x: 766, y: 108, w: 462 } } },
];

// Whole-composition check, in the page: every element inside the safe area, and the copy's
// actual text never touching the panel, a card or the window. Returns a list of problems.
const CHECK = `(() => {
  const W = 1280, H = 800, SAFE = 32, GAP = 16, problems = [];
  const box = (el) => el.getBoundingClientRect();
  const textBox = (el) => {
    const range = document.createRange(); range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width && r.height);
    if (!rects.length) return box(el);
    return { left: Math.min(...rects.map((r) => r.left)), top: Math.min(...rects.map((r) => r.top)),
      right: Math.max(...rects.map((r) => r.right)), bottom: Math.max(...rects.map((r) => r.bottom)) };
  };
  const named = [['brand', document.querySelector('.brand')], ...[...document.querySelectorAll('.copy > *')].map((el) => [el.className || el.tagName, el])];
  const texts = named.map(([n, el]) => [n, el.matches('h1, p') ? textBox(el) : box(el)]);
  const solids = [['panel', '.panel'], ['card', '.card'], ['window', '.window']]
    .map(([n, s]) => [n, document.querySelector(s)]).filter(([, el]) => el).map(([n, el]) => [n, box(el)]);
  const inside = (r) => r.left >= SAFE && r.top >= SAFE && r.right <= W - SAFE && r.bottom <= H - SAFE;
  for (const [n, r] of [...texts, ...solids.filter(([n]) => n !== 'window')]) if (!inside(r)) problems.push(n + ' leaves the safe area');
  for (const [tn, t] of texts) for (const [sn, r] of solids) {
    if (t.right + GAP > r.left && t.left < r.right + GAP && t.bottom + GAP > r.top && t.top < r.bottom + GAP) problems.push(tn + ' touches ' + sn);
  }
  const c = document.querySelector('.copy');
  if (c.scrollHeight > c.clientHeight + 1) problems.push('copy overflows its column');
  for (const el of document.querySelectorAll('.pill, .badge')) { // one line each
    const range = document.createRange();
    range.selectNodeContents(el);
    if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) problems.push(el.className + ' wraps');
  }
  return problems;
})()`;

const page = await launch({ width: 1280, height: 800, scale: 1 });
const frame = pathToFileURL(resolve(root, 'marketing/screenshots/frame.html')).href;
const logo = pathToFileURL(resolve(root, 'assets/branding/logo.svg')).href;
for (const lang of langs) {
  const copy = JSON.parse(readFileSync(resolve(root, `marketing/copy/${lang}.json`), 'utf8'));
  const out = resolve(root, `docs/store/assets/${lang}`);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const screen of SCREENS) {
    const panelFile = (name) => {
      const path = resolve(root, `marketing/.panels/${lang}/${name}.png`);
      if (!existsSync(path)) throw new Error(`Missing capture ${path}; run scripts/capture-panels.mjs ${lang}`);
      return pathToFileURL(path).href;
    };
    const spec = {
      lang: HTML_LANG[lang] ?? lang, brand: copy.brand, logo, layout: screen.layout,
      ...copy.screens[screen.key],
      panel: panelFile(screen.panel), card: screen.card ? panelFile(screen.card) : null,
    };
    const { identifier } = await page.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `window.SPEC = ${JSON.stringify(spec)};` });
    await page.navigate(frame);
    await page.evaluate('window.READY');
    await page.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    const problems = await page.evaluate(CHECK);
    if (problems.length && !process.env.ALLOW_OVERFLOW) throw new Error(`${lang}/${screen.key}: ${problems.join('; ')}`);
    const png = resolve(out, `${screen.file}-1280x800.png`);
    writeFileSync(png, await page.shot());
    // The first screenshot doubles as the page's Open Graph image.
    if (screen === SCREENS[0]) {
      mkdirSync(resolve(root, 'pages/assets/og'), { recursive: true });
      execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '84', png, '--out', resolve(root, `pages/assets/og/${lang}.jpg`)], { stdio: 'ignore' });
    }
  }
  console.log(`${lang}: ${SCREENS.length} screenshots`);
}
if (page.errors.length) throw new Error('Frame errors: ' + JSON.stringify(page.errors).slice(0, 600));
page.close();
