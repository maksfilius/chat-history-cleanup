/** What the toolbar popup offers, from what it could find out about the active tab. */
export type PopupState = 'opened' | 'reload' | 'open_chatgpt';

export function popupState(url: string | undefined, panelReached: boolean): PopupState {
  if (panelReached) return 'opened';
  // activeTab shows the clicked tab's address, at the moment of the click only.
  return url && /^https:\/\/chatgpt\.com\//.test(url) ? 'reload' : 'open_chatgpt';
}
