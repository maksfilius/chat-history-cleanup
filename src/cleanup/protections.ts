import type { Conversation } from '../types/conversation.ts';

/**
 * Why a conversation is skipped by bulk selection. Codes, not sentences: the UI words them
 * through `tag_<reason>` / `why_<reason>` / `override_<reason>` messages.
 */
export const PROTECTION_REASONS = ['manual', 'project', 'pinned', 'unverified'] as const;
export type ProtectionReason = typeof PROTECTION_REASONS[number];

/**
 * Why a conversation must not be cleaned, or null if nothing protects it.
 *
 * Order matters only for which reason is shown; any hit protects.
 */
export function protectionFor(c: Conversation, manual: ReadonlySet<string>): ProtectionReason | null {
  if (manual.has(c.id)) return 'manual';
  // A conversation we did not get from the API carries no project/pin metadata at all, so we
  // cannot prove it is safe. Fail safe rather than assume.
  if (c.source !== 'api') return 'unverified';
  if (c.projectId) return 'project';
  if (c.isPinned) return 'pinned';
  if (c.isPinned !== false || c.projectId === undefined) return 'unverified';
  return null;
}

/**
 * How many conversations of a hand-picked selection each reason protects, in reason order,
 * e.g. [['project', 2], ['pinned', 1]]. Used to make a deliberate override explicit in the dialog.
 */
export function protectionCounts(
  ids: Iterable<string>,
  protectedBy: ReadonlyMap<string, ProtectionReason>,
): [ProtectionReason, number][] {
  const counts = new Map<ProtectionReason, number>();
  for (const id of ids) {
    const why = protectedBy.get(id);
    if (why) counts.set(why, (counts.get(why) ?? 0) + 1);
  }
  return [...counts.entries()];
}

/** id -> why it is protected, for every conversation that is. */
export function protectionMap(
  conversations: readonly Conversation[],
  manual: ReadonlySet<string>,
): Map<string, ProtectionReason> {
  const out = new Map<string, ProtectionReason>();
  for (const c of conversations) {
    const why = protectionFor(c, manual);
    if (why) out.set(c.id, why);
  }
  return out;
}
