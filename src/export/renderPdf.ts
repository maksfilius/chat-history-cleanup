import type { Token, Tokens } from 'marked';
import { imageText, markerText, notices, omissions, ROLE_LABELS, type Conversation, type ExportOptions } from './domain.ts';
import { hanHint, splitRuns, type FontFamily, type HanHint } from './fonts.ts';
import { blockMarkdown, createMarkdown, decodeEntities, isLineBreak, safeHref } from './markdown.ts';

/**
 * Candidate B: markdown tokens -> a pdfmake document definition. Pure; the caller owns the engine.
 * pdfmake ships no types, and its definitions are plain data.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Node = Record<string, any>;
interface Style { bold?: boolean; italics?: boolean; decoration?: string; color?: string; link?: string; mono?: boolean }

const PAGE_WIDTH = { A4: 595.28, LETTER: 612 };
const MARGIN = 42;
const CODE_SCALE = 0.88;
const LINK = '#1554a8';
const markdown = createMarkdown();

const codeLayout = {
  hLineWidth: () => 0, vLineWidth: () => 0,
  paddingLeft: () => 8, paddingRight: () => 8, paddingTop: () => 6, paddingBottom: () => 6,
};
const quoteLayout = {
  ...codeLayout, vLineWidth: (i: number) => (i === 0 ? 2 : 0), vLineColor: () => '#cccccc',
  paddingLeft: () => 10, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0,
};
const CELL_PADDING = 3;
const gridLayout = {
  hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => '#bbbbbb', vLineColor: () => '#bbbbbb',
  paddingLeft: () => CELL_PADDING, paddingRight: () => CELL_PADDING, paddingTop: () => 3, paddingBottom: () => 3,
};

/** Tabs align to 4 columns: PDF text has no tab stops. */
const expandTabs = (line: string) => {
  let out = '';
  for (const c of line) out += c === '\t' ? ' '.repeat(4 - out.length % 4) : c;
  return out;
};

export interface PdfPlan { definition: Node; fonts: FontFamily[]; warnings: string[] }

export function buildPdf(c: Conversation, o: ExportOptions): PdfPlan {
  const fonts = new Set<FontFamily>(['NotoSans']);
  const warnings = new Set([...c.warnings, ...omissions(c, true)]);
  let hint: HanHint = 'zh';

  const runs = (text: string, { mono, ...style }: Style): Node[] => {
    const split = splitRuns(text, mono ? 'NotoSansMono' : 'NotoSans', hint);
    for (const name of split.missing) warnings.add(`The character ${name} cannot be drawn; its code is printed instead`);
    return split.runs.map((r) => {
      fonts.add(r.font);
      return { text: r.text, font: r.font, ...style };
    });
  };

  const formula = (latex: string, style: Style) => {
    warnings.add('Formulas are shown as LaTeX source');
    return runs(latex, { ...style, mono: true });
  };

  const inline = (tokens: Token[] | undefined, style: Style): Node[] => (tokens ?? []).flatMap((t): Node[] => {
    const nested = 'tokens' in t ? t.tokens : undefined;
    switch (t.type) {
      case 'strong': return inline(nested, { ...style, bold: true });
      case 'em': return inline(nested, { ...style, italics: true });
      case 'del': return inline(nested, { ...style, decoration: 'lineThrough' });
      case 'codespan': return runs((t as Tokens.Codespan).text, { ...style, mono: true });
      case 'mathInline': return formula((t as Tokens.Generic).text, style);
      case 'br': return runs('\n', style);
      case 'checkbox': return runs((t as Tokens.Checkbox).checked ? '[x] ' : '[ ] ', style);
      case 'escape': return runs((t as Tokens.Escape).text, style);
      case 'html': return runs(isLineBreak(t.raw) ? '\n' : (t as Tokens.Tag).text, style);
      case 'image':
        warnings.add('An image was not included');
        return runs(imageText((t as Tokens.Image).text), { ...style, italics: true });
      case 'link': {
        const link = safeHref((t as Tokens.Link).href);
        return link ? inline(nested, { ...style, link, color: LINK, decoration: 'underline' })
          : [...inline(nested, style), ...runs(` (${(t as Tokens.Link).href})`, style)];
      }
      case 'text': return nested ? inline(nested, style) : runs(decodeEntities((t as Tokens.Text).text), style);
      default: return runs(t.raw, style);
    }
  });

  const codeBlock = (text: string, width: number): Node => ({
    table: {
      // Fixed width: with '*' one long token would push the table past the page edge.
      widths: [width - 16],
      body: [[{
        text: runs(text.split('\n').map(expandTabs).join('\n'), { mono: true }),
        fontSize: o.fontSize * CODE_SCALE, preserveLeadingSpaces: true, fillColor: '#f5f5f5',
      }]],
    },
    layout: codeLayout, margin: [0, 2, 0, 8],
  });

  const table = (t: Tokens.Table, width: number, style: Style): Node => {
    const columns = t.header.length;
    const cells = (i: number) => [t.header[i]!, ...t.rows.map((r) => r[i]!)].map((x) => x?.text ?? '');
    const usable = width - columns * CELL_PADDING * 2 - (columns + 1) * 0.5;
    // Room for each column's longest word, so words break only when the smallest size is not enough.
    const longest = t.header.map((_, i) => Math.min(16, Math.max(2, ...cells(i).flatMap((x) => x.split(/\s+/).map((w) => w.length)))));
    let scale = 0.92;
    const needed = () => longest.map((n) => n * 0.64 * scale * o.fontSize);
    const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
    while (scale > 0.6 && total(needed()) > usable) scale -= 0.04;
    const base = needed();
    const spare = usable - total(base);
    const weights = t.header.map((_, i) => Math.min(60, Math.max(4, ...cells(i).map((x) => x.length))));
    const widths = spare > 0 ? base.map((w, i) => w + spare * weights[i]! / total(weights)) : base.map((w) => w * usable / total(base));
    const cell = (x: Tokens.TableCell, extra: Node, bold?: boolean): Node =>
      ({ text: inline(x.tokens, bold ? { ...style, bold } : style), alignment: x.align ?? 'left', ...extra });
    return {
      table: {
        headerRows: 1, keepWithHeaderRows: 1,
        // A row taller than a page has to be allowed to break.
        dontBreakRows: t.rows.every((r) => r.every((x) => x.text.length < 300)),
        widths,
        body: [
          t.header.map((h) => cell(h, { fillColor: '#f0f0f0' }, true)),
          ...t.rows.map((r) => r.map((x) => cell(x, {}))),
        ],
      },
      layout: gridLayout, margin: [0, 2, 0, 8],
      fontSize: o.fontSize * scale,
    };
  };

  const blocks = (tokens: Token[], width: number, style: Style): Node[] => tokens.flatMap((t): Node[] => {
    switch (t.type) {
      case 'space': return [];
      case 'heading': {
        const { depth } = t as Tokens.Heading;
        return [{
          text: inline((t as Tokens.Heading).tokens, { ...style, bold: true }), keepNext: true,
          fontSize: o.fontSize * ([1.5, 1.3, 1.15][depth - 1] ?? 1), margin: [0, 6, 0, 4],
        }];
      }
      case 'paragraph':
      case 'text':
        return [{ text: inline('tokens' in t && t.tokens ? t.tokens : [t], style), margin: [0, 0, 0, 6] }];
      case 'code': return [codeBlock((t as Tokens.Code).text, width)];
      case 'table': return [table(t as Tokens.Table, width, style)];
      case 'hr': return [{ canvas: [{ type: 'line', x1: 0, y1: 0, x2: width, y2: 0, lineWidth: 0.5, lineColor: '#bbbbbb' }], margin: [0, 6, 0, 8] }];
      case 'blockquote': return [{
        table: { widths: [width - 12], body: [[{ stack: blocks((t as Tokens.Blockquote).tokens, width - 12, { ...style, color: '#444444' }) }]] },
        layout: quoteLayout, margin: [0, 2, 0, 6],
      }];
      case 'list': {
        const list = t as Tokens.List;
        const first = Number(list.start) || 1;
        const gap = o.fontSize * (list.ordered ? 0.8 + 0.6 * String(first + list.items.length - 1).length : 1.2);
        const indent = o.fontSize * 0.5;
        // Not pdfmake's own ol/ul: it writes the number after the item's first line, so copied
        // text would read "First item 1. Second item".
        return list.items.map((item, i): Node => {
          let content = item.tokens;
          const [box, next] = content;
          // A tight task item keeps its checkbox beside the text token instead of inside it.
          if (box?.type === 'checkbox' && next && 'tokens' in next && next.tokens) {
            content = [{ ...next, tokens: [box, ...next.tokens] } as Token, ...content.slice(2)];
          }
          const inner = width - indent - gap;
          return {
            columns: [
              { width: gap, text: runs(list.ordered ? `${first + i}.` : '•', style) },
              { width: inner, stack: blocks(content, inner, style) },
            ],
            margin: [indent, 0, 0, 0],
          };
        });
      }
      case 'mathBlock': return [{ text: formula((t as Tokens.Generic).text, style), margin: [0, 2, 0, 8] }];
      case 'html':
      case 'def':
      default:
        return [{ text: inline([t], style), margin: [0, 0, 0, 6] }];
    }
  });

  const width = PAGE_WIDTH[o.pageSize] - MARGIN * 2;
  const content: Node[] = [];
  const add = (text: string, extra: Node, style: Style = {}) => {
    hint = hanHint(text);
    content.push({ text: runs(text, style), ...extra });
  };
  if (o.title) add(c.title, { fontSize: o.fontSize * 1.8, margin: [0, 0, 0, 4] }, { bold: true });
  if (o.date && c.createdAt) add(c.createdAt.slice(0, 10), { fontSize: o.fontSize * 0.85, color: '#666666' });
  for (const notice of notices(c)) add(notice, { margin: [0, 4, 0, 4], color: '#a33000' });

  for (const m of c.messages) {
    // Labels and headings wait here so they are never left alone at the bottom of a page.
    let waiting: Node[] = [{
      text: runs(ROLE_LABELS[m.role], { bold: true }), fontSize: o.fontSize * 0.9,
      color: m.role === 'user' ? LINK : '#444444', margin: [0, 12, 0, 4],
    }];
    const place = (node: Node, short: boolean) => {
      if (node.keepNext) { waiting.push(node); return; }
      if (waiting.length && short) content.push({ stack: [...waiting, node], unbreakable: true });
      else content.push(...waiting, node);
      waiting = [];
    };
    for (const b of m.blocks) {
      if (b.kind === 'image' && b.data) {
        place({ image: b.data, maxWidth: width, maxHeight: 400, margin: [0, 2, 0, 8] }, true);
        if (b.alt) place({ text: runs(b.alt, {}), fontSize: o.fontSize * 0.85, color: '#666666', margin: [0, 0, 0, 8] }, true);
        continue;
      }
      if (b.kind !== 'markdown') {
        place({ text: runs(markerText(b), {}), color: '#a33000', margin: [0, 0, 0, 6] }, true);
        continue;
      }
      const text = blockMarkdown(b);
      const messageHint = hanHint(text);
      for (const t of markdown.lexer(text)) {
        hint = hanHint(t.raw, messageHint);
        for (const node of blocks([t], width, {})) place(node, t.raw.length < 800);
      }
    }
    content.push(...waiting);
  }

  return {
    definition: {
      pageSize: o.pageSize, pageMargins: [MARGIN, MARGIN, MARGIN, 48],
      info: { title: c.title, creator: 'Chat Cleanup' },
      // css mode keeps lines even when Latin, CJK and emoji fonts share one.
      defaultStyle: { font: 'NotoSans', fontSize: o.fontSize, lineHeight: 1.45, lineHeightMode: 'css', color: '#1a1a1a' },
      content,
      ...(o.pageNumbers ? {
        footer: (page: number) => ({ text: String(page), alignment: 'center', fontSize: 8, color: '#666666', margin: [0, 16, 0, 0] }),
      } : {}),
    },
    fonts: [...fonts],
    warnings: [...warnings],
  };
}
