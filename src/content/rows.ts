import { formatAge } from '../cleanup/age.ts';
import type { Conversation } from '../types/conversation.ts';
import type { ProtectionReason } from '../cleanup/protections.ts';
import { t, tn } from '../i18n.ts';
import { icons } from './icons.ts';

export function row(
  c: Conversation,
  st: { checked: boolean; protectedBy?: ProtectionReason; manual: boolean; inGroup?: boolean; inArchive?: boolean },
  onToggle: (on: boolean, shift: boolean) => void,
  onLock: () => void,
): HTMLElement {
  const el = document.createElement('label');
  el.className =
    (st.protectedBy ? 'cc-row cc-prot' : 'cc-row') + (st.inGroup ? ' cc-in-grp' : '');

  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = st.checked;
  // Protected rows stay tickable BY HAND. Protection stops bulk gestures from sweeping a
  // conversation up silently; it is not a lock on the user's own judgement.
  let shiftHeld = false;
  box.onclick = (e) => {
    shiftHeld = (e as MouseEvent).shiftKey;
  };
  box.onchange = () => onToggle(box.checked, shiftHeld);

  const title = document.createElement('span');
  title.className = 'cc-t';
  title.textContent = c.title || t('untitled');

  const age = document.createElement('span');
  age.className = 'cc-age';
  age.textContent = formatAge(c.updatedAt);

  el.append(box, title);

  // The lock is only meaningful where manual protection is what decides. On a row already
  // protected by its project or its pin, an open padlock reads as "not protected" and
  // contradicts the badge beside it.
  if (st.manual || st.protectedBy === undefined) {
    const lock = document.createElement('button');
    lock.className = 'cc-lock';
    lock.type = 'button';
    lock.innerHTML = icons.lock; // static icon; pressed state is styled, not a second glyph
    lock.title = t(st.manual ? 'lock_remove' : 'lock_add');
    lock.setAttribute('aria-label', lock.title);
    lock.setAttribute('aria-pressed', String(st.manual));
    lock.onclick = (e) => {
      e.preventDefault(); // the row is a <label>; do not toggle the checkbox
      onLock();
    };
    el.append(lock);
  }

  // One badge says why a row is skipped by bulk gestures (`tag_<reason>`, with the sentence
  // behind it in `why_<reason>`); `archived` is informational. `locked` deliberately echoes the
  // padlock that sets it. Inside a folder the `project` badge only repeats the heading above it.
  const reason = st.inGroup && st.protectedBy === 'project' ? undefined : st.protectedBy;
  const badges: string[] = [];
  if (reason) badges.push(reason);
  if (c.archived && !st.inArchive) badges.push('archived'); // in the Archive tab it says nothing
  for (const b of badges) {
    const tag = document.createElement('span');
    // Every protection reason wears the same shield, so "bulk will not touch this" reads as one
    // state; only the word says why. `archived` is information, not protection.
    tag.className = b === 'archived' ? 'cc-tag cc-tag-info' : 'cc-tag';
    if (b !== 'archived') tag.innerHTML = icons.shield;
    const word = document.createElement('span');
    word.textContent = t(`tag_${b}`);
    tag.append(word);
    tag.title = t(`why_${b}`); // the badge is short; the sentence is one hover away
    el.append(tag);
  }
  el.append(age);
  return el;
}

/**
 * A project rendered as a folder: its name, how many chats it holds, and one control that
 * selects or deselects all of them. Chats in a project are protected, so this is the explicit
 * way to reach them — the confirmation still names the override before anything runs.
 */
export function groupHeader(
  g: { id: string; name: string; ids: string[] },
  open: boolean,
  chosen: number,
  onToggle: () => void,
  onSelect: () => void,
): HTMLElement {
  const el = document.createElement('div');
  el.className = 'cc-grp';
  el.dataset.group = g.id;
  el.setAttribute('role', 'button');
  el.setAttribute('aria-expanded', String(open));
  // A div acting as a button needs the keyboard half of being one too.
  el.tabIndex = 0;
  el.onkeydown = (e) => {
    if (e.target !== el || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    onToggle();
  };
  el.title = t(open ? 'group_collapse' : 'group_show_title', { name: g.name });
  el.onclick = onToggle;

  // A project tile, the name over its count, and a chevron at the end that turns when it opens.
  const ico = document.createElement('span');
  ico.className = 'cc-grp-ico';
  ico.innerHTML = icons.folder; // static icon markup
  const chev = document.createElement('span');
  chev.className = 'cc-grp-chev';
  chev.innerHTML = icons.chevron; // static icon markup

  const name = document.createElement('span');
  name.className = 'cc-grp-name';
  name.textContent = g.name;

  const meta = document.createElement('span');
  meta.className = 'cc-grp-meta';
  meta.textContent = tn('group_meta', g.ids.length) +
    (chosen ? ` · ${t('group_selected', { n: chosen })}` : '');

  const text = document.createElement('span');
  text.className = 'cc-grp-txt';
  text.append(name, meta);
  el.append(ico, text);

  if (open) {
    // Only an opened folder offers to select its chats. On a closed one the button made the
    // folder read as a single action, and hid the fact that you can look inside first.
    const act = document.createElement('button');
    const all = chosen === g.ids.length;
    act.textContent = all ? t('group_deselect_all') : t('group_select_all', { n: g.ids.length });
    act.title = all
      ? t('group_deselect_title', { name: g.name })
      : tn('group_select_title', g.ids.length, { name: g.name });
    act.onclick = (e) => {
      e.stopPropagation(); // the heading toggles the folder; this button does not
      onSelect();
    };
    el.append(act);
  } else {
    const hint = document.createElement('span');
    hint.className = 'cc-grp-hint';
    hint.textContent = t('group_show');
    el.append(hint);
  }
  el.append(chev);
  return el;
}
