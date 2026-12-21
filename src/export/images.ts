import type { Conversation } from './domain.ts';

/**
 * Drops the data of images the browser cannot decode, so they print as "not included". One damaged
 * image would otherwise fail the whole PDF. Runs when a chat is loaded: preview and file then agree.
 */
export async function checkImages(c: Conversation): Promise<Conversation> {
  for (const m of c.messages) for (const b of m.blocks) {
    if (b.kind !== 'image' || !b.data) continue;
    try {
      const bytes = Uint8Array.from(atob(b.data.slice(b.data.indexOf(',') + 1)), (x) => x.charCodeAt(0));
      (await createImageBitmap(new Blob([bytes]))).close();
    } catch { delete b.data; }
  }
  return c;
}

// ponytail: images are held in memory several times while a PDF is made; stream them if this is hit.
const MAX_IMAGES = 60 * 1024 * 1024;

/**
 * Fills in images from the archive. PDF takes PNG and JPEG; other formats are redrawn as PNG.
 * What is missing, unreadable or over the limit stays without data and prints as "not included".
 */
export async function attachImages(c: Conversation, read: (assetId: string) => Promise<Uint8Array | undefined>): Promise<Conversation> {
  let total = 0;
  for (const m of c.messages) for (const b of m.blocks) {
    if (b.kind !== 'image' || b.data || !b.assetId) continue;
    let bytes = await read(b.assetId);
    if (!bytes) continue;
    let type = bytes[0] === 0x89 && bytes[1] === 0x50 ? 'png' : bytes[0] === 0xff && bytes[1] === 0xd8 ? 'jpeg' : '';
    if (!type) {
      try {
        const bitmap = await createImageBitmap(new Blob([bytes as BlobPart]));
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
        bitmap.close();
        bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer());
        type = 'png';
      } catch { continue; }
    }
    if (total + bytes.length > MAX_IMAGES) continue;
    total += bytes.length;
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    b.data = `data:image/${type};base64,${btoa(binary)}`;
  }
  return c;
}
