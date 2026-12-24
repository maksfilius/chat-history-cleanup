// Renders the generated static site in pages/ (ten homepages plus the shared pages) at desktop
// and mobile widths and checks what a static test cannot: layout overflow, image loading,
// link targets, the language menu, CTAs, accessible names and leftover placeholders.
// Full-page previews go to marketing/.previews/ (gitignored).
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from '../scripts/lib/headless.mjs';

const root = fileURLToPath(new URL('../pages/', import.meta.url));
const out = fileURLToPath(new URL('../marketing/.previews/', import.meta.url));
const ORIGIN = 'https://chatcleanup.com/';
const STORE = 'https://chromewebstore.google.com/detail/';
const HOMES = ['', 'de/', 'ja/', 'ko/', 'zh-tw/', 'ru/', 'es/', 'pt-br/', 'fr/', 'tr/'];
const OTHER = ['features/archive-manager/', 'blog/', 'changelog/', 'privacy/'];
const VIEWS = [{ name: 'desktop', width: 1440, height: 900, mobile: false }, { name: 'mobile', width: 390, height: 844, mobile: true }];

mkdirSync(out, { recursive: true });
const failures = [];
const fail = (where, message) => failures.push(`${where}: ${message}`);

// Every <loc> in the sitemap must be a page that exists here.
for (const [, loc] of readFileSync(root + 'sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)) {
  if (!loc.startsWith(ORIGIN) || !existsSync(root + loc.slice(ORIGIN.length) + (loc.endsWith('/') ? 'index.html' : ''))) fail('sitemap', `missing page for ${loc}`);
}

const fileExists = (url) => {
  const path = fileURLToPath(url.split('#')[0].split('?')[0]);
  return existsSync(path) && (!statSync(path).isDirectory() || existsSync(path + '/index.html'));
};

const PAGE_FACTS = `(() => {
  const name = (el) => (el.getAttribute('aria-label') || el.textContent || el.querySelector('img')?.alt || '').trim();
  return {
    lang: document.documentElement.lang,
    overflow: document.documentElement.scrollWidth - innerWidth,
    wide: [...document.querySelectorAll('body *')].filter((el) => { const r = el.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && getComputedStyle(el).position !== 'fixed' && !el.closest('[aria-hidden="true"], .showcase, .shot'); }).slice(0, 3).map((el) => el.tagName + '.' + el.className),
    images: [...document.images].map((img) => ({ src: img.currentSrc || img.src, ok: img.complete && img.naturalWidth > 0, alt: img.getAttribute('alt') })),
    links: [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.href, raw: a.getAttribute('href'), name: name(a) })),
    buttons: [...document.querySelectorAll('button, summary')].map(name),
    ids: [...document.querySelectorAll('[id]')].map((el) => el.id),
    h1: document.querySelectorAll('h1').length,
    canonical: document.querySelector('link[rel=canonical]')?.href,
    hreflang: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map((l) => l.hreflang + ' ' + l.href),
    langMenu: [...document.querySelectorAll('details a[hreflang], details a[lang]')].map((a) => a.href),
    text: document.body.innerText,
    height: document.documentElement.scrollHeight,
  };
})()`;

const page = await launch({ width: 1440, height: 900, timeout: 300_000 });
for (const view of VIEWS) {
  await page.cdp('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.mobile });
  for (const path of [...HOMES, ...OTHER]) {
    const where = `${path || 'en/'} ${view.name}`;
    const url = pathToFileURL(root + path + 'index.html').href;
    await page.navigate(url);
    // Lazy images below the fold: load them all so the check (and the preview) sees them.
    await page.evaluate(`document.querySelectorAll('img[loading=lazy]').forEach((img) => { img.loading = 'eager'; })`);
    await page.waitFor(`[...document.images].every((img) => img.complete)`, 15_000).catch(() => {});
    const f = await page.evaluate(PAGE_FACTS);

    if (f.overflow > 0) fail(where, `horizontal overflow ${f.overflow}px`);
    if (f.wide.length) fail(where, `elements past the right edge: ${f.wide.join(', ')}`);
    for (const img of f.images) {
      if (!img.ok) fail(where, `image did not load: ${img.src}`);
      if (img.alt === null) fail(where, `image without alt: ${img.src}`);
    }
    for (const link of f.links) {
      if (!link.name) fail(where, `link without accessible name: ${link.raw}`);
      if (link.href.startsWith('file:')) {
        if (!fileExists(link.href)) fail(where, `broken link ${link.raw}`);
        const hash = link.raw.startsWith('#') ? link.raw.slice(1) : '';
        if (hash && !f.ids.includes(hash)) fail(where, `missing anchor #${hash}`);
      } else if (!/^(https:\/\/(chatcleanup\.com|chromewebstore\.google\.com|developer\.chrome\.com|github\.com)\/|mailto:chatcleanup\.support@gmail\.com)/.test(link.href)) {
        fail(where, `unexpected external link ${link.href}`);
      }
    }
    for (const label of f.buttons) if (!label) fail(where, 'button without accessible name');
    if (f.h1 !== 1) fail(where, `${f.h1} h1 elements`);
    if (/\bundefined\b|\[object |\{\{|\bTODO\b|NaN|\*[^\s*][^*]*\*/.test(f.text)) fail(where, 'placeholder or raw markup in visible text');

    if (HOMES.includes(path)) {
      if (f.canonical !== ORIGIN + path) fail(where, `canonical ${f.canonical}`);
      if (f.hreflang.length !== HOMES.length + 1 || !f.hreflang.includes(`x-default ${ORIGIN}`)) fail(where, `hreflang set: ${f.hreflang.length}`);
      if (f.langMenu.length !== HOMES.length || f.langMenu.some((href) => !fileExists(href))) fail(where, `language menu has ${f.langMenu.length} working links`);
      const ctas = f.links.filter((l) => l.href.startsWith(STORE));
      if (ctas.length < 2 || new Set(ctas.map((l) => l.href)).size !== 1) fail(where, 'store CTAs missing or inconsistent');
      // Desktop and mobile previews of each homepage.
      await page.cdp('Emulation.setDeviceMetricsOverride', { width: view.width, height: f.height, deviceScaleFactor: 1, mobile: view.mobile });
      await page.evaluate('window.scrollTo(0, 0)');
      await page.sleep(150);
      const { data } = await page.cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      writeFileSync(`${out}${(path || 'en/').slice(0, -1)}-${view.name}.png`, Buffer.from(data, 'base64'));
      await page.cdp('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.mobile });
    }
  }
}
const external = page.requests.filter((u) => /^https?:/.test(u));
if (external.length) fail('network', `pages tried to load ${external.slice(0, 3).join(', ')}`);
if (page.errors.length) fail('script', page.errors[0].text);
page.close();

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`Site: ${HOMES.length + OTHER.length} pages × ${VIEWS.length} viewports OK. Previews in marketing/.previews/`);
