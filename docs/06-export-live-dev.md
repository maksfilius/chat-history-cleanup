# Live Export (dev build): report and manual test

Date: 2026-12-17. Branch `spike/export-core`. Development build for the owner's personal testing.
The owner approved an isolated dev integration. That is not permission from OpenAI to distribute it.
Nothing here is published or in the shipping build.

## What it is

Export is a third action in the Chat Cleanup panel, between Archive and Delete. It exports
**one chat, the one open in this tab**, read from the page.

1. In the panel, select one chat and click **Export…**.
2. If that chat is not open, the panel says so and offers **Open chat**. It opens through the
   sidebar link without a reload, waits until the messages stop appearing, then shows Export.
3. The export view covers the panel. It has these settings:
   - **Messages:**
     - Whole chat (the default; one click exports it).
     - AI responses only.
     - A range of messages (from, to).
     - Choose messages: checkboxes, with Select all and Clear selection.

     The count of selected messages is always shown.
   - **Format:** PDF, Markdown, Text or JSON. All four use the same model and the same selection.
   - **Document:**
     - A4 or Letter page size.
     - Font size, 10–14.
     - Title on or off.
     - Date on or off, when ChatGPT lists one.
     - Page numbers on or off (PDF only).
   - **Preview** of the selected content.
   - **Test controls (dev build):** switch between Free and mock Pro, and reset the free PDF count.
4. The file is saved through Chrome's downloads.

Two or more selected chats: Export is turned off, with the tooltip "Export one chat at a time for
now". The action already receives the list of selected chats, so bulk export needs no new button
later.

Free and Pro (mock only, no payments): Free allows 3 successful PDF exports in total, with no reset.
Markdown, Text and JSON are unlimited. Mock Pro has no PDF limit. A PDF counts only after Chrome
reports the file as saved; a failed, cancelled or refused download is not counted.

## How it reads the chat (constraints of the brief)

- **No internal ChatGPT API and no tokens.** Export reads only the DOM that ChatGPT has already
  rendered for the open chat. The panel's chat list still uses the existing shipping API code; that
  is unchanged.
- **Only after a click on Export.** Nothing is read in the background, and no other chats are loaded.
- **Hidden text is not read:** `hidden`, `aria-hidden`, `.sr-only`, invisible elements, buttons
  ("Copy code", "You said:"). Collapsed reasoning is a button, so it is not read either.
- **No request is made while exporting.** Images already on the page are copied from memory with a
  canvas. An image from another origin cannot be copied that way and becomes a marker.
- **Completeness is never claimed.** Coverage is always `unknown`, and the view says: "Made from the
  messages shown on the page. Chat Cleanup cannot confirm that the page shows the whole chat."
- **Nothing is silently lost.** Something visible inside a message that is neither text nor an image
  (a canvas card, a file chip, a tool panel) becomes `[Content not included: page element, …]` in
  the file and is counted in the report. Formulas are printed as LaTeX source, with a warning.
- **The chat is never changed.** The end-to-end check asserts that only GET requests reach ChatGPT.
- **The view is an extension page in an iframe** (`frame.html`, `use_dynamic_url`). The page cannot
  read it. It gets the chat over a `chrome.runtime` port named with a random id that only it knows.
  The page cannot send on that channel.

Code:

| Part | File |
|---|---|
| DOM reader (ChatGPT adapter) | `src/chatgpt/openChat.ts`; selectors in `src/chatgpt/selectors.ts` |
| Panel action | `src/content/exportAction.ts` |
| Action slot in the panel | `src/content/panel.ts` (`PanelAction`; the shipping build passes none) |
| Export view | `spike/export/frame.ts`, `spike/export/frame.html` |
| Shared services (PDF worker, downloads, quota) | `spike/export/services.ts` |
| Dev content entry | `spike/export/content.ts` |

PDF engine: unchanged, pdfmake in a worker. Browser print with our own print styles (candidate A)
was compared on the fixtures in `docs/05-export-spike-results.md`. It copies CJK text as other
characters (F6: 102 of 125 pieces), so the engine stays.

## Build and install

```sh
npm install
node spike/export/fetch-fonts.mjs   # once; Noto fonts, about 16 MB, checked against fonts.lock.json
npm run build:export-dev            # = node spike/export/build.mjs
```

Load unpacked: `chrome://extensions` → Developer mode → **Load unpacked** →
`spike/export/dist`

**Turn off the store or shipping Chat Cleanup first.** Both would put a panel on chatgpt.com. The
dev build is the full panel (Cleanup, Archive) plus Export. Its options page is still the prototype
with synthetic chats and the import of an official ChatGPT export.

## Manual test for the owner

Use your own chats; nothing leaves the computer. Do not attach exported files to issues or commits.

1. Open chatgpt.com. Open the panel (**Manage chats**), select the chat that is open, and click
   **Export…**. The view opens, with the chat title and "N messages shown on the page". Compare N
   with the chat.
2. Click **Export PDF** without changing anything. Open the file and check:
   - Every message, in order, with You/ChatGPT labels.
   - Headings, lists (numbers, nesting), quotes, tables, links, code with indentation, inline code.
   - Formulas appear as LaTeX source.
   - Your images appear; images from elsewhere appear as markers.
   - Russian, German, Japanese, Korean and Chinese text, if the chat has it.
   - Selecting and copying text gives the same characters.
   - Page breaks inside long code and tables.
3. **Choose messages:**
   - Clear the selection, tick two messages, and export Markdown. Only those two are in the file,
     with "2 of N".
   - Try **A range of messages** and **AI responses only**, with Text and JSON.
4. **Limits:** export PDF until the free count is used up. The fourth PDF is blocked, while Markdown
   still works. Under Test controls, try **Switch to Pro (mock)**, then **Reset free PDFs**.
5. **Open another chat while the view is open.** The banner says another chat is open, and Export
   saves nothing.
6. **Export while ChatGPT is still answering.** The view says to wait. Once the answer is finished,
   Export works.
7. **Select a chat that is not open → Export…** The panel offers **Open chat**, opens it without a
   reload, and then shows the view.
8. **A long chat (hundreds of messages):** export PDF and try **Cancel export** midway. No file is
   saved and nothing is counted.
9. **Theme:** switch ChatGPT between light and dark. The panel and the view follow it.
10. **Edge cases:** double-click Export (only one view opens), press Escape (the view closes), close
    the panel during export (nothing is saved or counted).
11. **Regression:** Archive and Delete in the same panel work as before.
12. **Report problems with structure only:** what kind of element went wrong (a table, a code block,
    a canvas), not the chat's content. If the DOM changed, note which message type was affected.

## Automated results

| Check | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm test`: 187 tests, including plain-text escaping and every existing export, quota and archive test | PASS |
| `npm run test:export-live`: real Chrome, synthetic chatgpt.com, dev extension loaded, 16 checks | PASS |
| `node spike/export/ui-check.mjs`: prototype page, archive import, ZIP and quota races | PASS |
| `node test/browser-safety.mjs`: Cleanup panel safety, delete, stop, resume | PASS |
| `node test/archive-browser.mjs`: archive and unarchive | PASS |
| `npm run build:extension`: shipping dist has no export code | PASS |
| PDF checked with a second reader (Apple PDFKit) on DOM output | NOT RUN (pdf.js parsed it; PDFKit was run on the same engine's fixture PDFs) |
| Real ChatGPT DOM on the owner's account | NOT RUN, by instruction. See the manual test above |
| Windows and Acrobat | NOT RUN |

The 16 live checks:

1. Export sits between Archive and Delete.
2. A double click opens one view.
3. The completeness banner is shown.
4. A one-click whole-chat PDF has all 34 expected pieces in order, the image embedded, and no
   buttons or screen-reader text. Exporting makes no network request.
5. Chosen messages export as Markdown with "2 of 5".
6. A range exports as Text, and AI responses only exports as JSON.
7. Free plan: 3 PDFs, then blocked; Markdown stays free; mock Pro and reset work.
8. A refused download is not counted.
9. A chat that changed on the page is read again before saving.
10. Export waits while a reply is streaming, then works.
11. The dark theme is followed.
12. A chat that is not open is opened on request, without a reload.
13. A 400-message chat gives 51 pages in about 0.4 s, in order.
14. Cancel saves and counts nothing.
15. Switching chats without a reload is detected.
16. Only GET requests reach ChatGPT, and there are no page errors.

## Update 2026-12-18

On the owner's account, Export said "No messages can be read". ChatGPT's layout had changed, and
the messages are now virtualized. The reader now supports the new layout and collects a long chat by
scrolling it. See docs/chatgpt-integration.md. A 17th live check covers this: 60 virtualized turns
(57 empty at the start), every turn in order, hidden drafts and buttons left out, and the scroll
position restored.

## Update 2026-12-18 (owner feedback)

- **The chat is read once.** Export… reads it. Export PDF only compares what is on screen without
  scrolling, and offers **Read the chat again** when something changed.
- **Reading covers the panel and the export view.** It shows progress and a **Stop reading** button
  (Escape works too). It blocks scrolling and clicks on the page meanwhile, and puts the chat back
  where it was when stopped. Closing the panel stops the read.
- **Open chat no longer reloads the page.** It uses the sidebar link when there is one; otherwise
  it uses the browser history, which ChatGPT's router follows. The panel and its loaded list stay.
  Reading waits until the previous chat's messages are gone.
- The live check now has 18 steps; all PASS.

## Known limitations

- **The DOM selectors are not yet checked on live ChatGPT:**
  - `[data-message-author-role]`, `data-message-id`;
  - `.markdown`, `.whitespace-pre-wrap`;
  - `[data-testid="stop-button"]`;
  - KaTeX `annotation[encoding="application/x-tex"]`;
  - code in `pre code` or CodeMirror `.cm-line`.

  They are the first thing to confirm in the manual test. When they miss, the reader fails safe
  ("No messages can be read") or shows markers; it never drops content silently.
- **Completeness cannot be proven from the page.** If ChatGPT ever loads long chats in parts, the
  file holds what was loaded. The banner says so every time.
- **Other branches of edited messages are not included.** Only the version shown on the page is.
- **Images from another origin, and images over 60 MB in total, become markers.**
- **Formulas print as LaTeX source.**
- **Fonts:**
  - No bold CJK; emoji are outline only.
  - Simplified Chinese, Hebrew, Arabic, Hindi and Thai print as `[U+XXXX]` codes, with a warning.
  - These are the same as the engine limits in docs/05.
- **No dates.** The DOM shows no per-message dates. The document date is the chat's creation date
  from the panel's list.
- **The export view and its messages are English only.** The panel itself stays localized.
- **The dev package is about 16 MB, because of the fonts.**
