# Kiosk — Changelog

Session-by-session history of davidnicholsonart.com and the kiosk/admin system, newest first, moved here from `Kiosk-Project-Summary.md` on Nov 6 2026 (blocks unchanged). Current state lives in `Kiosk-Project-Summary.md`; each session adds its "Completed This Session (date)" block at the top of this file.

### Completed This Session (Dec 12 2026, gallery and originals snapshots)

- Gallery and originals snapshots: `generate-prints.js` now writes the catalog (and `/originals`) into `gallery.html` and `originals.html` at deploy (`<!--snap-->` slot, `window.__SNAP__`), plus a plain list of the paintings for crawlers that run no JavaScript (`<!--snap-list-->`, links to `/prints/<slug>.html` and `/originals.html?view=<id>`). The pages draw from the snapshot at once and redraw only if the live catalog differs; a failed live call no longer shows "could not load" when a snapshot is there. Cause: Google marked `originals.html` a soft 404 again on its Dec 8 crawl (the page waited on `/originals` + `/products`, and its failure text reads like a missing page). Repo copies keep empty slots; the deploy fills them. `buildNav` in the gallery now clears before drawing; the originals size picker keeps the chosen size after a redraw.
- Node.js 24: David switched `dna-kiosk` to nodejs24.x in the console; Claude confirmed it answers and logs no errors, and set `node-version: '24'` in `deploy.yml` (so the deploy's checks and route tests run on 24 too).
- Etsy originals list the framed size (David, Dec 12 2026): canvases get Width/Height canvas + 1" and Depth 2.25"; size bullet "30 × 40 in canvas, framed to 31 × 41 × 2.25 in". Wood panels (Strasser Hardware, Suburbs) are sold unframed: panel size, 1.5" deep, surface Wood & hardboard (4129), framing Unframed (2342), bullet "18 × 24 in wood panel, 1.5" deep, unframed", and "Framed" out of the title. `originals.py` and `etsyOrigAttributes` write new drafts that way; site card on originals.html drops ", framed" and "frame included" for panels. New task `origsize` (`{offset, limit ≤ 12, dryRun, text}`, dry run by default) fixes the 34 existing listings, checked against Square, and reports where the opening text differs from Square's current line (Blue Goose still had the old "Painted from street level looking up" text); `text: true` replaces it.
- Social hashtags: `#kcart` dropped (David: reads as "kay cart"); `#kansascityartist` stays first and is now the Threads topic tag.
- Checks closed: Bluesky link on the Dec 11 post's Social row (David confirmed too); Search Console daily run clean Dec 9–12 (sitemap sent, 120 pages, no errors); Ads control (51 `mcard/` copies, in-ads switches saved on `ads_settings`).

### Completed This Session (Dec 11 2026, cross-post retry)

- Posting time: `instagram_post` schedule changed by Claude (David's ask) to `cron(0 6 ? * TUE,FRI *)` America/Chicago with a 60-minute flexible window (posts land between 6 and 7 am). `dna-claude` policy widened by David (schedule updates on the three existing schedules, CloudFront invalidations, invoke `dna-kiosk`, point-in-time recovery); PITR turned on for the eight record tables.
- Card full view (prints and originals): ‹ › buttons at every size and arrow keys step this painting's pictures; clicking elsewhere still closes. `site-card.css?v=4`, `art-card.js?v=8`.
- `site-tokens.css` comment updated; the main-page token and shared-bar backlog items were already done (closed in the summary).

- Threads carousel fix: `thPrepare` now waits for each carousel photo container to reach FINISHED before making the CAROUSEL container. The Dec 11 upload (2 photos) failed on Threads with "children ... invalid, nonexistent, or expired" because the carousel was made while the photos were still processing; the Threads connection itself was fine.
- Social tab: a failed Facebook, Threads or Bluesky cross-post shows **Retry** under the post (`POST /admin/instagram/retry/:postId` `{ to: fb|th|bs }`). Resends that one site from the logged caption and media, never Instagram; shares the Post now lock; refuses a site that didn't fail. Post log rows now keep `urls` (and `rawImg` for catalog) so carousels can be resent. The Dec 11 post's two photo urls were added to its log row by hand so it can be retried.
- Follow-up (same day): the first Retry still failed with every photo FINISHED. A refused Threads carousel is now tried again after 10 s, up to 4 times; if still refused, the error lists each photo's Threads status.
- Failure email now points at Retry. Lambda tests: carousel wait, urls in the log, retry route (auth, resend, 409 on repeat, unknown site, lock).

### Completed This Session (Dec 8 2026, ads control)

- Ads tab, Meta: **New ad** (picker of catalog paintings, 2–10 in carousel order, ad text, $/day, days → a carousel draft through the usual Approve and launch; `POST /admin/ads/new`; default audience KC 30 mi, 25–65, Instagram + Facebook feed, as the first ad). A launched carousel gets **Paintings** (link clicks per card since launch, `GET /admin/ads/:id/cards`, Meta's action_carousel_card breakdown; Meta gives no views or cost per card) and **Replace paintings** (a new draft with `replaces`; launching it pauses the old campaign and marks it `replacedBy`).
- Ads tab, Google (existing Performance Max campaign, no second campaign, David): **$ per day** editor (`POST /admin/ads/google/:id/budget`, $1–$20, confirm shows old/new and ≈monthly; refuses a shared budget) and **Prints** (per print: shown, clicks, cost, sales from `shopping_performance_view`; 7/30/90 days) with an **in ads** switch per print. Switch = `ads_settings.googleOff` → `custom_label_0` "off" on that painting's items in `/feed.xml` (Merchant Center reads daily, so about a day). One-time **Set up** (`POST /admin/ads/google/prints-setup`) replaces each asset group's listing tree with root → { custom_label_0 = off: excluded, everything else: included } (Google recommends label groups over item ids); skipped when already set. Untested against live Google: field names per the Ads API REST docs (v26); check the first Set up.
- Deploy: the image-copy step also makes 1080 square Meta cards `mcard/<squareId>-<sha1(rawImg)[0:10]>.jpg` (painting ≤ 920 px centred on white, q88) for every catalog painting; `mcard/*` excluded from the sync's --delete.
- admin.html (David, Dec 8 2026): **Replace paintings** opens under the ad it replaces (with that ad's paintings picked), not up in Drafts, and says the new version saves as a draft, the current ad keeps running, and approving the draft starts the new ad and pauses this one.
- Lambda tests: new draft, card clicks, replace, budget mutate and limit, prints per painting, feed label, tree setup and no-op. 839 pass.

### Completed This Session (Dec 8 2026, admin tabs)

- admin.html: tabs run **down the left** on screens wider than a phone (David, Dec 8 2026); an arrow at the top folds the menu to a thin rail (remembered per device, `dna-nav-folded`) for tabs that need the width (Booth Planner, Inventory). Phones keep the dropdown.
- admin.html: tab order is Expenses & Mileage, Inventory, Reports, Booth Planner, Social, Ads, Analytics (David). The `#instagram` / `#ads` / `#analytics` hash is cleared after it opens its tab: the connect callback's "Back to admin" link had left `#instagram` in the address, so admin kept opening on Social.

### Completed This Session (Dec 8 2026, social numbers + Bluesky links)

- index.mjs: Bluesky posts end with a link line (David's pick "A": photo post, link in the text): catalog → `davidnicholsonart.com/prints/<slug>` shown, linking to `gallery.html?view=<id>` with `utm_source=bluesky&utm_medium=social&utm_content=<squareId>` (print pages redirect by script and would drop the tags); new work → `davidnicholsonart.com` (utm_content=new-work). Text cap reserves room for the link. `trafficBucket` counts bluesky / bsky.app as social; the Analytics label "instagram & facebook" is now "social media".
- index.mjs: `GET /admin/social?days=` — per post (post_ rows): Instagram like/comment counts + reach/shares insights (`instagram_manage_insights`, added to the Facebook login configuration by David Dec 8), Facebook reactions/comments/shares (`pages_read_engagement`; no reach: `read_insights` isn't offered in that configuration), Threads post insights (`threads_manage_insights`, added to the Threads sign-in scope: **Threads must be reconnected once**), Bluesky public AppView counts; followers per platform; GA sessions per platform and Bluesky visits per painting (sessionManualAdContent). A platform that refuses shows "—" for its cells only.
- admin.html: Analytics gets a third view, **social** (visitors | google search | social): by-platform table (followers, posts, likes, comments, site visits) and posts × platform likes + Bluesky visits; short headers on phones.
- admin.html: Analytics view buttons (visitors | google search | social) are separate buttons, and the range and source chips are rounded rectangles like them (David, Dec 8 2026). New **today** range (days=1; `GA_DAYS` in index.mjs); the google search view notes that Search Console runs 2–3 days late.
- Lambda tests: Bluesky link facet and tags; social report numbers, a failing platform, followers. 793 pass.

### Completed This Session (Dec 8 2026, Bluesky)

- David's Bluesky handle is now **@davidnicholsonart.com** (TXT `_atproto.davidnicholsonart.com` = `did=did:plc:nygfvku4b7icssp7ix2fiy6a` in Route 53, added by David; resolves). App password in Secrets Manager `dna/bluesky` = { handle, appPassword } (David).
- index.mjs: every automated post (queue and catalog, scheduled and Post now) also goes to Bluesky beside Facebook and Threads (`bsPublish`): app-password session, images as blobs (up to 4, each ≤ 1,000,000 bytes, aspect ratio read from the JPEG header), text capped at 300 characters by dropping trailing hashtags, hashtags as tag facets. Video uploads are skipped (shown as "videos are not sent to Bluesky"); a catalog video day sends the painting's still. Result stored as `bs` on the post row; failures go in the cross-post email. Never blocks Instagram.
- Bluesky-size copies: new `tools/site/bsky-images.mjs`, run by a deploy step with sharp (`continue-on-error`), makes `bsky/<squareId>-<sha1(rawImg)[0:10]>.jpg` (≤ 2000 px, < 950 KB) for catalog images not already in S3; the main sync excludes `bsky/*` so `--delete` never removes them. The Lambda tries the copy, then the Square original if ≤ 1 MB (10 of 53 originals are over). Local run Dec 8: 51 copies, largest 667 KB.
- admin.html: Social tab rows show a Bluesky link (or the reason) beside Facebook and Threads.
- Needs (David, AWS console): inline policy on role `dna-kiosk-role` allowing `secretsmanager:GetSecretValue` on `arn:aws:secretsmanager:us-east-1:892204037842:secret:dna/bluesky-ZiRabN` (name `bluesky-secret-read`). Until then, posts show "Bluesky not posted" with the access error.
- admin.html: **Settings → Connections** (option A, David's pick Dec 8 2026) lists Instagram + Facebook, Threads, Bluesky, Google, and Meta ads with their Connect/Reconnect buttons; the Social tab keeps only Post now plus a red "… not connected · fix in settings" line when something is broken, and the Ads tab's Google line does the same. `GET /admin/instagram` now returns `bluesky` ({ handle } when the secret reads, else { error }).
- admin.html: Settings reorganized as a side menu (David's pick "B", Dec 8 2026; he chose it for room to grow): Prices (original rate + print prices), Selling defaults, Mileage, Connections; one group shown at a time, fields side by side, a red dot on Connections when anything is disconnected; on phones the menu is a wrapping row of buttons. "fix in settings" links open the Connections group; the gear opens the last group viewed.
- Lambda tests: Bluesky post, record shape, facets, failure path. 784 pass.

### Completed This Session (Dec 8 2026, Instagram fallback)

- Facebook links in the admin's Instagram tab didn't open (stored as facebook.com/{pageId}_{postId}). index.mjs `fbPermalink()` now asks Graph for `permalink_url`, falling back to facebook.com/{pageId}/posts/{postId}; admin.html `fbLink()` rewrites links already stored. Test expectation updated.
- admin.html: the Instagram tab is labelled **Social** (covers Instagram, Facebook Page, Threads; David approved Dec 8 2026). Tab id stays `instagram`, so `#instagram` links still work.
- index.mjs: the Instagram catalog fallback skips sold originals (David, Dec 8 2026, after Untitled Turbine, sold, was posted that morning), by the originals page's rule: Square "Original Available" off, not at a gallery, with dimensions. Live catalog check: 40 of 53 paintings stay eligible. Test added (781 pass).

### Completed This Session (Dec 7 2026, Search Console)

- index.mjs: scheduled `{task:'search'}` (EventBridge Scheduler **`schedule_daily`**, 6:08 Central, made by David) re-submits `sitemap.xml` to Search Console every day (the Lambda has no S3 read on it, so no diff; harmless when unchanged), then URL-inspects up to 120 sitemap URLs a run, oldest-checked first (all ~260 every 3 days; quota 2,000/day), into row `gsc_index` of `dna-instagram` (pruned to the sitemap; `lastRun` keeps errors). Property: `ads_settings.gscSite`, else `sc-domain:davidnicholsonart.com`, else the https prefix property. `GET /admin/search?days=` (totals, top 25 searches and pages, index summary with not-indexed URLs and Google's reason, sitemap status); `POST /admin/search/run` runs the daily job on demand. The sitemap is fetched over the public URL with a User-Agent (the CloudFront WAF's common rule set blocks requests without one).
- admin.html: Analytics tab gets a "visitors | google search" switch (direction B, David's pick). Search view: clicks, times shown, avg rank; searches or pages; indexed count with the not-indexed pages and reasons (5, then show all); sitemap last sent / last read by Google and any daily-run error.
- David enabled the Search Console API on project 101350896106.
- Live on `main` Dec 7 2026 (David).
- GA setup review (Pending item since Oct 26, closed): all 1,316 repo HTML files checked; every public page carries `G-FL5BKJFVXF` except 1,046 redirect stubs and pages kept out on purpose (admin, booth, shop.html, Jill's and Sean's pages, Sean's mockup); live data confirmed by the Analytics tab. Walkthrough given in chat.
- Lambda tests: search routes in the auth-gate list; daily submit URL, index rows pruned to the sitemap, inspection property, report totals, index summary, range. 780 pass.

### Completed This Session (Dec 7 2026, Analytics tab)

- admin.html: new **Analytics** tab (direction B, David's pick from three mockups): range chips (7 / 30 / 90 days, year), source chips, "from visit to sale" funnel for the chosen source (visitors → viewed a print → add to cart → checkout → sales with revenue), "where visitors came from" table (tap a row to filter), prints or pages for that source. `#analytics` opens it. Class prefix `tf-` (content blockers hide "ad"/"analytics" class names).
- index.mjs: `GET /admin/traffic?days=7|30|90|365` (not `/analytics`: privacy blockers drop those URLs). Finds the GA4 property by the stream's measurement id through the Admin API (cached per container; `ads_settings.gaPropertyId` overrides), then one Data API `batchRunReports` plus a prints `runReport` (falls back to all sources if GA refuses item metrics with session source). Buckets by `trafficBucket()`: meta (utm_source=meta or paid FB/IG), google (google / cpc), social (ig, facebook, threads), card (business_card), search (organic), direct, other. Read-only.
- gallery.html and originals.html: `view_item` GA event when a painting card opens — the funnel's "viewed a print" step and the print list count from this deploy on (nothing earlier exists).
- New `card.html` (noindex, not in the sitemap): redirects to `/?utm_source=business_card&utm_medium=qr`. Current business cards point at the bare homepage, so past card scans read as direct and can't be separated. Next card order: QR code to `https://davidnicholsonart.com/card.html` (David).
- Kiosk QR codes left untagged: the kiosk isn't used (David).
- Live on `main` Dec 7 2026 (David). First load failed: Analytics Admin API off on Cloud project 101350896106; David enabled the Admin and Data APIs, then the tab loaded (12 months: 2,843 visitors).
- Lambda tests: `/admin/traffic` in the auth-gate list; new property lookup, grouping, funnel, totals, pages, prints split and fallback checks. 762 pass.

### Completed This Session (Dec 7 2026)

- Meta ads connected (David): ad account 1111710484053024 in the David Nicholson LLC portfolio, payment method, $50 monthly spending limit; `ads_management` + `ads_read` and the Ad accounts asset added to Login configuration 1164631086325875; reconnected from admin 5:19 pm (Instagram and Facebook Page still on the `tokens` row).
- admin.html: new **Ads** tab (direction A, approved): month spend against the monthly limit, drafts with Approve and launch / Edit / Discard, campaigns with spend, clicks and Pause/Resume. Sales column left out: Meta has no sales signal for the site (no pixel); ad links carry `utm_*` so GA attributes purchases.
- index.mjs: `/admin/ads` routes. Drafts are `ad_*` rows in `dna-instagram`; launch uploads the image, creates campaign (OUTCOME_TRAFFIC), ad set, creative and ad all PAUSED, then switches the ad set and campaign on last; a failure marks the half-built campaign DELETED and keeps the draft with the error. Budget capped at $1–$50/day, 1–30 days. Settings row `ads_settings` { adAccountId, monthlyLimit } (falls back to the first ad account from `/me/adaccounts`).
- Google connection: `/admin/google/connect` and the public `/admin/google/callback` (state row `gpending_*`, 30 min, one use) store a refresh token on the `google` row of `dna-instagram`; scopes adwords, analytics.readonly, webmasters; "Connect Google" in the Ads tab. Ads API access (Explorer) on Cloud project "API Project"; OAuth app published with the new privacy page.
- Carousel ads (David chose them over one-painting ads and catalog ads, for control over which paintings run): a draft with `cards` (2–10 paintings) launches as one carousel ad in the drafted order (`multi_share_optimized` false); Edit can drop paintings (× on each, at least 2 kept).
- Lambda tests: ad routes added to the auth-gate list; new launch-order, cleanup, edit-range, no-relaunch, carousel and Google callback checks. 731 pass.

- Live on `main` Dec 7 2026 (David). Meta ad account check and Google sign-in both worked (Google: adwords, analytics.readonly, webmasters). `ads_settings` row written ({ act_1111710484053024, monthlyLimit 50 }).
- Meta ad permissions: the posting login is a business-integration system user ("DNA Posting System User") and Meta would not grant it `ads_management`/`ads_read` (diagnostic line in the Ads tab showed its granted list). Fix: David made system user **DNA_Ads** (Admin; app DNA Posting, ad account 1111710484053024, Page and Instagram assigned) and a never-expiring token in Secrets Manager `dna/meta-ads` { token }, readable by `dna-kiosk-role` (`meta-ads-secret-read`). `adCtx()` uses it, falling back to the posting token. The posting app had also been given the other ad account (120234461731510509) on Dec 1; the ads use 1111710484053024.
- First Meta launch (David, 7:43 pm): `ad_20261207_2026prints` is campaign 120251901457830509. The first try failed at `/adcreatives` because DNA Posting was in development mode; the cleanup marked that campaign deleted. David published the app (privacy URL, deletion URL, category Business) and relaunched.
- Google Ads in the Ads tab: `googleAdsSummary()` (GAQL via REST v26: this month's spend, campaigns with daily budget, spend and clicks) and `POST /admin/ads/google/{id}/pause|resume` (status-only mutate). Spend box shows total, Meta against its limit, Google against David's ~$60. Tests 747.
- `meta-cards/` (first named `ad-images/`; renamed with the admin `ad-*` classes to `mk-*` because content blockers hid them on David's iPad): the nine 2026 paintings (Square originals, whole, centred on white, 1080 × 1080, q88) for the first carousel draft `ad_20261207_2026prints`. David's picks, trimmed to five: U.S. 50 East, Junction, Errands, Fluffy, Off Maple Street (images for the other four stay in the folder, unused).

### Completed This Session (Dec 7 2026, privacy page)

- New `privacy.html` (David approved the text): orders and Square, Google Analytics cookies, email, sharing (Square, USPS, Google), Etsy. Styled as shipping.html; in `sitemap.xml`; "privacy" added to the site footer (`FOOTER` in site-chrome.js, so `V.chrome` 34 → 35, `?v=35` on the main pages and the color wheel, every course rebuilt — cache strings only). Needed as the privacy policy link on the Google Auth Platform Branding page before the Google sign-in app (project "API Project") can be published.

### Completed This Session (Dec 6 2026, evening batch)

- Market items: the card-arrow fix (`fix-card-market-items`) was already on `main` and live; Pending line removed.
- gallery.html: the address clean-ups after `?view=`, `?cart=`, feed product links and the Square return now keep campaign tags (`utm_*`, `gclid`, `gbraid`, `wbraid`, `fbclid`, `epik`), so GA and the Pinterest click id still see them (`galleryUrl()`).
- index.mjs: `/originals` re-reads Etsy listing states (at most every 10 min across instances, claimed on the `origcheck` row in `dna-etsy`; 2.5 s cap; reads only, writes just `state`/`syncedAt`), so a newly published Etsy original shows "buy on etsy" without an admin load.
- index.mjs: the `original` Etsy draft task now sets Surface (stretched canvas), Framing (framed), Width and Height (canvas inches) and Depth 2.25 in; Mat included skipped. Failures are reported in the result, not thrown. IDs and names checked against Etsy's Acrylic category (taxonomy task).
- Lambda tests: the Etsy stub now keeps a PATCHed state (like Etsy); new checks for the read-only re-check and the five attributes. 655 pass.
- Square SEO descriptions (David approved): Outside of Town now says acrylic; Apparition no longer calls itself "Dirt Road". All 53 items read; no other medium mismatch.
- KS sales tax: tax applies to prints shipped to Kansas (David). Square shows two earlier KS-shipped orders with $0 tax (Sep 12 and Oct 21 2026, Prairie Village, $40 each before shipping).
- Cart (David, Dec 6 2026): the cart now has ship-to fields (name, street, apt, city, state dropdown, zip) under the items, a "kansas sales tax 9.35%" line when the state is KS, and the total with tax. `/checkout` takes the address, prefills it on Square's page (`pre_populated_data.buyer_address`), and for KS adds Square's own "Kansas" catalog tax (`UFSO5WECEV7ERDZK3W2R2S2G`, ORDER scope). Without an address (legacy shop.html) nothing changes; a bad address gets a 400 and no Square call. Address kept in sessionStorage only. Shipping stays Square's $8 non-taxable flat-rate charge.
- Add to cart (David): the print card's info side changes to "added to cart" with "view cart and checkout" (opens the cart) and continue shopping, instead of closing at once.
- Shipping (David, Dec 6 2026): USPS Ground Advantage retail (counter) prices by zone and weight replace Square's $8 flat rate for orders with an address. One package per order (large mailer if any large print); weight = mailer (1 oz small / 2 oz large) + prints (3 oz small / 6 oz large). Zones from the USPS chart for origin 662 (effective Dec 1 2026; unassigned prefixes charged as zone 8); prices from Notice 123 effective Oct 4 2026 (`USPS_ZONES_662`, `USPS_GA_RETAIL` in index.mjs). New public `POST /quote` (API Gateway `$default` route covers it) gives the cart its shipping and Kansas tax, priced from Square; `/checkout` recomputes and sends `checkout_options.shipping_fee`. Kansas doesn't tax separately stated delivery charges (KDOR Notice 23-02), so tax stays on the prints.
- Kansas tax at the ship-to rate (David, Dec 6 2026): `KS_RATES` in index.mjs holds the KDOR 5-digit ZIP rate file (Oct 1 2026; 872 city/ZIP rows; one typo in the source, Scranton's outside rate "7..5", read as 7.5). Lookup: city + ZIP, else the city's highest in-city rate, else the ZIP's highest, else the ZIP's first three digits. `/quote` returns the rate for the cart label; `/checkout` adds it as an ad hoc order tax ("Kansas sales tax", ORDER scope), replacing the Square catalog Kansas tax (9.35%, now out of date: Roeland Park is 9.475% from Oct 1 2026).
- Verified live by David (Dec 6 2026): Roeland Park tax and USPS shipping carry to Square's page, and Square doesn't add its $8 flat rate.
- Etsy duplicate videos: cleared (David). TurningArt uploads added to Pending.
- Study courses finished (David): their What's Live rows, open course flags, process backlog, ebook idea and technique-rules note moved from `Kiosk-Project-Summary.md` to new `docs/study-courses.md` (how they work, what is live, accepted notes, not to-dos). Summary keeps one pointer row. The doc has a Slide editor section (setup, use, save and stop behavior, files). Nolde page still releases by its scheduled task (Jan 2 2027).
- Pending cleanup (David): closed the Settings price spot-check, Square tax re-verify and watch (checkout now adds Kansas tax itself), first-online-order check, iPhone color wheel check, and admin sizes for Alley, Western Auto, Commuter and Fast Eddy (Fast Eddy confirmed; the others sold). Refund and hand-logging notes and the Missouri rule moved to `docs/site-pages.md`. Unusual unsold original sizes confirmed correct by David (Resurrection Lilies 12 × 12, Santa Fe Trail 14 × 18, Historic Marker 16 × 16, Suburbs 16 × 20, Apparition and Errands 20 × 24, Fast Eddy 33 × 37); item closed.
- Pending (David, Dec 6 2026): Google and ads automation is the priority (own section at the top); shared colors and top bar are Claude's any-time items; framed-original photos merged into one item (no wall photo: originals use no mockups); packed 12x16 weigh closed (print shipping weights set); Instagram product tags and Pinterest ads dropped from watching.
- Etsy print listings (David): all 51 set to 1 lb (was 1 lb 4 oz); the `update` task confirmed each, all still active. `tools/etsy/listings.py` now drafts new prints at 1 lb. Etsy allows one weight per listing, so both sizes use it.
- Pending: "New prints: Alt Text" and "Originals on Etsy" removed (both are process, in `dna-catalog-and-sales`); master record, SSD and Mac storage item moved up with the Google priority.
- Pending: steering cleanup closed (its last part, confidence tags in voice, is covered by David's profile preferences); everything that waits on a date or event (scheduled tasks, after Dec 8, after framed photos, after the Node 24 switch, after the first Etsy sale) now in its own section.
- `For Printing/_to_delete/` deleted by David; item closed.
- Summary: What's Live gallery row and the `/checkout` and `/quote` endpoint entries updated for today's cart, shipping and tax (finish check).
- Etsy 90-day lapse: the monthly `{task:'recurring'}` run calls Etsy (refreshing the connection; `tokens.updatedAt` is the last refresh) and now emails `NOTIFY_EMAIL` if the connection fails, so the Pending watch item is closed.
- Cart sheet scrolls as one piece at every size, so the checkout button stays reachable with several prints and the address fields.
- Online sale sync: rows now carry `tax` from Square's line tax (split across units); admin's taxes-collected report groups online rows by ship-to state.

### Completed This Session (Dec 6 2026, GA4 sales tracking)

- gallery.html: GA4 `add_to_cart`, `begin_checkout` and `purchase` events with items and values. `purchase` fires on the Square return (`?success=1`), using Square's `orderId` as `transaction_id` so a repeat can't double-count; checkout waits up to 800 ms for GA before going to Square.
- originals.html: `etsy_click` on "buy on etsy" and `generate_lead` on local delivery's "contact the artist".
- GA tag added to the six show pages (varied-readings, both Art Westport, both Lawrence Art in the Park, Overland Park 2026); varied-readings is the first Instagram bio link and had no tag.
- GA: `purchase` is already a key event; the other three can be starred only after they first arrive (Pending).
- Instagram bio: links are editable only in the mobile app, and Instagram already auto-tags them `utm_source=ig&utm_medium=social&utm_content=link_in_bio`, so no manual UTM was added. David then made the homepage the only bio link. David accepted that a buyer who closes Square before the redirect isn't counted in GA (the admin sales log still has it).
- Tested headless with GA blocked and the dataLayer hooked: all five events carry the right names, items and values; the Square return clears the cart. `check.js` and `smoke.js` pass.

### Older course flag lines, replaced by the current handoff flags (Dec 6 2026)

- [ ] **American Scene open flags (David):** the Art Institute still marks American Gothic "not public domain" (image is the Google Art Project scan; 1930 US term ended Jan 1, 2026; Wood died 1942) — recheck AIC's flag later; Chichester has no known death year (page shows "born 1891"); Comfort's life dates are SAAM-only; Durston 1889 (SAAM) vs 1897 (NGA); Myers, Chichester, and Whiting have no SAAM label, so their history lines are short. Only 5 of the 57 works in SAAM's 1934 exhibition are CC0, so better-known PWAP paintings (Subway, Snow Shovellers, Baseball at Night) could not be used.
- [ ] **Birth of Abstraction open flags (David):** Malevich image is MoMA's scan via Commons, color not compared to MoMA (site blocks scripts); Malevich dates 1878–1935 (AIC, Britannica; Tate gives 1879); af Klint has no owner object record (facts from Moderna Museet, Guggenheim Bilbao, MoMAT, Britannica) and the image is Moderna Museet's photo; Dove image 1024 px (Terra). Mondrian swapped Nov 27 to Dallas Museum of Art's Composition with Large Blue Plane (1921) at David's pick; course dates now 1907–1925, old URLs redirect; DMA record is a summary only (facts from the AMICA/DMA record and Google Arts & Culture).
- [ ] **American Painting open flags (David):** Sloan image is the Phillips's own 1200 px scan (no larger faithful file; the Phillips page's "© ARS" line not carried, work is public domain); Tanner image is the PMA's scan via Commons; Homer is the Met's smaller Snap the Whip (12 × 20 in.), not the Butler version; Sargent height 82 1/8 in. rounded to 82 1/4 by the metric figure.
- [ ] **Art Nouveau open flags (David):** Mucha JOB dated 1898 (V&A sheet; the Mucha Foundation dates the design 1896), small 20 1/4 × 15 1/4 in. sheet; Grasset life dates 1841–1917 per the V&A (LACMA and swissinfo give 1845); Beardsley image is the 1893 Studio line-block print, not the Princeton drawing; The Kiss dated 1908–09 per the Belvedere; Kiss image is the Belvedere scan via Commons.
- [ ] **Open flags (David), Nov 27:** Fauvism section renamed "Paris, Dresden, Munich, and Vienna, 1905–1915" (Nov 27; old work URLs redirect). Blue Horse I also appears in Color Theory (single repeat). Earlier image flags still stand for kept works (Woman with a Hat 1860 px Commons file; Composition VII size from a figure with no units; Mont Sainte-Victoire and Starry Night from Commons).
- [ ] **Northern Renaissance open flags:** 24 slides (over the 20 cap, his instruction); Ghent image pre-restoration, size from Smarthistory, no nationality; Isenheim has no size or inventory number, two slides for one work; medium unstated for the Munich Dürers and the Bruegels; approximate color corrections (St Luke, Descent, Hare, Wedding) and unchecked color (St Anthony, both Grünewalds); "The Ambassadors" and "Young Hare (Feldhase)" not the museums' exact titles; Prado Descent (mirror, no link on the Sources page), Lisbon, von Einem and the Unterlinden dossier read from mirrors or summaries; Portinari, Descent and Peasant Wedding dates hedged or chosen; course label unsourced, "glaze" defined but unused; Four Apostles composite, black corners on stepped plates, Man in a Red Turban frame cropped; Holbein added from outside the school course.
- [ ] **Rococo open flags (David):** Wieskirche interior plate (CC0, only free candidate) is dim and slightly soft; Boucher *Le Déjeuner* 1440 px (Louvre caps at 1500).
- [ ] **Neoclassicism open flags (David):** Kauffman *Cornelia* 1538 px (VMFA). Napoleon plate colour-corrected Nov 6 to the Malmaison photo (no action). Marat size from the museum's cm (165 × 128) rounded to the nearest quarter inch.
- [ ] **Fauvism open flags (David):** Kirchner *Self-Portrait as a Soldier* plate (2400 px) from a press page, colour not checked against a museum image; *Woman with a Hat* is an 1860 px Commons file from an older SFMOMA URL, not a museum-supplied scan; Gerstl *Self-Portrait, Laughing* dated 1908 per the Belvedere (a chronology gives 1907); *Composition VII* size "about 79 × 118 in." from a Tretyakov "200 x 300" with no units; work slides run 94–146 words; *English Step Dancers* shown with full sheet and margins.
- [ ] **Post-Impressionism open flags (David):** Van Gogh *Self-Portrait* facts from the Orsay-supplied Google Arts & Culture page (Orsay record unreachable; RF 1949 17 unverified, not on the page); *Mont Sainte-Victoire* plate is a Commons PD-Art file from an NGA 2006 exhibition page, not a museum scan; *The Starry Night* plate from Commons' 1920 px rendition of the GA&C scan; *The Talisman* source only 1606 × 2063 px; *The Sleeping Gypsy* plate now MoMA's GA&C scan (cooler, darker than the Oct file); work slides run about 95–120 words; *Divan Japonais* shows the poster's paper margin (kept).
- [ ] **Classical Myth open flags (David), plate rebuild Nov 26 2026:** no scale box on the krater or the Venus de Milo (3D objects; height only, and the statue photo shows the torso only); Rubens nationality and dates and the Titian dates confirmed by the round 1 reviewer (Britannica, museum pages), not in the Mode 2 Ledger; Met page text for Moreau not re-read (429), line supported by the Met API and round 2.
- [ ] **Impressionism open flags (David):** *The Child's Bath* (toddler bare from the waist up, kept); *Summer's Day* on loan to the Hugh Lane 2026–31 while `det` says National Gallery, London; *White Frost* image is a scan of a printed reproduction; catalogue raisonné numbers unverified (not shown on pages). Ten leads open with the artist's name, nationality and dates.

### Done or superseded (taken out Dec 6 2026)

- [ ] **After deploy, verify the at-gallery filter:** originals.html should show 42 paintings and none of Junction, KS Wind Farm No. 1, Sunflower No. 1, Sunflower No. 2, Waverly Church. If an at-gallery painting still shows, its `dna-paintings` title doesn't match the Square title and it has no `squareId` — fix the title in admin.
- [ ] **After deploy, verify the October 2 batch on a phone and a desktop:** homepage shows the whole painting with caption and name on the first screen; 2025 is collapsed and opens on tap; menu opens on every page and each link lands; a print card opens with no size chosen and the button says "choose a size"; picking a box and adding to cart puts the right size and price in the cart.
- [ ] **After deploy, verify the true-scale wall (October 3 2026)** on a phone, an iPad and a desktop: every year is a cluster with the largest painting in the middle (top on a phone), nothing overlaps or runs off the right edge, tapping a painting opens its print card. If every painting is the same size, `/products` isn't returning `width` / `height` yet (Lambda deploy).
- [ ] **Update the `dna-kiosk-conventions` skill.** It still says "Single-file HTML, no frameworks, no build pipeline. This is a permanent architectural constraint" — no longer true (David, October 2 2026). Reword that line to match Key Principles here, and do it **before** the shared header/footer work so the skill doesn't steer that session back to single-file. While in there: note that Claude can now push to the repo (pushes to `main` deploy), so the "David pushes" assumption is out of date.
- [ ] **Shared header and footer (maybe).** The top bar, site menu and footer are copy-pasted into every public page (the menu alone is 11 copies). Restructure them as one shared header and one shared footer so an edit is made once and shows across the site. Options to weigh: a small shared JS file that injects them, or a build step in the deploy workflow that stamps them into each page. Decide the approach before building; keep the per-page differences (gallery's cart button opens the cart, other pages link to it; index footer has no guest-book button).
- [ ] **After deploy, verify the modal link:** open a print of an at-gallery painting (e.g. KS Wind Farm No. 1) on gallery.html — no "original available →"; open one that isn't at a gallery and is available — link still there.
- [ ] **Resubmit `sitemap.xml` in Google Search Console** (study section went live Oct 26 2026; replaced by the condensed Classical Myth Oct 27 2026 — the sitemap listed 77 URLs; 150 after Impressionism and 216 after Color Theory, both Oct 28 2026). After the Oct 27 deploy, spot-check on a phone: course home, one work page, Saved panel, search. Post-deploy checks already passed on the live site: shared bar/menu/footer on index, gallery and study pages; gallery prints load; `/color-theory.html` redirects; `#flashcards` opens the deck; course-home search; work-page pager; Jost loads.
- [ ] **Fauvism: add the held Nolde page** after Jan 1 2027 if a free image exists (see the Oct 29 2026 section).
- **Standing rule — study images (David, Oct 30 2026):** always shrink course images over 1600 px to max 1600 px on the long side (JPEG q85, Pillow LANCZOS) when installing a course, before committing. Rebuild afterwards (pages record image dimensions).
- [ ] **Next art-history courses** (Impressionism and Post-Impressionism done Oct 28 2026, Fauvism and Early Expressionism Oct 29 2026, Romanticism Oct 30 2026, Early Renaissance in Italy Nov 20 2026, High Renaissance Nov 20 2026, Northern Renaissance Nov 21 2026, Mannerism Nov 26 2026, Baroque Nov 27 2026; next (David, Nov 27 2026) Vienna Secession and Art Nouveau, American Painting with the Ashcan School as its closing section, The Birth of Abstraction (about 1910–1930: artists who died before about 1955, e.g. Kandinsky, Mondrian, Malevich, af Klint, Klee, Popova, Delaunay, van Doesburg), and American Scene, 1930s (FSA photographs and WPA posters as US government works, plus museum-marked CC0 paintings, Benton and Wood included where so marked); Symbolism and the period-overview course dropped; Benton and Wood (David, Nov 27 2026): a work is used if the owning museum marks it CC0 or public domain, or it is a US government work; otherwise out (their estates claim copyright through VAGA); no architecture in the Renaissance courses, painting only): each is a data folder `study/art-history/<slug>/` (data files, `credits.js`, optional `sources.js`, `img/`) + a settings file in `tools/study/courses/` + one `tl-item` in date order in the `study.html` art history tab (technique courses: `tools/study/courses/<slug>.json` with `basePath: /study`, data under `study/<slug>/`, a `tl-item` in the technique tab). Run `node tools/study/build-course.js <slug>`. No viewer file needed.
- [ ] **Meta/Instagram Ads — launching now** — $25/week test campaign, 4-week minimum run. Setup and creative plan are in "Completed This Session (July 10 2026)" in `CHANGELOG.md`. After 4 weeks: review per-ad results, double down on winners, pause losers, log spend under the Advertising expense category.

-----


## Dec 8 2026 — ads: two cards
- Ads tab is now a Meta ads card (spend against the limit, New ad, drafts when there are any, campaigns) and a Google ads card (spend, campaign, budget, paintings). One total line above. Separate spend box and Campaigns heading removed.
## Dec 8 2026 — Facebook numbers in Social
- Facebook reactions, comments, and shares are read separately; a refused one no longer hides the others, and refusals are logged. Login configuration gained pages_read_user_content; David reconnected; numbers confirmed reading.
- When Facebook numbers fail, the log lists the scopes Meta granted the saved tokens (scopes only, never tokens).

## Dec 8 2026 — ads: separate campaign cards, Google prints fix
- Ads tab: each campaign (Meta, Google) is its own card with its panels inside it, so Replace paintings no longer reads as part of the Google box. "Campaigns" is a plain heading.
- Google per-print results and Set up: added `campaign.id` to the SELECT of both GAQL queries (Google rejected the filter without it, 400).

## Completed This Session (Dec 6 2026, afternoon)

- SSD check: ArtStorage matches iCloud (name + size) for all workflow folders; two 0-byte TIFFs recopied.
- TurningArt JPEGs: 44 made in `For Web/TurningArt` (ImageMagick/LCMS in the Mac's Linux VM rather than `sips`; Adobe RGB → sRGB built-in, relative colorimetric, q92, 4:4:4; Shuttlecock No. 3 by a numpy 16-bit transform, since it is over ImageMagick's area cap). Squares skipped.
- Facebook Page and Threads cross-posting (branch `fb-threads-crosspost`, not on main): `xpPublish` in `index.mjs` wraps each Instagram publish; Facebook Page from the Instagram login (configuration 1164631086325875 given the Pages asset and Page permissions by David, Dec 6; `fbFindPage`, Page token on `tokens`), photos/multi-photo/Reels (Page video fallback); Threads own connect (`/admin/threads/connect`, `/admin/threads/callback`, row `threads`, 60-day token refreshed daily by runs), text without the hashtag line plus `topic_tag` = first hashtag; Threads container made before Instagram so videos process in parallel. Failures email David naming the platform. Admin Instagram tab shows both connections and per-post links. 23 new Lambda tests.

## Completed This Session (Dec 6 2026, steering cleanup: one home per rule)

- **Layout agreed with David:** general rules in his profile preferences; procedure in skills; current state here and in `Kiosk-Project-Summary.md`; facts and decisions in memory; project instructions are purpose plus "read Start here". Project knowledge now holds no text docs.
- **New skills (saved by David):** `dna-voice-and-marketing` (statement, bio, about line, descriptions, Instagram captions and hashtags, ads); `dna-catalog-and-sales` (Square, master record, nine-step new-painting checklist, Etsy prints and originals, framing, TurningArt, Etsy mechanics). `dna-kiosk-conventions` gained the site style rules; `study-site-builder` gained the new-course directions rule and the CHANGELOG pointer.
- **Kiosk-Project-Summary.md:** "Where things live" map in Start here; stale Fable/Opus line, Key Principles (incl. the wrong manual cache-bump rule), style paragraph and marketing section removed or pointed to skills; page-by-page reference moved to `docs/site-pages.md`; finished and stale Pending items moved here; Etsy handoff open items and one current block of art history course flags added to Pending. About 131,000 → about 80,000 characters.
- **Project docs deleted** after reading: artist statement and bio, print descriptions (already in Square), Etsy handoff, 18 course handoffs.
- **Memory** trimmed to facts and decisions (ways-of-working, preferences, art-business, etsy-instagram-automation, overview).
- Checked: `tools/site/check.js` PASS.

-----

## Moved from Pending (Dec 6 2026, steering cleanup)

Finished items taken out of the steering doc's Pending list, grouped by their old heading.

### From December 5 2026 (originals, print cards)

- [x] **Shared card redesign for prints and originals** (live Dec 5 2026; see CHANGELOG).
- [x] **New card on the iPhone:** David checked; previous/next painting taps work (Dec 5 2026).
- [x] **Swiping on the card on the iPhone:** David checked, smooth (Dec 5 2026).
- [x] **Study carousel on iPhone:** confirmed working by David on a real iPhone (Nov 27 2026).
- [x] **Admin date filters on phones:** David checked; works as is (Nov 27 2026).
- [x] **Admin home-screen icon re-added and Oct 31 receipt re-attached** (David, Nov 27 2026).
- [x] **Gallery on phones (≤600px):** David decided phones stay centred (Nov 27 2026).

### From November 29 2026 (Etsy connect)

- [x] **Etsy Seller App connected** (Nov 29 2026). Plan and order of work: the Claude Doc "Handover - Etsy and Instagram Automation (Nov 25 2026)".
- [x] **Square feed check, Etsy AI-photo rules, Kansas tax** (Nov 29): Merchant Center and Pinterest read the Lambda `feed.xml` (built live from Square); Facebook/Instagram use Square's own Meta link; Etsy collects Kansas tax as marketplace facilitator.
- [x] **All 51 Etsy drafts created** (Nov 29 2026): mockup crop, door mockup, scan; auto-renew; 20 oz.
- [x] **Drafts published** by David (Nov 29 2026). Each still needs his real print photo before Etsy's early-2027 enforcement; Claude attaches photos with the `image` task.
- [x] **Etsy videos on all 51 drafts** (Nov 29 2026).
- [x] **`dna-kiosk` Lambda raised to 512 MB / 30 s** by David (Nov 29 2026).
- [x] **Etsy orders into the admin sales log, with fees** (Nov 29 2026; see CHANGELOG).
- [x] **Titles, Giclée category, attributes on all 51 listings** (Nov 29 2026).
- [x] **Square-to-Etsy for new items (Dec 1 2026, David):** no runner; Claude does the Etsy steps in the same session whenever a print is added to Square with Claude.
- [x] **Instagram first scheduled run (Fri Dec 4 2026):** failed with "API access blocked" (Meta dropped the connection); David reconnected from admin and a manual run posted the Umbrella, Reverie Reel. It plays but did not show in the Reels tab, so catalog Reels moved to 9:16 copies (`reel-videos/`), with a failure email and admin Post now (branch `instagram-reel-videos`).

### From November 25 2026 (technique courses on the plate viewer)

- [x] **Technique courses on the plate viewer pushed to main Nov 25 2026.** Note for later sessions: `smoke.js` cannot launch Chromium in the Mac sandbox (run it on a cloud copy of the built site), and pushes go from a cloud clone because the Mac sandbox has no GitHub credentials.
- [x] **Captions:** every technique slide image now has a two-line caption (`cap` on all 48 slides, Nov 25 2026); full citations stay on the credits page.
- [x] **iCloud bundles match the repo** (Nov 27 2026): every course's `Public Study Site/` (Neoclassicism and Rococo: the two `Public Study Site - Mode 2 - …` folders; Japonisme: new `Public Study Site/`) now holds the repo's data, credits, sources, redirects, settings and `img/`. Replaced or unused files moved to `unused/superseded-2026-11-27/`, nothing deleted. Re-sync after any course push.

### From November 24 2026 (High Renaissance thinning pilot + plate viewer)

- [x] **High Renaissance thinning pilot and plate viewer pushed to main Nov 24 2026** (a6946f5, deploy green). Nine dropped pages and the moved pages redirect through stubs.
- [x] **Plate viewer rollout complete Nov 27 2026:** every art history course is on the plate viewer at 7 works (Japonisme, Post-Impressionism, and Fauvism and Early Expressionism were the last three).

### From November 19 2026 (image rights; public courses move here)

- [x] **David: Search Console → Image Metadata → Validate fix** (done Nov 27 2026) (creator/copyrightNotice/license warnings on high-and-low-key and theme-local pages; fix live Nov 19).
- [x] **Gutenberg re-check, Composition plates** (Nov 27 2026): Gutenberg is back; the plate pages carry only the eBook's general licence line, no rights statement for the images, so `licenseUrl` and `copyrightNotice` stay null (same rule as the 52 below). 10 Gutenberg plates remain after thinning. The Brooklyn Hiroshige entry already points at a working record.
- [x] **Skill text** (Nov 27 2026): ownership text was already in all three course skills; the Fable/Opus split (study-site-builder, dna-kiosk-conventions) and the Chrome lecture-search line (art-history-course-builder) proposed to David as skill updates.
- [x] **Project instructions** updated by David: this project runs the public courses end to end (confirmed Nov 27 2026).

### Process and tooling backlog (David, Nov 6 2026) — not started

- [x] **`tools/site/check.js`** (built Nov 6 2026) — static check over every `*.html` and every built course: each image and local link resolves; `<title>`, canonical and `og:*` unique and present; JSON-LD parses; every `sitemap.xml` URL exists and every page is in the sitemap; no `?v=` string older than the current `V` in `build-course.js` / `site-chrome` version; banned phrases ("Week N", "Free study guide", authorship lines); every `work` slide with `look` has 2 to 5 bullets (3 to 5 until Nov 18 2026); every image key has a credits entry; course images ≤ 1600 px long edge. Run after every build; fail loudly. Site-wide from the start, not study-only.
- [x] **`tools/site/smoke.js`** (built Nov 6 2026) — headless Chromium (GA blocked) at 1440 and 390 px over index, gallery, originals, shipping, study.html, show pages and one page per course: 0 console errors, no sideways scroll, site menu opens, Prev/Next pinned on phones in courses, hero fits on index; writes the two screenshots David reviews. Same script every time; its output is the report.
- [x] **Shared chrome for the main pages** (built Nov 6 2026, branch `shared-chrome`) — the 10 main pages (index, gallery, originals, shipping, varied-readings, five show pages; shop excluded as legacy) now draw their bar from `site-bar.js` and take their tokens from `site-tokens.css` + `site-bar.css`; the inline `:root` and every `nav`/`.nav-*` rule is gone from each page. Index keeps its own look via `<nav data-chrome-nav data-ig="pill" data-cart="off">` (the pill + hidden note live in `site-bar.js`/`.css`). Gallery's cart click opens the cart in place through an `openCart()` hook. Page-specific styles stay inline. A bar/tokens bump still means updating `?v=` on these 10 pages + `study.html` by hand; `check.js` fails on a stale one.
- [x] **Course registry** (built Nov 6 2026, branch `course-registry`) — `tools/study/courses.json` (lane, order, name, label, dates, card image + text per course) is the one place a course is listed. `node tools/study/build-registry.js` writes the `STUDY` array into `site-chrome.js` (between `/* STUDY:START */` … `/* STUDY:END */`) and the cards + JSON-LD into `study.html` (between `<!-- COURSES:START -->` … `<!-- COURSES:END -->`); technique "N parts" (was "course · N parts" until Nov 10 2026) is counted from the data. When `site-chrome.js` changes it bumps `V.chrome` in `build-course.js` and the `?v=` in every `.html` in the repo itself (a named list missed `study/color-wheel.html`), then says to rebuild every course. `--check` (run by `check.js`) fails on a stale output, a settings file missing from the registry, a registry slug with no settings file, or a missing card image. Installing a course is now: add one registry entry → run the script → rebuild courses. **`study-site-builder` §9 still describes the two hand edits — David to update the skill.**
- [x] **`tools/study/install-course.js <slug>`** (built Nov 6 2026, branch `install-tooling`) — §9.1–9.8 as one command: `--bundle <folder> --lane art-history|technique --name --label --card-img [--dates] [--after <slug> | --first] [--force] [--trailer …]`. Branch `install-<slug>` → copy bundle + settings → resize images (python3 + Pillow, ≤1600 px, q85) → build the course → add the registry entry and run `build-registry.js` → rebuild every course → `check.js <slug>` → `smoke.js <slug>` → commit on the branch. Stops at the first failed step; never pushes. Held works, retired pages and handoff-approved generator changes (§9.3) are done by hand before running it. Placement in the lane: last by default, `--after <slug>` or `--first` for date order. `--force` (re-install) clears the previous install folder and course home page first, so dropped works/pages/images do not survive, and updates the registry entry from any registry flags passed (Nov 6 2026).
- [x] **Split this document** (Nov 6 2026) — `Kiosk-Project-Summary.md` is current state only (Start here, What's Live, infrastructure, Pending, setup notes, contacts); every "Completed This Session" and "Previously Completed" block moved, unchanged, to `CHANGELOG.md`, newest first. New session blocks go at the top of `CHANGELOG.md`.
- [x] **Lambda route tests** (built Nov 6 2026) — `tools/lambda/test.js` runs the real `index.mjs` handler with every `@aws-sdk/*` import swapped for an in-memory stub (`tools/lambda/hooks.mjs` + `aws-stubs.mjs`) and `https.request` replaced by a fake Square; no SDK, credentials or network. Asserts: no token → 401 on all 38 `/admin/*` + 19 `/admin/jill/*` route patterns with no table touched; `JILL_TOKEN` rejected on every `/admin/*` route and `ADMIN_TOKEN` on every `/admin/jill/*` route; `/checkout` and `/cart` send exactly `SQUARE_LOC` and never `LHXVQB0QCW9R1` even when the client injects it (and the id must not appear in `index.mjs`); a gallery print sale writes one conditional decrement to `dna-gallery-stock` and nothing to `dna-paintings` (fair sale: the reverse; zero stock: `reduced:false`, never negative). 262 assertions; `check.js` runs it and fails on any failure.
- [x] **Service-worker bump automated** (Nov 6 2026) — `deploy.yml` stamps the cache name from a content hash; no manual bump. `check.js` verifies the step exists and `node --check`s `index.mjs` and `admin-sw.js`.
- [x] **Gated pages in `smoke.js`** (Nov 6 2026) — admin, Jill's page, kiosk and booth are loaded logged-out at 1440/390: 0 console errors, no sideways scroll, gate present.
- [x] Deploy gate (built Nov 6 2026, branch `deploy-gate`) — `deploy.yml` runs `node tools/site/check.js` before anything is generated or uploaded, when the push changed `study/`, `tools/study/`, `tools/site/`, `tools/lambda/`, `index.mjs`, `site-*.js/.css`, a top-level `.html`, or the workflow itself (decided by `git diff --name-only` against `github.event.before`; a push with no usable base runs it). Other pushes (admin-sw.js, images, docs) skip it. A failed check fails the deploy with nothing uploaded.

### From November 11 2026, later afternoon (Composition Mode 2; course switcher)

- [x] **Course switcher** — replaced (Nov 11 2026, evening) by "study home" + divider at the top of the phone page dropdown and the breadcrumb moved above the search box on iPad/desktop. Check on a real iPhone: iOS may show "study home" in normal weight, and the divider needs iOS 17+.

### From November 10 2026, evening (technique slide model)

- [x] **Slide editor support for `topen` / `concept` slides** (Nov 10 2026, text fields only). Image swaps (img, alt, credit, example image + thumbnail) deferred by David until needed.
- [x] **Technique rebuilds** — all five technique courses are on the `topen`/`concept` slide model (Color Theory Nov 10; Pigments and Materials, Value and Light, Oil vs Acrylic and Composition Nov 11 2026). Fixture test: `node tools/study/test-technique-slides.js`.

### Next session — pick up here (from September 30 2026)

- [x] **Record ship-to state on online sales** — done (`shipState` on auto-logged online rows).
- [x] **Admin tax estimate overcounted online sales** — resolved by removing the estimate entirely (September 30 2026). Reports now shows only tax actually collected; Kansas-destination online orders are identifiable via the Sales CSV "Ship To" column.
- [x] **Keep the cart until payment is confirmed** — done September 30 2026 (evening); see "Completed This Session (September 30 2026)" in `CHANGELOG.md`.
- [x] **Auto-log online sales** — built September 30 2026 (evening).
- [x] **Re-price the stored cart** — built September 30 2026 (evening).
- [x] **Add one size dropdown** — done September 30 2026 (evening). Decision: list is generated from whatever sizes exist in Square; David corrects wrong Width/Height values in Square himself (33 × 37 Fast Eddy is correct; the others below are his to check).
- [x] **gallery.html modal link** — resolved October 2 2026: link hidden when the painting is at a gallery (`atGallery` added to `/products`).
- [x] **Study generator generalized + one layout** — done and deployed Oct 27 2026; see that session above.
- [x] **Delete the 114 unused images** in `study/art-history/classical-myth/img/` — done Oct 30 2026 (22 MB; the deploy's `--delete` sync removed them from S3). Full set still in git history and on `archive-classical-myth-full-2026-10-27`. S3 bucket was ~379 MB before (receipts 173 MB, `past/` 51 MB, study courses 146 MB).

### Ongoing

- [x] **Admin panel mobile/UX overhaul** — closed Nov 6 2026 (David): the UI was improved incrementally over October; no functionality changes are needed. Not a to-do.

-----

## Completed This Session (Dec 5 2026, shared painting card; gallery grid like originals)

- **Shared card (`site-card.css`, `art-card.js`) on gallery.html and originals.html (David picked it from mockups):** one painting per card; media strip under the image (the painting, then the wall mockup for prints or `etsy-photos/<slug>-framed*.jpg` for originals, then `etsy-videos/<slug>.mp4`), found by file name with a HEAD check and never moving to another painting; arrows on the card's edges (phone: "previous painting / next painting" under it) and the arrow keys move between paintings; tap the image for a full view. Lowercase everywhere, including the medium ("acrylic on canvas") and the card notes.
- **gallery.html:** grid now matches available originals (square cells, painting bottom-left, title only); the to-scale wall (`layoutWalls` etc.), the old detail modal and the fullscreen viewer are gone. Sizes are plain rows with the smallest chosen to start, one "add to cart"; share is a link (phone share sheet, else Pinterest/Facebook links). The print card links to the original via `/originals.html?view=<id>`.
- **originals.html:** buying only in the card (price, "local delivery", "buy on etsy" when live); "local delivery" swaps the card's right side to the Dec 3 email step with a "back" link; the lightbox and delivery pop-up are gone; `?view=<id>` opens a card; "prints of this painting" links to `/gallery.html?view=<id>`. Year headings now match the gallery; the divider under the size filter removed. Every original is described as framed.
- **index.mjs:** `/originals` returns `alt`.
- **Deploy trap:** the S3 sync uploads only `site-*.css` (and `study/*.css`), so the card stylesheet first shipped as `art-card.css` never reached the site and the live card was unstyled for a few minutes; renamed to `site-card.css`. New shared stylesheets must be named `site-*.css`.
- **Swipe (follow-up):** a left/right swipe on the card's image or the full view moves through that painting's pictures and video (the full view skips the video); painting-to-painting stays on the arrows and the previous/next links. A swipe does not count as a tap. Tested with simulated touch; David confirmed the previous/next links work on his iPhone.
- **Video and smoothness (follow-up, David on his phone):** swipes reach the video on the card and in the full view; the video is silent and looping with no browser controls (Safari's controls took over swipes and showed a pause button); a tap pauses/resumes. Card swipes swap the picture in place with all photos preloaded, and the image area keeps one height (desktop min(560px, viewport − 210px), phone 56vh), which removed the flicker and resizing. Both pages draw their grid even if `art-card.js` is missing (a deploy briefly served the new page before the script, leaving the grid on placeholders).
- **Wall photo (follow-up):** the card uses `etsy-mockups/<slug>-crop.jpg`, the 4:3 crop with no door that Etsy shows first, instead of the full photo (which differs by background: wide or tall, door in view).
- **Menu button (follow-up):** the striped red/yellow/blue icon is now the color wheel mark (`color-wheel-mark-96.png`) in `site-bar.js` and on study/color-wheel.html; the menu's "color wheel" row lost its icon. V.bar 6, V.chrome 34, main pages' `?v=` updated by hand, all courses rebuilt (only cache strings changed).
- Checked: both site checks; add to cart from the card (10 x 10 Fast Eddy into the cart at $40), arrows, no page errors, against a local copy of the live feed. Not yet checked on a real iPhone; video playback and the share sheet not tried in a real browser.

-----

## Completed This Session (Dec 5 2026, Blue Goose Etsy link, print descriptions, Alt Text)

- **Blue Goose "buy on etsy" (fixed):** the listing was published on Etsy after the 4:23 pm sync, which had stored `state: draft`; `orig_QSTD7GD3DI4ATSS2F46OCM3T` in dna-etsy set to `active` by hand, and the button now shows. Root cause: `syncEtsyOriginals` only runs on admin load (inside the 8 s cap), so a listing published on Etsy shows on the site only after the next admin load (see Pending).
- **Print descriptions rewritten with David (project doc `claude/print-descriptions-draft.md`):** the visible description is now only what the picture can't say (place, when, why, what caught his eye) in David's words; blank when there's nothing. 19 of 51 have a line, 32 are blank. Researched eight artists' sites first (facts only, series boilerplate, literal, or personal story; literal text only in alt).
- **New Square custom attribute "Alt Text"** (STRING, items, key `alt_text`, definition WM2O3RAEM3KK3ES66L523ISY): a literal description of each painting, written for all 51 and checked against each image. `buildProductList` returns it as `alt`; gallery image alt, `prints/*.html` meta/OG description (`generate-prints.js`) and `feed.xml` read `alt` first, then the description. Square descriptions (`description_html`) updated for all 51; all verified from the live `/products` feed.
- **Not changed:** Etsy listing descriptions (David: leave as is); Square Online's `ecom_seo_data.page_description` still holds the older SEO text (only used by the Square Online store).
- **Deploy order note:** the workflow builds `prints/*.html` before the Lambda deploy, so a change to `/products` fields only reaches the print pages on the following deploy.

-----

## Completed This Session (Dec 5 2026, Etsy originals: markup, free US shipping, large originals)

- **Etsy original price = site price + $200 (David):** `ETSY_ORIG_MARKUP` in index.mjs; the `original` draft task and `syncEtsyOriginals` both use it, so the existing 26 original drafts are repriced on the next sync. TurningArt originals stay at site + $100 (entered by hand).
- **Large originals now on Etsy (reverses the Dec 3 decision):** new Etsy shipping profile **"Original Paintings - Free US Shipping"** (id 322596723724; fixed $0, US only, from 66205), made by the new `shipprofile` task. David buys the label per sale; UPS Ground via a discounted label is about $62–90 for a 30 x 40 in a 45 x 35 x 5 box (USPS Ground Advantage oversized is $113–266; a box past ~46 x 36 x 6 hits UPS Large Package pricing, ~$312). `originals.py` sends large originals to that profile with a "Free shipping in the US" bullet and sets `shop_section_id`. 45 x 35 box weight 15 → 17 lb (30 x 40 framed weighs 13.75 lb).
- **Drafts created:** Blue Goose (4633204645, $1,100: framed photo, scan, frame-corner photo, video; photos in `etsy-photos/`), plus Beer Drinker, Evening Walkers, Yellow Umbrella, Umbrella Reverie, Side Street Suburbs ($1,100) and U.S. 380, A Walk in Blue and Green ($1,000), each with the scan and video. All unpublished: David reviews; framed photos still to come for the seven.
- **Master record:** `iCloud Art Business/Paintings/Catalog/Painting Catalog.json` (private, kept out of this public repo because it holds buyers): one entry per Square painting (51), original status and sale, file locations, listing IDs, plus a size table (frame = canvas + 1 in, 2.25 in deep; weight measured only for 30 x 40, others estimated by area; standard box per size).
- **TurningArt:** profile updated (website, bio from the official statement/bio, 8 exhibitions, CV link); Blue Goose submitted as piece 185796 (open edition, original $1,000, digital, all four partner platforms). TurningArt JPEGs (sRGB, full resolution) being written to `For Web/TurningArt/` from the For Printing TIFFs; square paintings skipped (TurningArt crops to 3:4).

-----

## Completed This Session (Dec 5 2026, + Sale window and stock change log)

- **+ Sale window layout (David):** Date, then Source / State / Gallery %, then search and the painting list, the picked painting and **Add** (was "Add to cart"), the cart, sales tax with a new **Clear** button, then Log sale and Checkout. Source and State apply to the whole cart (`sellRetagCart`). Gallery sets tax to 0 and locks it; leaving Gallery restores the default rate. Gallery items can now be added to the cart.
- **Log sale logs the whole cart:** `sellLog` posts every cart line (plus a finished pick not yet added), then closes the window and shows the `#sell-return` banner listing each sale and its stock change. Failed lines stay in the cart. Previously it logged only the picked line and left the window open with a small gray note, which read as a failed sale.
- **Stock change log:** `takePrintStock` (UpdateCommand with `ReturnValues: UPDATED_NEW`) and `noteStockChange` in index.mjs write `stockChange: { where: 'home' | gallery name, size, from, to }` (or `none` / `error`) onto the sale row for admin Log sale, gallery sales, Square register checkout, online order sync and Etsy sync. `adminUpdateSale` keeps it on edit. Admin shows it on each sale row (`stockChangeLabel`). Lambda tests added (630 pass).
- **Phoenix Sunflower No. 1 (Dec 5 gallery sale):** gallery stock shows 1 large after the sale; no prior count was recorded and the server logged no error, so David went with the assumption that it was 2 → 1. No data changed.

-----

## Completed This Session (Dec 5 2026, online sale alert)

- **"Got it" is shared across devices (David):** the new-online-sale alert's dismissed mark moved from per-device `localStorage` to `__config__.onlineSeen` in the paintings table. `PUT /admin/online-seen` (`adminSetOnlineSeen`) is a conditional `UpdateCommand` on that one field that never moves it backwards; `/admin/paintings` and `GET /admin/config` return it. admin.html takes the later of the shared and local marks, saves both on "Got it", and re-checks `/admin/config` on `visibilitychange` so an open device clears without a reload.

-----

## Completed This Session (Dec 4 2026, site icon)

- New site icon: square crop of *Yellow Umbrella* (David chose the café crop over Umbrella, Lime, Sunflower and others), from `For Printing/2025/Yellow Umbrella.tiff`; 32/96/180/512 sizes and root `apple-touch-icon.png`; icon tags added to `shop.html` (it had none).
- Open: David to check whether a homepage bookmark on his iPhone still shows the admin icon.

-----

## Completed This Session (Dec 4 2026, Instagram fixes)

- **First scheduled post failed:** Meta answered "API access blocked" for every attempt (11:00). David reconnected from admin; a manual `{task:'instagram'}` run posted Umbrella, Reverie as a Reel. The tagging check still returns #10 (expected under Unified Login).
- **Reels in 9:16:** `tools/etsy/reels.py` makes `reel-videos/<slug>.mp4` from `etsy-videos/` (1080 x 1920, silent AAC track; portrait and square center-cropped, the 8 landscape paintings whole on a blurred, enlarged copy, both David's picks). Catalog Reels use them; the deploy syncs `reel-videos/*.mp4`. Etsy videos unchanged.
- **Failure email:** a scheduled run that posts nothing (failed, or not connected) emails `NOTIFY_EMAIL` with Meta's error and the reconnect step.
- **Admin Post now:** `POST /admin/instagram/post-now` posts the next item at once (skips the 12 h guard), one run at a time via a `postlock` row; admin watches the Posted list when a video outlasts the request.
- Lambda tests 624 pass; check and smoke pass.

-----

## Completed This Session (Dec 4 2026, work-page footnote)

- **Generator (`build-course.js`):** optional work-slide `note` (plain text, `*Title*` for italics) and `noteUrl` (links the italic title), rendered just above the image credit as `p.wnote`: two points under the main text (plate: 12.9px desktop / 13.9px phone), thin 2px navy rule at left (David picked it over a tinted box and book icons). Indexed for search. A side note, not a source: not listed in `sources.js` (David). `guideCss` 21, `plateCss` 4; all courses rebuilt.
- **Mannerism, An Allegory with Venus and Cupid:** note "Alan Fisk's *Cupid and the Silent Goddess* (2003; reissued 2022) imagines how it was made in Florence in 1544.", linking the publisher page (Page d'Or Books). The author emailed David Dec 4 2026. Independent fact review: pass on every claim (publisher page: "Florence, 1544", original edition 2003, published May 2022).

-----

## Completed This Session (Dec 3 2026, originals grid)

- **originals.html:** the one-column list became an image grid (3 across desktop, 2 on phones), each painting whole in the navy outline, tap for the lightbox. Each available card: title, medium · size, price, "inquire" (mailto with title, medium, size and price; was "contact"). Sold works now show: catalog paintings from `/products` with `originalAvail` false (At Gallery and market items excluded), listed after the available ones in each year, faded, with a "sold" tag and no price. Year nav, size filter, intro sentence and the At Gallery hide unchanged. Inspired by vanessalacy.com's originals collection (David).
- **Known limit:** "sold" is inferred from the Square `Original Available` toggle being off; there is no separate sold field. David confirmed the 11 shown are fine.
- **originals.html lightbox (bug, existed before the grid):** on phones a tap on ✕ closed the lightbox and the follow-up click landed on the cart icon under it, opening the gallery cart. The overlay's touchend is no longer passive and cancels that click; ‹ › taps now move instead of closing.
- **originals.html buttons:** price on its own line, then "contact the artist" (outlined, mailto; was "inquire") and, when the painting's Etsy listing is live, "buy on etsy" (filled navy), stacked, same width (David picked the stack and the label; style C).
- **Menu (site-chrome.js/.css v33, David):** order is home, prints, available originals | shipping & returns, contact | art history, technique, color wheel. No "study" link: the two course groups are top-level rows (chevrons open the course lists; the group name links to the study page). "contact" (menu and footer) opens a card: "Please email me with any questions or concerns, or if you just want to chat." with an "email david" button (mailto, subject "Contact"). Guest book removed from the menu, footer, homepage band, and the gallery and shipping pop-ups (kiosk.html and the Lambda /guestbook route unchanged). All courses rebuilt for the chrome version.
- **originals.html:** intro tagline removed (David).
- **originals.html local delivery (David):** "contact the artist" became a "local delivery" button (outlined, above "buy on etsy") that opens a card: painting thumbnail, title, size and price, the text "In or near the Kansas City area? Email me to begin the process. I'll send a Square purchase link and we can arrange delivery.", and a navy "contact the artist" mailto (subject "{Title} - Local Delivery", body title, size, price). Closes with ✕, outside tap or Esc.
- **admin.html sold originals (David):** once an original has a logged sale, the inventory price column shows "—" and the edit panel has no Price Override field (the sold line shows the sale price); saving other edits keeps any stored override.
- **admin.html size overrides:** after a painting's price override changes, a confirm offers the same override (or clearing it) for every other unsold original of that size (orientation-agnostic, market items excluded), listing titles and current overrides. Saves through the same PUT as the edit panel.
- **Etsy originals (index.mjs):** `getOriginals` split into `buildOriginals()`; `/originals` adds `etsyUrl` for listings the sync last saw `active`. New Etsy tasks `original` (draft: site price, quantity 1, box size/weight from `ETSY_ORIG_BOXES`, refuses At Gallery / unavailable / no-box, map row `orig_<squareId>`) and `originalsync` (dry run). `syncEtsyOriginals()` runs after the Etsy order sync: deactivates a live listing whose original is sold in admin, toggled off, or At Gallery; reactivates one it deactivated once the painting is available again; keeps the Etsy price equal to the site price; records each listing's state. Etsy order sync logs an original listing's sale as type `original` with no print stock change. `property` task accepts original listings. Lambda tests: 618.
- **tools/etsy/originals.py:** builds the 34 original drafts (scan + the print video; title "{Title}, Original {Oil|Acrylic} Painting, Framed, {W} x {H} in"; description: Square text minus print lines, then signed by the artist, certificate of authenticity, canvas size 1.5" deep framed, one of a kind, shipping calculated at checkout).
- **Decided, not built (David):** originals go to Etsy

-----

## Completed This Session (Dec 2 2026, landing page statement)

- **Landing page `about` (index.html):** the cut-off sentence ("…to express and reinterpret") replaced. The artist statement went up first and was then swapped (David: it reads hokey on the site, fine on a gallery wall card) for his one line: "david nicholson paints in kansas, uses both acrylics and oils, and simplifies elements to basic structures, shapes, and colors: the important bits."
- **Official statement and bio** (David): written for the NOTO Arts Center show in Topeka; full text in the claude.ai project doc `claude/artist-statement-and-bio.md`. Use as written when David asks again.
- **Unchanged on purpose (David):** the og/twitter description ("Kansas-based regionalist pop painter working from observation…").

-----

## Completed This Session (Dec 1 2026, Instagram pipeline)

- **Decision (David):** no GitHub Actions runner or Square webhook for Square-to-Etsy. New prints are added in a session with Claude, and Claude does the Etsy steps (4,000 px JPEG from the For Printing TIFF, mockups, video, draft via `/admin/etsy/task`) in the same session.
- **Meta app "DNA Posting"** (David): Instagram API with Unified Login, business portfolio David Nicholson LLC, configuration `1164631086325875` with `instagram_content_publish`, redirect `https://davidnicholsonart.com/admin/instagram/callback`, @ account added as Instagram Tester (development mode; no App Review needed for own account). Keys in Secrets Manager `dna/meta` (`appId`, `appSecret`); role policies `meta-secret-read` and `instagram-upload` (s3:PutObject `instagram/*`); table `dna-instagram` (key `id`).
- **Lambda (`index.mjs`):** `POST /admin/instagram/connect` (Meta dialog with `config_id`, 30-min `pending_<state>` row), public `GET /admin/instagram/callback` (code exchange on graph.facebook.com v27.0, account from `/me/assigned_instagram_accounts`, `tokens` row; Business Integration System User token, no expiry by default), `GET /admin/instagram`, `POST /admin/instagram/upload-url` (presigned PUT to `instagram/<id>.jpg`), `POST /admin/instagram/queue`, `PUT|DELETE /admin/instagram/queue/:id`. Scheduled `{ task: 'instagram' }`: oldest queued photo first (3 tries, then logged as failed); empty queue posts a catalog painting not posted in 120 days (never-posted first, random within rank; a painting Instagram refuses is logged `skip` and the next is tried, up to 3); never two posts within 12 h. Log rows `post_<time>`.
- **Captions:** catalog = title, then medium and size, then hashtags. Uploads = David's caption, plus the fixed tags if it has no hashtags of its own. Hashtags (David): fixed `#kcart #kansascityartist`, then per painting (`IG_TAGS`, by Square id) one broad tag (`#popart` on the 12 most colorful; otherwise `#originalart` / `#contemporaryart` / `#modernart` / `#midwestart` in rotation), the medium, and a subject tag; five total. Tags chosen after checking each tag's top posts on Instagram (art share, recency).
- **`/products`** now includes `medium` (Square custom attribute Medium).
- **Admin (`admin.html`):** Instagram tab: connect/reconnect, add a photo with optional caption (re-encoded to JPEG, long edge 1440 px, white padding when outside 4:5 to 1.91:1), queue with edit/delete and last error, last 10 posts with View links. `#instagram` opens the tab after sign-in.
- **Deploy:** `--exclude "instagram/*"` on the S3 sync so `--delete` keeps uploaded photos.
- Lambda tests 592 pass (Instagram routes admin-only, queue, connect/callback, queue post, 12 h guard, catalog fallback with a refused painting).
- **Later the same evening:** connected as @dave_nichol_son (ad permissions removed from the configuration first); test upload and catalog posts published. Added: `force:true` on manual runs skips the 12 h guard; center crop to 4:5–1.91:1 with the admin preview showing the result (replaces white padding); carousels of up to 10 photos (all take the first photo's shape); one MP4/MOV upload posts as a Reel; catalog fallback alternates image and the painting's `etsy-videos/<slug>.mp4` Reel (image if the video fails); uploads without hashtags get the fixed tags + a rotating broad tag + `#painting`. David raised the Lambda timeout to 2 min and created schedule `instagram_post` (cron `0 11 ? * TUE,FRI *`, America/Chicago). `{task:'instagram-check'}`: product-tag eligibility not readable under Unified Login (tabled; see Pending). Lambda tests 602 pass.


## Completed This Session (Nov 29 2026, Etsy orders, titles, category, attributes)

- **Etsy order sync** (`index.mjs`): `syncEtsyOrders()` runs on every admin load (side by side with the Square online sweep, both under the 8 s cap) and on the scheduled `{task:'recurring'}` run (`etsyLogged` in its result). Paid Etsy receipts since Nov 29 2026 (canceled and fully refunded skipped) become sale rows `etsy_<receiptId>_<n>` in `dna-sales`, channel `etsy`, no `tax` field (Etsy remits sales tax, so these stay out of the tax-collected figures), price = item price, `shipState` for US orders; print stock decremented; marker `sync_etsy_<receiptId>` so a receipt is handled once. Paintings matched by the `listing_<squareItemId>` rows, then by the title before " | " or ", Fine Art Print". Does nothing (no Etsy calls) when Etsy is not connected.
- **Etsy fees** (`etsyFillFees`): fee debits from the shop payment ledger that point at the receipt's order lines, the receipt, or (renewals) its listings, plus the Payment's processing fee when the ledger has none; spread over the sale rows by price as `etsyFees`. Retried each sync for 14 days, then kept as found (`feesPartial`). Lines kept on the marker (`feeLines`) for checking against Etsy's order page after the first real sale; ledger field matching not yet seen on a real order.
- **Admin** (`admin.html`): Etsy is its own channel — "Etsy" label in the sales list, channel filter and edit-sale menu, new-sale alert, sales export; Etsy revenue card (after fees); `saleNet` = price minus `etsyFees`. `adminUpdateSale` keeps `etsyReceipt` and `etsyFees` on edit.
- **New Etsy task actions:** `taxonomy` (read-only: a category's subtree and attribute options) and `property` (set one attribute on a listing; refuses listings the draft task did not create). Test stub `PutCommand` now honours `attribute_not_exists(id)`. Route tests 563 pass; check.js PASS.
- **Listings (David approved):** all 51 titles now "{Title}, Fine Art Print"; all 51 moved to Art & Collectibles > Prints > Giclée (121); attributes on all 51 (509 writes, none rejected): primary and secondary color, orientation, subject (general; never Religious; *Birdhouse, X-Mas 24* none and no holiday; *Two Dogs* Abstract only), Unframed, Mat included, 1 piece, Archival paper, Living room / Bedroom / Office, Contemporary. `tools/etsy/listings.py` drafts now use the short title and Giclée.
- David raised `dna-kiosk` to 512 MB / 30 s. All 51 listings are published (active).

## Completed This Session (Nov 29 2026, Etsy mockups, Square fixes, first draft listing)

- **Square catalog fixes (David approved each):** SEO text on 27 acrylic paintings changed from "original oil painting" to "original acrylic painting"; *Commuter* Medium set to Oil on Canvas; *Fast Eddy* SEO text rewritten (it described another painting) and its description reworded. Read back after each write; only those fields changed.
- **Mockup generator** `tools/etsy/mockup/gen.py` with David's three real 12x16 mat photos (vertical 9x12, square 10x10 bottom-weighted, horizontal 12x9 straightened). Picks the mat by painting shape; the mat hides up to 15% as on the real prints; note "Frame not included." `tools/etsy/*` is excluded from the S3 sync (photos stay private). All 51 mockups in `etsy-mockups/` (public, for Etsy to fetch).
- **Lambda:** `GET /admin/etsy/task?state=` runs one single-use task row `task_<state>` from `dna-etsy` (30-minute limit). Actions: `info` (shipping and processing profiles, print taxonomy), `draft` (createDraftListing plus Size variations, records `listing_<squareItemId>`), `image` (upload from davidnicholsonart.com or Square's image host). Route tests 545 pass.
- **Etsy settings found:** shipping profile "Calculated Shipping" 118161763517 (David's existing, calculated, worldwide); processing profile ready_to_ship 1–3 days 1406482144457; taxonomy 119 Art & Collectibles > Prints. Listing package: 1 lb 4 oz, 18 x 14 x 2 in (estimate, not weighed). Etsy prices $45 (large) / $30 (small); who_made i_did, when_made made_to_order.
- **First draft:** *On Main*, listing 4628486069, mockup rank 1, scan rank 2. Waiting on David's review before the other 50.
- **All 51 Etsy drafts (Nov 29, later):** cropped mockup (4:3, no door) is image 1, door mockup 2, scan 3; auto-renew on; weight 20 oz; prices $45 / $30 with Square SKUs; 13 tags each (`tools/etsy/listings.py` holds the per-painting place and subject tags). Generator now writes `<slug>.jpg` and `<slug>-crop.jpg`. New task action `update` (allow-listed listing fields). Draft listing IDs are in `dna-etsy` rows `listing_<squareItemId>`. All 51 remain drafts for David to publish.
- **Etsy listing videos (Nov 29, evening):** 51 pan-and-zoom videos (version B: detail, second detail, pull back to the whole painting; 12 s, silent, shaped to each painting) rendered from David's full-resolution print files (iCloud `Art Business/Paintings/For Printing`, converted to 4000 px JPEGs on the Mac mini). Script `tools/etsy/video.py`, detail points `tools/etsy/video-points.json`. Served from `/etsy-videos/` (deploy syncs `etsy-videos/*.mp4`); new task action `video`. All 51 uploaded to the drafts; 8 needed a second try after the Lambda hit its 15 s limit at 128 MB memory.
- Etsy rules noted: one real unedited photo of the actual print per listing (David to photograph each print); no fully bot-made listings (drafts, David publishes).

## Completed This Session (Nov 29 2026, Etsy connect)

- **Etsy Seller App** registered by David (approved automatically); keys in Secrets Manager `dna/etsy` (us-east-1, keys `keystring` and `shared_secret`), entered by David. Callback URL `https://davidnicholsonart.com/admin/etsy/callback`.
- `index.mjs`: public one-time routes `GET /admin/etsy/start?state=` and `GET /admin/etsy/callback` (ride the CloudFront `/admin/*` behavior; inert without an unexpired, unused `pending_<state>` row in `dna-etsy`, 30-minute limit, PKCE S256). Helpers `etsyKeys`, `etsyAccessToken` (refreshes under two minutes left and stores the new refresh token), `etsyApi(path, opts)` (sends `x-api-key: keystring:shared_secret`). Scopes: listings_r listings_w shops_r shops_w transactions_r.
- Route tests: Etsy routes refuse missing, malformed, unknown and expired states, never call Etsy when refusing, never leak the secret or verifier in the redirect, and touch only `dna-etsy`. 538 pass; check.js PASS. smoke.js not run (no page changed).
- David, AWS console: table `dna-etsy` (key `id`, String); inline policy `etsy-secret-read` on `dna-kiosk-role` (GetSecretValue on `dna/etsy` only); `dna-etsy` added to the `DynamoRead` and `DynamoItemWrite` blocks of the `dna-claude` policy.
- **Connected Nov 29 2026:** shop `davidnicholsonart` (shop id 25300520, user 67354263), 0 listings. Tokens in `dna-etsy` row `tokens`. To reconnect: write a fresh `pending_<state>` row (`verifier` 43–128 chars, `createdAt` ms) and open `/admin/etsy/start?state=<state>` within 30 minutes.

## Completed This Session (Nov 27 2026, American Scene, 1930s)

- New public course **American Scene, 1930s** (`/study/art-history/american-scene.html`), plate viewer, intro (Wood, American Gothic) + 7 Public Works of Art Project paintings released CC0 by the Smithsonian American Art Museum: Myers Italians in Jefferson Park, Chichester Mid-Hudson Bridge--Winter, Whiting Decoration, Richardson Employment of Negroes in Agriculture, Redin At Madrid Coal Mine, Comfort Gold Is Where You Find It, Durston Industry. Section "The United States, 1930–1934"; after The Birth of Abstraction. Fact review rounds 1 and 2 logged in iCloud; check.js and smoke.js PASS. This completes the planned course list.

## Completed This Session (Nov 27 2026, The Birth of Abstraction)

- New public course **The Birth of Abstraction** (`/study/art-history/birth-of-abstraction.html`), plate viewer, intro (Kandinsky, Improvisation No. 30 (Cannons)) + 7 works: af Klint The Ten Largest No. 7, Dove Sails, Delaunay Windows Open Simultaneously, Malevich Airplane Flying, Popova Architectonic Painting, Klee May Picture, Mondrian Composition with Red, Yellow and Blue (1927). Only artists public domain everywhere (David's call). Section "Europe and the United States, 1907–1927"; after Fauvism. Fact review rounds 1 and 2 logged in iCloud; check.js and smoke.js PASS.

## Completed This Session (Nov 27 2026, American Painting)

- Housekeeping: Gutenberg re-check of the Composition plates (fields stay null; pages carry only the eBook licence line); skill updates for the Opus-only model and the built-in browser proposed to David; project-instructions item closed.
- New public course **American Painting** (`/study/art-history/american-painting.html`), plate viewer, intro (Homer, Snap the Whip) + 7 works: Eakins The Champion Single Sculls, Sargent Madame X, Tanner The Annunciation (replaced The Banjo Lesson: no museum record), Hassam Late Afternoon, New York, Winter, Henri Snow in New York, Sloan The Wake of the Ferry II, Bellows Stag at Sharkey's. Section "The United States and Paris, 1871–1909"; after Art Nouveau. Fact review rounds 1 and 2 logged in iCloud; check.js and smoke.js PASS.

## Completed This Session (Nov 27 2026, Art Nouveau)

- New public course **Art Nouveau and the Vienna Secession** (`/study/art-history/art-nouveau.html`), plate viewer, intro (Mucha, Gismonda) + 7 works: Grasset Encre L. Marquet, Beardsley J'ai baisé ta bouche Iokanaan, Toorop Delftsche Slaolie, Steinlen Tournée du Chat Noir, Mucha JOB, Moser Fifth Secession Exhibition poster, Klimt The Kiss. Section "Europe, 1892–1909"; placed after Post-Impressionism. Fact review rounds 1 and 2 logged in iCloud; check.js and smoke.js PASS.

## Completed This Session (Nov 27 2026, later)

- Fauvism and Early Expressionism: section renamed "Paris, Dresden, Munich, and Vienna, 1905–1915"; the seven work pages moved folder, old URLs redirect (noindex), earlier redirect targets retargeted. check.js and smoke.js PASS.
- Steering doc: closed iPhone carousel, admin date filters, admin icon and receipt, gallery on phones (stays centred), Search Console image-metadata validation; slide-editor review reminders removed (David's call, Nov 27).
- iCloud bundles synced to the repo for all 20 courses; superseded files moved to `unused/superseded-2026-11-27/`.

## Completed This Session (Nov 27 2026) — Baroque course (new)
- New public course Baroque (Mode 2, plate viewer): 7 works + intro, 1 section "Europe, 1599–1694", 10 pages, 8 images, 2.5 MB. Works: Caravaggio The Calling of Saint Matthew, Rubens The Elevation of the Cross, Artemisia Gentileschi Judith Beheading Holofernes, Rembrandt Christ in the Storm on the Sea of Galilee (David's must-have), Velázquez Las Meninas, Vermeer The Milkmaid, Pozzo The Glory of Saint Ignatius (ceiling fresco; David: ceiling frescoes count as painting). Intro image Caravaggio The Supper at Emmaus; card image the Calling. Poussin cut to keep 7.
- Sizes: Gentileschi 78 1/4 × 64 in (ICCD and Uffizi-supplied GA&C 199 × 162.5 cm over the Uffizi web page's 146.5 × 108; David approved); Las Meninas 126 1/4 × 110 3/4 in from the Prado figure 320.5 × 281.5 cm as cited by Historylab (Prado page itself unreadable from the session); Pozzo vault in feet. Owner dates used: Rubens 1609–10, Vermeer about 1660.
- Fact review rounds 1 and 2; paraphrase check clean. check.js and smoke.js PASS. Installed with install-course.js after Mannerism.

## Completed This Session (Nov 27 2026) — Japonisme, Post-Impressionism, and Fauvism on the plate viewer
- Japonisme thinned from 17 to 7 works (option B, prints and design): Whistler The Golden Screen, Bracquemond Soup Plate, Van Gogh Flowering Plum Orchard, Cassatt The Letter, Toulouse-Lautrec Moulin Rouge: La Goulue, Vallotton The Protest, Dow Boats at Rest. Intro image Monet La Japonaise (was the plum orchard, which stays a work slide). Section "Europe and the United States, 1864–1895"; card dates "1864–1895". 17 redirect stubs; 9 images removed; sources pruned. Unsourced "poses as a Japanese courtesan" removed; Lautrec history line now "His first poster"; museum-attribution lines removed.
- Post-Impressionism thinned from 18 to 7 works (option A, the four leaders): Seurat Bathers at Asnières, Cézanne Basket of Apples and Mont Sainte-Victoire, Van Gogh Night Café and Starry Night, Gauguin Vision of the Sermon, Toulouse-Lautrec At the Moulin Rouge. Intro image Seurat The Circus (was Starry Night, which stays a work slide). Section unchanged. 92 redirect stubs; 10 images removed. Seurat lead corrected to the National Gallery (broad strokes, not dots); Van Gogh artist line moved to the Night Café.
- Fauvism and Early Expressionism thinned from 18 to 7 works (option A, one per center): Matisse Woman with a Hat, Derain Mountains at Collioure, Kirchner Street, Dresden, Gerstl Self-Portrait, Laughing, Marc Blue Horse I, Kandinsky Composition VII, Schiele Death and Maiden. Intro image Matisse Open Window, Collioure (was Woman with a Hat, which stays a work slide). Section "Paris, Germany, and Vienna, 1905–1915" (Oxford comma; URL unchanged). 71 redirect stubs; 10 images removed. "Taught himself to paint" removed from Gerstl (he studied at the Vienna Academy); Kandinsky and Schiele artist lines moved to their kept slides.
- Fact review rounds 1 and 2 on all three. check.js and smoke.js PASS.

## Completed This Session (Nov 26 2026) — Impressionism on the plate viewer
- Impressionism thinned from 18 to 7 works on the plate viewer: Monet Impression, Sunrise and Rouen Cathedral, West Façade, Sunlight, Morisot The Cradle, Degas The Dance Class, Renoir Bal du moulin de la Galette, Caillebotte Paris Street; Rainy Day, Cassatt Little Girl in a Blue Armchair. Intro image Pissarro Hoarfrost (was Impression, Sunrise, which stays a work slide; title now Orsay's English "Hoarfrost", was "White Frost"). Section "Paris, 1872–1894"; card dates "1872–1894".
- 11 works cut (Manet Olympia and Folies-Bergère, Monet Grenouillère, Capucines, Wheat Stacks, Water Lilies, Renoir Loge, Morisot Summer's Day, Degas Shallow Tub, Cassatt Child's Bath; Pissarro moved to the intro); 88 redirect stubs; 10 images removed; sources pruned. Artist lines moved to Impression, Sunrise and the Galette; intro shortened to one paragraph; Degas museum-attribution line removed.
- Fact review rounds 1 (2 fails: repeated words in the Cradle and Rouen leads; Renoir size confirmed from Orsay's 131.5 × 176.5 cm) and 2 (pass). check.js and smoke.js PASS.

## Completed This Session (Nov 26 2026) — Realism on the plate viewer
- Realism thinned from 18 to 7 works on the plate viewer: Courbet A Burial at Ornans, Bonheur The Horse Fair, Millet The Gleaners, Daumier The Third-Class Carriage, Homer The Veteran in a New Field, Repin Barge Haulers on the Volga, Eakins The Gross Clinic. Intro image Menzel The Iron Rolling Mill (was The Gleaners, which stays a work slide). Section "Europe and the United States, 1849–1875"; card dates "1849–1875".
- 11 works cut (Corot, Daumier Rue Transnonain, Millet Sower and Angelus, Courbet Studio and Wave, Manet Old Musician, Eakins Single Sculls, Breton, Homer Gulf Stream; Menzel moved to the intro); 74 redirect stubs; 10 images removed; sources pruned. Artist lines moved to Millet, Daumier, and Eakins's remaining slides; new intro text about the period; museum-attribution phrasing removed (Burial, Daumier).
- Fact review rounds 1 (5 fails: Burial visual claim and repetition, Daumier grid purpose, "St. Petersburg", Gross Clinic size now the Philadelphia Museum's 96 × 78 in.) and 2 (pass). check.js and smoke.js PASS.

## Completed This Session (Nov 26 2026) — Romanticism on the plate viewer
- Romanticism thinned from 18 to 7 works on the plate viewer: Fuseli The Nightmare, Goya The Third of May 1808, Friedrich Wanderer above the Sea of Fog, Géricault The Raft of the Medusa, Constable The Hay Wain, Delacroix Liberty Leading the People, Turner Rain, Steam, and Speed. Intro image Friedrich The Monk by the Sea. American works cut, so the section is "Europe, 1781–1844"; card dates "1781–1844".
- 11 works cut (Blake, Goya Sleep of Reason and Saturn, Delacroix Sardanapalus and Women of Algiers, Turner Temeraire and Slave Ship, Cole, Church, Bierstadt; Monk moved to the intro); 89 redirect stubs; 10 images removed; sources pruned. Artist lines moved to Goya, Delacroix, Turner, and Friedrich's remaining slides. New intro text; Goya and Delacroix history lines replaced.
- Fact review rounds 1 (4 fails: Wanderer "few upright canvases" removed, repeated words, Turner title now the National Gallery's) and 2 (one flag, "also called A Barricade", kept: the Louvre record lists it). check.js and smoke.js PASS.

## Completed This Session (Nov 26 2026) — Neoclassicism on the plate viewer
- Neoclassicism thinned from 18 to 7 works on the plate viewer: Hamilton The Death of Lucretia, West The Death of General Wolfe, Kauffman Cornelia, David The Oath of the Horatii, Labille-Guiard Self-Portrait with Two Pupils, David The Death of Marat, David Napoleon Crossing the Alps. Intro image David The Death of Socrates (was the Oath; David's choice). Section "Rome, Paris, and London, 1763–1800"; card dates "1763–1800".
- 11 works cut (Batoni, Mengs, Houdon, Boullée, Lavoisiers, both Canovas, Girodet, Sabines, Récamier; Socrates moved to the intro); old section's 18 pages redirect (95 stubs total); 10 images removed; sources pruned to the kept works (Canova lectures, Lavoisier reference and cut works' records dropped). Look bullets folded into one-to-two-sentence leads; new intro text; Oxford commas.
- Fact review rounds 1 (Marat size flagged, 50 1/2 in. confirmed as the nearest quarter of 128 cm; West capitalization and repetition; Oath wording) and 2 (one wording fix). check.js and smoke.js PASS.

## Completed This Session (Nov 26 2026) — Rococo on the plate viewer
- Rococo thinned from 13 to 7 works on the plate viewer: Watteau Pilgrimage to Cythera, Carriera Viscount Boyne (pastel), Boucher Triumph of Venus and Madame de Pompadour, Tiepolo Allegory of the Planets and Continents, Fragonard The Swing and Young Girl Reading. Intro image Fragonard The Progress of Love: The Meeting. Wieskirche cut (architecture), so Bavaria dropped: section "France and Venice, 1717–1772"; card dates "1717–1772".
- 6 works cut; 13 redirect stubs; 5 images removed. Dates now "about"; Oxford commas added.
- Fact review rounds 1 (4 fails: Girl Reading color, speed claim, size, Carriera mask) and 2 (pass); paraphrase check within round 1 (Met, NGA, and Frick pages not read verbatim). check.js and smoke.js PASS.

## Completed This Session (Nov 26 2026) — Japanese Woodblock Prints on the plate viewer
- Japanese Woodblock Prints thinned from 18 to 7 works on the plate viewer: Moronobu Entrance to Ageya-machi, Harunobu Woman Admiring Plum Blossoms at Night, Utamaro Three Beauties of the Kansei Period, Sharaku Ōtani Oniji III, Hokusai Great Wave, Hiroshige Plum Garden at Kameido, Yoshitoshi Moon over Daimotsu Bay: Benkei. Intro image Hokusai Red Fuji (unchanged). Section name unchanged, so kept pages keep their URLs.
- 11 works cut; 82 redirect stubs; 10 images removed. Intro text shortened; intro sub-line removed.
- Fact review rounds 1 (1 fail, notes acted on: Harunobu and Yoshitoshi history lines) and 2 (pass); paraphrase check within round 1 (Met object pages not read verbatim, HTTP 429). check.js and smoke.js PASS.

## Completed This Session (Nov 26 2026) — Northern Renaissance on the plate viewer
- Northern Renaissance thinned from 23 to 7 works on the plate viewer: Van Eyck Arnolfini Portrait, Rogier Descent from the Cross, Bosch Garden of Earthly Delights, Dürer Self-Portrait (1500) and Adam and Eve, Holbein The Ambassadors, Bruegel Hunters in the Snow. Intro image Campin workshop Merode Altarpiece. Section "Northern Europe, 1434–1565"; card dates "1434–1565". Look bullets dropped; new intro text; artist lines moved to each artist's first slide (Rogier now about 1399–1464, per the Prado).
- 16 works cut; 23 redirect stubs; 15 images removed. Two lines with museum-attribution phrasing removed (Dürer self-portrait, Bruegel rank claim).
- Fact review rounds 1 (7 fails, mostly in the dropped look lines) and 2 (pass); paraphrase check within round 1 (no runs; Met and Prado Garden pages not read verbatim). check.js and smoke.js PASS.
- Also removed the intro sub-line from Early Renaissance (missed in its rebuild; rule since Nov 24).

## Completed This Session (Nov 26 2026) — Early Renaissance on the plate viewer
- Early Renaissance in Italy thinned to 7 works on the plate viewer: Masaccio Holy Trinity, Piero Baptism of Christ, Uccello Battle of San Romano, Antonello Saint Jerome in his Study, Botticelli Primavera, Mantegna Lamentation over the Dead Christ, Botticelli Venus and Mars. Intro image Masaccio The Tribute Money. Section "Italy, 1425–1485"; card dates "1425–1485".
- 8 works cut (Gentile Adoration, Fra Angelico Annunciation, Botticelli Adoration, Piero Duke and Duchess of Urbino, Pollaiuolo Saint Sebastian, Bellini St. Francis, Ghirlandaio Old Man and Boy; Tribute Money moved to the intro); 15 redirect stubs; 7 images removed. Holy Trinity size added (667 × 317 cm; Smarthistory caption, confirmed by two more sources).
- Fact review rounds 1 (6 fails), 2 (2 fails: Uccello's fallen knight is reversed foreshortening, Primavera figure count) and 3 (all pass); paraphrase check (1 fail, Piero lead, fixed). check.js and smoke.js PASS.

## Completed This Session (Nov 26 2026) — Classical Myth on the plate viewer
- Classical Myth rebuilt and thinned to 7 works on the plate viewer (`"viewer": "plate"`; Greek-key dividers kept): Euphronios krater (Heracles and Antaeus), Venus de Milo, Botticelli Birth of Venus, Titian Diana and Actaeon, Rubens Judgement of Paris, Ingres Oedipus Explains the Riddle of the Sphinx, Moreau Oedipus and the Sphinx. Intro image Caravaggio Bacchus. Section renamed "Greece to Paris, 515 BCE–1864"; card dates "c. 515 bce–1864".
- 11 works cut (Exekias cup, Artemision bronze, Apollo Belvedere, Titian Europa, Rubens Phaeton, El Greco Laocoön, Velázquez Vulcan's Forge, Rembrandt Proserpina, Turner Ulysses, Gérôme Pygmalion; Caravaggio Bacchus moved to the intro); their pages and the old section's pages redirect (85 stubs); 10 images removed.
- Text rewritten to the thinning rules (one to two sentences, no look bullets, history line). Fact review rounds 1 (2 fails, plus 3 notes acted on) and 2 (all pass); paraphrase check (no fails; Botticelli history line reworded). check.js and smoke.js PASS.
- Topic folder: iCloud School v2/Art History Course Builder/Classical Myth/Plate rebuild (Nov 26)/.

## Completed This Session (Nov 26 2026) — study.html carousels
- study.html: the art history timeline and technique grid are replaced by one looping carousel per tab (direction A, chosen from three mockups): one card at a time with neighbours peeking, arrows bottom right with a count, swipe, arrow keys; loops both ways; tapping a peeking neighbour moves to it, tapping the centre card opens the course.
- Art history starts at Classical Myth and shows the course dates plus a tick ruler (one tick per course) that slides under them; technique has no date or ruler.
- Generated by `tools/study/build-registry.js` from `courses.json` (new courses appear automatically); script inline in study.html; `study/study.css` v14 (old `.tl*` rules removed). Without JS the cards fall back to a sideways-scrolling row.
- check.js and smoke.js PASS; interaction test at 390 and 1440 px (arrows, wrap, swipe by mouse drag, neighbour tap, centre tap, technique tab). Not tested on a real iPhone.

## Completed This Session (Nov 26 2026) — Mannerism course
- New public course Mannerism at /study/art-history/mannerism.html (Mode 2, plate viewer): Pontormo Joseph with Jacob in Egypt and Deposition, Parmigianino Self-Portrait in a Convex Mirror and Madonna with the Long Neck, Bronzino Allegory with Venus and Cupid, Tintoretto Origin of the Milky Way, El Greco Burial of the Count of Orgaz; intro image Bronzino Eleonora di Toledo.
- Cut at outline: Rosso Deposition (size unresolved, image source unknown), Tintoretto Last Supper (only image low-res, pre-2025 restoration).
- Fact review rounds 1 and 2 done; check.js and smoke.js PASS; Actions deploy green.
- Topic folder: iCloud School v2/Art History Course Builder/Mannerism/.

## Completed This Session (November 26 2026) — booth planner sort and stacked walls

- Built on branch `booth-size-sort` and pushed to main Nov 26 2026 on David's word.
- Originals list: sort buttons (largest, smallest, title) under the filter; size sort by area, no-size items last, choice kept in localStorage (`booth-sort`). Size shown as a bold navy badge on the right of each row (option A of three mockups).
- Panel held at 280px (`min-width:0`) — the badge had widened it ~35px and pushed the right wall off screen.
- Walls always stack (desktop too), left-aligned, each followed by its coverage card; desktop scale = min(stage width / widest wall, 60% of window height / tallest wall). Totals line stays at the bottom. "1 piece" grammar fix.
- New "See together" pop-out (floating card, view only): Left, Center, Right walls side by side at one scale plus a dashed door gap of side-wall width minus center width (3 ft at 10·7·10), on the left or right of the center wall by toggle; per-wall coverage and the totals line. `doorSide` saved in the layout JSON (`door`), default left.
- Later the same day (branch `booth-two-rows`): one-column stack replaced by two rows — Left and Center walls on the first row, Right on the second — scale = min((stage − gap) / (Left + Center width), 75% of window height / two wall heights); the three coverage cards sit side by side under the walls (wall name back on each card). Originals list shows each painting's medium (from Square) under its title.
- check.js PASS, smoke.js PASS; booth checked with Playwright at 1440 and 390 with the live `/originals` data mocked locally. Not tested on an iPhone/iPad.

-----

## Completed This Session (November 25 2026) — technique courses on the plate viewer

- Built on branch `plate-technique-mockup` and pushed to main Nov 25 2026 on David's word.
- Plate viewer now renders technique slides (`topen`, `concept`): layout B, two images side by side, each with its caption and its own text (concept image, title, statement | example painting, its line); on phones the order is image, text, image, text. The opening slide is image, title and paragraph, with no list of concepts. No scale card. `build-course.js` plate branches, `figP` / `capHtml` helpers, optional `cap: [maker, title, rest]` on a slide; `plate.css` v2. `look` bullets are optional on plate courses (`build-course.js`, `check.js`) and are not shown.
- The five technique courses set to `"viewer": "plate"` and thinned (David: under 10, closer to 7, never cut just to cut): Oil vs Acrylic 7 concepts, Value and Light 7, Composition 9, Color Theory 10, Pigments and Materials 10. Look bullets and the extra line removed from every kept slide. 28 cut pages redirect to their course home; older redirects that pointed at cut pages were retargeted.
- No site-made diagrams remain (David: no diagrams made by Claude; use paintings, old textbook images, or an existing open diagram or photo). Replacements: Ryder, *Moonlight Marine* detail (Oil Cures; wrinkling dropped, cracks shown); Holger Casselmann's film-formation diagram from Wikimedia Commons, labels translated into English (Acrylic Dries; CC BY-SA 3.0); Guido Reni, *Adoration of the Magi* detail, Cleveland, CC0 (Painting Over Dry Paint); Franz Marc, *Blue Horse I* (Local and Expressive Color); Dürer, *Salvator Mundi*, the Met (Grounds). Color Shift as It Dries dropped as a slide; its point moved into Acrylic Dries.
- Image licence rule widened by David for diagrams and photos: CC BY and CC BY-SA are allowed with credit and a licence link. The credits page now links the licence label when `credits.js` gives a `licenseUrl` (all courses).
- Two fact-review rounds by independent agents on the changed text: round 1 three wording fixes (Grounds, Painting Over Dry Paint, the diagram credit), round 2 all pass. Oxford commas added to the older slide text and settings text of the five courses (59 places) on David's instruction.
- Two-line captions (`cap`: maker, title, short tail) added to the 43 older technique images, shortened from their credits lines; approved by David.
- Later the same day: the plate viewer's outline pop-up starts with a "Study" link back to the study page (technique tab or art history tab), above a thin rule (`plate.js` v2, `plate.css` v3); all six plate courses.
- check.js PASS (18 courses). smoke.js PASS, run on a cloud copy of the built site because Chromium would not launch in the Mac sandbox.

-----

## Completed This Session (November 29 2026) — Sean Pringle Carpentry mockup photos

- Sean's own photos (27 of 33) replace the stock photos in the mockup; trim-focused wording; Work filter by type of work; two outdoor jobs in the normal categories. Photos re-encoded with no metadata.

## Completed This Session (November 24 2026) — Sean Pringle expenses page

- Third push: `sean-pringle-carpentry.html`, an unlisted `noindex` design mockup of a customer site for Sean (stock placeholder photos, static form), hosted so David can send him a link.
- Fourth push: the mockup became four pages (home, Work, About, and a "How this mockup works" notes page for Sean) with a working filter, photo viewer and a mockup-only request form. 47 headless checks (kept outside the repo).

- New page `expenses-sean-pringle.html`, a separate copy of Jill's page for Sean Pringle (trim carpenter, Colorado), with its own `/admin/sean/*` routes, table `sean-expenses`, env `SEAN_PASSWORD` / `SEAN_TOKEN` and receipts prefix `receipts/sean/`. David created the table, the role's inline policy `sean-expenses-access` and both environment variables in the console the same day.
- Added over Jill's page: an optional job on every entry (direction A: job column and filter; David wants direction B, a Jobs tab, later), vendor and sales tax on expenses, and three reports with CSVs: Profit by job, 1099 contractor totals ($2,000 threshold for 2026 payments, editable) and Sales tax paid.
- `tools/lambda/test.js`: Sean's routes added to the no-token and wrong-token walls in all three directions, plus field, rename, import, password and scheduled-recurring cases. `check.js` skips the page like the other gated pages; `smoke.js` loads it logged-out at 1440/390; `deploy.yml` uploads it with `no-cache`.
- Same day, second push: Jobs tab (job cards, job detail, optional address / contact / phone / email, date range and sort), job management moved out of Settings, and job delete (`/admin/sean/jobs/delete`: entries are kept and become overhead). Route tests now 524 assertions.
- Headless run of the page against the real handler with the in-memory stubs: 98 checks (kept outside the repo).
- Jill's page and her backend code were not changed.

## Completed This Session (November 24 2026) — High Renaissance thinning pilot and plate viewer

- High Renaissance cut from 16 works to 7 (Last Supper, Mona Lisa, Doni Tondo, School of Athens, Libyan Sibyl, Sistine Madonna, Assumption) plus an intro on Perugino's *Christ Giving the Keys*, sources and credits. Main texts one to two sentences, no `look` bullets, history line kept, sizes in inches. Section label and dates now "Italy, 1481–1518"; nine dropped pages and the moved kept pages redirect through `retired-urls.tsv` (16 stubs).
- Sizes sourced: Last Supper 460 × 880 cm (Museo del Cenacolo Vinciano; page had 480 × 880 in error, corrected to 181 × 346 1/2 in.); Libyan Sibyl section 4.54 × 3.80 m (Met essay on the preparatory studies); School of Athens 500 × 770 cm from agreeing reference sources. Raphael "Italian": Met biography pages.
- Two fact-review rounds by independent agents; wording fixes applied. Assumption image (soft, red disputed) accepted as settled by David: it is the only public-domain scan found.
- New plate viewer (`study/plate.css`, `study/plate.js`, `"viewer": "plate"` in the course settings, plate branches in `build-course.js`): painting left, ruled label at lower right, scale-box opening a card with a 5 ft 8 in person (SVG built from the size line), bottom bar of icon buttons, floating outline and search. `check.js` knows the two new versioned files; `smoke.js` opens the search button before typing when the field is hidden.
- Fact review round 3 (68 pass, 9 fix, 1 fail): six wording fixes applied (Last Supper claim credited to UNESCO; Doni, School of Athens, Assumption, Libyan Sibyl, Sistine Madonna lines); three references added to the Sources page. David loosened the fact standard (legitimate source or agreeing sites, museum wins conflicts), which settles the School of Athens size and the intro's three cities.
- check.js and smoke.js PASS (18 courses). Pushed to main Nov 24 (a6946f5), deploy green. Intro gained a Perugino line; Last Supper lead states its claim plainly.

- Later the same day: scale box moved to the upper right corner of the label (`plate.css`). James Hutson's lecture entries removed from the Sources pages of five courses (Early, High and Northern Renaissance, Neoclassicism, Rococo) on David's instruction: he is not to be cited as a source anywhere.

-----

## Completed This Session (November 21 2026) — Northern Renaissance installed

- New art history course `northern-renaissance` (Mode 2): 23 works, 1 section "Northern Europe, 1427–1568", 1 part; 26 pages, 23 images (9.6 MB). 24 slides, over the 20-slide cap, on David's instruction for this course only. Registry: after High Renaissance, before Japanese Woodblock Prints; card image `eyck-arnolfini`. Painting and printmaking in the Netherlands and Germany.
- Text compiled from museum records, managing-institution pages and signed essays (fact ledgers Records A/B, two fact-review rounds: Round 2 failed two lines and flagged two for rewording, all four rewritten in the main chat and re-checked); coverage from David's Lindenwood Renaissance Art lectures. No curricula check, so the Sources page has no Curricula group. The Prado Descent record was read on a mirror; its Sources item has no link.
- Open flags:
  - 24 slides (23 works), over the 20-slide cap, on David's instruction.
  - Ghent Altarpiece image likely pre-2016–19 restoration; size from a Smarthistory caption; no nationality on the artist line.
  - Isenheim Altarpiece: no dimensions or inventory number; two slides for one work.
  - Medium not stated by the museum for the two Munich Dürers and the three Bruegels.
  - Approximate color corrections (`weyden-st-luke`, `weyden-descent`, `durer-hare`; `bruegel-wedding` to the KHM image); color unchecked for `bosch-st-anthony` and both Grünewald panels.
  - Titles "The Ambassadors" and "Young Hare (Feldhase)" are not the museums' exact titles.
  - Records read from mirrors or summaries: Prado Descent, Lisbon (HTTP only), von Einem, the Unterlinden press dossier.
  - Date conflicts hedged or chosen: Portinari, Descent ("before 1443"), Peasant Wedding 1568.
  - "Northern Renaissance" as a label is unsourced and undefined on the page; "glaze" is defined in the overview and used on no slide.
  - Four Apostles image is a composite with a white gap; black corners beside stepped tops (Descent, both Grünewald plates); Man in a Red Turban's inscribed frame cropped off.
  - Holbein added from outside the school course; Melencolia I is only a supplemental video there.
- build-registry --check: outputs current; check.js and smoke.js PASS; other courses changed only in cache strings (High Renaissance credits Next now points here through the STUDY array).

-----

## Completed This Session (November 20 2026) — High Renaissance installed

- New art history course `high-renaissance` (Mode 2): 16 works, 1 section "Italy, 1481–1538", 1 part; 19 pages, 16 images (5.6 MB). Registry: after Early Renaissance in Italy, before Japanese Woodblock Prints; card image `raphael-school-of-athens`. Painting only.
- Text compiled from museum records, state catalogue cards and signed essays (fact ledgers Records A/B, two fact-review rounds: Round 2 failed six lines, rewritten in the main chat and re-checked; paraphrase check); coverage from David's Lindenwood Renaissance Art lectures. No curricula check for this course, so the Sources page has no Curricula group. Opening line sourced to the National Gallery glossary "High Renaissance".
- Open flags:
  - `titian-assumption` image soft (WGA scan) and its red disputed between Commons scans; chosen file matches the Frari's own image.
  - Three approximate color corrections (`raphael-sistine-madonna`, `perugino-keys`, `michelangelo-adam`).
  - `raphael-school-of-athens` credited as public domain with `licenseUrl` null.
  - Giorgione date "about 1505–8" from Smarthistory only; Last Supper size hedged (ICCD prints no unit).
  - Six works have no owning-museum collection record (wall paintings and the Frari altarpiece); Adam and Libyan Sibyl "about 1511–12" inferred from the ceiling campaigns.
  - "Italian" in artist lines rests on birthplace; Sources page names David's Lindenwood course as a lecture source.
- build-registry --check: outputs current; check.js and smoke.js PASS; other courses changed only in cache strings.

-----

## Completed This Session (November 20 2026) — Early Renaissance in Italy installed

- New art history course `early-renaissance` (Mode 2): 15 works, 1 section "Italy, 1423–1490", 1 part; 18 pages, 15 images (6.3 MB). Registry: after Classical Myth, before Japanese Woodblock Prints; card image `botticelli-primavera`. Painting only.
- Text compiled from museum records and reference glossaries (fact ledgers Records A/B, two fact-review rounds, paraphrase check); coverage from David's Lindenwood Renaissance Art lectures, two museum lecture videos (Campbell, National Gallery; NGA "Empire of the Eye") and four curricula (UGA, Pearson Edexcel, MIT OCW, NGA/Grove).
- First install stopped on a duplicate page address (two slides titled "Adoration of the Magi"); Gentile's slide retitled "Adoration of the Magi (Strozzi Altarpiece)" in the main chat; re-run with --force.
- Open flags:
  - Masaccio's two frescoes have no owning-museum record (David approved as an exception); sizes left off.
  - Fra Angelico's Prado record read from archived copies (live site blocked); size left off.
  - `masaccio-trinity` image low-res (795 × 1600).
  - `gentile-adoration` shows part of the gilded frame along the top.
  - Ghirlandaio's Louvre record is fields only.
  - "Italian" in each details line rests on birthplace.
  - Gold-leaf definition rests on the Getty glossary.
  - Sources page names David's Lindenwood course as a lecture source; he may want it removed.
  - Gentile's title suffix "(Strozzi Altarpiece)" is not the Uffizi's title; added after fact review, for David to confirm.
- Steering doc: model-split line in Start here step 3; What's Live and Pending updated.
- build-registry --check: outputs current; check.js and smoke.js PASS; other courses changed only in cache strings.

-----

## Completed This Session (November 19 2026) — Image rights fields; public courses move to this project

- Search Console flagged missing `creator`, `copyrightNotice` and `license` on study images. Course-builder bundle installed (`5d61828`): all 15 `credits.js` gain `licenseUrl` and `copyrightNotice`; `author` added or corrected on 120 entries (handoff counted 101 replacements; 19 were additions); only credits.html Author/source lines changed.
- Generator (`eb6e35f`): `imageLd` in `build-course.js` takes `license` from `licenseUrl`, `creator` from `author` (Organization for "David Nicholson Art", else Person) and `copyrightNotice` as stored; nulls omitted; `LICENSE_URL` map removed. 245 pages changed, JSON-LD only. Coverage after all Nov 19 changes: license 222/316 (was 160; 52 lost the old fallback), creator 307, copyrightNotice 272.
- David's decisions: five museum "©" photo credits (Louvre ×4, LACMA ×1) → `copyrightNotice` null (`6606c92`); Signac *Evening Calm* and Eakins *Gross Clinic* stay; diagrams have no notice, David's paintings "© David Nicholson".
- Composition (`a60d424`): Brooklyn Hiroshige `page` → current record; Vallotton and Seurat sketch `page` → artic.edu artwork pages; rights fields filled from those pages; sources logged in the Image Rights Update review notes.
- Public study courses now run end to end in this project (handoff Nov 19); Start here and the content rule updated.
- All 15 courses rebuilt; check.js PASS on all 15; deploys green.

-----

## Completed This Session (November 18 2026, evening) — Plain labels: no "Look at", no outline sub-line, new search descriptions

- `build-course.js`: removed the "Look at" label from work slides and concept slides (bullets and divider kept; comments updated); removed the `brandsub` line under the course name in the outline (`ldDescription` stays in JSON-LD). `.brandsub` rule removed from `study/guide.css`; `guideCss` 19 → 20. `test-technique-slides.js` now also forbids a "Look at" label; the slide editor no longer inserts one when a look list is added.
- Settings: new `homeDescription` in all 15 course files (David's wording, Nov 18 2026); Impressionism `ldDescription` without the count; unused `intro` removed from the ten art history files and unused `card.text` from all 15 registry entries (neither build script reads them).
- Classical Myth overview `sum` replaced with David's wording (study/art-history/classical-myth/data.js, the only course-text change).
- All 15 courses rebuilt (1097 pages, none added or removed); build-registry: outputs unchanged; check.js, smoke.js, test-technique-slides.js PASS.

-----

## Completed This Session (November 18 2026, later) — Slide rewrite, all five technique courses

- Installed the course-builder handoff "Slide rewrite (Nov 18)" (second-pass text) on branch `edits-technique-slides`: new `data.js` for color-theory, value-and-light, oil-vs-acrylic, pigments-and-materials, composition. Base check: all five matched the handoff sha256/bytes (main `5af204a`), none skipped. No generator change.
- Slide order changed per the handoff in Color Theory, Pigments and Materials and Oil vs Acrylic. No pages added or removed, no URL changes; art history courses unchanged.
- All 15 courses rebuilt (1097 pages); check.js PASS; smoke.js PASS.

-----

## Completed This Session (November 18 2026) — Slide-pattern rewrite, all ten art history courses

- Installed the course-builder handoff "Slide pattern rewrite (Nov 18)" (second-pass text) on branch `edits-slide-pattern`: new `data.js` for impressionism, classical-myth, post-impressionism, fauvism-and-expressionism, rococo, neoclassicism, romanticism, realism, japanese-woodblock-prints, japonisme. Base check: all ten repo files matched the handoff sha256/bytes (main `5af204a`), none skipped.
- Generator: `tools/site/check.js` now allows 2 to 5 Look-at bullets on work slides (was 3 to 5); comment in `build-course.js` updated to match.
- Japonisme slide order changed per the handoff (La Japonaise after The Golden Screen; Almond Blossom after the two Hiroshige copies); sitemap order follows. No pages added or removed, no URL changes, no new redirects; technique courses unchanged.
- All 15 courses rebuilt (1097 pages); check.js PASS; smoke.js PASS.

-----

## Completed This Session (November 15 2026, later) — Admin: advertising reminder month, apex-only redirect

- Advertising reminder asked for the current month (and used UTC); now asks for last month in local time, so November's starts Dec 1.
- Receipt upload failed with "FetchEvent.respondWith received an error: TypeError: Load failed". Lambda logs showed CORS preflights from David's device, so the admin was open off-apex (www or kiosk.davidnicholsonllc.com); S3 bucket CORS allows only `https://davidnicholsonart.com`. Added a head redirect to the apex for those two hosts. The Oct 31 $60.79 advertising expense saved without a receipt; David to re-attach.
- Verified in `dna-sales`: October online sales on Oct 21 ($40) and Oct 30 ($200) are recorded.
- Incident: the earlier headless admin test let the admin service worker send 10 expense + 2 mileage seed POSTs to the live API with a fake token; all rejected, no rows written (scan confirmed). Future admin tests must use `serviceWorkers: 'block'` and route every `/admin/` request.
- check.js, smoke.js PASS; reminder and redirect tested headless.

-----

## Completed This Session (November 15 2026) — Admin: typed dates and a calendar button on every date filter

- Bug: an October online sale didn't show when David filtered Reports to October. The Revenue/Expense chart ranges were `type=month`, which Mac Safari draws as a plain text box; typed dates ("10.1.26", "10/01/2026") were compared as text against `YYYY-MM` and excluded everything.
- Fix (`admin.html`): `enhanceDateFields()` turns every From/To filter into a text box that parses `10.1.26`, `10/01/2026`, `2026-10-01`, `10.26`, `10.2026`, with a calendar button (native picker) beside it; unreadable dates get a red border. ISO stored in `data-iso`, read via `dv()` / `setDv()`. Charts now filter by exact day. Sale/expense/mileage entry forms unchanged.
- Headless test with mock data at 1440 and 390: typed and picked ranges, Sales Log filter and report download all return the Oct 14 online sale only; check.js and smoke.js PASS. Not verified on a real Mac/iPhone; real `dna-sales` row not checked (AWS connector needed re-sign-in).

## Completed This Session (November 11 2026, night) — Study viewer: our own page menu on phones and portrait iPads

- `guide.js` replaces the system picker (`<select id="jump">`, which iOS draws itself: no bold, opens scrolled to the current page) with an owned drop-down at ≤900 px, every course: "Study home" pinned and bold at the top, page list scrolling under it, section headings with dividers, current page marked and scrolled into view. Close by picking, tapping outside (close only, no click-through), or Esc; arrow keys move within it; max 60% of the screen tall. Desktop unchanged (rail). `guideCss` 19, `guideJs` 16; rebuild changed only cache strings.
- Menu test on Color Theory, Impressionism, Value and Light at 390 and 820 px all pass; check.js, smoke.js (15 courses), fixture test PASS. Only console messages: the pre-existing "Transition was aborted" fade message.

-----

## Completed This Session (November 11 2026, evening) — Phone swipe past a slide's end, rolled out to every study course

- Iterated on Color Theory with David (phone): the pull-and-release pill was dropped; now at the bottom of a slide a plain swipe up goes straight to the next slide (at the top, swipe down goes back), as soon as it passes 50 px, with no rubber-band bounce (`overscroll-behavior-y:none` + touchmove preventDefault only toward the end). Only a swipe that starts at the end counts. Cue line "Swipe up for next: <title>". Phones only (≤600 px, coarse pointer).
- Now the default for every study course (`build-course.js`: on unless a settings file has `"phoneAdvance": false`). Rebuild: 270 pages, each +2 lines (phone-advance.css/js v4); nothing else changed; redirect stubs untouched.
- check.js PASS, smoke.js PASS (15 courses), both fixture tests PASS; gesture test PASS on Color Theory and Impressionism.
- **Still open (pre-existing):** Chromium logs "Transition was aborted" when navigating after scrolling a slide on a phone (Next button too). Page loads fine; fix belongs in guide.css/guide.js.

-----

## Completed This Session (November 11 2026) — Color Theory on phones: push past a slide's end (branch `phone-push-advance`, pushed on David's word)

- New `study/phone-advance.js` + `.css`, loaded only by courses whose settings have `"phoneAdvance": true` (Color Theory only). Phones (≤600 px, touch): at the bottom of a slide, one more push up opens the next slide; at the top, a push down opens the previous one. A pill fills while pulling; a cue line "Push up for next: <title>" ends each slide. Left/right swipe, Prev/Next bar, iPad and desktop unchanged. `V.phoneAdvanceCss/Js`; check.js knows the files. Rebuild changed only Color Theory's 20 slide pages.
- **Pre-existing, not fixed:** on phones, navigating after scrolling a slide logs "Transition was aborted" (the cross-page fade is cancelled) in Chromium, on every course and with the Next button. Page loads fine. Fix would be in shared guide.css/guide.js.

-----

## Completed This Session (November 11 2026, evening) — Gallery rows float up

- `wallLeftRows()` in `gallery.html`: bottom-aligned rows replaced by float-up — each card rises to 40px under whatever hangs directly above it, so the first row's tops line up and later rows fill gaps. Order, sizes, 4-per-row and 40px gaps unchanged. David picked it from previews on the live page (option "shift the old cluster left" also previewed, not chosen). Phones unchanged (still Pending).
- check.js PASS; verified on the live page in David's Chrome at 1440px (2026).

-----

## Completed This Session (November 11 2026, evening) — Gallery left-justified rows (branch `gallery-left-rows`, pushed to `main` on David's word)

- `gallery.html`: new `wallLeftRows()` for wide screens (>600px). It runs `wallCluster()` only for the order (read row by row, left to right), then hangs cards from the left edge, up to 4 per row, 40px gaps, bottom-aligned. `wallDims` / `wallParams` / `wallSizes` unchanged, so true-scale sizes stay. Phones still use centred `wallRows()` — flagged to David, not yet decided.
- Verified by running the branch code on the live gallery in David's Chrome at 1440px (2026, top of 2025); 2024/2023/2014 not inspected. check.js PASS, smoke.js PASS (smoke can't load `/products`, so its gallery shot shows placeholders only).

-----

## Completed This Session (November 11 2026, evening) — Study course navigation (branch `study-nav-top`, pushed to `main` on David's word)

- **Phones:** the page dropdown now starts with "study home" (bold class) and a divider, then the course pages (`study/guide.js`; the divider is added with DOM calls because the HTML parser drops `<hr>` inside `<select>`). No breadcrumb row on phones.
- **iPad/desktop:** the breadcrumb moved from the bottom Prev/Next bar to above the search box (`build-course.js` template, `study/guide.css`); it keeps `flex:none` so short screens can't squeeze it to zero height (caught in testing at 1024×768). Narrow desktops still show only Study › lane.
- `V.guideCss` 17→18, `V.guideJs` 13→14; all 15 courses rebuilt. check.js PASS, smoke.js PASS, `test-technique-slides.js` PASS, `test-editor-technique.js` PASS. Course-switcher Pending item closed as replaced.

-----

## Completed This Session (November 11 2026, evening) — Pigments and Materials image redo installed (branch `install-pigments-and-materials-images`, pushed to `main` per §9.9)

- **Live check first:** no commits touched `study/pigments-and-materials/data.js`, `credits.js` or `sources.js` since bcc44f2, and no `edits-pigments-and-materials` branch existed.
- **Installed** with `install-course.js --force` from a clean copy of the bundle holding only the 35 current images (the staging folder still had the ten retired diagrams). The stale local `install-pigments-and-materials` branch was deleted first and the result renamed `install-pigments-and-materials-images`. `wrote 20 pages (17 works, 1 parts, 2 other)`, 35 images, 11.7 MB; same 47 redirect stubs and URLs (`sitemap.xml` unchanged); card unchanged.
- **Images:** removed `pm-whites`, `pm-blacks`, `pm-earths`, `pm-greens`, `pm-tempera`, `pm-fresco`, `pm-watercolor`, `pm-pastel`, `pm-encaustic`, `pm-fading`; added `rickard-white-lead-pot`, `lampblack-chamber-1906`, `sowerby-ochres`, `sowerby-malachite`, `fei-madonna-detail`, `boscoreale-fragment`, `sargent-red-drapery-detail`, `degas-hair-combed-detail`, `eutyches-portrait`, `vangogh-roses`. `pm-panel` and `pm-layers` stay. No old key referenced anywhere on the site.
- check.js PASS, smoke.js PASS, `test-technique-slides.js` PASS. Nothing changed from the handoff.

-----

## Completed This Session (November 11 2026, late afternoon) — Oil vs Acrylic image redo installed (branch `install-oil-vs-acrylic-images`, pushed to `main` per §9.9)

- **Live check first:** no commits touched `study/oil-vs-acrylic/data.js`, `credits.js` or `sources.js` since 4e41958, and no `edits-oil-vs-acrylic` branch existed.
- **Installed** with `install-course.js --force` (the script works on `install-oil-vs-acrylic`; the stale local copy of that branch was deleted first so it started from `main`, and the result was renamed `install-oil-vs-acrylic-images`). The upload staging folder still held this morning's six retired images, so the install ran from a clean copy holding only the current bundle files. `wrote 12 pages (9 works, 1 parts, 2 other)`, 19 images, 6.1 MB; same 35 redirect stubs; same URLs (`sitemap.xml` unchanged).
- **Images:** removed `oa-binders`, `oa-open-time`, `oa-blending`, `oa-impasto`, `oa-oil-ages`, `leonardo-ginevra-de-benci` (+ its thumbnail); added `ostade-painter-studio`, `vermeer-lady-writing-detail`, `ginevra-blending-detail`, `van-gogh-green-wheat-detail`, `chaperon-craquelure`, `rotari-girl-flower` (+ thumbnail). No old key referenced anywhere on the site. Card image now `van-gogh-green-wheat-detail`.
- check.js PASS, smoke.js PASS, `test-technique-slides.js` PASS. Nothing changed from the handoff.

-----

## Completed This Session (November 11 2026, later afternoon) — Composition Mode 2 rebuild installed (branch `install-composition`, pushed to `main` per §9.9)

- **Installed** from `School v2/Art Technique Course Builder/Composition/Public Study Site - Mode 2/` with `install-course.js --force`: one `topen` (course home) + 16 `concept` slides, each with an example work. `wrote 19 pages (16 works, 1 parts, 2 other)`, 46 redirect stubs (65 pages; the old `foundations`, `arranging-the-picture` and `putting-it-together` folders hold only stubs), 33 images, 6.9 MB. Registry: new card text; same position and card image. Only this course, `sitemap.xml`, `study.html`, `search-index.js` and the registry changed. check.js PASS, smoke.js PASS, `test-technique-slides.js` PASS. All five technique courses are now on the slide model.
- **Nothing changed from the handoff.** Open flags (handoff §6) in Pending.
- **Course switcher** mocked up (option B) and deferred by David; in Pending.

-----

## Completed This Session (November 11 2026, afternoon) — Oil vs Acrylic Mode 2 rebuild installed (branch `install-oil-vs-acrylic`, pushed to `main` per §9.9)

- **Installed** from `School v2/Art Technique Course Builder/Oil vs Acrylic/Public Study Site - Mode 2/` with `install-course.js --force`: one `topen` (course home) + 9 `concept` slides, each with an example painting. `wrote 12 pages (9 works, 1 parts, 2 other)`, 35 redirect stubs (47 pages), 19 images, 4.0 MB. Registry: new card text; card image was already `oa-binders`. Only this course, `sitemap.xml`, `study.html`, `search-index.js` and the registry changed. check.js PASS, smoke.js PASS, `test-technique-slides.js` PASS.
- **Repeats cleared:** *The Milkmaid* (Color Theory) and Rembrandt's 1659 *Self-Portrait* (Pigments and Materials) are no longer in this course.
- **Nothing else changed from the handoff.** Open flags (handoff §6) in Pending.

-----

## Completed This Session (November 11 2026, midday) — Value and Light Mode 2 rebuild installed (branch `install-value-and-light`, pushed to `main` per §9.9)

- **Installed** from `School v2/Art Technique Course Builder/Value and Light/Public Study Site - Mode 2/` with `install-course.js --force`: one `topen` (course home) + 12 `concept` slides, each with an example work. `wrote 15 pages (12 works, 1 parts, 2 other)`, 48 redirect stubs (63 pages), 25 images, 5.4 MB. Registry: card image `cross-fig21`, new card text, same position. Only this course, `sitemap.xml`, `study.html`, `search-index.js` and the registry changed. check.js PASS, smoke.js PASS, `test-technique-slides.js` PASS.
- **Cross images (same keys, new crops):** none of the six is an example image, so no thumbnails exist for them; `--force` cleared the old folder and every thumbnail (12, all example paintings) was made fresh. Each Cross `<img>` carries the new file's width/height (checked on every page, `study.html` included).
- **Nothing changed from the handoff.** Open flags (handoff §6) in Pending.

-----

## Completed This Session (November 11 2026, morning) — Pigments and Materials Mode 2 rebuild installed (branch `install-pigments-and-materials`, pushed to `main` per §9.9)

- **Installed** from `School v2/Art Technique Course Builder/Pigments and Materials/Public Study Site - Mode 2/` with `install-course.js --force`: second course on the technique slide model — one `topen` (course home) + 17 `concept` slides, each with an example painting. `wrote 20 pages (17 works, 1 parts, 2 other)`, 47 redirect stubs (67 pages), 35 images, 8.3 MB. Registry: card image `amenhotep-palette`, new card text, same position. Other courses unchanged (no files outside this course, `sitemap.xml`, `study.html`, `search-index.js` and the registry changed). check.js PASS, smoke.js PASS, `test-technique-slides.js` PASS.
- **Nothing changed from the handoff.** No generator or test changes (fixture self-contained since 779eafb).
- **Open flags (handoff §6):** in Pending.

-----

## Completed This Session (November 11 2026, early morning) — Technique-slides test fixture made self-contained (branch `fixture-self-contained`, pushed to `main` on David's instruction)

- **Fixture images and credits now live in the fixture:** `tools/study/fixtures/technique-slides/img/` (chevreul-chromatic-circle, chevreul-1890-plate-ii, vangogh-night-cafe; copied from Color Theory) and `credits.js` (same three entries). `test-technique-slides.js` and `test-editor-technique.js` read only from the fixture folder and stop with a clear message if a fixture image is missing. A Color Theory rebuild can no longer break either test.
- **Repoint check:** the Color Theory Mode 2 install (Nov 10, night) already moved the fixture concept image from `bezold-plate-iii` to `chevreul-1890-plate-ii`; no further repoint is needed.
- **Never published:** `deploy.yml` already excludes `tools/study/fixtures/*`; the fixture is not in `sitemap.xml`, the registry or any page.
- **Tests:** `test-technique-slides.js` PASS with Color Theory's `img/` and `credits.js` moved away (proves independence); `test-editor-technique.js` PASS (it still needs Color Theory's registry card image, because the temp copy rebuilds the real registry); all 15 courses rebuilt with zero changes to tracked build output; `check.js` PASS (1043 pages); `smoke.js` PASS.

-----

## Completed This Session (November 10 2026, night) — Color Theory Mode 2 rebuild installed (branch `install-color-theory`, pushed to `main` per §9.9)

- **Installed** from `School v2/Art Technique Course Builder/Color Theory/Public Study Site - Mode 2/` with `install-course.js --force`: first course on the technique slide model — one `topen` (course home) + 17 `concept` slides, each with an example painting. `wrote 20 pages (17 works, 1 parts, 2 other)`, 63 redirect stubs (83 pages), 35 images, 9.1 MB, 17 example thumbnails. Registry: card image `chevreul-chromatic-circle`, new card text. check.js PASS, smoke.js PASS, `test-technique-slides.js` PASS, `test-editor-technique.js` PASS.
- **Fixture fix (handoff §3):** fixture concept image `bezold-plate-iii` → `chevreul-1890-plate-ii` (the old plate is not in the rebuilt course).
- **Fix not in the handoff:** `build-registry.js` wrote "1 parts" on the study.html card for a one-part technique course; now "1 part".
- **Open flags (handoff §6):** *The Milkmaid* repeats in Oil vs Acrylic (swap at that rebuild); many carried images 1200 px, Temperamentenrose 934 px; two generated diagrams remain; Signac credited under the 2D rule (Met not open access, Commons CC0 file).

-----

## Completed This Session (November 10 2026, evening, later) — Slide editor: technique slide types (branch `editor-technique-slides`, pushed to `main` on David's instruction)

- **`topen` pages:** edit section name, `title`, `para`. **`concept` pages:** edit section name, `title`, `stmt`, each `look` bullet (save blocked outside 2–4), `bul` (a one-item list in the file stays a list), and the example's `artist`, `title`, `date`, `line`, plus `det` and `alt` in a grey box under the example (not visible on the page otherwise). Required fields can't be saved empty; the page blocks the save and the server rejects it too. Renaming a concept moves its page and fixes redirects, as for work slides.
- **Not included (David, Nov 10 2026):** image swaps (`img`, main-image `alt`, `credit`, example image + thumbnail). Deferred until needed.
- **Editor pages only:** `@view-transition { navigation: none; }` in `editor.css` (Chromium logged an aborted fade after a save that renamed a page). Built pages unchanged.
- **Tests:** `node tools/study/test-editor-technique.js` runs the real editor on the fixture in a temp copy: edits every field, saves, checks the data file and rebuilt pages, checks the blocked saves, and loads edit mode at 390, 820 and 1440 px with 0 console errors. PASS 3 runs in a row. `test-technique-slides.js` PASS, `check.js` PASS; every page of Impressionism and Color Theory still patches and verifies. Fixture gained a placeholder `sources.js`.

-----

## Completed This Session (November 10 2026, evening) — Technique slide model in the study generator (branch `technique-slide-model`, pushed to `main` on David's instruction, before review)

- **New slide types for technique courses** (`build-course.js`): `topen` (title, para, optional img/credit/alt) and `concept` (title, img, credit?, alt, stmt, look 2–4, ex, optional one-line bul). `ex` = key, artist, title, date, det, alt, line (optional img/credit). A part with no `overview` whose first slide is a `topen` opens on it. Build fails if either type is used outside basePath `/study`. Concept pages show no "Theme"/"Concept" label; only "Look at", as on art history work slides.
- **Example painting:** a 140 px (110 px at ≤600 px) lazy thumbnail from `img/thumb/<key>.jpg` (320 px wide, made by the build with python3+Pillow or sips, only when missing or reshaped) beside artist, *title*, date and the line. It opens the shared lightbox in `study/lightbox.js` + `study/lightbox.css` (new, `V.lightboxCss`/`V.lightboxJs`), loaded only on pages with an example: full image loads on open, capped at natural size and viewport, `det` and credit underneath; Close button, Esc or click outside; focus in and back; aria-modal; page behind locked; arrow keys don't change page while open.
- **Credits and search:** credits pages list concept, opening and example images (linked to their page). `build-search.js` adds each example as its own result (artist + title, labeled with course · part · Example).
- **No existing page changed:** all 15 courses rebuilt before and after; zero diff in built pages, `search-index.js` and `sitemap.xml`. `guide.css`/`guide.js` untouched.
- **Test fixture:** `tools/study/fixtures/technique-slides/` + `node tools/study/test-technique-slides.js` builds a 2-slide fixture in a temp copy (Color Theory images) and checks 390, iPad 820/1180 and 1440 px: no sideways scroll, 0 console errors, 0 broken images, lightbox by click, tap, Esc, Enter, Space. Never installed; `deploy.yml` now excludes `tools/study/fixtures/*`. `check.js` knows the new types and skips `img/thumb/`. `check.js` PASS, `smoke.js` PASS.
- **Not done:** the slide editor (`tools/study/editor/`) only knows work/theme/text/overview slides; it can't edit `topen`/`concept` text yet.

-----

## Completed This Session (November 10 2026, afternoon) — Japonisme Mode 2, new course (branch `install-japonisme`, pushed to `main` per runbook 9.9, before slide-editor review)

- **Japonisme (new, Mode 2):** 17 works, one section "Europe and the United States, 1864–1900", one part; 20 pages; 17 images, 5.1 MB. Installed with `install-course.js --after impressionism` (no `--force`, no redirects); timeline card 1864–1900, image Van Gogh's Flowering Plum Orchard. Registry rebuild bumped `V.chrome` → 23 and the `?v=` on every page; next-course chain now Impressionism → Japonisme → Post-Impressionism. No generator changes. `check.js` PASS, `smoke.js` PASS.
- **Open flags from the handoff** (David decides in the slide editor): overlaps with Japanese Woodblock Prints (Dow, Cassatt, Van Gogh's Hiroshige copies) and Impressionism (a Cassatt bath print), kept as approved; La Japonaise is a Commons copy, colour unverified (MFA refused scripted requests); Van Gogh and Whistler lines have no nationality; Van Gogh Museum licence wording not captured; Degas and Lautrec Japanese link credited to Colta Ives's Met essay; Bridge in the Rain doesn't name the Hiroshige print; Lautrec width rounded to 46 in; slides 72–110 words.

-----

## Completed This Session (November 10 2026, late morning) — Realism Mode 2 rebuild (branch `install-realism`, pushed to `main` per runbook 9.9, before slide-editor review)

- **Realism (Mode 2):** replaced the 49-work, 6-part course with the 18-work rebuild (one section "Europe and the United States, 1834–1899", one part; 21 pages; 18 images, 4.8 MB) via `install-course.js --force`; kept its place after Romanticism. Registry: dates → 1834–1899, card image Burial at Ornans → The Gleaners, card text replaced. 56 retired URLs redirect: 18 kept works to their new pages, 31 cut works, 6 part pages and the Pavilion of Realism theme page to the course home. No generator changes; other courses' pages unchanged. `check.js` PASS, `smoke.js` PASS.
- **Open flags from the handoff** (David decides in the slide editor): Tanner's Banjo Lesson cut (no record or museum-quality image), Homer's Gulf Stream in its place; Repin line has no nationality; Orsay plates (Burial, Studio, Gleaners, Angelus) colour-checked against small copies only, Studio file source undocumented, Burial predates its 2025–26 restoration; Repin and Sower are Google Arts & Culture scans; slides 70–114 words.
- **Deploy note:** the Romanticism doc push this morning overlapped its install deploy and failed on a Lambda update conflict (rerun green). From now on, wait for the install run to finish before pushing the doc update.

-----

## Completed This Session (November 10 2026, morning) — Romanticism Mode 2 rebuild (branch `install-romanticism`, pushed to `main` per runbook 9.9, before slide-editor review)

- **Romanticism (Mode 2):** replaced the 64-work, 7-part course with the 18-work rebuild (one section "Europe and the United States, 1781–1863", one part; 21 pages; 18 images, 4.5 MB) via `install-course.js --force`; kept its place after Neoclassicism. Registry: dates 1760s–1860s → 1781–1863, card image Raft of the Medusa → Wanderer above the Sea of Fog, card text replaced. 71 retired URLs redirect: 18 kept works to their new pages, 46 cut works and 7 part pages to the course home. No generator changes; other courses' pages unchanged. `check.js` PASS, `smoke.js` PASS.
- **Open flags from the handoff** (David decides in the slide editor): three Louvre plates under 1600 px (Raft 1470, Sardanapalus 1458, Liberty 1471; chosen for colour); Women of Algiers is a 2024 visitor photo, colour unverified; four plates not compared on the museum's own site; Slave Ship history line rests on the title; Wanderer dating not secure ("about 1817"); Heart of the Andes uses the inch width; slides 71–124 words.

-----

## Completed This Session (November 10 2026, morning) — Japanese Woodblock Prints Mode 2 rebuild (branch `install-japanese-woodblock-prints`, pushed to `main` per runbook 9.9, before slide-editor review)

- **Japanese Woodblock Prints (Mode 2):** replaced the 64-work, 7-part course with the 18-work rebuild (one section "Japan, 1680s–1880s", one part; 21 pages; 18 images, 6.0 MB) via `install-course.js --force`; kept its place after Classical Myth. Registry: dates c. 1680–1927 → 1680s–1880s, card text replaced (card image unchanged, Red Fuji). 71 retired URLs redirect: 18 kept works to their new pages, 46 cut works and 7 part pages to the course home. No generator changes; other courses' pages unchanged. `check.js` PASS, `smoke.js` PASS.
- **Open flags from the handoff** (David decides in the slide editor): Kuniyoshi *Ghosts of the Taira* date (1849–52 vs the Met's other impression 1843–47); Harunobu *Lovers Walking in the Snow* range runs past his death; standard-definition terms with no museum line; work slides 83–111 words. Japonisme works (Whistler, Cassatt, Dow) and Yoshida held for the Japonisme course.

-----

## Completed This Session (November 10 2026, morning) — study.html cards redesigned (branch `study-timeline-squares`, pushed to `main` on David's word)

- **Art history tab:** the full-width cards are now small square cards (image + title, no description) alternating either side of a centre line; each date sits beside its dot on the opposite side (right-aligned on the left). Cards cap at 230 px, 280 px above 900 px; about two per phone screen. No stagger (David's call).
- **Technique tab:** now a grid of the same square cards, label "N parts" under each (was "course · N parts"); two across on phones, three across from 701 px, max width 880 px. Descriptions dropped from the cards (still in `courses.json`, used nowhere else on the page).
- **Generator:** `build-registry.js` emits one card template for both lanes (container class `tl-alt` / `tl-grid`; `tl-plain` and the big-card template are gone). CSS in `study/study.css` (`?v=13`). JSON-LD unchanged. `check.js` PASS, `smoke.js` PASS.

-----

## Completed This Session (November 9 2026, late afternoon) — Neoclassicism and Rococo split into two Mode 2 courses (branches `install-rococo`, `install-neoclassicism`, pushed to `main` together on David's word, before slide-editor review)

- **Retired `neoclassicism-and-rococo`** (hand step, Neoclassicism handoff §4 A): removed the course folder, home page, settings file, registry entry and sitemap block; ran `build-registry.js`; rebuilt every course.
- **Generator (approved, Neoclassicism handoff §3):** `build-course.js` redirect-stub check now also accepts URLs of slugs listed in an optional settings key `retiredSlugs`. No `V` bump. Test: Neoclassicism build wrote 76 stubs under `study/art-history/neoclassicism-and-rococo/` plus `neoclassicism-and-rococo.html` → `/study/art-history/neoclassicism.html`; `sitemap.xml` has no `neoclassicism-and-rococo` URL.
- **Rococo (new, slug `rococo`):** 13 works, 16 pages, 13 images 3.7 MB; after Japanese Woodblock Prints. `check.js` PASS, `smoke.js` PASS.
- **Neoclassicism (new, slug `neoclassicism`):** 18 works, 21 pages, 18 images 3.7 MB; after Rococo. `check.js` PASS, `smoke.js` PASS.
- Rococo was held on its branch rather than pushed alone (David's choice), so the old course's URLs never went without redirects.

-----

## Completed This Session (November 9 2026, afternoon) — Fauvism and Early Expressionism Mode 2 rebuild (branch `install-fauvism-and-expressionism`, pushed to `main` on David's word, before slide-editor review)

- **Fauvism and Early Expressionism (Mode 2):** replaced the 54-work, 6-part course with the 18-work rebuild (one section "Paris, Germany and Vienna, 1905–1915", one part; 21 pages; 18 images, 8.0 MB) via `install-course.js --force`; kept its place after Post-Impressionism. Registry: dates 1905–1918 → 1905–1915, card image The Green Line → Woman with a Hat, card text replaced (no work count). 60 retired URLs redirect: 18 kept works to their new pages under `paris-germany-and-vienna-1905-1915/`, 36 cut works and 6 part pages to the course home. No generator changes; other courses' pages unchanged. `check.js` PASS, `smoke.js` PASS.
- **Nolde hold stands:** *The Last Supper* is not in the bundle or the repo; release Jan 2027 needs a Mode 2 rewrite in the course-builder project first.

-----

## Completed This Session (November 9 2026) — Post-Impressionism Mode 2 rebuild (branch `install-post-impressionism`, pushed to `main` on David's word, before slide-editor review)

- **Post-Impressionism (Mode 2):** replaced the 74-work, 7-part course with the 18-work rebuild (one section "France, 1884–1906", one part; 21 pages; 18 images, 6.6 MB) via `install-course.js --force`; kept its place after Impressionism. 81 retired URLs redirect: 18 kept works to their new pages under `france-1884-1906/`, 56 cut works and 7 part pages to the course home. Card text updated. No generator changes; other courses' pages unchanged. `check.js` PASS, `smoke.js` PASS.

-----

## Completed This Session (November 7 2026, evening) — Classical Myth Mode 2 rebuild; count taglines removed (branch `install-classical-myth`, pushed to `main`)

- **Classical Myth in Art (Mode 2):** replaced the 60-work, 7-part course with the 18-work rebuild (one section "Greece to Paris, 530 BCE–1890", one part; 21 pages; 18 images, 5.2 MB) via `install-course.js --force`; kept its first place in the art history lane. 67 retired URLs redirect: 18 old work pages to the same work's new page, 49 (7 part overviews, 42 cut works) to the course home. No generator changes.
- **Count taglines removed (David's instruction):** Classical Myth part subtitle cleared; "eighteen" removed from the home summary, settings `intro`, `homeDescription`, `ldDescription` and the card text. Impressionism card text: "in 18 works" removed. Rule proposed for study-site-builder §4: no work/part counts in visible or metadata text.
- `check.js` PASS, `smoke.js` PASS after each change; other courses' pages unchanged.

-----

## Completed This Session (November 7 2026) — Impressionism Mode 2 rebuild; title pages; slide editor (branch `install-impressionism`, pushed to `main`)

- **Impressionism (Mode 2):** replaced the 60-work course with the 18-work rebuild (one section, one part; 21 pages). 70 retired URLs redirect: 18 old work pages to the same work's new page, 52 to the course home. David's edit from the slide editor: the part subtitle cleared.
- **check.js:** Mode 2 slides may have 3 to 5 Look-at bullets (was exactly 3).
- **Generator, all courses:** no "About this site" page and no how-to bullets, images note or "Continue where you left off". A one-part course opens on its part overview, titled and listed with the course name, with no part heading. Title pages (part overviews, multi-part course homes) list no works or parts; they take one or two paragraphs (`sum2`; settings `intro2`) and optional bullets (settings `introBul`). An empty part subtitle is left out. "Saved (n)" is "Bookmarks (n)", hidden until a page is bookmarked. `guideCss` 17, `guideJs` 13.
- **Redirect stubs** are written by `build-course.js` from `<course>/retired-urls.tsv` on every build. Rebuilds used to delete hand-made stubs (any subfolder holding only `.html` is cleared).
- **Slide editor (local only, never deployed):** `tools/study/edit-server.js <slug>` + `tools/study/editor/` + `tools/study/edit-course.zsh` (`edit-course <slug>`). Every page's text is editable in the real layout, titles and section names included; Save patches only the changed values in the course files, verifies the result, rebuilds and runs check.js. Title moves retarget `retired-urls.tsv` and add redirects for URLs already live. Ctrl-C commits and pushes the edits to `edits-<slug>` (or the install branch), never `main`. `deploy.yml` excludes the editor from the S3 sync; `check.js` enforces that and fails on any page referencing `/__edit/`. README.md added (editor documentation).

-----

## Completed This Session (November 6 2026, late night) — Khnopff and Exekias text fixes (not deployed; branch `text-fixes`)

Applied the two course-builder text fixes by replacing only the listed data file each: Post-Impressionism `data-m7.js` (three Khnopff bullets: the far-off street view, frame "not shown here", cool greys with the warm notes named) and Classical Myth `data_m4.js` (Exekias bullet now "On the outside, not shown here: …"). Diffed against `main`: only those four strings changed. Rebuilt both courses (84 and 70 pages); every other page in the two courses changed only in the search-index cache string. `check.js` PASS, `smoke.js` PASS; new text is on both work pages and in the site search index. Open flag from the Classical Myth HANDOFF, not applied: the cup is dated "c. 530 BCE" on the page; the CVA catalogue says "um 540 v. Chr."

-----

## Completed This Session (November 6 2026, night) — Neoclassicism and Rococo re-install; installer `--force` fix

Re-installed Neoclassicism and Rococo from the licence-clean bundle: 67 works, 77 pages, 67 images (17.0 MB), every image public domain or CC0. Part 4 is now "Chardin, Greuze and the Salon" (`enlightenment/chardin-greuze-and-the-salon.html`); the old Part 4 page, the Würzburg ceiling page and `tiepolo-wurzburg.jpg` are gone and nothing in the sitemap or search index points at them. Kept its place after Japanese Woodblock Prints / before Romanticism (the HANDOFF's `--after classical-myth` was not used). The re-install exposed two installer gaps, done by hand that time and now fixed in `install-course.js`: `--force` did not delete files a new bundle drops, and did not update an existing registry entry (the card would have kept "sixty-eight works"). Tested on a throwaway course: planted stale files removed, card text updated, checks green; test branch deleted. Released together with the licence updates below.

-----

## Completed This Session (November 6 2026, night) — Image licence updates for five live courses (not deployed; branch `licence-updates`)

David's rule (Nov 6): images must be certainly public domain or CC0 — no CC BY / BY-SA, no "©" in credits. Applied the course-builder bundles by copying only the files each HANDOFF listed (no text, URL or generator change): Post-Impressionism (`khnopff-door`, `klimt-pallas` images + credits + settings `creditsIntro`/`imagesNote`), Romanticism (`barry-pugin-palace-of-westminster` → Library of Congress photochrom + credits + settings), Classical Myth (`h9_exekias` → PD-self photo + credits), Color Theory (Munch credit line + settings), Value and Light (two La Tour credit lines). Verified by diff that only the listed credit entries and the two settings keys changed; new images are 1600 px RGB. All courses rebuilt; `check.js` PASS, `smoke.js` PASS. Sweep of every course's `credits.js`: no CC BY anywhere; the only "©" left is David's own work in Oil vs. Acrylic. Open flags from the HANDOFFs (text, not applied): three Khnopff reviewer notes; Exekias bullet describes the outside of the cup, which the image doesn't show.
## Completed This Session (November 6 2026, evening) — Neoclassicism and Rococo installed (not deployed; branch `install-neoclassicism-and-rococo`)

First course installed with `tools/study/install-course.js`. Bundle staged from iCloud (`School v2/Art History Course Builder/Neoclassicism and Rococo/Public Study Site/`); placed `--after japanese-woodblock-prints` (directly before Romanticism). Counts match the handoff: 3 sections, 7 parts, 68 works, 78 pages; 68 images, 18.2 MB; three under 1600 px as the handoff lists (Robert 1440, David self-portrait 1452, Kauffman 1538 — Déjeuner is now 1600). `V.chrome` 18→19, 13 courses rebuilt, `check.js` PASS, `smoke.js` PASS (credits chain: Japanese Woodblock Prints → Neoclassicism and Rococo → Romanticism). Handoff flag 7 closed: the Yale record (tms:810) confirms Gavin Hamilton, *The Death of Lucretia*, 1763–67, 84 × 104 in. Flags 1–6 stay open with David; flag 1 can change a part URL, so this is held until he approves.

-----

## Completed This Session (November 6 2026, midday) — Deploy gate (branch `deploy-gate`)

Sixth and last item of the process backlog. Two steps added to `deploy.yml` ahead of "Generate print pages": one decides from `git diff --name-only <before> <sha>` (the base commit is fetched with `--depth=1`, no full-history clone) whether anything `check.js` validates changed, the other runs `node tools/site/check.js` when it did. Trigger paths go beyond the backlog's `study/`, `tools/study/`, `*.html`: `tools/site/`, `tools/lambda/`, `index.mjs` (the route tests live in `check.js` now), `site-*.js/.css` (an unbumped chrome edit is what the check catches) and the workflow itself (changing the gate exercises it). Verified the path filter against 16 sample paths and the shell step by simulation against real commits; the first live run is the push of this branch, which touches the workflow and so runs the gate.

-----

## Completed This Session (November 6 2026, late morning) — Steering-doc split (branch `steering-split`)

Fifth item of the process backlog. `Kiosk-Project-Summary.md` (1660 lines) is now current state only — 26 sections, ~800 lines: Start here, What's Live, infrastructure, HTML files, tables, IAM, Pending, On the Horizon, setup notes, Key Principles, Contacts. All 52 "Completed This Session" blocks, the two "Previously Completed" sections and the Sept 30 2026 "Findings This Session" block moved here unchanged, newest first. Verified by script: each of the original 81 `##` headings appears in exactly one of the two files; the only lines that differ are six cross-references rewritten to say "in `CHANGELOG.md`" (Start-here steps 2 and 6, the admin four-tab note, and three Pending items). Start-here step 6 now says new session blocks go at the top of this file. `check.js` PASS.

-----

## Completed This Session (November 6 2026, afternoon) — install-course.js (not deployed; branch `install-tooling`)

Fourth item of the process backlog. Tested end to end on a fake bundle (a copy of Realism as `realism-test`, built output stripped, name changed) from a clean tree: 9.0 branch, 9.1 copy, 9.2 resize (49 images, 9.9 MB), 9.4 build (59 pages), 9.5 registry + `V.chrome` 18→19 + rebuild of all 13 courses, 9.6 `check.js` PASS, 9.7 `smoke.js` PASS with the two screenshots, 9.8 commit — 881 files in the commit, no hand step. The first run found a real gap: `build-registry.js` bumped a named list of 11 pages and missed `study/color-wheel.html`, which `check.js` caught; the bump now rewrites `?v=` in every `.html` in the repo. The test branch was deleted; nothing from it is on `main`. Nothing visible changed.
## Completed This Session (November 6 2026, afternoon) — Course registry (not deployed; branch `course-registry`)

Third item of the process backlog. The registry was derived from today's `study.html` and JSON-LD, so the first run of `build-registry.js --check` passed against the existing hand-maintained content — the generator reproduces it byte for byte; the only diff on `site-chrome.js` and `study.html` is the marker lines and two comments. Proven by breaking things: a course line deleted from `STUDY` (the Oct 30 Japanese Woodblock Prints bug) → `--check` fails; a settings file with no registry entry → fails; a bad card image key → fails; a real label change → writes both outputs, bumps `V.chrome` 18→19 in `build-course.js` and on all 11 pages (reverted after the test; live stays at 18 since nothing changed). `check.js` now runs the dry-run alongside its existing "course not in STUDY" check. Nothing visible changed; `check.js` PASS, `smoke.js` PASS.
## Completed This Session (November 6 2026, afternoon) — Shared chrome for the 10 main pages (not deployed; branch `shared-chrome`)

Second item of the process backlog. David confirmed index is meant to look different (pill, no cart) and approved: pill kept via page attribute, shop left out, phone sizes unchanged, only shared CSS moved. `site-bar.js` gained `data-ig="pill"` / `data-cart="off"` and an `openCart()` click hook; `site-bar.css` gained the pill/egg rules scoped to the bar. A one-off script replaced each page's `<nav>…</nav>` with the `data-chrome-nav` element + inline `site-bar.js` load, added the two stylesheet links, and stripped only `:root` (index keeps `--accent-lo`, `--wrap`) and bar rules from the inline `<style>` — 21–25 rules per page, 372 lines removed in all; index gained `body { padding-top: var(--nav-h) }` because its bar was sticky, the shared one is fixed. `V.bar` 4→5, all 12 courses rebuilt (cache strings only), `study.html` bumped. Before/after screenshots of all 10 bars at 1440 and 390: pixel-identical on 7 pages; index 1 px shorter (63→62, border now inside the box); gallery and originals cart hit-area 38/40→44 px so the icons sit ~3 px left; gallery phone side padding 16→20 px to match the other nine. Egg hover, menu and gallery cart verified in screenshots. `check.js` PASS (766 pages, 262 Lambda assertions), `smoke.js` PASS.
## Completed This Session (November 6 2026, later) — Lambda route tests (not deployed; branch `lambda-route-tests`)

First item of the process backlog. `tools/lambda/test.js` (CommonJS, like `check.js`) registers a Node module hook that resolves every `@aws-sdk/*` import to `tools/lambda/aws-stubs.mjs` — fake clients whose `send()` is logged and whose DynamoDB tables are in-memory Maps — then imports the untouched `index.mjs` and calls `handler` with API Gateway v2 events. Square is a replaced `https.request` that records the request and answers with a payment link. Env is set in the test (`SQUARE_LOC=TESTLOC00000`, test tokens/PINs). Each invariant was proven by breaking `index.mjs` on purpose and watching the test fail (gallery sale writing `dna-paintings` → 1 failure; auth gate removed → 118; Missouri id hardcoded in `/checkout` → 3; Jill accepting `ADMIN_TOKEN` → 26), then reverting. `check.js` now runs the suite after the service-worker sanity block and reports the one-line result; a failure lists each failed assertion as a check error. Nothing visible changed; `smoke.js` PASS, `check.js` PASS (766 pages, 12 courses, 262 Lambda assertions). Test-only mistakes found along the way: `/cart` reads `?products=`, not `?items=`; `/checkout` returns `checkout_url`. No Lambda code was changed.
## Completed This Session (November 6 2026) — Process hardening: Start-here runbook, check.js, smoke.js, first check findings fixed (deployed Nov 6 2026)

**Instructions.** "Start here" section added at the top of this file (session workflow, which skill governs what, push policy); the stale "David downloads and pushes" note retired; "Process and tooling backlog" added under Pending. Skills updated by David: `study-site-builder` §9 is now a numbered runbook with pass conditions; `dna-kiosk-conventions` corrected (single-file is not a rule; rebuild-all loop; `V.chrome` bump touches 11 main pages; 1600 px image rule; no content edits here). Project instructions rewritten to point at Start here.

**`tools/site/check.js`** (static, ~2 s): local links/images resolve; `<title>`, canonical, description, `og:title`, `og:image` on every indexable page, titles and canonicals unique; JSON-LD parses; sitemap ↔ files both ways; `?v=` on shared assets matches `V` in `build-course.js`; banned phrases on study pages (course codes allowed only in `sources.html`); per course: Look-at = 3 bullets, image keys ↔ credits ↔ `img/` files, long edge ≤ 1600 px, course present in `STUDY` and `study.html`, sources/credits pages exist. Skips admin, kiosk, booth, Jill's page, shop (legacy); treats `/hero-pool.js` as build-time. Exit 1 on errors.

**`tools/site/smoke.js`** (Playwright, ~2 min): serves the repo locally with analytics hosts blocked; 9 main pages and every course's home, one work page and credits page at 1440 and 390 px: console errors, sideways scroll, images loaded, menu opens and lists every course; course pages: site bar, search, outline, search results, on phones document does not scroll and Prev/Next bar is inside the viewport; focus course (`smoke.js <slug>`): lightbox opens, bookmark survives reload, screenshots `tools/site/out/<slug>-home-1440.png` and `<slug>-work-390.png` (gitignored). Needs `npm i playwright` in `../pw` (outside the repo) and Chromium or `/usr/bin/google-chrome`.

**Admin side (later the same morning).** **The manual `admin-sw.js` cache bump is gone:** `deploy.yml` now stamps `CACHE` with a 12-char sha256 of `admin.html` + `admin.webmanifest` + `admin-sw.js` before the S3 sync (live: `dna-admin-fc26277af7f5`, run on f7a8b75). The `v91` string in the repo is only a placeholder; never bump it. `check.js` sanity-checks that the stamp step is still in the workflow and `node --check`s `index.mjs` and `admin-sw.js`. `smoke.js` loads admin and Jill's page logged out at 1440/390 and kiosk/booth at iPad widths (1024/820, 1440/820 — kiosk overflows at 390 px by design; it is not a phone page). Decisions: Jill's page stays separate from admin (big bugs only; functionality changes discussed with Jill first); the admin mobile/UX overhaul to-do is closed — improved incrementally, nothing outstanding. Lambda route tests added to the backlog.

**First run on main found 31 problems, all fixed the same session:** 16 portrait course images capped at 1200 wide but 1627–2388 px tall (Color Theory 4, Post-Impressionism 10, Oil vs Acrylic 1, Pigments 1) resized to 1600 px long edge, q85, and those four courses rebuilt (only `og:image` dimensions changed); canonicals added to the five show pages and varied-readings, the five show pages added to `sitemap.xml`; `og:url`/`og:title`/`og:image` added to shipping.html; `study.html` `site-bar.css?v=1` → `?v=4`. Both checks pass on main.
## Completed This Session (November 5 2026) — "Look at" list on study work pages (deployed Nov 5 2026)

From the Art History Course Builder project (page model approved Nov 5 2026). `build-course.js`: a `work` slide may carry `look: []` (always three bullets, written from the image); the page renders lead → "Look at" label + list → divider → `bul` with no label. Slides without `look` render exactly as before: a rebuild of all 12 courses changed only the `guide.css` cache string per page (`guideCss` 16; `guide.js` untouched). `guide.css`: `.look` label spacing, `.det` wraps anywhere. `look` is in the search index. Inches with ¼ ½ ¾ in `det` confirmed clean at 390 px. **Detail crops dropped** (David, Nov 5 2026, after a first version rendered `img/<key>-detail.jpg`): nothing in the generator, CSS or data uses them. Not done: WebP/srcset output — separate branch; the deploy workflow would also need `*.webp` in the S3 sync. Skill note for the course-builder projects: `tools/study/SKILL-UPDATE-2026-11-05.md`. Headless-tested on a throwaway fixture at 1440/390 px, 0 console errors, no sideways scroll (fixture removed); approved and merged to main the same evening.


-----

## Completed This Session (November 1 2026) — Study lightbox steps through images again (deployed Nov 1 2026)

**David:** the full-screen image on study pages couldn't advance like the original guide's. Restored: ←/→ buttons (hidden ≤900 px, as before), arrow keys and swipe inside the lightbox step through every image in the course (items with a `thumb`, plus the current page's image); the next/previous page is fetched for its image and preloaded; closing goes to the page of the last image shown; buttons dim at the first/last image. Markup in `build-course.js` (`#lbp` / `#lbn`), behavior in `guide.js`, `.lb .nav:disabled` in `guide.css`. `guideJs` v11, `guideCss` v15, all 12 courses rebuilt (only the lightbox line and cache strings changed). New courses get it automatically from the generator — nothing per course. Tested headless at 1440 / 390 px; real iPhone swipe not yet confirmed.


-----

## Completed This Session (October 31 2026, midday) — Header icons (deployed Oct 31 2026)

**David:** lighter header after the home page. On every page except the home page, the "follow on instagram" button is replaced by Instagram's colored glyph (`.nav-ig`, 24 px, links to @dave_nichol_son, `aria-label="Instagram"`) — in `site-bar.js` and the 10 pages with an inline bar. The home page keeps its pill button (and has no bag). The bag icon is the site navy (`--accent`) on every page (`site-chrome.css`). `site-bar.js` v4, `site-chrome` v17, all courses rebuilt.


-----

## Completed This Session (October 31 2026, late morning) — Color wheel: recipe mixer (deployed Oct 31 2026)

**David's ask:** see the progression of a mix, and add white or black at any point — including starting from white ("white, a touch of yellow, a touch of red" is a different mix from adding titanium white at the end). **Built in `study/color-wheel.html` (page and menu pop-up):** the mixer is a list of steps in the order mixed. Centered **+ color / + white / + black** buttons sit above the list. Each row: what was added, a slider for how much went into the mix so far (defaults: color an even share, white 25%, black 5%), the mix after that step, and × to remove it. Result and Clear at the bottom. The wheel's needle shows the selected color row; tap a row, then tap the wheel to change it. Max 8 steps. The White/Black sliders and "+ Mix" are gone.

**Mix blocks (follow-up):** a **+ mix** button (centered, under the mixes) starts a new block whose base is everything mixed so far (e.g. get an orange, then see what a touch of blue does). One mix is open at a time (accordion); the others fold to their result swatch and name ("Mix 1 · Orange"). The + color / + white / + black buttons add to whichever mix is open, so an earlier mix can be corrected and every later mix updates. The open mix has its own header ("mix 2 ▾", tap to fold) and **clear** (mix 1: clears the whole recipe; a later mix: removes it and any after it); there is no separate result row — each row's right-hand swatch and each folded mix show the results. All mixer text is lower case. **Needles back (David):** one needle per color in the open mix (up to 4, the original needle styles) — drag a needle to change that color; moving the needle in a mix with no color yet adds one. Tapping a row settles which needle moves: a drag grabs the selected row's needle when it is nearly as close as the closest one (within 36 px), and a tap on a wedge moves the selected row's needle. Tapping the open mix's header folds it too, so every mix shows as a result row for side-by-side comparison; the add buttons then go to the last mix (and open it), and the wheel changes nothing until a mix is open. A block after the first has an × to remove it. Max 12 steps across all blocks. **The recipe is saved in the browser** (`localStorage` key `dna-color-wheel-recipe`) and restored on the next visit, page or pop-up; the saved-palette feature stays retired (hidden). **Math:** hues and white blend as measured pigment recipes, so later colors mix into earlier white; black stays on the hand-tuned `shade()` model at each stage's black share (the measured black was rejected) — the one approximation. **Checked:** every hue alone = its swatch; white alone = #ffffff; hue-only mixes equal the old chain math exactly; white or black as the last step equals the old White/Black sliders exactly. Details in `Color-Wheel-App-Reference.md`.


-----

## Completed This Session (October 31 2026, morning) — Color wheel becomes a quick tool opened from the menu (deployed Oct 31 2026)

**David's call:** the wheel is a quick mixing check ("what does this green plus yellow make"), not a palette builder or a lesson. **The tool:** 12-hue wheel and the mixer only — color ratio slider, White, Black, Clear. Hidden (code left in place): the 3/6/12/24 switch, the palette and Save to Palette, the relationships panel, the tool's own "color wheel / reference" header and the study links. The PaintMixing credit line stays (CC BY 4.0 requires it).

**How it's reached:** a **"color wheel" bubble (icon + words) at the very bottom of the site menu on every page** opens the wheel pop-up; the menu closes first. The pop-up code moved from `study/guide.js` to **`site-chrome.js`** (styles in `site-chrome.css`): it loads `/study/color-wheel.html?embed=1` in a frame that drops down under the site bar — a card at the right on desktop, full width on phones with a grab handle (swipe up to close); Back, Escape, the scrim or ✕ shut it; the page behind is scroll-locked while open (`html.wheel-open`) so iPhone Safari's toolbar, and with it the frame's height, can't change. **Removed:** the "color wheel" menu line, the course top-bar wheel button (generator), the earlier course-page pop-up.

**iPad and desktop (later, David):** above 700 px the pop-up is a floating card that can be **moved** (drag the strip at its top) and **resized** (drag the bottom-right corner), min 320×380; position and size are remembered in the browser (`dna-wheel-pos`). The wheel grows with the card. Phones (700 px and under) keep the fixed card. Escape inside the wheel now closes the pop-up too (postMessage to the page). Known risk: on iPad the frame changes size while resizing, and Safari can swallow the first tap after a resize. `site-chrome` css and js v10. **Findable again (David, later):** the wheel page is back in search — `noindex` removed, back in `sitemap.xml` and `study.html`'s JSON-LD/description; new title "Paint Mixing Color Wheel — Mix Colors Like Paint | David Nicholson", description, Open Graph/Twitter tags, `WebApplication` JSON-LD (free, feature list), and a short lower-case intro under the heading on the page (hidden in the pop-up). The menu's color wheel item (the pill outline dropped later the same day: now a plain menu row under its own divider, wheel icon at the right end like the study chevron; the icon is `color-wheel-mark-96.png`, the wheel cut out of the app icon without its white square) is now a real link to the page (crawlable; Ctrl/Cmd-click opens the page) whose plain click opens the pop-up. `site-chrome` css and js v14. **`study/color-wheel.html` stays as a file** — the pop-up's frame loads it, and it is still the home-screen app `start_url` — but nothing on the site links to it except three Color Theory text links. It now shows the same quick tool (later the same day it was made findable again — see above). No bubble on that page itself.

**Phones, follow-up (David):** the site menu and the wheel pop-up are now floating cards with visible edges — 10 px in from each side, 6 px under the site bar, rounded corners and a shadow — instead of full-width sheets (the menu had been full width on phones since Oct 2). **iPad and desktop menu (later, David):** the same rounded floating card (6 px under the bar, 14 px corners, shadow) — it had stayed a square dropdown above 600 px, which wasn't said when the phone card went out. The phone menu card is 250 px wide with tighter rows (42 px; study course list 34 px). **"study" in the menu now opens and closes the course list (chevron) on every page instead of linking to `study.html`;** the list starts collapsed except inside a course, where it starts open with the current course marked. The list's "technique" / "art history" headings link to `study.html`. **Later (David):** art history listed first, then technique; each group folds — its heading still links to the study page, a chevron beside it opens the courses — and inside a course only that course's group starts open (`site-chrome` v16). **Then (David):** "study" is a plain link to `study.html` again, with its two groups always showing beneath it (each still folded until its chevron is tapped, except the current course's group) — no study toggle (`site-chrome` v18). `site-chrome` css and js v9 on every page (generator `V.chrome` 9). **Caches:** `site-chrome` css and js v6 on every page (generator `V.chrome` 6); `guideCss` 13, `guideJs` 10; all 12 courses rebuilt.

**Tested (headless Chromium, 1440 / 390 px):** bubble → pop-up on index, gallery, a Color Theory page and study.html; palette, relationships and size switch hidden; "+ Mix" on one tap; Back closes the pop-up and stays on the page; menu closed; no script errors. **Still needs the real-iPhone tap check** (to-do below).


-----

## Completed This Session (October 31 2026, later) — Site menu regrouped, color wheel item, wheel button and pop-up on course pages (deployed Oct 31 2026)

**Site menu (David, choice "B").** Three groups: home, prints, available originals — **color wheel**, study — shipping & returns, guest book, contact. "color wheel" is its own line (no icon) above "study"; it is no longer listed again in the study course list. `isCurrent` in `site-chrome.js`: a section match (study) gives way when another menu item is an exact match for the page, so on the wheel page only "color wheel" is marked. `site-chrome` cache v4 → v5 (all pages).

**Menu icon (later the same day, David's "B"):** short bar stubs with large blocks — red 12×7, yellow 9×5, blue 12×7 (24-unit icon); `site-bar.js` v3. Earlier: **menu icon blocks** a little larger and stronger: red `#D62A1E` 5×5, yellow `#F2B705` 5×5, blue `#1F57D6` 3×5 (24-unit icon); bar positions unchanged.

**Course pages: color wheel button** (icon only, `title`/`aria-label` "Color wheel") between search and Saved in every course's top bar, phone and desktop. Phone top bar no longer wraps (search `flex:1 1 0`).

**Color wheel pop-up.** The course button opens `/study/color-wheel.html?embed=1` in a panel: desktop slides in from the right over the notes (below the site bar), phones and portrait iPads full screen. Back, Escape, Close or the scrim shuts it; "Open full page" and Ctrl/Cmd-click go to the real page. The frame is made on first open and never changes size (it slides in and out) — resizing an iframe on iOS eats the next tap inside it (see `Color-Wheel-App-Reference.md`). **`color-wheel.html` embed mode:** `?embed=1` adds `.embed` to `<html>`, hiding nav, menu, title and footer; links open in the course window (`target=_top`). The site menu's "color wheel" still opens the full page; the page stays the home-screen app `start_url`. Generator `V`: chrome 5, guideCss 9, guideJs 7 (all 12 courses rebuilt).

**Tested (headless Chromium, 1440 / 390 px):** menu order and current marking; wheel button centered; pop-up opens, inner nav hidden, "+ Mix" works on one tap, Back/Escape close it and stay on the page; no script errors. **Needs a real iPhone check** (headless can't reproduce iOS Safari's iframe tap quirk).

**Follow-ups the same morning:** on phones the pop-up is a bottom sheet at 85% height (rounded top, grab handle, swipe down or tap the dimmed lesson to close, ✕ only); in embed mode the wheel also hides its own "color wheel / reference" header. **`study.html` no longer has the color wheel button** beside the heading (David: the wheel is its own thing now, reached from the menu and course pages); `.wheel-btn` rules in `study.css` are unused.

**Open idea (not built):** wheel page relationship labels linking to their Color Theory pages, and a "learn the ideas" row of course cards under the tool (mocked up Oct 31, awaiting David).


-----

## Completed This Session (October 31 2026) — Search across all study courses, menu icon, bigger wheel button, viewer layout (deployed Oct 31 2026)

**Search across all study courses (David).** One search covers every study course (study section only — never the shop, gallery or main pages). New `tools/study/build-search.js` reads every course in `tools/study/courses/` and writes `study/search-index.js` (`window.STUDY_SEARCH`: courses + items; credits and sources pages left out). `build-course.js` runs it after every course build, so it is always current. New shared `study/search.js` (`StudySearch.attach`) loads the full index the first time a search box is focused (`?d=` day stamp; ~586 KB raw, ~200 KB gzipped — not loaded on page view). On a course page the course's own `index.js` answers at once while the full index loads; the current course's results come first; every result is labeled with its course ("Impressionism · part · kind"). `guide.js` search code replaced by a call to `StudySearch.attach`. **Back-button fix (later):** going to a result and pressing Back brought the page back with the results still open over it (the browser restores the page as it was left); `search.js` now closes the results on `pagehide` and `pageshow` — the search text stays and tapping the box reopens them (search.js v2). **Split results (later, David):** on a course page the results list this course's pages under their own count ("3 pages in this course"), then a divider ("24 pages in 3 other courses") and the rest — one scrolling list, 40 pages max, this course first; no matches here → it starts at the divider. The study page keeps one list. Search box placeholder is just "Search" (search.js v3, guideCss 14). Placeholder on every course page: "Search all courses…". **`study.html`** has a new search box under the heading (`.study-search` in `study.css`).

**Menu icon (David, site-wide).** The three-line menu icon is now "I1": three dark bars of uneven length (site ink, accent on hover) ending in small red `#C8382F`, yellow `#E3B220` and blue `#2F5FC8` blocks, loosely Mondrian-inspired. Icon only, still no "menu" word. Changed in `site-bar.js` and the 11 pages with an inline top bar (index, gallery, originals, shipping, varied-readings, the five show pages, `study/color-wheel.html`). Rejected the same session: plain tricolor bars (read as a flag) and a literal Mondrian grid (too much like Mondrian).

**Color wheel button on `study.html`.** Phones keep the 40 px wheel; 601 px and up 72 px, 1024 px and up 88 px, with the label stacked under the wheel across both lead rows so the heading spacing is unchanged. `study.css` v10 → v11.

**Course viewer (desktop).** The notes column width is set by the window (`clamp(320px, 32vw, 470px)`), not by the outline, so hiding the outline gives all the freed space to the image; collapsed `.app` max width 1600 px. Images never enlarge past their own pixel size or the slide height (unchanged `width/height:auto`). Phones unchanged.

**Caches:** generator `V` — bar 1 → 2, guideCss 6 → 7, guideJs 5 → 6, new search 1; `study.html` `site-bar.js?v=2`. All 12 courses rebuilt (only cache strings, the search placeholder and the new `search.js` tag changed; sitemap and course indexes unchanged).

**Tested (headless Chromium, 1440 / 820 / 390 px):** study.html and course search return labeled results from several courses and no non-study URLs; outline hidden → notes stayed 461 px, image 521 → 905 px wide (A Burial at Ornans); menu opens on index, gallery and study.html; no script errors, no horizontal scroll.

**Still to do:** upload the site sheet (David held it until these changes settled).


-----

## Completed This Session (October 30 2026, late night) — study.html: art history first, color wheel button, technique order (deployed Oct 30 2026)

**study.html (David).** Opens on the **art history** tab; **technique** is the second tab and opens with `#technique` (old `#art-history` links still open art history; a `hashchange` listener switches tabs when a menu link points at the page you're already on). Art history panel now comes first in the HTML too. The **color wheel** card is gone: the wheel is a button (`.wheel-btn`, 76 px icon, 56 px on phones) at the top right, level with the "study" heading, labeled "color wheel" (`.lead-row` flex). Blurb under the heading: "art history and technique". **Later the same night:** the lead is a 2×2 grid (`.lead.lead-row`, the `.wheel-btn` link spans both rows with `grid-template-rows: subgrid`) so the wheel (52 px, 40 px on phones) is centered on the heading's row and its "color wheel" label on the blurb's row — fixes the uneven look on iPhone (`study.css` v10). **Color wheel page** (`study/color-wheel.html`) now opens on the **12**-color wheel (was 6). Technique order (cards, JSON-LD `hasPart`, `STUDY` in `site-chrome.js`, so also the menu and next-course chain): Color Theory → Value and Light → Composition → Pigments and Materials → Oil vs Acrylic (Oil vs Acrylic is the last, Next disabled on its credits page). `study.css` v8 → v9.

**Links that follow the new default tab:** `site-chrome.js` `STUDY` group links — technique → `/study.html#technique`, art history → `/study.html`; generator breadcrumb (`build-course.js` `crumbHtml` lane) — Technique → `/study.html#technique`, Art history → `/study.html`. `site-chrome` cache v3 → v4 (all 12 courses rebuilt — only cache strings and crumb links changed; 11 main pages, `study.html`, `study/color-wheel.html` edited to `?v=4`).

**Tested (headless Chromium, 1440 / 390 px):** default tab, tab click sets `#technique`, `#technique` / `#art-history` load, hash change on the same page, wheel button → color wheel page, crumbs and menu group links, technique card order, next-course chain — no script errors, no horizontal scroll.


-----

## Completed This Session (October 30 2026, late night) — Realism; next-course link at the end of every course (deployed Oct 30 2026)

**Realism** added at `/study/art-history/realism.html`, built by the art-history course builder (iCloud `School v2/Art History Course Builder/Realism/Public Study Site/`, see `HANDOFF to Art Business Project.md` there, including its "Update (Oct 30, after install)" section). 49 works in 2 sections (Realism in France: Barbizon and the Open Air, Courbet, Peasants and Labor, The City and the Street; Realism Abroad: Britain and Europe, America), 6 parts; 59 pages (49 works, 6 parts, 4 other). Data: `data.js`, `credits.js`, `sources.js`, `img/` (49 images). Settings: `tools/study/courses/realism.json` (`introImg: courbet-burial-at-ornans`). `study.html`: art-history timeline entry "1830s–1890s" between Romanticism and Impressionism + JSON-LD entry. `site-chrome.js` `STUDY`: "realism" after romanticism. Images: Daumier *Laundress*, Leibl, Manet *Street Singer*, Tanner cut to 1600 px long edge.
- **Changed from the handoff (David):** "fifty works" → "forty-nine works" in `realism.json` (intro, homeDescription) and the study.html card — the course has 49 works. The iCloud `realism.json` still says fifty; don't reinstall it without fixing.
- **Update after install:** new `data.js`, `credits.js`, `img/tanner-banjo-lesson.jpg` — dimensions for Tanner (124.5 × 90.2 cm), Repin (160.5 × 167.5 cm), Courbet *Young Ladies on the Banks of the Seine* (174 × 206 cm); new Tanner image and credit link.
- **Known limits (from the handoff):** Repin *They Did Not Expect Him* — facts other than dimensions from secondary sources; Tanner *Banjo Lesson* colour not checked against the original; Courbet *Bonjour Monsieur Courbet* rests on the Musée Fabre education sheet; *The Stonebreakers* has no Dresden record (Winterthur version confirmed by the Oskar Reinhart collection); Eakins *Gross Clinic* image may predate the 2010 restoration; Frith *Railway Station* 800 px wide, Brown *Last of England* 932 px.

**Next course at the end of every course (David).** A course runs last slide → sources → image credits; on the credits page Next (button, arrow key, swipe) now reads "Next course →" and opens the next course's start page, in `STUDY` order within the same group (technique: study.html card order; art history: date order). The last course in each group keeps Next disabled (no crossing between groups). Done in `site-chrome.js` (it already holds `STUDY`, and loads after `guide.js`), so adding a course to `STUDY` links it in with no extra rebuild. `site-chrome` cache v2 → v3 (`V.chrome` in `build-course.js`; every course rebuilt; the 11 main pages, `study.html` and `study/color-wheel.html` edited to `?v=3`).

**Rebuild list:** after any `guide.css`/`guide.js`/generator change, rebuild all twelve courses: classical-myth, impressionism, color-theory, post-impressionism, fauvism-and-expressionism, romanticism, realism, japanese-woodblock-prints, pigments-and-materials, oil-vs-acrylic, composition, value-and-light.

**Tested (headless Chromium, 1440 / 390 px, GA blocked):** all 59 Realism pages — no script errors, every image loads, no horizontal scroll; start page and each part screenshotted; every course's credits page points at the right next course; arrow key and phone tap reach it.


-----

## Completed This Session (October 30 2026, night) — Value and Light course; Japanese Woodblock Prints menu fix (deployed Oct 30 2026)

**Value and Light** added at `/study/value-and-light.html`, built by the art technique course builder (iCloud `School v2/Art Technique Course Builder/Value and Light/Public Study Site/`, see `HANDOFF to Art Business Project.md` there). Technique course under `/study/`, concept pages labeled "Concept". 7 parts in 3 sections (Foundations: A Short History, Value; Seeing Light: Light on Form, Light Sources; Light in Painting: Edges, Styles of Light, Working in Value); 51 pages (17 works, 7 parts, 27 other). Concept images mostly plates from Mary Merrifield's *Handbook of Light and Shade* (1880) and Anson Cross's *Light and Shade* (1897), Internet Archive scans; artworks public domain. Data: `study/value-and-light/data.js`, `credits.js`, `sources.js`, `img/` (41 images). Settings: `tools/study/courses/value-and-light.json` (`introImg: merrifield-pl09`). No generator change; other courses' HTML unchanged. `study.html`: technique-tab card after Composition ("course · 7 parts") + JSON-LD entry. `site-chrome.js` `STUDY`: "value and light" after composition. Sitemap: +51 URLs.

**Images (standing shrink rule):** `leonardo-virgin-of-the-rocks` and `cross-figs-08-10-11` resized to 1600 px long edge; three over 300 KB re-saved at q82 (Sargent stays ~440 KB, Hammershøi ~305 KB — re-encoding didn't shrink them). All now ≤1600 px. iCloud copy unchanged.

**Menu fix:** Japanese Woodblock Prints was missing from the `STUDY` list in `site-chrome.js` (added after Classical Myth, date order). `site-chrome` cache left at v2 (bumping touches every page); browsers holding the old file pick up the new lines when their cache expires.

**Rebuild list:** after any `guide.css`/`guide.js`/generator change, rebuild all eleven courses: classical-myth, impressionism, color-theory, post-impressionism, fauvism-and-expressionism, romanticism, japanese-woodblock-prints, pigments-and-materials, oil-vs-acrylic, composition, value-and-light.

**Tested (headless Chromium, 1440 / 390 px, GA blocked):** all 51 pages plus `study.html` — no console errors, every image loads, no horizontal scroll; screenshots of the first page of each of the 7 parts and the new card; study menu on a Japanese Woodblock Prints page lists every course with the current one marked.


-----

## Completed This Session (October 30 2026, later) — Study navigation between courses (deployed Oct 30 2026)

**Problem (David):** inside a course you got stranded: the only way out was menu → study, which always opened the technique tab; no course linked to another.

**Menu course list.** On any page under `/study/`, the site menu lists every course under "study", grouped **technique** (study.html card order) and **art history** (date order, same as the timeline); the current course is marked. The group labels link to `study.html` and `study.html#art-history`. Main-site pages and `study.html` keep the plain menu. List lives in `STUDY` in `site-chrome.js` — **adding a course means adding one line there** (as well as its card on `study.html`). Menu panel now scrolls when taller than the screen (`max-height` + `overscroll-behavior: contain`); on phones guest book and contact sit below the fold on study pages. `site-chrome` cache v2 (`V.chrome` in `build-course.js`; the 11 main pages and `study.html`/`color-wheel.html` edited to `?v=2`).

**Desktop breadcrumb.** The bottom-bar crumb now reads Study › Technique|Art history › Course › Part (generator `crumbHtml`; sources/credits pages end in their own label; course start page ends at the course). 901–1199 px shows only Study › lane (course and part in `.tail`, hidden) so the links are never cut off; ≥1200 px a long part name can end in "…". Phones unchanged (crumb hidden). `guide.css` v6. JSON-LD breadcrumbs unchanged.

**Considered, not built:** next-course hand-off on a course's last page, course switcher in the outline rail, cross-lane "Related" links (needs tags from the course builders).

**Rebuild list:** after any `guide.css`/`guide.js`/generator change, rebuild all nine courses: classical-myth, impressionism, color-theory, post-impressionism, fauvism-and-expressionism, romanticism, pigments-and-materials, oil-vs-acrylic, composition.

**Tested (headless Chromium, 390 / 960 / 1210 / 1440 px):** menu on Romanticism, Color Theory and gallery; crumb on Romanticism, Fauvism, Pigments and Materials and the longest Romanticism part — no console errors, no horizontal scroll; rebuilt HTML differs from main only in crumb lines and cache strings.

---
## Completed This Session (October 30 2026, evening) — Japanese Woodblock Prints; repetition cleanup for three courses; study tab gap fix (deployed Oct 30 2026)

**Japanese Woodblock Prints** added at `/study/art-history/japanese-woodblock-prints.html`, built by the art-history course builder (iCloud `School v2/Art History Course Builder/Japanese Woodblock Prints/Public Study Site/`, see `HANDOFF to Art Business Project.md` there). 64 works in 3 sections (The Floating World Takes Shape; Beauties and Actors; Landscape and Legend), 7 parts; 74 pages (64 works, 7 parts, 3 other). Short pages by David's request (one-sentence lead, three bullets). Data: `data.js`, `data-m1.js`…`data-m7.js`, `credits.js`, `sources.js`, `img/` (64 images, already ≤1600 px — no resize needed). Settings: `tools/study/courses/japanese-woodblock-prints.json` (`introImg: hokusai-red-fuji`). `study.html`: art-history timeline entry "c. 1680–1927" between Classical Myth and Romanticism (timeline ordered by start date) + JSON-LD entry. Sitemap: 648 URLs.
- **Known limits (from the handoff):** Harunobu *Osen of the Kagiya* is 394 px wide (reads fine on phone); Monkey Bridge image cropped to the print; Kuniyoshi *Takiyasha the Witch* left out (Nelson-Atkins keeps image rights); Whistler *Caprice in Purple and Gold: The Golden Screen* (Freer CC0) replaces the planned *Nocturne*; shin-hanga limited to Yoshida Hiroshi's 1927 print (Hasui, Shinsui restricted); the Great Wave and Hiroshige's Plum Garden also appear in technique courses for different points; three works give height × width reversed from the museum record to match the image (Basket of Peonies, Driving Rain at Shōno, Kunisada's Artisans); some points credited to curator lectures (Sarah Thompson, MFA Boston; Capucine Korenberg, British Museum). Template note: part overviews have no terms field, so Edo, ukiyo-e, kabuki and Meiji appear in overviews before their definitions.

**Repetition cleanup** (iCloud `School v2/Art History Course Builder/HANDOFF - Repetition cleanup.md`; per-course `REPETITION-CHANGES.md`). Impressionism, Post-Impressionism and Classical Myth predate David's no-repetition rule; their data files were replaced (repetition removed; five part subtitles rewritten, David approved). Only data files changed — no images, credits, sources or settings. Rebuilt 73, 84, 70 pages; 152 pages changed in content, all tested at 1440/390 px. Three fact corrections (the handoff says "four" but lists and logs three): 1874 exhibitor range "between nine (1882) and thirty-one (1874)"; Havemeyer **gave** *The Railway* to the NGA in 1956; Vuillard "about 21" in *Self-Portrait with Waroquy*. **Reported, not fixed (open):** Toulouse-Lautrec *At the Moulin Rouge* — "may have been shown first at Les XX, January 1892" sits awkwardly with a start date of 1892 (check the Art Institute record); Impressionism image keys `sisley-villeneuve` (actually Pissarro's *Orchard in Bloom, Louveciennes*) and `bracquemond-umbrellas` (actually *Le Goûter*) — internal names only.

**study.html gap fix:** the no-JS spacing rule (`.stab-panel + .stab-panel`) also applied when JS showed only the art history tab, adding 40 px above its first entry. Now `.stab-panel:not([hidden]) + .stab-panel:not([hidden])`; both tabs 34 px; no-JS still 40 px. `study.css` `?v=7` → `?v=8`.

**Rebuild list:** after any `guide.css`/`guide.js`/generator change, rebuild all ten courses: classical-myth, impressionism, color-theory, post-impressionism, fauvism-and-expressionism, romanticism, japanese-woodblock-prints, pigments-and-materials, oil-vs-acrylic, composition.


-----

## Completed This Session (October 30 2026, afternoon) — Composition course (deployed Oct 30 2026)

**Composition** added at `/study/composition.html`, built by the art technique course builder (iCloud `School v2/Art Technique Course Builder/Composition/Public Study Site/`, see `HANDOFF to Art Business Project.md` there). Technique course under `/study/`, concept pages labeled "Concept". 6 parts (A Short History; The Frame; Shape and Value; Balance and Structure; Movement and Depth; Unity); 49 pages (20 works, 6 parts, 23 other). Follows the plates-first rule: 25 plates from Arthur Wesley Dow's *Composition* (1914) and Henry R. Poore's *Pictorial Composition* (c. 1915), from Project Gutenberg scans; one original diagram (Depth by Design); 20 public-domain artworks. Data: `study/composition/data.js`, `credits.js`, `sources.js`, `img/` (46 images). Settings: `tools/study/courses/composition.json` (`introImg: poore-fundamental-forms`). `study.html`: technique-tab card after Oil vs Acrylic ("course · 6 parts") + JSON-LD entry. Sitemap: 574 URLs.

**Changed from the handoff (David, Oct 30 2026):** 21 images over 1600 px resized to max 1600 px, JPEG q85 (folder 23 MB → 11 MB); rebuilt. David made this a standing rule for every install (see the to-do list). The iCloud copy still has the full-size images.

**Rebuild list:** after any `guide.css`/`guide.js`/generator change, rebuild all nine courses: classical-myth, impressionism, color-theory, post-impressionism, fauvism-and-expressionism, romanticism, pigments-and-materials, oil-vs-acrylic, composition.

**Tested (headless Chromium, 1440 / 390 px):** start page plus one page from each of the 6 parts, and `study.html` — every image loads, no horizontal scroll, phone Prev/Next row outside `.app`; the 393 px Dow No. 44 plate (Positive and Negative Space) reads clearly at both sizes.

**Known limits (from the handoff):** several Dow and Poore plates are 400–650 px wide, Dow No. 44 is 393 px (David: use them anyway); golden ratio and rule of thirds presented with their evidence (Palmer's Berkeley result is a conference poster); visual readings in our own words for the Colonna Altarpiece symmetry, Cassatt balance, *Sudden Shower* rhythm and the Circus Sideshow look-for line; Simon Kelly (2014) lecture claims rest on auto-captions and are hedged; Brooklyn Museum credit line for Hiroshige *Plum Estate* is in credits.js; mandala medium glossed as "distemper (glue-based paint)" (standard usage, not the museum record).

**Not yet shrunk (older courses, images over 1600 px):** Post-Impressionism 10, Color Theory 4, Pigments and Materials 2, Oil vs Acrylic 1.


-----

## Completed This Session (October 30 2026, afternoon) — Plate retrofit for the three technique courses (deployed Oct 30 2026)

**David's standing rule (Oct 30 2026):** technique courses use old public-domain plates instead of newly generated diagrams wherever possible. This retrofit swapped 19 diagrams for plates (iCloud `School v2/Art Technique Course Builder/HANDOFF - Plate retrofit.md`; each course folder has `RETROFIT-CHANGES.md` with before/after text and `IMG-CHANGES.json`).
- **Color Theory (15):** Bezold, *The Theory of Color* (1876); Munsell, *Atlas* (1915); Field, *Chromatography* (1835); Ostwald, *Farbenfibel* (1921); Goethe's color circle (1809, Freies Deutsches Hochstift scan); Goethe & Schiller, *Temperamentenrose* (1798–99, Klassik Stiftung Weimar).
- **Pigments and Materials (3):** Rand's 1841 paint-tube patent; Collaert after Stradanus, *Color Olivi* (c. 1600, Met CC0); *Encyclopédie*, Peinture Pl. IV (1771).
- **Oil vs Acrylic (1):** Rand's 1841 paint-tube patent.

Replaced `data.js`, `credits.js`, `sources.js` and `tools/study/courses/<course>.json` for each course (intro, homeDescription, imagesNote, creditsIntro now mention historic plates; Oil vs Acrylic keeps `imagesNote: ""`). 19 images added, 18 removed (the replaced `ct-*`, `pm-canvas`, `pm-h-chemists`, `pm-oil`, `oa-h-oil` diagrams; none referenced elsewhere). Rebuilt: 66, 50, 38 pages; 30 pages changed in content (19 swapped slides, Color Theory's "Value and Temperature" overview, each course's start/credits/sources); the rest changed only the `index.js?v=` hash. `study.html`: the three technique card texts updated to the new homeDescription.

**Tested (headless Chromium, 1440 / 390 px):** all 30 changed pages plus `study.html` — no console errors or failed requests, every image loads, no horizontal scroll; all 19 swapped slides checked visually.

**Known limits (from the handoff):** Goethe 1809 circle from museum-digital:hessen (rights field Public Domain; portal shows a generic CC BY-NC-SA notice that appears to cover its text); *Temperamentenrose* is a scan from a 2006 exhibition catalogue via Wikimedia Commons (catalogue page number retouched out); scan blemishes retouched on four plates, no drawing content altered; two long Color Theory slides — Mixing Light vs. Mixing Paint (124 words) and Complementary (96). Bezold's solar spectrum on Light and the Spectrum is a thin strip and displays small.


-----

## Completed This Session (October 30 2026, afternoon) — Oil vs Acrylic course (deployed Oct 30 2026)

**Oil vs Acrylic** added at `/study/oil-vs-acrylic.html`, built by the art technique course builder (iCloud `School v2/Art Technique Course Builder/Oil vs Acrylic/Public Study Site/`, see `HANDOFF to Art Business Project.md` there). Technique course under `/study/`, concept pages labeled "Concept". 6 parts in 3 sections (Two Paints; Working with Each; Over Time); 38 pages (9 works, 6 parts, 23 other). Data: `study/oil-vs-acrylic/data.js`, `credits.js`, `sources.js`, `img/` (29 images: 20 original diagrams, 7 public-domain artworks, 2 of David's acrylics — *Early, Still* 2025 and *Umbrella, Reverie* 2024, credited "© David Nicholson"). Settings: `tools/study/courses/oil-vs-acrylic.json` (`introImg: oa-binders`). `study.html`: technique-tab card after Pigments and Materials ("course · 6 parts") + JSON-LD entry. Sitemap: 525 URLs.

**Changed from the handoff (David, Oct 30 2026):** the 7 public-domain artwork images were resized to max 1600 px, JPEG q85 (folder 9.4 MB → 4.6 MB; Ryder 1.7 MB → 0.64 MB). The course-wide images note ("Diagrams and the acrylic examples are David Nicholson's own work…") was removed — David: not needed, the credit on his images is enough. The iCloud copy still has the large images and the old note; the repo is now the source of truth for this course.

**Generator change:** `build-course.js` — `imagesNote: ""` now omits the start page's image-rights line (missing key still gives the public-domain default, which would be wrong for a course with copyrighted images). All eight courses rebuilt; the other seven unchanged.

**Rebuild list:** after any `guide.css`/`guide.js`/generator change, rebuild all eight courses: classical-myth, impressionism, color-theory, post-impressionism, fauvism-and-expressionism, romanticism, pigments-and-materials, oil-vs-acrylic.

**Tested (headless Chromium, 1440 / 390 px):** start page plus one page from each of the 6 parts, `study.html`, and *Early, Still* (image + "© David Nicholson" credit) — every image loads, no horizontal scroll, phone Prev/Next row outside `.app`; Open Time shows "minutes to a few hours".

**Known limits (from the handoff):** "colors dry slightly darker" (one paint maker) and the isolation coat (paint makers' recommendation) are labeled as brand claims; gels and modeling paste described only in general terms; fat over lean rests on Univ. of Delaware MITRA guides (National Gallery explains the wrinkling but not the term); acrylic drying "minutes to a few hours" because sources range; no lecture compares the two paints, acrylic facts from Getty, Tate and Smithsonian; Hockney, Lichtenstein, Louis, Frankenthaler and Olitski named only (copyrighted). Optional, not done: link from Pigments and Materials' "Oil" page to this course (and the earlier Color Theory → Pigments link).


-----

## Completed This Session (October 30 2026, later) — Pigments and Materials course; study.html tabs (deployed Oct 30 2026)

**Pigments and Materials** added at `/study/pigments-and-materials.html`, built by the art technique course builder (iCloud `School v2/Art Technique Course Builder/Pigments and Materials/Public Study Site/`, see `HANDOFF to Art Business Project.md` there). A technique course like Color Theory: lives under `/study/`, concept pages labeled "Concept". 5 parts (A Short History of Paint; Pigments by Color; Binders and Media; Supports and Grounds; How Paintings Change); 50 pages (19 works, 5 parts, 26 other). Data: `study/pigments-and-materials/data.js`, `credits.js`, `sources.js`, `img/` (42 images: 23 original diagrams, 19 artworks). Settings: `tools/study/courses/pigments-and-materials.json` (`basePath: /study`, `themeLabel: Concept`, `introImg: pm-binder`). No generator change; the other courses' HTML unchanged. Sitemap: 487 URLs. Not done: the handoff's optional step 5 (link from Color Theory's "Paint and Pigment" part to this course).

**study.html — two tabs (David, Oct 30 2026).** `technique` tab: color wheel ("tool"), Color Theory and Pigments and Materials ("course · N parts") in one left-aligned column of large cards (`.tl.tl-plain`, no rail); images shown whole on white (`object-fit: contain`), so the wheel icon has no grey panel and diagram labels aren't cropped. `art history` tab: the timeline, unchanged. Tabs are buttons (`.stabs`, ARIA tablist); a small inline script switches panels; `#art-history` opens the second tab; without JS both panels show. Lead line: "painting technique and art history study guides." `study/study.css` `?v=6` → `?v=7`. JSON-LD `hasPart` lists Pigments and Materials after Color Theory. To add a course: copy a `tl-item` into the right panel (technique: label "course · N parts"; art history: date label, in date order).

**Rebuild list:** after any `guide.css`/`guide.js`/generator change, rebuild all seven courses: classical-myth, impressionism, color-theory, post-impressionism, fauvism-and-expressionism, romanticism, pigments-and-materials.

**Tested (headless Chromium, 1440 / 390 px):** start page plus one page from each of the 5 parts, and `study.html` (both tabs, `#art-history` deep link, JS off) — every image loads, no horizontal scroll, phone Prev/Next row outside `.app`; inline script passes `node --check`; only console error is the deliberately blocked GA script.

**Known limits (from the handoff):** diagram pigment colors are screen approximations (each diagram says so); *Magdalen Reading* (van der Weyden) large file is from an aggregator, color unconfirmed against the National Gallery; Giotto *Madonna and Child* filed under Egg Tempera though the museum says only "tempera" (page never claims egg); Arlanza lion not confirmed true fresco (page stays general); a few news/student-blog sources listed because the notes cite them; Rembrandt, Titian, Van Gogh and van der Weyden each appear twice on different topics.


-----

## Completed This Session (October 30 2026) — Romanticism study section; study.html art-history timeline (deployed Oct 30 2026)

**Romanticism** added at `/study/art-history/romanticism.html`, built by the art-history course builder (iCloud `School v2/Art History Course Builder/Romanticism/Public Study Site/`, see `HANDOFF to Art Business Project.md` there). 64 works in 3 sections (Revolution and Nightmare; France; Landscape and the Sublime), 7 parts; 74 pages (64 works, 7 parts, 3 other). Data: `study/art-history/romanticism/data.js`, `data-m1.js`…`data-m7.js`, `credits.js`, `sources.js`, `img/` (64 JPEGs). Settings: `tools/study/courses/romanticism.json` (`introImg: gericault-raft-medusa`, `subjLabel: ""`). No generator change; rebuilding left the other courses' HTML unchanged. Sitemap: 437 URLs.

**study.html — art history as a vertical timeline (David chose option B of two mockups, Oct 30 2026).** The art-history grid is replaced by `.tl`: one left-aligned column in date order, a rail with a dot and a date label per course, large image cards (16:7 desktop, 4:3 phone). Styles at the end of `study/study.css`; link bumped `?v=5` → `?v=6` (only study.html uses study.css). Color cards unchanged. Dates: Classical Myth c. 575 bce–1903 (earliest/latest work dates in its data), Romanticism 1760s–1860s (course settings), Impressionism 1860s–1890s, Post-Impressionism 1880s–1900s, Fauvism 1905–1918 (the last three are estimates from the course intros and work dates; David may adjust). To add a course: copy a `tl-item` in date order, plus a JSON-LD `hasPart` entry.

**Rebuild list:** after any `guide.css`/`guide.js`/generator change, rebuild all six courses: classical-myth, impressionism, color-theory, post-impressionism, fauvism-and-expressionism, romanticism.

**Tested (headless Chromium, 1440 / 390 px):** start page plus one work page from each of the 7 parts, and `study.html` — every image loads, no horizontal scroll, no "The subject", phone Prev/Next row outside `.app`; the only console error is the deliberately blocked GA script (same on the live Fauvism page).

**Known limits (from the handoff):** #59 Durand *Kindred Spirits* low resolution (872 px, only free file); #18 Géricault *The Charging Chasseur* color not checked against the Louvre's image (swap if a better PD file appears); two photo credits (Rude relief — Jebulon CC0; Palace of Westminster — Terry Ott CC BY 2.0, credit required); provenance stated neutrally for #51 Friedrich *Wanderer* and #55 Dahl; three sources without links (two UK Parliament "Living Heritage" pages, NGA audio stop 701); #63 Church *Heart of the Andes* width 305.3 cm converted from the Met's inches.


-----

## Completed This Session (October 29 2026) — Fauvism and Early Expressionism study section; "The subject" heading removed from every course (deployed Oct 29 2026)

**Fauvism and Early Expressionism** added at `/study/art-history/fauvism-and-expressionism.html`, built by the art-history course builder (iCloud `School v2/Art History Course Builder/Fauvism and Early Expressionism/Public Study Site/`, see `HANDOFF to Art Business Project.md` there). 54 works in 4 sections (Paris; Dresden and Berlin; Munich; Vienna), 6 parts; 63 pages (54 works, 6 parts, 3 other). Data: `study/art-history/fauvism-and-expressionism/data.js`, `data-m1.js`…`data-m6.js`, `credits.js`, `sources.js`, `img/` (54 JPEGs, ~16 MB). Settings: `tools/study/courses/fauvism-and-expressionism.json` (`introImg: matisse-the-green-line`). The Wild Beasts part overview uses *Woman with a Hat* (David, Oct 29; the handoff had *The Green Line*, which already opens the course). `study.html`: fourth art-history card (*The Green Line*) and a JSON-LD `hasPart` entry; meta description rewritten (it still listed the retired color theory flashcards). Sitemap: 363 URLs.

**Generator change — no "The subject" heading (David, Oct 29 2026).** `tools/study/build-course.js`: `subjLabel` now defaults to none (`CFG.subjLabel == null ? '' : CFG.subjLabel`); a course can still set a label. The subject text stays, after the divider. Classical Myth, Impressionism, Post-Impressionism and Color Theory rebuilt; 194 pages changed and a script confirmed the removed heading is the only difference. `tools/study/SKILL-UPDATE-2026-10-27.md` and `tools/study/HANDOFF-classical-myth-v2.md` updated.

**Rebuild list:** after any `guide.css`/`guide.js`/generator change, rebuild all five courses: classical-myth, impressionism, color-theory, post-impressionism, fauvism-and-expressionism. (The `dna-kiosk-conventions` skill still lists only three — update it.)

**Tested (headless Chromium, 1440 / 390 px):** all 63 Fauvism pages plus one page from every other course and `study.html` — no console errors, no failed requests, every image loads (only the `#lbimg` lightbox placeholder has no src, by design), no page contains "The subject".

**Held — Nolde, *The Last Supper* (#18).** Not published: Nolde (d. 1956) enters EU public domain Jan 1 2027. A scheduled task on Jan 2 2027 checks SMK (KMS6202) / Wikimedia Commons for a free image. To add it, follow the handoff's "Held page" steps (files `data-hold-nolde.js`, `sources-hold-nolde.json` in the iCloud folder, not in the repo), rebuild, check, and get David's approval.

**Known limits (from the handoff):** low-resolution images (800–1182 px) on #1, #6, #9, #25, #26, #34, #54; hedged facts on #11, #12, #15, #31, #47; #54 has no published dimensions; #24 Beckmann *The Night* is an open restitution case, stated neutrally.
## Completed This Session (October 28 2026, evening) — Post-Impressionism study section (deployed Oct 28 2026)

**Post-Impressionism** added at `/study/art-history/post-impressionism.html`, built by the art-history course builder (iCloud `School v2/Art History Course Builder/Post-Impressionism/Public Study Site/`, see `HANDOFF to Art Business Project.md` there). 74 works in 3 sections (Order and Science; Color as Feeling; Dream, Decoration and the Wider World), 7 parts; 84 pages (74 works, 7 parts, 3 other). Data: `study/art-history/post-impressionism/data.js`, `data-m1.js`…`data-m7.js`, `credits.js`, `sources.js`, `img/` (74 JPEGs, ~24 MB). Settings: `tools/study/courses/post-impressionism.json` (`introImg: vangogh-starry-night`, `imagesNote` and `creditsIntro` worded for open licenses). No generator change; other courses' HTML untouched. `study.html`: third art-history card (*The Starry Night*, "from seurat and cézanne to van gogh, gauguin, the nabis and the symbolists in 74 works, across 7 parts") and a JSON-LD `hasPart` entry. Sitemap: 300 URLs.

**Rebuild list:** after any `guide.css`/`guide.js`/generator change, rebuild all four courses: classical-myth, impressionism, color-theory, post-impressionism. (The `dna-kiosk-conventions` skill still lists only three — update it.)

**Tested (headless Chromium, 1440 / 390 px, GA blocked):** all 84 pages plus `study.html` — inline scripts pass `node --check`, no missing local links or images, no console errors, no broken images (`#lbimg` lightbox placeholder has no src by design); document/body don't scroll on phones. Credits page shows the two open-license attributions exactly as in `credits.js`: Klimt *Pallas Athene* (CC BY 4.0, Wien Museum, "Gustav Klimt; Foto: TimTom") and Khnopff *I Lock My Door upon Myself* (CC BY-SA 4.0, Neue Pinakothek).

**Open:** from the content side, the Signac lecture (Wildenstein Plattner) shows a YouTube posted date of October 1, 2026 — possibly a re-upload date; cited as shown. Delete remote branch `post-impressionism-study` (merged).
## Completed This Session (October 28 2026, later) — phone fixes for every study page (deployed Oct 28 2026; David confirmed on iPhone)

**Prev/Next took several taps after scrolling on iPhone** (one tap before any scroll). The Oct 27 change (scroll inside `<body>` so Safari's toolbar can't shrink) had fixed the toolbar but left the Prev/Next bar `position:fixed` inside the scrolling `<body>`; after a scroll, Safari mis-registers taps on a fixed element inside a scrolled container. **Fix (run 40750171338):** at ≤900 px, `html` and `body` don't scroll at all; `.app` is the scroller; `study/guide.js` moves `.main > .bar` out of `.app` to sit under it as a plain row (`position:relative`, not fixed), and moves it back above 900 px. Toolbar still never shrinks. **Rule: on phones, never put a fixed or tappable bottom bar inside the scrolling element, and never let the document or `<body>` scroll on study pages.**

**Phone page menu** (`#jump`): each part's first page is now listed under the part name instead of "Overview" (run 40751219501). Desktop outline and bottom bar unchanged.

Cache: `guide.css` v5, `guide.js` v5 (`V` in `build-course.js`); all three courses rebuilt (cache strings only). Tested in Chromium with touch at 390 / 820 / 1440 px; David confirmed the tap fix and menu on his iPhone.
## Completed This Session (October 28 2026, afternoon) — Color Theory course (deployed Oct 28 2026)

**Color Theory** course at `/study/color-theory.html`, built by the art-technique course builder (iCloud `School v2/Art Technique Course Builder/Color Theory/Public Study Site/`, see `HANDOFF to Art Business Project.md` there). 8 parts in 3 sections (Foundations, Relationships, Color in painting); 66 pages: concept pages (original diagrams), four history pages, and example pages (public-domain or openly licensed paintings). Data: `study/color-theory/data.js`, `credits.js`, `sources.js`, `img/` (57 images, ~9 MB). Settings: `tools/study/courses/color-theory.json` (`basePath: /study`, `themeLabel: Concept`, `subjLabel: ""`, `imagesNote`, `introImg: ct-complementary`).

**Generator (`generator-changes.patch`, David approved):** optional settings `basePath`, `themeLabel`, `subjLabel`, `imagesNote`; theme slides accept `alt` and `label`; `study/guide.js` shows the theme label in outline and search; `guideJs` cache 3. Classical Myth and Impressionism rebuilt: HTML changed only cache strings; their `index.js` gained `"themeLabel":"Theme"`.

**Color wheel** moved to `study/color-wheel.html` (supplied page: flashcards tab, iframe and `ctShow` removed; links to the course). `color-theory.webmanifest`: `start_url` `/study/color-wheel.html`, description "An interactive color wheel by David Nicholson." Home-screen installs made earlier open the course until re-added. **Flashcards retired:** root and `study/` `color-theory-app.html` redirect to the course. `study.html` color group: wheel card → `/study/color-wheel.html`; course card (thumbnail `ct-complementary.jpg`); JSON-LD `hasPart` updated. Sitemap: 216 URLs.

**Tested (headless Chromium, 1440 / 390 px):** 216 study pages — no broken local links/images, JSON-LD parses, no label/bar repeats; course start, overview, concept, history, example pages and the wheel — no console errors, no 4xx, no horizontal scroll; outline and search show Concept/History; arrow keys; the three redirects land on the course.

**Open:** concept and history page URLs keep the generator's `theme-` prefix (e.g. `/study/color-theory/foundations/theme-newton-splits-white-light.html`) — published that way, so changing it now means new URLs. `study.html` meta description still mentions "color theory flashcards". Branches `mix-percentages` and `spectral-mix-toggle` edit the old wheel file — retarget to `study/color-wheel.html` before merging. Delete remote branch `course/color-theory` (superseded).
## Completed This Session (October 28 2026) — Impressionism study section (deployed Oct 28 2026, run 40690321923)

**Impressionism** added at `/study/art-history/impressionism.html`, built by the art-history course builder (iCloud `School v2/Art History Course Builder/Impressionism/Public Study Site/`, see `HANDOFF to Art Business Project.md` there). 60 works in 3 sections (Beginnings, Modern Life, Late Impressionism), 6 parts, 4 theme pages; 73 pages. Data: `study/art-history/impressionism/data.js`, `data-2.js`, `credits.js`, `sources.js`, `img/` (60 JPEGs, ~16 MB). Settings: `tools/study/courses/impressionism.json` (`introImg: monet-impression`). `study.html`: second art-history card (*Impression, Sunrise*, "from the paris salon and manet to monet’s water lilies in 60 works, across 6 parts") and a JSON-LD `hasPart` entry. Sitemap: 150 URLs.

**Generator change — no repeated titles on a page (David, Oct 28 2026).** In `tools/study/build-course.js`: work, theme and text pages show the **section** in the top label (`Theme · <section>` on themes); the bottom bar shows **only the part**; part overviews show "Overview" in the bar (the h1 is the part). BreadcrumbList JSON-LD unchanged. Classical Myth rebuilt with the same change (67 pages, label/bar lines only). `partLink` in the generator is now unused.

**Tested (headless Chromium, 1440 / 390 px):** all 144 study pages — no broken local links or images, no repeated label/bar text on work, theme and overview pages, inline script parses, no horizontal scroll, no console errors (GA blocked during tests). Live check after deploy: study page, Impressionism start page, a work page and an image return 200 with the new label/bar.

**Open:** Sources and Image credits pages still repeat "Sources" (top label and bar) in both courses — not in the approved change. From the content side: open the archived NGV essay link on the "Tools for Painting Outdoors" theme once; seven images are public domain but not museum-sourced (listed in iCloud `../Handoff - Impressionism.txt`).
## Completed This Session (October 27 2026) — Study: one layout, condensed Classical Myth (deployed Oct 27 2026)

**One layout for every study page.** `tools/study/build-course.js` now writes **one real, indexable page per slide** in the guide's look: outline rail at left (built by `study/guide.js` from the course index; part links stay in the static HTML), search bar and **Saved (n)** button on top, image left / notes right, Prev/Next bar under the slide (pinned to the bottom of the screen at ≤900 px, with Bookmark and the counter). No per-course viewer file any more; `tools/study/classical-myth-viewer.html` and `build-proto.js` are deleted.
- **Shared files, no page-by-page styling:** layout `study/guide.css`, behavior `study/guide.js`, colors/fonts `site-tokens.css`, bar `site-bar.js`, menu `site-chrome.js`. Generated pages carry no `<style>`, no `style=` and no color literals — **the generator throws if one does.** A token change in `site-tokens.css` reaches every page with no rebuild (tested). Bump the `V` cache numbers at the top of `build-course.js` after editing `guide.css`/`guide.js`, then regenerate. `study/study.css` now only serves `study.html`; `study/study.js` is deleted.
- **Per-course index** `study/art-history/<slug>/index.js` (generated; cache-busted by a content hash): outline, search text, thumbnails. Search is accent-insensitive, all words must match, title/artist hits first.
- **URLs:** course home `<slug>.html` = start page; part `<slug>/<section>/<part>.html`; work `<slug>/<section>/<work-title>.html`; theme/text slides `<section>/theme-<title>.html` / `note-<title>.html`; `<slug>/{sources,credits}.html`. The generator deletes any course sub-folder holding only `.html` before writing (keeps `img/`).
- **SEO per page:** unique title and description, canonical, OG/Twitter with the work's image, JSON-LD (`publisher`, never `author`): VisualArtwork + WebPage on works, LearningResource/CollectionPage on parts, BreadcrumbList everywhere; `rel=prev/next`; full text in the HTML with JavaScript off; GA.
- **Bookmarks:** "Saved (n)" on every page and width opens a panel (saved pages as links, remove ✕, "Saved in this browser only."); Bookmark/Bookmarked button with text on phones; "Continue where you left off" on the course home and at the top of the panel when the last page read isn't the current one (localStorage per course: `study:<slug>:saved` / `:last`). Never auto-redirects.
- **Greek key** is opt-in: settings `"greekKey": true` → `body.greek-key`; other courses get a plain rule.
- **Start page always has an image** (David, Oct 27 2026): settings `introImg` (a work key) is required; Classical Myth uses *The Return of Persephone*.
- **Settings file** (`tools/study/courses/<slug>.json`): `name`, `dataFiles`, `introImg` (required); optional `greekKey`, `intro`, `homeDescription`, `ldDescription`, `sourcesDescription`, `creditsIntro`, `creditsDescription`, `imgFrom`. Data files may use the old work format (`fn` + `sum`) or the artwork-first one (`lead`, `bul`, `subj`).
- **Progressive enhancement:** neighbors prefetched; cross-document View Transitions where supported.

**Classical Myth replaced by the condensed edition** at the same URL (David approved content and design Oct 27 2026). 60 works in 7 modules, facts from museum records (sources page lists them per work). Data: `study/art-history/classical-myth/data.js`, `data_m2..m6.js`, `credits.js`, `sources.js`. The 230+ old pages are gone; no redirects (David: live about a day, sitemap not yet resubmitted). Old version archived on branch `archive-classical-myth-full-2026-10-27`. `img/` still holds all 174 old images; only 60 are used (cleanup optional). Sitemap course block: 70 URLs (77 total). `study.html` card: Birth of Venus image, "60 paintings, sculptures, and vases, across 7 modules". Dark mode removed from `site-tokens.css`, study pages and `study.html` (David). **No dark mode anywhere on the site — decided Oct 27 2026; not a to-do.**

**Fix after deploy:** the Greek-key divider had collapsed to 0 px on desktop two-column slides (flex shrink); `guide.css` now sets `.rule{flex:none}`.

**Tested (headless Chromium, 1440 / 820 / 390 px, 77 checks):** search, outline highlight and hide, arrow keys, swipe, Prev/Next, bar pinned at bottom on phones (replaced Oct 28 2026: bar sits under the scrolling `.app`), jump menu, Bookmark → Saved from another page → open → reload → remove, Continue link, lightbox, site menu, every image on all 70 pages, no horizontal scroll, no console errors, no 4xx; all 688 data fields present on their pages; unique titles/descriptions; JSON-LD parses; every sitemap URL exists; a throwaway second course built with nothing Classical-Myth-specific (removed). Not tested: real Jost (blocked in sandbox).


-----

## Completed This Session (October 26 2026) — Study section (deployed Oct 26 2026, run 40387472373)

**Shared site pieces.** `site-tokens.css` holds the site's colors and fonts (light only since Oct 27 2026; dark mode dropped). `site-bar.js` + `site-bar.css` draw the top bar into an empty `<nav data-chrome-nav>` (study pages only for now; bar styles are scoped to that attribute so main pages are unaffected). `site-chrome.js` + `site-chrome.css`: menu and footer links.

**Shared menu and footer.** New `site-chrome.js` + `site-chrome.css`. The 11 public pages with the menu (index, gallery, originals, shipping, color theory, varied-readings, five art-fair pages) now load them instead of carrying their own copies (~750 lines removed). Menu/footer output tested identical to before except the intended change: "color theory" → "study", and the five art-fair footers gain the study link they were missing. shop.html untouched (legacy).

**Study section.** `study.html` landing (site look: Jost, lowercase) with color and art-history card groups. Color theory moved to `/study/` with redirect stubs at the old URLs; manifest `start_url` → `/study/color-theory.html`, `scope: "/"`; favicon paths made absolute; `#flashcards` opens the deck.

**Classical Myth in Art** (David's coursework study site, content final and fact-checked). Static pages generated by `tools/study/build-course.js` (settings in `tools/study/courses/classical-myth.json`) from the course data files (`study/art-history/classical-myth/data*.js`, `credits.js`), 174 images in `.../img/` (30 MB, all public domain / CC0, Wikimedia Commons). Output: the course home **is the one-page guide** (David's original viewer, `tools/study/classical-myth-viewer.html`, restyled to the site and wrapped in the site bar/menu/footer: search, outline rail on desktop / dropdown on phones, Prev/Next bottom right — pinned to the bottom of the screen on phones and portrait iPads — swipe, full-screen images, `#hN-M` slide links). Plus 16 part pages, 170 work pages and a credits page for Google, each with an "Open in the guide" button to its slide. History: the viewer was briefly dropped for separate pages only (deployed Oct 26 2026); David restored it the same day — the guide is the main experience, the separate pages are entry points. Every page: unique title, meta description from the summary, canonical, OG/Twitter tags with the work's image, alt text, schema.org JSON-LD (VisualArtwork / LearningResource + CollectionPage / BreadcrumbList), GA. Styled like the main site (Jost, site colors via `site-tokens.css`, light and dark mode); the one carry-over from the original guide is the Greek-key divider in clay, kept because it fits the subject (David). Study pages keep normal capitalization; the lowercase voice is for site chrome only. Shared styles/script: `study/study.css`, `study/study.js`. The generator also rewrites this course's block in `sitemap.xml` between its comment markers. Re-run it after any data edit: `node tools/study/build-course.js classical-myth` (the old `node tools/study/build-classical-myth.js` still works).

**Sources and paraphrase check (Oct 26 2026).** Every slide's text (1,726 fields) was checked against the course textbook (*Mythology Unbound*, Mellenthin & Shapiro, CC BY-NC-SA 4.0), all supplemental readings, handouts and lecture transcripts for shared 6+ word runs. No close paraphrase: the longest matches are stock phrases ("one of the seven wonders of the ancient world", "son of Zeus and Leto") and one handout's period/date chart (facts). Quotations are all public-domain translations (Evelyn-White 1914, Butler 1898/1900, Dryden 1697). Added a "Sources and further reading" slide before Image credits (data: `study/art-history/classical-myth/sources.js`) and a matching `sources.html` page for Google. Left out on purpose: lectures and the professor (public-mode rule), the two course videos, and Powell's *A Short Introduction to Classical Myth* (named in the syllabus but not among the course files; not used).

**URLs are `.html` files, not folders,** because CloudFront's default root object only applies at `/`; folder URLs would need a CloudFront Function on E2EJH38GWGPEPG (which also serves kiosk/admin). David chose no CloudFront change.

**Tested (headless Chromium, 1440 / 820 / 390 px):** every internal link, anchor and image path resolves (191 pages); no horizontal scroll; no JS errors; menu opens and marks "study" current; footer filled; full-screen image view opens/closes; credit links go to Commons in a new tab; search returns results that open the right page; card corners rounded at all widths; Prev/Next side by side at the bottom right on every screen size (David, Oct 26 2026 — no top pager), swipe and arrow keys turn the page; no week numbers or course codes; "Theme" label on every theme; no image twice in a row or more than twice on a page. Not tested here: real Google Fonts (blocked in the test sandbox) and live API-driven content on the old pages.

**Post-deploy checks (passed Oct 26 2026 on the live site):** `/study.html`, the menu on a phone on index and gallery, `/color-theory.html` redirects, `/study/color-theory.html#flashcards`, one work page and one part page on a phone, search on the course home, a credits link. Then resubmit the sitemap in Search Console.


-----

## Completed This Session (October 24 2026)

**expenses-jill-nicholson.html + `/admin/jill/*` Lambda routes** — see the HTML Files and Lambda sections. Tested headless against the real `index.mjs` handler with an in-memory DynamoDB (25 checks: auth isolation both directions, tour + onboarded flag, bank-CSV import with title line / quoted commas / money-in filter / category mapping / new category / duplicate re-import, receipt key, revenue, mileage math, recurring 3-month backfill, rename relabel, P&L CSV, session reload, 390px phone width, no page errors). **Not yet live until the AWS setup below is done.**

**One-time AWS setup (David):**
1. DynamoDB → create table `jill-expenses`, partition key `id` (String), on-demand, us-east-1.
2. IAM → `dna-kiosk-role` → add GetItem/PutItem/DeleteItem/Scan on `arn:aws:dynamodb:us-east-1:*:table/jill-expenses` (S3 `receipts/*` is already covered).
3. Lambda `dna-kiosk` → env vars `JILL_PASSWORD` (her password) and `JILL_TOKEN` (long random string, e.g. `openssl rand -hex 32`; must differ from `ADMIN_TOKEN`).
4. Open the page, sign in once to confirm, then send Jill the link + password.
## Completed This Session (October 22 2026)

**color-theory.html — color wheel: spectral.js mixing + mixer/readout UI** (commit `07b9a6f`, deployed)

- ✓ **spectral.js 3.0.0 is now the live mixing engine** (needles, White, Black) — chosen by David after a temporary A/B toggle; toggle removed before shipping. Known trade-offs accepted: Red+Blue reads grayish, complements don't fully neutralize. Wheel-position math kept as automatic fallback if the jsDelivr script fails. `Color-Wheel-App-Reference.md` updated with the history and the "don't revert without asking" note.
- ✓ **Mix chips show each color's real share** (e.g. 34 / 33 / 33) — the cascading ratio sliders hid the actual split.
- ✓ **Colored sliders** — tracks show the actual 0→100% color range, thumb shows current color; live during drag.
- ✓ **Readout: Chroma meter + Value 7 Tint** — for mixing Gamblin Radiant–style high-chroma tints (color + white at Munsell value 7).
- ✓ **Spectral corrections: split-primary shift + per-hue tinting strength** — Red+Blue now Violet (was Gray), Green+Violet now Blue (was Green); all 24 two-color pairs at 60°/120° name as the wheel's target. Complements still don't fully neutralize (Yellow+Violet → "Orange"). Details in `Color-Wheel-App-Reference.md`.
- ✓ **Measured-pigment engine replaced spectral.js** — 13 Kimera paints from PaintMixing (miciwan, data CC BY 4.0; credit line in the wheel footer — keep it). Built-in Kubelka-Munk mixer + display calibration; no CDN dependency. White uses measured white paint; **Black stays on the hand-tuned adaptive model** (measured black tested and rejected — Yellow+black went brown). Fitting scripts in `tools/pigment-fit/` (not deployed). David's rule: only use data that's certainly free to use.
- **Workflow note:** test builds are reviewed in chat as files, not pushed as GitHub branches. Two experiment branches from this session (`spectral-mix-toggle`, `mix-percentages`) couldn't be deleted from the session — delete them on GitHub.


-----

## Completed This Session (October 11 2026)

**Gallery print sales now come out of gallery stock, not main print stock**

David logged a gallery sale and asked which inventory it reduced. It was main print stock (`dna-paintings.stock`) — wrong: a print sold at the gallery was on consignment there, so it should leave `dna-gallery-stock`. Before this, no sale path wrote to gallery stock at all; it only changed through the +/− buttons in the Gallery Stock view.

- ✓ **`index.mjs` — `adminAddSale` + new `reduceGalleryStock()`** — with `decrementStock: true`, a `large`/`small` sale on `channel: 'gallery'` takes one off the gallery record (`{paintingId}__{Gallery_Name}`, `stockLg`/`stockSm`) and returns `galleryStock: {galleryName, reduced, record}`. Main stock is not touched. No record, or zero of that size → the sale is still logged, nothing is reduced, `reduced: false`. **Done as Scan + conditional `PutCommand` (`#f = :cur`, re-read and retry up to 3×), not `UpdateCommand`, on purpose:** Scan and PutItem are what the gallery-stock routes already use, and the role's UpdateItem/GetItem permission on `dna-gallery-stock` isn't documented — an `UpdateCommand` could have deployed fine and then failed on access. If the stock write fails for any other reason the response carries `error: true` and the admin says to fix the count by hand, rather than reporting it as "none on record". `galleryName` defaults to `DEFAULT_GALLERY` ('Phoenix Gallery') so an older cached admin that doesn't send it still lands on gallery stock. Other channels and originals are unchanged.
- ✓ **`admin.html` — Sell window Log sale (`sellLog`)** — gallery print sales send `galleryName`, no longer subtract from the on-screen main stock, and the status line reads e.g. `Logged Wayside (small) — Phoenix Gallery small stock now 1` (or says the gallery had none on record and nothing was changed).
- ✓ **`admin.html` — sale modal (`saveSale`, row + Log Sale)** — gallery print sales now send `decrementStock` + `galleryName` and skip the painting PUT (so they also no longer clear `priceOverride`). If the gallery had none on record, an alert says so after the sale is logged.
- ✓ **`admin.html` — moving a sale to another painting** — each side uses the stock its channel sells from: a gallery sale gives the old painting's gallery count back (+1, `gsBump()` via `PUT /admin/gallery-stock`) and takes one from the new painting's gallery count (Lambda, on the re-created sale). Non-gallery moves are unchanged.
- ✓ **New helpers (admin.html, after `gsAdjust`)** — `saleGalleryName()`, `gsApplySaleResult()` (merges the returned record into `gsData`, re-renders the Gallery Stock view if it's open), `gsSaleNote()`, `gsBump()`.
- ✓ **Admin SW cache bumped to `dna-admin-v91`.**
- **Tested:** `node --check` on `index.mjs` and both inline scripts; the real `adminAddSale` run against a local DynamoDB emulator (dynalite) for gallery small / large / zero-stock / no-record / fair / original / no-flag / three simultaneous sales against two in stock / stock table unreachable; `admin.html` driven in headless Chromium against a mocked API for the Sell window (gallery, fair), the sale modal (gallery, gallery at zero, fair, stock-write failure) and a gallery-sale move. **Not yet run against live DynamoDB** — first real gallery sale after deploy is the confirmation.
- **Not corrected by this change:** the gallery sale David logged on October 11 before the fix (main stock is one low and Phoenix Gallery one high for that print) — fix by hand in Inventory and Gallery Stock.

**Known limits:** gallery print sales logged before October 11 2026 came out of main stock, so moving one of those to another painting now shifts gallery counts instead of main. Editing a sale's source in place (e.g. fair → gallery) and deleting a sale still adjust no stock in either pool (unchanged). The Sell window's "Prints in stock" line and picker rows still show main stock when Source is Gallery.

**Noticed, not changed:** sale ids are `'s' + Date.now()`, so two `adminAddSale` calls landing in the same millisecond would share an id and the second would overwrite the first. Only showed up in the simultaneous-sales test; one person logging sales by hand can't hit it.


-----

## Completed This Session (October 3 2026)

- ✓ **`gallery.html` — true-scale wall.** The masonry grid is replaced by a wall per year where every painting shows at its real relative size, largest in the centre on wide screens and leading on phones. Year headings moved to the right with a rule. See the gallery.html section for the as-built detail. Reverses the June 1 "gallery stays a pure image wall" layout only in arrangement — still no titles or prices on the wall. Tested headless at 1280, 1680, 820, 1024 and 390 wide with all 51 prints: no overlaps, no horizontal overflow, print card opens from a click, desktop → phone resize re-hangs; also with every Width / Height missing (fallback).
- ✓ **`index.mjs` — `/products` returns `width` and `height`.** `buildProductList()` now reads the Square `Width` and `Height` custom attributes (it previously stopped at `Original Available`). Additive; `/feed`, `/hero`, kiosk.html and generate-prints.js ignore the new fields.
- ✓ **Square dimensions corrected (via the Square connector):** Alley, Western Auto 30 × 30 → 16 × 20; Commuter blank → 30 × 30; Fast Eddy 33 × 37 → 37 × 33 (width and height were swapped). All 51 prints now have Width and Height, and each agrees with its live image's proportions within about 2.5%. **Admin keeps its own width / height in `dna-paintings`, so these three were not changed there.**
- ✓ **`gallery.html` print card — original's size on the link.** The link at the bottom of the card now reads `18 × 24" original available →` (width × height from `/products`); with no Width / Height in Square it falls back to `original available →`. Still shown only when `originalAvail && !atGallery`. Built by a new `renderOriginalRow(p)`, called from `openDetail()` **and `slideNav()`** — before this the row was only set on open, so arrowing or swiping to another print kept the first painting's link (a sold print could show "original available"). The link's `onclick` is set as an attribute because `renderAddButton()` re-creates the row from its `outerHTML`. Tested headless on desktop and phone: available, sold, at-gallery, no-dimensions, after choosing a size, and a full next-arrow walk of all 53 products with no mismatches.
- **Found, not changed:** the share buttons (Pinterest / Facebook) have the same staleness — `slideNav()` doesn't rebuild `#share-row`, so after arrowing to another print they still share the first-opened one.
- **Considered and rejected this session:** captions under each print (title + dimensions, then "original and prints available"); looser borderless masonry; big-and-small mosaic; uneven staggered columns; centerpiece ring (sold-first centerpiece rule was chosen, then dropped in favour of largest-in-centre once sizes were true-scale).
- **Noticed, not changed:** Fast Eddy's `ecom_seo_data.page_description` in Square describes a different painting ("three pedestrians walking a trail… original oil painting").
## Completed This Session (October 2 2026)

- ✓ **`originals.html` — paintings at a gallery are hidden.** `loadOriginals()` now filters `!p.atGallery` on the `/originals` response (same rule booth.html already used), so the list, size dropdown counts, year nav, and lightbox all exclude consigned pieces. Reverses the June 9 note "originals.html behavior unchanged (still shows them)". No Lambda change, no service worker involved. Live data at time of change: 47 originals, 5 tagged at gallery (Junction, KS Wind Farm No. 1, Sunflower No. 1, Sunflower No. 2, Waverly Church) → 42 shown.
- ✓ **`gallery.html` modal — "original available →" hidden for at-gallery paintings.** `/products` now returns `atGallery: true/false` per product (new `loadAtGalleryMatcher()` in `index.mjs`: one `dna-paintings` scan run in parallel with the Square calls, matched by squareId or normalized title — same rule as `/originals`). Only `getProducts` uses it; `/feed` and `/hero` are unchanged. The scan is wrapped in try/catch, so a DynamoDB failure can't take down the storefront — the link just shows as before. gallery.html shows the link only when `p.originalAvail && !p.atGallery`. `originalAvail` itself is unchanged (still the raw Square toggle), so admin/dashboard numbers are unaffected.
- ✓ **Site menu on every public page.** A three-line menu icon (since Oct 31 2026 the Mondrian-inspired "I1" icon; menu regrouped the same day with "color wheel" above "study" — see those sessions) at the left of the top bar (icon only, no "menu" word — David's choice, October 2 2026; the button carries `aria-label="menu"`) opens a panel: home, prints, available originals — divider — color theory, shipping & returns, guest book, contact. Current page highlighted. Left-anchored dropdown on desktop, full-width sheet ≤600px, scrim + Esc to close. **The same CSS/HTML/JS block is inlined in 11 files** (index, gallery, originals, shipping, color-theory, varied-readings, and the five art-fair pages) — search `SITE MENU`; a menu change means editing all 11. Not added to legacy shop.html, kiosk, booth, admin. Guest book item calls the page's `openGB()` when it exists, otherwise goes to `/#guest-book`; contact uses the split-string mailto. Footer links unchanged. The "prints / originals" tab row was prototyped and rejected (menu only).
- ✓ **`index.html` hero, past-year collapse; `generate-prints.js` pool; `gallery.html` size boxes** — see the index.html, gallery.html and generate-prints.js sections above for the as-built detail.
- **Prototypes (Claude artifacts, David's account):** "Outlined Hero Homepage" and "Gallery Menu and Tabs" — the design references for this batch.
- **How to hide/show an original:** admin → Inventory → expand row → At Gallery = Phoenix Gallery (or — to bring it back). Do not turn off `Original Available` in Square for a consigned piece — that makes it count as sold on the dashboard and blocks price tags.
## Completed This Session (September 30 2026, evening)

- ✓ **`originals.html` — size dropdown.** One left-aligned "size" `<select>` under the page intro; options generated from live `/originals` data (`sizeOf(p)` = smaller × larger side, so 22 × 28 and 28 × 22 are one entry), sorted small → large by area, each with a count; "all sizes" default. List, year sidebar/pills, and lightbox all run off a filtered `shown` array (`buildNav` now clears and rebuilds). Empty result shows "No originals in that size right now." Tested headless against the 41-painting data set: 13 options, 22 × 28 → 12 rows, no errors.
- ✓ **`gallery.html` — cart kept until payment confirmed.** `checkout()` no longer clears `dna_cart` before redirecting to Square; the existing `?success=1` handler is the only place it clears. Added a `pageshow` (bfcache) handler that resets the checkout button so a Back from Square doesn't leave it stuck on "one moment…". Headless round trip: old file → cart 0 after Back; new file → cart 1 after Back, 0 after `?success=1`. Known edge: a buyer who pays and closes the tab before the redirect keeps a stale cart on that browser (auto-log work can clear it properly).
- ✓ **`index.html` — Instagram easter egg (homepage only, David's choice).** Hovering the nav "follow on instagram" pill for 1.5s reveals a dark tooltip (right-anchored under the pill, text left-aligned): "This button is here because one time someone scanned a business card and they were upset that it *only* went to my website and they didn't see [instagram glyph]". Pure CSS (`transition-delay: 1.5s` on hover-in, 0 on hover-out); gated by `@media (hover: hover) and (pointer: fine)`, so it never appears on phones/tablets (no hover there). Tooltip is `aria-hidden` so the link's accessible name stays "follow on instagram".

- ✓ **Online sales auto-log (`index.mjs`) — server-side sweep.** First built as a browser-side confirm (gallery saved the order ID and called a new public `/checkout/complete` on the `?success=1` return, retrying on later visits). **Replaced the same evening** after David's review: (1) a buyer whose confirm failed isn't coming back, so their browser can't be the safety net; (2) a new public path depends on API Gateway routing we couldn't verify. Now the Lambda itself asks Square for paid online orders whenever admin loads (and monthly) — see "Online sale sync" under Lambda endpoints. No new route, no AWS change, no gallery.html involvement. **Ship-to state is stored as `shipState`, not `state`** — `state` means the fair's state on fair sales and drives admin's KS/MO filters and edit-modal select. Sales tax isn't stored on online rows (Square collects $0 — see Online sales tax). Tested: real handler run against faked Square/DynamoDB — admin load logged only the paid online order (3 rows incl. qty 2, stock −1/−2), skipped unpaid / fair-POS / Missouri-location / canceled orders; reload and scheduled run added nothing; a Square search error still returned admin 200. Square check: no online orders (open or completed) since Sept 21, so `ONLINE_LOG_SINCE` = Sept 22 misses nothing.
- ✓ **Expenses & Mileage lists: date range + search replace the year filter.** Each list has its own Search box (Expenses: description + category; Mileage: purpose + notes) and From–To dates (inline mono style, same as Inventory's "Sold between"); From defaults to Jan 1 of the current year, To open (`populateExpYearFilter()` sets the defaults, `inDateRange()` filters). The old `exp-year-filter` select is gone — it also couldn't be reached from the Mileage subtab. Admin SW → `dna-admin-v90`.
- ✓ **Advertising reminder now on the Expenses tab too** (top of tab, same banner as Reports; `renderAdvReminder()` fills every `.adv-reminder`). **Mileage: single current rate, saved per entry** (see Mileage features). `index.mjs` `adminAddMileage`/`adminUpdateMileage` keep `rate`. Admin SW → `dna-admin-v89`.
- ✓ **Admin "new online sale" alert (`admin.html`).** Green-bordered banner under the top bar, on every tab: "New online sale logged" (or "N new online sales logged"), a line saying they're in the Sales Log and out of stock with the pre-shipping total, and one row per sale: date · title · size · price · ships to {state}. **Got it** stores the newest `syncedAt` in `localStorage` `dna-online-seen`; the banner reappears only for rows synced after that. Per device — phone and desktop each show it once. Driven by `syncedAt` on synced rows (manual online sales have none, so they never trigger it). Tested headless: shows on first load, gone after Got it and reload, returns only for a newly synced sale. Admin SW → **`dna-admin-v85`**.
- ✓ **Sync hardening (same evening):** marker row per order (see Lambda "Online sale sync") so a deleted/edited synced sale is never re-logged; refunded orders skipped; `adminUpdateSale` keeps `shipState`/`syncedAt`. Tested: delete 2 synced rows → reload → not re-logged, stock untouched; edit price → `shipState`/`syncedAt` kept.
- ✓ **Admin Settings panel + Reports rework (`admin.html`, `index.mjs`).** See "Settings panel" and "Reports tab" under admin.html. New Lambda: `GET/PUT /admin/print-prices`, `irsRates` in config. Removed the Inventory rate bar (rate chip + $/sq in + print cost inputs) and every scattered ↓ CSV button (Inventory Stock/Sales, Gallery Stock, Expenses, Mileage, Revenue by State, Estimated Tax). Tested headless: Reports order, Taxes Collected range math, all 5 reports download with correct date filtering, only one CSV button remains, Settings margin + hover tip, Square warning shown and **no PUT until "Yes, update Square"**, IRS rate saved to config. Lambda price update tested only against fakes — **first real use: change one size, confirm in Square Dashboard.** Admin SW → `dna-admin-v86`.
- ✓ **Report picker moved to the top of Reports, opens a per-report form modal; Inventory "⋯" button renamed "Tools ▾"** (contents unchanged: Checklist, Take inventory, Price list, Price tags — "Tools" chosen over "Menu"/"Actions" because it names what's inside and "Menu" reads as main navigation on a phone). Tested headless: picker first in tab, all 5 reports download from the form, bad date range blocked, picker resets after each run, Tools opens/closes. Follow-up: picker right-aligned (David's request — where he looks for it), report-form dates use the standard modal `.field` style, Taxes Collected dates match the Inventory/chart inline date pickers. Admin SW → `dna-admin-v88`.
- **Lesson:** don't make a customer's browser responsible for recording the business's own data — anything the customer can abandon mid-flow will eventually go unrecorded. Pull from the source of truth (Square) on our side instead.
- ✓ **Gallery cart re-priced on load.** `refreshCartFromCatalog()` runs after `/products` loads: updates each stored line's price/title/size name/image from the live catalog and drops lines whose print or variation no longer exists (toast: "a print in your cart is no longer available").

**Auto-log groundwork (Square checks, read-only)**

- Every payment link Square returns already carries its `order_id` at creation time (confirmed via `listPaymentLinks` — e.g. link `75FWESBMK7CY47JY` → order `cFhfbe5…`). The Lambda `/checkout` already has it (`related_resources.orders[0]`, saved to `dna-orders`) but doesn't return it to the page.
- Square staff (developer forums, 2024) say production appends `orderId` to the redirect URL; not verified on our live flow.
- ~~**Recommended design:**~~ *(superseded — built, then replaced by the server-side sweep above)* return `order_id` from `/checkout`, store it in `localStorage` as pending before redirect, and on `?success=1` POST it to a new public endpoint that verifies COMPLETED and logs sales + decrements stock (idempotent on order ID). Doesn't depend on Square's redirect params. A webhook (`payment.updated`/`order.updated`) would also catch buyers who close the tab before the redirect — optional second layer.
- Webhook subscriptions couldn't be read from the Square connector (missing `DEVELOPER_APPLICATION_WEBHOOKS_READ` scope). Check in the Developer Dashboard if going the webhook route.


-----

## Completed This Session (September 29 2026)

**admin.html — unified Sale window: log / cart → Square Tap to Pay → auto-logged sales + stock**

Goal: stop the two-step fair routine (charge in the Square app, log prints in admin later). Square only processes the card; admin owns tax math, the sales log, and stock. **One `+ Sale` button** (topbar) opens the Sale window (`openSellModal()`), which now covers everything the old quick-sale modal did — originals, gallery sales (with your %), and a custom date. The old modal (`openQuickSaleModal()`) is no longer linked from the UI; its code is left in place (edit-sale still uses the same modal via `openEditSaleModal`).

- ✓ **`+ Sale` button** — shows cart count (`+ Sale · 2`). Opens the Sale window: search + image grid of Square prints → tap a painting → **Large $40 / Small $25** (prices from Square variations) → Source (Art fair / Online) and State (KS / MO, fair only) prefilled from defaults, changeable per sale.
- ✓ **Originals, gallery, date, and per-sale overrides (after first real test)** — the grid lists every inventory painting (`db.paintings`, minus market items and `Unknown`), with images from the catalog endpoint (which now also returns originals-only Square items, `variations: []`). Options per painting: Large / Small (if Square has print variations) and **Original** (price = `retail(p)`, i.e. `priceOverride` or rounded sq-in price; flags "original sold"). Source dropdown: Art fair / Online / **Gallery**; State shows for fair; **Your % of sale** shows for gallery (net = price × %). **Date** field (defaults today) applies to Log sale; checkout sales use the Square payment date. **Sales tax %** field under the cart starts at the default and can be changed for the current cart (`sessionStorage` `dna-sell-rate`, reset when the cart empties). Gallery sales are Log sale only (Add to cart / Checkout blocked — the gallery collects payment).
- ✓ **Sale window painting picker is a lookup list** — the square thumbnail grid (tiles overlapped on iPhone Safari; `aspect-ratio` on buttons didn't hold) was replaced by a scrollable list: 44px thumbnail, title, print stock per row; selected row highlighted. Decision (David): no collected-tax reporting in admin — tax owed is computed from revenue at filing. A Sales Tax expense category was added then removed at David's request.
- ✓ **Selling defaults** now include Gallery as a source and a **Gallery %** default.
- ✓ **Checkout line format** — `[ref, 'f'|'o', state, priceCents, 'p'|'o']`: kind `p` = print (ref = Square variation ID), kind `o` = original (ref = `dna-paintings` id, price required, no stock decrement). Lambda fetches original rows with `GetCommand`. **Original checkout path has not been run against real Square yet.**
- ✓ **Adjustable price** — picking Large/Small prefills a Price field from Square; edit it before Log sale / Add to cart. Adjusted cart lines show the list price struck through. The adjusted cents travel in the checkout `state` (`[variationId, channel, state, priceCents]`); Lambda uses them for the sale price and tax split and still requires Square's charged total to equal those prices + tax.
- ✓ **Three actions** — **Log sale** (logs just that print now, no charge, pre-tax Square price, decrements stock server-side via `decrementStock: true`); **Add to cart**; **Checkout** (adds the current pick if complete, then sends the whole cart to Square). Cart shows lines with × remove, **Clear cart**, subtotal + tax + total.
- ✓ **Cart storage** — `sessionStorage` (`dna-sell-cart`): survives iOS app switches/reloads, clears when the window/tab is closed.
- ✓ **Selling defaults card (Reports tab, top)** — Source, State, Sales tax % (per device, `localStorage` `dna-sell-defaults`). Also shows tax collected through Sell checkout this month by state (sum of `sale.tax`).
- ✓ **Tax** — admin computes it (Square is told `clear_default_fees: true`, so it adds none). Formula `Math.round(sub × rateMilli / 100000)` lives in both `sellTaxCents()` (admin.html) and `regTaxCents()` (index.mjs) — **keep them identical** or payment verification fails. Square's own reports show $0 tax for these charges; the admin `tax` field is the record. Set the fair city's rate before each fair (Kansas is destination-based).
- ✓ **Square POS API (iOS web)** — `square-commerce-v1://payment/create`, callback `https://davidnicholsonart.com/admin.html`, note lists prints, `state` carries the compact cart. Card only.
- ✓ **Return flow** — `sellHandleReturn()` runs on page load **before the PIN gate**, POSTs to the public `/admin/register/complete`, and shows a banner above the gate (z-index 9000). If already logged in, it re-fetches paintings. Failed log → **Retry** (idempotent). Canceled payment keeps the cart.
- ✓ **Lambda** — `registerCatalog`, `registerComplete`, `regSizeOf`, `regTaxCents`, `regPaintingIndex`; `UpdateCommand` import; `adminAddSale` opt-in atomic stock decrement; `adminUpdateSale` preserves `tax`/`squareTxn`. Routes are under `/admin/register/*` (existing CloudFront `/admin/*` behavior) and matched **before** the auth gate.
- ✓ **Admin SW cache bumped to `dna-admin-v84`** (v74 build, v75 adjustable price, v76 single Sale button, v77 cart-clear fix + login scroll reset, v78 originals/gallery/date/tax override, v79 Sales Tax category (reverted), v80 lookup-list picker, v81 new admin icons, v82 Add to cart next to the painting title, v83 Add to cart moved under the size picker + price, above Source, v84 silent cart keep on cancel).
- ✓ **Cart cleared after Safari returns (fix after first real test)** — iOS returns from Square into Safari, not the home-screen app, so the app's cart survived a successful charge. Checkout now sends a random `cartId` in `state` (stored on each sale row as `cartId`) and remembers it in `sessionStorage` (`dna-sell-pending`). When the app regains focus it calls the public `GET /admin/register/status?cart=ID` (scans `dna-sales` for that `cartId`): logged → clears the cart with a banner; not logged → keeps the cart silently (v84: the earlier Keep/Clear prompt was removed — canceling in Square should need no action). Square always opens the callback URL, in Safari, even on cancel; iOS can't route it back into the home-screen app, so on cancel the Safari tab just says to switch back.
- ✓ **Login scroll reset** — after PIN entry the input is blurred and the page scrolled to top so the mobile tab menu is visible on open (iOS left a keyboard scroll offset). Unverified on device.
- ✓ **Doc fix** — PWA-mode note corrected (home-screen launch no longer hides tabs).
- ✗ **register.html** — built earlier this session as a standalone page, then replaced by the admin Sell window before deploy. Never shipped.

**Manual steps (David):**
1. Square Developer Dashboard → the production application → **Point of Sale API** → **Web** section (not iOS — bundle IDs / URL schemes are for native apps) → Web Callback URL `https://davidnicholsonart.com/admin.html` (exact). Copy the **Application ID** (`sq0idp-…`). ✓ Done and verified with a real charge 2026-09-29.
2. Lambda `dna-kiosk` → env var `SQUARE_APP_ID` = that Application ID.
3. Square token needs `ORDERS_READ` and `ITEMS_READ` (a personal access token has them).
4. iPhone: Square POS app ≥ 6.0 with Tap to Pay enabled.
5. First real test: check out one small print, confirm the Sales Log row (with tax) + stock decrement, then refund in Square and delete the row in admin.

**Known limits:** Square cash payments return no order ID, so Checkout is card-only (log cash with Log sale or + Sale). Paintings not matched to a Square item can't be picked in Sell (use + Sale). Moving a Sell-checkout sale to another painting in the edit modal drops its `tax`/`squareTxn` (the move re-creates the row).

**Existing bug noticed, not changed:** quick sale's stock decrement PUTs the painting with a fixed field list that omits `priceOverride` (and `squareId`, which is backfilled on next load) — `adminUpdatePainting` rewrites the record, so a quick-sale print sale silently clears that painting's price override. The Sell window avoids this via the server-side atomic decrement.


-----

## Findings This Session (September 30 2026) — no code shipped

Discussion/audit session. Nothing was changed in the repo or in Square (read-only checks only). All open work is in **Pending → Next session** below.

**Online sales tax — current behavior (verified against real orders)**

- Nexus: **Kansas only** (David). The Missouri location + 4.22% tax exist for in-person MO fair sales under a temporary permit.
- `checkout()` in `index.mjs` creates a Square Payment Link with `location_id: SQUARE_LOC` (= `LYVD3ZGR3X4KE`, Roeland Park KS), line items by `catalog_object_id` only, and sets no tax or fee options.
- **Every completed online (payment-link, `source: headless`) shipment order checked has `total_tax_money: 0`**, even though the Kansas 9.35% tax is attached to that location. Orders checked 2026-09-30: Rantoul IL (2026-09-21, $25 + $8 shipping, $0 tax), **Prairie Village KS (2026-09-12, $40 + $8 shipping, $0 tax)**, Atlanta GA (2026-05-22, $35 + $8, $0 tax), plus three March 2026 test orders ($0 tax).
- So: out-of-state buyers are correctly charged nothing; **Kansas-destination buyers are also charged nothing, and David owes that tax out of pocket.** The voice-session assumption that payment links charge every buyer 9.35% was wrong — the orders show no tax at all.
- Why this can't be fixed in the Lambda: the buyer's address is entered on Square's hosted checkout page, after the link (and any tax) is already fixed. Nothing on davidnicholsonart.com ever sees the address before payment.
- Reported in the voice session but **not re-verified**: Square's docs say payment links don't support manually applied online taxes on shipping orders, and destination-based tax is a Square Online feature, not a Checkout API / payment link feature. Re-check before relying on it.
- Current decision: leave online payment links untaxed; remit Kansas tax on Kansas-destination online orders manually. Revisit if Square adds destination-based tax to payment links.
- Shipping: Square adds a flat $8 "Flat Rate Shipping, USPS First Class Mail" service charge (non-taxable) on the hosted page — it's not in our Lambda.

**Gallery checkout — issues found (carried over from the admin Sale-window work)**

1. `gallery.html` `checkout()` empties `dna_cart` **before** redirecting to Square. A customer who backs out of Square's page returns to an empty cart. Admin had the same class of bug and fixed it by clearing only on confirmed completion.
2. Online sales never reach `dna-sales` and never decrement stock — `/checkout` only writes `dna-orders`. `?success=1` is unverified (anyone loading that URL clears their cart and sees "order placed").
3. The cart stores each line's price in localStorage for display; Square charges the catalog price (correct), but a stale stored price can show a different total than what's charged.

**Originals page — scope decided**

- The chip/filter/"fits a space" mockup was rejected as too many controls. Wanted: **one dropdown of sizes; pick a size → list shows only paintings of that size.**
- Live `/originals` data (41 paintings, fetched 2026-09-30) has **13 distinct sizes**, not the 5 standard + 1 oddball David expected — see the to-do for the list.

-----

## Completed This Session (September 19 2026)

**Print production cost tracking + steering doc staleness audit**

- ✓ **`printCostSmall` ($5) / `printCostLarge` ($12) config fields** — new fields on the `__config__` DynamoDB record, alongside `rate`. `adminGetConfig`/`adminGetPaintings` return them (defaulting 5/12 if unset); `adminUpdateConfig` (`index.mjs`) now does a read-merge-write instead of a blind `PutCommand` overwrite, so updating the rate alone no longer risks wiping the print-cost fields (or vice versa).
- ✓ **Rate bar UI (admin.html)** — added **Small print cost** / **Large print cost** `$` inputs next to the existing Price/sq in field; same debounced-autosave pattern (`setPrintCost(size, val)` → `saveRatesDebounced()` → `saveRates()` now sends all three fields together).
- ✓ **Inventory filter revenue readout** — `updateFilterRevenue()` now renders a small stacked stat block instead of one line: **Total revenue** (all filtered sale types) always shown, plus **Print sales** / **Print cost** / **Print profit** rows (print revenue only, `printCostFor(sale)`: `printCostLarge`/`printCostSmall`/`0` for large/small/original, and print revenue − print cost) whenever the filtered set contains any print sales. **Originals are excluded from the Print sales/cost/profit rows by design** — David's instruction: cost applies to prints only, not originals; they still count toward Total revenue.
- ✓ **Sales CSV export** — added `Print Cost` and `Net Profit` columns per row.
- ✓ **Admin SW cache bumped to `dna-admin-v70`** (v69 then v70 across two rounds this session — the readout was reworked from a single line into a stacked stat block partway through).
- ✓ **Steering doc audit** — the "Five-tab layout" section had drifted badly out of date (last touched well before several since-shipped changes). Corrected to reflect the actual current **four tabs** (Expenses & Mileage, Inventory, Booth Planner, Reports [renamed from Dashboard]); documented that Prints, Sales Log, and Gallery Stock are no longer separate tabs — all three were absorbed into Inventory as filter modes / a view toggle over past sessions, and this doc never caught up. Also corrected the "dual rate adjuster (standard + large ≥30")" claim — `rateLarge` was removed end-to-end in an earlier session (per-painting `priceOverride` replaced its use case) but the doc still described the old two-rate UI.
- ✓ **Cost basis (David's own materials pricing, not app-derived):** Canon PRO-310 on Hahnemühle German Etching 310gsm — small = 5×7 printed 2-up on 8.5×11 sheets, large = 9×12 printed on 11×17 sheets; plus a 25-count show-kit box of mats/backing/bags per finished size (8×10 kit box $90 incl. upgraded backing, 12×16 kit box $150 incl. upgraded backing, each divided per unit). Landed to $5.00/small print, $12.00/large print.


-----

## Completed This Session (September 6 2026)

**admin.html — inventory filters + flat icon pass**

- ✓ **"0 large" / "0 small" filter chips** — appear alongside Sold/Unsold when Prints mode is active (`typeFilter==='prints'`); filter to `stock.large===0` / `stock.small===0`; reset when switching type filters; combinable with all existing filters.
- ✓ **All emoji/3D icons replaced with flat inline SVGs** — new `ICON_EXPAND`, `ICON_SHARE`, `ICON_CHEVRON`, `ICON_FILE` constants near the top of the main `<script>` block (currentColor-based, so callers set color via CSS). Replaced: 📎 (receipt view → expand icon, `var(--accent-ink)` blue), ⬆️ (lightbox Share → share-nodes icon, left white on the dark overlay — navy would nearly vanish there), 📄 (PDF message → file outline icon, also white on dark overlay).
- ✓ **Inventory row expand indicator redesigned** — went through two iterations before landing: first a maximize/minimize icon pair (swapped on open state), then per feedback that pattern read as unintuitive, replaced with a rotating chevron (`ICON_CHEVRON`, rotates 90° open) — the conventional accordion pattern, closest match to the original behavior of the `▶` glyph it replaced.
- ✓ **Gallery Stock tab now sorts stocked prints to the top** — two-tier sort (any stock at that gallery first, by title; zero-stock below, by title, still dimmed) instead of pure alphabetical.
- ✓ **Admin SW cache key bumped to `dna-admin-v41`** — required since admin.html changed.

**booth.html — Shuffle and Align buttons**

- ✓ **Align button** — re-packs each wall's *existing* pieces into a top-aligned grid (`packWallGrid()`): fills left-to-right with a 4" gap (`GRID_GAP_IN` constant), wraps to a new row (4" gap) when a piece won't fit, row height = tallest piece in that row. Doesn't reassign walls, just tidies. Confirmed working after one round of live testing; gap is a single easy-to-tune constant if 4" reads wrong on an actual wall (David: "may have to look into again with testing").
- ✓ **Shuffle button** — pools every currently-placed piece across all walls, Fisher-Yates shuffles them, redistributes round-robin across walls (skipping a wall if the piece is wider than it), then runs the same `packWallGrid()` on each wall so the result never overlaps. Chosen over pure-random-position placement per David's preference (spread out, no overlaps, since the tool already has overlap-flagging elsewhere but that's not what he wanted here).
- ✓ **Design note for future reference** — hamburger icon was considered and rejected for the row-expand indicator (see admin.html above) because it's conventionally "open a nav menu," not "expand this row" — worth remembering if it comes up again elsewhere in the site.


-----

## Completed This Session (August 31 2026)

**Color wheel: retired the iframe architecture entirely (mobile bug chain)**

Started as a request to fix mobile scrolling on the color wheel tool
inside `color-theory.html`'s "Wheel" tab, and escalated through a chain of
narrower fixes before the actual root cause (the iframe itself) was
addressed:

- ✓ **3/6/12/24 hue-count toggle added** — `HUES3`/`HUES6` pulled from
  `HUES12` at indices [0,4,8] (primaries) and [0,2,4,6,8,10]
  (primaries+secondaries), same pattern as the existing `HUES24`. Default
  changed to 6.
- ✓ **Naming/mixing bug fixed** — at reduced hue counts (3/6), mixed
  results were being colored *and* named against only that reduced set,
  so e.g. Red+Yellow read as "Yellow" instead of Orange (no "Orange" in a
  3-name vocabulary). Fixed by separating concerns: the dial's hue count
  now only controls what you can pick as an ingredient; the actual blend
  color and its name are always computed against the full 24-hue wheel
  (`NAME_HUES`/`NAME_STEP` constants, independent of the display
  `wheelSize`). Verified Red+Yellow→Orange, Yellow+Blue→Green,
  Red+Blue→Violet.
- ✓ **iframe resize feedback loop found and fixed** — the "fit iframe to
  content" script and the child's own `body{min-height:100dvh}` fed each
  other: parent sets iframe height → child's rendered height changes
  (because it's pinned to a % of the iframe's own current height) →
  `ResizeObserver` (watching exactly that) fires → parent sets a new
  height → repeat, surfacing as "Uncaught Script error" spam in the
  console, far more than the handful of edits leading up to it would
  suggest.
- ✓ **iOS double-tap bug found (root cause, not patched)** — resizing an
  `<iframe>` element's own box is a known WebKit quirk that can eat the
  next tap inside it; since this app resizes on nearly every interaction
  (adding a mix color, expanding a relationship), that turned into
  needing to double-tap almost everything, most visibly "+ Mix."
- ✓ **Root cause identified: the iframe architecture itself.** Each fix
  above solved one symptom and re-triggered another (fixing the resize
  loop broke exact-fit sizing again; fixing sizing needed the iframe to
  resize, which re-triggered the tap-eating bug). The three goals — box
  exactly fits content, only the page scrolls, taps never need repeating
  — turned out to structurally conflict as long as a same-origin iframe
  plus JS-measured resizing was in the loop.
- ✓ **Fix: retired `/color-wheel-app.html` as a standalone page and
  iframe target entirely; inlined the wheel directly into
  `color-theory.html`.** No more cross-document height measuring, no
  `ResizeObserver`, no double-scroll, no iframe-resize tap bug — it's now
  plain page content, sized and scrolled the same as everything else on
  the page. Two things made this safe:
  - `header`/`main`/`footer` (and their bare-tag CSS rules) renamed to
    `.wheel-header`/`.wheel-main`/`.wheel-footer`, since `color-theory.html`
    already has its own real `<main>`/`<footer>` with their own bare-tag
    rules that would otherwise collide directly.
  - The wheel's own `:root` CSS variables rescoped to `.wheel-app`
    instead of global, and its entire `<script>` wrapped in one IIFE, so
    none of its ~70 top-level functions/consts (the `$` helper included)
    leak onto `window` and risk colliding with `color-theory.html`'s own
    script.
- ✓ **`Color-Wheel-App-Reference.md` and this doc updated** to point at
  the new location (inline in `color-theory.html`) instead of the retired
  standalone file.

**Lesson for next time:** when a same-origin-iframe embed starts
generating a chain of mobile-only bugs that each fix seems to re-trigger
another one of, stop patching symptoms and ask whether the iframe itself
is structurally necessary. Here it wasn't — it existed only to avoid a
CSS selector collision, which a rename fixes in a few minutes and
permanently removes the whole bug category.


-----

## Completed This Session (July 26 2026)

**Color theory study deck — new public page**

- ✓ **`color-theory.html`** (new) — site-chrome wrapper page: fixed nav with back-link + instagram + cart badge, lowercase intro, bordered deck panel, full-bleed site footer. GA + favicons + OG tags included.
- ✓ **`color-theory-app.html`** (new) — the deck itself (~175 cards), embedded via iframe, `noindex`. Rethemed from its original warm/Space-Grotesk look to the live site tokens (white bg, `--ink #2b3640`, `--accent #2f4f75`, Jost). Swatch colors deliberately left literal.
- ✓ **Footer nav — “color theory” link added** to `index.html`, `gallery.html`, `originals.html`, `shipping.html`, `varied-readings.html`, and the new page itself. Inserted before “contact” on each. Note the footers are NOT identical: `originals.html` uses `onclick="contact()"` (not the split-string mailto), and `shipping.html` has no self-link, so the anchor line differs per file.
- ✓ **`sitemap.xml`** — added `color-theory.html` (priority 0.5, monthly). The app file is intentionally omitted (noindex).
- ✓ **Steering doc palette correction** — the “Key Principles” entry still prescribed the retired warm theme (`--bg #f8f6f3`, `--accent #e07030` orange, `--ink2 #5e6b78` / `--ink3 #64707c`). The live site has been white / `#2b3640` ink / `#2f4f75` steel-blue accent for some time. Principle rewritten with the current tokens + measured AA ratios (ink 12.3:1, ink2 6.05:1, ink3 4.76:1, accent 8.41:1 on white) and an explicit note that the orange palette in the April/June 2026 session logs is historical. Verified identical tokens across all five public pages before rewriting.

- ✓ **Card ordering fixed (caught by David)** — the deck opened with four near-identical red/green cards, all Complementary. Two causes: builders looped hue-outer/treatment-inner so all six value treatments of one hue pair clustered; and the deck was dealt in generation order, so the first 20 cards shared one answer and the quiz was guessable by position. Fixed by making builders treatment-major (hue varies fastest) and dealing shuffled by default with a local repair pass (`spread()`). See the `color-theory.html` section for why the "largest group first" greedy was rejected.

**Iframe rationale:** the deck app uses generic element selectors (`header`, `main`, `button`, `footer`); inlining it into a site page would collide with site CSS. The iframe seals it off, which is why the two-file split exists.

**Bug worth remembering (cost two rounds):** the deck's swatch fronts rendered as name labels with no color. Cause was a height chain — the card sized via CSS `aspect-ratio` with absolutely-positioned faces, and an inner wrapper (`.fade`) had no height, so `height:100%` on the swatches resolved to zero and the color blocks collapsed. Fix: explicit card height, `height:100%` on the wrapper, and paint the color as the swatch's own `background` rather than a child block. Same class of bug bit the Albers “grounds” sample square (percentage height inside a flex parent) — also given an explicit height. **General lesson:** percentage heights need an unbroken chain of resolved heights; when a colored box vanishes, walk the ancestor chain before suspecting the color values.


-----

## Completed This Session (July 10 2026)

**Instagram/Meta ad campaign — planned and ready to launch**

Strategy session (no code changes). Decision: keep the full-time job, grow the art business as a long-game side track, and start driving online demand with a small paid test. Consulting/SaaS side-business ideas were explored and deliberately shelved — not to-dos.

**Campaign structure (Meta Ads Manager):**

- One campaign → one ad set ($25/week budget, Conversions objective) → **five ads, one print image each**. Meta auto-shifts budget to whichever ad converts — this answers "which print should I promote" with data instead of guessing. Not a carousel (carousel hides per-print performance).
- Targeting: broad art/illustration/painting/design interests, ages 18–60, US (+ anywhere with prior sales)
- Each ad links to gallery.html — ideally the specific print via `/prints/{slug}.html` or `?view=` deep link
- Run 4 weeks minimum before judging; check daily the first week only
- Same copy pool pasted into all five ads (Ads Manager allows up to 5 primary texts + 5 headlines per ad and mix-and-matches); the image is the only variable being tested

**Ad creative — five prints, chosen from sales-log analysis (CSV export, July 2026):**

1. **KS Wind Farm No. 2** — top print seller (4 sales), repeat gallery seller
2. **KS Wind Farm No. 1** — one of only two prints ever sold *online* (full $60) — proven online converter
3. **For the Next Hour** — the other online sale, plus a fair sale
4. **U.S. 50 East** — 2 large fair sales at full price
5. **Commuter** — sold prints *and* the original (Utility Pastel and Alley Western Auto share this pattern — good alternates)

Key data insight: sales are breadth-driven — on a fair day David sells ~10 *different* prints, one each, not multiples of one. So limited editions were rejected as a strategy; the print-everything catalog approach stays. The bottleneck is overall demand/discovery, hence advertising.

**Final ad copy (lowercase brand voice, "regionalist pop" positioning mixed with plain-language options so the data shows which converts):**

Primary text options:
1. "wind farms, highways, and quiet streets — the midwest, painted in oil. prints from $35."
2. "the places you drive past every day. worth a longer look. prints from $35."
3. "regionalist pop — the midwest in bright, saturated oil. wind farms, highways, quiet streets. prints from $35."
4. "grant wood meets pop color. paintings of the everyday midwest. prints from $35."
5. "a utility pole at 6am can be beautiful. prints from $35."

Headlines: "the midwest, painted" · "regionalist pop" · "prints from $35" · "art of ordinary places"

Description (rarely shown on IG placements): "painted in oil. printed to last."

**Where copy goes in Ads Manager:** Primary text = caption above the image (hook must land in first ~125 chars); Headline = bold line next to the Shop Now button; Description = small gray text (mostly Facebook-only).

**Follow-ups:**

- Log ad spend under the **Advertising** expense category (dashboard reminder banner already nags monthly)
- After 4 weeks: pull per-ad results, keep winners, note whether the "regionalist pop" copy or plain copy converts better
- New to-do added to Pending: **admin panel mobile/UX overhaul** (exporting the sales CSV on iPad was painful — admin has outgrown its five-tab single-page layout)


-----

## Completed This Session (June 26 2026)

**Market-item support + gallery-stock auth fix**

Goal: sell small originals at first market via a manual Square line item, track them in the Sales Log only — keep them out of Inventory, Prints, Gallery Stock, and the public/kiosk feeds.

- ✓ **`marketItem` flag (admin.html)** — paintings with `marketItem: true` are filtered out of the Inventory tab, Prints tab, Gallery Stock (render + CSV), dashboard stock/count math (`renderCards` now builds a `realPaintings` list excluding them), inventory CSV export, and price-tag printing. They still appear in the Sales Log (which iterates all paintings) and in the sale-modal painting picker (so a market sale can be logged against them).
- ✓ **`manual_sale` placeholder record (`dna-paintings`)** — single record, `id: manual_sale`, `marketItem: true` (Boolean), `title` "Small Original (Market)". All market small-original sales attach to it as `dna-sales` children. **Title MUST be type String (S)** — a String Set (SS) breaks every `.localeCompare` render. No `stock` field needed (code is now guarded).
- ✓ **`Market Item` Square custom attribute (`index.mjs`)** — `getAttr('Market Item') === true` now read into `squareData.marketItem`; the auto-create loop skips Square items flagged true, so "Large Print" / "Small Print" quick-charge line items no longer get auto-created into `dna-paintings`. (Existing Large/Small Print records must be deleted manually once; they won't return.)
- ✓ **Defensive guards (admin.html)** — every `p.stock.large/small` → `p.stock?.…`; every `p.sales.forEach/filter` → `(p.sales||[])`; title sorts → `(a.title||'')`. A malformed/market record can no longer crash a render.
- ✓ **Gallery-stock auth bug fixed (admin.html)** — `loadGalleryStock` and `gsAdjust` were using raw `fetch('/admin/gallery-stock')` (relative path, **no token**) instead of the `api()` helper. This 401'd once the relative-path routing stopped working, blanking the Gallery Stock tab. Now routed through `api('GET'/'PUT', '/gallery-stock')` — `API_BASE` already ends in `/admin`, so the path is `/gallery-stock` (NOT `/admin/gallery-stock`, which would double the prefix). Authenticated and consistent with all other calls.
- ✓ **Admin SW cache key** — bumped to `dna-admin-v30`.

**Debug note:** symptoms (empty inventory, zeroed gallery stock, dead sale button, missing dashboard revenue) were all downstream of unguarded `.stock`/`.title` access on the market record plus the unauthenticated gallery-stock fetch. The "missing total revenue" was a red herring — the dashboard has no single Total Revenue card by design (revenue is split into fair/online/gallery cards). Root cause of the final breakage: `title` added in DynamoDB as a String Set instead of a String.

**Manual steps (David):** create `Market Item` boolean custom attribute in Square + set true on Large Print and Small Print; delete the existing Large Print / Small Print records from `dna-paintings`.


-----

## Completed This Session (June 11 2026)

**Maintainability review + security fixes**

- ✓ **Server-side admin auth enforced (`index.mjs`)** — `checkAdminAuth()` now actually validates the token (was `return true`). Accepts `?token=` or `X-Admin-Token` header, compares to `ADMIN_TOKEN` env var with `crypto.timingSafeEqual`. All `/admin/*` routes 401 without a valid token.
- ✓ **PIN moved out of public HTML (`index.mjs` + `admin.html`)** — new public endpoint `POST /admin/verify-password` checks the submitted PIN against new Lambda env var `PASSWORD` (timing-safe) and returns `{verified:true, token:ADMIN_TOKEN}`. admin.html no longer contains `PASSWORD` or `ADMIN_TOKEN` constants; on login it fetches the token and keeps it in a JS variable (`sessionToken`) for the page session. Auto-submit at 6 digits preserved; in-flight guard prevents double-submit; 401 on any API call logs out with “Session expired.”
- ✓ **Logout clears the token** — closing/reloading the page requires the PIN again (token lives only in memory, not storage).
- ✓ **Admin SW cache key** — bumped to `dna-admin-v26`.
- ✓ **shop.html marked LEGACY** — noindex/nofollow meta, source-comment header (“do not add features here; update gallery.html”), visible archived-banner linking to gallery.html, removed from sitemap.xml. Kept for old links.
- ✓ **Secrets scrubbed from this doc** — Square production token, admin token, and PIN values removed; doc now points to Lambda env vars. NOTE: old values remain in git history — rotating the Square token is recommended (reminder set).

**AWS step required (manual):** add Lambda env var `PASSWORD` to `dna-kiosk` before deploying — see below.


-----

## Completed This Session (June 10 2026)

**Kiosk taken off the Square storefront**

- ✓ kiosk.html QR code, tap-to-open, and email-link now build `davidnicholsonart.com/gallery.html?view={id}` via a new `pieceUrl(p)` helper, instead of the Square `p.url`. Opens the exact scanned piece on the own domain with the site cart + Square payment-link checkout. Chosen over the `prints/{slug}.html` page (which only redirects to the same `?view=` target) to avoid coupling the kiosk to build-time slug-dedup. If Square ever changes terms on the hosted storefront, the booth flow is unaffected.

**SMS / toll-free retired — replaced by QR + email** (details under “SMS — retired” above)

- ✓ Removed the dead SMS “Text” button + phone input from kiosk.html; `sendLink()` is now email-only.
- ✓ Lambda `index.mjs`: removed SNS import, client, `sendSMS`, and the `sms` branch in `/send-link`.
- ✓ Toll-free `+18444767251` released; `AmazonSNSFullAccess` detached from `dna-kiosk-role`.

**Booth planner — wall size toggles (shipped)**

- ✓ New **Walls** button opens a panel: per-wall width steppers + one shared height stepper (1-ft steps; width 4–20 ft, height 6–10 ft). Resizing rescales the scene live and clamps placed pieces back onto shrunken walls. “Reset to 10·7·10” restores defaults.
- ✓ Wall dimensions now persist per layout. Save format bumped to `{v:2, dims:[{w,h}], pieces:[[...]]}`; `parseLayout()`/`applyLayout()` load it and stay backward-compatible with legacy array-only saves (which open at the default 10·7·10 × 8). `wallName(w)` renders live dims in tags/readout; `totalWin()` is now a function so scale recomputes on resize. Removed dead `safeParseWalls`.

**Recurring expenses — shipped (`index.mjs` + `admin.html`)**

- ✓ No new table: recurring definitions live in `dna-expenses` as `type:'recurring'` (alongside `expense`/`mileage`). Fields: `category, desc, amount, dayOfMonth (1–28, clamped), startMonth (YYYY-MM), active, lastRun`.
- ✓ Endpoints: `GET/POST /admin/recurring`, `PUT/DELETE /admin/recurring/{id}`, `POST /admin/recurring/run`. Recurring defs are also included in the `/admin/expenses` payload (`{ expenses, mileage, recurring }`).
- ✓ `generateAllRecurring()` brings every active def current: one expense per month from each def’s `startMonth` through the current month, dated with the def’s `dayOfMonth`. Idempotent via a per-month existence check (`recurringId` + month) — re-running, backfilling, and the cron never duplicate. Generated rows are normal `type:'expense'` records tagged `recurringId` + `auto:true`, fully editable and included in the CSV export.
- ✓ Admin UI: **Recurring** section in the Expenses & Mileage tab (add/edit modal: category, amount, day-of-month, start month, active; inline On/Off toggle; single **↺ Generate expenses** button). Dashboard gains a **Recurring / month** card listing active items + monthly total.
- ✓ EventBridge **Scheduler** schedule `dna-recurring-expenses`: `cron(0 6 1 * ? *)` America/Chicago → Lambda `dna-kiosk`, constant input `{"task":"recurring"}`. Handler detects `event.task === 'recurring'` at the top and runs the generator. No new Lambda IAM (DynamoDB already covered); Scheduler’s auto-created role grants invoke. The cron is only a monthly wake-up — start months and day-of-month are handled in code, so the cron date matches nothing by design.
- ✓ Design note: dropped an initial January-only “Backfill year” button in favor of per-item `startMonth` + one “Generate expenses” that fills each item from its own start.

**Advertising category + reminder (`admin.html`)**

- ✓ New **Advertising** expense category (teal `cat-advertising` badge) added to the filter, expense modal, recurring modal, and `CAT_CLASS`. No Lambda change — category is a free-text stored string.
- ✓ Dashboard reminder banner: shows “No Advertising expense logged for {Month Year} yet” whenever the current month has no Advertising expense; the **Add advertising expense** button opens the modal pre-set to Advertising. Current-month only (no nagging about past months); clears automatically once an entry exists (manual or recurring).

**Deploy footgun found: stale `index.js`**

- ✓ The repo tracks both `index.js` (old, pre-SNS-cleanup) and `index.mjs` (current). The workflow deploys **only** `index.mjs` (`zip lambda.zip index.mjs`). Editing `index.js` does nothing — this caused a session where `startMonth` wouldn’t save (new frontend, stale Lambda). **TODO: `git rm index.js`** to remove the footgun. Always edit `index.mjs`.


-----

## Completed This Session (June 9 2026)

**Booth Planner (`booth.html`) — complete build**

New standalone page for pre-fair layout planning. Noindex, linked from admin topbar (Booth Planner button, left of + Sale). No PWA/SW dependency — unregisters any active SW on load so admin/kiosk SWs don’t interfere.

- ✓ **Three-wall layout** — Left 10×8, Center 7×8, Right 10×8 ft, shown to scale in browser. Walls sized correctly to match real panel height (8 ft) rather than booth footprint (10 ft).
- ✓ **Live catalog from `/originals`** — painting list with thumbnails, real Square dimensions. Phoenix Gallery paintings excluded via `atGallery` field added to `getOriginals` response (DynamoDB scan of `dna-paintings` cross-referenced by squareId + normalized title).
- ✓ **title reserved word fix** — DynamoDB `ProjectionExpression` aliases `title` as `#t` in ExpressionAttributeNames; previously threw a ValidationException silently killing `/originals`.
- ✓ **Drag & tap placement** — tap to arm a painting (gold highlight), tap wall to place; or drag from palette directly onto wall. Placed pieces drag to reposition; tap ✕ to remove. Touch scroll fixed: palette items use `touch-action: pan-y` + `pointercancel` handler so vertical list scroll works without accidentally picking up paintings.
- ✓ **Coverage readout** — per-wall coverage %, sparse/balanced/crowded verdict, overlap detection (red outline).
- ✓ **Server-side layout storage** — new DynamoDB table `dna-booth-layouts` (PK: `id`, fields: `title`, `wallsJson`, `updatedAt`). Lambda routes: `GET/PUT/DELETE /booth-layout`, `GET /booth-layouts`.
- ✓ **CloudFront behaviors** — `/booth-layout*` and `/booth-layouts*` added to E2EJH38GWGPEPG pointing to API Gateway. **Critical:** booth.html calls `davidnicholsonart.com/booth-layout` (same-origin via CloudFront), not the raw API Gateway URL. This avoids CORS preflight failures — admin.html always used same-origin calls so PUT CORS had never been tested on this Lambda.
- ✓ **Named multi-layout save/load** — Save button prompts for a name, saves to DynamoDB, URL gains `?id=UUID`. “Open saved” fetches all layouts from server (`GET /booth-layouts`) so any device sees the full list without needing a URL. Layout select dropdown in toolbar for quick switching.
- ✓ **Server delete** — `DELETE /booth-layout?id=X` removes from DynamoDB; × in Open saved panel calls it.
- ✓ **SW unregister** — booth.html detects any active SW (admin or kiosk), unregisters all, and auto-reloads so the page runs SW-free. Prevents admin-sw and kiosk SW from intercepting API calls.
- ✓ **Admin SW v22** — `/booth-layout` path added to passthrough list; kiosk SW fixed to handle all API methods (not just GET).
- ✓ **IAM** — `dna-kiosk-role` inline policy `booth-layouts-access`: GetItem, PutItem, DeleteItem, Scan on `dna-booth-layouts` table.
- ✓ **Prints tab simplified** — removed the four color-coded tier sections (Out of Stock red, Low Stock yellow, etc.). Prints now render as one sortable flat table; only controls are the two checkboxes (0 large / 0 small). Tier grouping was redundant once the stock columns are visible.
- ✓ **atGallery in `/originals`** — Lambda now scans `dna-paintings` in parallel, builds a gallery set by squareId + normalized title, tags each painting `atGallery: true` if matched. Booth planner filters these out; originals.html behavior unchanged (still shows them).
- ✓ **Shuffle / Align (September 2026)** — see "Completed This Session (September 6 2026)" below.
## Completed This Session (June 1 2026)

**Hero image performance — daily-rotating build-time pool**

- ✓ **Root cause** — homepage hero painted only after two serial uncached round trips: `loadHero()` → raw API Gateway `/hero` (never CDN-cached, cold-start-prone, re-fetched the entire Square catalog to pick one painting) → then set `img.src` → second hop to `/image?id=`. Image was also only appended on `onload`, so no progressive paint and the preload scanner never saw it.
- ✓ **`generate-prints.js`** — now also writes `hero-pool.js` to repo root at build time: `window.__HERO_POOL__ = [{img,title}]` for 2025–26 prints (falls back to all prints with images). Picked up by the existing `*.js` S3 sync; regenerated every deploy.
- ✓ **`index.html`** — loads `hero-pool.js`, picks one painting **client-side, rotating daily** (`Math.floor(Date.now()/86400000) % pool.length`), inserts the `<img>` immediately (progressive paint) with `fetchpriority="high"` / `decoding="async"`, reserves a square box to avoid layout shift, and `preconnect`s to davidnicholsonart.com. Old live `/hero` fetch kept as fallback if the pool file is missing. No Lambda change. Net: the only hot-path request is the (CloudFront-cached) image; because everyone gets the same painting on a given day it stays cache-warm.

**SMS opt-in language** — see “SMS — retired” (June 10 2026); toll-free verification flagged opt-in wording, compliant one-time/transactional language drafted.

**Public site styling pass (fair-season, first-time visitors)**

- ✓ **AA contrast (site-wide tokens)** — secondary grays were failing WCAG AA on the `#f8f6f3` bg (`--ink2 #7a8a99` = 3.3:1, `--ink3 #9aa0a8` = 2.4:1). Darkened to **`--ink2 #5e6b78`** (5.06:1) and **`--ink3 #64707c`** (4.69:1) in both `index.html` and `gallery.html`. In gallery modal/cart, the `#a8a39d` micro-labels (size/share/optional/giclée note, 2.2:1 on the `#f5f2ed` sheet) bumped to `#6b6560` (5.1:1).
- ✓ **index.html — container** — kept the original **left-anchored** layout (`margin: 0`, desktop `padding: 0 40px 60px 10%`) per David’s preference; centering was tried (`margin: 0 auto`) and reverted. Added a mobile breakpoint (`@media max-width:600px → padding: 0 20px 60px`) to fix the phone squeeze, which was the real issue.
- ✓ **index.html — primary CTA = Instagram** — under the title, “follow on instagram” is now the filled orange primary, “view gallery” the outline secondary (with arrow). Rationale: business-card scans already land people on the site, so the face-up button adds value by giving a one-tap follow. Hero image still links to gallery. Old `.follow-btn` class renamed `.cta-secondary`.
- ✓ **index.html — staggered load reveal** — repurposed the unused `sk` keyframe into a `reveal` fade-up; staggered across title→about→future→represented→past; gated behind `prefers-reduced-motion`; no-base-opacity so content never gets stuck hidden if animation doesn’t run.
- ✓ **gallery.html — type unified to Jost** — was DM Sans + Playfair Display; switched font link + `--font` token to Jost and retired the `--serif` token (cart/guestbook/product titles now Jost). Homepage and gallery now read as one brand.
- ✓ **gallery.html — staggered reveal** — same `reveal` keyframe applied per year-section as it renders (`revealIdx`, capped at ~0.4s), reduced-motion guarded.
- ✓ **Decision: gallery stays a pure image wall** — no card titles/prices/buttons added (David’s call).
- ✓ **gallery.html — image load resilience** — card images were firing ~40 simultaneous `/image?id=` requests; on a cold cache the proxy (CloudFront → Lambda → Square) throttled and ~1/3 failed, rendering blank with no recovery (refresh “fixed” it by warming the cache). Added `loading="lazy"` + `decoding="async"` to spread the requests, and an `onerror` retry (up to 3×, backoff, cache-busting `retry=N` param) so transient blanks self-heal without a manual refresh. Not caused by the styling pass.

**Files touched:** `index.html`, `generate-prints.js`, `gallery.html` (+ new generated `hero-pool.js`).


-----

## Completed This Session (April 14 2026)

- ✓ **Admin inventory Original column** — now driven by Square `Original Available` attribute; green “sold” badge when false/unset, blank when true; filter chip updated to match
- ✓ **Dashboard Originals Sold/In Stock** — both now use Square `originalAvail` data instead of DynamoDB sales records
- ✓ **`originalAvail` in Lambda `/products`** — `buildProductList` reads Square `Original Available` custom attribute and includes `originalAvail: true/false` on every product
- ✓ **`originalAvail` in Lambda `adminGetPaintings`** — fetches Square catalog in parallel, merges `originalAvail` onto each painting by normalized title match
- ✓ **Gallery modal “original available →” link** — appears below share buttons when `p.originalAvail` is true; links to originals.html; right-aligned orange text with arrow
- ✓ **originals.html renamed “Available Originals”** — title, h1, OG/Twitter tags updated; subtitle is plain text (no link)
- ✓ **originals.html contact link** — “contact” mailto link with painting title as subject and title/medium+dims/price as body, stacked one per line
- ✓ **originals.html click behavior** — thumbnail click opens lightbox; contact click opens mailto; row click does nothing; row no longer shows pointer or hover highlight
- ✓ **originals.html nav** — back arrow links to gallery.html and reads “prints”; instagram button reads “follow on instagram”
- ✓ **originals.html footer** — added “david nicholson” link to index.html
- ✓ **gallery.html footer** — added “available originals” link to originals.html before shipping & returns
- ✓ **Receipt upload feedback** — save button disables and shows “Uploading…” during S3 PUT; zone shows ⏳/✓/✗; PUT response checked for errors
- ✓ **S3 sync receipt bug fixed** — `--exclude "receipts/*"` added to deploy.yml before `--delete`; previous deploys were wiping all uploaded receipts
- ✓ **DynamoDB title corrections** — all 6 painting titles corrected via admin UI
- ✓ **admin-sw.js cache** — bump to `dna-admin-v4` after pushing admin.html changes this session
## Completed This Session (May 22 2026)

- ✓ **Prints tab — show all paintings** — removed filter that required stock > 0 or a print sale; all paintings now appear in the Prints tab regardless of stock (the point is to show what needs to be printed)
- ✓ **🏷 Tags button moved to Inventory tab** — removed from topbar; now sits in the Inventory tab header alongside ↓ CSV and + Add Painting; topbar now only has + Sale and sign out
- ✓ **Sales Log tab** — new fifth tab; filterable table of all sales with date range (from/to), channel (all/art fair/online/gallery), and state (all/KS/MO) filters; summary bar shows sale count, total revenue, and net; CSV export; covers art fair debrief, monthly KS sales tax reporting, and year-end taxes
- ✓ **Art fair state field** — sale modal shows KS/MO state dropdown when channel is “Art fair”; state saved with sale record; shown inline in inventory expand row (e.g. “Art fair · KS”); edit modal restores state correctly
- ✓ **Lambda — state field in sales** — `adminAddSale` and `adminUpdateSale` now destructure and persist `state` field to DynamoDB `dna-sales`
- ✓ **Square auto-sync confirmed** — new paintings added in Square automatically appear in admin Inventory on next load (Lambda `adminGetPaintings` auto-creates DynamoDB records by title match); no sync button needed; Prints tab shows them once they exist in inventory
- ✓ **Admin SW cache key** — bump to `dna-admin-v6` after deploying this session’s admin.html
## Completed This Session (May 21 2026)

- ✓ **index.html — Varied Readings moved to past** — removed from future section; added 2026 year header in past with “varied readings at phoenix gallery” / lawrence, ks; same link (/varied-readings.html), no arrow
- ✓ **index.html — Crossroads Night Market added** — july 3rd, 4th & 5th, kansas city, mo; link to kccrossroads.org/night-market/; future section now ascending: OP art fair → Crossroads
- ✓ **index.html — Phoenix Gallery represented link updated** — now points to /collections/david-nicholson page
- ✓ **SNS carrier registration submitted** — form completed (use case: transactional notifications); was sitting incomplete since March 19; check back in ~1 week
- ✓ **List cleanup** — removed: admin token auth, www→apex redirect, print wall configurator, color picker, art fair mode enhancements, DynamoDB migration, CloudFront Pro (already done); mileage bug confirmed resolved
## Completed This Session (May 9 2026)

- ✓ **Dual pricing** — second “Large (≥30”) / sq in” rate field in inventory rate bar; if either dimension ≥ 30, `effectiveRate(p)` uses `rateLarge` instead of `rate`; both rates saved to DynamoDB `__config__`; inventory table, sort, CSV export, and price tags all use effective rate per painting
- ✓ **Rate bar inputs** — changed from number spinners to plain text fields (`inputmode="decimal"`); larger, squarish, centered text
- ✓ **Sale → stock decrement** — logging a new print sale (large or small) decrements that size’s stock count by 1 immediately; no floor (can go negative); edit-sale does not touch stock
- ✓ **🏷 Tags button** — prints Avery 5371/5871 price tags (3.5×2”, 10/sheet) for all currently-available originals; shows title, year, medium + “ on canvas” (appended only if not already present), dimensions, original price; skips sold originals
- ✓ **Medium in adminGetPaintings** — `medium` field from Square `Medium` custom attribute now correctly merged onto existing DynamoDB painting records (was missing from the `.map()` return; only auto-created records had it)
- ✓ **Medium display logic** — appends “ on canvas” if Square `Medium` value doesn’t already contain “on canvas”; falls back to “oil on canvas” if attribute is empty
- ✓ **Admin SW cache key** — bumped to `dna-admin-v5`
## Completed This Session (May 4 2026)

- ✓ **Prints tab** — new fourth tab in admin.html; four separate tables by stock tier (Out of Stock / Low Stock / Below Goal / Stocked); ranked by popularity score (70% sales volume, 30% recency) within each tier; “Zero stock only” checkbox filters to both-sizes-at-zero; column header click collapses to flat sortable table with “✕ Clear sort” to return; Print Lg/Print Sm columns show quantity needed to reach goal (2 large, 3 small); stock in red when below goal
- ✓ **Dashboard top print cards** — two new cards: Top Large Print and Top Small Print, showing title and units sold; show “—” when no sales recorded yet
## Completed This Session (April 15 2026)

- ✓ **Receipt lightbox** — tapping 📎 receipt now opens an in-app lightbox instead of navigating away; image receipts show inline; PDF receipts show Open in browser link; close via ✕ button, backdrop tap, or Escape key
- ✓ **Receipt share sheet** — ⬆️ Share button in lightbox fetches receipt as blob and invokes native iOS share sheet (`navigator.share({ files })`); supports both JPG and PDF; falls back to URL share then window.open
- ✓ **Google brand exclusion** — “David Nicholson” brand approved and applied as exclusion on Performance Max campaign
- ✓ **Google Merchant Center feed** — manual fetch triggered; product type warnings cleared
- ✓ **2026 receipts** — all 23 expense records updated with receipts via admin PWA
- ✓ **Receipt persistence** — confirmed receipts survive deploy (S3 sync bug was the cause, now fixed)
## Previously Completed — originals.html & Square attributes

- ✓ **`originals.html`** — new page listing available original paintings; light theme, year sections, thumbnail rows with medium/dimensions/price, fullscreen lightbox with swipe nav, contact mailto link
- ✓ **Lambda `/originals` endpoint** — filters Square catalog for items where `Original Available` custom attribute is true; reads `Width`, `Height`, `Medium`, `Year` from Square custom attributes; calculates price from `width × height × rate` (rounded to nearest $50) using admin config rate from DynamoDB
- ✓ **Square custom attributes created** — `Width (in)`, `Height (in)`, `Medium`, `Original Available` (toggle); all paintings being filled in
- ✓ **Square title standardization** — all 6 DynamoDB titles corrected to match Square canonical names


-----

## Previously Completed — Site-wide light theme & gallery redesign

- ✓ **Google Performance Max campaign launched** — $5/day, Maximize Conversion Value, US only
- ✓ **Gallery redesign** — masonry columns (3 desktop / 2 mobile), natural image proportions, white mat/padding effect on cards
- ✓ **Gallery year sections** — chronological year sections; sidebar and mobile bar are anchor jump-nav with scroll spy
- ✓ **Site-wide light theme** — gallery.html, index.html, varied-readings.html (kiosk.html stays dark)
  - Palette: `--bg: #f8f6f3`, `--ink: #1a2a3a`, `--ink2: #7a8a99`, `--ink3: #9aa0a8`, `--accent: #e07030`
- ✓ **shipping.html** — full light theme; consistent nav and footer
- ✓ **index.html footer full-bleed** — removed max-width constraint; added shipping & returns link
- ✓ **Guestbook modal** — rounded corners (16px) and orange submit button consistent across all pages
- ✓ `varied-readings.html` created — Varied Readings show page, April 24, 2026, Phoenix Gallery Lawrence KS
- ✓ Pinterest share buttons added to gallery.html product modal
- ✓ Per-product /prints/ pages implemented
- ✓ Pinterest Verified Merchant — ✓ verified April 2026
- ✓ CloudFront Pro upgrade — ✓ April 2026; 25-behavior limit no longer a constraint
