# Release readiness — 0.3.0 release candidate, 2026-12-07

## Decision

**Code status: release candidate on branch `v0.3.0`. Not yet submitted.** Version `0.2.0` is the
live Chrome Web Store version
([listing](https://chromewebstore.google.com/detail/chat-cleanup-%E2%80%94-bulk-archi/ldaeofnbfjlljghcfflkalndgfkdeahi)).

All automated checks below pass. **The real-account regression for 0.3.0 has not been run yet.**
Submission waits for it. Nothing has been uploaded, deployed or merged to `main` (a merge to
`main` deploys the site).

The publisher decided on 2026-09-16 to keep the hardened private-endpoint adapter and accept the
documented OpenAI-terms risk (see below). The listing must not describe the interface as an
official or public OpenAI API.

## What 0.3.0 adds

- Find & select: title search, last-active / date-range / Project / untitled filters, sorting,
  filter chips, **N of M** counts, Invert and Clear in the **…** menu.
- Archive tab (Archive Manager): archived chats with the same search and filters, bulk unarchive
  and permanent delete, resumable unarchive batches, partial-list warning per tab.
- Six packaged locales (`en`, `de`, `ja`, `ko`, `ru`, `zh_TW`) with a manual language choice in
  the **…** menu; launcher renamed **Manage chats**.
- Report a problem by email (nothing attached); a one-time review prompt after the second fully
  successful batch; a "what's new" line.
- Store: new name *ChatGPT Bulk Delete & Archive — Chat Cleanup* and summary in all six languages
  (`ext_name` / `ext_description`), five new screenshots per language, new promo tile.
- Site: six generated homepages with hreflang, `/features/archive-manager/`, new OG images.

Unchanged: queue concurrency (archive/unarchive one at a time, delete at most two), backoff on
`Retry-After`, halt on account-wide rate limits, account binding, one queue across tabs, consent
before history loads, local-only storage.

## Automated results (2026-12-07, macOS, Chrome 158.0.8127.108)

These run on synthetic conversations and a mocked ChatGPT backend. They do **not** prove that
ChatGPT's private endpoints behave the same today on a real account.

| Check | Result |
|---|---|
| `npm run typecheck` | pass |
| `npm test` | 140/140 pass (incl. site/copy/store-limit tests and locale keys, placeholders, plurals) |
| `npm run build` | pass (extension + landing demo) |
| `npm run test:browser` | pass: safety flow (trusted input, exact targets, two delete slots, Stop, Resume, failures, consent, lease) and archive/unarchive flow |
| `npm run test:landing` | pass: landing demo desktop/mobile, network blocked |
| `npm run test:site` | pass: 6 homepages + 4 shared pages at 1440 px and 390 px — no horizontal overflow, all images load, internal links and anchors resolve, language menu, store CTAs, canonical/hreflang, sitemap, accessible names, no placeholders, no external requests |
| Store screenshot composition check | pass for 30 images (5 × 6 languages): text, panel and cards inside the 32 px safe area, no overlaps, no copy overflow, pill and badge on one line |
| `npm audit --omit=optional` | 0 vulnerabilities |
| `git diff --check` | pass |
| `npm run package` | `chat-cleanup.zip`, 104,074 bytes, 13 allowlisted files, reproducible SHA-256 `23bf92f5558441f9a1a3561c622db05fc6a734533f2ee6577b776275769b9f53` |

Visual review (by eye, not automated): all 30 Store screenshots and the hero of the generated
homepages at desktop and mobile.

## Real-account regression — not performed

| Area ([checklist](docs/store/regression-checklist.md)) | Status |
|---|---|
| Clean install, consent, permissions | not run |
| Inventory and rules on a real multi-page history with Projects | not run |
| Find & select | not run |
| Archive tab: list vs. ChatGPT settings, unarchive, delete, resume | not run |
| Languages: six locales, manual choice, ChatGPT-facing labels | not run |
| Archive and delete of disposable chats | not run |
| Recovery, account switch, two tabs, 401/403, 429 | not run |
| Privacy (network, storage keys) and packaging | ZIP contents verified automatically; the rest not run |

Translations had a final AI-assisted localization pass on 2026-12-07 (all six languages, UI and
marketing; see [docs/store/localization-review-0.3.0.md](docs/store/localization-review-0.3.0.md)).
**No native-speaker review** has been done.

## Before submission

1. Run the [regression checklist](docs/store/regression-checklist.md) against the exact ZIP above
   with disposable chats and fill in the sign-off record.
2. Native review of the de/ja/ko/ru/zh-TW Store listing and screenshots, at least a skim.
3. Upload per [docs/store/dashboard-submission.md](docs/store/dashboard-submission.md); confirm the
   SHA-256 first.
4. Merge `v0.3.0` to `main` only when the Store version is approved, because the merge deploys the
   site that already advertises 0.3.0 features.

## Accepted distribution risk

The implementation reads ChatGPT history through undocumented web endpoints. OpenAI's current
terms restrict automatic or programmatic extraction. Competitor research shows both DOM-driven and
private-endpoint extensions in the Chrome Web Store, but Store acceptance is not OpenAI permission.
See [docs/openai-policy-audit.md](docs/openai-policy-audit.md) and
[docs/competitor-implementation-review.md](docs/competitor-implementation-review.md). A ready-to-send
permission request remains in [docs/openai-permission-request.md](docs/openai-permission-request.md).

## Known operational limits

- All ChatGPT endpoints and response shapes are undocumented and can break without notice.
- Project discovery follows the private endpoint's cursor until completion, with cycle and page
  guards because the endpoint is undocumented.
- Result verification downloads a full detail response because no reliable metadata-only endpoint
  has been identified. The user is informed before consent and before each batch.
- Only Chrome has been tested. The manifest declares Chrome 120 as the minimum because the queue
  relies on Web Locks.
- Page-level clickjacking cannot be completely eliminated by a content-script UI. Synthetic events
  are rejected and the Shadow DOM is closed; a future extension-owned popup would provide a
  stronger security boundary.
