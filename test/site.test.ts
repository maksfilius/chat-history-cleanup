import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');
const LANGS = { en: '', de: 'de/', ja: 'ja/', ko: 'ko/', 'zh-tw': 'zh-tw/', ru: 'ru/', es: 'es/', 'pt-br': 'pt-br/', fr: 'fr/', tr: 'tr/' } as const;
const HREFLANG: Record<string, string> = { en: 'en', de: 'de', ja: 'ja', ko: 'ko', 'zh-tw': 'zh-TW', ru: 'ru', es: 'es', 'pt-br': 'pt-BR', fr: 'fr', tr: 'tr' };
const LOCALE: Record<string, string> = { en: 'en', de: 'de', ja: 'ja', ko: 'ko', 'zh-tw': 'zh_TW', ru: 'ru', es: 'es', 'pt-br': 'pt_BR', fr: 'fr', tr: 'tr' };
const copy = (lang: string) => JSON.parse(read(`marketing/copy/${lang}.json`));

function shape(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]));
  return typeof value;
}

test('every translation has exactly the English structure', () => {
  const en = shape(copy('en'));
  for (const lang of Object.keys(LANGS)) assert.deepEqual(shape(copy(lang)), en, `${lang} differs from en`);
});

test('each homepage is self-canonical, in its language, with reciprocal hreflang and x-default', () => {
  const expected = [...Object.entries(LANGS).map(([l, p]) => `${HREFLANG[l]} https://chatcleanup.com/${p}`), 'x-default https://chatcleanup.com/'].sort();
  for (const [lang, path] of Object.entries(LANGS)) {
    const html = read(`pages/${path}index.html`);
    assert.match(html, new RegExp(`<html lang="${HREFLANG[lang]}">`));
    assert.match(html, new RegExp(`<link rel="canonical" href="https://chatcleanup.com/${path}" />`));
    const alternates = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => `${m[1]} ${m[2]}`).sort();
    assert.deepEqual(alternates, expected, `${lang} hreflang set`);
    assert.equal((html.match(/<h1>/g) ?? []).length, 1, `${lang} has one h1`);
    assert.ok(html.includes(`<title>${copy(lang).site.meta.title.replace(/&/g, '&amp;')}</title>`), `${lang} title`);
    for (const src of html.matchAll(/src="([^"]+\.(?:webp|svg|png|jpg))"/g)) {
      assert.ok(existsSync(new URL(`pages/${path}${src[1]}`, root)), `${lang}: missing ${src[1]}`);
    }
    assert.ok(!/http-equiv="refresh"|location\.(href|replace)\s*=/.test(html), `${lang} must not redirect`);
  }
});

test('the sitemap lists every homepage with the same alternates and keeps the other pages', () => {
  const xml = read('pages/sitemap.xml');
  for (const path of Object.values(LANGS)) assert.ok(xml.includes(`<loc>https://chatcleanup.com/${path}</loc>`));
  for (const page of ['blog/', 'privacy/', 'changelog/', 'features/archive-manager/']) {
    assert.ok(xml.includes(`<loc>https://chatcleanup.com/${page}</loc>`), page);
  }
  assert.equal((xml.match(/hreflang="x-default"/g) ?? []).length, Object.keys(LANGS).length);
});

test('Store name and summary fit, keep the brand and match the packaged locale', () => {
  for (const lang of Object.keys(LANGS)) {
    const { store } = copy(lang);
    assert.ok([...store.name].length <= 75 && store.name.includes('Chat Cleanup') && store.name.includes('ChatGPT'), `${lang} name`);
    assert.ok([...store.summary].length <= 132, `${lang} summary`);
    const messages = JSON.parse(read(`public/_locales/${LOCALE[lang]}/messages.json`));
    assert.equal(messages.ext_name.message, store.name, `${lang}: run npm run build:store-listing`);
    assert.equal(messages.ext_description.message, store.summary, `${lang}: run npm run build:store-listing`);
  }
});

test('marketing copy does not advertise modules that are not shipped', () => {
  const text = JSON.stringify({ ...copy('en'), chats: [] });
  assert.doesNotMatch(text, /\b(export|backup|library|pro plan|pricing|subscription)\b/i);
});
