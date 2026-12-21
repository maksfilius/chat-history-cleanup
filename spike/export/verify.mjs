// Checks a finished PDF against the fixture's own expected text. Knows nothing about the renderers.
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

const squash = (s) => s.normalize('NFC').replace(/[\s\u200b-\u200d\u2060\ufe0f]/gu, '');
// Below this line is only the page number.
const FOOTER = 42;

export async function verify(bytes, fixture, { footer = true } = {}) {
  const task = getDocument({ data: new Uint8Array(bytes), disableFontFace: true, verbosity: 0 });
  const document = await task.promise;
  let text = '';
  const pageStarts = new Set();
  const origin = []; // per character of `text`: its item and index in that item
  const problems = [];
  const links = new Set();
  const footers = [];
  let size;
  let images = 0;
  for (let p = 1; p <= document.numPages; p++) {
    const page = await document.getPage(p);
    const [, , width, height] = page.view;
    size ??= [width, height];
    const { items } = await page.getTextContent({ disableNormalization: true });
    pageStarts.add(text.length);
    let printed = 0;
    for (const item of items) {
      if (!item.str?.trim()) continue;
      const [x, y] = [item.transform[4], item.transform[5]];
      if (y < FOOTER) { footers.push(item.str.trim()); continue; }
      printed++;
      if (x < 0 || x + item.width > width - 20 || y > height) problems.push(`page ${p}: outside the page: ${item.str.slice(0, 40)}`);
      [...item.str].forEach((c, index) => {
        for (const unit of squash(c)) { text += unit; for (let i = 0; i < unit.length; i++) origin.push({ item, index }); }
      });
    }
    const { fnArray } = await page.getOperatorList();
    const drawn = fnArray.filter((f) => f === OPS.paintImageXObject).length;
    images += drawn;
    if (!printed && !drawn) problems.push(`page ${p}: blank`);
    for (const a of await page.getAnnotations()) if (a.url) links.add(a.unsafeUrl ?? a.url);
  }

  // Every expected piece must follow the previous one. Text in between may only be list
  // markers, the date or a repeated table header.
  const extra = new Set(fixture.extra.map(squash));
  /** The end of `needle` at `i`. A repeated table header may interrupt it at the top of a page. */
  const endOf = (needle, i) => {
    for (let n = 0; n < needle.length; n++, i++) {
      const header = pageStarts.has(i) && n > 0 && [...extra].find((h) => text.startsWith(h, i));
      if (header) i += header.length;
      if (text[i] !== needle[n]) return -1;
    }
    return i;
  };
  const find = (needle, from) => {
    const whole = text.indexOf(needle, from);
    if (whole >= 0) return [whole, whole + needle.length];
    for (let i = from; (i = text.indexOf(needle.slice(0, 12), i)) >= 0; i++) {
      const end = endOf(needle, i);
      if (end >= 0) return [i, end];
    }
    return [-1, -1];
  };
  let at = 0;
  let found = 0;
  const gaps = [];
  let codeX;
  for (const { kind, text: wanted } of fixture.expected) {
    const needle = squash(wanted);
    const [i, end] = find(needle, at);
    if (i < 0 && text.slice(at).normalize('NFKC').includes(needle.normalize('NFKC'))) {
      // Looks right on the page, but search and copy give different characters.
      problems.push(`copied as other characters (${kind}): ${wanted.slice(0, 60)}`);
      continue;
    }
    if (i < 0) { problems.push(`missing or out of order (${kind}): ${wanted.slice(0, 60)}`); continue; }
    found++;
    if (i > at) gaps.push(text.slice(at, i));
    at = end;
    if (kind !== 'code') { codeX = undefined; continue; }
    // Indentation: the first visible glyph must sit N columns right of the block's first line.
    const { item, index } = origin[i];
    const advance = item.width / [...item.str].length;
    let columns = 0;
    for (const c of wanted) { if (c === ' ') columns++; else if (c === '\t') columns += 4 - columns % 4; else break; }
    const x = item.transform[4] + index * advance - columns * item.height * 0.6;
    codeX ??= x;
    if (Math.abs(x - codeX) > 1.5) problems.push(`indentation off by ${(x - codeX).toFixed(1)}pt: ${wanted.slice(0, 40)}`);
  }
  if (at < text.length) gaps.push(text.slice(at));
  // Text next to an already reported loss is the same defect, not a second one.
  if (found === fixture.expected.length) {
    for (const gap of gaps) if (!extra.has(gap) && !/^(\d+\.|•)$/.test(gap)) problems.push(`unexpected text: ${gap.slice(0, 60)}`);
  }
  for (const url of fixture.links) if (!links.has(url)) problems.push(`link not clickable: ${url}`);
  for (const url of links) if (!fixture.links.includes(url)) problems.push(`unexpected link: ${url}`);
  if (images !== fixture.images) problems.push(`images: ${images} of ${fixture.images}`);
  const pages = document.numPages;
  const wantedFooters = footer ? Array.from({ length: pages }, (_, i) => String(i + 1)) : [];
  if (footers.join() !== wantedFooters.join()) problems.push(`page numbers: ${footers.slice(0, 5).join()}…`);
  await task.destroy();
  return { pages, size, found, expected: fixture.expected.length, problems };
}
