// Browser services shared by the prototype page and the export view on chatgpt.com. Both are
// extension pages: chrome.downloads, the PDF worker and the quota ledger all live there.
import type { Conversation, ExportOptions } from '../../src/export/domain.ts';
import type { Output } from '../../src/export/output.ts';
import { createQuota, type Grant } from '../../src/export/quota.ts';

export const jobLock = (id: string) => `export-job:${id}`;

// --- browser services -----------------------------------------------------------------------

export const quota = createQuota({
  read: async () => (await chrome.storage.local.get('exportQuota')).exportQuota,
  write: (v) => chrome.storage.local.set({ exportQuota: v }),
  exclusive: (work) => navigator.locks.request('export-quota', work) as ReturnType<typeof work>,
  isRunning: async (id) => ((await navigator.locks.query()).held ?? []).some((l) => l.name === jobLock(id)),
  grants: async () => (await chrome.storage.local.get('mockPro')).mockPro ? ['pdf.unlimited', 'bulk.zip'] as Grant[] : [],
});

export function renderPdf(conversation: Conversation, options: ExportOptions, signal: AbortSignal) {
  return new Promise<Output & { ms: Record<string, number> }>((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker('worker.js');
    const stop = () => { worker.terminate(); signal.removeEventListener('abort', abort); };
    const abort = () => { stop(); reject(signal.reason); };
    signal.addEventListener('abort', abort);
    worker.onmessage = ({ data }) => { stop(); if (data.error) reject(new Error(data.error)); else resolve(data); };
    worker.onerror = (e) => { stop(); reject(new Error(e.message || 'The PDF engine stopped')); };
    worker.postMessage({ conversation, options });
  });
}
/** Waits until the browser reports the file as saved. That is the moment a free PDF is counted. */
export async function deliver(bytes: Uint8Array, filename: string, mime: string, signal: AbortSignal) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  let abort = () => {};
  try {
    const id = await chrome.downloads.download({ url, filename, conflictAction: 'uniquify' });
    await new Promise<void>((resolve, reject) => {
      const check = async () => {
        const [item] = await chrome.downloads.search({ id });
        if (item && item.state === 'in_progress') return;
        chrome.downloads.onChanged.removeListener(changed);
        if (item?.state === 'complete') resolve();
        else if (item?.error === 'USER_CANCELED') reject(new DOMException('The download was cancelled', 'AbortError'));
        else reject(new Error(`The file was not saved (${item?.error ?? 'unknown reason'})`));
      };
      const changed = (d: chrome.downloads.DownloadDelta) => { if (d.id === id) void check(); };
      chrome.downloads.onChanged.addListener(changed);
      abort = () => void chrome.downloads.cancel(id);
      signal.addEventListener('abort', abort);
      void check(); // it may already be finished
    });
  } finally {
    signal.removeEventListener('abort', abort);
    URL.revokeObjectURL(url);
  }
}
