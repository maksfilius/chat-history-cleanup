/** One action in a menu. `disabled` is asked each time the menu opens. */
export interface MenuItem {
  label: string;
  className?: string;
  title?: string;
  /** Language of an endonym (e.g. 日本語) for assistive technology. */
  locale?: string;
  run: () => void;
  disabled?: () => boolean;
  /** A choice among several (menuitemradio); asked each time the menu opens. */
  checked?: () => boolean;
  /** A small heading drawn above this item, starting a group. */
  section?: string;
}

/**
 * A button that opens a short menu of secondary actions. Native popover: light dismiss and
 * Escape come from the browser, and the button toggles it without reopening on the same click.
 * Arrow keys move between items; closing returns focus to the button.
 */
export function menuButton(o: { className: string; label: string; icon: string; items: MenuItem[] }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = o.className;
  button.innerHTML = o.icon; // static icon markup from icons.ts
  button.title = o.label;
  button.setAttribute('aria-label', o.label);
  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-expanded', 'false');

  const menu = document.createElement('div');
  menu.className = 'cc-menu';
  menu.setAttribute('role', 'menu');
  menu.popover = 'auto';
  button.popoverTargetElement = menu;

  const nodes: HTMLElement[] = [];
  const entries = o.items.map((item) => {
    if (item.section) {
      const heading = document.createElement('div');
      heading.className = 'cc-menu-section';
      heading.setAttribute('role', 'presentation');
      heading.textContent = item.section;
      nodes.push(heading);
    }
    const entry = document.createElement('button');
    entry.type = 'button';
    entry.setAttribute('role', item.checked ? 'menuitemradio' : 'menuitem');
    nodes.push(entry);
    if (item.className) entry.className = item.className;
    entry.textContent = item.label;
    if (item.locale) entry.lang = item.locale;
    if (item.title) entry.title = item.title;
    entry.onclick = () => {
      menu.hidePopover();
      item.run();
    };
    return entry;
  });
  menu.append(...nodes);

  menu.addEventListener('beforetoggle', (event) => {
    const opening = (event as ToggleEvent).newState === 'open';
    button.setAttribute('aria-expanded', String(opening));
    if (opening) {
      o.items.forEach((item, i) => {
        entries[i].disabled = item.disabled?.() ?? false;
        if (item.checked) entries[i].setAttribute('aria-checked', String(item.checked()));
      });
      const r = button.getBoundingClientRect();
      menu.style.top = `${Math.round(r.bottom + 4)}px`;
      menu.style.right = `${Math.round(document.documentElement.clientWidth - r.right)}px`;
    } else if (menu.contains((menu.getRootNode() as ShadowRoot | Document).activeElement)) {
      button.focus({ preventScroll: true });
    }
  });
  menu.addEventListener('toggle', (event) => {
    if ((event as ToggleEvent).newState === 'open') entries.find((e) => !e.disabled)?.focus();
  });
  menu.onkeydown = (event) => {
    const enabled = entries.filter((e) => !e.disabled);
    const at = enabled.indexOf((menu.getRootNode() as ShadowRoot).activeElement as HTMLButtonElement);
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (move) {
      event.preventDefault();
      enabled[(at + move + enabled.length) % enabled.length]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      enabled[event.key === 'Home' ? 0 : enabled.length - 1]?.focus();
    } else if (event.key === 'Tab') {
      menu.hidePopover();
    }
  };
  return { button, menu };
}
