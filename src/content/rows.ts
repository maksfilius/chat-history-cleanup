import { formatAge } from '../cleanup/age.ts';
import type { Conversation } from '../types/conversation.ts';
import { plural } from './messages.ts';

/**
 * Every reason a conversation is skipped by bulk selection, as a short badge plus the
 * sentence behind it. There are exactly four; anything else would be a bug, so an unknown
 * reason falls back to a visible `protected` rather than disappearing.
 *
 * `locked` deliberately echoes the padlock control that sets it — the earlier `you` named the
 * owner of the decision instead of the state, which told the reader nothing.
 */
const PROTECTION_TAG: Record<string, { tag: string; why: string }> = {
  'in a project': {
    tag: 'project',
    why: 'In a ChatGPT Project. Bulk selection skips it — you can still tick it by hand.',
  },
  pinned: {
    tag: 'pinned',
    why: 'Pinned in ChatGPT. Bulk selection skips it — you can still tick it by hand.',
  },
  'set by you': {
    tag: 'locked',
    why: 'You locked this chat here. Click the padlock to unlock it.',
  },
  'metadata unavailable': {
    tag: 'unverified',
    why: 'ChatGPT did not report whether this chat is pinned or in a Project, so it is skipped to be safe.',
  },
};

export function row(
  c: Conversation,
  st: { checked: boolean; protectedBy?: string; manual: boolean; inGroup?: boolean },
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
  title.textContent = c.title || '(untitled)';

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
    lock.textContent = st.manual ? '🔒' : '🔓';
    lock.title = st.manual ? 'Remove your protection' : 'Protect this conversation';
    lock.setAttribute('aria-pressed', String(st.manual));
    lock.onclick = (e) => {
      e.preventDefault(); // the row is a <label>; do not toggle the checkbox
      onLock();
    };
    el.append(lock);
  }

  // One badge says why a row is skipped by bulk gestures; `archived` is informational.
  // Inside a folder the `project` badge only repeats the heading above it.
  const reason = st.inGroup && st.protectedBy === 'in a project' ? '' : st.protectedBy;
  const badges: { tag: string; why: string }[] = [];
  if (reason) badges.push(PROTECTION_TAG[reason] ?? { tag: 'protected', why: reason });
  if (c.archived) badges.push({ tag: 'archived', why: 'Already archived in ChatGPT.' });
  for (const b of badges) {
    const t = document.createElement('span');
    t.className = 'cc-tag';
    t.textContent = b.tag;
    t.title = b.why; // the badge is short; the sentence is one hover away
    el.append(t);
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
  el.setAttribute('role', 'button');
  el.setAttribute('aria-expanded', String(open));
  el.title = open ? `Collapse "${g.name}"` : `Show the chats in "${g.name}"`;
  el.onclick = onToggle;

  // Drawn with a border rather than a glyph: ▸ renders as a near-invisible speck at this size,
  // so the folder gave no sign of whether it was open.
  const chev = document.createElement('span');
  chev.className = 'cc-grp-chev';

  const name = document.createElement('span');
  name.className = 'cc-grp-name';
  name.textContent = g.name;

  const meta = document.createElement('span');
  meta.className = 'cc-grp-meta';
  meta.textContent =
    `${plural(g.ids.length, 'chat')} · protected` + (chosen ? ` · ${chosen} selected` : '');

  el.append(chev, name, meta);

  if (open) {
    // Only an opened folder offers to select its chats. On a closed one the button made the
    // folder read as a single action, and hid the fact that you can look inside first.
    const act = document.createElement('button');
    const all = chosen === g.ids.length;
    act.textContent = all ? 'Deselect all' : `Select all ${g.ids.length}`;
    act.title = all
      ? `Deselect the chats in "${g.name}"`
      : `Select all ${plural(g.ids.length, 'chat')} in "${g.name}"`;
    act.onclick = (e) => {
      e.stopPropagation(); // the heading toggles the folder; this button does not
      onSelect();
    };
    el.append(act);
  } else {
    const hint = document.createElement('span');
    hint.className = 'cc-grp-hint';
    hint.textContent = 'Show';
    el.append(hint);
  }
  return el;
}
