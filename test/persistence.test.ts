import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../src/chatgpt/api.ts';
import { OperationQueue, type Operation } from '../src/queue/operationQueue.ts';
import { clearBatch, loadBatch, saveBatch } from '../src/queue/persistence.ts';
import { extensionAlive } from '../src/storage/local.ts';
import { loadProtected, setProtected } from '../src/storage/protectedChats.ts';
import type { ConversationAdapter } from '../src/types/conversation.ts';
import { chatId } from './fixtures.ts';

const accountId = 'test-account';

/** Minimal chrome.storage.local stand-in for a live extension context. */
function stubStorage(initial: Record<string, unknown> = {}) {
  const mem: Record<string, unknown> = { ...initial };
  (globalThis as { chrome?: unknown }).chrome = {
    runtime: { id: 'test-extension' },
    storage: {
      local: {
        get: async (k: string) => structuredClone(k in mem ? { [k]: mem[k] } : {}),
        set: async (o: Record<string, unknown>) => void Object.assign(mem, structuredClone(o)),
        remove: async (k: string) => void delete mem[k],
      },
    },
  };
  return mem;
}

/**
 * An orphaned content script: the extension was reloaded or auto-updated while this tab
 * stayed open. `chrome.runtime.id` is gone and touching chrome.storage throws SYNCHRONOUSLY,
 * which is why a plain `.catch()` on the returned promise never fired.
 */
function stubInvalidatedContext() {
  (globalThis as { chrome?: unknown }).chrome = {
    runtime: {},
    get storage(): never {
      throw new Error('Extension context invalidated.');
    },
  };
}

const op = (id: string, state: Operation['state'], attempts = 1): Operation => ({
  id: chatId(id),
  title: id,
  kind: 'remove',
  state,
  attempts,
});

test('an operation that may already have been written comes back as dispatched, not queued', async () => {
  // The invariant: recovery never promotes ambiguous work to "safe to send again". Only an
  // operation that provably never left this machine (`queued`) may be written on resume.
  stubStorage();
  await saveBatch({
    kind: 'remove',
    startedAt: 1,
    accountId,
    ops: [op('a', 'done'), op('b', 'running', 2), op('c', 'retry_wait', 3), op('d', 'queued', 0)],
  });
  const b = await loadBatch();
  assert.deepEqual(
    b!.ops.map((o) => [o.id, o.state]),
    [
      [chatId('a'), 'done'],
      [chatId('b'), 'dispatched'],
      [chatId('c'), 'dispatched'],
      [chatId('d'), 'queued'],
    ],
  );
});

test('a failed operation stays failed and is not retried by the resume', async () => {
  stubStorage();
  await saveBatch({ kind: 'remove', startedAt: 1, accountId, ops: [op('a', 'failed')] });
  assert.equal((await loadBatch())!.ops[0].state, 'failed');
});

test('malformed saved batches stop loading; absent storage is empty', async () => {
  stubStorage({ activeBatch: { kind: 'nonsense', ops: [op('a', 'queued')] } });
  await assert.rejects(loadBatch(), /Invalid or unsupported/);
  stubStorage({ activeBatch: { kind: 'remove', ops: 'not-an-array' } });
  await assert.rejects(loadBatch(), /Invalid or unsupported/);
  stubStorage({ activeBatch: { kind: 'remove', ops: [{ junk: true }] } });
  await assert.rejects(loadBatch(), /Invalid or unsupported/);
  stubStorage();
  assert.equal(await loadBatch(), null);
});

test('clearBatch removes the record', async () => {
  const mem = stubStorage();
  await saveBatch({ kind: 'remove', startedAt: 1, accountId, ops: [op('a', 'queued')] });
  await clearBatch();
  assert.equal('activeBatch' in mem, false);
  assert.equal(await loadBatch(), null);
});

test('a resume never repeats a write whose outcome the server already shows', async () => {
  // The case the invariant exists for: the tab died after the delete reached the server but
  // before `done` was persisted. Resume must settle it by READING, not by deleting again.
  stubStorage();
  const calls: string[] = [];
  const adapter: ConversationAdapter = {
    name: 'fake',
    listVisibleConversations: async () => [],
    archive: async () => {}, unarchive: async () => {},
    remove: async (id) => void calls.push(id),
  };
  await saveBatch({
    kind: 'remove',
    startedAt: 1,
    accountId,
    ops: [op('a', 'done'), op('b', 'done'), op('c', 'running'), op('d', 'queued')],
  });
  const b = await loadBatch();
  const q = OperationQueue.restore(b!.kind, b!.ops, {
    adapter,
    verify: async () => ({ state: 'deleted' }), // the server says c is already gone
    sleep: async () => {},
  });
  await q.run();

  assert.deepEqual(calls, [chatId('d')], 'only the operation that never left this machine is sent');
  assert.equal(q.done, 4, 'and the reconciled one still counts as done');
});

test('a dispatched write that provably did NOT land is sent, once', async () => {
  stubStorage();
  const calls: string[] = [];
  const adapter: ConversationAdapter = {
    name: 'fake',
    listVisibleConversations: async () => [],
    archive: async () => {}, unarchive: async () => {},
    remove: async (id) => void calls.push(id),
  };
  await saveBatch({ kind: 'remove', startedAt: 1, accountId, ops: [op('c', 'running')] });
  const b = await loadBatch();
  let reads = 0;
  const q = OperationQueue.restore(b!.kind, b!.ops, {
    adapter,
    // First read proves it is untouched; after the write it reads as deleted.
    verify: async () => (reads++ === 0 ? { state: 'present', archived: false } : { state: 'deleted' }),
    sleep: async () => {},
  });
  await q.run();
  assert.deepEqual(calls, [chatId('c')]);
  assert.equal(q.done, 1);
});

test('a dispatched write with an unknowable outcome is reported, never repeated', async () => {
  stubStorage();
  const calls: string[] = [];
  const adapter: ConversationAdapter = {
    name: 'fake',
    listVisibleConversations: async () => [],
    archive: async () => {}, unarchive: async () => {},
    remove: async (id) => void calls.push(id),
  };
  await saveBatch({ kind: 'remove', startedAt: 1, accountId, ops: [op('c', 'running')] });
  const b = await loadBatch();
  const q = OperationQueue.restore(b!.kind, b!.ops, {
    adapter,
    verify: async () => ({ state: 'error', code: 500 }), // cannot tell either way
    sleep: async () => {},
  });
  await q.run();
  assert.deepEqual(calls, [], 'an unresolvable operation is never written again');
  assert.equal(q.failed.length, 1);
  assert.match(q.failed[0].error!, /^unresolved:/);
});

test('already deleted satisfies delete, but must never be reported as archived or unarchived', async () => {
  // Deleting an already-deleted chat, and archiving one that someone deleted elsewhere.
  for (const kind of ['remove', 'archive', 'unarchive'] as const) {
    const adapter: ConversationAdapter = {
      name: 'fake',
      listVisibleConversations: async () => [],
      archive: async () => {
        throw new ApiError(404, 'conversation_deleted');
      },
      unarchive: async () => {
        throw new ApiError(404, 'conversation_deleted');
      },
      remove: async () => {
        throw new ApiError(404, 'conversation_deleted');
      },
    };
    const q = new OperationQueue([{ id: chatId('gone'), title: 'gone' }], kind, {
      adapter,
      verify: async () => ({ state: 'deleted' }),
      sleep: async () => {},
    });
    await q.run();
    assert.equal(q.done, kind === 'remove' ? 1 : 0);
    assert.equal(q.failed.length, kind === 'remove' ? 0 : 1);
    if (kind !== 'remove') assert.equal(q.failed[0].error, `deleted_not_${kind}d`);
  }
});

test('storage writes fail quietly and safety-critical reads fail closed after invalidation', async () => {
  stubInvalidatedContext();
  // Queue writes report failure instead of throwing so the queue can halt cleanly. Reads must
  // distinguish an unavailable backend from an actually empty recovery/protection record.
  assert.equal(await saveBatch({ kind: 'remove', startedAt: 1, accountId, ops: [op('a', 'queued')] }), false);
  assert.equal(await clearBatch(), false);
  await assert.rejects(loadBatch(), /recovery storage is unavailable/);
  await assert.rejects(loadProtected(), /protection storage is unavailable/);
  await assert.rejects(setProtected('a', true), /protection storage is unavailable/);
  assert.equal(extensionAlive(), false);
});

test('storage works normally while the extension context is alive', async () => {
  stubStorage();
  assert.equal(extensionAlive(), true);
  assert.equal(await setProtected('x', true).then((r) => r.saved), true);
  assert.deepEqual(await loadProtected(), new Set(['x']));
  assert.equal(await setProtected('x', false).then((r) => r.saved), true);
  assert.deepEqual(await loadProtected(), new Set());
});

test('an unarchive batch round-trips; a kind the extension does not know is refused', async () => {
  const mem = stubStorage();
  const unarchiveOp = { ...op('u', 'queued', 0), kind: 'unarchive' as const };
  assert.equal(await saveBatch({ kind: 'unarchive', startedAt: 1, accountId, ops: [unarchiveOp] }), true);
  const loaded = await loadBatch();
  assert.equal(loaded?.kind, 'unarchive');
  assert.equal(loaded?.ops[0].kind, 'unarchive');
  // Mixed kinds, or a kind from a future version, must not be restored.
  const saved = mem.activeBatch as { kind: string; ops: { kind: string }[] };
  mem.activeBatch = { ...saved, ops: [{ ...saved.ops[0], kind: 'archive' }] };
  await assert.rejects(loadBatch(), /Invalid or unsupported saved batch/);
  mem.activeBatch = { ...saved, kind: 'move', ops: [{ ...saved.ops[0], kind: 'move' }] };
  await assert.rejects(loadBatch(), /Invalid or unsupported saved batch/);
});
