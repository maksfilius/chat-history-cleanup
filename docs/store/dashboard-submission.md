# Chrome Web Store dashboard submission

Use this checklist for version `0.3.1`. Keep these answers consistent with `listing.md` and
`PRIVACY.md`.

## 1. Package

- Open the existing published item `ldaeofnbfjlljghcfflkalndgfkdeahi`. On Package, choose
  **Upload New Package** and upload `chat-cleanup.zip`. Do not create a second Store item.
- Confirm name: `ChatGPT Bulk Delete & Archive — Chat Cleanup` (unchanged since 0.3.0).
- Confirm version: `0.3.1`.
- Confirm the package declares only `storage`, `activeTab` (new in 0.3.1, no install warning)
  and `https://chatgpt.com/*`, plus the toolbar `action` popup and a `background` service worker.
  Add the `activeTab` justification below on the Privacy practices tab before submitting.
- The package contains `_locales` for en, de, es, fr, ja, ko, pt_BR, ru, tr and zh_TW; the dashboard then offers
  those languages for localized listings.

Expected SHA-256 of the final 0.3.1 build (ten locales, 203,128 bytes, built 2026-12-24 from the
commit that recorded this line; any later source change changes it):

```text
6e9d872268bfe22c4910ae6a55dcbbc8eb79bfc835c931957e8036c2792448c3
```

## 2. Store listing

New in 0.3.1: localized listings for es, pt_BR, fr and tr (description and five screenshots each).
The existing six listings keep their name, description and screenshots. AI-translated; no
native-speaker review yet.

- Primary language: `English`.
- Category: `Productivity`.
- Detailed description: copy the `## en` description from `listing-localized.md`.
- Localized listings (de, es, fr, ja, ko, pt_BR, ru, tr, zh_TW): description from the matching section of
  `listing-localized.md`. Name and summary come from the package's `_locales` automatically.
  Upload that language's own screenshots from `docs/store/assets/<lang>/` (zh_TW → `zh-tw/`, pt_BR → `pt-br/`).
- Store icon, if the dashboard asks for it: `public/icons/icon128.png`.
- Screenshots, in order:
  1. `docs/store/assets/en/01-bulk-delete-and-archive-1280x800.png`
  2. `docs/store/assets/en/02-search-and-filter-1280x800.png`
  3. `docs/store/assets/en/03-archive-manager-1280x800.png`
  4. `docs/store/assets/en/04-protection-and-review-1280x800.png`
  5. `docs/store/assets/en/05-overview-1280x800.png`
  Remove the three 0.2 screenshots from the listing.
- Small promo tile: `docs/store/assets/promo-tile-440x280.png`.
- Promo video: leave empty.
- Marquee promo tile: leave empty.
- Official URL: leave empty until the publisher controls a verified product domain.
- Homepage URL: `https://chatcleanup.com/` (deploy the updated `pages/` first).
- Support URL: `https://chatcleanup.com/#faq` (support itself goes to the contact email).
- Contact email: `chatcleanup.support@gmail.com`.
- Mature content: `No` / unchecked.

The short description comes from the package (`ext_description` in `_locales`):

```text
Free bulk delete and archive for ChatGPT. Search, filter, restore and manage chats. No extra account or paid limits.
```

## 3. Privacy practices

### Single purpose

```text
Chat Cleanup lets a user review and bulk-archive, bulk-unarchive or bulk-delete conversations in their own ChatGPT history and archive.
```

### Permission justifications

`storage`:

```text
Stores the disclosure-consent version, manually protected conversation IDs, unfinished queue state (conversation IDs and titles) and small interface preferences (chosen panel language, review request state, first-run tip, last release announced) in the current Chrome profile, so a safe batch can be recovered after a reload.
```

`activeTab`:

```text
When the user clicks the toolbar icon, reads the address of that one tab to decide whether to open the Chat Cleanup panel there (chatgpt.com) or show how to open ChatGPT. No script is injected and no other website is read or changed.
```

Host access / `https://chatgpt.com/*`:

```text
Runs the Chat Cleanup panel on chatgpt.com and sends user-approved list, archive, unarchive, delete, and verification requests only to ChatGPT. The extension does not access any other website.
```

### Remote code

Select:

```text
No, I am not using remote code.
```

All executable code is included in the extension package. Requests to ChatGPT exchange data and
do not download or execute code.

### Data types

Select these categories, using the closest current dashboard labels:

- Personally identifiable information — ChatGPT account/workspace identifiers and conversation
  identifiers are handled to bind actions to the correct account and conversation.
- Authentication information — the existing ChatGPT session token/cookies are handled in memory
  to authenticate requests back to ChatGPT.
- Personal communications — a selected conversation's detail response can contain messages during
  result verification.
- Website content — conversation titles, dates, state, Project membership, and selected detail
  responses are processed locally.

Do not select financial information, health information, location, web history, or user activity:
the extension does not intentionally collect those categories. Conversation content is disclosed
under personal communications and website content; it is not classified, logged, or retained.

### Data-use certifications

Confirm every dashboard statement covering these facts:

- data is not sold or transferred to third parties outside approved use cases;
- data is not used or transferred for purposes unrelated to the extension's single purpose;
- data is not used or transferred for creditworthiness or lending;
- data is not used for personalized advertising, if that certification is shown;
- handling complies with the Chrome Web Store User Data Policy and Limited Use requirements.

Privacy policy URL:

```text
https://chatcleanup.com/privacy/
```

## 4. Distribution

- In-app purchases / paid functionality: `No`.
- Visibility: `Public`.
- Regions: `All regions`.

Use deferred publishing in the final submission dialog by disabling automatic publishing after
approval. This permits one final listing check after review and before the public release. An
approved staged submission must be published within 30 days.

## 5. Test instructions

No test credentials are supplied. Paste:

```text
Prerequisite: Sign in to https://chatgpt.com/ with a reviewer-owned ChatGPT account that has at least two disposable conversations. Chat Cleanup has no separate account, backend, payment, or credentials.

1. Open https://chatgpt.com/ and click the Manage chats button in the lower-right corner, or the Chat Cleanup toolbar icon. On another website the icon offers to open ChatGPT.
2. Review the data-access disclosure and click Allow and continue.
3. Select conversations manually or with the list checkbox; the filters panel narrows the list by age, date, Project or untitled chats.
4. Click Archive, review the exact titles and count, and confirm. Progress and the completion report remain visible. The report attributes archive confirmation to ChatGPT; its sidebar and Archived chats list may update later. Wait for the lists to update before repeating the action.
5. To test deletion, select a disposable conversation, click Delete, review the permanent-action confirmation, and confirm.
6. To test recovery, begin a batch with several disposable conversations, click Stop, reload the page, reopen Chat Cleanup, and choose Resume.
7. To test the Archive tab, switch to Archive, select an archived disposable conversation, click Unarchive and confirm; it returns to the history. Delete is also available there.

Pinned conversations, conversations inside Projects, manually protected conversations, and conversations with unknown protection metadata are excluded from automatic selection. A reviewer can still select a protected conversation explicitly; the confirmation identifies the override.

The extension communicates only with https://chatgpt.com/ using the reviewer's existing signed-in session. It has no developer-operated server or analytics.
```

## 6. Submission

- Save each tab and resolve every validation marker.
- Re-open Store listing, Privacy practices, Distribution, and Test instructions once before
  submission.
- Click **Submit for Review**.
- In the confirmation dialog, turn off automatic publishing to stage the approved release.
- Save the item ID and the review-status URL in the release notes.
