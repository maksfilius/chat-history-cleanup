import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_OPTIONS, parseConversation } from '../src/export/domain.ts';
import { safeHref } from '../src/export/markdown.ts';
import { splitRuns, hanHint } from '../src/export/fonts.ts';
import { renderHtml } from '../src/export/renderHtml.ts';
import { buildPdf } from '../src/export/renderPdf.ts';

const raw = (messages: unknown[], extra = {}) => ({
  schemaVersion: 1, id: 'c1', platform: 'fixture', title: 'T', messages, ...extra,
});
const md = (text: string) => ({ id: 'm1', role: 'assistant', blocks: [{ kind: 'markdown', text }] });
const convo = (text: string) => parseConversation(raw([md(text)], { expectedMessageCount: 1 }));
/** Every string pdfmake would print, in document order. */
const texts = (node: unknown): string => {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(texts).join('');
  if (!node || typeof node !== 'object') return '';
  const n = node as Record<string, any>;
  return texts(n.text) + texts(n.stack) + texts(n.columns) + texts(n.table?.body);
};

test('export: malformed conversations are refused, not guessed', () => {
  assert.throws(() => parseConversation(null), /conversation/i);
  assert.throws(() => parseConversation(raw([])), /no messages/i);
  assert.throws(() => parseConversation(raw([md('a'), md('b')])), /duplicate/i);
  assert.throws(() => parseConversation(raw([{ ...md('a'), id: '' }])), /id/i);
});

test('export: coverage is complete only when the expected total is known and met', () => {
  assert.equal(convo('a').coverage, 'complete');
  assert.equal(parseConversation(raw([md('a')])).coverage, 'unknown');
  const partial = parseConversation(raw([md('a')], { expectedMessageCount: 2 }));
  assert.equal(partial.coverage, 'partial');
  assert.match(partial.warnings.join(), /1 of 2/);
});

test('export: unknown roles and blocks are kept and reported', () => {
  const c = parseConversation(raw([{ id: 'm1', role: 'critic', blocks: [{ kind: 'canvas', title: 'x' }] }]));
  assert.equal(c.messages[0]!.role, 'unknown');
  assert.deepEqual(c.messages[0]!.blocks, [{ kind: 'unsupported', originalType: 'canvas' }]);
  assert.match(buildPdf(c, DEFAULT_OPTIONS).warnings.join(), /1 unknown role, 1 canvas/);
  assert.match(texts(buildPdf(c, DEFAULT_OPTIONS).definition.content), /not included: canvas/i);
  assert.match(renderHtml(c, DEFAULT_OPTIONS), /not included: canvas/i);
});

test('export: LaTeX delimiters survive markdown parsing', () => {
  for (const source of ['\\(x_1\\)', '$$a_1 \\\\ b$$', '\\[\\frac{a}{b}\\]']) {
    const c = convo(`before ${source} after`);
    assert.ok(texts(buildPdf(c, DEFAULT_OPTIONS).definition.content).includes(source), source);
    assert.ok(renderHtml(c, DEFAULT_OPTIONS).includes(source), source);
  }
});

test('export: only web and mail links stay clickable', () => {
  assert.equal(safeHref('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  assert.equal(safeHref('mailto:a@example.com'), 'mailto:a@example.com');
  for (const bad of ['javascript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', 'file:///etc', '/relative']) {
    assert.equal(safeHref(bad), undefined, bad);
  }
});

test('export: raw HTML is printed as text and images are never fetched', () => {
  const c = convo('<img src=x onerror=alert(1)>\n\n<script>bad()</script>\n\n![alt "q"](https://track.example/p.png)\n\n[go](javascript:alert(1))');
  const html = renderHtml(c, DEFAULT_OPTIONS);
  assert.doesNotMatch(html, /<img|<script|href="javascript/i);
  assert.match(html, /&#60;script&#62;bad\(\)/);
  const pdf = buildPdf(c, DEFAULT_OPTIONS);
  const text = texts(pdf.definition.content);
  for (const out of [html, text]) assert.match(out, /Image not included/);
  assert.ok(text.includes('<script>bad()</script>'));
  assert.ok(text.includes('javascript:alert(1)'), 'the refused address stays visible');
  assert.doesNotMatch(JSON.stringify(pdf.definition), /"(link|image|svg)":"(javascript|https:\/\/track)/);
  assert.match(pdf.warnings.join(), /image/i);
});

test('export: the title is escaped in HTML', () => {
  const c = parseConversation(raw([md('a')], { title: '</title><script>x</script>' }));
  assert.doesNotMatch(renderHtml(c, DEFAULT_OPTIONS), /<script>/);
});

test('export: text that markdown would hide is still printed', () => {
  const c = convo('line one\nline two\n\n[ref]: https://example.com/hidden\n\na &amp; b &lt;c&gt; &#8364; &unknown;');
  const text = texts(buildPdf(c, DEFAULT_OPTIONS).definition.content);
  assert.match(text, /line one\nline two/);
  assert.match(text, /\[ref\]: https:\/\/example\.com\/hidden/);
  assert.match(text, /a & b <c> € &unknown;/);
  assert.match(renderHtml(c, DEFAULT_OPTIONS), /\[ref\]: https:\/\/example\.com\/hidden/);
});

test('export: each character gets a bundled font that has its glyph', () => {
  const fonts = (s: string) => splitRuns(s, 'NotoSans', hanHint(s)).runs.map((r) => [r.font, r.text]);
  assert.deepEqual(fonts('Привет é'), [['NotoSans', 'Привет é']]);
  assert.deepEqual(fonts('日本語です'), [['NotoSansJP', '日本語です']]);
  assert.deepEqual(fonts('한국어'), [['NotoSansKR', '한국어']]);
  assert.deepEqual(fonts('繁體中文'), [['NotoSansTC', '繁體中文']]);
  assert.deepEqual(fonts('ok 👩‍💻!'), [['NotoSans', 'ok '], ['NotoEmoji', '👩‍💻'], ['NotoSans', '!']]);
  assert.deepEqual(fonts('a → b')[1]![0], 'NotoSansMono');
});

test('export: a character no font covers is named, never dropped', () => {
  const { runs, missing } = splitRuns('a\u{13000}b', 'NotoSans', 'zh');
  assert.equal(runs.map((r) => r.text).join(''), 'a[U+13000]b');
  assert.deepEqual(missing, ['U+13000']);
  assert.match(buildPdf(convo('\u{13000}'), DEFAULT_OPTIONS).warnings.join(), /U\+13000/);
});

test('export: code keeps indentation and tabs become aligned spaces', () => {
  const text = texts(buildPdf(convo('```ts\nif (a) {\n\tb();\n    c();\n}\n```'), DEFAULT_OPTIONS).definition.content);
  assert.ok(text.includes('if (a) {\n    b();\n    c();\n}'));
});

test('export: options change the document', () => {
  const c = parseConversation(raw([md('a')], { createdAt: '2026-01-02T10:00:00Z' }));
  const on = buildPdf(c, DEFAULT_OPTIONS).definition;
  const off = buildPdf(c, { pageSize: 'LETTER', fontSize: 14, title: false, date: false, pageNumbers: false }).definition;
  assert.match(texts(on.content), /^T.*2026-01-02/s);
  assert.doesNotMatch(texts(off.content), /^T|2026/);
  assert.equal(on.pageSize, 'A4');
  assert.equal(off.pageSize, 'LETTER');
  assert.equal(off.defaultStyle.fontSize, 14);
  assert.ok(on.footer);
  assert.equal(off.footer, undefined);
  assert.doesNotMatch(texts(buildPdf(convo('a'), DEFAULT_OPTIONS).definition.content), /\d{4}-/, 'no invented date');
});

test('export: a list number is printed before its item', () => {
  const text = texts(buildPdf(convo('3. one\n4. two\n   - nested'), DEFAULT_OPTIONS).definition.content);
  assert.match(text, /3\.one4\.two•nested/);
});

test('export: plain text keeps every character, line and indent', async () => {
  const { plainToMarkdown } = await import('../src/export/markdown.ts');
  const plain = '# not a heading\n  indented *x* _y_ [z](u) <b> $5 & $6 | `c` \\n\n1. not a list\n- nor this\n\ttab';
  const text = texts(buildPdf(convo(plainToMarkdown(plain)), DEFAULT_OPTIONS).definition.content);
  assert.ok(text.includes(plain.replace('\ttab', '\u00a0'.repeat(4) + 'tab').replace('  indented', '\u00a0\u00a0indented')), text);
});
