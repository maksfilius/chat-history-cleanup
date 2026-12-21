import type { Conversation, ExportOptions, Role } from './domain.ts';

export type Format = 'pdf' | 'md' | 'json' | 'txt';
export type Selection =
  | { kind: 'all' }
  | { kind: 'roles'; roles: Role[] }
  | { kind: 'ids'; ids: string[] }
  | { kind: 'range'; fromId: string; toId: string };

/** What the user confirmed. Preview and file are both made from this, never from the live chat. */
export interface ExportPlan {
  readonly jobId: string;
  readonly format: Format;
  readonly options: ExportOptions;
  /** Holds the selected messages only. */
  readonly conversation: Conversation;
  readonly revision: string;
}

/** Selected message ids in source order. An id that no longer exists is an error, not a smaller export. */
export function selectedIds(c: Conversation, s: Selection): string[] {
  const ids = c.messages.map((m) => m.id);
  const named = s.kind === 'ids' ? s.ids : s.kind === 'range' ? [s.fromId, s.toId] : [];
  const unknown = named.filter((id) => !ids.includes(id));
  if (unknown.length) throw new Error(`These messages are no longer in the chat: ${unknown.join(', ')}`);

  let chosen: string[];
  if (s.kind === 'all') chosen = ids;
  else if (s.kind === 'roles') chosen = c.messages.filter((m) => s.roles.includes(m.role)).map((m) => m.id);
  else if (s.kind === 'ids') { const set = new Set(s.ids); chosen = ids.filter((id) => set.has(id)); }
  else {
    const ends = [ids.indexOf(s.fromId), ids.indexOf(s.toId)];
    chosen = ids.slice(Math.min(...ends), Math.max(...ends) + 1);
  }
  if (chosen.length === 0) throw new Error('Nothing is selected');
  return chosen;
}

async function revisionOf(c: Conversation): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(c)));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

function freeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

export async function createPlan(c: Conversation, selection: Selection, format: Format, options: ExportOptions): Promise<ExportPlan> {
  const ids = new Set(selectedIds(c, selection));
  const revision = await revisionOf(c);
  return freeze({
    jobId: crypto.randomUUID(), format, options: { ...options }, revision,
    conversation: structuredClone({ ...c, messages: c.messages.filter((m) => ids.has(m.id)) }),
  });
}

/** True when the chat changed after the user confirmed: ask again instead of exporting something else. */
export const isStale = async (plan: ExportPlan, current: Conversation) => plan.revision !== await revisionOf(current);
