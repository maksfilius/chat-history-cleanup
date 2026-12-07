# Chrome Web Store listing copy

Prepared for the release candidate. The publisher must complete the policy, live-test, privacy
URL, and contact items in `RELEASE_READINESS.md` before submission.

## Positioning (0.3.0)

ChatGPT conversation and history management — find, manage, clean, protect. Brand line:
**Your chats. Your control.** The name moves the brand first and keeps the search terms
("ChatGPT", "History Manager", "Bulk Delete", "Archive"); see `marketing/README.md`.

## Name, summary and detailed description

Single source: `marketing/copy/<lang>.json` → `store`. Generated into `listing-localized.md`
(every language, English first) and into `ext_name` / `ext_description` by
`npm run build:store-listing`.

- Name (61/75): Chat Cleanup — ChatGPT History Manager: Bulk Delete & Archive
- Summary (125/132): Manage your ChatGPT history: search and filter chats, bulk delete or archive, restore archived chats, protect important ones.

Name alternatives considered:

- `Bulk Delete & Archive ChatGPT Chats — Chat Cleanup` (0.2): strongest exact match for
  "bulk delete" searches, but reads as a single-purpose deletion tool and hides the brand.
- `Chat Cleanup — ChatGPT Manager, Bulk Delete & Archive`: "ChatGPT Manager" alone is vaguer
  and reads closer to an official OpenAI product.
- Chosen: brand first, "ChatGPT History Manager" names what is managed, "Bulk Delete & Archive"
  keeps the proven search intent. No ranking change is guaranteed; compare Store impressions
  and installs for the two weeks before and after the release.

## Category

Productivity

## Permission justification

- **storage** — stores the disclosure-consent version, manually protected conversation IDs, and
  unfinished queue state in the current Chrome profile so a safe batch can be recovered.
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
- Five 1280×800 screenshots per language in `docs/store/assets/<lang>/`: overview, search and
  filter, bulk actions (docked in a quiet ChatGPT-like window), Archive manager, protection and
  review. The panel in each is a real capture of the production UI code with fictional chats.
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
- Version `0.2.0` is a local release candidate, not submitted. It renames the listing, updates
  archive transport and error handling, reports archive status as returned by ChatGPT, and
  explains possible delayed list updates without claiming a proven ChatGPT bug. The user
  reports successful archive with variable delay; the complete release sign-off remains open.

## Remaining presentation checks for 0.2.0

- Done locally: refresh the Store and public-site archive screenshots for the current accepted
  request status and prominent delayed-list notice.
- Explain possible delayed sidebar/archive list updates in Store copy. The landing FAQ now
  explains the delay without attributing it to a proven ChatGPT bug.
- Done locally: replace the landing's privacy promise with the accurate scope: no data sent
  to the developer or third parties; requests go to ChatGPT.
- Done locally: check the actual public site in `pages/` at desktop and mobile widths.
  `test:landing` covers the separate interactive harness, not this public marketing page.
