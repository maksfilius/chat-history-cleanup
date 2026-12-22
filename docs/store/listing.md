# Chrome Web Store listing copy

Prepared for the release candidate. The publisher must complete the policy, live-test, privacy
URL, and contact items in `RELEASE_READINESS.md` before submission.

## Positioning (0.3.0)

Lead with what people search for and what competitors charge for: **free bulk delete and bulk
archive for ChatGPT**, with no extra account and no artificial paid limits. The broader
conversation-management story (search, filters, Archive manager, protection) follows in the
summary, screenshots and site. Brand line on the site and promo tile: **Your chats. Your control.**

"No paid limits" means Chat Cleanup puts no quota or paywall on its own actions. It must never
read as "no limits at all": ChatGPT itself can slow very large batches, and every language says
so where the free claim is explained (description, FAQ, resume feature text).

## Name, summary and detailed description

Single source: `marketing/copy/<lang>.json` → `store`. Generated into `listing-localized.md`
(every language, English first) and into `ext_name` / `ext_description` by
`npm run build:store-listing`.

- Name (44/75): ChatGPT Bulk Delete & Archive — Chat Cleanup
- Summary (116/132): Free bulk delete and archive for ChatGPT. Search, filter, restore and manage chats. No extra account or paid limits.

Name history and alternatives:

- `Bulk Delete & Archive ChatGPT Chats — Chat Cleanup` (0.2): exact "bulk delete" match.
- `Chat Cleanup — ChatGPT History Manager: Bulk Delete & Archive` (first 0.3 draft): brand
  first, but the search terms come late and are cut off in narrow result cards.
- Chosen: `ChatGPT Bulk Delete & Archive — Chat Cleanup`. The search intent comes first and stays
  visible when truncated; the brand closes the name. "ChatGPT" is used descriptively, with
  "not affiliated with OpenAI" in the description. No ranking change is guaranteed; compare
  Store impressions and installs for the two weeks before and after the release.
- Localized names keep the same order (intent first, `— Chat Cleanup` last); see
  `listing-localized.md`.

## Category

Productivity

## Permission justification

- **storage** — stores the disclosure-consent version, manually protected conversation IDs,
  unfinished queue state (conversation IDs and titles) and small interface preferences (panel
  language, review request state, first-run tip, last release announced) in the current Chrome profile.
- **activeTab** — when the toolbar icon is clicked, reads that tab's address to open the panel
  on chatgpt.com or show how to open ChatGPT. No script is injected into other websites.
- **Access to chatgpt.com** — injects the panel and sends the user-approved list, archive,
  unarchive, delete, and verification requests to ChatGPT. No other website is accessed.

## Single purpose statement

Chat Cleanup lets a user review and bulk-archive, bulk-unarchive or bulk-delete conversations in
their own ChatGPT history and archive.

## Privacy practices dashboard

Disclose conservatively because Chrome requires disclosure even for local-only processing:

- **Authentication information:** handled in memory to authenticate requests to ChatGPT; not
  collected by or transmitted to the developer.
- **Website content / user-generated content / personal communications:** conversation metadata
  is displayed locally; selected conversation detail responses can contain message content during
  result verification. Message content is not retained or transmitted to the developer.
- **Persistent identifiers:** ChatGPT account/workspace and conversation IDs are used for targeting
  and recovery; protection and unfinished-batch IDs are stored locally.
- **Data sale, advertising, credit, unrelated use:** none.
- **Limited Use certification:** data is used only for the extension's stated cleanup function.

Keep the dashboard answers, this listing, the in-product disclosure, and `PRIVACY.md` identical in
substance.

## Store assets

- 128×128 store icon: `public/icons/icon128.png`.
- Prepared the 440×280 promotional tile in `docs/store/assets/`. Regenerate it with
  `npm run build:store-assets`.
- Five 1280×800 screenshots per language in `docs/store/assets/<lang>/`, in Store order:
  01 free bulk delete & archive (six chats selected, Archive/Delete bar), 02 search and filter,
  03 Archive manager, 04 protection and review, 05 overview (docked in a quiet ChatGPT-like
  window). The render fails if text, panel or cards leave the 32 px safe area or overlap. The panel in each is a real capture of the production UI code with fictional chats.
- Regenerate with `npm run build:marketing` (offline, deterministic); see `marketing/README.md`.
- The 440×280 small promotional tile is ready. A 1400×560 marquee tile is optional.
- Do not show real names, email addresses, private titles, message text, or account identifiers.

## Published listing

- Store URL: `https://chromewebstore.google.com/detail/chat-cleanup-%E2%80%94-bulk-archi/ldaeofnbfjlljghcfflkalndgfkdeahi`.
- Extension ID: `ldaeofnbfjlljghcfflkalndgfkdeahi`.
- Public privacy policy: `https://chatcleanup.com/privacy/`.
- Support email: `chatcleanup.support@gmail.com`.
- Support URL: `https://chatcleanup.com/#faq`; support requests go to the email above.
- Version `0.1.0` was approved and publicly released on 2026-09-28.
- Version `0.2.0` is the live version.
- Version `0.3.0` is a release candidate on branch `v0.3.0`, not submitted. See
  `RELEASE_READINESS.md` for automated results and the open real-account regression.
