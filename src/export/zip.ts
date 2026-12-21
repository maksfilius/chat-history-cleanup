/**
 * Reads single files out of a ZIP without loading it whole: an export with images can be several
 * gigabytes. The browser unpacks; this only finds the entries.
 */
export interface ZipReader {
  names: string[];
  /** Unpacks one file. Refuses anything above `maxBytes`, whatever the archive claims. */
  read(name: string, maxBytes: number): Promise<Uint8Array>;
}

const damaged = () => new Error('The ZIP file is damaged or incomplete. Download it again.');
const view = async (file: Blob, from: number, to: number) => new DataView(await file.slice(from, to).arrayBuffer());

export async function openZip(file: Blob): Promise<ZipReader> {
  // The directory is described at the very end, before a comment of up to 65,535 bytes.
  const tailStart = Math.max(0, file.size - 65_557);
  const tail = await view(file, tailStart, file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && !(tail.getUint32(end, true) === 0x06054b50 && end + 22 + tail.getUint16(end + 20, true) === tail.byteLength)) end--;
  if (end < 0) throw damaged();
  const count = tail.getUint16(end + 10, true);
  const size = tail.getUint32(end + 12, true);
  const start = tail.getUint32(end + 16, true);
  // ponytail: no ZIP64, so archives over 4 GB are refused. Add it when someone has one.
  if (count === 0xffff || size === 0xffffffff || start === 0xffffffff) throw new Error('Archives over 4 GB are not supported yet.');
  if (start + size > tailStart + end) throw damaged();

  const directory = await view(file, start, start + size);
  const entries = new Map<string, { method: number; packed: number; size: number; offset: number }>();
  for (let i = 0, at = 0; i < count; i++) {
    if (at + 46 > size || directory.getUint32(at, true) !== 0x02014b50) throw damaged();
    const nameLength = directory.getUint16(at + 28, true);
    if (at + 46 + nameLength > size) throw damaged();
    entries.set(new TextDecoder().decode(new Uint8Array(directory.buffer, at + 46, nameLength)), {
      method: directory.getUint16(at + 10, true), packed: directory.getUint32(at + 20, true),
      size: directory.getUint32(at + 24, true), offset: directory.getUint32(at + 42, true),
    });
    at += 46 + nameLength + directory.getUint16(at + 30, true) + directory.getUint16(at + 32, true);
  }

  return {
    names: [...entries.keys()],
    async read(name, maxBytes) {
      const entry = entries.get(name);
      if (!entry) throw new Error(`${name} is not in the archive`);
      if (entry.size > maxBytes) throw new Error(`${name} is too large to open`);
      const header = await view(file, entry.offset, entry.offset + 30);
      if (header.byteLength < 30 || header.getUint32(0, true) !== 0x04034b50) throw damaged();
      const from = entry.offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
      const packed = file.slice(from, from + entry.packed);
      if (entry.method !== 0 && entry.method !== 8) throw new Error(`${name} uses an unsupported compression`);
      const stream = entry.method === 0 ? packed.stream() : packed.stream().pipeThrough(new DecompressionStream('deflate-raw'));
      const out = new Uint8Array(entry.size);
      const reader = stream.getReader();
      let length = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (length + value.length > out.length) { void reader.cancel().catch(() => {}); throw damaged(); }
          out.set(value, length);
          length += value.length;
        }
      } catch { throw damaged(); }
      if (length !== out.length) throw damaged();
      return out;
    },
  };
}
