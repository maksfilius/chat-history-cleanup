import { imageText, markerText, notices, ROLE_LABELS, type Conversation, type ExportOptions } from './domain.ts';
import { blockMarkdown, createMarkdown, escapeHtml, isLineBreak, safeHref } from './markdown.ts';

/** Semantic HTML: the content preview, and candidate A when printed. Raw HTML from a message is always shown as text. */
const markdown = createMarkdown({
  html: (t) => isLineBreak(t.text) ? '<br>' : t.block ? `<p class="raw">${escapeHtml(t.text.trim())}</p>` : escapeHtml(t.text),
  def: ({ raw }) => `<p>${escapeHtml(raw.trim())}</p>`,
  image: ({ text }) => escapeHtml(imageText(text)),
  checkbox: ({ checked }) => checked ? '[x] ' : '[ ] ',
  link({ href, tokens }) {
    const label = this.parser.parseInline(tokens);
    const safe = safeHref(href);
    return safe ? `<a href="${escapeHtml(safe)}">${label}</a>` : `${label} (${escapeHtml(href)})`;
  },
});

const css = (o: ExportOptions) => `
@page { size: ${o.pageSize === 'A4' ? 'A4' : 'letter'}; margin: 16mm 15mm;
  ${o.pageNumbers ? '@bottom-center { content: counter(page); font: 8pt NotoSans; color: #666; }' : ''} }
* { box-sizing: border-box; }
.doc { margin: 0; background: #fff; color: #1a1a1a; font: ${o.fontSize}pt/1.45 NotoSans, NotoSansMono, NotoSansTC, NotoSansJP, NotoSansKR, NotoEmoji; overflow-wrap: anywhere;
  font-variant-ligatures: no-common-ligatures; /* otherwise "fi" is copied from the PDF as one odd character */ }
:lang(ja) { font-family: NotoSans, NotoSansMono, NotoSansJP, NotoSansTC, NotoSansKR, NotoEmoji; }
h1, h2, h3, h4, h5, h6, .role { break-after: avoid; line-height: 1.25; }
.title { font-size: 1.8em; margin: 0 0 4pt; }
.meta { color: #666; font-size: .85em; } .warn { color: #a33000; }
.role { font-weight: bold; font-size: .9em; margin: 14pt 0 4pt; color: #444; } .role.user { color: #1554a8; }
p { margin: 0 0 6pt; orphans: 2; widows: 2; } .raw { white-space: pre-wrap; }
pre, code { font-family: NotoSansMono, NotoSans, NotoSansTC, NotoSansJP, NotoSansKR, NotoEmoji; font-size: .88em; }
pre { white-space: pre-wrap; background: #f5f5f5; padding: 6pt 8pt; tab-size: 4; box-decoration-break: clone; }
pre code { font-size: 1em; }
blockquote { margin: 0 0 6pt; padding-left: 10pt; border-left: 2pt solid #ccc; color: #444; }
table { border-collapse: collapse; width: 100%; margin: 0 0 8pt; }
th, td { border: .5pt solid #bbb; padding: 3pt; text-align: left; vertical-align: top; }
thead { display: table-header-group; } tr { break-inside: avoid; } th { background: #f0f0f0; }
table:has(th:nth-child(7)) { font-size: .68em; }
img { max-width: 100%; max-height: 140mm; }
a { color: #1554a8; }`;

/** Markup only; the host page supplies the document and @font-face rules. */
export function renderHtml(c: Conversation, o: ExportOptions): string {
  return `<style>${css(o)}</style><div class="doc">`
    + (o.title ? `<h1 class="title">${escapeHtml(c.title)}</h1>` : '')
    + (o.date && c.createdAt ? `<p class="meta">${c.createdAt.slice(0, 10)}</p>` : '')
    + notices(c).map((n) => `<p class="warn">${escapeHtml(n)}</p>`).join('')
    + c.messages.map((m) => `<section${m.blocks.some((b) => b.kind === 'markdown' && /[\u3040-\u30ff]/.test(b.text)) ? ' lang="ja"' : ''}>`
      + `<div class="role ${m.role}">${ROLE_LABELS[m.role]}</div>`
      + m.blocks.map((b) => b.kind === 'markdown' ? markdown.parse(blockMarkdown(b), { async: false })
        : b.kind === 'image' && b.data ? `<p><img src="${b.data}" alt=""></p>${b.alt ? `<p class="meta">${escapeHtml(b.alt)}</p>` : ''}`
          : `<p class="warn">${escapeHtml(markerText(b))}</p>`).join('')
      + '</section>').join('') + '</div>';
}
