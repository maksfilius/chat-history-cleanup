import { isConversationId } from '../types/identifiers.ts';

/**
 * Every ChatGPT DOM assumption lives here. Nothing else may contain a raw selector.
 * Prefer href/aria/data-testid over generated class names.
 */
export const selectors = {
  /** Sidebar nav element; ChatGPT renders history inside it. */
  sidebar: 'nav[aria-label], #history, nav',
  /**
   * Conversation rows. Two shapes, both must be matched:
   *   /c/<uuid>                     — an ordinary chat
   *   /g/g-p-<projectId>/c/<uuid>   — a chat that lives inside a project
   * Missing the second shape hides every project conversation (verified 2026-09-03).
   */
  conversationLink: 'a[href^="/c/"], a[href*="/c/"][href^="/g/g-p-"]',
  /** Scroll container for lazy loading; falls back to the sidebar itself. */
  historyScroller: '#history, nav [class*="overflow-y-auto"]',
  /** Per-row "..." trigger. testid has been stable-ish; keep the aria fallback. */
  rowMenuButton: '[data-testid$="-options"], button[aria-haspopup="menu"]',
  /** Menu items are matched by text at call time, not by class. */
  menuItem: '[role="menuitem"]',
  // --- the open conversation (export reads these only after the user asks for it) ---
  // Two layouts are read. Before 2026-12: one element per message with the role as an attribute.
  // Since then (seen 2026-12-18): a user bubble and an assistant response per turn, in
  // virtualized turns whose content is removed when far off screen.
  /** A user's message. */
  userMessage: '[data-user-message-bubble], [data-message-author-role="user"]',
  /** An assistant's reply. */
  assistantMessage: '[data-chatgpt-assistant-response], [data-message-author-role="assistant"]',
  /** Carries the message id inside a reply, in the newer layout. */
  messageId: '[data-chatgpt-selection-message-id]',
  /** Carries the user message id around the bubble, in the newer layout (space-separated list). */
  messageIds: '[data-chatgpt-search-message-ids]',
  /** Rendered assistant markdown. */
  assistantText: '.markdown, [data-markdown-text-style="assistant-message"]',
  /** A user's message as typed: plain text with its line breaks. */
  userText: '.whitespace-pre-wrap',
  /** One question-and-answer turn; empty while virtualized away. */
  virtualTurn: '[data-virtualized-turn]',
  /** The scrolling transcript. */
  threadScroller: '[data-mcp-app-scroll-host], .thread-scroll-container',
  /** What ChatGPT itself leaves out when a reply is copied: buttons, separators, action bars. */
  notCopied: '[data-markdown-copy="exclude"], [inert]',
  /** Present while a reply is being written (stop button; older class on the reply). */
  streaming: '[data-testid="stop-button"], .result-streaming',
} as const;

/**
 * Conversation ids are UUIDs in the /c/ path, optionally nested under a project:
 *   /c/<uuid>  or  /g/g-p-<projectId>/c/<uuid>
 */
const ID_RE = /^\/(?:g\/(g-p-[A-Za-z0-9_-]+)\/)?c\/([^/]+)\/?$/;

export interface ParsedHref {
  id: string;
  /** Set when the link is a project conversation. */
  projectId: string | null;
}

export function parseConversationHref(href: string | null | undefined): ParsedHref | null {
  if (!href) return null;
  let url: URL;
  try {
    url = new URL(href, 'https://chatgpt.com');
  } catch {
    return null;
  }
  if (url.origin !== 'https://chatgpt.com') return null;
  const m = ID_RE.exec(url.pathname);
  const id = m?.[2].toLowerCase();
  return isConversationId(id) ? { id, projectId: m?.[1] ?? null } : null;
}
