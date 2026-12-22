import { lang, setLanguage, t } from '../i18n.ts';
import { popupState } from './decide.ts';

/**
 * Shown only when a click on the icon cannot open the panel directly. It first tries anyway (the
 * content script may have just started), then explains: open ChatGPT, or reload the ChatGPT page.
 */
async function main() {
  setLanguage((await chrome.storage.local.get('language').catch(() => ({})) as { language?: unknown }).language);
  document.documentElement.lang = lang();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const reached = tab?.id !== undefined &&
    await chrome.tabs.sendMessage(tab.id, { type: 'cc-open' }).then(() => true, () => false);
  const state = popupState(tab?.url, reached);
  if (state === 'opened') { window.close(); return; }

  const title = document.getElementById('title')!;
  const body = document.getElementById('body')!;
  const action = document.getElementById('action') as HTMLButtonElement;
  if (state === 'reload') {
    title.textContent = t('popup_reload_title');
    body.textContent = t('popup_reload_body');
    action.textContent = t('popup_reload_action');
    action.onclick = () => { void chrome.tabs.reload(tab!.id!); window.close(); };
  } else {
    title.textContent = t('popup_open_title');
    body.textContent = t('popup_open_body');
    action.textContent = t('popup_open_action');
    action.onclick = () => { void chrome.tabs.create({ url: 'https://chatgpt.com/' }); window.close(); };
  }
  document.body.hidden = false;
}
void main();
