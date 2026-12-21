# Chat Cleanup — Export Core technical prototype (v0.4)

**Date:** 2026-12-17 | **Status:** implementation brief, not implemented  
**Audience:** engineering agent | **Companion:** `04-export-quality-acceptance.md`  
**Suggested repo location:** `docs/export/technical-prototype.md`

## 1. Goal and decision boundaries

Prove that a local-first TypeScript/MV3 export engine can produce reliable, readable documents from conversation data, including long chats and selected messages, without sending conversation content to our servers. Compare PDF rendering approaches before committing to a production architecture. Chat Cleanup remains a conversation manager; export is its first commercial module and the priority new acquisition channel.

This brief supersedes conflicting technical, scope and quota assumptions in `01-export-manager-implementation.md`, `implementation-handoff.md` and `pricing-and-growth.md`. It does not supersede their source-access, privacy or commercial release gates. The companion benchmark is the acceptance contract; do not mark a feature done merely because it generates a file.

### Owner decisions vs proposed defaults

| Status | Decision |
|---|---|
| Fixed | Keep brand, domain, extension ID and current free cleanup/archive capabilities. |
| Fixed | Local-first rendering; no LLM, OpenAI inference API, Python service or remote PDF rendering in the prototype. |
| Fixed | Free: **3 successful PDF exports total**, not per day; no automatic reset. Single Markdown/JSON/TXT remain free. |
| Fixed | Pro Early Adopter: $14.99 one-time, no recurring charge; unlimited product PDF quota and bulk ZIP. Preserve purchased capabilities if new subscription modules appear later. No blanket lifetime-support promise. |
| Fixed | Commercial export and real payment/restore launch together, not gated on 1,000 users. |
| Agreed direction | Whole conversation, individual messages, range and AI-only selection; clean document with basic customization. |
| Proposed | One clean template first; A4/Letter, font size, title/date, page numbers. Chat-style template only if cheap after the baseline passes. |
| Open | PDF engine, permitted live source, exact licensing terms/devices, provider acceptance, optional bulk trial. |

No production deployment, paid transaction, new store listing, live extraction experiment or feature release is authorized by this brief. Earlier schedule: SEO until 6 January inclusive; start the engineering spike from 7 January 2027 unless owner changes it. Read-only research and fixture preparation can be separated from production changes.

## 2. First inspect the repository

Repository previously identified as `maksfilius/chat-history-cleanup`, v0.3.0, MV3, six locales (en, de, ru, ja, ko, zh-TW). Verify actual code and branch before assuming structure. Read project instructions, manifest, background/service worker, content scripts, side panel, selection model, theme/i18n, build and test commands, privacy and OpenAI audit. Record baseline tests and permissions; do not refactor or widen them for this spike.

Use a feature branch or isolated development harness. Provide reproducible commands and keep all new code modular. Prototype UI may be dev-only; mock licenses must never reach the shipping bundle. No production publication or unrelated SEO/design changes.

## 3. Source access: Gate 0 is independent of rendering

The public OpenAI API and Conversations API serve API-created application conversations, not a documented personal ChatGPT history management API. The web app's internal interfaces are not a supported third-party contract. Neither client-side processing nor a user click automatically resolves the platform's restrictions on programmatic extraction.

| Source | Prototype handling | Production condition |
|---|---|---|
| Synthetic JSON fixtures | Primary source, immediately usable | Not a customer data source |
| Official archive downloaded by user | Local file import; inspect real schema with authorized test archive | Confirm coverage and legal/privacy review; do not claim instant live export |
| Explicitly supplied text/HTML | Local fixture or user-supplied content | Scope and formatting limitations stated |
| Current conversation / live page / internal web mechanisms | Interface stub only until permitted approach is established | Separate documented approval/legal assessment; no bypass of access restrictions |

Official archive can take time and may be incomplete; never automate its request or retrieval in the spike. Do not copy session tokens, private endpoints or workarounds from competitor code. Study public open-source rendering modules and licenses, not unauthorized acquisition. Document source coverage: selected branch, long chat, archive, projects, attachments, edited/regenerated alternatives; state known vs unknown. Read current [EU Terms](https://openai.com/policies/eu-terms-of-use/), [official export help](https://help.openai.com/en/articles/7260999-how-do-i-export-my-chatgpt-history-and-data), [Conversations API](https://platform.openai.com/docs/api-reference/conversations), [CWS policies](https://developer.chrome.com/docs/webstore/program-policies/policies) before production; this brief is not legal clearance. Update the existing policy audit, explicitly covering message content. Provider approval is a separate gate.

## 4. Architecture

```text
Permitted source / fixture adapter
  -> normalize + validate + source coverage
  -> canonical Conversation model
  -> Selection Engine (IDs, roles, ranges)
  -> ExportPlan (immutable snapshot + options)
  -> entitlement / quota gate
  -> renderer (PDF / Markdown / JSON / TXT)
  -> output validation + report
  -> local download OR ZIP packaging

MockEntitlementProvider (spike only)
  -> later verified LicenseProvider, isolated from conversation data
```

Keep normalization, selection, renderers and reports pure TypeScript where practical. Browser APIs belong in the adapter, execution host and download layer. Proposed boundaries (adapt to actual repo): `export/domain`, `export/sources`, `export/selection`, `export/renderers`, `export/jobs`, `export/entitlements`, `export/ui`, `export/fixtures`.

### 4.1 Domain contract (illustrative, refine after spike)

```ts
type SourceCoverage = 'complete' | 'partial' | 'unknown';
type Role = 'user' | 'assistant' | 'system' | 'tool' | 'unknown';
type Block =
  | { kind: 'markdown'; text: string }
  | { kind: 'code'; text: string; language?: string }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'math'; latex: string; display: boolean }
  | { kind: 'image'; assetId?: string; alt?: string }
  | { kind: 'unsupported'; originalType: string; description: string };
interface Message {
  id: string; role: Role; createdAt?: string; blocks: Block[];
}
interface Conversation {
  schemaVersion: 1; id: string; platform: string; title: string;
  createdAt?: string; updatedAt?: string; project?: string;
  branchId?: string; messages: Message[]; coverage: SourceCoverage;
  expectedMessageCount?: number; warnings: string[];
}
type Selection =
  | { kind: 'all' }
  | { kind: 'roles'; roles: Role[] }
  | { kind: 'ids'; ids: string[] }
  | { kind: 'range'; fromId: string; toId: string };
```

These are conceptual types, not a requirement to duplicate markdown parsing. Preserve links/citations as typed metadata or structured inline nodes. Preserve unknown source roles and blocks rather than invent content. Default to the selected conversation branch; never concatenate mutually exclusive answers. If branch cannot be inferred, mark unknown and ask for an explicit source/branch selection rather than silently merging. Never expose private/hidden fields, hidden reasoning, credentials or unsupported internal data. Missing timestamps remain absent. Completeness distinguishes source coverage, selected content and renderer output; the number parsed is not proof of total source completeness.

### 4.2 Selection logic

- Side panel selection is conversation IDs (including archive if available); inside one conversation selection is message IDs. Do not confuse these levels.
- Preserve source order regardless of click order; deduplicate IDs; inclusive range, support reversed endpoints; stale or missing IDs cause explicit error/warning, never silently change scope. Disable export for empty selection.
- Snapshot the selected IDs and source revision at confirmation. If the source changes, invalidate preview and request confirmation rather than silently export a newer revision.
- Default entire available conversation; role filter AI responses only (user prompts only is optional inexpensive extension); checkboxes, select all, clear, range. No need for text editing.
- Arbitrary highlighted text inside a message is P1: Selection/Range API on authorized user-visible content, with clear formatting limitations. Do not implement as part of spike.
- Selection applies to all formats; format changes keep selection. Preview must reflect exactly the same plan as output. Never change or delete original messages.

## 5. PDF technology comparison

Use one common fixture suite and layout spec, not three different product UIs. Start with browser print as a baseline (owner has already tried it, completeness not yet documented), then compare a programmatic local renderer. Timebox the third candidate only if the first two do not satisfy requirements.

| Candidate | Method | Why test / key limitation |
|---|---|---|
| A — HTML + print CSS | Isolated local document page; semantic HTML, bundled fonts, @media print, @page, user print dialog | Excellent baseline and familiar CSS; cannot reliably observe Save as PDF success/cancel or obtain PDF bytes in ordinary print flow. No unattended multi-PDF ZIP. |
| B — pdfmake or equivalent structured local PDF library | Canonical blocks -> document definition -> PDF bytes/Blob | Programmatic download, text search, batch/quota control; layout conversion, fonts, math and complex tables require work. |
| C — jsPDF text/vector + selective graphics | Text/vector PDF and isolated rasterization only for complex blocks if needed | Direct bytes; manual pagination/layout costs; full-page canvas screenshots not acceptable. |

Do not use `chrome.debugger` for the initial prototype; permission burden is disproportionate unless a separate owner-approved review shows necessity. Headless Chromium/Puppeteer/Playwright on a server is a comparison concept, not a candidate under local-first constraints. Playwright may be used for local QA only, not as the production browser extension runtime.

Candidate A can be a free/manual Print Preview baseline even if it wins visual fidelity. It cannot alone satisfy paid direct-download ZIP and reliable quota requirements. Prefer the simplest programmatic local engine that passes the benchmark; don't pick by library popularity. Compare package/font sizes, dependency licenses, MV3 CSP, memory, performance, text extraction and supported graphics. Pin exact versions. Fonts must be redistributable; no CDN font requests. Analyze [pdfmake](https://pdfmake.github.io/docs/), [jsPDF](https://github.com/parallax/jsPDF), [pinguarmy exporter](https://github.com/pinguarmy/ai-chat-exporter) at recorded revisions; verify licenses and do not assume MIT covers bundled fonts/dependencies. No copying without review.

## 6. Document and format requirements

P0 PDF: clean, readable, white background, title, explicit user/assistant labels, headings, lists, quotes, selectable/searchable text, meaningful code indentation, wide-table handling, working safe hyperlinks, A4/Letter, font size 10–14 (default 11), title/date toggle, page numbers toggle. Avoid clipping or giant whitespace; split long code blocks/tables with clear continuation. Use bundled fonts for EN/DE/RU/JA/KO/zh-TW (test actual glyphs). Basic math must preserve source text/LaTeX; render math visually when candidate can do so reliably. If visual math, images, charts, interactive citations, Canvas or attachments unsupported, preserve meaningful text/alt/source and emit visible markers plus report. Do not mark omitted content complete. No fake citations or timestamps. Do not print ChatGPT navigation, controls, ads or hidden data.

P0 options: one clean template; no editor, theme chooser or custom branding necessary. Preview shows selected content and settings; label it content preview if not real paginated output. Actual page preview P1 unless cheap. Chat Style P1; advanced typography, dark PDF, custom colors/logo and interactive TOC later. No quality degradation for Free. Basic customization remains available in the three free PDF exports.

| Format | Contract |
|---|---|
| Markdown | Portable UTF-8, role labels, headings, fenced code (choose safe fence length), tables, lists, links, LaTeX source, warning markers. |
| JSON | Versioned schema, selected branch/IDs, role/order, available metadata, warnings and content blocks. Not native ChatGPT restore format. |
| TXT | Readable UTF-8 plain text, role labels, code indentation, table fallback, URLs and explicit missing blocks. |
| PDF | Searchable text, readable layout and settings; no screenshot-only document. |
| ZIP | Container of separate selected chat files in chosen format + manifest; not an extra text format. |

## 7. UX: demonstrate both entry points without live access

1. Existing side panel: Archive / Export / Delete (or Unarchive / Export / Delete in archive). Mock list fixtures; use real design tokens where available; maintain destructive action separation. Bulk export acts only on reviewed selection, never all results by accident.
2. In-chat prototype: isolated mock conversation with Export entry point and Quick Export (default entire chat), or Customize (checkboxes/range/AI only). No need to open side panel for one chat. Live UI integration depends on Gate 0 and repo inspection.
3. Export dialog: format, count, scope, options, remaining PDF trial, local-processing notice, preview, export action. No selection loss on format change or upgrade.
4. Job status: preparing / rendering / validating / ready / downloading / completed / partial / failed / cancelled. User-readable report and actionable retry; avoid falsely claiming full source coverage.
5. Never export and delete in a single action; backup-before-delete is later and must have separate reviewed confirmation.

## 8. Bulk jobs and validation

Create a stable job ID and immutable plan. Process sequentially initially (bounded concurrency only after measurements). Use a cancellable renderer/worker or cooperative cancellation in chunks; keep long work outside MV3 service worker lifetime assumptions. Decide worker vs extension page after testing DOM needs. Service worker owns coordination, not fragile in-memory long render state. If interrupted, mark incomplete; do not claim success. Release temporary buffers and object URLs. For large batches, enforce measured resource safeguards with explicit errors; Pro unlimited means no commercial count quota, not infinite device resources.

Sanitize filenames and disambiguate duplicate titles; prevent ZIP traversal/reserved names and cap lengths. Manifest lists requested IDs (local only), selected/exported/failed counts, per-chat filename/status/warnings, schema version and format. No session credentials. Validate ZIP entries against manifest, check rendered bytes, report explicit partial output; retry only failed items without duplicating successful files. Distinguish intentional selection from omissions. No auto-delete, no mutation.

## 9. Trial and entitlement prototype (not real payments)

| Free | Export Pro Early Adopter |
|---|---|
| 3 successful PDF conversation exports total; no daily reset | No paid PDF count cap |
| Single Markdown/JSON/TXT unlimited | Bulk ZIP and all Free features |
| Selection and baseline PDF settings | Same fidelity; later modules not promised |
| Existing Cleanup/Archive unchanged | One-time $14.99; subscription modules possible later |

No bulk free trial in default spike; earlier analyst's 10-chat trial remains an optional owner decision. No user account in Free; local quota per installation/profile, reset on reinstall/storage clearing is accepted at this stage. No fingerprinting, hidden identifiers or server tracking to police the trial.

**Quota transaction:** a successful single-chat PDF output counts as one even if selected messages only. A preview, failed/partial render, cancelled download before confirmed success, non-PDF output or failed handoff does not count. A valid document with disclosed intentional exclusions/unsupported rich blocks accepted by the user is distinct from a failed render. Re-download same already-completed job does not count twice; new export job counts again. Reserve slot atomically before render; commit once when a validated file has completed browser download if observable, otherwise clearly record a chosen measurable handoff boundary and seek approval. Do not claim disk success without evidence. If completion cannot be observed, block production quota flow until semantics approved. Browser print dialog alone cannot reliably observe save/cancel; never debit it based only on `afterprint` or click. Use centralized serialized quota operations, persistent reservation/job ledger, idempotency, recovery after interruption, no double decrement across tabs. Show 3/2/1/0 remaining and clear '3 free PDF exports total' before action. At zero show Pro; MD/JSON/TXT and cleanup remain usable. Test with mock Free/Pro only.

Future interface: `getEntitlements()`, `reserveExport(jobId)`, `commitExport(jobId)`, `releaseExport(jobId)`, `restorePurchase()`. Version feature grants independently of plan labels, preserve legacy purchased features. Real provider (Creem candidate, Paddle fallback) requires acceptance, legal terms and verification; no provider secret embedded in extension. Plan for refund/revocation, device activation/recovery, offline grace and provider shutdown; do not implement real payments here. No chat data to provider.

## 10. Privacy and security

All prototype fixtures synthetic or explicitly authorized local files. No telemetry, remote render, external font/media fetch, chat content in logs, session credentials, new broad host permissions or remotely hosted executable code. Treat input HTML/Markdown/ZIP as untrusted: sanitize scripts, event handlers, SVG/HTML, unsafe links, path traversal and oversized archives; render data with safe APIs; avoid external fetches. Keep only necessary local state, not permanent content copies. Inspect outbound requests during fixture-only export, including preview and image handling. No extension installs on owner's real account for competitor testing; separate test profile and owner approval; source-access restrictions still apply.

## 11. Execution plan (proposed 5–6-hour weekly budget)

| Phase | Deliverable / exit |
|---|---|
| S0 (1–2h) | Repo audit, source-access ADR draft, fixture schema + first fixtures; no live integration. |
| S1 (4–6h) | Browser-print baseline + one local programmatic candidate on F1/F2/F4/F6. Record failures; no UI polishing. |
| S2 (4–6h) | Extend winner or compare fallback, F3/F5/F7/F8; prove direct download and searchable PDF. |
| S3 (4–6h) | Selection engine, MD/JSON/TXT, minimal mock UI, 5-chat ZIP, cancellation and reporting. |
| S4 (3–5h) | Mock entitlement/three-export trial tests; complete benchmark, ADR, risk and production backlog. |

Timeboxes are planning suggestions, not estimates of guaranteed completion. Stop early if source gate blocks live work; rendering on fixtures may proceed independently. If local PDF quality fails, report trade-offs and seek owner decision, not a silent server fallback. Keep full release engineering separate. Run existing baseline and new tests before handoff.

## 12. Deliverables and stop point

- Runnable local prototype and fixture generator, no live acquisition or real payment dependencies.
- Sample PDF/MD/JSON/TXT/ZIP outputs, screenshots, reproducible commands, test logs and environment manifest.
- Completed `04-export-quality-acceptance.md` result tables (or separate report), with NOT RUN for unexecuted tests; measured times, file sizes, failures, coverage and network evidence.
- ADR: selected renderer, alternatives, licenses, package impact, direct-download/quota viability, approved/unapproved sources, open risks.
- Small production backlog with dependencies and effort estimates; no feature creep (DOCX, backup automation, folders, cloud, other AI platforms out of spike).

**Exit decision:** GO for renderer only if quality gates pass; GO for live production only after documented source approval and successful end-to-end testing. Commercial launch also requires provider acceptance, licensing, consumer/privacy/store compliance and a real purchase/restore flow. Stop at prototype handoff and request owner decision. No release without approval.
