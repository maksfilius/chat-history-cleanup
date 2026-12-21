// pdfmake lays out synchronously, so it runs here: the page stays responsive and terminating the
// worker is a complete cancel.
import pdfMake from 'pdfmake/build/pdfmake.min.js';
import type { Conversation, ExportOptions } from '../../src/export/domain.ts';
import { FONT_FILES } from '../../src/export/fonts.ts';
import { buildPdf } from '../../src/export/renderPdf.ts';

pdfMake.setUrlAccessPolicy(() => false);
pdfMake.setFonts(FONT_FILES);

self.onmessage = async ({ data }: MessageEvent<{ conversation: Conversation; options: ExportOptions }>) => {
  try {
    const start = performance.now();
    const plan = buildPdf(data.conversation, data.options);
    const files = new Set(plan.fonts.flatMap((f) => Object.values(FONT_FILES[f])));
    await Promise.all([...files].map(async (name) => {
      const response = await fetch(`fonts/${name}`);
      pdfMake.addVirtualFileSystem({ [name]: { data: await response.arrayBuffer() } });
    }));
    const loaded = performance.now();
    const bytes: Uint8Array = await pdfMake.createPdf(plan.definition).getBuffer();
    // The bytes may be a view into a larger pool; send exactly the document.
    const pdf = bytes.slice();
    postMessage({ bytes: pdf, warnings: plan.warnings, ms: { prepare: loaded - start, render: performance.now() - loaded } },
      { transfer: [pdf.buffer] });
  } catch (error) {
    postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
