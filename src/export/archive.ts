import type { Block, Citation } from './domain.ts';
import { openZip, type ZipReader } from './zip.ts';

/**
 * Reads the official ChatGPT data export. OpenAI publishes no schema, so the shapes come from
 * public descriptions. Whatever is not recognised becomes a marker or is counted, never dropped.
 */
export interface ArchiveChat {
  id: string;
  title: string;
  updatedAt: number;
  archived: boolean;
  inProject: boolean;
  /** Input for parseConversation. Built on demand: an archive can hold thousands of chats. */
  source(): unknown;
}
export interface Archive {
  chats: ArchiveChat[];
  warnings: string[];
  /** The bytes of an image or upload, or undefined if the archive does not have it. */
  readAsset(id: string): Promise<Uint8Array | undefined>;
}

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const raw = (v: unknown): Raw => isRaw(v) ? v : {};
const list = (v: unknown): unknown[] => Array.isArray(v) ? v : [];
const str = (v: unknown): string => typeof v === 'string' ? v : '';

// Chrome cannot hold a longer string than about 512 MB.
const MAX_JSON = 500 * 1024 * 1024;
const MAX_ASSET = 30 * 1024 * 1024;

export async function openArchive(file: Blob): Promise<Archive> {
  const warnings: string[] = [];
  const isZip = new TextDecoder().decode(await file.slice(0, 2).arrayBuffer()) === 'PK';
  const zip: ZipReader | undefined = isZip ? await openZip(file) : undefined;
  const parse = (text: string): unknown => {
    try { return JSON.parse(text); } catch { throw new Error('This is not a ChatGPT export: the file is not readable JSON.'); }
  };
  const readJson = async (name: string) => parse(new TextDecoder().decode(await zip!.read(name, MAX_JSON)));

  const entries: unknown[] = [];
  if (zip) {
    const number = (name: string) => Number(/(\d+)\.json$/.exec(name)?.[1] ?? 0);
    const files = zip.names.filter((n) => /(^|\/)conversations(-\d+)?\.json$/.test(n)).sort((a, b) => number(a) - number(b));
    if (files.length === 0) throw new Error('This ZIP has no conversations.json. Choose the file ChatGPT sent you.');
    for (const name of files) for (const entry of list(await readJson(name))) entries.push(entry);
    const manifest = zip.names.find((n) => /(^|\/)export_manifest\.json$/.test(n));
    if (manifest) {
      const base = (path: string) => path.split('/').at(-1)!;
      const present = new Set(files.map(base));
      const missing = list(raw(await readJson(manifest)).export_files).map((f) => base(str(raw(f).path)))
        .filter((n) => /^conversations(-\d+)?\.json$/.test(n) && !present.has(n));
      if (missing.length) warnings.push(`The archive is incomplete. Missing: ${missing.join(', ')}`);
    }
  } else {
    if (file.size > MAX_JSON) throw new Error('This file is too large to open.');
    entries.push(...list(parse(await file.text())));
  }

  const chats = new Map<string, ArchiveChat>();
  let skipped = 0;
  for (const entry of entries) {
    const c = raw(entry);
    const id = str(c.conversation_id) || str(c.id);
    if (!id || !isRaw(c.mapping)) { skipped++; continue; }
    const updatedAt = typeof c.update_time === 'number' ? c.update_time : 0;
    if ((chats.get(id)?.updatedAt ?? -1) > updatedAt) continue;
    chats.set(id, {
      id, title: str(c.title).trim() || 'Untitled', updatedAt, archived: c.is_archived === true,
      inProject: str(c.gizmo_id).startsWith('g-p-') || str(c.conversation_template_id).startsWith('g-p-'),
      source: () => convert(id, c),
    });
  }
  if (skipped) warnings.push(`${skipped} ${skipped === 1 ? 'entry is' : 'entries are'} not a chat and cannot be exported`);
  if (chats.size === 0) throw new Error('This file has no chats in the ChatGPT export format.');

  return {
    chats: [...chats.values()].sort((a, b) => b.updatedAt - a.updatedAt), warnings,
    async readAsset(id) {
      // "file-Ab1-cat.png" or "file-Ab1.png", but not "file-Ab12-…".
      const name = zip?.names.find((n) => {
        const base = n.slice(n.lastIndexOf('/') + 1);
        return base.startsWith(id) && !/^[A-Za-z0-9]/.test(base.slice(id.length));
      });
      try { return name && zip ? await zip.read(name, MAX_ASSET) : undefined; } catch { return undefined; }
    },
  };
}

const isoDate = (seconds: unknown) => {
  const date = new Date(typeof seconds === 'number' ? seconds * 1000 : NaN);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

function convert(id: string, c: Raw): unknown {
  return {
    schemaVersion: 1, id, platform: 'chatgpt', title: c.title, createdAt: isoDate(c.create_time),
    branchId: str(c.current_node) || undefined,
    nodes: Object.entries(c.mapping as Raw).map(([nodeId, node]) => {
      const n = raw(node);
      return { id: nodeId, parent: str(n.parent) || null, ...convertMessage(n.message) };
    }),
  };
}

/** `hidden` says what was left out; an empty string means there was nothing to leave out. */
function convertMessage(value: unknown): { hidden: string } | { role: string; createdAt?: string; blocks: Block[] } {
  if (!isRaw(value)) return { hidden: '' };
  const content = raw(value.content);
  const metadata = raw(value.metadata);
  const role = str(raw(value.author).role);
  const type = str(content.content_type);
  const recipient = str(value.recipient) || 'all';
  const createdAt = isoDate(value.create_time);
  const empty = (type === 'text' || type === 'multimodal_text')
    && !list(content.parts).some((p) => typeof p !== 'string' || p.trim()) && !list(metadata.attachments).length;
  if (empty) return { hidden: '' };

  if (role === 'system' || type === 'user_editable_context' || type === 'model_editable_context'
    || metadata.is_visually_hidden_from_conversation === true) return { hidden: 'hidden message' };
  if (type === 'thoughts' || type === 'reasoning_recap' || value.channel === 'analysis') return { hidden: 'reasoning note' };
  if (recipient !== 'all') {
    if (!recipient.startsWith('canmore.create')) return { hidden: 'tool step' };
    // Later edits are stored as patches, so the first text may not be what the user last saw.
    let name = '';
    try { name = str(raw(JSON.parse(str(content.text) || list(content.parts).map(str).join(''))).name); } catch { /* no name */ }
    return { role: 'assistant', createdAt, blocks: [{ kind: 'unsupported', originalType: 'canvas', ...(name ? { description: name } : {}) }] };
  }
  if (role === 'tool') {
    // Generated pictures arrive as tool output; everything else there is the tool talking to the model.
    const blocks = contentBlocks(content, metadata).filter((b) => b.kind === 'image');
    return blocks.length ? { role: 'assistant', createdAt, blocks } : { hidden: 'tool step' };
  }
  return { role, createdAt, blocks: contentBlocks(content, metadata) };
}

function contentBlocks(content: Raw, metadata: Raw): Block[] {
  const type = str(content.content_type);
  if (type === 'code') {
    const code = str(content.text);
    const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((t) => t.length));
    const fence = '`'.repeat(longest + 1);
    const language = /^[\w+#-]+$/.test(str(content.language)) && content.language !== 'unknown' ? str(content.language) : '';
    return [{ kind: 'markdown', text: `${fence}${language}\n${code}\n${fence}` }];
  }
  if (type !== 'text' && type !== 'multimodal_text') return [{ kind: 'unsupported', originalType: type || 'unknown' }];

  const files = list(metadata.attachments).map(raw);
  const shown = new Set<string>();
  const blocks = list(content.parts).flatMap((part): Block[] => {
    if (typeof part === 'string') return part.trim() ? [withCitations(part, metadata)] : [];
    const p = raw(part);
    const partType = str(p.content_type);
    if (partType === 'audio_transcription') return [{ kind: 'markdown', text: str(p.text) }];
    if (partType !== 'image_asset_pointer') return [{ kind: 'unsupported', originalType: partType || 'unknown' }];
    const assetId = str(p.asset_pointer).replace(/^[a-z-]+:\/\//, '').replace(/[?#].*$/, '');
    shown.add(assetId);
    const alt = str(files.find((f) => f.id === assetId)?.name) || str(raw(raw(p.metadata).dalle).prompt);
    return [{ kind: 'image', ...(alt ? { alt } : {}), ...(assetId ? { assetId } : {}) }];
  });
  return [...blocks, ...files.filter((f) => !shown.has(str(f.id)))
    .map((f): Block => ({ kind: 'unsupported', originalType: 'attachment', ...(str(f.name) ? { description: str(f.name) } : {}) }))];
}

/** ChatGPT marks sources with private characters or 【3†source】. Both become 【1】 plus a list of links. */
function withCitations(text: string, metadata: Raw): Block {
  const citations: Citation[] = [];
  const cite = (items: Raw[]) => items.map((item) => {
    const url = str(item.url);
    let found = citations.find((c) => c.url === url);
    if (!found) citations.push(found = { marker: `【${citations.length + 1}】`, title: str(item.title) || url, url });
    return found.marker;
  }).join('');

  const references = [
    ...list(metadata.content_references).map(raw).map((r) => ({
      matched: str(r.matched_text), items: [...list(r.items).map(raw), r].filter((i) => str(i.url)), name: str(r.name),
    })),
    ...list(metadata.citations).map(raw).map((r) => ({
      matched: typeof r.start_ix === 'number' && typeof r.end_ix === 'number' ? text.slice(r.start_ix, r.end_ix) : '',
      items: [raw(r.metadata)].filter((i) => str(i.url)), name: '',
    })),
  ];
  let out = text;
  for (const { matched, items, name } of references) {
    // Anything without a marker is ordinary text that must stay as it is.
    if (!/^[\ue200-\ue2ff【]/.test(matched) || !out.includes(matched)) continue;
    const shown = items.length ? cite(items) : name;
    if (shown) out = out.replaceAll(matched, () => shown);
  }
  out = out.replace(/\ue200[^\ue201]*\ue201/g, '[source not available]').replace(/[\ue200-\ue2ff]/g, '');
  return { kind: 'markdown', text: out, ...(citations.length ? { citations } : {}) };
}
