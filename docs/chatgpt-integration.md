# ChatGPT Integration Notes

## 2026-12-05 — Archive listing spike (read-only, live account)

Read-only probe on the publisher's logged-in account; no write was sent and no title or message
content was recorded, only counts, flags and field names.

```text
GET /backend-api/conversations?offset&limit=28&order=updated&is_archived=true
```

- Same response shape as the history listing: `{ items, total, limit, offset }`, same item fields
  (`mapping` and `snippet` are null). Every item has `is_archived: true`. `VERIFIED`
- 96 archived conversations over four pages (28/28/28/12); all IDs unique, pages disjoint. `VERIFIED`
- `total` is **not a count**: while more pages exist it reads `offset + items + 1` (29, 57, 85),
  and only the final short page reports the true number (96). The history listing behaves the same
  (limit 3 → total 4). The short page remains the only end marker, as `readListing` already does.
- Project chats **are** included (`gizmo_id: g-p-…`), unlike the history listing, so the archive
  needs no per-project reads; Projects are fetched only for folder names.
- Pin fields are present and null (`is_starred: null`, `pinned_time: null`) → read as not pinned.

Implementation: `listArchived()` reuses the history pager with `is_archived=true` and drops any
item not flagged archived. `unarchive` is the archive write with `{ "is_archived": false }`, sent
through the same MAIN-world bridge (reversible, so exposing it to page scripts adds no risk) and
confirmed only by the detail endpoint reporting `is_archived: false`. Deleting an archived chat
uses the existing isolated-world delete (earlier spike: archived → deleted → `conversation_deleted`).

**Still to verify live before release (needs the publisher's go-ahead and disposable chats):**
unarchive of an archived disposable chat through the exact ZIP, its detail confirmation, history
visibility after reload, and deleting an archived disposable chat from the Archive tab.

## 2026-09-08 — deletion throughput investigation

The user reports more than 90 seconds for 22 deletions (over 4 seconds per chat).
Code inspection shows no delay on the successful path: every chat waits for a PATCH and
then a detail GET before the next chat starts. With the token already cached, that is
44 sequential requests. Network/server latency is a plausible explanation, not a live
measurement of this batch; retries could also contribute.

Use at most two in-flight conversations for deletion; archive stays sequential. Each
conversation still requires its own confirmed detail result. Serialize and await queue
snapshots so concurrent operations cannot overwrite newer recovery state. Stop prevents
further dispatch after pending storage writes, and waits for already-sent work to settle.
In the two-conversation mode, the first 429 stops new work across the whole batch, avoiding
two independent rate-limit retry loops. Resume reconciles already-dispatched work by reading.

This changes scheduling only: endpoints, authentication and verification evidence stay the
same. The existing sequential mode remains available in the queue. Two-way throughput and
the live rate-limit threshold are unmeasured; synthetic timing can establish overlap, not
promise a real-account speedup. No live account is used for these changes.

Synthetic benchmark: 22 chats, a 25 ms delay per PATCH and GET, 22 writes + 22 checks in
both modes. Sequential: 1,144 ms; two slots: 571 ms (2.00×). Chrome 152 with synthetic
fetch/storage and blocked networking confirms two distinct in-flight IDs, Stop, persistence,
reopen ownership and Resume without repeating completed targets. Live throughput remains
to be measured by the user.

## 2026-09-05 audit correction — current build is release-blocked

The historical observations below are not current contract guarantees. The actual panel uses
the API exclusively. There is no automatic DOM fallback; DOM archive/delete are now disabled
because menu ownership and confirmation cannot be verified. Release developer globals were removed.

The audit reproduced unsafe replay after interrupted writes, unawaited persistence, multiple
controllers sharing a queue key, malformed restored operation kinds, unknown pin metadata being
selected, and page-generated UI authorization. See `PRE_RELEASE_AUDIT.md` for evidence and status.
Documentation saying an idempotent server operation means a request is never repeated is incorrect.

Bounded guards now require canonical conversation UUIDs, project-shaped IDs and encoded cursors;
requests use the fixed HTTPS ChatGPT origin, no redirects, no cache and no page referrer. PATCH must
return `success: true`. A detail response is accepted only if its `conversation_id` equals the
requested UUID and `is_archived` is boolean. **This exact detail identity field must be verified
on a disposable live account before release.** If absent or changed, the guard returns a permanent
verification error and the queue must not retry that write. No fallback to an unnamed response is
permitted. These are conservative validation requirements, not new live endpoint observations.

Null pin signals remain unknown. Only explicit `is_starred: false` together with `pinned_time: null`
is treated as unpinned. If current ChatGPT returns null for all ordinary chats, broad selection
will skip them: there is no reliable negative pin signal yet. Individual selection stays possible.
Missing/unrecognized project membership also remains unknown and protected.

`verify()` downloads and parses **full conversation detail, including message content**. It does
not persist or analyze the messages, but this violates a literal metadata-only access claim and
needs a researched alternative or informed opt-in before release. The cached token is kept in
memory and transmitted back to ChatGPT; account/workspace binding remains unresolved. No live
account was accessed as part of this audit.

The reproduction instructions at the end describe the old spike UI, not the current build.

Status: **Milestone 0 complete. Findings below were VERIFIED live on 2026-09-03** against a
logged-in Plus account (8 conversations, 5 archived, 1 project chat, German UI) by executing
the spike's probes in the page context of `https://chatgpt.com`.

Confidence tags:

- `VERIFIED` — observed live on 2026-09-03.
- `PARTIAL` — endpoint/field exists and behaves, but the test account had no instance of the
  case (e.g. no pinned chat), so the positive path is unconfirmed.
- `UNKNOWN` — not measurable on this account.

## Where the assumptions live

- `src/chatgpt/selectors.ts` — every DOM assumption.
- `src/chatgpt/api.ts` — every endpoint/payload assumption.

Both are consumed only through `ConversationAdapter` (`src/types/conversation.ts`).

## Conversation discovery

### A. DOM route — usable for selection UI, NOT for inventory

- Rows are `a[href^="/c/<uuid>"]` inside `#history`. `VERIFIED`
- `#history` exists as a stable id. `VERIFIED`
- **Do not match nav by `aria-label` text**: the labels are localized (observed
  `"Seitenleiste"`, `"Chatverlauf"` on a German UI). Selector matching must stay
  language-independent. `VERIFIED`
- **Project conversations use a second URL shape**: `/g/g-p-<projectId>/c/<uuid>`, not
  `/c/<uuid>`. Matching only `/c/` made every conversation inside a project invisible to the
  DOM adapter. Both shapes are now matched and parsed. `VERIFIED 2026-09-03`
- **Pinning a chat moves it out of `#history`** into the "Angeheftet"/Pinned section.
  `listDomConversations()` queries document-wide rather than inside `#history`, so it still
  finds pinned chats — but anything scoped to `#history` (such as the lazy-load scroller) will
  silently miss them. `VERIFIED`
- The DOM held 7 of the account's 8 conversations. The missing one was the project chat,
  which is not rendered in flat history. **The DOM is a subset of the truth.** `VERIFIED`
- The DOM does not react to API-driven changes: after deleting a conversation, its sidebar
  row was still present. Our UI must remove rows itself. `VERIFIED`

### B. Internal endpoint route — the real source of truth

```text
GET   /api/auth/session                                      -> { accessToken, account: { id } }
GET   /backend-api/conversations?offset&limit&order=updated  -> { items, total, limit, offset }
GET   /backend-api/conversation/<id>                         -> detail (includes full mapping)
PATCH /backend-api/conversation/<id>                         -> { is_archived } | { is_visible }
```

Auth: a same-origin `credentials: 'include'` fetch to `/api/auth/session` returns the session
`accessToken` and active account/workspace ID. Both are cached in page memory, never logged, and
the token is never persisted. Every private call sends the bearer token and
`ChatGPT-Account-ID`; a reviewed/persisted batch is bound to that account ID. No background service
worker is needed. The account response shape is covered synthetically and still needs a current
live-account recheck.

**Two traps, both confirmed live — this is the most important finding in this document:**

1. A cookie-only request to the list endpoint returns **HTTP 200 with a silently partial
   result** (6 of 8 conversations) instead of an error. A cleanup tool that reads a partial
   inventory and then acts on "everything old" is exactly the bug that loses user data.
2. A cookie-only request to the detail endpoint returns **404**, which is indistinguishable
   from "conversation gone" unless you know to look.

Both are avoided by one rule, enforced in `api.ts`: **every `/backend-api` call sends the
Authorization and account headers.** Requests reject redirects, time out after 20 seconds, and
carry no referrer.

Paging: `offset`/`limit` with a reported `total`; offset 0 and offset 3 at limit 3 returned
disjoint pages (overlap 0). `VERIFIED`. The maximum accepted `limit` is `UNKNOWN` (the account
is too small to probe a cap); keep the web app's own value of 28.

Cost: the list endpoint averaged **~1.2 s per call** over 15 sequential calls. A 700-chat
inventory is ~25 pages ≈ 30 s. Budget for it in the UI. `VERIFIED`

## Metadata availability

Real field list of `items[0]`, verified 2026-09-03:

```text
id, title, create_time, update_time, latest_assistant_turn_created_at, pinned_time, mapping,
current_node, conversation_template_id, gizmo_id, is_archived, is_starred, is_temporary_chat,
is_do_not_remember, memory_scope, context_scopes, context_scopes_v2, workspace_id,
async_status, safe_urls, blocked_urls, conversation_origin, is_automation_conversation,
snippet, summary_metadata, sugar_item_id, sugar_item_visible
```

| Field | Verdict | Note |
|---|---|---|
| `id` | RELIABLE `VERIFIED` | UUID, identical in DOM and API |
| `title` | RELIABLE `VERIFIED` | non-empty on all 8; untitled rule unproven |
| `createdAt` / `updatedAt` | RELIABLE `VERIFIED` | ISO-8601 with `Z`; every age filter rests on `update_time` |
| `archived` | Release regression pending | Detail is used for immediate confirmation; listing may lag. Durable archive must be checked after reload — see Archive |
| `projectId` | RELIABLE `VERIFIED` | `gizmo_id` prefixed `g-p-` = project. A plain `g-` gizmo is a custom GPT, **not** a project — do not protect on `gizmo_id != null` alone |
| `isTemporary` | `PARTIAL` | `is_temporary_chat` present and `false` on all 8; positive case unseen |
| `isPinned` | RELIABLE `VERIFIED` | a pinned chat carries **both** `pinned_time` (ISO) and `is_starred: true`; unpinned chats have the fields present with `null`. Field presence proves the server reported the state, so mapping yields `false`; missing fields yield `undefined` and fail safe |
| `messageCount` | UNAVAILABLE for v1 `VERIFIED` | `mapping`/`snippet`/`current_node` are all `null` in the listing. The detail endpoint does return it (110 nodes on a test chat) — but that is 1 request per conversation **and it returns full message content**, which violates the metadata-only privacy posture. Do not build the short-chat filter on it. |

Fail-safe rule encoded in `mapApiItem`: unknown stays `undefined`, never `false`.

## Actions

### Archive — delayed visibility confirmed for observed chats (2026-10-02)

**Live batch update, 2026-10-03:** the extension successfully archived 28 chats. Processing
took several minutes and the chats stayed visible in the sidebar for a further few minutes
before the list updated. This is evidence for successful eventual archival in that batch and
for meaningful list latency; it does not define a maximum propagation time. The completion UI
therefore reports accepted archive requests and prominently tells the user to wait before
repeating an action.

**Latest user correction:** the chats reported as failing through native Archive eventually
reached the archive after a delay. Their permanent failure is therefore not established.
Exact latency was not measured. Inventory HTTP 429 is a separate observation; its causal role
in the delay remains unknown. This observation does not validate every previous extension
batch or the current ZIP. Assess write acknowledgement and eventual list visibility separately;
do not repeat writes solely because a listing has not updated immediately.

**Reported symptom:** success and a vanished sidebar row, followed by the chat returning after
reload. A 200 response and `detail.is_archived=true` were observed even in failing cases.
Neither hiding a DOM row nor a single endpoint response independently proves durable archival.

The current implementation sends `PATCH /backend-api/conversation/<id>` with
`{"is_archived":true}` through a `MAIN` content script. The previous investigation reported
that this worked where isolated-world requests did not. That is an observation to reproduce,
not proof of a particular Chrome Origin/fetch-metadata difference or a server-side cause.
Chrome documents that content-script requests are made on behalf of the web origin:
https://developer.chrome.com/docs/extensions/develop/concepts/network-requests

**Competitor package inspected on 2026-10-02:** Store ID
`daipnaolfenpglcjgjkgeaandppiabgn`, version 5.2.2, downloaded from Google's update service for
static inspection only. Its manifest installs `src/pageBridge.js` in MAIN at document_start.
The bridge captures page fetch, obtains `/api/auth/session`, sends the bearer token plus
`chatgpt-account-id`, and retries once after a 401. Archive uses the same PATCH endpoint/body.
This verifies its implementation, not why its server results differ. No competitor code is
installed, executed or included in this repository.

Our bridge now carries the reviewed account ID, compares it to the freshly read session,
includes `ChatGPT-Account-ID`, and requires the response body to contain `success === true`.
It aborts requests before the caller's timeout, propagates Retry-After, and refreshes once on
401 with another account check. Only archive is exposed; delete remains isolated. Tokens stay
inside their own execution world and never travel in postMessage.

The bridge is visible to page scripts; same-window/origin checks are not authentication against
ChatGPT's own scripts. The API boundary rejects malformed replies and uses unique request IDs.

**Immediate confirmation:** the queue reads the exact conversation detail and checks identity
and `is_archived`. It does not poll archive listings in the action loop: previous observations
showed listing lag beyond 33 seconds. This immediate check is a provisional API contract, not
proof that the reported false-success bug is fixed for real accounts. The UI reports what ChatGPT returned and says list updates may be delayed, without asserting
a proven cause or guaranteed delay. Archive no longer prunes sidebar DOM rows artificially.

**Regression gates:**

- Browser tests must actually load bridge in MAIN and caller in ISOLATED. The old browser test
  evaluated both in ISOLATED, so it could not validate this boundary.
- Synthetic backend state must survive destroying/recreating the page: an archived test ID
  must be absent from active history and present in archived history afterwards.
- Changed accounts, malformed 200 bodies, timeouts and rate limits must not become success.
- Live test on explicitly selected disposable chats using the exact release ZIP: archive,
  reload, reopen history, check ChatGPT's Archived chats, and restore the same test IDs.
  Record timestamps and actual state. If endpoints disagree, record it as unresolved rather
  than guessing that a delay, account header or execution world explains it.

Earlier notes alternated between “native archive is broken,” “listing never lags,” and
“detail can never confirm.” Those incompatible diagnoses were not controlled proofs and are
superseded by this section. Do not reintroduce listing polling or replace transport based on
those historical conclusions alone.

### Delete `VERIFIED`

A newer route exists and is in use elsewhere: `DELETE /backend-api/conversation/id/<id>`, seen in
a competing extension on 2026-10-02. Ours still uses the PATCH below, which works from the
isolated world — unlike archiving. Worth remembering if that ever stops being true.


```text
UI route:            row "…" menu -> Delete -> confirm dialog
Request:             PATCH /backend-api/conversation/<id>  { "is_visible": false }
Response:            200 { "success": true }
Success signal:      GET detail -> 404 { detail: { code: "conversation_deleted" } }
Failure signal:      404 { detail: { code: "conversation_not_found" } } = id was never valid
Fallback:            domAdapter.remove() + confirm-dialog click (dialog click NOT implemented)
```

**The two 404 codes are different and Milestone 5 depends on it:** `conversation_deleted`
means our own destructive action already landed (mark done, never replay after a reload),
while `conversation_not_found` means the id was never valid (a real error). Encoded in
`verify()` as `state: 'deleted' | 'missing'`.

### Verification must not use the listing `VERIFIED`

The listing index lags writes badly. Measured: after an unarchive, the listing still reported
the conversation as archived ~1 minute later; after a subsequent archive, the listing showed
the *previous* operation's state and had not caught up 4 s later. The detail endpoint was
correct immediately every time.

Reconfirmed during the Milestone 2 live test, minutes apart on the same conversation: the
listing returned `is_archived: false` while the detail endpoint returned `true` for a
conversation the queue had just archived successfully.

Consequence: **confirm every queued action with the detail endpoint, never by re-listing.**
A queue that re-lists to check its work will read stale state and retry completed destructive
operations. `verify()` is written this way.

### Rate limiting `VERIFIED — the limit is real and reachable`

15 sequential list calls: no 429. **No rate-limit headers are exposed at all** (responses carry
only `x-build`, `x-content-type-options`, `x-oai-is-update`, `x-oai-request-id`), so a limit can
only be detected by catching a 429 — there is no budget to read in advance.

**The limit is per endpoint `VERIFIED 2026-10-01`.** With the conversations endpoint out of
budget, `/api/auth/session` and the project sidebar both answered 200 while
`/backend-api/conversations` rejected the first request of a sequence. So a 429 there says
nothing about the account as a whole, and retrying it hard only spends more of the budget that
is already gone: it gets one retry, everything else transient gets three.

**The limit also reacts to bursts `VERIFIED 2026-10-01`.** On a limited
account, three list pages requested at once all returned 429 while a single request before and
after them returned 200. Loading the inventory is such a burst — a page per 28 chats, the
project list, then a query per project — so `listAll` retries a transient rejection with
backoff (`retryRead`). Before that, one rejected page threw the whole load away and the panel
told the user to wait minutes, when half a second was enough.

**Sustained use across a development session also trips it.** ChatGPT showed the account:

> "Du stellst zu viele Anfragen in kurzer Zeit. Der Zugriff auf deine Unterhaltungen wurde
> vorübergehend eingeschränkt, um deine Daten zu schützen."

That message restricted the user's access to their **own conversation list in ChatGPT's own
UI**, not just ours. It cleared on its own within minutes. This is the single most important
operational constraint on the product: our traffic can lock the user out of their own history.

Request cost per conversation, before the fix:

```text
PATCH  = /api/auth/session + /backend-api/conversation/<id>   = 2 requests
verify = /api/auth/session + /backend-api/conversation/<id>   = 2 requests
                                                        total = 4 per conversation
```

A 700-conversation cleanup was therefore ~2 800 requests. **Caching the session token halves
that to 2**, and the token is valid for the whole session, so there was never a reason to
re-fetch it per call.

Design consequences, all implemented:

- the session token is cached in memory and only re-fetched on a 401;
- a 429 that survives the retry ladder **halts the entire batch** rather than failing each
  remaining conversation in turn — a rate limit is a property of the account, not of one
  conversation;
- the halted batch stays persisted and resumable, so waiting a few minutes costs nothing;
- `x-oai-request-id` is worth surfacing in failure reports.

Still unknown: the actual threshold (requests per minute/hour). It was reached over a long
session of mixed probing and batches, not from a single measured burst.

### Pinned chats stay in the cleanup candidate set `VERIFIED`

Pinning does **not** remove a conversation from the default listing — the pinned chat was still
returned among the 8. So a broad age rule will happily select it, and Milestone 4's protection
is the only thing standing between a pinned chat and a bulk delete. It has to be a hard filter,
not a UI hint.

### Conversations inside projects need a second endpoint `VERIFIED — RESOLVED 2026-09-03`

The flat `/backend-api/conversations` listing does **not** return conversations that live inside
a project. Found by watching what the project page itself requests, rather than by guessing:

```text
GET /backend-api/gizmos/snorlax/sidebar?owned_only=true&conversations_per_gizmo=N&limit=<=50
    -> { items: [ { gizmo: { gizmo: { id: "g-p-...", display: { name } } } } ], cursor }
GET /backend-api/gizmos/<gizmoId>/conversations?cursor=0&limit=28
    -> { items: [ <same item shape as the flat listing> ], cursor }
```

"snorlax" is ChatGPT's internal name for projects. Notes:

- project conversations page by **cursor**, not by `offset`; `cursor: null` ends the walk;
- `conversations_per_gizmo=0` is rejected with 422 — it must be >= 1, so we pass 1 and ignore
  the inlined conversations, paging them properly instead;
- `limit` on the sidebar endpoint is capped at 50 (422 above that, with a helpful message);
- items carry the same fields as the flat listing, including `gizmo_id`, so they map through
  `mapApiItem` unchanged and come out protected as "in a project".

**Measured impact on the verification account:**

```text
flat listing            7 conversations
project A                7
project B               17
project C                2   (these 2 ALSO appear in the flat listing)
------------------------------------------------
unique total           31        the panel had been showing 7
```

**24 of 31 conversations — 77% of the account — were invisible to the product.**

Consistent with the data, though inferred from only three projects: the two projects whose
conversations are missing from the flat listing are the **pinned** ones (sidebar section
"Angeheftet"), while the unpinned project's conversations appear in both. That matches the
original user report ("chats in the Angeheftet folder do not show at all").

`listAll()` now reads the flat listing and every project, dedupes by id, and marks the
inventory incomplete — naming the projects it could not read — if any project fetch fails.
The Project sidebar itself is cursor-paginated; `listProjects()` follows every cursor to `null`
and ignores valid non-project gizmos returned by the shared route.

## Risks

1. **Undocumented endpoints.** `/backend-api/*` can change without notice. The adapter boundary
   limits the replacement surface, but the DOM adapter is not a complete destructive fallback.
2. **Silent partial reads** (see traps above) remain a high-severity correctness problem. The
   adapter compares loaded IDs with the reported total and surfaces every detected gap. A gap can
   omit candidates but cannot retarget an action: filters operate only on validated records and
   archive/delete still use the exact stable IDs shown in review. Conflicting protection metadata
   is excluded rather than guessed.
3. **Terms/policy.** Current OpenAI consumer terms for both Europe and other regions prohibit
   automatically or programmatically extracting data or Output. This implementation reads history
   through private endpoints, so written permission or qualified review is required before public
   distribution. Stopping on 429 avoids rate-limit circumvention but does not resolve the extraction
   clause. See `RELEASE_READINESS.md`.
4. **Temporary-chat detection unproven.** `is_temporary_chat` was `false` on every conversation;
   the positive case is still unseen, so that protection must fail safe. Pinned detection is
   now verified.
5. **Project conversations need their own endpoint** (resolved above). The lesson generalises:
   the flat listing is not the account. Any future "where did that chat go" report should start
   by diffing the sidebar against the inventory.
6. **DOM fallback is partial:** `domAdapter.remove()` opens the menu but does not click the
   confirmation dialog.
7. **Optimistic ids.** A newly created chat's URL is `/c/WEB:<uuid>` until the server assigns
   the real id. `conversationIdFromHref` rejects it by design (regression-tested) — PATCHing it
   would 404.

## Recommendation for the MVP adapter strategy

**API-first release candidate, with a replaceable adapter boundary:**

- **Discovery + metadata: API only.** The DOM cannot supply `update_time`, `is_archived` or a
  total, and it was missing a conversation outright. Every cleanup filter needs age.
- **Actions: API,** sequential, verified through the detail endpoint, with `dom.ts` kept as a
  drop-in fallback behind the same interface.
- **DOM: sidebar reconciliation only.** It is not a complete archive/delete fallback today.

Switching cost if the API breaks: implement two methods in `dom.ts`.

## Reproducing this

1. `npm install && npm run build`
2. `chrome://extensions` → Developer mode → Load unpacked → select `dist/`
3. Open `https://chatgpt.com`; the "Chat Cleanup — spike" panel appears bottom-right.
4. Read-only: **Scan DOM**, **Probe API**, **Probe paging**, **Scroll+count**.
5. Actions: create a disposable chat, paste its id (from the URL, after it stops being
   `WEB:…`) into the panel, then **Archive one** → **Verify** → **Delete one…**.

The panel acts on exactly one id at a time and cannot run a batch — deliberate for the spike.

### What the live run actually did

Created one throwaway conversation, archived it, unarchived it, archived it again, deleted it,
and confirmed removal. No pre-existing conversation was read, modified, archived or deleted;
the account started and ended at 8 conversations. No message content was collected — only the
metadata field names and flags recorded above.

## Open conversation DOM (dev Export, 2026-12-17) — `UNVERIFIED on a live account`

The dev build's Export reads the open chat from the rendered page only after the user clicks
Export. There is no API request and no token. Selectors live in `src/chatgpt/selectors.ts`; the
reader is `src/chatgpt/openChat.ts`.

| What | Assumed markup | If it is missing |
|---|---|---|
| Open chat id | `/c/<uuid>` or `/g/g-p-…/c/<uuid>` in the address | "Open this chat" offer |
| Message | `[data-message-author-role]` (`user` or `assistant`), id in `data-message-id` | "No messages can be read" |
| Assistant text | `.markdown` (rendered markdown, converted back) | the visible text becomes a `page element` marker |
| User text | `.whitespace-pre-wrap` (plain text, kept verbatim) | same |
| Code | `pre code.language-x`, or CodeMirror `.cm-line` | the code's text is still read |
| Math | KaTeX `annotation[encoding="application/x-tex"]` | the rendered text |
| Streaming | `[data-testid="stop-button"]` or `.result-streaming` | export may catch a half-written reply. The plan is re-read before saving, so a later change is still noticed |
| Images | `<img>` from chatgpt.com's own origin, copied via canvas | marker |

Checked only on a synthetic page (`spike/export/live-fixture.mjs`). Confirm on a real chat
through the manual test in `docs/06-export-live-dev.md` before relying on it.

### Update 2026-12-18: the layout changed (owner's structural probe, no content)

On the owner's account none of `[data-message-author-role]`, `article` or `.markdown` exist. The
probe collected only tags, classes and attribute names. It found:

| What | Markup |
|---|---|
| Turn | `[data-virtualized-turn]` with `style="height:…;contain:size;overflow-y:clip"`, containing `[data-turn-key]` and one question with its answer. **Virtualized:** a turn's content is removed when it is far from the screen |
| User message | `[data-user-message-bubble]` → `.whitespace-pre-wrap`; id in an ancestor's `data-chatgpt-search-message-ids` |
| Assistant reply | `[data-chatgpt-assistant-response]` (also `data-final-response`) → `[data-response-body]` → `[data-chatgpt-selection-message-id]` → `[data-markdown-text-style="assistant-message"]` → `div[data-markdown-copy="contents"]` |
| Role label | `h4.sr-only[data-conversation-role]` (screen-reader only) |
| Left out by ChatGPT's own copy | `[data-markdown-copy="exclude"]`: action buttons, the date separator |
| Collapsed parts | `[data-open="false"][inert][aria-hidden]` |
| Scroller | `[data-mcp-app-scroll-host]`, `.thread-scroll-container` |

The reader supports both layouts. When some turns are empty, Export (on the user's click) scrolls
the same chat top to bottom, collects each turn once, and restores the scroll position. Turns
that never render become a marker in the file. The markup inside a reply (lists, code, tables,
math) has not been probed yet; unknown containers fall back to text.

### Update 2026-12-18 (2): older messages load at the top

The owner reports that ChatGPT adds older messages only when the chat is scrolled to its top. On
the user's Export click, the reader keeps the chat at its top until nothing new has arrived for
3 s, with a cap of 5 minutes. The requests for older messages are ChatGPT's own, the same ones a
user's scrolling triggers. The reader then reads every turn top to bottom and restores the
position, measured from the bottom. If the cap is reached, the file starts with the marker "ChatGPT
did not finish loading the older messages…". Each export therefore takes at least about 3 s on
chatgpt.com.

### Update 2026-12-18 (3): a sliding window

The owner found the end of long chats missing after export, both in the file and in the tab
(Ctrl+A). The likely cause: ChatGPT keeps a window of turns, so loading older turns at the top
drops the newest at the bottom. The reader now does this:

1. Waits at the top.
2. Reads downwards step by step, waiting until the turns on screen have rendered.
3. At the bottom, waits for newer turns. The check compares turn keys as well as height, because a
   window can add and drop at once. If anything changes, it goes back to reading step by step.
4. Puts a reader who was at the newest message back there.

Markers in the file report:

- older messages that did not finish loading;
- newer messages that did not finish loading;
- turns that stayed empty on screen.

The fixture simulates a 50-turn window over 100 turns.

### Update 2026-12-18 (4): the next batch needs a new scroll event

After older turns arrive, the chat stays at its very top, and setting `scrollTop = 0` again fires
no scroll event. So ChatGPT loaded one batch per read: the owner got a full file only on the
second read. At each end, the reader now steps away by up to 400 px and comes back on every tick.
The fixture reproduces this (`overflow-anchor:none`, no position fix after a prepend). Before the
fix 40 of 100 turns were read; after it, all 100. The progress shows "Step 1 of 2" (loading older
parts) and "Step 2 of 2" (reading from the top), each with counts and the seconds left to wait.

### Update 2026-12-18 (5): speed, scroll jumps, blurred images

Owner feedback: reading was slow, the scrollbar jumped, and an image came out blurred.

- **Time.** Each image on screen waited a full 3 s, because a "drawn larger than it is" test
  flagged real small images. An image now counts as settled when it has loaded and its address
  has not changed for 0.5 s; a preview swapped for the full image restarts that wait. Pauses use
  timers rather than animation frames, which stop in a background tab. The end-of-chat wait is
  2 s. Measured on the fixture (100 turns, 420 px viewport, 10 images): 61 s before, 24 s after.
- **Jumps.** The step away from each end is 40 px; it grows to 400 px only when ChatGPT has not
  reacted for 1 s.
- **Images.** The blurred preview ChatGPT shows first could be copied. Now:
  - images on screen are waited for as above;
  - a turn seen again with larger images replaces its first copy;
  - each image is encoded once per element and address, instead of on every step;
  - SVG images are rasterized at 2–4× their size;
  - the 60 MB total cap is applied once the chat is finished.

  The fixture shows a 6 px preview that becomes a 48 px image; all 10 images are exported at full
  size.
- **Lost batches.** New turns arriving during a step at the bottom were skipped over: 24 of 100
  were lost while making this faster. The reader now checks for new turns before every movement,
  and compares which turns exist rather than how they are drawn.

### Update 2026-12-18 (6): "Duplicate message id"

After a long read, the owner got "Duplicate message id". The same message had been taken twice.
Most likely ChatGPT gives a redrawn turn a new `data-turn-key`; the reader collected turns by key.
The function that should have made ids unique had a bug: it checked against a set that was filled
only after the checks. Now each message id is kept once, at its first place, with the copy whose
images are fuller. The fixture now gives every redrawn turn a new key, and the check asserts that
each of the 100 turns is in the PDF exactly once.

### Update 2026-12-18 (7): transparent images from a dark chat

A chart came out with near-white labels. Most likely it was drawn for ChatGPT's dark theme: light
text on a transparent background, which disappears on a white page. When an image is copied, it is
now first put on the colour it was shown on: the first ancestor with a visible background. Opaque
images are unchanged. The fixture uses a fully transparent white image on a dark (#212121) thread;
the check asserts that the copied pixel is #212121 and opaque.

### Update 2026-12-18 (8): 120 of 125

The owner got 120 of 125 messages; which ones were missing is not known. Two paths could drop a
message silently, and both now leave a visible trace.

- **Messages with nothing readable were filtered out.** This covers embedded apps (an iframe), a
  canvas, video or audio, and an inline SVG chart, because SVG was skipped as decoration. Now:
  - iframe, canvas, video, audio, embed and object, and SVGs of at least 64×64 px, become markers,
    with their title or aria-label;
  - a visible message (taller than 24 px) with nothing readable becomes a marker.
- **Collapsed replies.** `[inert]` / `aria-hidden` / `data-markdown-copy="exclude"` (earlier drafts
  or intermediate steps) are still left out, but they are now counted in the read report: "Left out:
  N replies ChatGPT keeps collapsed and hidden".

The fixture adds an iframe widget reply and a 200×120 SVG chart; both appear as markers in place.
The report counts exactly 100 hidden drafts.

### Update 2026-12-18 (9): one step per turn

The owner's report for 62 turns: 520 steps, 93 s in all (older 31 s, images 20 s, scrolling 38 s).
Stepping by 80 % of the screen through long answers made many steps inside the same turn. A turn
is read whole as soon as it is drawn. So after each read the reader jumps past the last turn on
screen that has just been read, never past one it has not read. The fixture now has turns 4000 px
tall; all 100 turns are read in order in 57 steps.

### Update 2026-12-18 (10): the wrong scroll area

On the same 125-message chat, a read reported 6 messages, 1 step and 4 s of loading older messages.
The reader had found its scroll area with `document.querySelector('[data-mcp-app-scroll-host],
.thread-scroll-container')`. That returns the first match in the page, which may be an embedded
app's own scroll host. Inside it nothing loads, and the read "ends" at once. Now the scroll area is
the nearest scrolling ancestor of a message; the selector is only a fallback. The fixture puts a
decoy scroll host before the thread; the test failed with the old lookup.

The jump past read turns from (9) no longer skips a turn cut by the bottom edge. It stops before
that turn's next image below the edge, which may still be a preview, and it is capped at three
screens. The fixture result is 100 turns in 69 steps, with all images at full size.

### Update 2026-12-18 (11): (9) and (10) reverted on the owner's evidence

With (9) and (10) in place, the owner's 125-message chat gave 6 messages and then, after a reload,
50 messages. The fixture passed every time, so it does not reproduce this page. Both changes are
reverted to the stepping that read 123 messages on the real page: 80 % of the screen per step.
One part of (10) is kept, as the narrowest form: the scroll area is the
`[data-mcp-app-scroll-host], .thread-scroll-container` that contains the messages (`closest`). It
is no longer the first match in the page, and no longer the nearest scrolling ancestor. Speed is
back to the earlier level. A faster way to step needs evidence from the real DOM first.

### Update 2026-12-18 (12): most turns are not in a [data-virtualized-turn]

The owner's probe, scrolled to the top of a 125-message chat, found **one** `[data-virtualized-turn]`
on the page (scroll height 59 090 px). The reader had taken it to be one per turn. As a result:

- Messages outside one had no turn. They were deduplicated by id only, and their fallback ids are
  positional (`message:role:i`). Different messages collided and were dropped, a different set
  each run: 6, 37, 50, 124 of 125.
- The window state (count plus first and last `[data-virtualized-turn]`) hardly changed. The
  "nothing new" waits at the top and bottom depended on luck.

Now:

- The turn is the nearest `[data-turn-key]` around a message.
- A message outside any turn is kept in reading order. It counts as a copy only when both its id
  and its text match another message.
- The window state is the list that holds the turns: the message ancestor inside the scroller with
  the most children. It is measured by its child count and its first and last child, which are
  stable across redraws.
- The check before saving compares messages by content, not by id.

The fixture puts only every 20th turn in a `[data-virtualized-turn]` and gives every 4th question
no ids. The old reader got 155 of 201 there; the new one gets all 201 in order.

### Update 2026-12-18 (13): older turns stopped coming at the top

After (12), the owner got 58 of 125. Details: "top: 6 changes, last after 7 s" (the good run had 25
changes, the last after 28 s). The likely cause: ChatGPT loads older turns when a mark at the top
comes into view, with a margin, as an IntersectionObserver would. The reader stepped only 400 px
away, which does not take the mark out of view, so nothing more was asked for. It is not proven
on the real page.

- **Fixture.** Older turns now load through an IntersectionObserver with a 600 px top margin. The
  reader stopped at 121 of 201.
- **Fix.** After 1 s with nothing new, every other try goes three screens (at least 2000 px) away
  and back. This applies at both ends.
- **Also.** A turn redrawn under a new key was appended at the end. Now a turn whose messages match
  one already read takes that turn's place.

Result: 201 of 201, in order, on two runs.

### Update 2026-12-18 (14): back to the edge detection that read whole chats

The owner got 29 of 125 after (13), and 58 after (12). The good runs (123 to 127 of 127) used two
things: a window state of the `[data-virtualized-turn]` count plus the first and last of them, and
400 px nudges. The list-based state from (12) and the far nudges from (13) both made the top load
fewer batches (25 → 6 → 2). Both are reverted. The window state is the proven one plus
`scrollHeight`, so more things count as "something arrived". This can only make the read wait
longer; it cannot stop early. The quiet period at the top is 6 s, and 4 s at the bottom.

The message-collection fixes from (12) and (13) stay: the turn from the nearest `[data-turn-key]`,
messages outside a turn kept in order and deduplicated by id and text, and a re-keyed turn matched
by content. The fixture's IntersectionObserver model from (13) was not observed on the real page
and is removed. Rule from here on: a change to edge detection needs evidence from the real page,
not only the fixture.

### Update 2026-12-21: images from other sites

A recipe chat exported "[Image not included: Creamy Beef & Pasta … | Instacart]". Most likely the
picture comes from another site. The browser lets a page show such an image but not read its
pixels: the canvas is "tainted", and `toDataURL` throws. This is not proven on the real page. Such
an image stays a marker, now followed by "[Open the image](<address>)" when the address is http(s).
The fixture adds an image from `images.shop.test` to the rich chat; the PDF has the marker and the
link in place. Copying the picture itself would need the extension to download it again from that
site, with a host permission. That is not done without the owner's decision.
