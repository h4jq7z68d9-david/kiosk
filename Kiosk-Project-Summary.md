# Kiosk Project Summary

## Start here (every session) — added Nov 6 2026

**Where things live (one home per rule; David, Dec 6 2026).** When a rule changes, change it only in its home.
- How Claude works in general (ask first, 2–3 directions, change only what's asked, confidence tags, writing style): David's claude.ai profile preferences. David edits these; Claude drafts the text.
- Procedure (how to build, check, install, push): the skills. `dna-kiosk-conventions` for the site, `study-site-builder` plus a course builder for courses, `dna-voice-and-marketing` for any copy (descriptions, captions, statement, bio, ads), `dna-catalog-and-sales` for Square, Etsy, inventory, pricing and listings.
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

## What’s Live

|URL                                                 |Purpose                                                                                      |
|----------------------------------------------------|---------------------------------------------------------------------------------------------|
|<https://davidnicholsonart.com>                     |Main entry point / homepage (index.html) — primary public site                               |
|<https://davidnicholsonart.com/gallery.html>        |Public print gallery with cart + checkout. **Dec 6 2026:** add to cart confirms in the card ("view cart and checkout" / "continue shopping"); the cart takes the ship-to address and shows USPS shipping and Kansas tax (from `/quote`) before Square; GA4 events add_to_cart, begin_checkout, purchase. Grid like originals, title only; tapping opens the shared card (`art-card.js` + `site-card.css`, also on originals.html): media strip (painting, wall mockup, video), card-edge arrows between paintings, sizes as rows, add to cart. **Dec 5 2026:** card text is the Square description (a short line in David's words, often blank); image alt, print-page share text and `feed.xml` use the Square custom attribute **Alt Text** (`alt` on `/products`). Fill Alt Text for every new print in Square|
|<https://davidnicholsonart.com/shop.html>           |LEGACY — archived dark-theme gallery; noindexed, banner links to gallery.html. Do not update.|
|<https://davidnicholsonart.com/originals.html>|Originals (Dec 3 2026): image grid; available works show price, then stacked "local delivery" (opens a card; its "contact the artist" emails David, who replies with a Square purchase link) and "buy on etsy" (only while the Etsy listing is live, from `etsyUrl` on `/originals`). **Dec 5 2026:** grid shows price or sold only; buying (local delivery panel, buy on etsy) is in the shared card; `?view=<id>` opens a card; sold works (Square `Original Available` off, not At Gallery) shown faded with a "sold" tag; At Gallery originals hidden|
|<https://davidnicholsonart.com/shipping.html>       |Shipping & returns info                                                                      |
|<https://davidnicholsonart.com/kiosk.html>          |iPad kiosk for art fairs                                                                     |
|<https://davidnicholsonart.com/admin.html>          |Admin dashboard — PIN gated (verified server-side)                                           |
|<https://davidnicholsonart.com/booth.html>          |Booth planner — art fair wall layout tool (noindex, admin-linked). **Nov 26 2026:** originals list sorts by largest (default), smallest or title, size as a bold badge; medium under each title; walls in two rows (Left + Center, then Right) at one scale, with the three coverage cards side by side under them; "See together" pop-out (view only) shows all three walls side by side with the door gap (side-wall width minus center width) left or right of the center wall; door side saved in `wallsJson` as `door`|
|<https://davidnicholsonart.com/prints/{slug}.html>  |Per-product pages with OG tags — redirect to gallery modal                                   |
|<https://davidnicholsonart.com/varied-readings.html>|Varied Readings show page — static blog-style recap (June 2026)                              |
|Study section (study.html, all courses, color wheel)|Study courses are finished (David, Dec 6 2026). How they work, what is live, and accepted notes: `docs/study-courses.md`.|
|Instagram posting (Dec 1 2026)|Meta app "DNA Posting" (Unified Login, development mode): keys in Secrets Manager `dna/meta`, data in DynamoDB `dna-instagram`, photos in S3 `instagram/` (excluded from the deploy sync). Admin Instagram tab (connect, upload with caption, queue, posted). Scheduled `{task:'instagram'}` (EventBridge Scheduler `instagram_post`, Lambda timeout 2 min) posts Tue and Fri at a varying time between 6:00 and 7:00 am Central (Dec 11 2026, David; set by Claude: `cron(0 6 ? * TUE,FRI *)` with a 60-minute flexible time window; Scheduler picks the time within the window): queue first (photos, carousels of up to 10, or one video as a Reel), else a catalog painting, alternating image and its Reel from `reel-videos/` (9:16 copies of `etsy-videos/` with a silent track, made by `tools/etsy/reels.py`: portrait and square cropped, landscape whole on a blurred copy; rerun it after `video.py`); hashtags `#kcart #kansascityartist` + `IG_TAGS` per painting. A scheduled run that posts nothing emails `NOTIFY_EMAIL` with Meta's error. Admin **Post now** (`POST /admin/instagram/post-now`, lock row `postlock`) posts the next item at once, skipping the 12 h guard (Dec 4 2026). Dec 4 2026: Meta dropped the connection without warning ("API access blocked"); reconnecting from admin fixed it|
|Etsy connection (Nov 29 2026)|Lambda holds an Etsy Seller App connection to shop `davidnicholsonart` (id 25300520): keys in Secrets Manager `dna/etsy`, tokens in DynamoDB `dna-etsy`, helper `etsyApi()` in `index.mjs`, one-time task route `/admin/etsy/task`. 51 print listings, published, in Prints > Giclée, in shop section **Prints** (id 61838094); the 26 original-painting drafts are in section **Original Paintings** (id 61838096), hidden until published (Dec 5 2026; new drafts pass `shop_section_id` in the listing fields, and the `sections` task finds or creates a section by title), titles "{Title}, Fine Art Print", attributes set; mockups at `/etsy-mockups/`, videos at `/etsy-videos/`. Etsy orders sync into the admin sales log as channel Etsy with Etsy's fees (Nov 29 2026)|
|Study pages, all courses (Nov 18 2026)|No "Look at" label and no sub-line under the course name in the outline; search descriptions ("A short illustrated guide to …") per course; registry cards are image + label only|
|Study pages, all courses (Nov 19 2026)|Image JSON-LD (`ImageObject`): `creator`, `license` and `copyrightNotice` come only from each course's `credits.js` (`author`, `licenseUrl`, `copyrightNotice`); null fields are left out; no label-to-URL fallback. `credits.js` carries both new fields for every entry|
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

Rules for pricing, tax, gallery and fair sales, new prints, Etsy and originals: the `dna-catalog-and-sales` skill. This section keeps only IDs and how the integration is wired.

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
|Runtime        |nodejs24.x, us-east-1 (switched by David Dec 12 2026)    |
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
- `POST /checkout` — accepts `{items:[{variation_id, …}], address?}`, creates a Square Payment Link (Kansas location only) with `ask_for_shipping_address: true` and returns `{checkout_url}`. With an address (gallery cart, Dec 6 2026): prefills it on Square's page, adds USPS shipping as `checkout_options.shipping_fee` (replaces Square's $8 flat rate; verified by David), and for KS adds Kansas sales tax at the ship-to rate (`KS_RATES`, city + ZIP) as an order tax. Without one (legacy shop.html): as before.
- `POST /quote` (Dec 6 2026) — `{items:[{variation_id}], zip, state, city}` → `{subtotal, shipping, tax, taxRate, total, zone, weightOz}` in cents, priced from Square; the cart's shipping and tax lines. Shipping: USPS Ground Advantage retail by zone (`USPS_ZONES_662`) and weight (mailer + prints, `SHIP_*_OZ`), table `USPS_GA_RETAIL`.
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

- **Google Analytics** — Measurement ID: `G-FL5BKJFVXF`, Stream ID: `14175458930`; snippet on all public HTML pages (the six show pages added Dec 6 2026)
- **Instagram bio (Dec 6 2026):** one link, the homepage; Instagram auto-tags it `utm_source=ig&utm_medium=social&utm_content=link_in_bio` (no manual UTM)
- **GA4 ecommerce events (Dec 6 2026):** gallery.html sends `add_to_cart`, `begin_checkout` (navigates to Square after GA confirms or 800 ms) and `purchase` on the `?success=1` return (`transaction_id` = Square's `orderId`, value from the saved cart; feed checkouts via `/cart` arrive with no cart, so no value). originals.html sends `etsy_click` (buy on etsy) and `generate_lead` (local delivery's contact the artist). Key events: `purchase` (on); the other three to be starred once they arrive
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

Page-by-page reference (what each page does, how it is built, the artist bio text): `docs/site-pages.md`. Study courses (finished Dec 6 2026; how they work, what is live, accepted notes): `docs/study-courses.md`. Read the section for a page only when the task touches it.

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

**`claude-mcp` user** (Claude's AWS connector): AWS `ReadOnlyAccess` plus policy `dna-claude` — item writes on the dna tables, and since Dec 11 2026 (David): update only on the three existing schedules (`instagram_post`, `schedule_daily`, `recurring_expense`) with PassRole for the scheduler role, CloudFront invalidations on both distributions, invoke `dna-kiosk`, and point-in-time recovery on the record tables. No IAM, DNS, secrets, CloudFront config, Lambda config, S3 writes or deletes of resources.

**Point-in-time recovery** (Dec 11 2026): on for `dna-paintings`, `dna-sales`, `dna-expenses`, `dna-gallery-stock`, `jill-expenses`, `dna-etsy`, `dna-instagram`, `dna-booth-layouts` (35 days of restore points). S3 versioning is off (not yet decided; the deploy sync uses `--delete`).

-----

## Marketing and Social

Voice, captions, hashtags, ads and spending rules: the `dna-voice-and-marketing` skill (moved there Dec 6 2026).

## Pending — In Order of Priority

### Site bugs

- [x] **Lightbox doesn't switch images (David, Dec 8 2026):** fixed Dec 11 2026 — it was the print/originals card's full view (`#ac-full` in `art-card.js`), which had no way to step; now ‹ › buttons at every size and arrow keys (swipe unchanged).

### Priority (David, Dec 6 2026): Google and ads automation

- [ ] **Ad budget rule (David, Dec 12 2026):** Meta, Google and Etsy Ads at $50/month each ($150 pool). Every two weeks (next: Dec 26 2026, then Jan 9 2027) Claude compares cost per site visit (cost per sale once sales come in) and proposes moving up to $25/month from the weakest to the strongest; none below $25; every increase approved by David first. Google set to $1.50/day by David Dec 12 (in his own browser; admin field steps by 0.50; `googleMonthly` yardstick 60 → 50 by Claude). Etsy Ads: David sets $2/day (about $61/month, his chosen exception to the $50), prints first. Meta: next carousel after the current one ends (~Dec 16) drafted at ~$1.65/day for David's approval.

- [ ] **Ads and analytics access (David, Dec 1 2026), next session(s):** David wants Claude to do the ad legwork directly, with every spend (launch, budget increase, payment method) approved by David first.
  - **Meta ads via the Marketing API:** connected Dec 7 2026 (ad account 1111710484053024, $50/month limit, `ads_settings` row written). Admin **Ads** tab live Dec 7 2026 (single and carousel drafts). First draft written Dec 7: `ad_20261207_2026prints`, carousel of five 2026 paintings (U.S. 50 East, Junction, Errands, Fluffy, Off Maple Street; David), square images in `/meta-cards/` (renamed from `ad-images/` Dec 7: content blockers hide `ad-` names), KC 30 mi, 25–65, $5/day × 10 days; **launched by David Dec 7 2026 7:43 pm** (campaign 120251901457830509). DNA Posting app published (live mode) Dec 7 so ads could run (Meta refuses ads from a development-mode app). Claude can write drafts (`dna-instagram` added to `dna-claude` DynamoItemWrite, Dec 7). Ad calls use the DNA_Ads system-user token (`dna/meta-ads`), not the posting login. First launch failed at the creative step (app in development mode; half-built campaign marked deleted), succeeded after publishing.
  - **Google connection (Dec 7 2026):** developer tokens are being retired (Sept 2026); Ads API access now sits on Cloud project "API Project" (api-project-101350896106), **Explorer access approved**. OAuth app "DNA Admin" published (External, in production; privacy link https://davidnicholsonart.com/privacy.html); client "DNA Admin Lambda" in Secrets Manager `dna/google`, readable by `dna-kiosk-role` (`google-secret-read`). One sign-in covers Ads, Analytics (read) and Search Console; "Connect Google" in the Ads tab; **connected Dec 7 2026** (all three permissions). Google Ads in the Ads tab (Dec 7 2026, David approved the layout): customer 379-679-7636 and a $60 yardstick on `ads_settings` (googleCustomerId, googleMonthly); this month's spend beside Meta's, Google campaigns in the list with Pause/Resume (REST v26, no developer token). Next: GA reads, then Search Console sitemap submits; Google drafts and ad-receipt expenses later (David).
  - **Google Analytics read (Dec 7 2026):** admin Analytics tab built (direction B) on branch `analytics-panel`, `GET /admin/traffic`; see CHANGELOG. Print views count from its deploy (`view_item`). Business-card scans: next card order points its QR at `card.html` (David). Live Dec 7 2026; David enabled the Analytics Admin and Data APIs on project 101350896106 and the tab loaded live numbers. Prints-by-source split still unconfirmed until print views arrive. Next: Search Console sitemap submits.
  - **Google Search Console (Dec 7 2026):** built on branch `search-console` (see CHANGELOG): daily sitemap submit + rolling index check (scheduler `schedule_daily`, 6:08 Central, `{task:'search'}`), Analytics tab "google search" view. Daily run confirmed clean Dec 9–12 2026 (sitemap sent, 120 pages checked, no errors). Course installs no longer need a manual sitemap resubmit.
  - Before any ad spend: GA4 key events (above), and review the Google Ads account (702 google / cpc sessions in the last year, no tracked sales).
- [ ] **`originals.html` soft 404 (found Dec 8 2026; still Soft 404 on Google's Dec 8 crawl, checked Dec 12):** fix built Dec 12 2026 on branch `static-lists` (deploy writes the catalog and a plain painting list into gallery and originals; see CHANGELOG). Claude: after it's live, request indexing again in Search Console and confirm the next crawl passes. History: Google's verdict is from its last crawl, **Nov 9 2026**; the page renders fully today (headless Chromium Dec 8: ~2,700 characters, every painting listed, ~5 s). The static HTML holds only ~65 characters, so the page depends on the `/originals` call rendering for Google. Step 1 done Dec 8 2026 (Claude, built-in browser, URL-prefix property `https://davidnicholsonart.com/` under davidknkc@gmail.com, which has no access to the sc-domain property): "Indexing requested", added to the priority crawl queue. Step 2 (Claude): the daily run re-inspects it about every 3 days; once the last crawl date is after Dec 8, if still Soft 404, propose writing the originals list into the HTML at deploy (generate-prints.js already fetches the catalog), page looking the same.
- [ ] **Bluesky cross-posting (live Dec 8 2026; profile set by David Dec 8: name David Nicholson, bio "Kansas City-area painter", U.S. 50 East banner, Yellow Umbrella avatar):** see CHANGELOG; policy `bluesky-secret-read` added by David; first deploy made 51 image copies. Bluesky link on the Dec 11 post's Social row confirmed Dec 12 2026 (Claude and David). Later maybe: Bluesky video.
- [x] **David: reconnect Threads** (done Dec 8 2026) (Settings → Connections) so the Analytics social view can read Threads numbers (`threads_manage_insights`, added Dec 8 2026).
- [x] **Ads control (live Dec 8 2026; Set up run by David Dec 8; two-card layout Dec 8):** Meta New ad / Paintings / Replace paintings; Google $/day, Prints with in-ads switches (one-time Set up on the campaign). Checked Dec 12 2026: 51 `mcard/` copies in S3, in-ads switches saved on `ads_settings` (Set up worked live).
- [ ] **Bluesky extras (David picked Dec 8 2026):**
  - **Maybe — Kansas City artists starter pack:** a Bluesky list of local artists for people to follow at once; David picks who's in it. Undecided.
- [x] **Pinterest fresh pins: dropped (David, Dec 12 2026):** Instagram is linked to Pinterest, so new paintings already reach Pinterest.
- [ ] **Maybe (David, Dec 11 2026) — YouTube Shorts (David asked Dec 8 2026):** post new videos David uploads through the admin automatically with the Instagram pipeline. Rule (David, Dec 8 2026): only new uploaded videos, never the catalog painting videos made for Etsy (they'd read as spam). A video becomes a Short when it's vertical or square and up to 3 minutes; landscape videos post as regular videos. Needs: YouTube upload permission added to the admin's Google sign-in (reconnect); check first whether YouTube keeps API uploads private until Google audits the Cloud project, and request the audit if so.
- [ ] **Maybe (David, Dec 11 2026) — Google Business Profile (David asked Dec 8 2026):** set one up for David Nicholson Art as a service-area business (Kansas City area, home address hidden), with website, photos of work, and fair/gallery info; later, consider automating posts to it like Instagram. Claude scopes the steps; David verifies the business with Google.
- [ ] **Master record, SSD and Mac (David, Dec 6 2026: priority with Google):** fill the master-record tags; drop-folder automation on the SSD; a Mac home-folder space audit.

### Waiting on a date or event (David, Dec 6 2026)

Can't be done before the date or event named. Scheduled tasks run on their own and message David.

- [ ] **After a real visitor triggers them (David, Dec 11 2026: no point checking until then, short of triggering them ourselves):** **GA4 key events — follow-up (Dec 6 2026; live on `main` Dec 6 2026):** after the deploy, once `begin_checkout`, `etsy_click` and `generate_lead` first show in GA (Admin → Data display → Events → Recent events, up to a day after the first one), star each as a key event. GA's new UI has no way to add a key event by name before it arrives. `purchase` is already a key event (GA default).
- [x] **After Dec 8:** the Dec 8 Reel showed in the Reels tab (David, Dec 11 2026; it took a while to appear).
- [ ] **Jan 3 2027, then quarterly (scheduled):** **Kansas tax rates refresh quarterly (Claude):** KDOR publishes new 5-digit ZIP rate files for Jan 1, Apr 1, Jul 1, Oct 1 (ksrevenue.gov/5digitzip.html). Next: Jan 1 2027. Replace `KS_RATES` and `KS_RATES_EFFECTIVE` in index.mjs.
- [ ] **Jan 18 2027 (scheduled):** **USPS prices change Jan 17 2027 (Claude):** replace `USPS_GA_RETAIL` in index.mjs with the new Notice 123 Ground Advantage — Retail table, and refresh `USPS_ZONES_662` from the zone chart (updated quarterly).
- [ ] **After David's framed photos:** **TurningArt uploads (Claude, built-in browser; David approves each before submit):** upload each original to TurningArt as a new piece once it is on Etsy (site price + $100; full-resolution sRGB JPEGs in `For Web/TurningArt/`, framed photos from `etsy-photos/` too; rules in `dna-catalog-and-sales`). Waiting on David's framed photos. Before the first upload (David, Dec 6 2026): read TurningArt's and Saatchi Art's upload forms and make sure the master record (`Painting Catalog.json`) holds every field both ask for, filling gaps from Square, then upload.
- [ ] **After the first Etsy sale:** **Claude: after the first Etsy sale**, compare the recorded fees (`feeLines` on the `sync_etsy_<receiptId>` marker) with Etsy's order page.

- [ ] **Etsy originals: framed size, panels unframed, opening text (David, Dec 12 2026):** code on branch `static-lists`. After the push: Claude runs `origsize` dry in batches of 10 (34 listings), shows David every before/after (size fields, bullet, panel titles, and where the opening text differs from Square, e.g. Blue Goose), writes only on his yes, then reads them back.

### Photo and weigh batch (David, Dec 6 2026: in a couple of weeks, done together)

David photographs prints and framed originals and weighs packages in one go; the Etsy and code steps follow from it.

- [ ] **David: photograph every framed original** (framed photos, `etsy-photos/<slug>-framed.jpg` and `-framed-corner.jpg`) for Etsy, Square and TurningArt. Etsy original drafts stay unpublished until these exist and David reviews them; TurningArt uploads follow. (No wall photo needed: originals use no mockups; David, Dec 6 2026.)
- [ ] **David: weigh a framed 22x28** to refine the weight table.
- [ ] **David: photograph each print** (one plain, unedited photo per painting, named for the painting). Etsy requires one per listing; drafts can wait for them. Claude attaches them with the `image` task.
- [ ] **David: weigh one packed medium box** to correct the estimated box weights in `ETSY_ORIG_BOXES`.

### From December 5 2026 (originals, print cards)

- [x] **SSD (ArtStorage), Dec 6 2026:** file names and sizes match iCloud for everything the workflow uses (two 0-byte TIFFs in `Photographer Files/Lazarus Group Photos/final output` recopied). Not copied, by design or not yet: receipts, tax and show paperwork, `Paintings/archive`, `Digital Prints`, `For Web 2.zip`, `Portfolio Submission.key`, `movies`, `Sean’s Photos`, `Claude outputs`. TurningArt JPEGs made: 44 in `For Web/TurningArt` (full-res, sRGB, q92, 4:4:4; 7 squares skipped). Beer Drinker's TIFF was replaced with a full-size scan (8973×12027) and its TurningArt file remade. Empty leftover folder `/Volumes/ArtStorage/.ta-tmp` (David can delete).

### From December 2 2026 (AWS notice)

- [x] **`dna-kiosk` on Node.js 24 (David, Dec 12 2026).** Claude confirmed it runs (catalog, originals, admin login check; no errors in the log) and set the deploy workflow to Node 24. It is the only Lambda function in the account.

### From November 29 2026 (Etsy connect)

- [x] **Cross-post Retry and Threads carousel fix: live Dec 11 2026.** Social tab → Posted: a failed Facebook/Threads/Bluesky cross-post has **Retry** (`POST /admin/instagram/retry/:postId`, resends that site only). Threads carousels now wait for each photo to finish processing. Log rows keep `urls` from Dec 11 on; older multi-photo rows can't be retried (Dec 11 upload backfilled by hand).
- [x] **Dec 11 upload resent to Threads with Retry** (worked on the second fix: a refused carousel is retried after 10 s, up to 4 tries).
- [ ] **Claude: check the first few 6–7 am post times vary** (Lambda log "Request"/post log `postedAt`). If they bunch at the same minute, switch to picking a random minute in code.
- [ ] **Claude: on the next multi-photo upload, confirm Threads posts on the scheduled run** without a Retry. If the log shows it needed a second try every time, consider a fixed pause before the carousel instead.
- [x] **Cross-post to the Facebook Page and Threads: live Dec 6 2026.** Facebook Page "David Nicholson, Art" comes with the Instagram login (configuration 1164631086325875 now has the Pages asset and pages_show_list / pages_manage_posts / pages_read_engagement, plus pages_read_user_content since Dec 8 2026 (Facebook likes and comments on posts need it; Meta's error wrongly names pages_read_engagement); no publish_video offered, so a Reel may fall back or fail: watch the first video run). Threads connected as @dave_nichol_son (connect from a Mac browser; on iPad Safari the sign-in hands off to the Threads app and never returns). Threads text drops the hashtag line, topic tag #kansascityartist (#kcart dropped Dec 12 2026, David). Claude checks all three after the Tue Dec 8 11:00 run.
- [ ] **Later (Claude):** Saatchi details, sold-original alert. (Pinterest automation dropped by David, Dec 1 2026.)

### Older open items (from September–October 2026)

_David's instruction: don't track his tax filings or remind him to log sales — this list is for build/verification work only._

- [x] (Claude, any time) **Move the main-site pages onto `site-tokens.css`** Done (confirmed Dec 11 2026: every live main page loads `site-tokens.css` and `<nav data-chrome-nav>` + `site-bar.js`; index uses `data-ig="pill" data-cart="off"`, gallery's cart opens in place via `openCart()`; `shop.html` is legacy and excluded).
- [x] (Claude, any time) **Move the main-site pages onto the shared top bar** Done (confirmed Dec 11 2026: every live main page loads `site-tokens.css` and `<nav data-chrome-nav>` + `site-bar.js`; index uses `data-ig="pill" data-cart="off"`, gallery's cart opens in place via `openCart()`; `shop.html` is legacy and excluded).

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
