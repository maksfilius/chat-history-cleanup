import { Marked, type RendererObject, type TokenizerAndRendererExtension } from 'marked';
import type { Block } from './domain.ts';

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Formulas stay as their LaTeX source. Without these rules markdown treats \( and \[ as escapes
 * and silently removes the delimiters, or reads a_1 and a*b*c as emphasis.
 */
const math = (name: string, level: 'block' | 'inline', rule: RegExp, start: RegExp): TokenizerAndRendererExtension => ({
  name, level,
  start: (src) => { const i = src.search(start); return i < 0 ? undefined : i; },
  tokenizer(src) {
    const match = rule.exec(src);
    return match ? { type: name, raw: match[0], text: match[1]!.trim() } : undefined;
  },
  renderer: (token) => {
    const code = `<code class="math">${escapeHtml(token.text)}</code>`;
    return level === 'block' ? `<p>${code}</p>` : code;
  },
});

/** `breaks`: a user's own line breaks are content, not layout. */
export const createMarkdown = (renderer: RendererObject = {}) => new Marked({
  gfm: true, breaks: true, renderer,
  extensions: [
    math('mathBlock', 'block', /^(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\])[ \t]*(?:\n|$)/, /^(?:\$\$|\\\[)/m),
    math('mathInline', 'inline',
      /^(\$\$[\s\S]+?\$\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]|\$(?=[^\s$])[^$\n]*?[^\s$]\$(?!\d)|\$[^\s$]\$(?!\d))/, /\$|\\\(|\\\[/),
  ],
});

/** The link target if it is safe to make clickable in a document. */
export function safeHref(href: string): string | undefined {
  // Control characters are how "java\nscript:" slips past a prefix check.
  if (/[\u0000-\u0020\u007f]/.test(href) || !/^(https?:\/\/|mailto:)/i.test(href)) return undefined;
  return href;
}

export const isLineBreak = (html: string) => /^<br\s*\/?>$/i.test(html.trim());

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
/** Markdown text may carry HTML entities. Unknown ones stay as written. */
export const decodeEntities = (s: string) =>
  s.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]+));/gi, (whole, dec, hex, name) => {
    if (name) return NAMED[name] ?? whole;
    const cp = dec ? Number(dec) : parseInt(hex, 16);
    return cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : whole;
  });

/** The message text with its citations written out as ordinary links. */
export function blockMarkdown(b: Block & { kind: 'markdown' }): string {
  if (!b.citations) return b.text;
  const plain = (s: string) => s.replace(/\s+/g, ' ')
    // Entities, not backslashes: \[ would start a formula.
    .replace(/[\\`*_[\]<>$&]/g, (x) => `&#${x.charCodeAt(0)};`);
  return `${b.text}\n\n${b.citations.map((c) => {
    const safe = safeHref(c.url);
    return `- ${plain(c.marker)} ${safe ? `[${plain(c.title)}](<${safe.replace(/[<>]/g, encodeURIComponent)}>)` : `${plain(c.title)} (${plain(c.url)})`}`;
  }).join('\n')}`;
}

/**
 * Text that must print exactly as written. Markdown would otherwise read *, _, [, # and leading
 * spaces as formatting. Brackets become entities: a backslash before [ starts a formula here.
 */
export function escapeMarkdown(text: string): string {
  return text.replace(/[\\`*_~<>|$&[\]]/g, (c) => c === '[' ? '&#91;' : c === ']' ? '&#93;' : `\\${c}`);
}

/** A whole plain text, such as a user's message: every line, space and character kept. */
export function plainToMarkdown(text: string): string {
  return text.split('\n').map((line) => {
    const lead = /^[ \t]*/.exec(line)![0];
    const rest = escapeMarkdown(line.slice(lead.length))
      // A line start that markdown reads as a heading, quote, list, rule or setext underline.
      .replace(/^([#>+=-])/, '\\$1').replace(/^(\d+)([.)])/, '$1\\$2');
    return lead.replace(/\t/g, '    ').replace(/ /g, '&#160;') + rest;
  }).join('\n');
}
