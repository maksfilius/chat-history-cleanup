import { t } from '../i18n.ts';

/**
 * In-panel confirmation. Deliberately not window.confirm(): a native dialog blocks the page,
 * and the count has to be readable in the same surface as the list it refers to.
 */
export function confirmDialog(
  host: HTMLElement,
  o: {
    title: string;
    body: string;
    ok: string;
    danger: boolean;
    cancel?: string;
    items?: string[];
  },
  onCancelReady?: (cancel: () => void) => void,
): Promise<boolean> {
  return new Promise((resolve) => {
    const previousFocus = host.getRootNode() instanceof ShadowRoot
      ? (host.getRootNode() as ShadowRoot).activeElement as HTMLElement | null
      : null;
    const dlg = document.createElement('div');
    dlg.className = 'cc-dlg';
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.innerHTML = `<div>
      <h3></h3><p></p>
      <div class="cc-dlg-btns">
        <button class="cc-cancel"></button>
        <button class="cc-ok${o.danger ? ' cc-danger' : ''}"></button>
      </div></div>`;
    (dlg.querySelector('h3') as HTMLElement).textContent = o.title;
    (dlg.querySelector('p') as HTMLElement).textContent = o.body;
    (dlg.querySelector('.cc-ok') as HTMLElement).textContent = o.ok;
    (dlg.querySelector('.cc-cancel') as HTMLElement).textContent = o.cancel ?? t('cancel');
    if (o.items?.length) {
      const items = document.createElement('ol');
      items.className = 'cc-dlg-items';
      items.setAttribute('aria-label', t('batch_items_aria'));
      for (const value of o.items) {
        const item = document.createElement('li');
        item.textContent = value;
        items.append(item);
      }
      dlg.querySelector('p')!.after(items);
    }
    let closed = false;
    const close = (v: boolean) => {
      if (closed) return;
      closed = true;
      dlg.remove();
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
      resolve(v);
    };
    onCancelReady?.(() => close(false));
    (dlg.querySelector('.cc-cancel') as HTMLElement).onclick = () => close(false);
    (dlg.querySelector('.cc-ok') as HTMLElement).onclick = () => close(true);
    dlg.onkeydown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const controls = [...dlg.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
      if (!controls.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && dlg.getRootNode() instanceof ShadowRoot &&
        (dlg.getRootNode() as ShadowRoot).activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && dlg.getRootNode() instanceof ShadowRoot &&
        (dlg.getRootNode() as ShadowRoot).activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    host.appendChild(dlg);
    (dlg.querySelector('.cc-cancel') as HTMLButtonElement).focus({ preventScroll: true });
  });
}
