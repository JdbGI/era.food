# era.food website

This is the static website for era. in Gibraltar. The current design came from the July 2026 Webflow export and has been adapted to match the live opening menu and location details.

## Main pages

- `index.html` — homepage
- `menu.html` — opening menu and prices
- `about.html` — brand story
- `visit.html` — address, hours and directions
- `corporate.html` — office catering and corporate lunch delivery (the landing page for "corporate catering", "office catering" and "office lunch delivery" searches)
- `healthy-office-lunch.html` — the healthy office lunch guide (the landing page for "healthy", "high-protein", "vegan" and "vegetarian" lunch searches); linked from the homepage teaser, the corporate page, the menu page and every footer
- `lunch-club.html` — ERA Lunch Club, the weekly lunch service for individuals (register, choose weekday lunches, pay per week; £2.95 delivery per lunch day or free collection). The indexable landing page for the `noindex` app at `lunch.era.food`; the register, log-in and office-member links point there. Linked from the "join lunch club" pill beside "order now" in every page header (on this page it goes straight to registration), the homepage Lunch Club band, the main nav, the mobile menu, every footer, the corporate teaser, the corporate page and the menu page. The homepage gives the hook and the four key facts; the full detail and the register button live on this page
- `loyalty.html` — unpublished future page (`noindex`)
- `css/site.css` — hand-written fixes and responsive styling layered over the Webflow export
- `js/site.js` — accessibility, safe external-link behaviour, the reviews carousel and the photo lightbox
- `control/` — public legal, service-status and disconnection pages for the
  owner-only Control accounting connection (live QuickBooks access remains disabled)

## Do not change the QR routes

The folders `menuqr/` and `t1/` through `t7/` contain the live QR redirects. They must stay byte-for-byte unchanged. The verification script stores their approved fingerprints and will fail if any protected file changes.

Run this after every site update:

```sh
node scripts/verify-site.mjs
```

The check also catches missing local links and image files, invalid structured data, duplicate IDs, placeholder links, missing page landmarks and heading problems.

## Updating the template

Make ordinary visual overrides in `css/site.css`; avoid editing the generated Webflow styles unless a new export requires it. When the menu changes, update both the visible prices in `menu.html` and its Menu JSON-LD. Keep `robots.txt`, `sitemap.xml`, canonical URLs and social preview details aligned with any page changes.

## Photos of the restaurant

The professional photos of the space live in `images/space/` as AVIF and WebP at 480, 800, 1200, 1600 and 2000 pixels wide (plus a few named crops such as `era-arches-tall` and `era-h2o-bar-wide`). Pages use them through `<picture>` with an AVIF `<source>`, a WebP `<img>` fallback, `srcset`/`sizes`, explicit `width`/`height` and `loading="lazy"` (the homepage and visit heroes use `fetchpriority="high"` and a matching `<link rel="preload" imagesrcset>` instead). `images/era-storefront-og.jpg` and `images/era-interior-og.jpg` are the 1200×630 share cards.

To add a photo or a new crop, keep the original out of the repository and run:

```sh
python3 scripts/optimize-photos.py original.jpg --name era-new-photo
python3 scripts/optimize-photos.py original.jpg --name era-new-photo-tall --crop 0.25,0,0.75,1 --widths 480,800,1000
```

It needs Pillow with AVIF support (`pip install "pillow>=11.3"`), writes every size into `images/space/` and prints a `<picture>` snippet. `--crop` takes left, top, right, bottom as fractions of the original.

The gallery on `about.html` (`#the-space`) is a `<ul data-gallery>` of links to the 1600px WebP. `js/site.js` turns those links into a lightbox and builds the full-size `srcset` from each link's `data-photo` and `data-widths`, so both must match the files in `images/space/`; `data-caption` is the line shown under the photo. Without JavaScript the link simply opens the image. `scripts/verify-site.mjs` checks that every `srcset`, `imagesrcset` and gallery file exists.

Photo styling is in the "Photography of the restaurant" block at the end of `css/site.css`: `.space-feature` with a `.photo-frame` and an arch-topped `.photo-arch` inset (echoing the lit brick arches), `.gallery-grid`, and `.photo-band` with a `.band-photo` for a photo behind a closing call to action.

## Temporary notices and one-off hours

Every indexable page has a `.site-notice` banner just after the skip link. It starts `hidden` and its inline script shows it only until its `data-expires` time (an ISO time with the Gibraltar offset, e.g. `2026-12-04T16:00:00+01:00`), then it hides itself without a redeploy. To post a new notice, change the `site-notice__text` paragraph and `data-expires` on all seven pages. For days with unusual hours, add them to `specialHours` in `js/site.js` (or `null` for a closed day) so the order-now pill matches, and bump the `js/site.js?v=` cache-buster on every page.

## SEO conventions

- Every indexable page has one `<title>` of 70 characters or fewer and one meta description of 50–175 characters; `scripts/verify-site.mjs` enforces both, plus a matching canonical and `og:url`, and fails if an indexable page is missing from `sitemap.xml` or a `noindex` page appears in it.
- `index.html` holds the `Restaurant` and `WebSite` structured data (address, `GX11 1AA` postcode, geo coordinates, hours, social profiles). Other pages reference `https://era.food/#restaurant` by `@id` rather than repeating it.
- FAQ JSON-LD must mirror the visible `<details>` questions word for word; the verify script checks every question text appears on the page.
- Diet claims live in three places that must stay in step when the menu changes: the visible menu, the Menu JSON-LD `suitableForDiet` marks on `menu.html`, and the vegetarian / vegan / high-protein copy on `healthy-office-lunch.html` and `corporate.html`.
- Bump the `css/site.css?v=` query string on every page whenever `site.css` changes, and `js/site.js?v=` whenever `site.js` changes.

Visible ordering calls-to-action point directly to SumUp's `order-type` page. The protected `menuqr/` and table QR routes remain separate and must not be changed as part of ordinary site updates.
