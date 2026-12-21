// Deterministic synthetic conversations and the text each one must produce. The expected text is
// written down next to the markdown, never derived from the parser under test.

/** `message` is absent for the title. */
export interface Expected { kind: 'text' | 'code' | 'cell'; text: string; message?: string }
export interface Fixture { id: string; source: unknown; expected: Expected[]; links: string[];
  /** Text that may appear between expected pieces: the date and table headers repeated on a new page. */
  extra: string[];
  images: number;
  /** Parts of the report the user must see. */
  warnings: RegExp[] }

const WORDS = ('time value system result simple local report number change question answer review detail '
  + 'window letter section memory process signal garden river market paper bridge winter engine planet '
  + 'method sample pattern record travel supply nature object reason filter').split(' ');

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Builder {
  expected: Expected[] = [];
  links: string[] = [];
  extra = ['2026-01-02'];
  images = 0;
  warnings: RegExp[] = [];
  private blocks: unknown[] = [];
  private current?: string;
  /** Source fields that replace the generated ones. */
  source: Record<string, unknown> = {};
  messages: unknown[] = [];
  private parts: string[] = [];
  private random: () => number;
  private id: string;
  private title: string;
  constructor(id: string, title: string, seed: number) {
    this.id = id; this.title = title; this.random = rng(seed);
    this.want('text', title);
  }
  want(kind: Expected['kind'], text: string) { this.expected.push({ kind, text, message: this.current }); return this; }
  words(n: number) { return Array.from({ length: n }, () => WORDS[Math.floor(this.random() * WORDS.length)]).join(' '); }
  block(markdown: string, text = markdown) { this.parts.push(markdown); this.want('text', text); return this; }
  heading(text: string, depth = 2) { return this.block(`${'#'.repeat(depth)} ${text}`, text); }
  list(items: string[], ordered = false) {
    this.parts.push(items.map((t, i) => `${ordered ? `${i + 1}.` : '-'} ${t}`).join('\n'));
    for (const t of items) this.want('text', t);
    return this;
  }
  code(lines: string[], language = '', fence = '```') {
    this.parts.push([fence + language, ...lines, fence].join('\n'));
    for (const l of lines) if (l.trim()) this.want('code', l);
    return this;
  }
  table(rows: string[][]) {
    const line = (r: string[]) => `| ${r.join(' | ')} |`;
    this.parts.push([line(rows[0]!), line(rows[0]!.map(() => '---')), ...rows.slice(1).map(line)].join('\n'));
    this.extra.push(rows[0]!.join(''));
    for (const r of rows) for (const c of r) this.want('cell', c);
    return this;
  }
  link(label: string, url: string) { this.links.push(url); return `[${label}](${url})`; }
  /** A block that is not markdown, with the marker or caption it must print. */
  other(block: Record<string, unknown>, printed?: string) {
    this.flush();
    this.blocks.push(block);
    return printed ? this.want('text', printed) : this;
  }
  flush(extra = {}) {
    if (this.parts.length) this.blocks.push({ kind: 'markdown', text: this.parts.join('\n\n'), ...extra });
    this.parts = [];
  }
  /** Wraps the content written by `body` in the required first and last markers. */
  message(role: 'user' | 'assistant', body: () => void) {
    const tag = `MSG-${String(this.messages.length + 1).padStart(4, '0')}-${role.toUpperCase()}`;
    this.current = tag;
    this.want('text', role === 'user' ? 'User' : 'Assistant');
    this.block(`${tag}-BEGIN`);
    body();
    this.block(`${tag}-END`);
    this.flush();
    this.messages.push({ id: tag, role, blocks: this.blocks });
    this.blocks = [];
    return this;
  }
  build(): Fixture {
    return {
      id: this.id, expected: this.expected, links: this.links, extra: this.extra, images: this.images, warnings: this.warnings,
      source: {
        schemaVersion: 1, id: this.id, platform: 'fixture', title: this.title,
        createdAt: '2026-01-02T10:00:00Z', expectedMessageCount: this.messages.length, messages: this.messages, ...this.source,
      },
    };
  }
}
const alternate = (b: Builder, count: number, body: (i: number) => void) => {
  for (let i = 0; i < count; i++) b.message(i % 2 ? 'assistant' : 'user', () => body(i));
  return b;
};

function f1() {
  const b = new Builder('F1', 'Planning a small garden', 1);
  alternate(b, 10, (i) => {
    const [x, y, z] = [b.words(5), b.words(3), b.words(30)];
    b.block(`Intro ${i} **${x}** and *${y}*, then ~~old~~ ${z}.`, `Intro ${i} ${x} and ${y}, then old ${z}.`);
    if (i % 2) {
      b.heading(`Section ${i}`, 1 + i % 3);
      b.list([`First ${b.words(4)}`, `Second ${b.words(20)}`, `Third ${b.words(4)}`], i % 4 === 1);
      const quote = b.words(25);
      b.block(`> Quote ${quote}`, `Quote ${quote}`);
    }
    const url = `https://example.com/page/${i}?a=1&b=two`;
    b.block(`See ${b.link(`reference ${i}`, url)} for ${x}.`, `See reference ${i} for ${x}.`);
  });
  return b.build();
}

function longChat(id: string, count: number, seed: number) {
  const b = new Builder(id, `Long conversation ${count}`, seed);
  alternate(b, count, (i) => {
    b.heading(`Topic ${i}`, 3);
    for (let p = 0; p < 4; p++) {
      const [head, mid, tail] = [b.words(15), b.words(2), b.words(30)];
      b.block(`PAR-${i}-${p} ${head} \`${mid}\` ${tail}.`, `PAR-${i}-${p} ${head} ${mid} ${tail}.`);
    }
    if (id === 'F3' && i % 10 === 9) {
      b.code([`function step${i}() {`, `    return ${i};`, '}'], 'js');
      b.table([['Key', 'Value'], [`k${i}`, b.words(3)], [`n${i}`, b.words(3)]]);
    }
  });
  return b.build();
}

function f4() {
  const b = new Builder('F4', 'Code and tables', 4);
  b.message('user', () => b.block('Show code and tables.'));
  b.message('assistant', () => {
    b.heading('Unbroken line').code([Array.from({ length: 200 }, (_, i) => String.fromCharCode(97 + i % 26)).join('')]);
    b.heading('Tabs and spaces').code(['root:', '\tone tab', '\t\ttwo tabs', '  two spaces', '    a    b']);
    b.heading('Nested TypeScript').code([
      'export function walk<T extends { children?: T[] }>(node: T, visit: (n: T) => void): void {',
      '  for (const child of node.children ?? []) {', '    if (child !== node) {', '      walk(child, visit);', '    }', '  }',
      '  visit(node); // <b>not html</b> &amp; `ticks` → ok', '}',
    ], 'ts');
    b.heading('Fence inside a fence').code(['```js', 'const a = 1;', '```'], 'md', '````');
    b.heading('Two pages of code').code(Array.from({ length: 150 }, (_, i) => `${' '.repeat(i % 5 * 2)}line_${String(i).padStart(3, '0')} = ${b.words(3).replaceAll(' ', '_')}`), 'py');
    b.heading('Twelve columns').table([
      Array.from({ length: 12 }, (_, c) => `Column${c + 1}`),
      ...Array.from({ length: 6 }, (_, r) => Array.from({ length: 12 }, (_, c) => `r${r}c${c} ${b.words(1)}`)),
    ]);
    b.heading('One hundred rows').table([
      ['Row', 'Name', 'Comment'],
      ...Array.from({ length: 100 }, (_, r) => [`row-${r}`, b.words(2), b.words(10)]),
    ]);
  });
  return b.build();
}

function f6() {
  const b = new Builder('F6', 'Языки · 言語 · 語言 · 언어 · Größe', 6);
  const samples: [string, string][] = [
    ['English', 'Curly “quotes”, an em dash — and an ellipsis… naïve café, 20 €.'],
    ['Deutsch', 'Größenänderung: Übermäßig schöne Straßen, ÄÖÜ äöü ß „Anführung“.'],
    ['Русский', 'Съешь же ещё этих мягких французских булок, да выпей чаю. «Ёлка» № 5.'],
    ['日本語', '吾輩は猫である。名前はまだ無い。カタカナ、ひらがな、漢字を「確認」する。直す・骨・海。'],
    ['한국어', '키스의 고유조건은 입술끼리 만나야 하고 특별한 기술은 필요치 않다.'],
    ['繁體中文', '天地玄黃，宇宙洪荒。日月盈昃，辰宿列張。請確認「標點符號」與直骨海。'],
    ['Emoji', 'Done ✅ rocket 🚀 family 👨‍👩‍👧 flag 🇩🇪 skin 👍🏽 heart ❤️ end.'],
    ['Symbols', 'Arrows → ⇒ ↔, math ≤ ≥ ≠ ∑ √ ∞, box ├── └──, check ☑.'],
  ];
  for (const [name, text] of samples) {
    b.message('user', () => b.block(name));
    b.message('assistant', () => b.heading(name).block(text).block(`**${text}**`, text).code([`  // ${text}`]).table([[name, 'x'], [text, 'y']]));
  }
  b.message('user', () => b.block(samples.slice(0, 6).map((s) => s[1]).join(' ')));
  return b.build();
}

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAAAgCAIAAAAt/+nTAAAAS0lEQVR42u3XsQ0AIAgEQIZwMEdkU10AKxqNl3z5BVd9iDGzzMooc1s/AAAAAABagFcOPfUBAAAAAHoASwwAAADgH7DEAAAAAN8CNhj+jJc3ThJPAAAAAElFTkSuQmCC';
const JPEG = 'data:image/jpeg;base64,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';

function f5() {
  const b = new Builder('F5', 'Formulas and links', 5);
  b.message('user', () => b.block('Derive $E = mc^2$ and \\(a_1 * b_1 * c_1\\), it costs $5 today.'));
  b.message('assistant', () => {
    b.block('Inline \\(\\frac{a}{b}\\), subscripts $x_{i,j}$ and Greek $\\alpha + \\Omega$.');
    b.block('$$\n\\int_0^1 x^2 \\, dx = \\frac{1}{3}\n- \\sum_{n=1}^{\\infty} \\frac{1}{n^2}\n$$');
    b.block('\\[ \\mathbf{A}\\vec{x} = \\lambda\\vec{x} \\]');
    b.block('Unicode: ∀x ∈ ℝ, ∂f/∂x ≈ ∇f · √2 ± ∞.');
    b.block(`Read ${b.link('the page', 'https://example.com/a_b_c?x=1#top')}.`, 'Read the page.');
    const long = `https://example.com/${'very-long-segment/'.repeat(12)}end`;
    b.links.push(long);
    b.block(long);
    b.block('Two sources 【1】 and 【2】.');
    b.flush({ citations: [
      { marker: '【1】', title: 'First source', url: 'https://example.com/one' },
      { marker: '【2】', title: 'Second [draft] source', url: 'https://example.com/two?a=(1)' },
    ] });
    b.links.push('https://example.com/one', 'https://example.com/two?a=(1)');
    b.want('text', '【1】 First source').want('text', '【2】 Second [draft] source');
  });
  b.warnings.push(/LaTeX/);
  return b.build();
}

/** Two edits of one question and two answers to another; the shown branch has 8 messages. */
function f7(branchId?: string) {
  const b = new Builder('F7', 'Edited and regenerated', 7);
  alternate(b, 8, (i) => b.block(`Kept ${i} ${b.words(12)}`));
  const main = b.messages as Record<string, unknown>[];
  const nodes: Record<string, unknown>[] = main.map((m, i) => ({ ...m, parent: i ? main[i - 1]!.id : null }));
  const hidden = (id: string, parent: string) => ({ id, parent, role: 'user', blocks: [{ kind: 'markdown', text: `HIDDEN-ALTERNATIVE ${id}` }] });
  nodes.splice(2, 0, hidden('old-question', nodes[1]!.id as string), hidden('old-answer', 'old-question'));
  nodes.push(hidden('other-answer', main[6]!.id as string));
  b.source = { messages: undefined, nodes, branchId, expectedMessageCount: undefined };
  b.warnings.push(/other versions/i, /does not say how many/);
  return b.build();
}

function f8() {
  const b = new Builder('F8', 'Images and files', 8);
  b.message('user', () => b.block('Two images:').other({ kind: 'image', alt: 'Blue and orange squares', data: PNG }, 'Blue and orange squares')
    .other({ kind: 'image', alt: 'Green circle', data: JPEG }, 'Green circle'));
  b.message('assistant', () => b.block('The rest cannot be shown.')
    .other({ kind: 'chart', description: 'Sales by month' }, '[Content not included: chart, Sales by month]')
    .other({ kind: 'image', alt: 'Deleted photo' }, '[Image not included: Deleted photo]')
    .other({ kind: 'image', alt: 'Damaged file', data: `data:image/png;base64,${'AAAA'.repeat(20)}` }, '[Image not included: Damaged file]')
    .other({ kind: 'attachment', description: 'report.xlsx' }, '[Content not included: attachment, report.xlsx]')
    .other({ kind: 'canvas', description: 'Draft letter' }, '[Content not included: canvas, Draft letter]'));
  b.images = 2;
  b.warnings.push(/1 chart, 2 image, 1 attachment, 1 canvas/);
  return b.build();
}

/** Hostile content. It must print as plain text, run nothing and load nothing. */
function f10() {
  const b = new Builder('F10', '../../<script>pwned=1</script>\u202efdp', 10);
  // The direction override would reverse the rest of the line, so its code is printed instead.
  b.expected[0]!.text = '../../<script>pwned=1</script>[U+202E]fdp';
  b.extra = [];
  b.source = { createdAt: 'not a date' };
  b.message('user', () => {
    b.block('<script>globalThis.pwned = 1</script>').block('<img src="https://track.example/a.png" onerror="pwned=1">');
    b.block('<svg onload="pwned=1"><circle/></svg>').block('Text with <b onclick="pwned=1">inline</b> tags');
    b.block('![pixel](https://track.example/b.png)', '[Image not included: pixel]');
    b.block('[go](javascript:pwned=1) and [file](file:///etc/passwd)', 'go (javascript:pwned=1) and file (file:///etc/passwd)');
    b.block('[ref]: https://example.com/ref');
  });
  b.messages[0] = { ...b.messages[0] as object, role: 'root' };
  b.expected.find((e) => e.text === 'User')!.text = 'Unknown role';
  b.warnings.push(/1 unknown role/);
  return b.build();
}

function f11(known: boolean) {
  const b = new Builder(known ? 'F11' : 'F11b', 'Part of a chat', 11);
  if (known) b.want('text', 'Incomplete source: 90 of 100 messages were available.');
  alternate(b, 90, (i) => b.block(`Part ${i}`));
  b.source = { expectedMessageCount: known ? 100 : undefined };
  b.warnings.push(known ? /90 of 100/ : /does not say how many/);
  return b.build();
}

function f12() {
  const b = new Builder('F12', 'One huge message', 12);
  b.message('assistant', () => {
    for (let p = 0; p < 40; p++) b.block(`PAR-${p} ${b.words(125)}.`);
    b.code(Array.from({ length: 400 }, (_, i) => `${' '.repeat(i % 4 * 2)}call_${i}(${b.words(8).replaceAll(' ', ', ')})`));
    b.table([['Row', 'Text'], ...Array.from({ length: 150 }, (_, r) => [`row-${r}`, b.words(12)])]);
    // One cell taller than a page: the row has to continue, not vanish.
    b.table([['Key', 'Tall cell'], ['tall', b.words(1200)]]);
    b.block(`MIDDLE ${b.words(2)}`).block(`> ${'Quoted '.repeat(900)}`, 'Quoted '.repeat(900));
  });
  return b.build();
}

/** The six ordered messages of the selection tests. */
function selection() {
  const b = new Builder('S', 'Selection', 20);
  return alternate(b, 6, (i) => b.block(`Content ${i} ${b.words(8)}`)).build();
}

// F3 was run early in S1: a slow or lossy engine would have ended the comparison.
export const FIXTURES: Record<string, () => Fixture> = {
  F1: f1, F2: () => longChat('F2', 100, 2), F3: () => longChat('F3', 500, 3), F4: f4, F5: f5, F6: f6,
  F7: () => f7('MSG-0008-ASSISTANT'), F8: f8, F10: f10, F11: () => f11(true), F11b: () => f11(false), F12: f12, S: selection,
};
/** F7 without the shown branch: the source does not say which version to use. */
export const branchless = () => ({ ...f7().source as object, id: 'F7?', title: 'Branch not stated' });

/** F9 and F13: small chats with repeating titles, some labelled as archived or in a project. */
export const bulk = (count: number) => Array.from({ length: count }, (_, i) => {
  const b = new Builder(`bulk-${i}`, ['Same title', 'Same title', '日本語のチャット', 'Отчёт: план/итог', '한국어 대화'][i % 5]!, 100 + i);
  alternate(b, 10, (n) => b.heading(`Part ${n}`).block(b.words(60)).list([b.words(5), b.words(5)]));
  return { ...b.build().source as object, archived: i % 5 === 1, project: i % 5 === 3 ? 'Work' : undefined };
});
