// macOS only: reads the benchmark's PDFs with Apple PDFKit, the engine behind Preview, and checks
// that every expected piece is in the text it would copy.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FIXTURES } from './fixtures.ts';

const squash = (s) => s.normalize('NFC').replace(/[\s\u200b-\u200d\u2060\ufe0f]/gu, '');
const script = `ObjC.import('Quartz'); function run([path]) {
  const d = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(path));
  return d.isNil() ? 'null' : JSON.stringify(Array.from({ length: Number(d.pageCount) }, (_, i) => ObjC.unwrap(d.pageAtIndex(i).string))); }`;
for (const id of Object.keys(FIXTURES)) {
  const path = fileURLToPath(new URL(`out/${id}-B-pdfmake.pdf`, import.meta.url));
  const result = JSON.parse(execFileSync('osascript', ['-l', 'JavaScript', '-e', script, path], { encoding: 'utf8', maxBuffer: 1e9 }));
  if (!result) { console.log(id, 'DID NOT OPEN'); process.exitCode = 1; continue; }
  // Without its page number, so that a paragraph crossing a page stays in one piece.
  const text = result.map((page, i) => squash(page).replace(new RegExp(`^${i + 1}(?!\\d)|${i + 1}$`), '')).join('');
  // Readers order table cells differently, so this checks presence; bench.mjs checks order.
  const { expected } = FIXTURES[id]();
  const lost = expected.filter((e) => !text.includes(squash(e.text)));
  console.log(id, `${result.length} pages`, `${expected.length - lost.length}/${expected.length}`, lost.slice(0, 4).map((e) => e.text.slice(0, 50)));
}
