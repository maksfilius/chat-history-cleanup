# Marketing: positioning, copy and generated assets

## Positioning (from 0.3.0)

- **Category:** ChatGPT conversation and history management, not a single-purpose deleter.
- **Brand line:** Your chats. Your control.
- **Headline:** Take control of your ChatGPT history.
- **Support line:** Search, filter, bulk delete, archive and restore your conversations — all in one place.
- **Benefits:** Find · Manage · Clean · Protect.
- **Keep the search intent:** ChatGPT bulk delete, bulk archive, history manager, archive manager,
  delete multiple / old ChatGPT chats. Treat these as hypotheses until Search Console and Store
  data confirm them.
- **Never advertise** modules that are not shipped: Export, Backup, Library, Projects/Organize, Pro.

## One source of copy

`marketing/copy/<lang>.json` holds every marketing string for a language (en, de, ja, ko, zh-tw, ru, es, pt-br, fr, tr):

| Key        | Used by                                                                 |
| ---------- | ----------------------------------------------------------------------- |
| `site`     | `pages/index.html` and `pages/<lang>/index.html` (meta, hero, features, FAQ…) |
| `screens`  | Store screenshot headlines and supporting lines                         |
| `store`    | Store name (≤75), summary (≤132) and description; also `ext_name` / `ext_description` |
| `chats`, `project` | Fictional conversation titles shown in the captured panel       |

In copy, `*word*` renders in the accent color and `|` marks a preferred line break (needed for
Chinese headlines, which have no spaces).

## Pipeline

```bash
npm run build:marketing          # everything below, in order
npm run marketing:panels         # 1. real panel captures → marketing/.panels/<lang>/*.png (+ site WebP)
npm run marketing:screenshots    # 2. compose 1280×800 → docs/store/assets/<lang>/ (+ pages/assets/og/<lang>.jpg)
npm run build:store-assets       # 3. promo tile → docs/store/assets/promo-tile-440x280.{svg,png}
npm run build:store-listing      # 4. listing-localized.md + ext_name/ext_description
npm run build:site               # 5. localized homepages + sitemap.xml (hreflang)
```

- **Panel captures** (`scripts/capture-panels.mjs`) drive the offline landing harness, which bundles
  the production panel, selection, protection and queue code and swaps only ChatGPT and
  `chrome.storage` for local fictional stand-ins. No network, no account, no real data. The panel
  language is set through the same `language` key the extension uses.
- **Composition** (`marketing/screenshots/frame.html`) is plain HTML/CSS rendered in headless
  Chrome. The renderer fails if a headline overflows its column, so a long translation is
  caught before upload. Fonts are the system fonts of the machine that renders (macOS here);
  re-render on the same OS for identical output.
- **Site** (`marketing/site/home.mjs`) is one template for ten languages. English stays at `/`
  (and is `x-default`); others live at `/de/`, `/ja/`, `/ko/`, `/zh-tw/`, `/ru/`, `/es/`, `/pt-br/`, `/fr/`, `/tr/`. No redirects.
  Blog, privacy, changelog and `/features/*` pages are hand-written English and are not touched.

## Adding a future module (Export, Backup, Library, …)

1. Ship the feature. Then add its panel state to `scripts/capture-panels.mjs`.
2. Add a `SCREENS` entry in `scripts/render-store-screenshots.mjs` and a `screens.<key>` block in
   each copy file. The Store allows five screenshots per language, so replace the weakest one.
3. Add a card to `site.features.items` (and an icon in `FEATURE_ICONS` in `home.mjs`), plus FAQ
   entries if people will search for it.
4. Add a `/features/<slug>/` page only if it answers a distinct search intent with real content;
   add it to `pages/sitemap.xml`.
5. Update `store.description` in each copy file, then run `npm run build:marketing`.
