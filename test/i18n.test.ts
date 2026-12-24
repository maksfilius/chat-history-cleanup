import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { AGE_PRESETS } from '../src/cleanup/filters.ts';
import { PROTECTION_REASONS } from '../src/cleanup/protections.ts';
import { formatNumber, lang, LANGUAGES, setLanguage, t, tn, type Language } from '../src/i18n.ts';

const root = new URL('../', import.meta.url);
const en = JSON.parse(await readFile(new URL('public/_locales/en/messages.json', root), 'utf8')) as
  Record<string, { message: string }>;

async function sources(dir: URL): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const url = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
    if (entry.isDirectory()) out.push(...await sources(url));
    else if (entry.name.endsWith('.ts')) out.push(await readFile(url, 'utf8'));
  }
  return out;
}
const code = (await sources(new URL('src/', root))).join('\n');

test('every literal key used in src exists in English', () => {
  for (const [, fn, key] of code.matchAll(/\b(tn?)\('([a-z0-9_]+)'/g)) {
    if (fn === 't') assert.ok(en[key], `t('${key}') has no English message`);
    else assert.ok(en[`${key}_one`] && en[`${key}_other`], `tn('${key}') needs _one and _other`);
  }
});

test('every key built at runtime exists in English', () => {
  const keys = [
    ...AGE_PRESETS.map((d) => `rule_name_age_${d}`),
    ...[...PROTECTION_REASONS, 'archived'].flatMap((r) => [`tag_${r}`, `why_${r}`]),
    ...['conflicting_protection', 'page_limit', 'missing_reported', 'conflicting_project',
      'project_unread', 'project_list_unread'].map((i) => `issue_${i}`),
    ...['rate_limit', 'signed_out', 'account_changed', 'no_durable_state'].map((h) => `halt_${h}`),
    ...['archive', 'remove'].flatMap((k) => [`progress_${k}`, `resume_${k}_title_one`, `resume_${k}_title_other`]),
    ...['storage_unavailable', 'invalid_record', 'other_account'].map((r) => `batch_rejected_${r}`),
  ];
  for (const key of keys) assert.ok(en[key], `${key} has no English message`);
});

test('messages avoid "$", which Chrome treats as a substitution', () => {
  for (const [key, { message }] of Object.entries(en)) {
    assert.ok(!message.includes('$'), `${key} contains "$"`);
  }
});

test('manifest metadata fits the Chrome Web Store limits', () => {
  assert.ok(en.ext_name.message.length <= 75);
  assert.ok(en.ext_description.message.length <= 132);
});

test('placeholders are filled once, so a title cannot expand another placeholder', () => {
  assert.equal(t('fail_line', { title: '{error}', error: 'x' }), '{error} — x');
  assert.equal(tn('total_conversations', 1), '1 conversation');
  assert.equal(tn('total_conversations', 1234), '1,234 conversations');
});

/**
 * Translations: complete, the same placeholders as English, every plural form the language
 * needs, nothing Chrome would mangle, and Store metadata within its limits.
 */
test('every translation is complete and structurally matches English', async () => {
  const dirs = (await readdir(new URL('public/_locales/', root), { withFileTypes: true }))
    .filter((d) => d.isDirectory() && d.name !== 'en').map((d) => d.name);
  const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  const plural = /_(zero|one|two|few|many|other)$/;
  const bases = new Set(Object.keys(en).filter((k) => plural.test(k)).map((k) => k.replace(plural, '')));
  for (const dir of dirs) {
    const file = new URL(`public/_locales/${dir}/messages.json`, root);
    const msgs = JSON.parse(await readFile(file, 'utf8')) as Record<string, { message: string }>;
    const locale = dir.replace('_', '-');
    assert.equal(msgs.locale?.message, locale, `${dir}: "locale" must be ${locale}`);
    for (const key of Object.keys(msgs)) {
      const base = key.replace(plural, '');
      assert.ok(key in en || bases.has(base), `${dir}: unknown key ${key}`);
      assert.ok(!msgs[key].message.includes('$'), `${dir}: "$" in ${key}`);
      assert.ok(msgs[key].message.trim(), `${dir}: empty ${key}`);
    }
    for (const key of Object.keys(en)) {
      if (plural.test(key)) continue;
      assert.ok(key in msgs, `${dir}: missing ${key}`);
      assert.equal(placeholders(msgs[key].message), placeholders(en[key].message), `${dir}: placeholders of ${key}`);
    }
    const categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
    for (const base of bases) {
      const want = placeholders(en[`${base}_other`].message);
      for (const form of categories) {
        const key = `${base}_${form}`;
        assert.ok(key in msgs, `${dir}: missing plural ${key}`);
        // A form may drop {n} where the language spells the number out ("one"), never add others.
        const got = placeholders(msgs[key].message).split(',').filter(Boolean);
        for (const name of got) assert.ok(want.split(',').includes(name), `${dir}: ${key} adds {${name}}`);
        if (form === 'other' || form === 'many' || form === 'few') {
          assert.equal(placeholders(msgs[key].message), want, `${dir}: placeholders of ${key}`);
        }
      }
    }
    assert.ok(msgs.ext_name.message.length <= 75, `${dir}: ext_name too long`);
    assert.ok(msgs.ext_name.message.includes('Chat Cleanup'), `${dir}: ext_name keeps the product name`);
    assert.ok(msgs.ext_description.message.length <= 132, `${dir}: ext_description too long`);
  }
});

test('a language picked by hand overrides Chrome, and anything else falls back to it', () => {
  setLanguage('de');
  assert.equal(t('language_heading'), 'Sprache');
  setLanguage('xx');
  assert.equal(t('language_heading'), 'Language');
  setLanguage(null);
});

test('every selectable language renders its own strings, plural counts and number format', () => {
  const bases = new Set(Object.keys(en)
    .filter((key) => /_(one|other)$/.test(key))
    .map((key) => key.replace(/_(one|other)$/, '')));
  try {
    for (const [code, { messages }] of Object.entries(LANGUAGES)) {
      setLanguage(code as Language);
      const locale = code.replace('_', '-');
      assert.equal(lang(), locale);
      const nf = new Intl.NumberFormat(locale);
      const plural = new Intl.PluralRules(locale);
      assert.equal(formatNumber(1234567), nf.format(1234567), code);
      for (const [key, { message }] of Object.entries(messages)) {
        const vars = Object.fromEntries([...message.matchAll(/\{(\w+)\}/g)].map((m) =>
          [m[1], m[1] === 'n' || m[1] === 'done' || m[1] === 'total' ? 2345 : '項目 {n}']));
        const expected = message.replace(/\{(\w+)\}/g, (_, name) =>
          typeof vars[name] === 'number' ? nf.format(vars[name]) : String(vars[name]));
        assert.equal(t(key, vars), expected, `${code}: ${key}`);
      }
      for (const n of [0, 1, 2, 5, 11, 21, 22, 101, 1000000]) {
        for (const base of bases) {
          const key = `${base}_${plural.select(n)}`;
          const message = messages[key]?.message;
          assert.ok(message, `${code}: ${key} for ${n}`);
          const vars = { name: 'Test {name}' };
          assert.equal(tn(base, n, vars), message.replace(/\{(n|name)\}/g,
            (_, name) => name === 'n' ? nf.format(n) : vars.name), `${code}: ${key}`);
        }
      }
    }
  } finally { setLanguage(null); }
});
