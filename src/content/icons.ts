/**
 * One icon set, drawn here: 16px, 1.5 stroke, currentColor. Static markup only — never
 * interpolate data into these strings.
 */
const svg = (body: string, extra = '') =>
  `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${body}</svg>`;

export const icons = {
  search: svg('<circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/>'),
  filter: svg('<path d="M2 4.5h7M13 4.5h1M2 11.5h1M7 11.5h7"/><circle cx="11" cy="4.5" r="2"/><circle cx="5" cy="11.5" r="2"/>'),
  more: svg('<circle cx="3.5" cy="8" r=".6" fill="currentColor"/><circle cx="8" cy="8" r=".6" fill="currentColor"/><circle cx="12.5" cy="8" r=".6" fill="currentColor"/>'),
  close: svg('<path d="m4 4 8 8M12 4l-8 8"/>'),
  help: svg('<circle cx="8" cy="8" r="6"/><path d="M6.3 6.2a1.8 1.8 0 0 1 3.4.8c0 1.2-1.7 1.5-1.7 2.6"/><path d="M8 11.6h.01"/>'),
  shield: svg('<path d="M8 1.8 13 3.6v4c0 3-2.2 5.3-5 6.6-2.8-1.3-5-3.6-5-6.6v-4Z"/>', ' class="cc-ico-sm"'),
  lock: svg('<rect x="3.2" y="7" width="9.6" height="6.8" rx="1.6"/><path d="M5.4 7V5.2a2.6 2.6 0 0 1 5.2 0V7"/>'),
  folder: svg('<path d="M2 4.6c0-.9.7-1.6 1.6-1.6h2.6l1.5 1.6h4.7c.9 0 1.6.7 1.6 1.6v5.2c0 .9-.7 1.6-1.6 1.6H3.6c-.9 0-1.6-.7-1.6-1.6Z"/>'),
  chevron: svg('<path d="m4.5 6.2 3.5 3.6 3.5-3.6"/>'),
  x: svg('<path d="m5 5 6 6M11 5l-6 6"/>', ' class="cc-ico-sm"'),
};
