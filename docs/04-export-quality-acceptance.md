# Chat Cleanup — Export quality benchmark and acceptance criteria

**Date:** 2026-12-17 | **Status:** NOT RUN — protocol only  
**Audience:** engineering and independent QA agents  
**Companion:** `03-export-technical-prototype.md`  
**Suggested repo location:** `docs/export/quality-acceptance.md`

## 1. Purpose and evidence

Determine whether the prototype produces complete, usable, private documents, whether it improves on native browser printing, and which local PDF engine should be selected. This is not a feature-count comparison. A beautiful PDF with missing messages fails. A source with unknown coverage must not be presented as a verified complete conversation.

This expands the analyst's `export-quality-benchmark.md` (not run) and uses `reviews.md`, `implementation-handoff.md` and the latest owner decisions. The review sample contains 33 negative/mixed records about lossy export and 46 reviews praising complete long chats; counts describe a biased sample, not the share of all users. Tests and thresholds below are proposed engineering acceptance targets, not observed competitor measurements. The owner has tried browser printing, but no actual output or completeness measurement is available in this brief.

## 2. Test rules and environment

- Use deterministic synthetic fixtures, no personal chats or credentials. Create expected source manifest independently of the parser/renderer under test. An authorized official export archive can be a separate coverage test, not the truth oracle for synthetic data.
- Record OS, CPU/RAM, Chrome and extension version, library versions, commit, font set/licenses, build mode, test date, locale, test steps. Record viewport and print settings (A4, scale 100%, headers/footers off where configurable).
- Use same source data, same selection and equivalent settings for local renderer comparisons. For competitor/native tests use the same synthetic chat if permitted; explicitly label mismatched content or unsupported format/options. Never invent results.
- Competitors may send content to servers: separate test profile/account, owner authorization and source-policy clearance before installation/use; no purchases. Record free limit/login and remove after testing. If not authorized, mark NOT RUN. Comparing local fixtures does not require live ChatGPT access.
- Separate acquisition time from rendering and download time. Warm/cold results recorded separately. Save anonymized outputs, logs and network destination summaries. No secrets or real user content in artifacts.
- Use three timed runs per candidate on the reference machine (report median and worst; do not claim statistically reliable p95 from three runs). Performance targets are provisional; if missed, document cause and request approval before changing them.

## 3. Fixture contract

Generate UTF-8 data with stable message IDs and visible unique markers, independent expected sequence, SHA-256 of canonical text and expected selected IDs. `MSG-0001-USER-BEGIN/END`, `MSG-0002-ASSISTANT-BEGIN/END`, plus unique paragraph markers every ~250 words. Include first, middle and last sentinel in every large message; markers alone are insufficient, compare actual text/structure too. Preserve text with NFC and LF normalization; do not collapse significant code whitespace. Use expected counts of blocks, links, citations, roles, images and known omissions. Fixture generator must use a fixed seed and record actual byte size.

| ID | Input | Required checks |
|---|---|---|
| F1 Basic | 10 alternating messages, 2–3 short paragraphs each, headings, lists, quotes, emphasis, links | Full fidelity and normal quick flow |
| F2 Medium | 100 messages, ~200 words each, unique paragraph markers, headings and inline code | Ordering, missing middle, page breaks, performance |
| F3 Long | 500 messages, ~200 words each (~100k words), mixed roles and content | Complete source, no truncation, no freezing, progress/cancel |
| F4 Code/table | 200-character unbroken line, tabs/spaces, nested TS, backticks, multiline code over 2 pages, 12-column table, 100-row table | No clipping or missing rows; safe wrapping, code meaning preserved |
| F5 Math/links | Inline and display LaTeX, fractions, subscripts, integral, Greek, Unicode operators, normal URL, long URL, 2 citations | Readable math or explicit source fallback, working safe hyperlinks, no invented references |
| F6 Languages | EN/DE/RU/JA/KO/zh-TW mixed in one document, accented chars, Cyrillic, CJK, emoji and punctuation; localized titles | No tofu/garbling; text extraction and filename support |
| F7 Branches | Edited question, regenerated response, two mutually exclusive alternatives, selected branch of 8 messages | Only selected branch; original order, no hidden alternatives; unknown branch explicit |
| F8 Rich blocks | 2 bundled local images, one chart, 1 deliberately missing image, 1 attachment, unsupported Canvas/deep-research-like block | Included or explicit markers and report; no external retrieval |
| F9 Bulk | 5 chats, duplicate titles, archived/project labels in fixture metadata, mixed languages | 5 files, manifest, selected set, no duplicate paths; not proof of actual archive/project coverage |
| F10 Bad input | Empty chat, duplicate/missing IDs, unsupported role, malformed JSON, untrusted HTML, unsafe URLs and malicious filename/ZIP traversal | Clear validation failure or documented safe fallback; no execution or unsafe path |
| F11 Partial source | Expected 100 messages, only 90 available; another fixture with no reliable expected total | Distinguish partial vs unknown, no misleading success claim |
| F12 Single huge message | 1 message, ~10k words, long code/table across pages | Internal completeness, no crop, memory and pagination |
| F13 Stress batch (P1) | 25 chats, then 100 small chats; injected failure and interruption | Bounds, memory, partial report, retry, no duplication |

F1–F12 mandatory for final spike candidate; F13 for scale characterization, not required to claim 100-chat capability. If time constrained, screen candidates with F1/F2/F4/F6 and complete all required tests on the finalist. Fixture generator may vary word counts slightly; record actual size rather than changing test after a failure.

## 4. Hard gates (P0)

Any FAIL or NOT RUN on an applicable hard gate prevents final GO. Unsupported rich features may have an explicit P0 fallback; unsupported required functionality is not a pass. Never average away correctness/privacy failures.

| Gate | Objective acceptance | Test / evidence |
|---|---|---|
| G01 Source truth | Known-complete fixture: expected selected IDs exactly equal normalized IDs in source order. Partial/unknown source shown separately; no complete-chat claim. | F1–F3, F7, F11; oracle vs model |
| G02 Export completeness | 100% selected textual messages and all intended text blocks present, correct order and no duplicate/unselected markers. For known-complete fixtures, no silent text loss. | F1–F7/F12; extracted text + expected content, visual checks |
| G03 Selection | All/IDs/AI-only/range exactly match expected set; reverse range works; empty, stale or invalid selection explicit; preview same selection and options. | S01–S08 below |
| G04 Text fidelity | Selectable/searchable PDF text, no full-page raster-only output; code indentation preserved, all table cell text present, Unicode readable and copyable. | F4/F6; PDF text extractor + actual viewer copy/paste and page review |
| G05 Layout | No clipping/overlap, missing lines, stray blank pages or browser UI; A4 and Letter correct page size; readable page breaks, long code/table continuation. | F1/F2/F4/F12; every page automated bounds/sentinel checks where feasible + targeted visual review |
| G06 Metadata & links | Title/filename/role labels correct, available dates only; options actually take effect; safe hyperlinks correct; no invented citations. | F1/F5/F6, O01–O06 |
| G07 Unsupported content | Missing/unsupported image/chart/attachment/math/citation has explicit visible marker and report; never silently omitted or counted as full fidelity. Basic formulas retain correct source even if visual rendering unsupported. | F5/F8/F11 |
| G08 Download | Programmatic PDF bytes valid, opens in Chrome and another PDF reader; correct MIME/extension, no empty/truncated artifact. Direct download without print dialog for production candidate. | F1/F3/F12, J01–J03 |
| G09 Batch | ZIP contains exactly intended successful files and manifest; no path traversal; requested/exported/failed counts match; partial jobs explicit; no duplicate on retry. | F9/F10, J04–J07 |
| G10 Privacy | Fixture-only export/preview produces zero unapproved outbound requests, content never transmitted; no runtime remote fonts or scripts; no chat data in logs/license payload. | Network trace + code/manifest review |
| G11 Security | Untrusted input cannot execute script, cause arbitrary remote fetch or escape ZIP/path scope. No token handling, no new broad host/debugger permissions. | F10 and adversarial unit/browser tests |
| G12 Resource handling | No crash/hang on required F3/F12, actionable failure on memory/size limits, cancellation works, temporary blobs released. | P01–P07; report timings and memory |
| G13 No mutation | Export never edits/deletes/archives chat data; selection protections and existing cleanup/archive behavior unchanged. | Repo regression suite and mocks |
| G14 Free/Pro | Exactly three successful free PDFs total, no calendar reset; failures/previews/cancel do not consume; concurrency and retry safe; other free flows unchanged. | Q01–Q14 |
| G15 MV3/build | Package builds, CSP satisfied, no remote executable code; dependencies/fonts license-reviewed; mock entitlement and fixture UI cannot ship accidentally. | Build/manifest inspection and reproducible test run |

**Two separate verdicts:** renderer GO requires G01–G12 and applicable G15 on fixtures; integrated prototype GO additionally requires G13–G15 and mock entitlement tests. Production live GO requires actual permitted source, integration tests and owner approval; paid launch requires real license/payment tests and provider/legal clearance. A manual browser print baseline may score well visually but cannot pass G08/G09/G14 as the only production engine. Mark that limitation explicitly, not as a visual failure.

## 5. Selection acceptance matrix

Use fixture S with ordered IDs `u1,a1,u2,a2,u3,a3`; independent oracle maps exact content. Assert selection in PDF/MD/JSON/TXT, not merely UI state.

| Case | Action | Expected |
|---|---|---|
| S01 | Entire conversation | All 6, original order |
| S02 | Select a3 then u2 then a1 | a1,u2,a3 in source order |
| S03 | AI responses only | a1,a2,a3; no user prompts |
| S04 | Range u2 → a3, then reverse | u2,a2,u3,a3 both times |
| S05 | Select all then clear | Empty; export disabled, no quota effect |
| S06 | Duplicate IDs, unknown ID | Deduplicate; unknown explicit, no silent substitution |
| S07 | Change format then preview/export | Same selection; actual output matches preview plan |
| S08 | Source revision changes after preview | Invalidate and reconfirm; no silent expansion |
| S09 (P1) | Highlight a paragraph/table inside a message | Only fragment, preserved supported formatting; out of initial scope |

## 6. Document options and format quality

| Case | Check | Expected |
|---|---|---|
| O01 | Title on/off; timestamp on/off | Actual PDF/MD content reflects setting; no fake date |
| O02 | Font 10/11/12/14 | Actual text size changes; no overlap, no clip |
| O03 | A4 and Letter | 210×297 mm and 8.5×11 in (allow rounding in points) |
| O04 | Page numbering on/off | Correct consecutive page numbers, absent when off |
| O05 | Clean document | No navigation/buttons; labels distinguish roles; consistent spacing |
| O06 | Preview | Accurate content and options; if not paginated, explicitly labeled content preview |
| O07 (P1) | Second Chat Style template | Same content/quality, only layout differs |

**Markdown:** parse with a standard Markdown parser, assert headings/lists/code/table/links, UTF-8 round trip; inspect nested fences and literal code. **JSON:** schema validation, selected IDs/roles/order, branch/metadata/warnings, no hidden fields or credentials; verify re-import of our own schema, not ChatGPT restore. **TXT:** compare canonical plain text with preserved code spacing, labels and URL fallback. **PDF:** use PDF.js or a text-extraction tool to compare ordered text and sentinel counts; normalize layout line wraps only when safe, compare code whitespace separately. Inspect glyphs, fonts, links, image warnings and page boundaries visually; do not rely solely on text extraction order for complex tables. Save representative pages and errors. A PDF that visually looks good but cannot be searched/copied fails P0 text gate.

## 7. Jobs, bulk and safety tests

| Case | Expected |
|---|---|
| J01 Single success | Valid file + report, one download; no data mutation |
| J02 Renderer throws / returns invalid bytes | Failed state, no quota charge, explicit error, retry available |
| J03 Cancel before successful output | No completed status; release quota reservation and resources |
| J04 Five-chat ZIP | Exactly 5 distinct files + manifest, names safe, counts match |
| J05 Fail chat 3 of 5 | 4 valid + 1 failed, marked partial; user chooses whether to save partial output |
| J06 Retry failed only | Final result has each successful chat once; original selection intact |
| J07 Close UI / restart worker / interrupt | Recover status or explicit interrupted failure; no phantom success or duplicate charge |
| J08 Selected archived/protected fixture chat | Non-destructive export allowed if source available; existing delete safeguards remain |
| J09 Malicious HTML/URL/filename | No execution, external fetch or unsafe file path |
| J10 Empty / unknown source coverage | No silent empty file or claim of full chat; actionable message |

## 8. Trial / entitlement tests (mock provider only)

Product decision: **3 successful PDFs total per local installation**, no daily reset. Earlier benchmark's daily quota is obsolete. Define actual production success boundary after testing browser download APIs; prefer observed completed download with validated bytes. If only handoff is observable, document the weaker boundary and require owner decision. Never infer saved file from the print dialog or `afterprint`. The prototype can simulate success/cancel/failure using an instrumented download adapter.

| Case | Expected |
|---|---|
| Q01 Fresh Free | 3 remaining; wording says total, not daily |
| Q02 Three independent successful PDF jobs | 3→2→1→0, one commit per job |
| Q03 Fourth PDF request | Upgrade displayed before render; no quota negative |
| Q04 Preview/options changes | No charge |
| Q05 Failed, invalid or partial renderer output | No charge; reservations released |
| Q06 Cancel before confirmed successful download | No charge |
| Q07 MD/JSON/TXT at zero PDF balance | Still free and usable; no charge |
| Q08 Date/timezone changes and restart | No daily reset; persistent count |
| Q09 Re-download same completed job / duplicate callback | No double debit |
| Q10 Two tabs race for last slot | At most one reservation/commit; other waits or sees upgrade |
| Q11 Crash between reserve and completion | Reconcile persisted job; no permanent leaked slot or duplicate debit |
| Q12 Mock Pro activate / restore | No PDF product count cap, ZIP enabled; previous selection retained |
| Q13 Mock expired/revoked Pro | Free entitlements restored, prior consumed free count preserved; no change to cleanup |
| Q14 Local storage reset / reinstall | Document expected trial reset; no fingerprinting or forced login |
| Q15 Future license migration (design test) | Legacy Export Pro grants retained when subscription-only features added |

Optional 10-chat free bulk trial is not approved for default implementation. If approved later, add separate tests. Free and Pro must use the same core renderer and quality standards.

## 9. Performance and UX targets (proposed)

Reference: ordinary laptop, preferably 8–16 GB RAM, recent Chrome, no other heavy processes. Report actual machine and fixture sizes. Targets measure local work, not ChatGPT response/network time. Do not compare competitors' network latency directly to renderer-only time.

| Case | Target / measurement |
|---|---|
| P01 F1, 10 messages | Median local PDF generation ≤3 s; quick export from entry point ≤3 deliberate actions excluding browser save dialog |
| P02 F2, 100 messages | Median ≤15 s; responsive UI, progress if >1 s |
| P03 F3, 500 messages | Median ≤60 s, worst ≤120 s; no crash or silent truncation |
| P04 F12 huge message | Completes ≤30 s median, no clip; explicit error if bounds exceeded |
| P05 F9 five-chat ZIP | Median ≤30 s for five F1-sized chats; correct manifest |
| P06 Cancellation | UI acknowledges ≤1 s; stop cooperative work and clean resources ≤5 s where feasible; document non-interruptible library calls |
| P07 Memory | Record peak process/worker memory and baseline delta; provisional ≤500 MB extra for F3 on reference machine; no unbounded growth across 5 repeated F1 jobs; record method and limitations |
| P08 Package | Record compressed extension and font bundle deltas, licenses and load time; aim to minimize, no arbitrary hard cap before measurement |
| P09 Usability | Remaining quota visible before export; error explains next action; no unwanted login, preserve selection on upgrade, keyboard navigation and localized strings fit narrow side panel |

Performance misses are engineering review triggers, not a reason to drop messages. G12 requires functional completion, responsiveness and clean cancellation; exact numeric targets can be revised with owner approval and documented evidence. File sizes should be reported for each candidate (not fixed cap); explain unexpectedly large outputs, especially raster-heavy PDFs.

## 10. Comparison procedure and scorecard

Stage A: Browser Ctrl+P on a permitted synthetic live chat, if authorized; otherwise isolated HTML print using identical fixture and label as such. Also reproduce user's existing print test if output is voluntarily provided. Compare A local HTML/print vs B local structured PDF (pdfmake or equivalent); C jsPDF only if needed. Stage B: competitor comparison if approved, same fixtures/options and free tier, never use real chats or bypass quotas. Record what the tool actually does rather than infer from pricing page.

| Dimension | Native print | A: custom print | B: structured local | C: jsPDF | ChatGPT Exporter | AI Exporter | pinguarmy |
|---|---|---|---|---|---|---|---|
| Text completeness F1/F2/F3 | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Formatting F4/F5 | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Unicode F6 | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Rich content warnings F8 | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Searchable text | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Selection and preview | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Direct PDF bytes/download | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Batch ZIP | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Time/size/memory | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Local-only / network trace | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Steps/login/permissions | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |

Score each observed dimension 0 (fail), 1 (poor/major limitations), 2 (adequate), 3 (excellent); use UNSUPPORTED, NOT RUN or N/A explicitly. Hard gates override scores; no overall average. Compare candidates that pass all applicable gates, favor lower implementation and maintenance effort, smaller dependencies, direct export/batch support, and faster/cleaner rendering. If neither local programmatic candidate passes, record NO-GO or conditional follow-up; do not select server renderer without owner approval. If native print is excellent, commercial differentiation must rely on selection, reliable formatting, portable formats, bulk and verification rather than just PDF.

### Per-run record (copy for every test)

```text
Run ID / date / commit:
Tool + version / OS / browser / CPU / RAM:
Fixture + checksum / format / settings / selected IDs:
Expected vs available source coverage:
Expected vs rendered message IDs and content blocks:
Missing/extra/duplicate markers, text diff and unsupported blocks:
PDF pages, text selectable, glyphs, code/tables, links:
File size / time acquisition / render / download / peak memory:
Clicks, login, permission prompts, free quota before/after:
Outbound requests (destinations and purpose; no sensitive payloads):
Warnings, cancellation, failure, ZIP manifest results:
Evidence filenames / test commands:
Applicable gate IDs: PASS / FAIL / NOT RUN / N/A:
Defect severity, reproduction and next action:
```

## 11. Definition of done and owner handoff

- Required tests executed for finalist; record raw measurements, sample outputs, screenshots, expected/actual diff and reproducible commands. Baseline competitor tests may remain NOT RUN if access/authorization absent.
- Every applicable P0 correctness/privacy gate passes; any limitations visible and documented. No unsupported rich block quietly omitted. All selected text preserved for known-complete fixtures.
- One selected local PDF strategy with ADR; direct output, ZIP and quota feasibility demonstrated or explicitly blocked. Native print comparison completed on authorized data or labeled isolated HTML baseline.
- Existing extension regression checks pass. No production mutation, real checkout, broad permissions or unauthorized extraction.
- Report open issues, P1/P2 candidates and development estimate. Explicit verdicts: renderer GO / conditional / NO-GO; integrated prototype GO / conditional / NO-GO; production source and commercial launch gates separate. Never claim competitor parity without actual side-by-side evidence.

**Current result:** NOT RUN. No PDF engine selected, no quality result measured, no live-source permission verified. This document is the test protocol and acceptance definition, not an executed benchmark.
