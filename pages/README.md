# Public site

Deployed by `.github/workflows/pages.yml` on every push to `main` that touches `pages/`.

| Path                          | Source                                                               |
| ----------------------------- | -------------------------------------------------------------------- |
| `/`, `/de/`, `/ja/`, `/ko/`, `/zh-tw/`, `/ru/`, `/es/`, `/pt-br/`, `/fr/`, `/tr/` | **Generated** by `npm run build:site` from `marketing/site/home.mjs` + `marketing/copy/<lang>.json`. Do not edit the HTML. |
| `/features/archive-manager/`  | hand-written feature page (English)                                  |
| `/blog/`                      | `pages/blog/` — index plus one directory per post                    |
| `/changelog/`                 | `pages/changelog/index.html`                                         |
| `/privacy/`                   | `pages/privacy/index.html` — the Chrome Web Store privacy URL        |

`pages/article.css` is shared by the blog and the privacy policy. Adding a post means a new
`pages/blog/<slug>/index.html`, a card in `pages/blog/index.html`, and a `<url>` in
`sitemap.xml` — there is no generator.

The interactive demo in `landing/` is no longer published; it stays as a local harness for
`npm run test:landing`.

Each homepage is a single self-contained file with inlined CSS. Its images are real panel
captures in `pages/assets/panels/<lang>/*.webp`, and its Open Graph image is the first Store
screenshot (`pages/assets/og/<lang>.jpg`). See `marketing/README.md` for the pipeline.
The build also rewrites the homepage entries in `sitemap.xml` with reciprocal `hreflang`
alternates and keeps every other entry as it is.

## Store link

The header, hero, final CTA and structured data point to the published Chrome Web Store listing:
`https://chromewebstore.google.com/detail/chat-cleanup-%E2%80%94-bulk-archi/ldaeofnbfjlljghcfflkalndgfkdeahi`.

## Custom domain

The site hardcodes `https://chatcleanup.com` in canonical tags, Open
Graph tags, JSON-LD, `robots.txt` and `sitemap.xml`. The GitHub Pages custom domain must be
configured as `chatcleanup.com` in repository Settings → Pages. This site deploys through a
custom GitHub Actions workflow, so GitHub ignores a `CNAME` file in the artifact.

If the domain changes later, replace it in one pass:

```bash
grep -rl 'https://chatcleanup.com' pages/ \
  | xargs sed -i '' 's|https://chatcleanup.com|https://example.com|g'
```

Verify domain ownership at the GitHub account level, point the apex and `www` DNS records at
GitHub Pages, and enable HTTPS in the repository's Pages settings.

## Screenshots

Regenerate every image with `npm run build:marketing` (offline; see `marketing/README.md`).
