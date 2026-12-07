// Compose Chrome Web Store screenshots (1280×800 PNG) from real panel captures + localized copy.
//   1. node scripts/capture-panels.mjs [lang…]   → marketing/.panels/<lang>/*.png
//   2. node scripts/render-store-screenshots.mjs [lang…]
// Copy: marketing/copy/<lang>.json → screens. Frame: marketing/screenshots/frame.html.
// Output: docs/store/assets/<lang>/0N-<name>-1280x800.png; the first also becomes pages/assets/og/<lang>.jpg.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from './lib/headless.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const LANGS = ['en', 'de', 'ja', 'ko', 'zh-tw', 'ru'];
const HTML_LANG = { 'zh-tw': 'zh-TW' };
const langs = process.argv.slice(2).length ? process.argv.slice(2) : LANGS;

const PANEL = { x: 686, y: 44, w: 506 };
// One entry per Store slot. A future module adds a capture state, a copy block and a line here.
export const SCREENS = [
  { key: 'overview', file: '01-overview', panel: 'overview', layout: { panel: PANEL } },
  { key: 'filters', file: '02-search-and-filter', panel: 'filters', card: 'filters-drawer',
    layout: { copyWidth: 430, panel: PANEL, card: { x: 540, y: 404, w: 414 } } },
  { key: 'bulk', file: '03-bulk-actions', panel: 'bulk',
    layout: { copyWidth: 400, window: { x: 520, y: 56, w: 720 }, panel: { x: 766, y: 108, w: 462 } } },
  { key: 'archive', file: '04-archive-manager', panel: 'archive', layout: { panel: PANEL } },
  { key: 'safety', file: '05-protection-and-review', panel: 'protected', card: 'dialog',
    layout: { copyWidth: 400, panel: PANEL, card: { x: 510, y: 316, w: 350 } } },
];

const page = await launch({ width: 1280, height: 800, scale: 1 });
const frame = pathToFileURL(resolve(root, 'marketing/screenshots/frame.html')).href;
const logo = pathToFileURL(resolve(root, 'assets/branding/logo.svg')).href;
for (const lang of langs) {
  const copy = JSON.parse(readFileSync(resolve(root, `marketing/copy/${lang}.json`), 'utf8'));
  const out = resolve(root, `docs/store/assets/${lang}`);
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
    // Copy must fit its column: a headline that overflows its box is a layout bug, not a crop.
    const overflow = await page.evaluate(`(() => { const c = document.querySelector('.copy'); return c.scrollHeight > c.clientHeight + 1 || [...c.children].some((el) => el.scrollWidth > el.clientWidth + 1); })()`);
    if (overflow && !process.env.ALLOW_OVERFLOW) throw new Error(`${lang}/${screen.key}: copy overflows its column`);
    const png = resolve(out, `${screen.file}-1280x800.png`);
    writeFileSync(png, await page.shot());
    // The first screenshot doubles as the page's Open Graph image.
    if (screen.key === 'overview') {
      mkdirSync(resolve(root, 'pages/assets/og'), { recursive: true });
      execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '84', png, '--out', resolve(root, `pages/assets/og/${lang}.jpg`)], { stdio: 'ignore' });
    }
  }
  console.log(`${lang}: ${SCREENS.length} screenshots`);
}
if (page.errors.length) throw new Error('Frame errors: ' + JSON.stringify(page.errors).slice(0, 600));
page.close();
