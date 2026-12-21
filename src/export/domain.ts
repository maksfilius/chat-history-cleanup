/** Canonical conversation model for export. Every source adapter normalizes into this. */

export type SourceCoverage = 'complete' | 'partial' | 'unknown';
const ROLES = ['user', 'assistant', 'system', 'tool'] as const;
export type Role = typeof ROLES[number] | 'unknown';
export type Block =
  | { kind: 'markdown'; text: string; citations?: Citation[] }
  /** `data` is a local PNG or JPEG data URL. Without it the image is named as missing. */
  | { kind: 'image'; alt?: string; data?: string; assetId?: string }
  /** Anything we cannot render yet. Printed as a visible marker, never dropped. */
  | { kind: 'unsupported'; originalType: string; description?: string };
/** `marker` is the text that stands in the message, such as 【1】. */
export interface Citation { marker: string; title: string; url: string }

export interface Message {
  id: string;
  role: Role;
  createdAt?: string;
  blocks: Block[];
}

export interface Conversation {
  schemaVersion: 1;
  id: string;
  platform: string;
  title: string;
  createdAt?: string;
  messages: Message[];
  /** What the source gave us, whatever the user then selects. */
  coverage: SourceCoverage;
  availableMessageCount: number;
  expectedMessageCount?: number;
  branchId?: string;
  /** About the source. What a document leaves out is computed from its blocks, see omissions(). */
  warnings: string[];
}

export interface ExportOptions {
  pageSize: 'A4' | 'LETTER';
  /** Body text in points, 10–14. */
  fontSize: number;
  title: boolean;
  date: boolean;
  pageNumbers: boolean;
}

export const DEFAULT_OPTIONS: ExportOptions = {
  pageSize: 'A4', fontSize: 11, title: true, date: true, pageNumbers: true,
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const optionalDate = (v: unknown) =>
  typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : undefined;

/** The source holds several versions of the chat and does not say which one is shown. */
export class BranchChoiceError extends Error {
  readonly leafIds: string[];
  constructor(leafIds: string[]) {
    super('The conversation has several branches. Choose one.');
    this.leafIds = leafIds;
  }
}

/**
 * Walks from the chosen last message to the first. A gap is an error: it would hide messages.
 * A node with `hidden` links the chain but is not shown; its value names what it was.
 */
function selectBranch(nodes: unknown[], branchId: unknown): { messages: unknown[]; branchId: string; others: boolean; hidden: string[] } {
  const byId = new Map<string, Record<string, unknown>>();
  for (const n of nodes) {
    if (!isRecord(n) || typeof n.id !== 'string' || !n.id) throw new Error('A message has no id');
    if (byId.has(n.id)) throw new Error(`Duplicate message id: ${n.id}`);
    byId.set(n.id, n);
  }
  let leaf = branchId;
  if (leaf === undefined) {
    const parents = new Set([...byId.values()].map((n) => n.parent));
    const leaves = [...byId.keys()].filter((id) => !parents.has(id));
    if (leaves.length !== 1) throw new BranchChoiceError(leaves);
    leaf = leaves[0];
  }
  if (typeof leaf !== 'string' || !byId.has(leaf)) throw new Error('The selected branch does not exist');
  const path: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  for (let id: unknown = leaf; id !== null && id !== undefined;) {
    const n = byId.get(id as string);
    if (!n || seen.has(id as string)) throw new Error('The selected branch is broken');
    seen.add(id as string);
    path.unshift(n);
    id = n.parent;
  }
  return {
    messages: path.filter((n) => n.hidden === undefined), branchId: leaf,
    others: [...byId.values()].some((n) => n.hidden === undefined && !seen.has(n.id as string)),
    hidden: path.map((n) => n.hidden).filter((h): h is string => typeof h === 'string' && h !== ''),
  };
}

// ponytail: a guard against absurd input, not a measured limit; F3 is about 0.7 million characters.
const MAX_TEXT = 20_000_000;

function parseBlock(b: unknown): Block {
  if (isRecord(b)) {
    if (b.kind === 'markdown' && typeof b.text === 'string') {
      const citations = (Array.isArray(b.citations) ? b.citations : []).filter((c: unknown): c is Citation => isRecord(c)
        && typeof c.marker === 'string' && typeof c.title === 'string' && typeof c.url === 'string')
        .map(({ marker, title, url }) => ({ marker, title, url }));
      return {
        kind: 'markdown', text: b.text.normalize('NFC').replace(/\r\n?/g, '\n'),
        ...(citations.length ? { citations } : {}),
      };
    }
    const alt = typeof b.alt === 'string' ? { alt: b.alt } : {};
    if (b.kind === 'image') {
      const local = typeof b.data === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(b.data);
      const asset = typeof b.assetId === 'string' ? { assetId: b.assetId } : {};
      return { kind: 'image', ...alt, ...asset, ...(local ? { data: b.data as string } : {}) };
    }
  }
  const type = isRecord(b) && (b.kind === 'unsupported' ? b.originalType : b.kind);
  return {
    kind: 'unsupported', originalType: typeof type === 'string' ? type : 'unknown',
    ...(isRecord(b) && typeof b.description === 'string' ? { description: b.description } : {}),
  };
}

/** Validates untrusted source data. Throws on a broken structure; keeps and reports unknown parts. */
export function parseConversation(input: unknown): Conversation {
  if (!isRecord(input) || input.schemaVersion !== 1 || typeof input.id !== 'string'
    || !(Array.isArray(input.messages) || Array.isArray(input.nodes))) {
    throw new Error('Not a supported conversation document');
  }
  const branch = Array.isArray(input.nodes) && input.nodes.length ? selectBranch(input.nodes, input.branchId) : undefined;
  const source = branch?.messages ?? (input.messages as unknown[] | undefined) ?? [];
  if (source.length === 0) throw new Error('The conversation has no messages');

  const warnings: string[] = [];
  if (branch?.others) warnings.push('Other versions of some messages exist and are not included');
  if (branch?.hidden.length) {
    const counts = new Map<string, number>();
    for (const what of branch.hidden) counts.set(what, (counts.get(what) ?? 0) + 1);
    warnings.push(`Left out: ${[...counts].map(([what, n]) => `${n} ${what}`).join(', ')}`);
  }
  const seen = new Set<string>();
  let size = 0;
  const messages = source.map((m: unknown, index): Message => {
    if (!isRecord(m) || typeof m.id !== 'string' || !m.id || !Array.isArray(m.blocks)) {
      throw new Error(`Message ${index + 1} has no id or content`);
    }
    if (seen.has(m.id)) throw new Error(`Duplicate message id: ${m.id}`);
    seen.add(m.id);
    const blocks = m.blocks.map(parseBlock);
    for (const b of blocks) size += b.kind === 'markdown' ? b.text.length : 0;
    if (size > MAX_TEXT) throw new Error('The conversation is too large to export');
    return { id: m.id, role: ROLES.find((r) => r === m.role) ?? 'unknown', createdAt: optionalDate(m.createdAt), blocks };
  });

  const expected = Number.isInteger(input.expectedMessageCount) ? input.expectedMessageCount as number : undefined;
  const coverage = expected === undefined ? 'unknown' : expected === messages.length ? 'complete' : 'partial';
  if (coverage === 'partial') warnings.push(`The source provided ${messages.length} of ${expected} messages`);
  if (coverage === 'unknown') warnings.push('The source does not say how many messages the chat has');

  return {
    schemaVersion: 1,
    id: input.id,
    platform: typeof input.platform === 'string' ? input.platform : 'unknown',
    title: typeof input.title === 'string' && input.title.trim() ? input.title.trim() : 'Untitled',
    createdAt: optionalDate(input.createdAt),
    messages, coverage, availableMessageCount: messages.length, expectedMessageCount: expected,
    branchId: branch?.branchId ?? (typeof input.branchId === 'string' ? input.branchId : undefined), warnings,
  };
}

// ponytail: English only; moves to chrome.i18n when export gets real UI.
export const ROLE_LABELS: Record<Role, string> = {
  user: 'User', assistant: 'Assistant', system: 'System', tool: 'Tool', unknown: 'Unknown role',
};
export const imageText = (alt?: string) => `[Image not included${alt ? `: ${alt}` : ''}]`;
/** The visible marker for a block that has no text of its own. */
export const markerText = (b: Exclude<Block, { kind: 'markdown' }>) => b.kind === 'image' ? imageText(b.alt)
  : `[Content not included: ${b.originalType}${b.description ? `, ${b.description}` : ''}]`;

/** Lines under the title that keep a partial document from looking like the whole chat. */
export function notices(c: Conversation): string[] {
  return [
    ...(c.coverage === 'partial' ? [`Incomplete source: ${c.availableMessageCount} of ${c.expectedMessageCount} messages were available.`] : []),
    ...(c.messages.length < c.availableMessageCount ? [`Selected messages: ${c.messages.length} of ${c.availableMessageCount} messages.`] : []),
  ];
}

/** What this document shows only as a marker, for the report. `images`: the format can hold images. */
export function omissions(c: Conversation, images: boolean): string[] {
  const counts = new Map<string, number>();
  const add = (what: string) => counts.set(what, (counts.get(what) ?? 0) + 1);
  for (const m of c.messages) {
    if (m.role === 'unknown') add('unknown role');
    for (const b of m.blocks) {
      if (b.kind === 'unsupported') add(b.originalType);
      if (b.kind === 'image' && !(images && b.data)) add('image');
    }
  }
  return counts.size ? [`Shown only as a marker: ${[...counts].map(([what, n]) => `${n} ${what}`).join(', ')}`] : [];
}
