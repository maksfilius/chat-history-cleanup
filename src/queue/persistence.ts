import { readKeyState, removeKey, writeKey } from '../storage/local.ts';
import type { OpKind, Operation } from './operationQueue.ts';
import { MAX_ATTEMPTS, validOperations } from './operationQueue.ts';

const KEY = 'activeBatch';
const STORAGE_UNAVAILABLE = 'Local recovery storage is unavailable; cleanup stopped';

export interface PersistedBatch {
  kind: OpKind;
  startedAt: number;
  /** ChatGPT account/workspace that reviewed and authorized this batch. */
  accountId: string;
  ops: Operation[];
}

/**
 * Version 3 carries both the durable `dispatched` state and an account/workspace binding.
 * Earlier records are refused rather than migrated because their target account cannot be proven.
 */
export const CURRENT_VERSION = 3;

const validAccountId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 256 && !/[\u0000-\u001f\u007f]/.test(value);

export const saveBatch = (b: PersistedBatch): Promise<boolean> => {
  if (!validOperations(b.ops, b.kind) || !Number.isSafeInteger(b.startedAt) || b.startedAt <= 0 ||
    !validAccountId(b.accountId)) {
    return Promise.resolve(false);
  }
  return writeKey(KEY, { ...b, version: CURRENT_VERSION });
};

export const clearBatch = (): Promise<boolean> => removeKey(KEY);

/**
 * Reads back an interrupted batch, or null if there is nothing usable to resume.
 *
 * Nothing here is promoted to "safe to send again". An operation that may already have been
 * written is returned as `dispatched`, which the queue resolves by reading the conversation
 * rather than writing to it. `done` and `failed` are left untouched.
 */
export async function loadBatch(): Promise<PersistedBatch | null> {
  const stored = await readKeyState<unknown>(KEY);
  if (!stored.ok) throw new Error(STORAGE_UNAVAILABLE);
  return parseBatch(stored.value);
}

function parseBatch(value: unknown): PersistedBatch | null {
  if (value === undefined) return null;
  if (!value || typeof value !== 'object') throw new Error('Invalid saved batch; cleanup stopped');
  const raw = value as Record<string, unknown>;
  // Versions 1-2 did not bind work to an account/workspace. They are intentionally rejected:
  // migrating them would turn an unknown target context into an authorized destructive batch.
  if (raw.version !== CURRENT_VERSION || !validOperations(raw.ops, raw.kind) ||
    !Number.isSafeInteger(raw.startedAt) || (raw.startedAt as number) <= 0 ||
    !validAccountId(raw.accountId)) {
    throw new Error('Invalid or unsupported saved batch; cleanup stopped. Do not resume this record.');
  }
  const ops = raw.ops.map((op) => ({ ...op }));
  if (!ops.length) return null;
  for (const op of ops) {
    if (op.state === 'done' || op.state === 'failed') continue;
    if (op.state === 'queued') continue; // never sent; safe to send now
    // Anything caught mid-flight may already have been applied, so resolve by reading, which is
    // always safe, rather than by writing, which may repeat an already-applied action.
    op.state = 'dispatched';
    op.attempts = Math.max(1, Math.min(op.attempts, MAX_ATTEMPTS - 1));
  }
  return {
    kind: raw.kind as OpKind,
    startedAt: raw.startedAt as number,
    accountId: raw.accountId,
    ops,
  };
}

export interface RestorePoint {
  /** A batch that validated and may be offered for resume. */
  batch: PersistedBatch | null;
  /** Why a stored record was refused, when one was. */
  invalid: 'storage_unavailable' | 'invalid_record' | null;
  /**
   * The stored value exactly as read (undefined when absent or unreadable). Whatever the panel
   * offers or discards is later compared with the store again, so a record another tab
   * discarded, finished or replaced in the meantime is never acted on.
   */
  record: unknown;
}

/** True when two reads of the record are the same record, unchanged. */
export const sameRecord = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * Never rejects. A stored batch we refuse to trust must not take down the caller's whole
 * startup: the record is unusable, but listing and cleaning are not, and a user cannot reach
 * chrome.storage to clear it. Refusing the record and refusing to work are different answers.
 */
export async function loadRestorePoint(): Promise<RestorePoint> {
  // The two refusals differ in what the user can do: storage comes back after a reload,
  // an invalid record never becomes valid.
  const stored = await readKeyState<unknown>(KEY);
  if (!stored.ok) return { batch: null, invalid: 'storage_unavailable', record: undefined };
  try {
    return { batch: parseBatch(stored.value), invalid: null, record: stored.value };
  } catch {
    return { batch: null, invalid: 'invalid_record', record: stored.value };
  }
}
