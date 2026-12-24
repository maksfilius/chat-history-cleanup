# Chat Cleanup

A free Chrome extension for managing a large ChatGPT conversation history: search, filter,
bulk delete, bulk archive and restore chats, locally and safely.

> Clean hundreds of old ChatGPT chats safely in minutes.

[Install Chat Cleanup from the Chrome Web Store](https://chromewebstore.google.com/detail/chat-cleanup-%E2%80%94-bulk-archi/ldaeofnbfjlljghcfflkalndgfkdeahi)

## Release status

Version `0.2.0` is published in the Chrome Web Store. Version `0.3.0` is a release candidate on
the `v0.3.0` branch: automated checks pass, the real-account regression is still open. Ongoing
compatibility depends on ChatGPT's undocumented web endpoints. See
[RELEASE_READINESS.md](RELEASE_READINESS.md).

The extension uses undocumented ChatGPT web endpoints. They can change without notice, and the
current OpenAI terms restrict automatic or programmatic extraction. The publisher decided to keep
this integration for initial market validation and accept the documented distribution risk. Do
not describe it as an official or public OpenAI API. See the concrete
[code-to-policy audit](docs/openai-policy-audit.md), [competitor review](docs/competitor-implementation-review.md),
and prepared [permission request](docs/openai-permission-request.md).

## What 0.3.0 does

- Loads the complete flat history and conversations inside Projects.
- Selects conversations manually, by range, all at once, or with deterministic age presets:
  30, 90, 180, or 365 days. An untitled rule is also available.
- Searches titles and filters by last-active dates or Project; sorts by date or title. Bulk
  selection and Invert act only on the chats shown, and the counter names selected chats that a
  filter hides.
- Archive tab: lists archived chats (Project chats included) with the same search and filters,
  and can unarchive them or delete them permanently. If ChatGPT returns only part of a list, the
  panel says so instead of presenting it as complete.
- UI in English, German, Spanish, French, Japanese, Korean, Brazilian Portuguese, Russian, Turkish
  and Traditional Chinese
  (`public/_locales/`). The panel follows Chrome's language unless one is chosen in its **…** menu.
- **…** menu: report a problem by email (nothing is attached) and choose the panel language.
- Protects pinned chats, Project chats, manually protected chats, and records whose protection
  metadata is unknown from rule-based and global bulk selection.
- Shows the exact titles in a review dialog before archive or permanent deletion.
- Requires explicit confirmation for every batch; deletion is never automatic.
- Archives and unarchives one chat at a time and deletes at most two at a time.
- Verifies each result, respects `Retry-After`, stops on account-wide rate limits, and reports
  every failure.
- Persists unfinished work locally and reconciles an uncertain write by reading its outcome
  before it can be sent again.
- Binds a reviewed batch to the ChatGPT account/workspace that created it and allows only one
  destructive queue across open ChatGPT tabs.

## Privacy and scope

There is no backend, extension account, analytics, advertising, cloud sync, or third-party data
transfer. The extension runs only on `https://chatgpt.com/*`, sends authenticated requests only
to ChatGPT, and stores settings, protected chat IDs and unfinished batches (chat IDs and titles) in
`chrome.storage.local`.

Before reading history, the extension presents an in-product data disclosure and requires an
affirmative choice. Result verification downloads ChatGPT's full conversation detail response,
which can contain messages, but only checks the conversation identity and archive state. Message
content is not analyzed, retained, or sent to the developer. See [PRIVACY.md](PRIVACY.md).

## Build and verify

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run test:browser
npm run test:landing
npm run test:site
npm run package
```

`npm run package` creates `chat-cleanup.zip` from a clean allowlisted `dist/`: `manifest.json`,
`content.js`, and the four icon files. It prints the archive SHA-256.

`npm run test:site` renders the generated site in `pages/` (ten homepages and the shared pages)
at desktop and mobile widths and writes previews to `marketing/.previews/`. Store screenshots,
the promo tile, localized listings and homepages are generated from `marketing/copy/<lang>.json`
with `npm run build:marketing`; see [marketing/README.md](marketing/README.md).

For manual testing, load `dist/` from `chrome://extensions` and follow
[docs/store/regression-checklist.md](docs/store/regression-checklist.md).

## Architecture

All ChatGPT-specific assumptions live behind the adapter in `src/chatgpt/`. The injected UI does
not contain endpoint or selector logic. Start with [docs/chatgpt-integration.md](docs/chatgpt-integration.md)
before changing discovery, actions, or verification.

The scope stays narrow: no accounts, backend, payments, AI scoring, summaries, folders, prompt
library, cloud sync, multi-provider support, or mobile app.
