# Export Core spike: results and decision record (stages S0–S4)

**Date:** 2026-12-17 | **Branch:** `spike/export-core` | **Status:** prototype finished, waiting for the owner
**Brief:** `03-export-technical-prototype.md` | **Acceptance contract:** `04-export-quality-acceptance.md`

The brief planned the start for 7 January 2027. The owner asked to start on 17 December 2026.

## Verdicts

| Question | Verdict |
|---|---|
| PDF renderer (pdfmake) | **GO on fixtures**, with the limits listed below. G01–G12 and the build part of G15 pass |
| Integrated prototype | **Conditional GO.** The flows and the limit work. The owner still has to choose how a saved file is detected in production |
| Live ChatGPT source | **Not approved, not built** |
| Paid launch | **Not started.** The Pro switch in the prototype is a mock |

## Decision: pdfmake 0.3.16 in a worker

- It kept every expected piece of text on all 13 fixtures, returns bytes, and works for direct download and ZIP.
- **Browser print** is faster on most fixtures but returns no bytes and does not report save or cancel, so it cannot carry ZIP or
  the free limit. It also damages copied Japanese and Chinese text. Its HTML is reused as the content preview.
- **jsPDF** was not tried: the brief asks for a third candidate only if the first two fail.
- pdfmake has no per-character font fallback and no formula layout. The first is solved in `fonts.ts`. Formulas
  are printed as LaTeX source.

## Measurements

Apple M4, 16 GB, macOS 26.6.2, headless Chrome 159, unpacked MV3 extension in a throwaway profile.
Median and worst of three runs. Every run starts a new tab and worker and loads its fonts again.
Memory is the peak growth of all renderer processes, sampled with `ps` every 100 ms, so short peaks can be missed.

| Fixture | Pieces found | Pages | Size, kB | Median / worst, ms | Memory, MB | Target |
|---|---|---|---|---|---|---|
| F1, 10 messages | 76/76 | 4 | 43 | 153 / 159 | 65 | 3 s |
| F2, 100 messages | 801/801 | 52 | 283 | 278 / 298 | 104 | 15 s |
| F3, 500 messages | 4451/4451 | 270 | 1370 | 878 / 886 | 179 | 60 s, 500 MB |
| F4, code and tables | 569/569 | 10 | 68 | 177 / 178 | 74 | |
| F5, formulas and links | 17/17 | 1 | 49 | 150 / 159 | 70 | |
| F6, languages | 125/125 | 4 | 161 | 238 / 243 | 136 | |
| F7, branches | 33/33 | 2 | 17 | 117 / 120 | 52 | |
| F8, images and files | 16/16 | 1 | 18 | 114 / 123 | 53 | |
| F10, hostile input | 11/11 | 1 | 22 | 128 / 130 | 56 | |
| F11, 90 of 100 messages | 362/362 | 12 | 28 | 124 / 129 | 65 | |
| F11b, unknown total | 361/361 | 12 | 26 | 122 / 123 | 63 | |
| F12, one huge message | 752/752 | 27 | 172 | 283 / 285 | 109 | 30 s |
| S, selection | 25/25 | 1 | 16 | 109 / 115 | 51 | |

Browser print on the same data: all pieces on F1–F5, F8 and F12, but **102 of 125 on F6**. Print was measured
through DevTools on an isolated HTML page, not through the user's print dialog or on a real ChatGPT page.

| Other | Result |
|---|---|
| ZIP of 5 / 25 / 100 small chats (single runs) | 0.6 s / 3.0 s / 12–13 s |
| Cancel during F3 | under 0.1 s; the worker is terminated |
| Longest page pause while rendering | about 22 ms |
| Memory after five F1 exports in one tab | 611 → 616 MB, levelling off |
| Requests outside the extension | 0 |

How the text is checked: the fixture generator writes the expected pieces down, independently of the parser. PDF.js
reads the finished file and checks presence, order, unexpected text, code indentation, links, images, page size and
numbers, blank pages and page edges. Deliberately wrong expectations were reported. Apple PDFKit, the engine behind
Preview, also opens all 13 files and finds every piece except one table cell longer than a page, where the
repeated table header stands in the middle of the cell's text.

## Gates

| Gate | Result | Evidence or limit |
|---|---|---|
| G01 Source truth | PASS | Complete, partial and unknown sources are told apart. An unknown branch asks |
| G02 Completeness | PASS | Table above |
| G03 Selection | PASS | S01–S08. S09 is out of scope |
| G04 Text fidelity | PASS | Two text engines. Copying by hand from a viewer was not done |
| G05 Layout | PASS | Automated edge and blank-page checks; pages of F1, F4, F5, F6, F8, F10 viewed, not every page of the long files |
| G06 Metadata and links | PASS | Sizes 11 and 14 rendered; 10, 12 and 13 not |
| G07 Unsupported content | PASS | Marker in the file and a line in the report |
| G08 Download | PASS | `chrome.downloads`; opens with PDF.js and PDFKit. Acrobat not tested |
| G09 Batch | PASS | Failure, retry, partial ZIP, equal and unsafe names |
| G10 Privacy | PASS | No outside request; the extension CSP forbids them |
| G11 Security | PASS | F10. Damaged archives and false sizes are refused |
| G12 Resources | PASS | F3, F12, cancel. The 20-million-character and 300 MB guards are untested guesses |
| G13 No mutation | PASS | No shipping source file changed; existing unit and browser checks pass |
| G14 Free/Pro | PASS with mock | Q01–Q13. Q14: clearing storage resets the trial, as accepted. Q15: rights are stored separately from plan names; no real migration |
| G15 MV3/build | PASS | Prototype is absent from the shipping bundle. Notice file for licenses still to do |

Bugs found by these checks and fixed: list numbers copied after their item, formula delimiters removed by the
markdown parser, a bracket in a source title read as a formula, small images enlarged to page width, the "export was
interrupted" message never shown, and a table header broken inside a word.

## Known limits

1. **Bold Japanese, Korean and Chinese is not bold.** Only regular weights are bundled.
2. **Emoji** are single-colour outlines without skin tones.
3. **Formulas** are LaTeX source, with a note in the report.
4. **Simplified Chinese, Hebrew, Arabic, Hindi, Thai** have missing glyphs. Their codes are printed and reported, so
   nothing disappears, but the text is unreadable. Right-to-left layout was not tested.
5. **Images** appear in PDF and JSON. Markdown and text files get a marker.
6. **Markdown files keep inline HTML tags** from the message. HTML blocks are shown as text.
7. **The prototype interface is English only** and not fitted to the narrow side panel.

## Package impact

| Part, compressed | Size |
|---|---|
| pdfmake, parser and export code | 0.4 MB |
| Noto Sans and Noto Sans Mono | 1.9 MB |
| Noto Sans JP, KR, TC (regular) | 12.5 MB |
| Noto Emoji | 1.2 MB |
| **Total** (today's extension is about 0.1 MB) | **about 16 MB** |

## Licenses

pdfmake, pdfkit, fontkit, linebreak, xmldoc, @noble/hashes, svg-to-pdfkit, marked and fflate (ZIP, 0.8.4) declare MIT in their
packages. pdf.js (Apache-2.0) is used only for testing. The fonts are SIL OFL 1.1. Sources, revisions and
checksums are in `spike/export/fonts.lock.json`. A full notice file, including smaller libraries inside the pdfmake bundle, is still
to be made before release. No competitor code was read or copied.

## Source access (Gate 0)

| Source | State |
|---|---|
| Synthetic fixtures | Used. The only source in this spike |
| Official archive file | Import built (see below). **Not yet tried on a real archive** |
| Live ChatGPT page or internal endpoints | **Not approved, not implemented.** `openai-policy-audit.md` already rates reading conversation details as the highest data exposure |

Export reads message content, which the current product avoids. The policy audit and privacy text have to be
extended before any live source is connected. The rules were not re-read for this report.

### Official archive import

The owner asked for it on 2026-12-17. The prototype page opens the ZIP or `conversations.json` that ChatGPT sends.
The file is read in the browser, nothing is uploaded, and no chat content is stored.

OpenAI publishes no schema. The field names come from third-party descriptions
([format](https://difegam.github.io/chatgpt-to-markdown/explanation/export-format),
[models](https://difegam.github.io/chatgpt-to-markdown/reference/data-models),
[split files](https://community.openai.com/t/decoding-exported-data-by-parsing-conversations-json-and-or-chat-html/403144)).
Those pages do not describe citations, hidden-message flags or canvas: that part is written from general knowledge and
is the most likely to be wrong.

- Read: the current branch, PNG, JPEG and other browser-readable images, attachment names, sources, archived and Project labels.
- Left out and counted in the notes: hidden messages, reasoning, tool steps. Unknown content prints as a marker.
- The archive does not state how many messages a chat has, so coverage is always "unknown".
- Archives over 4 GB (ZIP64) are refused. Canvas text and Project names are not read.
- Tested on synthetic archives: 10 unit tests, and 2,000 chats in two files in real Chrome.

## Not run

Competitor exporters (need your approval and a test account), the user's own print dialog, Acrobat, Windows, a
slower computer, interruption in the middle of a 100-chat batch, screen-reader testing.

## Decisions for the owner

1. **How to know that a file was saved.** The limit counts a PDF only after that.
   - `downloads` permission, as in the prototype: one click, reliable. Chrome will show existing users a new
     permission warning and can disable the extension until they accept. Asking for it as an optional permission at
     the first export should avoid that.
   - The browser's "Save as" window (`showSaveFilePicker`): no permission, but one more step. Not tested here.
   - **Recommended:** optional `downloads` permission.
2. **Package size.** About 16 MB as built. Bold JP, KR and TC would add roughly 12–14 MB (an estimate).
   Removing CJK fonts leaves about 3.5 MB but breaks three of the six locales.
3. **Simplified Chinese.** Add a fourth font (several MB), or state the limit.
4. **Source.** The official archive is built first. A live source still needs a separate approval.

## Production backlog

Effort is in working days for one person and is a rough guess.

| # | Work | Depends on | Effort |
|---|---|---|---|
| 1 | Source decision, legal and privacy review, policy audit update for message content | Owner | — |
| 2 | Source adapter with real data: hidden messages, citations, attachments, branches | 1 | 3–6 |
| 3 | Where rendering runs. A content script on chatgpt.com cannot simply start our worker, so an extension page or frame is needed. Not prototyped | — | 2–3 |
| 4 | Real interface in the panel and in the chat, six languages, narrow layout, accessibility | 2, 3 | 5–8 |
| 5 | Saving and the free limit with the chosen method | Decision 1 | 1–2 |
| 6 | Payment, license check, restore purchase | Provider approval | 5–10 |
| 7 | License notices, store listing, privacy policy | 1, 6 | 1–2 |
| 8 | Full acceptance run on real data, Windows and a slower machine | 2–6 | 2–3 |

Later: rendered formulas, coloured emoji, chat-style template.

## Run it

```sh
npm ci
node spike/export/fetch-fonts.mjs        # once; about 20 MB, checksums verified
node spike/export/build.mjs
node --test test/export*.test.ts         # model, archive, formats, ZIP, jobs, limit
node spike/export/bench.mjs              # or: bench.mjs F1 F4
node spike/export/ui-check.mjs           # clicks through the prototype
node spike/export/second-reader.mjs      # macOS only, after bench.mjs
node spike/export/preview.mjs spike/export/out/F4-B-pdfmake.pdf 1 5
```

`bench.mjs` exits with code 1 because browser print fails F6. To try the prototype by hand, load
`spike/export/dist` as an unpacked extension in a test profile and open its options page. PDFs, samples of every
format and raw numbers are in `spike/export/out/`.


## Live export (dev build)

Export from the open ChatGPT chat, as the third action in the Chat Cleanup panel: see
`docs/06-export-live-dev.md` for the build, the manual test, the results and the limitations.
