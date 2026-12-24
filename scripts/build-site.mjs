// Build the localized homepages and the sitemap from marketing/copy/<lang>.json.
//   pages/index.html (English, x-default) and pages/<lang>/index.html for every other language.
// Other pages (blog, privacy, changelog, features) stay hand-written and keep their sitemap entries.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderHome } from '../marketing/site/home.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
export const ORIGIN = 'https://chatcleanup.com';
export const STORE_URL = 'https://chromewebstore.google.com/detail/chat-cleanup-%E2%80%94-bulk-archi/ldaeofnbfjlljghcfflkalndgfkdeahi';
// Order is the order of the language menu. `path` is relative to the site root.
export const SITE_LANGS = [
  { code: 'en', hreflang: 'en', ogLocale: 'en_US', path: '', short: 'EN' },
  { code: 'de', hreflang: 'de', ogLocale: 'de_DE', path: 'de/', short: 'DE' },
  { code: 'ja', hreflang: 'ja', ogLocale: 'ja_JP', path: 'ja/', short: 'JA' },
  { code: 'ko', hreflang: 'ko', ogLocale: 'ko_KR', path: 'ko/', short: 'KO' },
  { code: 'zh-tw', hreflang: 'zh-TW', ogLocale: 'zh_TW', path: 'zh-tw/', short: '繁中' },
  { code: 'ru', hreflang: 'ru', ogLocale: 'ru_RU', path: 'ru/', short: 'RU' },
  { code: 'es', hreflang: 'es', ogLocale: 'es_ES', path: 'es/', short: 'ES' },
  { code: 'pt-br', hreflang: 'pt-BR', ogLocale: 'pt_BR', path: 'pt-br/', short: 'PT' },
  { code: 'fr', hreflang: 'fr', ogLocale: 'fr_FR', path: 'fr/', short: 'FR' },
  { code: 'tr', hreflang: 'tr', ogLocale: 'tr_TR', path: 'tr/', short: 'TR' },
];

const copies = Object.fromEntries(SITE_LANGS.map((l) =>
  [l.code, JSON.parse(readFileSync(resolve(root, `marketing/copy/${l.code}.json`), 'utf8'))]));
const alternates = SITE_LANGS.map((l) => ({ ...l, name: copies[l.code].site.meta.languageName }));

for (const lang of SITE_LANGS) {
  for (const state of ['bulk', 'archive', 'overview', 'filters', 'confirm']) {
    if (!existsSync(resolve(root, `pages/assets/panels/${lang.code}/${state}.webp`))) {
      throw new Error(`Missing pages/assets/panels/${lang.code}/${state}.webp — run node scripts/capture-panels.mjs ${lang.code}`);
    }
  }
  const html = renderHome(copies[lang.code], {
    ...lang, origin: ORIGIN, url: `${ORIGIN}/${lang.path}`, base: lang.path ? '../' : '',
    alternates, storeUrl: STORE_URL,
  });
  const dir = resolve(root, 'pages', lang.path);
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'index.html'), html);
}

// Sitemap: localized homepages with reciprocal alternates, then every other existing entry.
const sitemapPath = resolve(root, 'pages/sitemap.xml');
const homes = new Set(SITE_LANGS.map((l) => `${ORIGIN}/${l.path}`));
const kept = [...readFileSync(sitemapPath, 'utf8').matchAll(/<url>[\s\S]*?<\/url>/g)]
  .map((m) => m[0])
  .filter((entry) => !homes.has(entry.match(/<loc>(.*?)<\/loc>/)[1]));
const links = SITE_LANGS.map((l) => `      <xhtml:link rel="alternate" hreflang="${l.hreflang}" href="${ORIGIN}/${l.path}"/>`)
  .concat(`      <xhtml:link rel="alternate" hreflang="x-default" href="${ORIGIN}/"/>`).join('\n');
const homeEntries = SITE_LANGS.map((l) =>
  `  <url>\n    <loc>${ORIGIN}/${l.path}</loc>\n    <priority>${l.path ? '0.9' : '1.0'}</priority>\n${links}\n  </url>`);
writeFileSync(sitemapPath, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${homeEntries.join('\n')}
${kept.map((e) => `  ${e.trim()}`).join('\n')}
</urlset>
`);
console.log(`Site: ${SITE_LANGS.length} homepages, sitemap with ${homeEntries.length + kept.length} URLs.`);
