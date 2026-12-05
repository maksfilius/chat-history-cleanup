import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../src/chatgpt/api.ts';
import { MAX_ATTEMPTS, OperationQueue, backoffMs, settledOk } from '../src/queue/operationQueue.ts';
import type { ConversationAdapter } from '../src/types/conversation.ts';
import { chatId } from './fixtures.ts';
import { isConversationId } from '../src/types/identifiers.ts';

const items = (n: number) => Array.from({ length: n }, (_, i) => ({ id: chatId(`c${i}`), title: `t${i}` }));
const noSleep = async () => {};

/** Adapter whose behavior per id is scripted by the test. */
function fakeAdapter(script: Record<string, () => Promise<void>> = {}): ConversationAdapter & { calls: string[] } {
  script = Object.fromEntries(Object.entries(script).map(([id, fn]) => [isConversationId(id) ? id : chatId(id), fn]));
  const calls: string[] = [];
  const act = async (id: string) => {
    calls.push(id);
    await (script[id] ?? (async () => {}))();
  };
  return { name: 'fake', calls, listVisibleConversations: async () => [], archive: act, unarchive: act, remove: act };
}

test('happy path: every op runs once and is confirmed', async () => {
  const adapter = fakeAdapter();
  const q = new OperationQueue(items(3), 'archive', {
    adapter,
    verify: async () => ({ state: 'present', archived: true }),
    sleep: noSleep,
  });
  await q.run();
  assert.equal(q.done, 3);
  assert.equal(q.failed.length, 0);
  assert.deepEqual(adapter.calls, ['c0', 'c1', 'c2'].map(chatId)); // sequential, concurrency 1
});

test('a 2xx write that the detail endpoint does not confirm is NOT counted as success', async () => {
  // The whole point of verifying: the write said 200 but nothing changed.
  const adapter = fakeAdapter();
  const q = new OperationQueue(items(1), 'archive', {
    adapter,
    verify: async () => ({ state: 'present', archived: false }),
    sleep: noSleep,
  });
  await q.run();
  assert.equal(q.done, 0);
  assert.equal(q.failed.length, 1);
  assert.equal(adapter.calls.length, MAX_ATTEMPTS);
  assert.match(q.failed[0].error!, /^no_effect:/);
});

test('rate limit is retried with backoff, then succeeds', async () => {
  let n = 0;
  const adapter = fakeAdapter({
    c0: async () => {
      if (++n < 3) throw new ApiError(429);
    },
  });
  const waits: number[] = [];
  const q = new OperationQueue(items(1), 'archive', {
    adapter,
    verify: async () => ({ state: 'present', archived: true }),
    sleep: async (ms) => void waits.push(ms),
  });
  await q.run();
  assert.equal(q.done, 1);
  assert.equal(n, 3);
  assert.equal(waits.length, 2);
  assert.ok(waits[1] > waits[0], 'backoff must grow');
});

test('a permanent error fails immediately without burning retries', async () => {
  const adapter = fakeAdapter({ c0: async () => { throw new ApiError(404, 'conversation_not_found'); } });
  const q = new OperationQueue(items(1), 'remove', { adapter, verify: async () => ({ state: 'missing' }), sleep: noSleep });
  await q.run();
  assert.equal(q.failed.length, 1);
  assert.equal(adapter.calls.length, 1); // no retry storm on a hopeless op
  assert.equal(q.failed[0].error, 'not_found');
});

test('deleting an already-deleted conversation counts as done, never as a retry', async () => {
  // This is what makes a resumed batch safe: the destructive action is idempotent.
  const adapter = fakeAdapter({ c0: async () => { throw new ApiError(404, 'conversation_deleted'); } });
  const settled: string[] = [];
  const q = new OperationQueue(items(1), 'remove', {
    adapter,
    verify: async () => ({ state: 'deleted' }),
    sleep: noSleep,
    onSettled: (id) => settled.push(id),
  });
  await q.run();
  assert.equal(q.done, 1);
  assert.equal(q.failed.length, 0);
  assert.equal(adapter.calls.length, 1);
  assert.deepEqual(settled, ['c0'].map(chatId));
});

test('stop() halts the batch and leaves the rest untouched', async () => {
  const adapter = fakeAdapter();
  const q: OperationQueue = new OperationQueue(items(5), 'remove', {
    adapter,
    verify: async () => ({ state: 'deleted' }),
    sleep: noSleep,
    onChange: () => { if (q.done >= 2) q.stop(); },
  });
  await q.run();
  assert.equal(q.done, 2);
  assert.equal(adapter.calls.length, 2, 'no further destructive calls after stop');
  assert.equal(q.pending, 3);
});

test('re-running a stopped queue resumes without repeating completed work', async () => {
  const adapter = fakeAdapter();
  let stopAt2 = true;
  const q: OperationQueue = new OperationQueue(items(4), 'remove', {
    adapter,
    verify: async () => ({ state: 'deleted' }),
    sleep: noSleep,
    onChange: () => { if (stopAt2 && q.done >= 2) q.stop(); },
  });
  await q.run();
  stopAt2 = false;
  q.resume();
  await q.run();
  assert.equal(q.done, 4);
  assert.deepEqual(adapter.calls, ['c0', 'c1', 'c2', 'c3'].map(chatId), 'c0/c1 must not be deleted twice');
});

test('settledOk demands proof, not a 2xx', () => {
  assert.equal(settledOk('remove', { state: 'deleted' }), true);
  assert.equal(settledOk('remove', { state: 'present', archived: false }), false);
  assert.equal(settledOk('remove', { state: 'missing' }), false);
  assert.equal(settledOk('archive', { state: 'present', archived: true }), true);
  assert.equal(settledOk('archive', { state: 'present', archived: false }), false);
  assert.equal(settledOk('archive', { state: 'error', code: 500 }), false);
});

test('backoff grows and stays jittered', () => {
  assert.equal(backoffMs(1, () => 0.5), 1000);
  assert.equal(backoffMs(2, () => 0.5), 2000);
  assert.equal(backoffMs(3, () => 0.5), 4000);
  assert.ok(backoffMs(1, () => 0) < backoffMs(1, () => 0.99));
});

test('a persistent rate limit halts the whole batch instead of failing every item', async () => {
  // The bug this guards: one 429 episode used to march through the batch, burning the retry
  // ladder on each conversation and marking all of them failed.
  const adapter = fakeAdapter(
    Object.fromEntries(
      items(5).map((i) => [i.id, async () => { throw new ApiError(429); }]),
    ),
  );
  const q = new OperationQueue(items(5), 'remove', {
    adapter,
    verify: async () => ({ state: 'deleted' }),
    sleep: noSleep,
  });
  await q.run();

  assert.equal(q.haltedBy, 'rate-limit');
  assert.equal(q.failed.length, 0, 'nothing is marked failed — the account was busy, not the chat');
  assert.equal(q.pending, 5, 'every conversation stays resumable');
  assert.equal(adapter.calls.length, MAX_ATTEMPTS, 'only the first op burns its retries');
});

test('being signed out halts immediately without burning retries', async () => {
  const adapter = fakeAdapter({ c0: async () => { throw new ApiError(401); } });
  const q = new OperationQueue(items(3), 'archive', {
    adapter,
    verify: async () => ({ state: 'present', archived: true }),
    sleep: noSleep,
  });
  await q.run();

  assert.equal(q.haltedBy, 'signed-out');
  assert.equal(adapter.calls.length, 1);
  assert.equal(q.pending, 3);
});

test('resume() clears the halt so the batch can continue later', async () => {
  let limited = true;
  const adapter = fakeAdapter({
    c0: async () => { if (limited) throw new ApiError(429); },
  });
  const q = new OperationQueue(items(2), 'remove', {
    adapter,
    verify: async () => ({ state: 'deleted' }),
    sleep: noSleep,
  });
  await q.run();
  assert.equal(q.haltedBy, 'rate-limit');

  limited = false;
  q.resume();
  await q.run();
  assert.equal(q.done, 2);
  assert.equal(q.haltedBy, null);
});

test('a rate limit hit while VERIFYING halts the batch instead of re-issuing the action', async () => {
  // The action succeeded; only the read-back was throttled. Retrying would re-send a
  // destructive PATCH we already sent, then fail every remaining conversation the same way.
  const adapter = fakeAdapter();
  const q = new OperationQueue(items(5), 'remove', {
    adapter,
    verify: async () => ({ state: 'error', code: 429 }),
    sleep: noSleep,
  });
  await q.run();

  assert.equal(q.haltedBy, 'rate-limit');
  assert.equal(adapter.calls.length, 1, 'the destructive action is sent once, not MAX_ATTEMPTS times');
  assert.equal(q.failed.length, 0, 'a throttled account is not a per-conversation failure');
  assert.equal(q.pending, 5, 'everything stays resumable');
});

test('losing the session while verifying halts too', async () => {
  const adapter = fakeAdapter();
  const q = new OperationQueue(items(3), 'archive', {
    adapter,
    verify: async () => ({ state: 'error', code: 401 }),
    sleep: noSleep,
  });
  await q.run();
  assert.equal(q.haltedBy, 'signed-out');
  assert.equal(adapter.calls.length, 1);
});

test('an unrelated verify error still retries, then fails just that conversation', async () => {
  // A 500 or a network blip is not an account-level condition: keep the existing behaviour.
  const adapter = fakeAdapter();
  const q = new OperationQueue(items(2), 'remove', {
    adapter,
    verify: async () => ({ state: 'error', code: 500 }),
    sleep: noSleep,
  });
  await q.run();
  assert.equal(q.haltedBy, null);
  assert.equal(q.failed.length, 2);
  assert.equal(q.failed[0].error, 'unresolved:unconfirmed:500');
});



test('an unconfirmed archive reads once per attempt, not twice', async () => {
  // Each attempt used to verify, then reconcile with the identical read. On archive that read is
  // a listing query behind a lagging index, and doubling it cost ~40 s per conversation.
  let reads = 0;
  const q = new OperationQueue(items(1), 'archive', {
    adapter: fakeAdapter(),
    verify: async () => { reads++; return { state: 'present', archived: false }; },
    sleep: noSleep,
  });
  await q.run();
  assert.equal(q.failed.length, 1);
  assert.equal(reads, MAX_ATTEMPTS);
});

test('a write that threw is still reconciled before it is ever re-sent', async () => {
  // The saving applies only to a read we just made. An uncertain write must still be read back,
  // or the queue would replay a destructive request.
  let reads = 0;
  let thrown = false;
  const q = new OperationQueue(items(1), 'remove', {
    adapter: fakeAdapter({ [chatId('c0')]: async () => {
      if (!thrown) { thrown = true; throw new ApiError(500); }
    } }),
    verify: async () => { reads++; return reads === 1 ? { state: 'present' } : { state: 'deleted' }; },
    sleep: noSleep,
  });
  await q.run();
  assert.equal(q.done, 1);
  assert.ok(reads >= 2, 'the throwing write must be reconciled, then verified');
});

test('unarchive calls only unarchive and is confirmed only by is_archived false', async () => {
  const calls: string[] = [];
  const adapter: ConversationAdapter = {
    name: 'fake', listVisibleConversations: async () => [],
    archive: async (id) => { calls.push(`archive:${id}`); },
    unarchive: async (id) => { calls.push(`unarchive:${id}`); },
    remove: async (id) => { calls.push(`remove:${id}`); },
  };
  const ok = new OperationQueue(items(2), 'unarchive', {
    adapter, verify: async () => ({ state: 'present', archived: false }), sleep: noSleep,
  });
  await ok.run();
  assert.equal(ok.done, 2);
  assert.deepEqual(calls, ['c0', 'c1'].map((c) => `unarchive:${chatId(c)}`));

  calls.length = 0;
  const stuck = new OperationQueue(items(1), 'unarchive', {
    adapter, verify: async () => ({ state: 'present', archived: true }), sleep: noSleep,
  });
  await stuck.run();
  assert.equal(stuck.done, 0);
  assert.equal(stuck.failed[0].error, 'no_effect:unarchive');
  assert.equal(calls.length, MAX_ATTEMPTS);
});

test('settledOk keeps archive and unarchive apart', () => {
  assert.equal(settledOk('archive', { state: 'present', archived: true }), true);
  assert.equal(settledOk('archive', { state: 'present', archived: false }), false);
  assert.equal(settledOk('unarchive', { state: 'present', archived: false }), true);
  assert.equal(settledOk('unarchive', { state: 'present', archived: true }), false);
  assert.equal(settledOk('unarchive', { state: 'deleted' }), false);
  assert.equal(settledOk('unarchive', { state: 'present' }), false, 'an unknown flag proves nothing');
});

test('a lost unarchive response is reconciled by reading, not resent, when it already landed', async () => {
  let reads = 0;
  const adapter = fakeAdapter({ c0: async () => { throw new ApiError(502); } });
  const q = new OperationQueue(items(1), 'unarchive', {
    adapter,
    verify: async () => { reads++; return { state: 'present', archived: false }; },
    sleep: noSleep,
  });
  await q.run();
  assert.equal(q.done, 1);
  assert.equal(adapter.calls.length, 1, 'no second write');
  assert.equal(reads, 1);
});
