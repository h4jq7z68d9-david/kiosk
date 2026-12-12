#!/usr/bin/env node
// generate-prints.js
// Fetches the product catalog and generates a static HTML file per product
// in the prints/ directory. Each file has correct OG tags and redirects to
// gallery.html with the product modal pre-opened.

import https from 'https';
import fs from 'fs';
import path from 'path';

const SITE     = 'https://davidnicholsonart.com';
const API_BASE = 'https://doqg3wcta7.execute-api.us-east-1.amazonaws.com';
const OUT  = path.join(process.cwd(), 'prints');

function get(url) {
  return new Promise((resolve, reject) => {
    const opts = new URL(url);
    const reqOpts = {
      hostname: opts.hostname,
      path: opts.pathname + opts.search,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; DavidNicholsonArt-Build/1.0)',
        'Accept': 'application/json',
      }
    };
    https.request(reqOpts, res => {
      // Follow redirects
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return get(res.headers.location).then(resolve).catch(reject);
      }
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch {
          console.error('Status:', res.statusCode);
          console.error('Body:', data.slice(0, 500));
          reject(new Error('Parse error from ' + url));
        }
      });
    }).on('error', reject).end();
  });
}

function slug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildHtml(p) {
  const productSlug = slug(p.title);
  const canonicalUrl = `${SITE}/prints/${productSlug}.html`;
  const galleryUrl   = `${SITE}/gallery.html?view=${encodeURIComponent(p.id)}`;
  const imgUrl       = p.rawImg || p.img || `${SITE}/og-image.jpg`;
  const title        = `${p.title} — David Nicholson Art`;
  // Alt Text (literal description) first: the item description is now a short, often blank, card line.
  const desc         = (p.alt || p.desc)
    ? (p.alt || p.desc).slice(0, 200)
    : `${p.title} — fine art giclée print by David Nicholson. Available in multiple sizes.`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <link rel="canonical" href="${esc(canonicalUrl)}">

  <!-- Open Graph -->
  <meta property="og:type"        content="product">
  <meta property="og:title"       content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:image"       content="${esc(imgUrl)}">
  <meta property="og:url"         content="${esc(canonicalUrl)}">
  <meta property="og:site_name"   content="David Nicholson Art">

  <!-- Twitter / X -->
  <meta name="twitter:card"        content="summary_large_image">
  <meta name="twitter:title"       content="${esc(title)}">
  <meta name="twitter:description" content="${esc(desc)}">
  <meta name="twitter:image"       content="${esc(imgUrl)}">

  <script>window.location.replace("${galleryUrl}");</script>
</head>
<body>
  <p>Redirecting to <a href="${esc(galleryUrl)}">${esc(p.title)}</a>…</p>
</body>
</html>`;
}

async function main() {
  console.log('Fetching product catalog…');
  const data = await get(`${API_BASE}/products`);
  const products = data.products || [];

  if (!products.length) {
    console.error('No products returned — aborting');
    process.exit(1);
  }

  if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

  // Track slugs to handle duplicates
  const seen = {};
  let count = 0;
  const slugById = {};

  for (const p of products) {
    if (!p.variations || !p.variations.length) continue;

    let s = slug(p.title);
    if (seen[s]) {
      s = `${s}-${p.id.slice(-4).toLowerCase()}`;
    }
    seen[s] = true;
    slugById[p.id] = s;

    const html = buildHtml(p);
    const file = path.join(OUT, `${s}.html`);
    fs.writeFileSync(file, html, 'utf8');
    count++;
  }

  console.log(`Generated ${count} print pages in prints/`);

  writeSnapshots(products, slugById, await get(`${API_BASE}/originals`).catch(e => { console.error('originals snapshot skipped:', e.message); return null; }));

  // Hero pool: small static list the homepage picks from (daily rotation),
  // so the hero never waits on a live catalog fetch. Prefer recent years.
  // Every orientation is eligible — the homepage shows the whole painting, uncropped.
  // Each entry carries the image's pixel size (w, h) when it can be measured, so the
  // page can reserve the right-shaped box before the image loads.
  const withImg = products.filter(p => p.img);
  const recent  = withImg.filter(p => p.year && [2025, 2026].includes(parseInt(p.year)));
  const candidates = recent.length ? recent : withImg;

  const pool = [];
  let measuredCount = 0;
  for (const p of candidates) {
    const dim = await imageSize(p.img);
    const entry = { img: p.img, title: p.title };
    if (dim && dim.width && dim.height) { entry.w = dim.width; entry.h = dim.height; measuredCount++; }
    pool.push(entry);
  }
  console.log(`hero-pool: measured ${measuredCount} of ${pool.length} images`);
  fs.writeFileSync(
    path.join(process.cwd(), 'hero-pool.js'),
    `window.__HERO_POOL__ = ${JSON.stringify(pool)};\n`,
    'utf8'
  );
  console.log(`Wrote hero-pool.js with ${pool.length} entries`);
}

// Gallery and originals snapshots (Dec 12 2026): the catalog is written into each page, so the
// paintings draw without waiting on the Lambda (Google marked originals.html a soft 404 when the
// live call was slow), plus a plain list of the paintings for crawlers that run no JavaScript.
// The page script still loads the live catalog and redraws if anything changed since this deploy.
function fillSlot(html, name, content) {
  const open = `<!--${name}-->`, close = `<!--/${name}-->`;
  const i = html.indexOf(open), j = html.indexOf(close);
  if (i === -1 || j < i || html.indexOf(open, i + 1) !== -1) throw new Error(`slot ${name} missing or repeated`);
  return html.slice(0, i + open.length) + content + html.slice(j);
}

// JSON inside <script>: escape '<' so no "</script>" or "<!--" in the data can end the block.
const inlineJson = v => JSON.stringify(v).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16));

function writeSnapshots(products, slugById, originalsData) {
  const at = new Date().toISOString();
  const lower = s => String(s || '').toLowerCase();
  const writePage = (file, snap, items) => {
    const fp = path.join(process.cwd(), file);
    let html = fs.readFileSync(fp, 'utf8');
    html = fillSlot(html, 'snap', `\n<script>window.__SNAP__ = ${inlineJson({ at, ...snap })};</script>\n`);
    html = fillSlot(html, 'snap-list', items.length ? `<ul class="snap-list">${items.join('')}</ul>` : '');
    fs.writeFileSync(fp, html, 'utf8');
    console.log(`${file}: snapshot written (${items.length} paintings listed)`);
  };

  const dated = products.filter(p => p.year)
    .sort((a, b) => parseInt(b.year) - parseInt(a.year) || String(a.title).localeCompare(String(b.title)));
  writePage('gallery.html', { products: { products } }, dated.map(p => {
    const name = slugById[p.id] ? `<a href="/prints/${slugById[p.id]}.html">${esc(p.title)}</a>` : esc(p.title);
    return `<li>${name}, ${esc(p.year)}${p.medium ? ', ' + esc(lower(p.medium)) : ''}</li>`;
  }));

  if (!originalsData || !Array.isArray(originalsData.originals)) return;
  const avail = originalsData.originals.filter(p => !p.atGallery);
  writePage('originals.html', { originals: originalsData, products: { products } }, avail.map(p => {
    const size = p.width && p.height ? `, ${p.width} × ${p.height} in` : '';
    const price = p.price ? `, $${esc(p.price)}` : '';
    return `<li><a href="/originals.html?view=${encodeURIComponent(p.id)}">${esc(p.title)}</a>${size}${p.medium ? ', ' + esc(lower(p.medium)) : ''}${price}</li>`;
  }));
}

/**
 * Read intrinsic dimensions from a remote JPEG/PNG by fetching only the header
 * bytes and parsing the markers. Avoids adding an image library dependency.
 * Returns { width, height } or null if it can't be determined.
 */
async function imageSize(url) {
  let buf;
  try {
    const res = await fetch(url, { headers: { Range: 'bytes=0-131071' } });
    if (!res.ok && res.status !== 206) return null;
    buf = Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
  if (buf.length < 24) return null;

  // PNG: IHDR width/height at fixed offsets
  if (buf.readUInt32BE(0) === 0x89504e47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }

  // JPEG: walk segments to the SOF marker that carries the dimensions
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i < buf.length - 9) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      // SOF0-SOF15, excluding DHT(c4), JPG(c8) and DAC(cc)
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      const len = buf.readUInt16BE(i + 2);
      if (len < 2) return null;
      i += 2 + len;
    }
  }
  return null;
}

main().catch(e => {
  console.error('generate-prints failed:', e.message);
  process.exit(1);
});
