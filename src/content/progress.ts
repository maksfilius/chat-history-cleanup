import type { OpKind, Operation } from '../queue/operationQueue.ts';
import { plural } from './messages.ts';

/** Replaces the list with live batch progress; restores nothing — the caller re-renders. */
export function progressView(host: HTMLElement, kind: OpKind, total: number, onBack: () => void) {
  const body = host.querySelector('.cc-list') as HTMLElement;
  const foot = host.querySelector('.cc-ft') as HTMLElement;
  const el = document.createElement('div');
  el.className = 'cc-prog';
  el.innerHTML = `<h3 class="cc-stat" role="status" aria-live="polite" aria-atomic="true"></h3><div class="cc-bar"><i style="width:0"></i></div>
    <div class="cc-fail"></div>`;
  body.replaceChildren(el);
  foot.innerHTML = '<button class="cc-stop">Stop</button>';

  const stat = el.querySelector('.cc-stat') as HTMLElement;
  const bar = el.querySelector('.cc-bar > i') as HTMLElement;
  const fails = el.querySelector('.cc-fail') as HTMLElement;
  const verb = kind === 'archive' ? 'Archiving' : 'Deleting';
  let stopping = false;

  return {
    update(ops: readonly Operation[]) {
      const done = ops.filter((o) => o.state === 'done').length;
      const failed = ops.filter((o) => o.state === 'failed').length;
      const retrying = ops.filter((o) => o.state === 'retry_wait').length;
      stat.textContent =
        `${stopping ? 'Stopping' : verb} ${done + failed}/${total}` +
        (failed ? ` · ${failed} failed` : '') +
        (retrying ? ' · retrying…' : '');
      bar.style.width = `${Math.round(((done + failed) / total) * 100)}%`;
    },
    onStop(fn: () => void) {
      (foot.querySelector('.cc-stop') as HTMLElement).onclick = () => {
        stopping = true;
        fn();
        stat.textContent = 'Stopping after the conversations already in progress…';
        (foot.querySelector('.cc-stop') as HTMLButtonElement).disabled = true;
      };
    },
    finish(
      done: number,
      failed: Operation[],
      haltedBy?: 'rate-limit' | 'signed-out' | 'account-changed' | 'no-durable-state' | null,
    ) {
      const left = Math.max(0, total - done - failed.length);
      const complete = total > 0 && done === total && failed.length === 0 && !haltedBy;
      const result = document.createElement('div');
      result.className = `cc-result ${complete ? 'cc-success' : 'cc-attention'}`;
      result.innerHTML = `<div class="cc-result-icon" aria-hidden="true">
        <svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="27"/>
          ${complete ? '<path class="cc-check" d="m20 32 8 8 16-17"/>' : '<path d="M32 20v15m0 9h.01"/>'}
        </svg></div><p class="cc-result-kicker"></p>`;
      (result.querySelector('.cc-result-kicker') as HTMLElement).textContent =
        complete ? (kind === 'archive' ? 'Wait for ChatGPT to update' : 'Cleanup complete')
          : left || haltedBy ? 'Cleanup paused' : 'Cleanup needs attention';
      stat.textContent = kind === 'archive'
        ? `${plural(done, 'archive request')} accepted by ChatGPT`
        : `${plural(done, 'chat')} deleted`;
      result.append(stat);
      const copy = document.createElement('p');
      copy.className = 'cc-result-copy';
      copy.textContent = complete
        ? kind === 'archive'
          ? 'The archive requests finished successfully.'
          : 'The selected chats have been permanently deleted.'
        : kind === 'archive'
          ? `${done} of ${total} archive requests accepted by ChatGPT.` +
            (failed.length ? ` ${failed.length} failed.` : '') +
            (left ? ` ${left} not processed.` : '')
          : `${done} of ${total} chats deleted.` +
          (failed.length ? ` ${failed.length} failed.` : '') +
          (left ? ` ${left} not processed.` : '');
      result.append(copy);
      if (kind === 'archive' && done > 0) {
        const notice = document.createElement('div');
        notice.className = 'cc-result-notice';
        notice.setAttribute('role', 'note');
        notice.innerHTML = '<strong>Chats may remain visible for several minutes</strong>' +
          '<span>Do not archive them again. Wait a few minutes, then reload ChatGPT or check ' +
          'Settings → Data controls → Archived chats.</span>';
        result.append(notice);
      }
      el.replaceChildren(result, fails);
      if (haltedBy) {
        // Nothing was lost: the remaining conversations are saved and resumable.
        const halt = document.createElement('div');
        halt.style.color = '#ffb782';
        halt.textContent =
          haltedBy === 'rate-limit'
            ? 'ChatGPT rate-limited the account, so the batch stopped. Nothing was lost — ' +
              'wait a few minutes, reopen this panel and resume.'
            : haltedBy === 'signed-out'
              ? 'Your ChatGPT session ended, so the batch stopped. Reload the page, sign in, ' +
                'then reopen this panel and resume.'
              : haltedBy === 'account-changed'
                ? 'The ChatGPT account or workspace changed, so the batch stopped. Reload the ' +
                  'page and review the saved batch in the original account.'
              : 'Progress could not be saved, so the batch stopped before doing more work. ' +
                'Reload the page and review the saved batch before resuming.';
        el.append(halt);
      }
      fails.replaceChildren(
        ...failed.map((f) => {
          const d = document.createElement('div');
          d.textContent = `${f.title || f.id} — ${f.error ?? 'unknown error'}`;
          return d;
        }),
      );
      fails.hidden = failed.length === 0;
      foot.innerHTML = '<button class="cc-back">Back to list</button>';
      const back = foot.querySelector('.cc-back') as HTMLButtonElement;
      back.onclick = onBack;
      // Stop disappears at completion; keep keyboard navigation inside this panel.
      if (host.isConnected) back.focus({ preventScroll: true });
    },
  };
}
