import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { allRules } from '../src/cleanup/filters.ts';
import { PROTECTION_REASONS } from '../src/cleanup/protections.ts';
import { t, tn } from '../src/i18n.ts';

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
    ...allRules.flatMap((r) => [`rule_chip_${r.key}`, `rule_name_${r.key}`]),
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
