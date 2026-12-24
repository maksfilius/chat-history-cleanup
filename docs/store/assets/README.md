# Chrome Web Store graphics

Generated, offline and deterministic — see `marketing/README.md`.

- `<lang>/0N-*-1280x800.png` — five Store screenshots per language (en, de, ja, ko, zh-tw, ru,
  es, pt-br, fr, tr).
  The panel in each is a real capture of the production UI code running with fictional chats in
  the landing harness; no account, network or private history is used.
- `promo-tile-440x280.svg` (editable source) and `.png` — the small promotional tile.

Regenerate with `npm run build:marketing`, then review every image before upload.
