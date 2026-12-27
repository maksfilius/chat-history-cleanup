# Manual release regression checklist

Run this against the exact ZIP candidate with a disposable ChatGPT account or disposable chats.
Record Chrome version, ChatGPT account type, date, ZIP SHA-256, and observed results.

## Clean install and disclosure

- [ ] `npm ci`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:browser`,
      `npm run test:landing`, `npm run test:site` and `npm run package` pass from a clean checkout;
      the printed SHA-256 matches the one recorded in `docs/store/dashboard-submission.md`.
- [ ] `dist/` loads from `chrome://extensions` without manifest or console errors.
- [ ] On first open, no history loads before the data-access disclosure is accepted.
- [ ] Close/Escape declines access; **Allow and continue** loads history and is remembered after
      reload.
- [ ] The manifest requests only `storage` and `activeTab` (no install warning; it only lets the
      toolbar icon read the address of the tab it was clicked on) and runs only on
      `https://chatgpt.com/*`. No `host_permissions`, `tabs`, `scripting` or other permission.

## Inventory and rules

- [ ] Count includes flat history and conversations inside every Project.
- [ ] Multi-page history (>28 chats) reaches the correct total without duplicates or omissions.
- [ ] Pinned, Project, and unknown-metadata chats show the correct protection badges.
- [ ] Last-active 30/90/180/365 shows only chats at or beyond the threshold with known dates; it
      never changes the selection.
- [ ] Untitled only shows only conversations with an empty title.
- [ ] The header checkbox skips protected chats and reports the skipped count.
- [ ] If the reported total changes while paging but the final short page yields the current full
      list, no false partial-list warning appears.
- [ ] If the final loaded ID count is still below ChatGPT's reported total, or a Project cannot be
      read, the panel names the gap; unavailable chats are absent from selection while filters and
      exact-ID actions remain usable for safely loaded rows.
- [ ] A Project list with more than one cursor page is read to `cursor: null` without duplicates.

## Find & select (0.3.0)

- [ ] Search matches title substrings regardless of case; × clears it. Typing in search never
      moves focus to the ChatGPT composer.
- [ ] Filters: a Last-active date range includes both chosen days; chats without a date never
      match. Project = "Not in a project" excludes chats with unknown membership.
- [ ] Sorting by title and by date changes only the order, never the selection.
- [ ] The filters icon shows a dot while an age, date, Project or Untitled filter is set; each
      active filter shows a chip whose × removes only it; empty date fields show no locale mask.
- [ ] While filtered, the list header reads **N of M**; the header checkbox selects only shown
      unprotected chats, shows mixed state for a partial selection, and the bar shows how many
      selected chats are not shown.
- [ ] **…** menu: Invert works on shown chats only and never adds protected chats; Clear selection
      empties it. Arrow keys move in the menu; Escape closes it and focus returns to **…**.
- [ ] Escape closes the topmost layer: menu, then filters panel, then the panel.
- [ ] The action bar appears only while something is selected.
- [ ] The panel follows ChatGPT's light and dark theme, including switching while open.
- [ ] No horizontal scrolling at 360, 768 and 1440 px wide; below 600 px the panel fills the screen.
- [ ] No-match state offers Reset filters; reset restores the full list and keeps the selection.
- [ ] Group headers open with Enter/Space; focus stays on the header.
- [ ] The header **…** menu's Report a problem and the failure-report link open a new email to
      support; nothing about the batch is attached.
- [ ] The header **…** menu switches the panel language (and back to Chrome language); the choice
      survives a page reload and is not offered while a batch is running.

## Archive (0.3.0)

- [ ] The Archive tab lists exactly ChatGPT's archived chats (compare the count with Settings → Data
      controls → Archived chats), Project chats included and grouped; no "archived" badge inside it.
- [ ] Switching tabs clears the selection and filters; a partial-list warning belongs to its tab.
- [ ] Arrow keys move between tabs; tabs are hidden during a batch report.
- [ ] Unarchive: the dialog lists the exact chats, is not red, and after reload the chats are in the
      history and gone from the archive. Record IDs and timestamps; restore nothing twice.
- [ ] Delete from the Archive tab uses the permanent-deletion dialog and verifies `conversation_deleted`.
- [ ] An interrupted unarchive batch offers "Resume unarchiving" after reload, in the same account only.

## Languages (0.3.0)

Packaged locales: `en`, `de`, `es`, `fr`, `ja`, `ko`, `pt_BR`, `ru`, `tr`, `zh_TW`. Run these once per locale (switching with
the **…** menu is enough; repeat the first item with Chrome's UI language for at least one non-English
locale).

- [ ] With no language chosen, the panel follows Chrome's UI language; an unsupported Chrome
      language falls back to English.
- [ ] **…** → language lists all ten languages plus "Chrome language"; the choice applies at once,
      survives a reload, and "Chrome language" removes it.
- [ ] Launcher (`Manage chats` / `Chats verwalten` / `チャット管理` / `채팅 관리` / `Управление чатами` /
      `管理對話`), tabs, filters, sort menu, counters, dialogs, progress, failure report and the
      consent screen show no English leftovers, raw message keys or `$1` placeholders.
- [ ] Plural counts read correctly for 1, 2, 5 and 21 (Russian forms especially).
- [ ] No label is clipped or overflows at 360 px and 1440 px; German and Russian buttons fit.
- [ ] Relative ages (`2d`, `4 Mon.`, `3 мес`, `4か月`, …) and dates use the chosen language.
- [ ] Project and "Not in a project" names in the filter come from ChatGPT unchanged.
- [ ] The language choice is not offered while a batch is running.

## Selection and review

- [ ] Individual, Shift-range, Clear, Select all, and Project-group selection behave as labelled.
- [ ] Shift-range spans only visible rows and skips protected rows.
- [ ] Manually protecting a selected chat removes it from the selection and survives reload.
- [ ] A protection added in a second ChatGPT tab appears in the first tab and cannot be lost to a
      simultaneous toggle.
- [ ] Archive and Delete dialogs list every exact title and the exact count; long lists scroll.
- [ ] Hand-picked protected chats are identified as an override.
- [ ] Cancel, Escape, and closing the panel perform no action and retain recovery state.

## Archive and delete

- [ ] Archive explicitly selected disposable chats with the exact candidate ZIP; record their IDs
      and timestamps. Reload the page and reopen cleanup: those IDs must stay out of active history.
- [ ] Check the same IDs in ChatGPT settings → Archived chats and restore them. Record how long
      listing updates take; a disappearing DOM row or detail=true alone is not the release gate.
- [ ] Switch workspace between archive review and dispatch: no PATCH goes to the new workspace.
- [ ] Delete disposable chats; deletion requires the permanent-action confirmation and the chats
      are actually gone.
- [ ] The verification disclosure is visible before both actions.
- [ ] Progress, Stop, failures, partial completion, full completion, and Back to list report exact
      counts; no failure is silently skipped.
- [ ] Reduced-motion preference removes completion animation.

## Recovery, account, and concurrency

- [ ] Stop with two delete requests in flight: they finish, no new target starts, and untouched
      targets remain queued.
- [ ] Reload and Resume: completed targets are not repeated; an uncertain dispatched target is
      read before any possible write.
- [ ] Not now keeps the recovery record. **Discard saved batch** removes only the local record.
- [ ] Open two ChatGPT tabs and start cleanup in both: only one tab acquires the queue; the other
      reports that cleanup is already running.
- [ ] Switch ChatGPT account/workspace after review: the batch refuses to start. A saved batch is
      not offered in a different account.
- [ ] Sign out or produce a 401/403: the batch halts and keeps resumable state.
- [ ] Produce a 429 with `Retry-After`: the batch pauses without walking through every target.
- [ ] Reload the extension while a ChatGPT tab remains open: the orphaned panel disables actions
      and asks for a page reload.

## Privacy and packaging

- [ ] DevTools Network shows extension requests only to HTTPS `chatgpt.com`; no analytics, beacon,
      remote code, developer server, or third-party request appears.
- [ ] `chrome.storage.local` contains only these keys: `privacyConsentVersion`, `protectedChats`
      (IDs), `activeBatch` (schema, account ID, kind, start time, chat IDs, titles, per-chat state,
      attempts, errors) while a batch is unfinished, `batchLease` while a queue runs,
      `reviewRequest` (shows, last shown, Store page opened; an old `feedback` record is migrated
      and removed), `newsSeen` (last release announced), `firstTip` (first-run tip closed) and
      `language` (only when a language was chosen by hand). It never contains the bearer token or messages.
- [ ] Full detail response message content is not logged, rendered, or persisted.
- [ ] `unzip -Z1 chat-cleanup.zip` lists exactly manifest, `_locales/{de,en,es,fr,ja,ko,pt_BR,ru,tr,zh_TW}/messages.json`,
      content bundle, MAIN pageBridge bundle, background worker, popup page and script, and four icons.
- [ ] Screenshot assets use disposable titles and contain no account email, real message content,
      or other personal information.

## Toolbar icon, first-run tip, review request (0.3.1)

- [ ] Toolbar icon on chatgpt.com opens the panel; a second click adds no second panel.
- [ ] Toolbar icon on another site offers "Open ChatGPT"; on a ChatGPT tab opened before
      install/update it asks for one reload, and after it the icon opens the panel.
- [ ] Launcher sits level with ChatGPT's message box.
- [ ] Clean install: after consent the tip shows once; "Got it" hides it for good.
- [ ] Update from 0.3.0 (with consent): no tip; review card after the next finished operation.
- [ ] Review card after a finished archive/unarchive/delete only; "Maybe later" hides it until
      the next finished operation at least 14 days later (two cards at most);
      "Leave a review" opens the Store reviews in a new tab; menu item does the same.
- [ ] A failed or partial list load shows "Try again", which reloads the list in place.
- [ ] Saved unfinished batch + failed first load: "Try again" loads the list and then offers Resume.
- [ ] With an unfinished batch kept ("Not now"), starting a new batch is refused with the kept
      notice; the saved record is unchanged until Resume or Discard. Same when another tab saves
      (stops) a batch while this tab's confirmation is open.
- [ ] No review card after Stop, after a cancelled review, or when every chat failed; a partial
      success (some done, some failed) may show it.
- [ ] Two ChatGPT tabs: a finished operation in each shows the card at most once in total
      within 14 days.
- [ ] "Leave a review" from the menu before any card stops automatic cards for good.
- [ ] Two tabs, one saved batch: Resume or Discard in tab A after tab B discarded, finished or
      replaced it sends nothing, deletes nothing and says the batch changed in another tab; a
      replacement is offered again for a fresh decision. Discard is refused while a batch runs.

## Sign-off record

- Tester/date:
- Chrome version / OS / Chrome UI language:
- Panel languages checked:
- ChatGPT plan/account type:
- ZIP SHA-256:
- Flat chats / Project chats / Projects tested:
- Archive result:
- Delete result:
- Stop/Resume result:
- Two-tab/account-switch result:
- Console/network observations:
- Release decision:
