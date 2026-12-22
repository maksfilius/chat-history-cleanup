import type { OpKind, Operation } from '../queue/operationQueue.ts';
import { t, tn } from '../i18n.ts';
import { errorText, links } from './messages.ts';

/** Result wording per operation. Archive and unarchive add a note: listings lag writes. */
const WORDS = {
  archive: { kicker: 'result_kicker_archive_done', stat: 'result_archived', complete: 'result_archive_complete',
    partial: 'result_archive_partial', notice: ['notice_title', 'notice_body'] },
  unarchive: { kicker: 'result_kicker_unarchive_done', stat: 'result_unarchived', complete: 'result_unarchive_complete',
    partial: 'result_unarchive_partial', notice: ['notice_unarchive_title', 'notice_unarchive_body'] },
  remove: { kicker: 'result_kicker_done', stat: 'result_deleted', complete: 'result_delete_complete',
    partial: 'result_delete_partial', notice: null },
} as const;

/** Replaces the list with live batch progress; restores nothing — the caller re-renders. */
export function progressView(host: HTMLElement, kind: OpKind, total: number, onBack: () => void) {
  const body = host.querySelector('.cc-list') as HTMLElement;
  const foot = host.querySelector('.cc-ft') as HTMLElement;
  const el = document.createElement('div');
  el.className = 'cc-prog';
  el.innerHTML = `<div class="cc-spin" aria-hidden="true"></div><h3 class="cc-stat" role="status" aria-live="polite" aria-atomic="true"></h3><div class="cc-bar"><i style="width:0"></i></div>
    <div class="cc-fail"></div>`;
  body.replaceChildren(el);
  foot.innerHTML = '<button class="cc-stop"></button>';
  (foot.querySelector('.cc-stop') as HTMLElement).textContent = t('stop');

  const stat = el.querySelector('.cc-stat') as HTMLElement;
  const bar = el.querySelector('.cc-bar > i') as HTMLElement;
  const fails = el.querySelector('.cc-fail') as HTMLElement;
  let stopping = false;
  const words = WORDS[kind];

  return {
    update(ops: readonly Operation[]) {
      const done = ops.filter((o) => o.state === 'done').length;
      const failed = ops.filter((o) => o.state === 'failed').length;
      const retrying = ops.filter((o) => o.state === 'retry_wait').length;
      stat.textContent =
        t(stopping ? 'progress_stopping' : `progress_${kind}`, { done: done + failed, total }) +
        (failed ? ` · ${t('progress_failed', { n: failed })}` : '') +
        (retrying ? ` · ${t('progress_retrying')}` : '');
      bar.style.width = `${Math.round(((done + failed) / total) * 100)}%`;
    },
    onStop(fn: () => void) {
      (foot.querySelector('.cc-stop') as HTMLElement).onclick = () => {
        stopping = true;
        fn();
        stat.textContent = t('stopping_note');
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
        t(complete ? words.kicker
          : left || haltedBy ? 'result_kicker_paused' : 'result_kicker_attention');
      stat.textContent = tn(words.stat, done);
      result.append(stat);
      const copy = document.createElement('p');
      copy.className = 'cc-result-copy';
      copy.textContent = complete
        ? t(words.complete)
        : [
          t(words.partial, { done, total }),
          ...(failed.length ? [t('result_failed', { n: failed.length })] : []),
          ...(left ? [t('result_left', { n: left })] : []),
        ].join(' ');
      result.append(copy);
      if (words.notice && done > 0) {
        const notice = document.createElement('div');
        notice.className = 'cc-result-notice';
        notice.setAttribute('role', 'note');
        const heading = document.createElement('strong');
        heading.textContent = t(words.notice[0]);
        const detail = document.createElement('span');
        detail.textContent = t(words.notice[1]);
        notice.append(heading, detail);
        result.append(notice);
      }
      el.replaceChildren(result, fails);
      if (haltedBy) {
        // Nothing was lost: the remaining conversations are saved and resumable.
        const halt = document.createElement('div');
        halt.style.color = '#ffb782';
        halt.textContent = t(`halt_${haltedBy.replaceAll('-', '_')}`);
        el.append(halt);
      }
      fails.replaceChildren(
        ...failed.map((f) => {
          const d = document.createElement('div');
          d.textContent = t('fail_line', { title: f.title || f.id, error: errorText(f.error) });
          return d;
        }),
      );
      fails.hidden = failed.length === 0;
      if (failed.length || haltedBy) {
        // Opens an email to support. Nothing about the batch is filled in automatically.
        const report = document.createElement('a');
        report.className = 'cc-report';
        report.href = links.support; // the user's mail app; nothing is filled in about the batch
        report.textContent = t('report_problem');
        el.append(report);
      }
      const back = document.createElement('button');
      back.className = 'cc-back';
      back.textContent = t('back_to_list');
      foot.replaceChildren(back);
      back.onclick = onBack;
      // Stop disappears at completion; keep keyboard navigation inside this panel.
      if (host.isConnected) back.focus({ preventScroll: true });
    },
  };
}
