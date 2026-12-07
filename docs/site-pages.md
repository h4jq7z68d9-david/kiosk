# Site pages — reference

What each page does and how it is built. Moved out of `Kiosk-Project-Summary.md` on Dec 6 2026; read the section for a page only when a task touches that page. Update it when a page changes.

## Site-wide

- **Public site uses Jost** — all public pages run the Jost font stack (`'Jost', Futura, 'Trebuchet MS', Arial, sans-serif`); gallery was unified away from DM Sans + Playfair in June 2026. Keep new public pages on Jost for brand cohesion.
- **Public site palette (current — verify against `index.html`)** — `--bg: #ffffff`, `--surface: #eef1f4`, `--border: #dfe4e9`, `--ink: #2b3640`, `--ink2: #586470`, `--ink3: #697480`, `--accent: #2f4f75` (steel blue), `--accent-hi: #3d5f88`, `--accent-ink: #33557d`. Identical across `index.html`, `gallery.html`, `originals.html`, `shipping.html`, `varied-readings.html`, `color-theory.html`. All clear WCAG AA on white (ink 12.3:1, ink2 6.05:1, ink3 4.76:1, accent 8.41:1) — don't lighten the grays. **NOTE:** the old warm/orange theme (`--bg: #f8f6f3`, `--accent: #e07030`, `--ink2: #5e6b78` / `--ink3: #64707c`) is HISTORICAL — it appears in the April/June 2026 session logs below and is no longer live. Match the live files, not those log entries.
- **Homepage hero** — daily-rotating, sourced from build-time `hero-pool.js`, not a live Lambda call (see generate-prints.js); rotates per UTC day, so it’s not a per-visit random.


**Jill's page (`expenses-jill-nicholson.html`) stays separate from `admin.html`** (David, Nov 6 2026): no shared module, even though ~22 functions are duplicated. Fix big bugs in both; any functionality improvement is discussed with Jill before it is built.

All are currently single-file with no framework. **This is how they were first built, not a rule** (David, October 2 2026) — shared files are allowed where they save duplicate edits; see the shared header/footer to-do under Pending.

**Session workflow:** see "Start here" at the top of this file. (The earlier note here — David downloads and pushes, upload files at session start — is retired as of Nov 6 2026; GitHub `main` is the source of truth between sessions, and Claude pushes approved batches.)

### Artist Style & Bio

Statement, bio, the live about line, the search/share description and the "Regionalist Pop" label: the `dna-voice-and-marketing` skill (moved there Dec 6 2026).

-----

### index.html (homepage)

- **Hero (October 2 2026):** the whole painting, never cropped, in a 2px navy outline (`var(--accent)`), left-aligned in `.wrap`. `.hero-media` takes the painting's proportions from `--hero-ratio` (set by `showHero()` from the pool entry's `w`/`h`, then corrected from the loaded image) and its width is capped by `calc(max(260px, 100svh - 280px) * ratio)` so nav + painting + caption + name fit the first screen. Any orientation works. Black outline was tried in the prototype and rejected as too heavy — keep navy, matching gallery cards.
- Hero image comes from build-time `hero-pool.js` (daily rotation); Lambda `GET /hero` is only the fallback
- Caption is the print title in quotes, lowercased
- `referrerPolicy`: not set on the hero image (served via the `/image` proxy on our own domain)
- **Past section:** the current year (2026) is a plain always-open list; previous years are `<details class="ev-past">` — collapsed, tap the year to open. No script. When a new year starts, move the old "current year" list into its own `<details>` by hand.
- Guest book section has `id="guest-book"` — the site menu links to `/#guest-book`
- Guest book POSTs to Lambda; includes newsletter opt-in checkbox (“casually stay informed”) — `subscribed` bool stored in DynamoDB
- Contact link uses split string `'mai'+'lto:david@davidnicholsonart.com'` to prevent Cloudflare email obfuscation injection

### gallery.html (public gallery)

- Fetches from Lambda `GET /products`
- Sort: year descending, then alphabetical within same year
- **True-scale wall (October 3 2026)** — replaced the three-column masonry. Each year is a `.wall` (position: relative) and every `.card` is absolutely positioned by `layoutWalls()` at the painting's real relative size, from `width` / `height` on `/products`. No captions, no prices on the wall; the 2px navy outline stays.
  - **Wide screens (>600px):** `wallCluster()` puts the year's largest painting (by area; title breaks ties) in the centre, then places the rest largest-first in the free spot nearest the centre. The finished group is then shifted sideways so its outer edges are centred in the width (David's call, October 3 2026: a centred whole beats a centred largest painting), so the largest can sit slightly off the middle. Scale is `gridWidth / 102` px per inch (≈11.6 at 1280), capped at 13; gap is `2.8 × scale` clamped 14–28px. 102 is deliberate: it is about the largest scale at which 30" + 36" + 30" still fit across — at 94 the 2024 cluster became a tall stack and the page grew ~50%. (First shipped at 118; raised October 3 2026 because the small paintings read too small.)
  - **Left-justified rows (Nov 11 2026):** on wide screens `wallLeftRows()` runs `wallCluster()` only to get the order (read row by row, left to right), then packs rows from the left edge (up to 4 per row, 40px gaps) and floats each card up to 40px under whatever hangs directly above it — first-row tops line up, later rows rise into gaps (David, Nov 11 2026 evening; replaced bottom-aligned rows the same day). Card sizes unchanged. Phones still use `wallRows()` (centred) — whether to left-justify phones too is open (Pending).
  - **Phones (≤600px):** `wallRows()` — largest alone on the first row, then centred rows of up to three pairing the next-largest with the smallest that still fit; scale `gridWidth / 56` (≈6.5px per inch at 390), gap 14px — about the largest scale at which a 30"-wide and a 22"-wide painting still share a row (first shipped at 64.6). If small paintings still read too small, the next lever is a softened (non-linear) scale, which gives up strict true scale.
  - A print with no Width / Height in Square is drawn as 18 × 24 (`WALL_FALLBACK`). Layout uses the Square proportions; the image keeps its own proportions (`aspect-ratio: auto w / h`), so nothing is cropped or stretched.
  - Re-hangs on width change via a `ResizeObserver` on `#grid` (rotation, resize, scrollbar); cards are repositioned, not rebuilt, so images don't reload. Lazy loading and the `onerror` retry are unchanged.
  - Year heading sits at the right with a thin rule running back to the left (`.year-heading` is `row-reverse` flex with an `::after` rule).
  - Design reference: Claude artifact "Gallery Grid With Captions", page "True-scale wall" (earlier pages hold the rejected caption, masonry, ring and sketch options).
- Year sidebar filter — sticky left sidebar with year buttons
- **Cart** in top-right nav — shopping bag SVG icon with count badge
- Cart persists in localStorage (`dna_cart`) across page loads and browser closes
- Cart clears from localStorage after successful checkout
- Tap print → bottom sheet modal on mobile, side-by-side on desktop
  - **Size boxes (October 2 2026):** two side-by-side boxes, smallest first (sorted by price), **nothing pre-selected**; each shows small/large, print size, "matted to …", price. Tapped box fills dark. Add button reads "choose a size" (muted) until one is picked, then "add to cart · $25". Sizes are parsed from Square variation names of the form `9 x 12 Matted to 12 x 16 (Bottom Weighted)` by `parseVariationName()`; any other name (e.g. `Regular`) is shown as written. A print with a single variation is auto-selected. Price is **not** shown on the gallery grid — only inside the card (David's choice).
  - “Add to cart” button — adds selected variant, closes modal, returns to grid
  - Swipe left/right to browse on mobile
  - Click image → fullscreen shadowbox
- **Fullscreen shadowbox:** left/right arrows + swipe to navigate; tap background or ✕ to close
- Cart modal: shows all items with thumbnail, title, size, price, remove button, running total
- Checkout button → POSTs to Lambda `/checkout` → redirects to Square hosted checkout
- Checkout redirect URL: `https://davidnicholsonart.com/gallery.html?success=1`
- Product modal title and description use DM Sans (var(–font)) — not serif
- Product modal shows description + “Giclée prints are signed and dated, matted and ready to frame.”
- **Shuffle button** — below year filters in sidebar; shuffles current filtered set (Fisher-Yates); active state orange; SVG inline bowed-arrow icon (placeholder, swap when better icon found)
- Share URLs point to `/prints/{slug}.html` — provides correct OG preview on share
- `?view={ITEM_ID}` param opens product modal directly — used by `/prints/` redirect pages
- `?product_id=ITEMID_VARIATIONID` param adds item to cart and opens cart — used by ad feed links
- `handleViewParam()` must run BEFORE `handleIncomingProduct()` in loadProducts — order matters
- Guest book includes newsletter opt-in checkbox
- Footer buttons white text/border; contact link uses split string

### kiosk.html (art fair iPad)

- Fetches from Lambda (with service worker offline cache)
- Detail modal: title + product description + giclée note + QR code
- QR code, tap-to-open, and email-link all build `davidnicholsonart.com/gallery.html?view={id}` via `pieceUrl(p)` (opens the exact piece on the own domain) — no longer the Square `p.url`. Email-only; SMS button removed June 10 2026
- Guest book POSTs to Lambda → email notification; includes newsletter opt-in
- Export CSV hidden behind triple-tap on “Guest Book” title
- Service worker cache key: `dna-v3`
- **Service worker blocks external image requests** — SW only passes through fonts, cdnjs, and Lambda API

### admin.html (admin dashboard)

- Password gate: PIN verified server-side via `POST /admin/verify-password` (PIN lives only in Lambda env var `PASSWORD`; on success Lambda returns `ADMIN_TOKEN`, which the page sends as `?token=` on all `/admin/*` calls)
- **All admin API calls must go through the `api()` helper**, which appends `?token=` and prefixes `API_BASE` (= `https://davidnicholsonart.com/admin`). Pass the path WITHOUT the `/admin` prefix (e.g. `api('GET','/gallery-stock')`, `api('GET','/paintings')`) — `API_BASE` already supplies it. Never use a raw relative `fetch('/admin/…')`: it skips the token and 401s.
- **Apex only (Nov 15 2026):** a head script redirects `www.davidnicholsonart.com` and `kiosk.davidnicholsonllc.com` to `https://davidnicholsonart.com/admin.html` — receipt uploads PUT straight to S3, whose CORS allows only the apex. Advertising reminder asks for the previous month (local time); November's starts Dec 1.
- **Date filters (Nov 15 2026):** every From/To filter (Reports revenue/expense charts, Taxes Collected, Sales Log, Expenses, Mileage, report download) is a text box that takes typed dates (`10.1.26`, `10/01/2026`, `2026-10-01`; `10.26` = Oct 26 this year; `10.2026` = whole month) plus a calendar button. Shows m.d.yy; the ISO date is in `data-iso` — read with `dv(id)`, set with `setDv(id, iso)`, never `.value`. Charts filter by exact day. Entry-form dates (sale, expense, mileage) stay native. Reason: Mac Safari has no month picker, so the old `type=month` chart fields took free text that matched nothing.
- **Always open at `https://davidnicholsonart.com/admin.html`** (apex, no www) — Safari CORS redirect cache issue
- **PWA:** installable as home screen app on iPhone/iPad via Safari → Share → Add to Home Screen
  - `admin.webmanifest` — app manifest (name: “DNA Admin”, theme: #f8f6f3, orange icon)
  - `admin-sw.js` — service worker caches admin shell; passes all `/admin/*` API calls and S3 receipt URLs through to network
  - `admin-icon.png` (512) / `admin-icon-192.png` — navy #2f4f75 icon with the logo mark (oval + stroke white, triangle red), mark kept inside the maskable safe zone; `admin-favicon96.png` — admin-only browser-tab icon (admin no longer uses the public `favicon96.png`). Replaced the orange DN icon 2026-09-29. iOS caches home-screen icons: delete and re-add the home-screen app to see the new one.
  - Safe area insets applied to topbar and main padding for iPhone notch
- **PWA mode behavior:** home-screen launch shows the same tabs as Safari (the tab restriction was removed); `isPWA` now only compacts expense rows

**Settings panel (gear icon in the top bar, added September 30 2026):** one place for rarely-changed values — **Original pricing** ($/sq in; moved out of the Inventory rate bar, which is gone), **Print prices** (large/small, read live from Square with margin shown; tap/hover the margin for the math `(price − cost) ÷ price` using the fixed $12/$5 costs; changing a price shows a warning listing every print that will change, then writes to Square via `PUT /admin/print-prices`), **Mileage** (one current IRS rate; stored in `__config__.irsRates` under the year it was set, newest carries forward — `currentMileageRate()`. **Each mileage entry stores the rate it was logged at** (`rate` on the `dna-expenses` row) so changing the setting never re-rates past entries; entries logged before Sept 30 2026 have no stored rate and use the fixed `IRS_RATE_BY_YEAR` table — `mileageRate(m)`), **Selling defaults** (moved from Reports; per device, `localStorage`). Print *costs* are deliberately not editable — David's decision: $5/$12 are settled figures.

**Four-tab layout (corrected September 19 2026 — this section had drifted well behind the code; see "Completed This Session (September 19 2026)" in `CHANGELOG.md` for the audit):**

- **Expenses & Mileage tab** — expense and mileage tables; tap any row to open edit modal; delete inside modal
- **Inventory tab** — single tab that has absorbed what used to be four separate tabs/sections: base inventory table, **Prints** (via the Prints/Originals type filter chip — no longer a separate tab), **Sales Log** (via the date/channel/state sale filters + filter revenue readout — no longer a separate tab), and **Gallery Stock** (a view toggle within Inventory, not its own tab). See "Inventory tab (merged)" below for what actually lives here now.
- **Booth Planner tab** — art fair wall layout tool (iframe of `booth.html`; see What's Live)
- **Reports tab** (reorganized September 30 2026), top to bottom: **Run report** picker, advertising reminder, sold/stock cards, **Expenses** (total + by month + categories), **Revenue** (total + by month + channel cards), **Taxes Collected** (sum of `sale.tax` — only + Sale checkouts carry tax — with From/To dates, default From 2026-10-01; split by fair state), and the **Run report** picker at the very top (Sales, Expenses, Mileage, Stock, Gallery stock): choosing one opens a form modal for that report — date-range reports get From/To (default: this calendar year, or **last** year in January–April for tax season), Stock and Gallery stock are snapshots with no fields — then ↓ Download CSV. Reports are defined in a `REPORTS` registry and their form fields in `REPORT_PARAMS` (admin.html) — to add a parameter later (e.g. channel), add a param type and list it on the report. **All CSV exports live here now**; every other ↓ CSV button in admin was removed. Removed: Revenue by State, Estimated Taxes by State (both counted every online sale as Kansas), their CSVs, and the "tax collected this month" line.

**⚠ Rate adjuster is single-rate only.** The "dual rate adjuster (standard + large ≥30")" described in earlier revisions of this doc no longer exists — `rateLarge` and the large-painting rate tier were removed end-to-end from `admin.html` and `index.mjs`; `effectiveRate(p)` is now just `return db.rate`. Per-painting `priceOverride` covers the one-off-exception case that `rateLarge` used to handle.

**Inventory tab (merged) — what's actually in it:**

- All paintings sortable by title, year, price, rounded price
- Filters: Never sold, Sold, Original available, Low print stock, Mom doesn’t have
- **Prints filter mode** — Prints/Originals chips reveal a Sold/Unsold sub-filter; Prints mode additionally reveals "0 large" / "0 small" boolean chips filtering to `stock.large === 0` / `stock.small === 0`; all combinable with dimension/moms/gallery filters. (This is the old "Prints tab" — same tiered ranking logic, now reached as a filter rather than a tab.)
- **Sale/date filters ("Sales Log" equivalent)** — "Sold between" date range, Channel (all/art fair/online/gallery), State (all/KS/MO) filters in the filter bar; when any sale filter is active, a **Revenue** readout appears as a small stacked stat block: **Total revenue** (`$total · N sales`, all sale types) always shown, plus — only when the filtered set contains print sales — **Print sales** (`$revenue · N`, large+small only), **Print cost**, and **Print profit** (print revenue − print cost). Originals contribute to Total revenue but are excluded from the Print sales/cost/profit rows entirely — see "Print production costs" below. `↓ Sales CSV` exports the filtered rows (see CSV export note below).
- **Gallery Stock view** — toggle at the top of Inventory (`Gallery Stock` button); rows with any print stock at the selected gallery sort to the top (by title), zero-stock rows sink below (still dimmed). **A print sale logged with Source = Gallery comes out of this stock, not main print stock** (October 11 2026) — the sale forms have no gallery picker, so it goes against `GALLERY_NAMES[0]` (`saleGalleryName()`); add a picker if a second gallery is ever added.
- Click row → expand: inline edit (title, month, year, dimensions, stock counts, Mom’s Prints checkbox) + sale history
- **Row expand indicator** — flat blue chevron (rotates 90° open)
- Sale logging: date, type (original/large/small), channel (fair/online/gallery), price; gallery channel tracks gross + % + net; art fair channel tracks state (KS/MO)
- Stock +/− buttons autosave immediately (floor at 0)
- Logging a new print sale automatically decrements the matching size stock by 1 (can go negative — intentional)
- **🏷 Tags button** in Inventory tab header: opens a printable Avery 5371/5871 price tag sheet (3.5×2”, 10/sheet) for all paintings currently marked as original available in Square — shows title, year, medium, original price
- Stock CSV (Reports → Run Report → Stock): title, month, year, dimensions, sq in, effective rate, rounded price, stock counts, units sold, original sold status
- Sales CSV (Reports → Run Report → Sales, by date range): Date, Painting, Type, Channel, State, **Ship To**, Price, **Tax Collected**, Net, Print Cost, Net Profit, Lg Stock Remaining, Sm Stock Remaining. No longer tied to the Inventory filters.

**Print production costs (added September 19 2026):**

David's actual per-print landed cost, from his own materials pricing (Canon PRO-310 on Hahnemühle German Etching 310gsm, small = 5×7 printed 2-up on 8.5×11, large = 9×12 printed on 11×17, plus a 25-count show-kit box of mats/backing/bags for each finished size):

- **Small print (→ 8×10 show kit): $5.00**
- **Large print (→ 12×16 show kit): $12.00**

These are stored as `printCostSmall` / `printCostLarge` on the `__config__` DynamoDB record (alongside `rate`), defaulting to 5 / 12 if unset. **No longer editable in admin (September 30 2026)** — the Inventory rate bar was removed and David chose to treat $5/$12 as settled figures. To change them, edit `__config__` in DynamoDB. They drive the margin shown in Settings → Print prices, the Inventory filter revenue readout, and the Sales CSV cost/profit columns. Note: these costs are the same money as the Printing/packaging expenses — year-end profit is revenue − expenses; never subtract both. `GET/PUT /admin/config` now reads/writes all three fields together (`adminUpdateConfig` does a read-merge-write against the existing `__config__` item so updating one field never clobbers the others).

**Cost only ever applies to print sales (`type === 'large'` or `'small'`) — originals are excluded from the cost/profit math entirely**, per David's instruction: originals aren't part of this cost equation. `printCostFor(sale)` in `admin.html` is the single source of truth for this (returns 0 for `type === 'original'`).

Surfaced in two places:
1. **Inventory filter revenue readout** — when a sale filter is active, shows `$total · N sales · print cost $X · profit $Y` (print cost/profit segment only appears if the filtered set contains at least one print sale)
2. **Sales CSV export** — per-row `Print Cost` and `Net Profit` columns

**Note:** these are landed unit costs (paper + ink + a 25-count show-kit box divided per unit, including the upgraded backing), not a live per-print ink/paper calculator — David tracks materials pricing himself and updates the two config fields directly when costs change, rather than the app re-deriving them from paper/ink prices.

**Expense features:**

- Categories: Printing, Framing, Art Supplies, Art Fair Fees, Retail & Packaging, Equipment, Marketing, Licenses & Fees, Insurance, Website & Software, Travel, Other
- Color-coded category badges
- Tap row to edit; delete button inside edit modal (not on row)
- Receipt upload: file picker supports Camera, Photo Library, Browse on iPhone
- Receipt files stored in S3 under `receipts/` prefix, served via CloudFront at `https://davidnicholsonart.com/receipts/...`
- Receipt filename convention: `{date}_{amount}_{category}.{ext}` — e.g. `2026-04-08_145.00_printing.jpg`
- Receipt links are publicly accessible — safe to share in CSV with accountant
- Flat blue expand icon (inline SVG, `ICON_EXPAND` constant) appears inline in description column on mobile so receipts are tappable without hidden column — replaced the 📎 emoji September 2026 as part of a pass removing all 3D/emoji glyphs from admin.html (receipt-view, lightbox Share, and PDF-message icons all now flat inline SVGs colored `var(--accent-ink)` on light backgrounds / white on the dark lightbox overlay)
- Amount column always visible (not hidden on mobile)
- Description column hidden in PWA mode to keep rows clean
- CSV export: date, category, description, amount, receipt URL — receipt URLs are clickable CloudFront links

**Mileage features:**

- IRS rate is set once in **Settings → Mileage** and **locked onto each entry when it's logged** (`POST /admin/mileage` accepts `rate`; `PUT` keeps the entry's stored rate). Deduction = miles × that entry's rate, so editing miles recalculates at the original rate and changing the setting only affects new entries. Older entries without a stored rate use the fixed `IRS_RATE_BY_YEAR` table in admin.html. Update the setting when the IRS announces a new rate — no code change.
- 2025/2026 rate: $0.70/mile; 2024: $0.67/mile
- Deduction auto-calculated per entry using rate for that entry’s year
- Tap row to edit; delete button inside edit modal
- CSV export includes date, purpose, miles, IRS rate, deduction, notes

**Data storage:**

- Expenses and mileage stored in DynamoDB `dna-expenses` table (single table, `type` field = `expense` or `mileage`)
- Receipt files in S3 `receipts/` prefix, served via CloudFront
- Inventory/sales stored in DynamoDB via Lambda API (`dna-paintings`, `dna-sales`)

**Historical data loaded:**

- 2024: 6 expense records
- 2025: 71 expense records + 2 mileage entries (488 miles Lawrence + 40 Westport/KC, $341.60 deduction)
- 2026: 23 expense records from Hurdlr import ($4,049.02 total) — no receipt links yet, add manually
- Total: 100 expenses seeded via `seed-expenses.js`

**Admin token:** stored as Lambda env var `ADMIN_TOKEN` (value in AWS console only). **Enforced server-side as of June 11 2026** — `checkAdminAuth()` validates `?token=` / `X-Admin-Token` with a timing-safe comparison; all `/admin/*` routes return 401 without it. The frontend obtains the token at login via `/admin/verify-password`.

### expenses-jill-nicholson.html (Jill's practice books — added October 24 2026)

Standalone expenses/revenue page for David's sister Jill (counseling practice, shiftintegrativetherapy.com), modeled on the admin.html Expenses tab. **Fully separate from DNA data:** own password, own token, own DynamoDB table, own receipts prefix. No sales, inventory, or sales tax.

- **URL:** `https://davidnicholsonart.com/expenses-jill-nicholson.html` (noindex; not linked from the site)
- **Tabs:** Expenses & Mileage (subtabs Expenses / Recurring / Mileage), Revenue (manual entries by stream), Reports (date range + presets, Total revenue/expenses/mileage + Net cards, monthly chart **plus a month table with a Total row** (bars have no figures without hover, so phones need the table), by-category and by-stream breakdowns each ending in a **Total** line; detail CSVs end with totals + subtotals, CSV downloads: Profit & loss summary, Expenses, Revenue, Mileage)
- **Settings (gear):** **Change password** (current + new ×2, min 8 chars), *Replay the tour*, editable expense categories and revenue streams (rename relabels past entries client-side; remove keeps old entries as-is) + IRS mileage rate (locked per entry when logged, same rule as admin)
- **Import (↥):** Expenses, Revenue, or **Mileage**; built for Hurdlr's *(Spreadsheet)* reports (Expense Details List with Receipts / Income Detail List / Mileage Detail List — exact Hurdlr headers unverified, so columns are guessed and always shown for confirmation). Expenses: optional **Vendor** column (prefixed to description) and **Receipt link** column (http(s) URLs kept as `receiptUrl`; still point at Hurdlr's storage). Mileage: date/miles/purpose required, optional notes and **Deduction $** (rate = deduction ÷ miles; else IRS rate for that year, `IRS_BY_YEAR`); no category step. Duplicates caught against saved rows *and* within the file. CSV, pasted rows, or .xlsx (SheetJS 0.18.5 lazy-loaded from cdnjs only when an Excel file is chosen). 4 steps: file → column mapping (auto-guessed; skips bank title lines above the header; date-format and money-in/out filters) → category/stream mapping (exact-name matches prefilled; unmatched default to "add as new") → review (bad rows and duplicates of existing date+amount+description shown and skipped). Writes via `POST /admin/jill/import` in 500-row chunks; new categories added to config first.
- **Onboarding:** first sign-in shows a welcome modal → 17-step spotlight tour (steps 4–8 open a blank Add Expense form and walk its fields; it's closed on any other step and on exit); the **? Tour** button and Settings → *Replay the tour* replay it. Finishing (or skipping) sets `onboarded: true` on her `__config__` row so it shows once across devices. Tour end opens Import if she has no expenses yet.
- **`?preview`:** shows the welcome + tour every time and never sets `onboarded` (badge reads "Preview") — for David to look around without using up Jill's first-run tour
- **Caching:** `deploy.yml` re-uploads this page with `Cache-Control: no-cache` after the S3 sync, so browsers revalidate on every load (the sync sets no Cache-Control, and browsers were serving stale copies for hours after deploys — CloudFront invalidation doesn't touch browser caches). Other pages still have no Cache-Control.
- **Session:** token kept in `sessionStorage` (survives reload, cleared on tab close/sign-out)
- **Privacy copy:** receipt and revenue forms tell her not to enter client names/session details — receipts are readable by anyone with the CloudFront URL, same as DNA receipts.

### expenses-sean-pringle.html (Sean's expenses — added November 24 2026)

Standalone expenses/revenue page for Sean Pringle (trim carpenter, Colorado; LLC or S-corp, so no Schedule C mapping). A copy of Jill's page with the same structure and self-serve features (welcome, 21-step tour, Settings, import, password change, `?preview`, no-cache upload in `deploy.yml`). **Fully separate:** routes `/admin/sean/*` (`seanRoute()`, dispatched before the `/admin` gate), env `SEAN_PASSWORD` + `SEAN_TOKEN`, table `sean-expenses` (PK `id`, String), receipts under `receipts/sean/`. `SEAN_TOKEN` works only on `/admin/sean/*`; `ADMIN_TOKEN` and `JILL_TOKEN` are refused there (route tests assert all three directions). Jill's page and `jill*` code were not changed; Sean's backend is its own section, not a shared module.

- **URL:** `https://davidnicholsonart.com/expenses-sean-pringle.html` (noindex; not linked from the site). Badge reads "Expenses".
- **Jobs (direction A, David, Nov 24 2026):** every expense, revenue entry and trip has an optional `job` (a name; blank = overhead). Job column + job filter on Expenses and Revenue; entry forms offer open jobs and "+ New job…". Job list = `__config__.jobs` (`[{ name, done, address, contact, phone, email }]`; only the name is required) plus any name found on an entry; Done only hides a job from the pick lists. Rename goes through `POST /admin/sean/jobs/rename` (relabels entries, keeps the details).
- **Jobs tab (direction B, added the same day):** fourth tab between Revenue and Reports. One card per job (costs = expenses + mileage, revenue, profit), open jobs first, then the chosen sort (newest activity by default, oldest, name, highest profit). Date range + quick range: blank = all dates; with a range, only jobs with an entry in it show and totals count only that range. Tapping a card opens the job detail (address, contact, phone as a `tel:` link, email as plain text per the no-mailto rule; totals; every entry; + Expense / + Revenue / + Trip preset to the job; Edit job). Jobs are managed only here: the Settings Jobs section was removed (David, Nov 24 2026).
- **Deleting a job** (`POST /admin/sean/jobs/delete`) never deletes entries: they are kept and become overhead (job cleared). David was offered delete-with-entries as a separately confirmed option and has not asked for it.
- **Expense fields added:** `vendor`, `tax` (sales tax paid, part of `amount`; stored 0 if above the amount).
- **Reports added:** Profit by job (expenses, mileage, revenue, profit, margin; an Overhead row; Total equals the Net income card), 1099 contractor totals (one category, `__config__.cat1099`, default "Subcontractors", by calendar year and vendor; vendors at or over `threshold1099`, default 2000 for 2026 payments, are marked), Sales tax paid by month (labelled a rough summary, not a filing record). Each has a CSV; the detail CSVs gained Job, Vendor and Sales tax columns.
- **Import:** adds Job and Sales tax columns; vendor is stored in its own field. No Hurdlr-specific wording.
- **Recurring:** generated expenses carry no job or vendor (overhead).
- **Not verified as of Nov 24 2026:** real S3 receipt upload under `receipts/sean/`, a real iPhone, and whether the draft categories fit Sean.

### sean-pringle-carpentry.html (design mockup — added November 24 2026)

Unlisted design mockup of a customer site for Sean Pringle Carpentry, hosted here only so David can send Sean a link. Not in the site menu or `sitemap.xml`; `noindex, nofollow`; skipped by `check.js`. Since the evening of Nov 24 it is four static pages with no backend: the home page, `sean-pringle-carpentry/work.html` (all jobs, All / Indoor / Outdoor filter, photos open larger in a floating card), `about.html` (example text written for the mockup, not Sean's words) and `notes.html` ("How this mockup works", written to Sean, linked from the notice on every page). The request form checks its fields and shows a confirmation; it sends and stores nothing. CSS and JS are inline in each page because `deploy.yml` uploads only `site-*.css` and `study/*.css`. The pages were generated by a script kept outside the repo; edit the HTML directly or regenerate all four together. Agreed for the real site (David, Nov 24): requests email Sean and also appear in his expenses page, where he can turn one into a job; Sean sends his work to David rather than adding jobs himself. Since Nov 29 2026 the photos are Sean's own work (`sean-pringle-carpentry/sean-<IMG number>.jpg`, 27 of the 33 he sent, resized to 1600 px and re-encoded with no metadata); the stock photos were removed. Captions describe only what each photo shows; the wording and phone number are examples. Left out on purpose: IMG_8850 (a person in the room), IMG_8052 (arrow drawn on it), IMG_8842 (tools and cords on the floor), IMG_9337 (child's toys), IMG_2739 (duplicate of the painted shelves), IMG_7213 (wall piece, unclear if carpentry). Sean does mostly interior trim but some outdoor work: the two outdoor jobs sit in the normal categories, with no outdoor category (David, Nov 29). The Work filter is All / Stairs and railings / Built-ins / Casing, beams, and openings / Bars and furniture. Direction chosen by David: photo-led home page ("B1": each job with named close-ups), banner photo, a text area for Sean's own words, an All / Indoor / Outdoor filter, and a job-sheet request form. The real site is planned for Sean's own domain on AWS; this page comes down when that exists.

### varied-readings.html (show page)

- Standalone retrospective page for the Varied Readings show (Phoenix Gallery, Lawrence KS, April 2026)
- **Reworked June 2026:** replaced the old canvas tile-flip diptych animation with a static blog-style layout. File dropped from ~2.9 MB (base64-embedded) to ~5 KB.
- Layout: site `<nav>` chrome (back-link “david nicholson” → index + instagram, no cart — matches originals.html) → blog-style title block (“varied readings” h1 + “April 2026 · Phoenix Gallery” meta line) → left-aligned body-text statement (DM Sans) → three full-width images stacked in order with a staggered CSS fade-in (respects `prefers-reduced-motion`) → full-bleed bordered site `<footer>` (© david nicholson + shipping & returns + contact mailto)
- Statement copy: “Varied Readings presented work in pairs, each grouping an exploration of adjacent subject matter approached from shifting compositional and chromatic vantage points.”
- Images served from `https://davidnicholsonart.com/4_26_varied_readings/{1,2,3}.jpeg` — manually uploaded to the S3 bucket (us-east-2), referenced by URL (not base64), apex domain only
- No nav, no JS, single-file inline CSS — same light theme/fonts as the rest of the site
- **Deploy gotcha:** the `deploy.yml` S3 sync only includes `*.jpg`, NOT `*.jpeg`. So these `.jpeg` images are neither uploaded from the repo nor deleted by `--delete` — they live purely as manual S3 uploads and persist across deploys. To make them repo-managed later, add `--include "*.jpeg"` to the sync. (Note: `--include "*.jpg"` matches nested paths, so any `.jpg` in S3 that’s absent from the repo *would* be wiped by `--delete`, except `receipts/*` which is explicitly excluded.)
- Old animation details (no longer in use): 10 paintings in 5 diptych pairs (Junction & Terminal, Early Still & U.S. 50 East, Johnson Drive 6am & 6:01am, KS Wind Farm 1 & 2, Sunflower 1 & 2), 4×4 snake-flip tile grid, click-to-advance

### color-theory.html + color-theory-app.html (color theory study deck)

> **Superseded Oct 28 2026:** the flashcard deck is retired (both `color-theory-app.html` files are redirects to the course) and the wheel now lives at `study/color-wheel.html`. `study/color-theory.html` is the generated Color Theory course home. The notes below are history.

Public study deck for color relationships and color science — supports the painting practice and gives fair visitors something to play with.

**Two-file split (intentional):**

- `color-theory.html` — the real page. Standard site chrome: fixed `<nav>` with “← david nicholson” back-link + instagram button + cart badge (matches `varied-readings.html` / `originals.html`), lowercase intro paragraph, then the deck in a bordered panel, then the full-bleed site `<footer>`. Has GA, favicons, and OG tags.
- `color-theory-app.html` — the deck app, embedded via `<iframe>`. Kept separate because the app uses generic selectors (`header`, `button`, `main`, `footer`) that would collide with site CSS if inlined. Carries `<meta name="robots" content="noindex">` so it never competes with the wrapper page in search.

**Deck contents (~175 cards, all generated/authored in-file — no API, no backend):**

- **Relationship cards** (multiple choice, “which relationship do these show?”) — complementary, analogous, triadic, split-complementary, tetradic, monochromatic, warm–cool contrast. Built from a 12-hue artist’s (RYB) wheel so complements read the painter’s way (red/green, orange/blue, yellow/violet), across tints/shades/tones so the relationship is learned rather than one memorized pair.
- **Itten’s Seven Contrasts** (multiple choice, “which contrast is this?”) — hue, light–dark, cold–warm, complementary, simultaneous, saturation, extension. Decoys drawn only from the contrast pool.
- **Albers interaction demos** (tap-to-reveal, not scored) — one color as two, vibrating boundary, vanishing boundary, Bezold effect, interactive afterimage, transparency illusion.
- **Color science** (tap-to-reveal, not scored) — additive/subtractive, wavelength, simultaneous contrast, metamerism, afterimage/opponent process, trichromacy, gamut, value & chroma, color temperature.

**Behavior:** 4 tappable choices (correct + 3 decoys), instant right/wrong, running score in the header; keys 1–4 answer, ←/→ navigate, S shuffles; footer filter narrows to any single group. Swatch front faces use a Pantone-style chip layout (color block, white label strip, name + hex lower-right).

**Card ordering — deliberate, don't "simplify" it:** the deck is dealt **shuffled by default**. In raw generation order the deck runs concept-by-concept (20 complementary cards, then 20 analogous…), so the first several cards all share one answer and the quiz becomes guessable by position instead of by reading the swatches. Two guards:

1. `color_deck.py` builders iterate **treatment-major** (hue varies fastest), so consecutive same-concept cards aren't six near-identical value studies of one hue pair.
2. `spread()` in the app shuffles, then does a **local repair pass** that swaps only the cards which would sit next to a card with the same answer. Measured: ~0.28 adjacent repeats per 175-card deal.

An earlier "always draw from the largest remaining group" greedy was tried and **rejected** — it hits zero adjacent repeats but front-loads the biggest group into a perfectly alternating deal (complementary on every other card), which is just as exploitable as a run. Randomness matters more here than a zero score.

**Styling:** rethemed to the live site tokens (white bg, `--ink #2b3640`, `--accent #2f4f75`, Jost). Swatch/demo colors are content and must stay literal — never restyle those to brand colors.

**Print companion (not in repo):** a `color_deck.py` generator produces PDF versions — 3-up on US Letter with cut lines, and a one-card-per-page 3×5 index-card template. The Albers effects are screen-only and excluded from print.

### generate-prints.js (build script)

- Runs in GitHub Actions before S3 sync
- Fetches from `API_URL` (raw API Gateway URL) — NOT through CloudFront (CloudFront blocks GitHub Actions IPs)
- Writes `prints/{slug}.html` per product
- Each file: OG meta tags + `window.location.replace("gallery.html?view=ITEM_ID")`
- Slug logic matches gallery.html share button slug generation
- **Also writes `hero-pool.js`** (repo root, June 2026): `window.__HERO_POOL__ = [{img,title}]` for 2025–26 prints (fallback: all prints with images). The homepage loads it and picks a daily-rotating hero client-side — keeps the slow uncached `/hero` Lambda catalog fetch off the hot path. Deployed by the same `*.js` S3 sync.
- **Hero pool, October 2 2026:** the horizontal/square-only filter is gone — every 2025–26 print with an image is eligible, because the homepage now shows the whole painting. Entries are `{img, title, w, h}`; `w`/`h` are the measured pixel size (omitted if the header read fails) and let the homepage size the box before the image loads.


-----

## Online sales sync — standing notes (moved from Pending, Dec 6 2026)

- **Refund handling:** if an online order is refunded *after* it synced, delete its sale row(s) in admin and add the stock back by hand; the sync won't re-log it. Refunds before the first sync are skipped automatically.
- **If you ever log an online sale by hand after Sept 22, it will double up** with the synced row (different IDs). Let the sync do online sales.
- Online checkout always uses the Kansas location; the Missouri location `LHXVQB0QCW9R1` is never passed (enforced in index.mjs and the Lambda tests; also in `dna-catalog-and-sales`).
