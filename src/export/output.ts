import type { Token, Tokens } from 'marked';
import { imageText, markerText, notices, omissions, ROLE_LABELS, type Conversation, type ExportOptions } from './domain.ts';
import { blockMarkdown, createMarkdown, decodeEntities, isLineBreak } from './markdown.ts';
import type { ExportPlan, Format } from './plan.ts';

export interface Output { bytes: Uint8Array; warnings: string[] }

export const MIME: Record<Format, string> = {
  pdf: 'application/pdf', md: 'text/markdown', json: 'application/json', txt: 'text/plain',
};
const markdown = createMarkdown();

// --- Markdown -------------------------------------------------------------------------------

/** One message must not swallow the next: close an open fence, show HTML blocks as text. */
function contained(text: string): string {
  return markdown.lexer(text).map((t) => {
    if (t.type === 'html') return t.raw.replaceAll('<', '&lt;');
    const fence = t.type === 'code' && /^ {0,3}(`{3,}|~{3,})/.exec(t.raw)?.[1];
    if (!fence) return t.raw;
    const closed = new RegExp(`\\n {0,3}\\${fence[0]}{${fence.length},}[ \\t]*\\s*$`).test(t.raw);
    return closed ? t.raw : `${t.raw.replace(/\n$/, '')}\n${fence}`;
  }).join('').trim();
}

const toMarkdown = (c: Conversation, o: ExportOptions) => [
  ...(o.title ? [`# ${c.title.replace(/\s+/g, ' ').replace(/[\\`*_[\]<>#]/g, '\\$&')}`] : []),
  ...(o.date && c.createdAt ? [c.createdAt.slice(0, 10)] : []),
  ...notices(c).map((n) => `> ${n}`),
  ...c.messages.flatMap((m) => [
    `## ${ROLE_LABELS[m.role]}`,
    ...m.blocks.map((b) => b.kind === 'markdown' ? contained(blockMarkdown(b)) : markerText(b).replace(/[\\`*_[\]<>]/g, '\\$&')),
  ]),
].join('\n\n') + '\n';

// --- Plain text -----------------------------------------------------------------------------

const inlineText = (tokens: Token[] = []): string => tokens.map((t): string => {
  switch (t.type) {
    case 'br': return '\n';
    case 'checkbox': return (t as Tokens.Checkbox).checked ? '[x] ' : '[ ] ';
    case 'image': return `${imageText((t as Tokens.Image).text)} (${(t as Tokens.Image).href})`;
    case 'html': return isLineBreak(t.raw) ? '\n' : t.raw;
    case 'codespan': case 'escape': case 'mathInline': return (t as Tokens.Text).text;
    case 'link': {
      const label = inlineText((t as Tokens.Link).tokens);
      const { href } = t as Tokens.Link;
      return label === href ? label : `${label} (${href})`;
    }
    default:
      if ('tokens' in t && t.tokens) return inlineText(t.tokens);
      return t.type === 'text' ? decodeEntities((t as Tokens.Text).text) : t.raw;
  }
}).join('');

const indent = (text: string, by: string) => text.replace(/\n(?=[^\n])/g, `\n${by}`);
const blockText = (tokens: Token[], gap = '\n\n'): string => tokens.filter((t) => t.type !== 'space').map((t): string => {
  switch (t.type) {
    case 'code': case 'mathBlock': return (t as Tokens.Code).text;
    case 'hr': return '----';
    case 'html': case 'def': return t.raw.trim();
    case 'checkbox': return inlineText([t]).trim();
    case 'blockquote': return `> ${indent(blockText((t as Tokens.Blockquote).tokens), '> ')}`;
    case 'table': return [(t as Tokens.Table).header, ...(t as Tokens.Table).rows]
      .map((r) => r.map((x) => inlineText(x.tokens).replace(/\n/g, ' ')).join(' | ')).join('\n');
    case 'list': return (t as Tokens.List).items.map((item, i) => {
      const mark = (t as Tokens.List).ordered ? `${(Number((t as Tokens.List).start) || 1) + i}. ` : '- ';
      return mark + indent(blockText(item.tokens, '\n'), ' '.repeat(mark.length));
    }).join('\n');
    default: return inlineText('tokens' in t && t.tokens ? t.tokens : [t]);
  }
}).join(gap);

const toPlainText = (c: Conversation, o: ExportOptions) => [
  ...(o.title ? [c.title] : []),
  ...(o.date && c.createdAt ? [c.createdAt.slice(0, 10)] : []),
  ...notices(c),
  ...c.messages.flatMap((m) => [
    `=== ${ROLE_LABELS[m.role]} ===`,
    ...m.blocks.map((b) => b.kind === 'markdown' ? blockText(markdown.lexer(blockMarkdown(b))) : markerText(b)),
  ]),
].join('\n\n') + '\n';

// --- JSON -----------------------------------------------------------------------------------

/** Our own format, readable by parseConversation. Not a file ChatGPT can restore. */
function toJson({ conversation: c }: ExportPlan): string {
  const { coverage, availableMessageCount, expectedMessageCount, warnings, messages, ...rest } = c;
  return JSON.stringify({
    ...rest,
    // Describes this file. A part leaves it out, so it never reads back as a complete chat.
    expectedMessageCount: messages.length === availableMessageCount ? expectedMessageCount : undefined,
    source: { coverage, availableMessageCount, expectedMessageCount, warnings },
    messages,
  }, null, 2) + '\n';
}

/** Every format except PDF, which needs a layout engine. */
export function renderText(plan: ExportPlan): Output {
  const { conversation: c, options, format } = plan;
  if (format === 'pdf') throw new Error('PDF has its own renderer');
  const text = format === 'md' ? toMarkdown(c, options) : format === 'txt' ? toPlainText(c, options) : toJson(plan);
  return { bytes: new TextEncoder().encode(text), warnings: [...c.warnings, ...omissions(c, format === 'json')] };
}

// --- Files ----------------------------------------------------------------------------------

/** Structural check of finished bytes, before the user is told the export worked. */
export function validateOutput(format: Format, bytes: Uint8Array): void {
  let ok = bytes.length > 0;
  if (ok && format === 'pdf') {
    const ascii = (part: Uint8Array) => String.fromCharCode(...part);
    ok = ascii(bytes.slice(0, 5)) === '%PDF-' && /%%EOF\s*$/.test(ascii(bytes.slice(-32)));
  }
  if (ok && format === 'json') {
    try { JSON.parse(new TextDecoder().decode(bytes)); } catch { ok = false; }
  }
  if (!ok) throw new Error(`The result is not a valid ${format.toUpperCase()} file`);
}

/** A name that is safe on any disk and in a ZIP, and not yet in `taken`. Adds itself to `taken`. */
export function safeFilename(title: string, extension: string, taken: Set<string> = new Set()): string {
  let base = title.normalize('NFC')
    // Separators, characters Windows refuses, control characters and text-direction overrides.
    .replace(/[\\/:*?"<>|\p{Cc}\p{Cs}\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gu, ' ')
    .replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').replace(/(^| )\.+(?= )/g, '').trim();
  // Disks allow 255 bytes; one character can take four.
  while (new TextEncoder().encode(base).length > 200) base = [...base].slice(0, -1).join('').trimEnd();
  if (!base) base = 'conversation';
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(base)) base = base.replace(/^[^.]+/, '$&_');
  let name = `${base}.${extension}`;
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base} (${n}).${extension}`;
  taken.add(name.toLowerCase());
  return name;
}
