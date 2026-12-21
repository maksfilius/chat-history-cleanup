// Draws PDF pages to PNG for review. Usage: node spike/export/preview.mjs file.pdf 1 2 ...
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const { createCanvas } = createRequire(import.meta.url)('@napi-rs/canvas');
const [file, ...pages] = process.argv.slice(2);
const pdf = await getDocument({ data: new Uint8Array(readFileSync(file)), disableFontFace: true, verbosity: 0 }).promise;
for (const n of pages.length ? pages.map(Number) : Array.from({ length: pdf.numPages }, (_, i) => i + 1)) {
  const page = await pdf.getPage(n);
  const viewport = page.getViewport({ scale: 1.3 });
  const canvas = createCanvas(viewport.width, viewport.height);
  await page.render({ canvas: null, canvasContext: canvas.getContext('2d'), viewport }).promise;
  writeFileSync(file.replace(/\.pdf$/, `-p${n}.png`), canvas.toBuffer('image/png'));
}
