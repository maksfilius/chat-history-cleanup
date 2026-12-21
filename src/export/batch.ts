import { strToU8, unzipSync, zipSync } from 'fflate';
import { safeFilename, validateOutput, type Output } from './output.ts';
import type { ExportPlan, Format } from './plan.ts';

export interface BatchItem { plan: ExportPlan; output?: Output; error?: string }
export type Render = (plan: ExportPlan, signal: AbortSignal) => Promise<Output>;

// ponytail: everything is held in memory until the ZIP is saved; stream to disk if this is hit.
const MAX_TOTAL_BYTES = 300 * 1024 * 1024;

/**
 * Renders the chats one after another. A failed chat is recorded and the rest continue; cancelling
 * rejects with AbortError. Pass the earlier result to retry only what failed.
 */
export async function runBatch(
  plans: readonly ExportPlan[], render: Render, signal: AbortSignal,
  onProgress: (done: number, total: number) => void = () => {}, previous: readonly BatchItem[] = [],
): Promise<BatchItem[]> {
  const finished = new Map(previous.filter((i) => i.output).map((i) => [i.plan.jobId, i]));
  const items: BatchItem[] = [];
  let total = 0;
  for (const plan of plans) {
    signal.throwIfAborted();
    let item = finished.get(plan.jobId);
    if (!item) {
      try {
        const output = await render(plan, signal);
        validateOutput(plan.format, output.bytes);
        item = { plan, output };
      } catch (error) {
        signal.throwIfAborted();
        item = { plan, error: error instanceof Error ? error.message : String(error) };
      }
    }
    total += item.output?.bytes.length ?? 0;
    if (total > MAX_TOTAL_BYTES) throw new Error('The selected chats are too large for one ZIP. Export fewer at a time.');
    items.push(item);
    onProgress(items.length, plans.length);
  }
  signal.throwIfAborted();
  return items;
}

/** The finished files and a manifest that names every requested chat, including the failed ones. */
export function buildZip(items: readonly BatchItem[], format: Format): Uint8Array {
  const taken = new Set(['manifest.json']);
  const files: Record<string, Uint8Array> = {};
  const chats = items.map(({ plan: { conversation: c }, output, error }) => {
    const file = output && safeFilename(c.title, format, taken);
    if (file) files[file] = output.bytes;
    return {
      id: c.id, title: c.title, status: file ? 'exported' : 'failed', file, error, messages: c.messages.length,
      source: c.coverage, warnings: output?.warnings,
    };
  });
  const exported = Object.keys(files).length;
  files['manifest.json'] = strToU8(JSON.stringify({
    schemaVersion: 1, format, requested: items.length, exported, failed: items.length - exported, chats,
  }, null, 2));
  // PDFs are compressed already.
  const zip = zipSync(files, { level: format === 'pdf' ? 0 : 6 });

  const read = unzipSync(zip);
  const names = Object.keys(files);
  if (Object.keys(read).length !== names.length || names.some((n) => read[n]?.length !== files[n]!.length)) {
    throw new Error('The ZIP file did not pass its check');
  }
  return zip;
}
