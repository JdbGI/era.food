# era.food website

The era. website in Gibraltar uses the July 2026 Webflow export. The menu is rendered on the server. The other pages are static.

## Main pages

- `index.html` — homepage
- `menu.html` — template for the live menu and prices
- `about.html` — brand story
- `visit.html` — address, hours and directions
- `corporate.html` — office catering and corporate lunch delivery (the landing page for "corporate catering", "office catering" and "office lunch delivery" searches)
- `healthy-office-lunch.html` — the healthy office lunch guide (the landing page for "healthy", "high-protein", "vegan" and "vegetarian" lunch searches); linked from the homepage teaser, the corporate page, the menu page and every footer
- `lunch-club.html` — ERA Lunch Club, the weekly lunch service for individuals (register, choose weekday lunches, pay per week; £2.95 delivery per lunch day or free collection). The indexable landing page for the `noindex` app at `lunch.era.food`; the register, log-in and office-member links point there. Linked from the "join lunch club" pill beside "order now" in every page header (on this page it goes straight to registration), the homepage Lunch Club band, the main nav, the mobile menu, every footer, the corporate teaser, the corporate page and the menu page. The homepage gives the hook and the four key facts; the full detail and the register button live on this page
- `loyalty.html` — unpublished future page (`noindex`)
- `css/site.css` — hand-written fixes and responsive styling layered over the Webflow export
- `js/site.js` — accessibility and safe external-link behaviour
- `control/` — public legal, service-status and disconnection pages for the
  owner-only Control accounting connection (live QuickBooks access remains disabled)

## Do not change the QR routes

The folders `menuqr/`, `t1/` through `t7/` and `outqr/` contain the live QR redirects. They must stay byte-for-byte unchanged unless James asks for a new destination. The verification script stores their approved fingerprints and will fail if any protected file changes.

Since 12 December 2026 the table QR codes open the era. app's ordering with the table already set: `t1/`–`t7/` go to `https://app.era.food/t/1`–`/t/7`. `outqr/` (scanned outside) goes to the plain menu, `https://app.era.food/order`, with nothing preset, so the guest is asked eat in or takeaway (James, 12 December 2026: people scanning outside may want either); eat in then means picking Outside from the tables. It briefly went to `https://app.era.food/t/outside`, which presets eat in at Outside. On an iPhone with the era. app installed the link opens the app; otherwise it opens app.era.food. Since the same day `menuqr/` goes to the app's menu, `https://app.era.food/order` (before: `https://app.ordering.sumup.com/era/icc/menu`).

To roll the table codes back to SumUp's QR ordering, restore those eight files from commit `507a74e` (t1 `su.onl/p3hnsfs`, t2 `su.onl/z9xa9as`, t3 `su.onl/yz7v2li`, t4 `su.onl/ql40s8p`, t5 `su.onl/bt77r9c`, t6 `su.onl/f7k1rnh`, t7 `su.onl/4vvaebm`, outqr `app.ordering.sumup.com/era/icc/order-type`) and put back their fingerprints in `scripts/verify-site.mjs`.

Run this after every site update:

```sh
node scripts/verify-site.mjs
node --test scripts/menu.test.mjs
```

The check also catches missing local links, invalid structured data, duplicate IDs, placeholder links, missing page landmarks and heading problems.

## Updating the template

Make ordinary visual overrides in `css/site.css` or menu-specific changes in `css/menu.css`. Avoid editing the generated Webflow styles unless a new export requires it. Keep `robots.txt`, `sitemap.xml`, canonical URLs and social preview details aligned with any page changes.

## How the website menu updates

Since 13 December 2026, publish menu changes through the usual ERA ordering system. Once they reach the public app menu the website picks them up automatically. No price edits, scheduled exports or deployments are needed. A draft or a price change held for approval stays out of the published menu.

- Vercel routes `/menu.html` and `/menu` to `api/menu.mjs`. Keep the three template markers in `menu.html`. Opening the file directly only shows the fallback.
- The server reads the app’s customer functions `menu_public_document_v2` and `menu_public_availability`. The production and preview variable `ERA_MENU_PUBLISHABLE_KEY` must match the app’s publishable key. Update it and redeploy if the app rotates that key. Never use a server secret here.
- `scripts/menu.mjs` builds the visible menu and Menu JSON-LD together. It shows all serving periods, hides switched-off or absent records, and labels sold-out items only with fresh availability. Ordering and final availability stay in the app.
- The website caches a successful page for 60 seconds. The next visit after expiry refreshes it. Already-open pages need reloading. During a feed error the CDN can reuse the last success for up to an hour. If no copy is available, visitors get a direct link to app ordering and the server returns 503.
- After a change, inspect `https://era.food/menu.html` and the `X-Era-Menu-Version` response header. A 503 or missing version warrants checking the Vercel route, the publishable key and the two public reads. Test both menu and availability changes with the Node tests above.

## Temporary notices and one-off hours

Every indexable page has a `.site-notice` banner just after the skip link. It starts `hidden` and its inline script shows it only until its `data-expires` time (an ISO time with the Gibraltar offset, e.g. `2026-12-04T16:00:00+01:00`), then it hides itself without a redeploy. To post a new notice, change the `site-notice__text` paragraph and `data-expires` on all seven pages. For days with unusual hours, add them to `specialHours` in `js/site.js` (or `null` for a closed day) so the order-now pill matches, and bump the `js/site.js?v=` cache-buster on every page.

## SEO conventions

- Every indexable page has one `<title>` of 70 characters or fewer and one meta description of 50–175 characters; `scripts/verify-site.mjs` enforces both, plus a matching canonical and `og:url`, and fails if an indexable page is missing from `sitemap.xml` or a `noindex` page appears in it.
- `index.html` holds the `Restaurant` and `WebSite` structured data (address, `GX11 1AA` postcode, geo coordinates, hours, social profiles). Other pages reference `https://era.food/#restaurant` by `@id` rather than repeating it.
- FAQ JSON-LD must mirror the visible `<details>` questions word for word; the verify script checks every question text appears on the page.
- Publish dietary marks on the relevant items in the app. The website shows only confirmed marks and derives `suitableForDiet` from the same records. The separate lunch guides are editorial copy. Link to the live menu for current options and prices.
- Bump the `css/site.css?v=` query string on every page whenever `site.css` changes.

Visible ordering calls-to-action (every "order now" button and link, the footer order link and the homepage `OrderAction`) point to the era. app's menu, `https://app.era.food/order`; until 12 December 2026 they went to SumUp's `https://app.ordering.sumup.com/era/icc/order-type`. `js/site.js` finds them by that exact address (`orderUrl`), so change it there too if it ever moves. The protected `menuqr/`, table QR and `outqr/` routes remain separate and must not be changed as part of ordinary site updates.
