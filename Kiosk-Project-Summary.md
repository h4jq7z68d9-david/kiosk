# Kiosk Project Summary

## Start here (every session) — added Nov 6 2026

**Where things live (one home per rule; David, Dec 6 2026).** When a rule changes, change it only in its home and tell David in one line which file was touched.
- How Claude works in general (ask first, 2–3 directions, change only what's asked, confidence tags, writing style): David's claude.ai profile preferences. David edits these; Claude drafts the text.
- Procedure (how to build, check, install, push): the skills. `dna-kiosk-conventions` for the site, `study-site-builder` plus a course builder for courses.
- Current state (what's live, what's pending): this file. History: `CHANGELOG.md`.
- Facts about David and his decisions: Claude's memory.
- Project instructions: purpose and "read Start here" only.

Follow this in order. It overrides any older workflow note further down in this file.

1. **Get the code:** `git clone --depth 1 https://github.com/h4jq7z68d9-david/kiosk.git` (git protocol; never `raw.githubusercontent.com`). If a clone already exists from earlier in the session, `git pull` before reading anything — David may have pushed.
2. **Read:** this section, "What's Live", and "Pending". Session history is in `CHANGELOG.md` (newest first); read a block there only when the task touches that feature. Do not read every file in the repo.
3. **Load the skill that governs the task** (they live in Claude's skill library, not in the repo):
   - any file in this repo, any bash, any AWS or Square call → `dna-kiosk-conventions` (the footgun list; always)
   - any public study course work (research, writing, images, fact review, install) → `study-site-builder`, plus `art-history-course-builder` or `art-technique-course-builder`; installs follow §9. Since Nov 19 2026 this project does the whole job; read the skills' "hand off to the art business project" steps as "install it yourself" until the skill text is updated
   - the AWS MCP connector is read-only plus DynamoDB item writes; Lambda config, IAM, tables, CloudFront stay with David in the console
4. **Work on a branch.** Nothing from a throwaway test fixture is committed. Validate JS with `node --check` (extract inline `<script>` blocks first). Before showing any site change: `node tools/site/check.js` (static: links, SEO fields, sitemap, cache versions, course data, image sizes, Lambda route tests) and `NODE_PATH=../pw/node_modules node tools/site/smoke.js [slug]` (headless 1440/390 over the main pages and every course; screenshots in `tools/site/out/`). Both exit 1 on a failure; neither is skipped because the last run passed. Show David the screenshots, bad news first, unverified items listed. (`smoke.js` needs Playwright once per session: `mkdir -p ../pw && cd ../pw && npm i playwright` — outside the repo — and a Chromium/Chrome; it falls back to `/usr/bin/google-chrome`.)
5. **Push to `main` only when David says so.** A push to `main` deploys (GitHub Actions → S3 `--delete` sync → CloudFront invalidation). Never upload to S3 by hand. No pull requests.
6. **Before the session ends:** add a "Completed This Session (date)" block at the top of `CHANGELOG.md`, update "What's Live" and "Pending" here, and push it with the batch (David expects this without being asked).

Content rule (David, Nov 19 2026; replaces the Nov 6 rule): this project runs every public study course end to end: research, writing, image sourcing, fact review, build, install and publish, plus the generator, tests and deploy. The Art History Course Builder project keeps only Mode 1 school study packs (`course-study-pack`). Handoff: `iCloud Drive/School v2/Art History Course Builder/HANDOFF - Public courses move to Art Business (Nov 19).md`.

Style rules that apply to every visible change (David, Oct 2026): left-aligned by default, never centered unless asked; fewer words in the UI; menus and pop-ups are floating cards with visible edges, not full-width sheets; a style change made at one screen size is made at all sizes or flagged; no dark mode anywhere. For layout decisions, show options as mockups before writing code; it is fine to look at other artists' and museums' sites for ideas (screenshots as references, never a copy of a specific site).
## What’s Live

|URL                                                 |Purpose                                                                                      |
|----------------------------------------------------|---------------------------------------------------------------------------------------------|
|<https://davidnicholsonart.com>                     |Main entry point / homepage (index.html) — primary public site                               |
|<https://davidnicholsonart.com/gallery.html>        |Public print gallery with cart + checkout. Grid like originals, title only; tapping opens the shared card (`art-card.js` + `site-card.css`, also on originals.html): media strip (painting, wall mockup, video), card-edge arrows between paintings, sizes as rows, add to cart. **Dec 5 2026:** card text is the Square description (a short line in David's words, often blank); image alt, print-page share text and `feed.xml` use the Square custom attribute **Alt Text** (`alt` on `/products`). Fill Alt Text for every new print in Square|
|<https://davidnicholsonart.com/shop.html>           |LEGACY — archived dark-theme gallery; noindexed, banner links to gallery.html. Do not update.|
|<https://davidnicholsonart.com/originals.html>|Originals (Dec 3 2026): image grid; available works show price, then stacked "local delivery" (opens a card; its "contact the artist" emails David, who replies with a Square purchase link) and "buy on etsy" (only while the Etsy listing is live, from `etsyUrl` on `/originals`). **Dec 5 2026:** grid shows price or sold only; buying (local delivery panel, buy on etsy) is in the shared card; `?view=<id>` opens a card; sold works (Square `Original Available` off, not At Gallery) shown faded with a "sold" tag; At Gallery originals hidden|
|<https://davidnicholsonart.com/shipping.html>       |Shipping & returns info                                                                      |
|<https://davidnicholsonart.com/kiosk.html>          |iPad kiosk for art fairs                                                                     |
|<https://davidnicholsonart.com/admin.html>          |Admin dashboard — PIN gated (verified server-side)                                           |
|<https://davidnicholsonart.com/booth.html>          |Booth planner — art fair wall layout tool (noindex, admin-linked). **Nov 26 2026:** originals list sorts by largest (default), smallest or title, size as a bold badge; medium under each title; walls in two rows (Left + Center, then Right) at one scale, with the three coverage cards side by side under them; "See together" pop-out (view only) shows all three walls side by side with the door gap (side-wall width minus center width) left or right of the center wall; door side saved in `wallsJson` as `door`|
|<https://davidnicholsonart.com/prints/{slug}.html>  |Per-product pages with OG tags — redirect to gallery modal                                   |
|<https://davidnicholsonart.com/varied-readings.html>|Varied Readings show page — static blog-style recap (June 2026)                              |
|<https://davidnicholsonart.com/study.html>          |Study landing page — two tabs (Oct 30 2026; art history opens first, technique via `#technique`). **Nov 26 2026:** each tab is a looping carousel (one card, neighbours peeking, arrows + swipe + arrow keys, tap a neighbour to move to it); art history shows the course dates and a sliding tick ruler, starting at Classical Myth; technique has no date. Cards generated by `build-registry.js`. Search across all study courses (Oct 31 2026); menu item "study"|
|Instagram posting (Dec 1 2026)|Meta app "DNA Posting" (Unified Login, development mode): keys in Secrets Manager `dna/meta`, data in DynamoDB `dna-instagram`, photos in S3 `instagram/` (excluded from the deploy sync). Admin Instagram tab (connect, upload with caption, queue, posted). Scheduled `{task:'instagram'}` (EventBridge Scheduler `instagram_post`, Lambda timeout 2 min) posts Tue and Fri 11:00 Central: queue first (photos, carousels of up to 10, or one video as a Reel), else a catalog painting, alternating image and its Reel from `reel-videos/` (9:16 copies of `etsy-videos/` with a silent track, made by `tools/etsy/reels.py`: portrait and square cropped, landscape whole on a blurred copy; rerun it after `video.py`); hashtags `#kcart #kansascityartist` + `IG_TAGS` per painting. A scheduled run that posts nothing emails `NOTIFY_EMAIL` with Meta's error. Admin **Post now** (`POST /admin/instagram/post-now`, lock row `postlock`) posts the next item at once, skipping the 12 h guard (Dec 4 2026). Dec 4 2026: Meta dropped the connection without warning ("API access blocked"); reconnecting from admin fixed it|
|Etsy connection (Nov 29 2026)|Lambda holds an Etsy Seller App connection to shop `davidnicholsonart` (id 25300520): keys in Secrets Manager `dna/etsy`, tokens in DynamoDB `dna-etsy`, helper `etsyApi()` in `index.mjs`, one-time task route `/admin/etsy/task`. 51 print listings, published, in Prints > Giclée, in shop section **Prints** (id 61838094); the 26 original-painting drafts are in section **Original Paintings** (id 61838096), hidden until published (Dec 5 2026; new drafts pass `shop_section_id` in the listing fields, and the `sections` task finds or creates a section by title), titles "{Title}, Fine Art Print", attributes set; mockups at `/etsy-mockups/`, videos at `/etsy-videos/`. Etsy orders sync into the admin sales log as channel Etsy with Etsy's fees (Nov 29 2026)|
|Study pages, all courses (Nov 18 2026)|No "Look at" label and no sub-line under the course name in the outline; search descriptions ("A short illustrated guide to …") per course; registry cards are image + label only|
|Study pages, all courses (Nov 19 2026)|Image JSON-LD (`ImageObject`): `creator`, `license` and `copyrightNotice` come only from each course's `credits.js` (`author`, `licenseUrl`, `copyrightNotice`); null fields are left out; no label-to-URL fallback. `credits.js` carries both new fields for every entry|
|<https://davidnicholsonart.com/study/color-wheel.html>|Color wheel quick tool (Oct 31 2026: unlisted, `noindex`; opened as a pop-up from the "color wheel" bubble at the bottom of the site menu). Home-screen web app `start_url`|
|<https://davidnicholsonart.com/study/color-theory.html>|Color Theory course (Oct 28 2026: 8 parts, 66 pages under /study/color-theory/; concept, history and painting-example pages). Replaced the flashcards; text rewritten Nov 18 2026 (statement, 2–3 plate bullets, example line) **Nov 25 2026:** plate viewer, layout B, thinned to 10 concepts; no site-made diagrams.|
|<https://davidnicholsonart.com/study/pigments-and-materials.html>|Pigments and Materials technique course — Mode 2 rebuild on the technique slide model (Nov 11 2026): one `topen` home + 17 `concept` slides with example paintings, 20 pages + 47 redirect stubs from the Oct 30 pages, 35 images (11.7 MB); image redo Nov 11 afternoon — ten diagrams replaced by public-domain plates, prints and painting details (only `pm-panel` and `pm-layers` kept); text rewritten Nov 18 2026 (statement, 2–3 plate bullets, example line) **Nov 25 2026:** plate viewer, layout B, thinned to 10 concepts; no site-made diagrams.|
|<https://davidnicholsonart.com/study/oil-vs-acrylic.html>|Oil vs Acrylic technique course — Mode 2 rebuild on the technique slide model (Nov 11 2026): one `topen` home + 9 `concept` slides with example paintings, 12 pages + 35 redirect stubs from the Oct 30 pages, 19 images (6.1 MB); image redo Nov 11 afternoon — five diagrams replaced by painting/print details, card image `van-gogh-green-wheat-detail`; text rewritten Nov 18 2026 (statement, 2–3 plate bullets, example line) **Nov 25 2026:** plate viewer, layout B, thinned to 7 concepts; no site-made diagrams.|
|<https://davidnicholsonart.com/study/composition.html>|Composition technique course — Mode 2 rebuild on the technique slide model (Nov 11 2026): one `topen` home + 16 `concept` slides (Dow and Poore plates) with example works, 19 pages + 46 redirect stubs from the Oct 30 pages, 33 images (6.9 MB); text rewritten Nov 18 2026 (statement, 2–3 plate bullets, example line) **Nov 25 2026:** plate viewer, layout B, thinned to 9 concepts; no site-made diagrams.|
|<https://davidnicholsonart.com/study/value-and-light.html>|Value and Light technique course — Mode 2 rebuild on the technique slide model (Nov 11 2026): one `topen` home + 12 `concept` slides with example works, 15 pages + 48 redirect stubs from the Oct 30 pages, 25 images (5.4 MB); Cross plates re-cropped from the University of Toronto scan; text rewritten Nov 18 2026 (statement, 2–3 plate bullets, example line) **Nov 25 2026:** plate viewer, layout B, thinned to 7 concepts; no site-made diagrams.|
|<https://davidnicholsonart.com/color-theory.html>, `/color-theory-app.html`, `/study/color-theory-app.html`|Redirect stubs → /study/color-theory.html (noindex; flashcards retired Oct 28 2026)|
|<https://davidnicholsonart.com/study/art-history/classical-myth.html>|Classical Myth in Art — **Nov 26 2026:** thinned to 7 works on the plate viewer (Greek-key dividers kept), intro image Caravaggio *Bacchus*; 10 pages; works under /study/art-history/classical-myth/greece-to-paris-515-bce-1864/; 85 retired URLs redirect (retired-urls.tsv)|
|<https://davidnicholsonart.com/study/art-history/early-renaissance.html>|Early Renaissance in Italy — **Nov 26 2026:** thinned to 7 works on the plate viewer, intro image Masaccio *The Tribute Money*; 10 pages; works under /study/art-history/early-renaissance/italy-1425-1485/; 15 retired URLs redirect|
|<https://davidnicholsonart.com/study/art-history/high-renaissance.html>|High Renaissance (Mode 2, new course, Nov 20 2026: 16 works, 1 section "Italy, 1481–1538", 1 part; 19 pages, 16 images, 5.6 MB) — opens on its overview; works under /study/art-history/high-renaissance/italy-1481-1538/; after Early Renaissance in Italy, before Japanese Woodblock Prints; painting only (no architecture)|
|<https://davidnicholsonart.com/study/art-history/northern-renaissance.html>|Northern Renaissance — **Nov 26 2026:** thinned to 7 works on the plate viewer, intro image Campin workshop *Merode Altarpiece*; 10 pages; works under /study/art-history/northern-renaissance/northern-europe-1434-1565/; 23 retired URLs redirect|
|<https://davidnicholsonart.com/study/art-history/mannerism.html>|Mannerism (Mode 2, new course, Nov 26 2026: 7 works + intro, 1 section "Italy and Spain, 1518–1588", 1 part; 10 pages, 8 images, 2.4 MB) — plate viewer, thinned text (1–2 sentences + history line); after Northern Renaissance, before Japanese Woodblock Prints; painting only; card image Pontormo Joseph with Jacob in Egypt|
|<https://davidnicholsonart.com/study/art-history/baroque.html>|Baroque (Mode 2, new course, Nov 27 2026: 7 works + intro, 1 section "Europe, 1599–1694", 1 part; 10 pages, 8 images, 2.5 MB) — plate viewer; after Mannerism, before Japanese Woodblock Prints; painting incl. one ceiling fresco (Pozzo); card image Caravaggio Calling of Saint Matthew|
|<https://davidnicholsonart.com/study/art-history/impressionism.html>|Impressionism (Mode 2 rebuild, Nov 7 2026: 18 works, 1 section, 1 part; 21 pages) — opens on its overview; works under /study/art-history/impressionism/paris-1863-1906/; 70 retired URLs redirect (retired-urls.tsv); text rewritten Nov 18 2026 to the slide pattern (lead, two bullets, history line) **Nov 26 2026:** plate viewer, thinned to 7 works, intro image Pissarro Hoarfrost; section "Paris, 1872–1894"; 88 redirect stubs|
|<https://davidnicholsonart.com/study/art-history/japonisme.html>|Japonisme — **Nov 27 2026:** thinned to 7 works on the plate viewer (Whistler Golden Screen, Bracquemond plate, Van Gogh Flowering Plum Orchard, Cassatt The Letter, Toulouse-Lautrec La Goulue, Vallotton The Protest, Dow Boats at Rest), intro image Monet *La Japonaise*; section "Europe and the United States, 1864–1895"; 10 pages; 17 retired URLs redirect; after Impressionism, before Post-Impressionism|
|<https://davidnicholsonart.com/study/art-history/post-impressionism.html>|Post-Impressionism — **Nov 27 2026:** thinned to 7 works on the plate viewer (Seurat Bathers at Asnières, Cézanne Basket of Apples and Mont Sainte-Victoire, Van Gogh Night Café and Starry Night, Gauguin Vision of the Sermon, Toulouse-Lautrec At the Moulin Rouge), intro image Seurat *The Circus*; works under /study/art-history/post-impressionism/france-1884-1906/; 10 pages; 92 retired URLs redirect|
|<https://davidnicholsonart.com/study/art-history/fauvism-and-expressionism.html>|Fauvism and Early Expressionism — **Nov 27 2026:** thinned to 7 works on the plate viewer (Matisse Woman with a Hat, Derain Mountains at Collioure, Kirchner Street, Dresden, Gerstl Self-Portrait, Laughing, Marc Blue Horse I, Kandinsky Composition VII, Schiele Death and Maiden), intro image Matisse *Open Window, Collioure*; section "Paris, Germany, and Vienna, 1905–1915"; 10 pages; 71 retired URLs redirect; Nolde *The Last Supper* held to Jan 2027|
|<https://davidnicholsonart.com/study/art-history/rococo.html>|Rococo — **Nov 26 2026:** thinned to 7 works on the plate viewer, intro image Fragonard *The Meeting*; 10 pages; works under /study/art-history/rococo/france-and-venice-1717-1772/; 13 retired URLs redirect|
|<https://davidnicholsonart.com/study/art-history/neoclassicism.html>|Neoclassicism (Mode 2, Nov 9 2026: 18 works, 1 section "Rome, Paris and London, 1760s–1806", 1 part; 21 pages) — second half of the split; settings `retiredSlugs: ["neoclassicism-and-rococo"]`; its retired-urls.tsv writes the 77 redirect stubs for the old course (76 under /study/art-history/neoclassicism-and-rococo/ plus the old home); text rewritten Nov 18 2026 to the slide pattern (lead, two bullets, history line) **Nov 26 2026:** plate viewer, thinned to 7 works (Hamilton, West, Kauffman, Oath, Labille-Guiard, Marat, Napoleon), intro image Death of Socrates; section "Rome, Paris, and London, 1763–1800"; 95 redirect stubs|
|<https://davidnicholsonart.com/study/art-history/japanese-woodblock-prints.html>|Japanese Woodblock Prints — **Nov 26 2026:** thinned to 7 works on the plate viewer, intro image Hokusai *Red Fuji*; 10 pages; works under /study/art-history/japanese-woodblock-prints/japan-1680s-1880s/; 82 retired URLs redirect|
|<https://davidnicholsonart.com/study/art-history/romanticism.html>|Romanticism (Mode 2 rebuild, Nov 10 2026: 18 works, 1 section "Europe and the United States, 1781–1863", 1 part; 21 pages) — opens on its overview; works under /study/art-history/romanticism/europe-and-the-united-states-1781-1863/; 71 retired URLs redirect (retired-urls.tsv); text rewritten Nov 18 2026 to the slide pattern (lead, two bullets, history line) **Nov 26 2026:** plate viewer, thinned to 7 works, intro image Monk by the Sea; section "Europe, 1781–1844"; 89 redirect stubs|
|<https://davidnicholsonart.com/study/art-history/realism.html>|Realism (Mode 2 rebuild, Nov 10 2026: 18 works, 1 section "Europe and the United States, 1834–1899", 1 part; 21 pages) — opens on its overview; works under /study/art-history/realism/europe-and-the-united-states-1834-1899/; 56 retired URLs redirect (retired-urls.tsv); text rewritten Nov 18 2026 to the slide pattern (lead, two bullets, history line) **Nov 26 2026:** plate viewer, thinned to 7 works, intro image Menzel Iron Rolling Mill; section "Europe and the United States, 1849–1875"; 74 redirect stubs|
|<https://kiosk.davidnicholsonllc.com>               |Legacy URL — still works, same content                                                       |

The site is deployed and working. Push changes to GitHub — deploy is automatic.
**Deploy:** Push to GitHub → GitHub Actions auto-deploys to S3, deploys Lambda, and invalidates both CloudFront distributions in ~60 seconds.


-----

## AWS Infrastructure

|Resource                                             |Value                                                                                           |
|-----------------------------------------------------|------------------------------------------------------------------------------------------------|
|AWS Account                                          |892204037842                                                                                    |
|S3 Bucket                                            |kiosk.davidnicholsonllc (us-east-2)                                                             |
|CloudFront Distribution — davidnicholsonart.com      |E2EJH38GWGPEPG (dbhpvmx9kl58h.cloudfront.net)                                                   |
|CloudFront Distribution — kiosk.davidnicholsonllc.com|E31J8ASEUTGXD9 (d33vrz1flme0j4.cloudfront.net)                                                  |
|SSL Cert — davidnicholsonart.com                     |ACM us-east-1, covers apex + www, auto-renews                                                   |
|SSL Cert — kiosk.davidnicholsonllc.com               |ACM us-east-1, auto-renews                                                                      |
|IAM Role                                             |github-kiosk-deploy — has S3, CloudFront invalidation, and Lambda UpdateFunctionCode permissions|

**CloudFront E2EJH38GWGPEPG behaviors (in order):**

|Precedence|Path           |Origin     |Notes                                                  |
|----------|---------------|-----------|-------------------------------------------------------|
|0         |/products      |API Gateway|Lambda products endpoint                               |
|1         |/hero          |API Gateway|Lambda hero endpoint                                   |
|2         |/image*        |API Gateway|Lambda image proxy — forwards query string             |
|3         |/feed.xml      |API Gateway|Lambda feed endpoint                                   |
|4         |/admin/*       |API Gateway|Lambda admin endpoints                                 |
|5         |/booth-layout* |API Gateway|Booth layout save/load/delete — same-origin avoids CORS|
|6         |/booth-layouts*|API Gateway|Booth layout list endpoint                             |
|7         |/prints/*      |S3         |Per-product OG redirect pages                          |
|8         |/receipts/*    |S3         |Receipt file storage — publicly readable via CloudFront|
|9         |Default (*)    |S3         |All other static files                                 |

**DNS:** `davidnicholsonart.com` is registered with AWS and DNS is in Route 53. Both apex and www point to CloudFront distribution E2EJH38GWGPEPG.

**ACM validation tip:** When requesting a cert, the “Create records in Route 53” button only works if a hosted zone already exists. After setting nameservers, NS records in Route 53 Registered Domains must match the hosted zone NS records exactly — no trailing dots.

**To update any file:**

1. Edit the file
1. `git add . && git commit -m "your message" && git push`
1. GitHub Actions deploys to S3 + invalidates both CloudFront distributions automatically
1. Live in ~60 seconds


-----

## GitHub Actions Auto-Deploy

Fully configured. Push any file to the repo → live in ~60 seconds.

- IAM role: `github-kiosk-deploy` (OIDC, no static keys)
- Repo secret set: `AWS_ROLE_ARN`
- Workflow file: `.github/workflows/deploy.yml`
- Syncs `*.html`, `prints/*.html`, `*.png`, `*.jpg`, `*.xml`, `*.txt`, `*.js`, `*.webmanifest` files to S3, plus `site-*.css` and `study/*.css` (added Oct 26 2026 — narrow includes on purpose, so `--delete` can't touch any other `.css` that may sit in the bucket)
- Zips and deploys `index.mjs` to Lambda function `dna-kiosk`
- Invalidates both distributions: E31J8ASEUTGXD9 and E2EJH38GWGPEPG
- **Generate print pages step:** runs `generate-prints.js` before S3 sync — fetches catalog from Lambda API Gateway URL directly (bypasses CloudFront), writes `prints/*.html` and `hero-pool.js` locally, S3 sync picks them up


- **Site check gate (Nov 6 2026):** `tools/site/check.js` runs first when the push touched pages, study content/generator, shared chrome, the site/Lambda tools, `index.mjs` or the workflow; it fails the deploy before upload. Pushes that only change `admin-sw.js`, images or docs skip it (see the step comment in `deploy.yml`).
-----

## Square

|Item                   |Value                                                                            |
|-----------------------|---------------------------------------------------------------------------------|
|Square Online Store    |<https://david-nicholson-art.square.site>                                        |
|Application ID         |`sq0idp-6D-Q6hGLP9tk-medwFpxvQ`                                                  |
|Production Access Token|Stored in Lambda env var `SQUARE_TOKEN` — see AWS console (do not commit to repo)|
|Location ID            |`LYVD3ZGR3X4KE` — "David Nicholson Art", Roeland Park KS (PHYSICAL). Used by online checkout (`SQUARE_LOC`).|
|Missouri location      |`LHXVQB0QCW9R1` — "Missouri", Kansas City MO (MOBILE, created 2026-09-11). **In-person MO fair sales only — never pass to online checkout.**|
|Sales tax objects      |Kansas 9.35% (Roeland Park location only, `applies_to_custom_amounts: false`); Missouri 4.22% (Missouri location only). Both fixed-rate, product set `all_products`. See "Online sales tax" below.|

**Product URL pattern:**

```
https://david-nicholson-art.square.site/product/{slug}/{ITEM_ID}
```

Slug = item name lowercased, non-alphanumeric replaced with hyphens. Lambda generates this automatically. (As of June 10 2026 the kiosk no longer routes visitors to this URL — QR/email point to davidnicholsonart.com; the Square store remains the commerce backend and `/products` still returns this `url` field.)

**Originals:** Excluded from API/kiosk by detecting single “Default Title” variation.

**Images:** Product images are hosted by Square. No dependency on Shopify CDN.

**Product descriptions:** All 40 prints have customer-facing product descriptions and SEO descriptions entered in Square (completed 2025-03-23). Reference file: `painting-descriptions.md` in repo.
- **Square Payment Links**: use `checkout_options: { ask_for_shipping_address: true }`


-----

## Pinterest

|Item                   |Value                                                                                     |
|-----------------------|------------------------------------------------------------------------------------------|
|Account                |Business account, claimed domain davidnicholsonart.com                                    |
|Domain verification tag|`<meta name="p:domain_verify" content="e2ca69d5bcbd54035f416124bf0b4508">` (in index.html)|
|Feed URL               |`https://davidnicholsonart.com/feed.xml`                                                  |
|Tag advertiser ID      |549769596185                                                                              |

**Notes:**

- Pinterest Tag live in gallery.html — fires 4 events: `pagevisit` (page load), `pagevisit` with `product_id` (product modal open), `addtocart`, `checkout`; all include `click_id` (epik) when present
- Base `pagevisit` on page load only includes `click_id` if `epik` param is present in URL — omits key entirely when absent (Pinterest treats explicit `undefined` differently)
- Conversion source health requires all 3 event types fired by real users in last 30 days — without ad traffic this will stay yellow
- Verified Merchant Program — ✓ verified April 2026
- 3 dead Shopify catalogs exist on Pinterest account — harmless, can’t be deleted without Shopify app
- Share button on product modal links to `/prints/{slug}.html` — Pinterest receives correct image URL and description


-----

## Per-Product Print Pages (`/prints/`)

Static HTML files generated at build time by `generate-prints.js`. One file per product.

**Purpose:** Provide per-product OG tags for Facebook/Pinterest share previews, Google SEO, and ad creative. Without these, all share links show the generic gallery OG image.

**How it works:**

1. `generate-prints.js` runs in GitHub Actions before S3 sync
1. Fetches product catalog from Lambda API Gateway URL directly (not through CloudFront — CloudFront blocks GitHub Actions IPs)
1. Generates `prints/{slug}.html` for each product with OG tags + `window.location.replace()` redirect
1. Redirect URL uses `?view={ITEM_ID}` param — opens the product modal in gallery.html
1. S3 sync uploads `prints/*.html` to S3
1. CloudFront behavior `/prints/*` routes to S3

**Redirect flow:**

- User clicks share link → hits `/prints/beer-drinker.html`
- Browser reads OG tags (Facebook/Pinterest scrape these)
- `window.location.replace()` redirects to `gallery.html?view=ITEM_ID`
- `handleViewParam()` in gallery.html reads `?view=` param and calls `openDetail(idx)` — modal opens
- `history.replaceState` cleans URL to `/gallery.html`

**Important:** `handleViewParam()` must be called BEFORE `handleIncomingProduct()` in `loadProducts()` — `handleIncomingProduct` calls `history.replaceState` unconditionally, wiping the `?view=` param before `handleViewParam` can read it.

**Slug format:** `item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')` — matches between `generate-prints.js` and `openDetail()` share button logic.

**Facebook share preview:** Shows product image and title correctly. Image may appear cropped because paintings are square and Facebook link previews are landscape (1200×630). Not fixable without creating custom cropped OG images per product.


-----

## Lambda (`dna-kiosk`)

|Item           |Value                                                   |
|---------------|--------------------------------------------------------|
|Function name  |`dna-kiosk`                                             |
|Runtime        |nodejs22.x, us-east-1                                   |
|Role           |`arn:aws:iam::892204037842:role/dna-kiosk-role`         |
|API Gateway URL|`https://doqg3wcta7.execute-api.us-east-1.amazonaws.com`|

**Environment variables** (values live in the Lambda console only — never commit secrets to the repo):

```
SQUARE_TOKEN  = Square production access token (see AWS console)
SQUARE_LOC    = LYVD3ZGR3X4KE
SQUARE_APP_ID = Square Application ID (Developer Dashboard) — used by admin.html's Sell window for the POS API handoff; public-safe
SES_FROM      = david@davidnicholsonart.com
NOTIFY_EMAIL  = david@davidnicholsonart.com
API_URL       = https://davidnicholsonart.com
ADMIN_TOKEN   = admin API token (see AWS console)
PASSWORD      = admin.html PIN (see AWS console) — added June 11 2026
```

**`API_URL` is critical:** Controls the domain used when building image proxy URLs (`/image?id=...`). Must be set to `https://davidnicholsonart.com` so image URLs use the CloudFront domain instead of the raw API Gateway domain. Pinterest rejects API Gateway domains in `image_url` fields.

**Endpoints:**

- `GET /products` — fetches Square catalog, excludes originals, returns prints with `id, title, desc, img, rawImg, url, variations, year`, `width` and `height` (the original's Square Width / Height in inches, `null` when unset — the gallery wall draws to scale from these), plus `originalAvail` (raw Square `Original Available` toggle) and `atGallery` (true when the `dna-paintings` record has At Gallery set)
- `GET /originals` — Square items with the `Original Available` toggle true; price is **computed**, not stored per painting: `Math.ceil(width × height × effRate / 50) × 50`, where `effRate = rateLarge` if `rateLarge` is set AND a side ≥ 30”, else base `rate`. Reads both `rate` and `rateLarge` from the `__config__` record so it matches admin.html’s `effectiveRate()` / `retail()`. originals.html fetches this directly from API Gateway (not via CloudFront), so config changes show on next load. Each row carries `atGallery: true` when the painting's `dna-paintings` record has At Gallery set (matched by squareId or normalized title); **both originals.html and booth.html drop those rows client-side** (October 2 2026), so the admin At Gallery dropdown is the switch for hiding a consigned original — leave the Square `Original Available` toggle on. **Fixed June 2026:** previously used only base `rate`, so large paintings (≥30”) ignored the large rate set in admin.
- `GET /feed` and `GET /feed.xml` — returns RSS/XML product catalog for Pinterest/Google; served publicly via CloudFront at `https://davidnicholsonart.com/feed.xml`
- `GET /hero` — returns a single random product with an image `{img, title, id}` — filtered to 2025–2026 prints, falls back to full catalog
- `GET /image?id=X` — proxies Square CDN image to avoid hotlink 403s; query string must be forwarded by CloudFront (Origin request policy: AllViewerExceptHostHeader)
- `POST /send-link` — sends email (SES) with product link (email-only; the `sms`/SNS path was removed June 10 2026)
- `POST /guestbook` — saves to DynamoDB (`dna-guestbook`) + emails [david@davidnicholsonart.com](mailto:david@davidnicholsonart.com); stores `name, email, note, subscribed (BOOL)`
- `POST /checkout` — accepts `{items:[{variation_id, item_id, title, price}]}`, creates Square Payment Link with `ask_for_shipping_address: true`, returns `{checkout_url}`
- **Online sale sync (not an endpoint)** — `syncOnlineOrders()` runs at the start of every `GET /admin/paintings` (8s cap; any Square failure is logged and admin loads anyway) and on the monthly scheduled `{"task":"recurring"}` run. Searches Square orders at `SQUARE_LOC` with a SHIPMENT fulfillment created since `ONLINE_LOG_SINCE` (`2026-09-22T00:00:00Z` — earlier orders were logged by hand; don't move it earlier), keeps paid ones (`isPaidOnlineOrder`: tenders present, `net_amount_due_money` = 0, not CANCELED, no refunds), skips any order that already has a `sync_{orderId}` marker, and `logOnlineOrder()` writes one `dna-sales` row per unit (`id: sq_{orderId}_{n}`, conditional put → idempotent; `channel: 'online'`, pre-tax unit `price`, `squareTxn`, `shipState` = ship-to state, `syncedAt`) and atomically decrements `stock.large/small` (size via `regSizeOf`), then writes the marker row `{id: 'sync_{orderId}', paintingId: '__sync__', syncedAt, logged, unmatched}` in `dna-sales`. **The marker, not the sale rows, is what prevents re-logging** — so deleting or editing a synced sale in admin (e.g. after a refund) never brings it back. `paintingId '__sync__'` matches no painting, so admin never shows markers. Painting matched by Square item ID, then title; unmatched lines are logged to CloudWatch and skipped. `adminUpdateSale` preserves `shipState` and `syncedAt` on edit.
- `GET /booth-layout?id=X` — fetch a saved booth layout from DynamoDB
- `PUT /booth-layout` — save/overwrite a booth layout `{id, title, wallsJson}`
- `DELETE /booth-layout?id=X` — delete a booth layout from DynamoDB
- `GET /booth-layouts` — list all saved layouts `[{id, title, updatedAt}]` sorted newest first
- `GET /admin/register/catalog` — **public** (routed before the `/admin` auth gate). Prints for admin's Sell window: `{prints:[{id,title,img,variations:[{id,name,cents,size}],stock}], appId}`. Excludes originals-only and `Market Item` items. Size comes from the variation name (12×16 mat = large, 8×10 mat = small, else price ≥ $40 = large).
- `GET /admin/register/status?cart=ID` — **public**. `{done:true}` if any `dna-sales` row has that `cartId` (used by the admin window that started a checkout).
- `POST /admin/register/complete` — **public**, `{transactionId, state}` where `state = {l:[[variationId, 'f'|'o', 'KS'|'MO'|'', priceCents], …], r: taxRateMilli, c: cartId}`. Verifies the Square order (POS API transaction ID = order ID) is COMPLETED, < 72h old, and that its total (minus tip) equals the cart prices (Sell-window prices, falling back to the live catalog price if absent) + tax. Then writes one `dna-sales` row per print (`id: sq_{txn}_{i}`, conditional put → idempotent/retry-safe; `channel`, pre-tax `price`, per-line `tax`, `state`, `squareTxn`) and atomically decrements `stock.large/small` on the matched painting.
- `GET /admin/paintings` — all paintings with sales joined
- `POST /admin/paintings` — add painting
- `PUT /admin/paintings/{id}` — update painting
- `DELETE /admin/paintings/{id}` — delete painting + all its sales
- `POST /admin/paintings/{id}/sales` — add sale. Optional `decrementStock: true` decrements print stock server-side with an atomic update. **Which stock depends on the channel:** `channel: 'gallery'` reduces that gallery's record in `dna-gallery-stock` (`galleryName` in the body, defaulting to `DEFAULT_GALLERY` = Phoenix Gallery) and leaves main print stock alone; it never goes below zero, and the response carries `galleryStock: {galleryName, reduced, record, error?}` (`reduced: false` = the gallery had none of that size on record, nothing changed; `error: true` = the stock write itself failed — the sale is still saved). Any other channel reduces `dna-paintings.stock` (can go negative). The Sell window's Log sale always sends the flag; the sale modal (row **+ Log Sale** / edit) sends it for gallery print sales only and still decrements its other sales via its own painting PUT.
- `PUT /admin/paintings/{id}/sales/{saleId}` — edit sale (preserves `tax` and `squareTxn` from the existing row)
- `DELETE /admin/paintings/{id}/sales/{saleId}` — delete sale
- `GET/PUT /admin/config` — `rate` ($/sq in for originals), `printCostSmall`/`printCostLarge` (fixed landed costs, $5/$12), `irsRates` (`{"2026": 0.70, …}`, set in admin Settings → Mileage); stored in DynamoDB `__config__`. PUT is read-merge-write (`...existing.Item`), so unknown fields survive.
- `GET /admin/print-prices` — Square print variations grouped by size (`regSizeOf` on the variation name; originals-only and `Market Item` items excluded): `{large|small: {count, prices:[{cents,count}], items:[{title,cents}]}}`.
- `PUT /admin/print-prices` — `{size: 'large'|'small', cents}` → sets **every** print variation of that size in Square to that price via `/v2/catalog/batch-upsert` (only variations whose price differs). admin.html shows a warning listing every affected print before calling it. **This is a live Square write — changes what customers pay everywhere.** Reads the full catalog with pagination and refuses to change anything if it can't read every page. Verified 2026-09-30 (read-only): all 52 small print variations are $25 and all 52 large are $40.
- `GET /admin/expenses` — returns `{ expenses, mileage, recurring }` from `dna-expenses` table
- `POST /admin/expenses` — add expense record
- `PUT /admin/expenses/{id}` — update expense
- `DELETE /admin/expenses/{id}` — delete expense
- `GET/POST /admin/recurring` — list / add recurring def (`type:'recurring'` in `dna-expenses`)
- `PUT/DELETE /admin/recurring/{id}` — update / delete recurring def
- `POST /admin/recurring/run` — generate missing monthly expenses for all active defs (idempotent)
- **Scheduled (not HTTP):** EventBridge Scheduler `dna-recurring-expenses` invokes the Lambda with `{"task":"recurring"}`; handler runs `generateAllRecurring()` before any HTTP routing
- `POST /admin/mileage` — add mileage entry
- `PUT /admin/mileage/{id}` — update mileage entry
- `DELETE /admin/mileage/{id}` — delete mileage entry
- `POST /admin/expenses/receipt-url` — returns pre-signed S3 PUT URL + final CloudFront file URL; accepts `{ filename, contentType, date, amount, category }`; names file `{date}_{amount}_{category}.{ext}` in `receipts/` prefix

**Jill routes (`/admin/jill/*`, added October 24 2026)** — dispatched by `jillRoute()` *before* the `/admin` auth gate; authenticated by `checkJillAuth()` against env `JILL_TOKEN` (DNA `ADMIN_TOKEN` is rejected here, and `JILL_TOKEN` is rejected on every other `/admin/*` route — tested):
- `POST /admin/jill/verify-password` (public) — checks env `JILL_PASSWORD`, returns `JILL_TOKEN`
- `GET /admin/jill/data` — `{ expenses, revenue, mileage, recurring, config }` (paginated scan via `scanAll()`)
- `PUT /admin/jill/config` — `{ categories?, streams?, mileageRate?, onboarded? }` read-merge-write
- `POST|PUT|DELETE /admin/jill/{expenses|revenue|mileage|recurring}[/{id}]` — type-checked (an id of the wrong type, or `__config__`, 404s)
- `POST /admin/jill/import` — `{ kind: 'expense'|'revenue'|'mileage', rows }`, ≤2000 rows, amounts stored positive, rows tagged `imported: true`
- `PUT /admin/jill/password` — `{ current, next }`; stores `passwordHash` (`scrypt$salt$hash`) on `__config__`, which then **replaces** env `JILL_PASSWORD` (old one stops working; hash is never returned by `/data`). **Forgotten password:** delete the `passwordHash` attribute from the `__config__` item in `jill-expenses` → `JILL_PASSWORD` works again.
- `POST /admin/jill/expenses/receipt-url`, `POST /admin/jill/recurring/run`
- `generateAllRecurring(table = EXPENSES_TABLE)` is now table-aware; the monthly `{"task":"recurring"}` schedule also runs it for `jill-expenses` (wrapped in try/catch so a Jill failure never blocks DNA's run).

**To redeploy Lambda:** Push `index.mjs` to GitHub — deploy is automatic via GitHub Actions.

**Note on images:** Square catalog API returns URLs that 403 in browsers due to hotlink protection. Lambda `/image` endpoint proxies them. All image elements use `referrerPolicy = 'no-referrer'` as a fallback.

**Email sender:** All emails send as `"David Nicholson Art" <david@davidnicholsonart.com>`. Display name set in code; address set via `SES_FROM` env var.


-----

## Google Merchant Center

|Item     |Value                                                       |
|---------|------------------------------------------------------------|
|Account  |Existing account, davidnicholsonart.com claimed and verified|
|Feed URL |`https://davidnicholsonart.com/feed.xml?v=1`                |
|Feed type|Scheduled fetch, daily, XML                                 |

**Notes:**

- Same Lambda `/feed.xml` endpoint used for both Pinterest and Google
- `?v=1` query string required — Google’s URL validator rejected the bare URL without it; bump to `?v=2` etc. to force a re-fetch if needed
- Missing GTIN warnings are expected and acceptable for handmade/art items


-----

## SES (Email)

- Domain `davidnicholsonart.com` verified in SES ✓
- **Production access approved ✓** — guestbook notifications and send-link emails are live
- Sends from `david@davidnicholsonart.com` with display name “David Nicholson Art”


-----

## SMS — retired (June 10 2026)

The toll-free SMS plan was dropped in favor of QR + email. Toll-free verification repeatedly rejected the opt-in as “mandatory not optional” — and for a “text me this link” feature there is no flow where the visitor gets the link *without* opting in, so it could never pass cleanly. The kiosk QR (already present) plus the existing SES email link cover the same need with no carrier dependency.

Cleanup completed this session: toll-free number `+18444767251` released in AWS End User Messaging SMS; Lambda SNS code removed (import, client, `sendSMS`, the `sms` branch in `/send-link`); `AmazonSNSFullAccess` detached from `dna-kiosk-role`. No SMS code or infrastructure remains.


-----

## Email — [david@davidnicholsonart.com](mailto:david@davidnicholsonart.com)

Set up via iCloud+ custom domain. DNS records added to Route 53:

- TXT: `apple-domain=...` verification + SPF record
- MX: `mx01.mail.icloud.com.` and `mx02.mail.icloud.com.` (both priority 10)
- CNAME: `sig1._domainkey` → iCloud DKIM

Sends and receives from Apple Mail on all devices.


-----

## Favicon

- Since Dec 4 2026: a square crop of *Yellow Umbrella* (the café, David's pick), cut from the print TIFF. Sizes: `favicon32.png`, `favicon96.png` (tab), `favicon180.png` and root `apple-touch-icon.png` (home screen), `favicon512.png`. The homepage and shop link all four with `?v=2`; other pages keep their 96/180 tags (same file names).
- Admin uses the same café icon since Dec 5 2026 (`admin-icon.png` 512, `admin-icon-192.png`, `admin-favicon96.png`, all `?v=2` in admin.html, the manifest and the SW precache). Reason: Safari on David's iPhone kept showing the old admin icon for homepage bookmarks even after clearing history (Chrome was correct), so both now match.
- Both files in repo root, deployed to S3 via GitHub Actions
- Tags added to all HTML files


-----

## SEO & Analytics

- **Google Analytics** — Measurement ID: `G-FL5BKJFVXF`, Stream ID: `14175458930`; snippet on all HTML pages
- **Google Analytics linked to:** Google Ads, Google Merchant Center, Google Search Console ✓
- **Google Search Console** — verified via GA tag; sitemap submitted and confirmed fetched
- **Open Graph** — `og-image.jpg` (1200×630, Shuttlecock No. 2) in repo root; OG + Twitter card tags on index.html and gallery.html
- **Per-product OG tags** — `/prints/{slug}.html` files have product-specific title, description, and image for Facebook/Pinterest share previews and Google SEO
- **sitemap.xml** — lists index.html, gallery.html, shipping.html (shop.html removed June 11 2026 — legacy, noindexed)
- **robots.txt** — allows all crawlers, disallows kiosk.html, references sitemap
- **kiosk.html** — has `noindex, nofollow` meta tag; excluded from sitemap
- **Product image alt text** — gallery.html uses Square product description as `alt` text on all images (falls back to title if no description)


-----

## Shopify — Cancelled

Shopify has been cancelled. All product images were already in Square — no image migration needed.

- Facebook/Instagram shops reconnected to Square ✓
- Pinterest shop reconnected via custom feed ✓


-----

## HTML Files

Page-by-page reference (what each page does, how it is built, the artist bio text): `docs/site-pages.md`. Read the section for a page only when the task touches it.

-----

## DynamoDB Tables

|Table              |Purpose                                                                     |
|-------------------|----------------------------------------------------------------------------|
|`dna-paintings`    |All paintings + `__config__` record (stores `rate` and optional `rateLarge`). Records with `marketItem: true` (Boolean) are hidden from Inventory/Prints/Gallery Stock and exist only to anchor manual market sales in the Sales Log — e.g. `manual_sale` for small originals sold at markets. `title` must be String type.|
|`dna-sales`        |Sales records with `paintingId` foreign key + GSI `paintingId-index`        |
|`dna-guestbook`    |Guest book entries                                                          |
|`dna-gallery-stock`|Prints on consignment at each gallery — `id` = `{paintingId}__{Gallery_Name}`, `paintingId`, `galleryName`, `stockSm`, `stockLg`. Edited in the Gallery Stock view; gallery print sales take one off (October 11 2026)|
|`dna-orders`       |Square order records                                                        |
|`dna-expenses`     |Expenses and mileage — single table, `type` field = `expense` or `mileage`  |
|`dna-booth-layouts`|Art fair wall layout plans — `id` (PK), `title`, `wallsJson`, `updatedAt`   |
|`jill-expenses`    |Jill's practice books (expenses-jill-nicholson.html) — single table, `type` = `expense` / `revenue` / `mileage` / `recurring`, plus `__config__` (`categories`, `streams`, `mileageRate`, `onboarded`). PK `id` (String). Never mixed with `dna-*`.|
|`sean-expenses`    |Sean's expenses (expenses-sean-pringle.html) — single table, `type` = `expense` / `revenue` / `mileage` / `recurring`, plus `__config__` (`categories`, `streams`, `mileageRate`, `threshold1099`, `cat1099`, `jobs`, `onboarded`). PK `id` (String). Never mixed with DNA or Jill data.|

All tables: PAY_PER_REQUEST, us-east-1.


-----

## Receipt Storage (S3 + CloudFront)

- S3 prefix: `kiosk.davidnicholsonllc/receipts/`
- Served via CloudFront behavior `/receipts/*` → S3 origin
- Publicly readable via CloudFront — no S3 public access needed
- Filename convention: `{date}_{amount}_{category}.{ext}`
- Jill's receipts: `receipts/jill/{date}_{amount}_{category}_{rand5}.{ext}` via `POST /admin/jill/expenses/receipt-url` (random suffix so same-day/same-amount receipts never overwrite). Already covered by the deploy's `--exclude "receipts/*"` and the `/receipts/*` behavior.
- Pre-signed PUT URL generated by Lambda `POST /admin/expenses/receipt-url`
- Old Hurdlr receipt links (2024–2025) point to Hurdlr’s S3 — may expire eventually
- 2026 receipts: add manually via admin, will get proper CloudFront URLs


-----

## IAM — Key Policies

**`dna-kiosk-role`** (Lambda execution role):

- `dna-dynamodb-paintings` — read/write on `dna-paintings` and `dna-sales`
- `dna-expenses-access` — read/write on `dna-expenses` + S3 PutObject/GetObject on `receipts/*`
- `booth-layouts-access` (inline, added June 2026) — GetItem, PutItem, DeleteItem, Scan on `dna-booth-layouts`

**Note:** `lambda-deploy` user also has a `booth-layouts-access` inline policy — this was added to the wrong entity (deploy user, not execution role) and is harmless but redundant.

**`lambda-deploy` user** (local seed scripts):

- Inline policy covering `dna-paintings`, `dna-sales`, `dna-expenses` — CreateTable, Describe, full CRUD


-----

## Marketing and Social (David, Dec 1 2026)

Claude does the marketing legwork (Instagram, analytics, ads) under these rules:

- **Goal:** sales of prints and originals. Followers and traffic matter only as a route to sales.
- **Spending:** every spend needs David's yes first (launching a campaign, raising a budget, adding a payment method). Budgets: Google Ads about $60/month today; Meta no more than about $60/month. Ad accounts carry a hard spending limit that David sets.
- **Voice:** plain captions, the work and its title, no hype, nothing that reads like AI. No site plug in catalog captions.
- **What counts as working:** sales by source, once GA tracks sales (Pending); until then, visits and engagement.
- **Show announcements:** yes, whenever there is a show; David drops the announcement into the Instagram queue. No separate automated reminder or tracking, since shows are few.
- **Not automated at current volume:** thank-you emails (a handwritten note goes in each package). Revisit if online sales grow.
- **Dropped:** Pinterest (manual pins brought about 5 visits in a year; no plans for ads there).

## Pending — In Order of Priority

### From December 5 2026 (originals, print cards)

- [ ] **Claude: originals feed should re-check Etsy itself** (at most every 10 min) so a newly published Etsy original shows "buy on etsy" without waiting for an admin load. Touches index.mjs: branch, checks, David says push.
- [ ] **New prints:** fill Square Alt Text (literal) and a visible line only if David has one (no studio-note tool, David Dec 5).

- [ ] **Steering cleanup (in progress, layout approved by David Dec 6 2026):** one home per rule, as in "Where things live" at the top. Done Dec 6: map added, Fable/Opus line removed, finished Pending items moved to CHANGELOG, project memory de-duplicated. Still to do: skill edits (push rule and style rules into `dna-kiosk-conventions`, course skills point to it), then remove the style paragraph from Start here; new five-line project instructions and any missing profile lines (David pastes); course handoff docs deleted once each course is live; confidence tags on voice calls still open.


### From December 2 2026 (AWS notice)

- [ ] **David: switch `dna-kiosk` to Node.js 24 before May 30 2027.** AWS Health notice (Dec 2 2026): Lambda ends support for nodejs22.x on May 30 2027 (functions keep running; updating existing functions is blocked from Aug 31 2027, which would stop deploys). Console: Lambda → `dna-kiosk` → Runtime settings → Edit → Node.js 24.x. The handler is already async, so Node 24's removal of callback handlers does not apply. Afterwards load the gallery and admin once; switch back to 22.x if anything breaks.
- [ ] **Claude, after the switch:** set `node-version` in `.github/workflows/deploy.yml` from 20 to 24, update the Runtime row in this doc, and confirm via the AWS connector that no other function in the account uses nodejs22.x.

### From November 29 2026 (Etsy connect)

- [ ] **David: check one of the 8 retried video uploads** for a duplicate video.
- [ ] **David: delete `For Printing/_to_delete/`** in iCloud (temporary 4000 px JPEGs used for the videos).
- [ ] **Square text to check (David):** *Apparition*'s SEO text calls it "Dirt Road"; (prints are signed and dated, confirmed by David Nov 29).
- [ ] **David: photograph each print** (one plain, unedited photo per painting, named for the painting). Etsy requires one per listing; drafts can wait for them. Claude attaches them with the `image` task.
- [ ] **David: weigh one packed 12x16** to replace the 1 lb 4 oz / 18x14x2 estimate on listings (calculated shipping).
- [ ] **Claude: after the first Etsy sale**, compare the recorded fees (`feeLines` on the `sync_etsy_<receiptId>` marker) with Etsy's order page.
- [ ] **Claude: after the Tue Dec 8 11:00 run,** check the log and that the Reel shows in the Reels tab.
- [ ] **Cross-post to the Facebook Page and Threads (David, Dec 4 2026):** API posts don't use the app's cross-post setting. Facebook Page: add Page posting permission to the DNA Posting login and reconnect once; each post also goes to the David Nicholson Art Page (videos as Facebook Reels). Threads: add the Threads use case and its own Connect in admin (separate sign-in; token refreshed about every 60 days by the scheduled run). One run posts to all three; a Facebook or Threads failure never blocks Instagram and the failure email names the platform; the Posted list shows all three. David adds the use cases (Claude gives steps) and signs in once for each. About one session.
- [ ] **Instagram product tags — tabled, keep an eye on it (David, Dec 1 2026):** `{task:'instagram-check'}` returned "(#10) Application does not have permission" for `shopping_product_tag_eligibility` and `available_catalogs`: Unified Login configurations cannot request the shopping/catalog permissions. One app cannot hold both Unified and Facebook Login setups. Route if revisited: a throwaway Meta app on the Facebook Login setup to run the eligibility check first (the shop checks out on davidnicholsonart.com, which Meta's Aug 2023 change may block); only if eligible, move DNA Posting to Facebook Login and rebuild the connect step. Watch Meta's Unified Login changelog for shopping permissions.
- [ ] **Originals on Etsy (David, Dec 3 2026):** live Dec 3 2026: `original` draft task (site price, qty 1, box size/weight from `ETSY_ORIG_BOXES`, map row `orig_<squareId>`), `originalsync` dry-run task, and the sync that runs with the Etsy order sync (ends a listing when the original is sold in admin, toggled off, or At Gallery; relists when it is back; keeps the price in step). Payloads: `tools/etsy/originals.py` (34 ready; Fast Eddy skipped, no standard box). Photos: the scan only, plus the painting's print video (David). Dec 3 2026: 26 drafts created (taxonomy Painting > Oil 112 / Acrylic 106; when_made by year), each with the Square scan and the print video. **Large originals (Dec 5 2026, reverses Dec 3):** Etsy refused the 45 x 35 x 6 box on the calculated USPS profile, so the 8 large originals use the fixed $0 US-only profile "Original Paintings - Free US Shipping" (322596723724); drafts created Dec 5. **Etsy price = site + $200** (`ETSY_ORIG_MARKUP`) for every original. Fast Eddy has no standard box. **Drafts stay unpublished until wall-photo mockups are added (David, Dec 3 2026):** David photographs a framed original on a wall, Claude places each painting at true scale and adds the mockup to its draft, then David reviews and publishes.
- [ ] **David: photograph at least one framed original on a wall** so originals get true-scale mockups like the prints (Dec 3 2026).
- [ ] **David: weigh one packed medium box** to correct the estimated box weights in `ETSY_ORIG_BOXES`.
- [ ] **Later (Claude):** originals on Etsy, Saatchi details, sold-original alert. (Pinterest automation dropped by David, Dec 1 2026.)
- [ ] **Study courses as ebooks (David, Dec 1 2026; low priority):** export the art history and technique courses to EPUB for Apple Books. Plan: a script that builds the book from the course data (text, images, credits, sources) in a reflowing layout (not a copy of the plate viewer), plus cover, title page, contents, and credits/sources at the back. Check image licences before selling (public domain fine; CC BY / BY-SA diagrams need credit as their licences require). Apple Books publishes directly; ISBN not required (Likely). One book with all the courses (David). Open decision: free or paid.
- [ ] **GA4 key events (David, Dec 1 2026):** GA shows 0 key events and $0 revenue for the last year (checkout happens on Square). Send a GA event on Buy / checkout clicks (and on the return from Square checkout, if one exists) and mark it a key event, so traffic sources can be compared by sales, not just visits. Also: tag the Instagram bio link with `utm_source=instagram&utm_medium=bio`.
- [ ] **Ads and analytics access (David, Dec 1 2026), next session(s):** David wants Claude to do the ad legwork directly, with every spend (launch, budget increase, payment method) approved by David first.
  - **Meta ads via the Marketing API** through the DNA Posting app: David creates an ad account in the David Nicholson LLC portfolio with a payment method and an account spending limit, adds `ads_management` + `ads_read` back to the Unified Login configuration, and reconnects choosing the ad account. Claude builds an Ads area in admin (drafts David approves, live campaigns with spend and results, pause), nothing spends without an approve click.
  - **Google Ads developer token:** apply early (Google review); until approved, Google Ads work goes through the built-in browser. Then the same approve-before-spend pattern via the Lambda.
  - **Google Analytics read:** Google's official GA MCP server (read-only): try the Google-hosted endpoint as a claude.ai custom connector first, else run it locally on David's Mac (Python + one-time Google sign-in). Browser access to GA already works (signed in Dec 1 2026).
  - **Google Search Console API (David, Dec 4 2026):** submit `sitemap.xml` automatically after each course install or URL change (replaces the per-course "resubmit sitemap" to-dos), and read indexing and search-performance reports (which course pages bring people in). Needs the site's Google account added as a user on the Search Console property with permission to submit sitemaps; set up with the GA connection. Google's Indexing API is not an option (job postings and livestreams only).
  - Before any ad spend: GA4 key events (above), and review the Google Ads account (702 google / cpc sessions in the last year, no tracked sales).
- [ ] **Refresh token lasts 90 days without use.** The future Etsy jobs keep it alive; if nothing calls Etsy for 90 days, reconnect (steps in CHANGELOG, Nov 29).

### From November 27 2026 (American Scene, 1930s)

- [ ] **American Scene open flags (David):** the Art Institute still marks American Gothic "not public domain" (image is the Google Art Project scan; 1930 US term ended Jan 1, 2026; Wood died 1942) — recheck AIC's flag later; Chichester has no known death year (page shows "born 1891"); Comfort's life dates are SAAM-only; Durston 1889 (SAAM) vs 1897 (NGA); Myers, Chichester, and Whiting have no SAAM label, so their history lines are short. Only 5 of the 57 works in SAAM's 1934 exhibition are CC0, so better-known PWAP paintings (Subway, Snow Shovellers, Baseball at Night) could not be used.

### From November 27 2026 (The Birth of Abstraction)

- [ ] **Birth of Abstraction open flags (David):** Malevich image is MoMA's scan via Commons, color not compared to MoMA (site blocks scripts); Malevich dates 1878–1935 (AIC, Britannica; Tate gives 1879); af Klint has no owner object record (facts from Moderna Museet, Guggenheim Bilbao, MoMAT, Britannica) and the image is Moderna Museet's photo; Dove image 1024 px (Terra). Mondrian swapped Nov 27 to Dallas Museum of Art's Composition with Large Blue Plane (1921) at David's pick; course dates now 1907–1925, old URLs redirect; DMA record is a summary only (facts from the AMICA/DMA record and Google Arts & Culture).

### From November 27 2026 (American Painting)

- [ ] **American Painting open flags (David):** Sloan image is the Phillips's own 1200 px scan (no larger faithful file; the Phillips page's "© ARS" line not carried, work is public domain); Tanner image is the PMA's scan via Commons; Homer is the Met's smaller Snap the Whip (12 × 20 in.), not the Butler version; Sargent height 82 1/8 in. rounded to 82 1/4 by the metric figure.

### From November 27 2026 (Art Nouveau and the Vienna Secession)

- [ ] **Art Nouveau open flags (David):** Mucha JOB dated 1898 (V&A sheet; the Mucha Foundation dates the design 1896), small 20 1/4 × 15 1/4 in. sheet; Grasset life dates 1841–1917 per the V&A (LACMA and swissinfo give 1845); Beardsley image is the 1893 Studio line-block print, not the Princeton drawing; The Kiss dated 1908–09 per the Belvedere; Kiss image is the Belvedere scan via Commons.

### From November 27 2026 (last three courses on the plate viewer)

- [ ] **Open flags (David), Nov 27:** Fauvism section renamed "Paris, Dresden, Munich, and Vienna, 1905–1915" (Nov 27; old work URLs redirect). Blue Horse I also appears in Color Theory (single repeat). Earlier image flags still stand for kept works (Woman with a Hat 1860 px Commons file; Composition VII size from a figure with no units; Mont Sainte-Victoire and Starry Night from Commons).

### From November 25 2026 (technique courses on the plate viewer)

- [ ] **Low-resolution images accepted for now:** the Reni detail (1,069 px) and the translated film-formation diagram (930 px). Replace if a larger open file turns up.
- [ ] **Later:** David may photograph a wet acrylic stroke over a dry one (the Color Shift point now lives in Acrylic Dries). The electron-microscope photo of acrylic particles (`Dispersionspoly PMMA.tif`, CC BY-SA 4.0, Commons) has no slot yet.

### From November 24 2026 (High Renaissance thinning pilot + plate viewer)

- [ ] **Direction (David, Nov 24):** 5–7 works per course; one-to-two-sentence main text; no look bullets; keep the history line; period intro without a sub-line; sizes in inches; Oxford comma. Course-direction notes of Nov 21 (period-theme overview courses, Mannerism, Baroque) are in project memory. Skill edits proposed Nov 24 (study-site-builder fact tiers for nationality and sizes; art-history-course-builder cap and slide model).
- [ ] **Fact standard loosened (David, Nov 24):** a fact goes on a page when a legitimate source states it or several sites agree and nothing credible contradicts it; museum wins conflicts; rank and influence claims need a named source; image rights stay strict. Skill edit proposed (study-site-builder §3). High Renaissance: fact review round 3 done, six wording fixes applied, School of Athens size and the intro's three cities accepted under this standard, Assumption image settled. Left: the Perugino intro image has no line saying why a 1481–82 work opens the course; Doni image is from the Uffizi's own site (public domain under our rule).

### From November 21 2026 (Northern Renaissance)

- [ ] **Northern Renaissance open flags:** 24 slides (over the 20 cap, his instruction); Ghent image pre-restoration, size from Smarthistory, no nationality; Isenheim has no size or inventory number, two slides for one work; medium unstated for the Munich Dürers and the Bruegels; approximate color corrections (St Luke, Descent, Hare, Wedding) and unchecked color (St Anthony, both Grünewalds); "The Ambassadors" and "Young Hare (Feldhase)" not the museums' exact titles; Prado Descent (mirror, no link on the Sources page), Lisbon, von Einem and the Unterlinden dossier read from mirrors or summaries; Portinari, Descent and Peasant Wedding dates hedged or chosen; course label unsourced, "glaze" defined but unused; Four Apostles composite, black corners on stepped plates, Man in a Red Turban frame cropped; Holbein added from outside the school course.

### From November 19 2026 (image rights; public courses move here)

- 52 images have null `licenseUrl` because their source pages do not link a rights statement; David decided Nov 19 not to restore a fallback. Not a task.

### Process and tooling backlog (David, Nov 6 2026) — not started

Agreed in a process review. Quality gates (fact review, paraphrase check, best-of-three images, David's approval before `main`) are not to be automated or shortened. Order below is the agreed sequence.


### From November 11 2026, later afternoon (Composition Mode 2; course switcher)

- [ ] **Composition open flags (David):** *The Harvesters* repeat cleared (now only in Oil vs Acrylic); Armatures uses Andrea del Sarto, *Holy Family with the Young Saint John* (Met 22.75); allowed single repeats with art history courses (Great Wave and Plum Estate — Japanese Woodblock Prints; Cassatt — Impressionism; *Death of Socrates* — Neoclassicism; *The Oxbow* — Romanticism); every concept image is a Dow (1914) or Poore (c. 1915) plate at Gutenberg size, six under 500 px, not upscaled; Radial Balance and the second examples (*Alba Madonna*, *Paris Street*, *Night Watch*) cut; inches rounded to the nearest quarter; symmetry (Colonna Altarpiece), balance (Cassatt) and rhythm (*Sudden Shower*) are readings of the images, not museum text.
- [ ] **Impressionism course description says "in eighteen works"** (outline rail subtitle) — a count phrase banned Nov 7 2026; course text; fixed in this project since Nov 19 2026.

### From November 11 2026, afternoon (Oil vs Acrylic Mode 2)

- [ ] **Oil vs Acrylic open flags (David):** Rembrandt *Lucretia* (NGA, CC0) for Impasto — attribution questioned by the Rembrandt Research Project (2015), NGA keeps it as Rembrandt; Velázquez *Philip IV* (Prado P001182) for How Oil Ages — Prado record not opened, facts from Gallagher, Met Journal 45 (2010), image a Commons PD-Art file; *Umbrella, Reverie* carries Color Shift as It Dries on David's own account (Nov 11), both his paintings credited as his copyright; diagrams and carried paintings 1200 px. Image redo (Nov 11, later): Ostade print dated ca. 1667 (Met) vs ca. 1647 (Morgan impression), no date on the slide; `chaperon-craquelure` is 1088 × 1116 px; Rembrandt *Flora* considered for Painting Over and dropped. Repeats with Color Theory (*The Milkmaid*) and Pigments and Materials (Rembrandt 1659) cleared.

### From November 11 2026, midday (Value and Light Mode 2)

- [ ] **Value and Light open flags (David):** painting details used as concept images (Morisot, Wright, Rembrandt *Aristotle*, Caravaggio *Calling*; about 650–800 px); Prud'hon drawing as the Direction of Light example; Morisot *Summer's Day* also in Impressionism (allowed) and on loan to the Hugh Lane 2026–31; Sánchez Cotán size from the Meadows Museum (San Diego record behind a bot gate); Sorolla facts from AMACI (no Ca' Pesaro record); Caravaggio in situ, no museum record; paintings and Merrifield plates 1200 px.

### From November 11 2026 (Pigments and Materials Mode 2)

- [ ] **Pigments and Materials open flags (David):** Rembrandt *Self-Portrait* (1659, NGA) repeat resolved — removed from Oil vs Acrylic at its Nov 11 rebuild; image redo (Nov 11, later) left 2 diagrams (`pm-panel`, `pm-layers`); Sargent and Degas crops chosen to show technique (Degas: seat, cloth and floor; Sargent: model's hip and legs); Blacks engraving (1906 French school book, Commons) not checked against a scan of the book; most example paintings 1200 px; Giotto binder "Tempera" per NGA (egg not confirmed, page makes no egg claim); Arlanza lion not confirmed as true fresco; *Magdalen Reading* image from an aggregator, colour not checked against the National Gallery; cochineal engraving undated (Wellcome); Liotard size from the Getty record; slides run about 85–115 words.

### From November 9 2026, late afternoon (Rococo + Neoclassicism split)

- [ ] **Rococo open flags (David):** Wieskirche interior plate (CC0, only free candidate) is dim and slightly soft; Boucher *Le Déjeuner* 1440 px (Louvre caps at 1500).
- [ ] **Neoclassicism open flags (David):** Kauffman *Cornelia* 1538 px (VMFA). Napoleon plate colour-corrected Nov 6 to the Malmaison photo (no action). Marat size from the museum's cm (165 × 128) rounded to the nearest quarter inch.
- [ ] **Card dates overlap** (Rococo 1710s–1770s, Neoclassicism 1760s–1800s): deliberate.
- [ ] **Generator:** `build-course.js` now accepts an optional settings key `retiredSlugs` (old slugs in the same lane whose URLs a course redirects). The old slug `neoclassicism-and-rococo` is retired for good; its stubs are rebuilt with every Neoclassicism build.

### From November 9 2026, afternoon (Fauvism and Early Expressionism Mode 2)

- [ ] **Fauvism open flags (David):** Kirchner *Self-Portrait as a Soldier* plate (2400 px) from a press page, colour not checked against a museum image; *Woman with a Hat* is an 1860 px Commons file from an older SFMOMA URL, not a museum-supplied scan; Gerstl *Self-Portrait, Laughing* dated 1908 per the Belvedere (a chronology gives 1907); *Composition VII* size "about 79 × 118 in." from a Tretyakov "200 x 300" with no units; work slides run 94–146 words; *English Step Dancers* shown with full sheet and margins.
- [ ] **Nolde, *The Last Supper* (release Jan 2027):** scheduled task "Nolde page: ready to publish" fires Jan 2 2027. Held text is in the old page model; the course-builder project rewrites it as a Mode 2 slide (Look-at bullets from the plate, two review rounds), then this project adds slide, credit and source on a branch, inserted chronologically after *Street, Dresden*.

### From November 9 2026 (Post-Impressionism Mode 2)

- [ ] **Post-Impressionism open flags (David):** Van Gogh *Self-Portrait* facts from the Orsay-supplied Google Arts & Culture page (Orsay record unreachable; RF 1949 17 unverified, not on the page); *Mont Sainte-Victoire* plate is a Commons PD-Art file from an NGA 2006 exhibition page, not a museum scan; *The Starry Night* plate from Commons' 1920 px rendition of the GA&C scan; *The Talisman* source only 1606 × 2063 px; *The Sleeping Gypsy* plate now MoMA's GA&C scan (cooler, darker than the Oct file); work slides run about 95–120 words; *Divan Japonais* shows the poster's paper margin (kept).

### From November 7 2026, evening (Classical Myth Mode 2)

- [ ] **Classical Myth open flags (David), plate rebuild Nov 26 2026:** no scale box on the krater or the Venus de Milo (3D objects; height only, and the statue photo shows the torso only); Rubens nationality and dates and the Titian dates confirmed by the round 1 reviewer (Britannica, museum pages), not in the Mode 2 Ledger; Met page text for Moreau not re-read (429), line supported by the Met API and round 2.
- [ ] **Count in credits meta description:** all 13 course settings files have a `creditsDescription` template with `{count}`. Not changed.

### From November 7 2026 (Impressionism Mode 2 + title pages)

- [ ] **Title pages are thin in the 12 other courses:** part overviews now show only their one-sentence summary (the works lists were removed). Add a second paragraph or a few bullets per overview in the slide editor, or as each course gets its Mode 2 rebuild. Classical Myth (Mode 2) has a home paragraph.
- [ ] **Impressionism open flags (David):** *The Child's Bath* (toddler bare from the waist up, kept); *Summer's Day* on loan to the Hugh Lane 2026–31 while `det` says National Gallery, London; *White Frost* image is a scan of a printed reproduction; catalogue raisonné numbers unverified (not shown on pages). Ten leads open with the artist's name, nationality and dates.
- [ ] **Slide editor on David's Macs:** MacBook Air has the clone; `edit-course` is to be switched to `source ~/kiosk/tools/study/edit-course.zsh` and a fine-grained GitHub token (kiosk, Contents read/write) made before the first send (README).

### Older open items (from September–October 2026)

_David's instruction: don't track his tax filings or remind him to log sales — this list is for build/verification work only._

**Sales tax (online)**

- [ ] **First print price change through Settings:** after "Yes, update Square", spot-check a few prints in the Square Dashboard and on gallery.html.
- [ ] **Re-verify the Square doc claims** from the voice session (payment links can't do destination tax; auto-apply uses the location rate). Current orders show $0 tax, so also confirm *why* the Kansas tax isn't attaching to payment-link orders — so it doesn't start charging out-of-state buyers 9.35% after a Square or settings change.
- [ ] **Watch Square** for destination-based tax on payment links / Checkout API. Revisit this decision if it ships.
- [ ] Invariant to keep: online checkout must never pass the Missouri location `LHXVQB0QCW9R1`.

**Gallery checkout (`gallery.html` + `index.mjs`)**

- [ ] **First real online order after deploy:** open admin — the green "New online sale logged" banner should appear; confirm the Sales Log row (channel Online, right size/price) and stock went down. If nothing appears, check CloudWatch for `Online order sync` lines.
- [ ] **Refund handling:** if an online order is refunded *after* it synced, delete its sale row(s) in admin and add the stock back by hand; the sync won't re-log it. Refunds before the first sync are skipped automatically.
- [ ] **If you ever log an online sale by hand after Sept 22, it will double up** with the synced row (different IDs). Let the sync do online sales.

**Originals page (`originals.html`)**

- [ ] **Correct Square Width/Height values (David).** The dropdown picks up fixes automatically. David expected 30 × 40, 30 × 30, 22 × 28, 18 × 24, 11 × 14, and one oddball. Live `/originals` (2026-09-30) has 13 sizes:

  |Size   |Count|Paintings|
  |-------|-----|---------|
  |30 × 40|6|Beer Drinker, Evening Walkers, Blue Goose, Umbrella Reverie, Side Street Suburbs; Yellow Umbrella (40 × 30)|
  |33 × 37|1|Fast Eddy|
  |30 × 30|2|U.S. 380; A Walk in Blue and Green|
  |24 × 28|1|I-35 No. 1|
  |22 × 28|12|Junction, Outside of Town, Terminal, KS Wind Farm No. 1, KS Wind Farm No. 2, The Tuntre, Waverly Church, Wayside, Johnson Drive 6 am, Johnson Drive 6:01 am; U.S. 50 East, I-435 Exit 81 (28 × 22)|
  |20 × 24|2|Apparition; Errands (24 × 20)|
  |18 × 28|1|U.S. 380, TX (28 × 18)|
  |18 × 24|9|Off Maple Street, Shuttlecock No. 4, For the Next Hour, I-35 No. 2, Two Dogs, Birdhouse X-Mas 24, On Main, Strasser Hardware, Coming Home|
  |16 × 20|1|Suburbs|
  |14 × 18|3|Santa Fe Trail; Sunflower No. 1; Sunflower No. 2|
  |16 × 16|1|Historic Marker, Eve Ball|
  |11 × 14|1|Old Mission United|
  |12 × 12|1|Resurrection Lilies|

  Either some Square Width/Height values are wrong (fix in Square), or the dropdown lists every size present. Decide before building. Generating the list from the data would keep it correct as paintings sell.
- [ ] **On an iPhone, check the color wheel pop-up from the menu bubble (Oct 31 2026), on a shop page and a study page:** drops down from the top, every control responds to one tap (especially "+ Mix" and the sliders), Back and Close return to the same lesson.
- [ ] **Admin dimensions for Alley, Western Auto / Commuter / Fast Eddy** — fix in admin to match Square (16 × 20, 30 × 30, 37 × 33) if they're wrong there; originals.html reads Square, admin inventory reads `dna-paintings`.
- [ ] **Fast Eddy SEO description in Square** describes another painting — rewrite it.
- [ ] **Print card share buttons go stale on next / previous (found October 3 2026).** `slideNav()` calls `populateDetail()` but not the share-row code in `openDetail()`, so Pinterest / Facebook share the first-opened print. Fix: move the share-row build into a helper and call it from both, as `renderOriginalRow()` now does.
- [ ] **Market items reachable from a print card (found October 2 2026).** `/products` returns "Market Item $40" and "Market Item $25" (no year, single `Regular` variation). `renderGrid()` skips no-year products, so they are **not** in the gallery grid (51 cards of 53 products), but `slideNav()` cycles the full `products` array, so next/previous arrows and swipe in a print card reach them and they can be added to the cart. Fix options: drop them from `/products` in `index.mjs`, or filter no-year items out of `products` in gallery.html (check kiosk.html, which also reads `/products`, before changing the endpoint). David to decide.

- [ ] **Move the main-site pages onto `site-tokens.css`** (David, Oct 26 2026). Today each main page carries its own `:root` colors inline; the study pages already read `site-tokens.css` (light only). Swap each page's inline token block for the shared file and check each page looks unchanged. After that, a site-wide color or font change is one edit. (Dark mode for the main site was dropped Oct 27 2026 — David changed his mind.)
- [ ] **Move the main-site pages onto the shared top bar** (`<nav data-chrome-nav>` + `site-bar.js`), one page at a time. Index and gallery have their own bar variants (index pill + easter egg; gallery cart button opens the cart) — decide how the shared bar handles those first.
- [ ] **Square: fix "original oil painting" in SEO descriptions** (added Oct 30 2026, found while building the Oil vs Acrylic course). 27 of 30 Square listings say "original oil painting" in their SEO description while the Medium custom attribute says "Acrylic on Canvas". Square is the canonical catalog, so the wrong medium flows to the gallery, print pages and Merchant Center. Pull the listings, show David the before/after per item, and write only after his yes.
- [ ] **Review the Google Analytics setup, and walk David through what GA can tell him** (added Oct 26 2026). Check that every public page (including the new study pages) reports to `G-FL5BKJFVXF`, that the stream and Search Console link are healthy, then a short guided tour: traffic sources, which pages and prints get looked at, art-fair QR scans, and whether ad clicks show up. Teach-as-you-go, not a report.

### Ongoing

- [ ] **Pinterest Ads** — ~$30/day minimum, paused (too expensive for now)
## On the Horizon

- **Newsletter + mailing list manager** — MailerLite vs. custom SES; `/unsubscribe` endpoint; low priority


-----

## Cloudflare Note

`davidnicholsonllc.com` was previously on Cloudflare. Cloudflare injects email obfuscation scripts. Workaround: all mailto links use split-string JS (`'mai'+'lto:...'`). **Do not use plain `href="mailto:..."` links anywhere.**


-----

## iPad Art Fair Setup

1. Open <https://davidnicholsonart.com/kiosk.html> in Safari
1. Let all prints load on good WiFi (populates offline cache)
1. Safari → Share → Add to Home Screen
1. Settings → Accessibility → Guided Access to lock iPad to kiosk
## iPhone Admin Setup

1. Open <https://davidnicholsonart.com/admin.html> in Safari
1. Safari → Share → Add to Home Screen
1. Opens full-screen as “DNA Admin” with orange DN icon
1. Launches directly to Expenses & Mileage tab — tap + Add Expense to log immediately
1. Full admin (all tabs) always available by opening admin.html in Safari directly


-----

## Contacts & Accounts

|Service              |Detail                                                                                   |
|---------------------|-----------------------------------------------------------------------------------------|
|Instagram            |@dave_nichol_son                                                                         |
|Personal email       |[david@davidnicholsonart.com](mailto:david@davidnicholsonart.com) (iCloud+ custom domain)|
|Notification email   |[david@davidnicholsonart.com](mailto:david@davidnicholsonart.com)                        |
|Send-from email      |[david@davidnicholsonart.com](mailto:david@davidnicholsonart.com)                        |
|Square Online        |<https://david-nicholson-art.square.site>                                                |
|GitHub repo          |<https://github.com/h4jq7z68d9-david/kiosk>                                              |
|Google Analytics     |G-FL5BKJFVXF, Stream ID 14175458930                                                      |
|Google Search Console|davidnicholsonart.com, verified via GA tag                                               |
