import https from 'https';
import { timingSafeEqual, scryptSync, randomBytes, createHash } from 'crypto';
import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { DynamoDBClient, PutItemCommand } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, DeleteCommand, ScanCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';

const SQUARE_TOKEN  = process.env.SQUARE_TOKEN;
const SQUARE_LOC    = process.env.SQUARE_LOC;
const SES_FROM      = process.env.SES_FROM;
const NOTIFY_EMAIL  = process.env.NOTIFY_EMAIL;
const ADMIN_TOKEN   = process.env.ADMIN_TOKEN;

const PAINTINGS_TABLE = 'dna-paintings';
const SALES_TABLE     = 'dna-sales';
const EXPENSES_TABLE  = 'dna-expenses';
const GALLERY_TABLE   = 'dna-gallery-stock';
const DEFAULT_GALLERY = 'Phoenix Gallery'; // gallery sales with no galleryName (matches GALLERY_NAMES[0] in admin.html)
const BOOTH_TABLE     = 'dna-booth-layouts';
const CHECKLISTS_TABLE = 'dna-checklists';
const RECEIPTS_BUCKET = 'kiosk.davidnicholsonllc';
const RECEIPTS_PREFIX = 'receipts/';
const JILL_TABLE      = 'jill-expenses';       // expenses-jill-nicholson.html — fully separate from dna-* data
const JILL_RECEIPTS   = 'receipts/jill/';
const JILL_TOKEN      = process.env.JILL_TOKEN;
const SEAN_TABLE      = 'sean-expenses';       // expenses-sean-pringle.html — fully separate from dna-* and jill-* data
const SEAN_RECEIPTS   = 'receipts/sean/';
const SEAN_TOKEN      = process.env.SEAN_TOKEN;

const ALLOWED_ORIGINS = new Set([
  'https://davidnicholsonart.com',
  'https://www.davidnicholsonart.com',
  'https://kiosk.davidnicholsonllc.com',
]);

function corsHeaders(event) {
  const origin = event.headers?.origin || event.headers?.Origin || '';
  const allowedOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://davidnicholsonart.com';
  return {
    'Access-Control-Allow-Origin':  allowedOrigin,
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,X-Admin-Token',
    'Access-Control-Allow-Credentials': 'true',
  };
}

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,X-Admin-Token',
};

const ses       = new SESClient({ region: 'us-east-1' });
const s3        = new S3Client({ region: 'us-east-2' });
const dynamoRaw = new DynamoDBClient({ region: 'us-east-1' });
const dynamo    = DynamoDBDocumentClient.from(dynamoRaw);

function ok(body, c)             { return { statusCode: 200, headers: { ...(c||CORS), 'Content-Type': 'application/json' }, body: JSON.stringify(body) }; }
function err(msg, status=500, c) { return { statusCode: status, headers: c||CORS, body: JSON.stringify({ error: msg }) }; }

// Timing-safe string comparison (lengths may differ)
function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function checkAdminAuth(event) {
  const token = event.queryStringParameters?.token
    || event.headers?.['x-admin-token']
    || event.headers?.['X-Admin-Token']
    || '';
  if (!ADMIN_TOKEN || !token) return false;
  return safeEqual(token, ADMIN_TOKEN);
}

// POST /admin/verify-password — public endpoint (no token required).
// Checks the submitted PIN against the PASSWORD env var; on success returns
// the ADMIN_TOKEN, which the frontend then sends on all /admin/* calls.
// This keeps both the PIN and the token out of public HTML source.
async function adminVerifyPassword(body, cors) {
  const password = body?.password;
  const envPassword = process.env.PASSWORD;
  if (!envPassword) return err('Server not configured', 500, cors);
  if (!password)    return err('Password required', 400, cors);
  if (safeEqual(password, envPassword)) {
    return ok({ verified: true, token: ADMIN_TOKEN }, cors);
  }
  return err('Incorrect password', 401, cors);
}

// ── Square helpers ──
function squareGet(path) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: 'connect.squareup.com',
      path,
      method: 'GET',
      headers: { 'Authorization': `Bearer ${SQUARE_TOKEN}`, 'Square-Version': '2025-01-23' }
    };
    const req = https.request(opts, res => {
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch { reject(new Error('Square parse error')); } });
    });
    req.on('error', reject);
    req.end();
  });
}

function squarePost(path, payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const opts = {
      hostname: 'connect.squareup.com',
      path,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SQUARE_TOKEN}`,
        'Square-Version': '2025-01-23',
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      }
    };
    const req = https.request(opts, res => {
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch { reject(new Error('Square parse error')); } });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function fetchBinary(url) {
  return new Promise((resolve, reject) => {
    https.get(url, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return fetchBinary(res.headers.location).then(resolve).catch(reject);
      }
      const chunks = [];
      res.on('data', d => chunks.push(d));
      res.on('end', () => resolve({ buffer: Buffer.concat(chunks), contentType: res.headers['content-type'] || 'image/jpeg' }));
    }).on('error', reject);
  });
}

async function sendEmail({ to, subject, body }) {
  await ses.send(new SendEmailCommand({
    Source: `"David Nicholson Art" <${SES_FROM}>`,
    Destination: { ToAddresses: [to] },
    Message: { Subject: { Data: subject }, Body: { Text: { Data: body } } }
  }));
}

async function saveOrder(squareOrder) {
  await dynamoRaw.send(new PutItemCommand({
    TableName: 'dna-orders',
    Item: {
      id:        { S: squareOrder.id },
      timestamp: { S: squareOrder.created_at || new Date().toISOString() },
      state:     { S: squareOrder.state || 'OPEN' },
      items:     { S: JSON.stringify(squareOrder.line_items || []) },
      total:     { N: String(squareOrder.total_money?.amount || 0) },
    }
  }));
}

async function saveGuest({ name, email, note, subscribed }) {
  await dynamoRaw.send(new PutItemCommand({
    TableName: 'dna-guestbook',
    Item: {
      id:         { S: Date.now().toString() },
      timestamp:  { S: new Date().toISOString() },
      name:       { S: name },
      email:      { S: email },
      note:       { S: note || '' },
      subscribed: { BOOL: subscribed === true },
    }
  }));
}

function extractYear(obj) {
  const attrs = obj.custom_attribute_values;
  if (!attrs) return null;
  for (const val of Object.values(attrs)) {
    if (val.name === 'Year' && val.string_value) {
      return val.string_value.trim();
    }
  }
  return null;
}

async function buildProductList() {
  const [itemsRes, imagesRes] = await Promise.all([
    squareGet(`/v2/catalog/list?types=ITEM&location_id=${SQUARE_LOC}`),
    squareGet(`/v2/catalog/list?types=IMAGE`)
  ]);

  const imageMap = {};
  for (const img of (imagesRes.objects || [])) {
    if (img.image_data?.url) imageMap[img.id] = img.image_data.url;
  }

  const SELF = process.env.API_URL || 'https://doqg3wcta7.execute-api.us-east-1.amazonaws.com';

  const products = [];
  for (const obj of (itemsRes.objects || [])) {
    const item = obj.item_data;
    if (!item) continue;

    const variations = (item.variations || []).map(v => ({
      id:    v.id,
      name:  v.item_variation_data?.name || '',
      price: v.item_variation_data?.price_money?.amount
             ? (v.item_variation_data.price_money.amount / 100).toFixed(0)
             : null,
    }));

    if (variations.length === 1 && variations[0].name === 'Default Title') continue;

    const imgId      = item.image_ids?.[0];
    const rawImgUrl  = imgId ? imageMap[imgId] : null;
    const imgUrl     = rawImgUrl ? `${SELF}/image?id=${encodeURIComponent(imgId)}` : null;

    const slug = item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const url  = `https://david-nicholson-art.square.site/product/${slug}/${obj.id}`;

    const attrs = obj.custom_attribute_values;
    let originalAvail = false;
    // Original painting size in inches (Square Width / Height) — the gallery wall draws to scale from these.
    let width = null, height = null, medium = null, alt = null;
    if (attrs) {
      for (const val of Object.values(attrs)) {
        if (val.name === 'Original Available') originalAvail = val.boolean_value === true;
        else if (val.name === 'Width')  width  = parseFloat(val.string_value ?? val.number_value) || null;
        else if (val.name === 'Height') height = parseFloat(val.string_value ?? val.number_value) || null;
        else if (val.name === 'Medium') medium = val.string_value || null;
        // Literal image description (Square custom attribute "Alt Text", Dec 5 2026): image alt + share/search text.
        // The item description is now only the short visible line on the card, often blank.
        else if (val.name === 'Alt Text') alt = (val.string_value || '').trim() || null;
      }
    }

    products.push({
      id:         obj.id,
      title:      item.name,
      desc:       item.description || '',
      img:        imgUrl,
      rawImg:     rawImgUrl,
      url,
      variations,
      year:       extractYear(obj),
      createdAt:  obj.created_at || '',
      originalAvail,
      width,
      height,
      medium,
      alt,
    });
  }

  products.sort((a, b) => {
    const ya = a.year ? parseInt(a.year) : 0;
    const yb = b.year ? parseInt(b.year) : 0;
    if (yb !== ya) return yb - ya;
    if (a.createdAt !== b.createdAt) return (b.createdAt || '').localeCompare(a.createdAt || '');
    return a.title.localeCompare(b.title);
  });

  return products;
}

// Titles / Square IDs of paintings whose dna-paintings record has At Gallery set.
// Never throws: if the scan fails, nothing is treated as at-gallery.
async function loadAtGalleryMatcher() {
  const normT = t => (t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ids = new Set();
  const titles = new Set();
  try {
    const res = await dynamo.send(new ScanCommand({
      TableName: PAINTINGS_TABLE,
      ProjectionExpression: 'squareId, atGallery, #t',
      ExpressionAttributeNames: { '#t': 'title' },
    }));
    for (const p of (res.Items || [])) {
      if (!p.atGallery) continue;
      if (p.squareId) ids.add(p.squareId);
      if (p.title)    titles.add(normT(p.title));
    }
  } catch (e) {
    console.error('atGallery scan failed', e);
  }
  return (id, title) => ids.has(id) || titles.has(normT(title));
}

async function getProducts() {
  const [list, isAtGallery] = await Promise.all([buildProductList(), loadAtGalleryMatcher()]);
  const products = list.map(p => ({ ...p, atGallery: isAtGallery(p.id, p.title) }));
  return ok({ products });
}

async function getOriginals() {
  const [originals, rowsRaw] = await Promise.all([buildOriginals(), etsyOrigRows().catch(() => [])]);
  // Refresh listing states from Etsy (at most every 10 min, 2.5 s cap) so a newly published original shows its
  // "buy on etsy" link without waiting for the next admin load or scheduled sync (Dec 6 2026).
  const rows = await Promise.race([
    refreshEtsyOrigStates(rowsRaw).catch((e) => { console.error('Etsy originals state check', e.message); return rowsRaw; }),
    new Promise((res) => setTimeout(() => res(rowsRaw), 2500)),
  ]);
  // Etsy link only while the sync last saw the listing live on Etsy (Dec 3 2026).
  const live = Object.fromEntries(rows.filter((r) => r.state === 'active').map((r) => [r.id.slice(5), `https://www.etsy.com/listing/${r.listingId}`]));
  for (const o of originals) if (live[o.id] && !o.atGallery) o.etsyUrl = live[o.id];
  return ok({ originals });
}

// Square items with Original Available on, with computed price and At Gallery flag. Also used by the Etsy originals sync.
async function buildOriginals() {
  const SELF = process.env.API_URL || 'https://doqg3wcta7.execute-api.us-east-1.amazonaws.com';

  const [itemsRes, imagesRes, configRes, paintingsRes] = await Promise.all([
    squareGet(`/v2/catalog/list?types=ITEM&location_id=${SQUARE_LOC}`),
    squareGet(`/v2/catalog/list?types=IMAGE`),
    dynamo.send(new GetCommand({ TableName: PAINTINGS_TABLE, Key: { id: '__config__' } })),
    dynamo.send(new ScanCommand({ TableName: PAINTINGS_TABLE, ProjectionExpression: 'squareId, atGallery, #t, priceOverride', ExpressionAttributeNames: { '#t': 'title' } })),
  ]);

  const rate = configRes.Item?.rate ?? null;

  const imageMap = {};
  for (const img of (imagesRes.objects || [])) {
    if (img.image_data?.url) imageMap[img.id] = img.image_data.url;
  }

  // Build sets of Square IDs / titles for paintings currently at a gallery,
  // plus a price-override lookup keyed by Square ID and normalized title
  const normT = t => (t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const gallerySquareIds   = new Set();
  const galleryNormTitles  = new Set();
  const overrideBySquareId = {};
  const overrideByTitle    = {};
  for (const p of (paintingsRes.Items || [])) {
    if (p.atGallery) {
      if (p.squareId) gallerySquareIds.add(p.squareId);
      if (p.title)    galleryNormTitles.add(normT(p.title));
    }
    if (p.priceOverride != null) {
      if (p.squareId) overrideBySquareId[p.squareId] = p.priceOverride;
      if (p.title)    overrideByTitle[normT(p.title)] = p.priceOverride;
    }
  }

  // Read a named custom attribute value from an object
  function getAttr(obj, name) {
    const attrs = obj.custom_attribute_values;
    if (!attrs) return null;
    for (const val of Object.values(attrs)) {
      if (val.name === name) {
        // Toggle attributes come back as boolean_value, others as string_value
        if (val.boolean_value !== undefined) return val.boolean_value;
        return val.string_value ?? val.number_value ?? null;
      }
    }
    return null;
  }

  const originals = [];
  for (const obj of (itemsRes.objects || [])) {
    const item = obj.item_data;
    if (!item) continue;

    // Filter: Original Available toggle must be true
    const originalAvailable = getAttr(obj, 'Original Available');
    if (!originalAvailable) continue;

    const imgId  = item.image_ids?.[0];
    const rawImg = imgId ? imageMap[imgId] : null;
    const img    = rawImg ? `${SELF}/image?id=${encodeURIComponent(imgId)}` : null;
    const year   = getAttr(obj, 'Year') || extractYear(obj);
    const width  = parseFloat(getAttr(obj, 'Width')) || null;
    const height = parseFloat(getAttr(obj, 'Height')) || null;
    const medium = getAttr(obj, 'Medium') || null;
    const alt    = getAttr(obj, 'Alt Text') || null;   // literal image description (Dec 5 2026)

    const override = overrideBySquareId[obj.id] ?? overrideByTitle[normT(item.name)] ?? null;
    let price = null;
    if (override != null) {
      price = override;
    } else if (rate && width && height) {
      price = Math.ceil((width * height * rate) / 50) * 50;
    }

    const atGallery = gallerySquareIds.has(obj.id) || galleryNormTitles.has(normT(item.name)) || null;

    originals.push({
      id:     obj.id,
      title:  item.name,
      desc:   item.description || '',
      alt,
      img,
      rawImg,
      year,
      width,
      height,
      medium,
      price,
      atGallery,
    });
  }

  originals.sort((a, b) => {
    const ya = a.year ? parseInt(a.year) : 0;
    const yb = b.year ? parseInt(b.year) : 0;
    if (yb !== ya) return yb - ya;
    return a.title.localeCompare(b.title);
  });

  return originals;
}

async function getBoothLayout(id) {
  if (!id) return err('Missing id', 400);
  const res = await dynamo.send(new GetCommand({ TableName: BOOTH_TABLE, Key: { id } }));
  if (!res.Item) return err('Not found', 404);
  return ok({ layout: res.Item });
}

async function putBoothLayout(body) {
  const { id, title, wallsJson } = body;
  if (!id) return err('Missing id', 400);
  const item = {
    id,
    title: (title || 'Untitled').slice(0, 120),
    wallsJson: wallsJson || '[]',
    updatedAt: Date.now(),
  };
  await dynamo.send(new PutCommand({ TableName: BOOTH_TABLE, Item: item }));
  return ok({ saved: true });
}

async function deleteBoothLayout(id) {
  if (!id) return err('Missing id', 400);
  await dynamo.send(new DeleteCommand({ TableName: BOOTH_TABLE, Key: { id } }));
  return ok({ deleted: true });
}

async function listBoothLayouts() {
  const res = await dynamo.send(new ScanCommand({
    TableName: BOOTH_TABLE,
    ProjectionExpression: 'id, #t, updatedAt',
    ExpressionAttributeNames: { '#t': 'title' },
  }));
  const layouts = (res.Items || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return ok({ layouts });
}


// ── Register (admin.html Sell window — checkout via Square POS API / Tap to Pay) ──
// Public by design: admin must be able to log a paid cart when iOS returns from the
// Square app and the admin session (in-memory token) is gone. Nothing here can write data without a real,
// completed Square order whose total matches the cart (see registerComplete).
function regNormTitle(t) { return (t || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

// Square variation names are mat sizes ("9 x 12 Matted to 12 x 16", "5 x 7 Matted to 8 x 10").
// 12x16 mat = large print, 8x10 mat = small print; otherwise fall back to price ($40+ = large).
function regSizeOf(name, cents) {
  const n = (name || '').toLowerCase();
  if (/12\s*x\s*16|16\s*x\s*12/.test(n)) return 'large';
  if (/8\s*x\s*10|10\s*x\s*8/.test(n))   return 'small';
  if (/large/.test(n)) return 'large';
  if (/small/.test(n)) return 'small';
  return (cents || 0) >= 4000 ? 'large' : 'small';
}

function regTaxCents(subtotalCents, rateMilli) {
  // rateMilli = tax rate in thousandths of a percent (9.35% → 9350). Same formula as sellTaxCents() in admin.html.
  return Math.round(subtotalCents * rateMilli / 100000);
}

async function regPaintingIndex() {
  const res = await dynamo.send(new ScanCommand({ TableName: PAINTINGS_TABLE }));
  const bySquare = {}, byTitle = {};
  for (const p of (res.Items || [])) {
    if (p.id === '__config__' || p.type === 'priceList' || p.marketItem) continue;
    if (p.squareId) bySquare[p.squareId] = p;
    byTitle[regNormTitle(p.title)] = p;
  }
  return { bySquare, byTitle };
}

async function registerCatalog(cors) {
  const [itemsRes, imagesRes, idx] = await Promise.all([
    squareGet(`/v2/catalog/list?types=ITEM&location_id=${SQUARE_LOC}`),
    squareGet(`/v2/catalog/list?types=IMAGE`),
    regPaintingIndex(),
  ]);
  const imageIds = new Set((imagesRes.objects || []).filter(o => o.image_data?.url).map(o => o.id));
  const SELF = process.env.API_URL || 'https://davidnicholsonart.com';

  const prints = [];
  for (const obj of (itemsRes.objects || [])) {
    const item = obj.item_data;
    if (!item?.name) continue;
    const vars = item.variations || [];
    const originalOnly = vars.length === 1 && vars[0].item_variation_data?.name === 'Default Title';
    let market = false;
    for (const val of Object.values(obj.custom_attribute_values || {})) {
      if (val.name === 'Market Item' && val.boolean_value === true) market = true;
    }
    if (market) continue;
    const variations = originalOnly ? [] : vars
      .map(v => {
        const cents = v.item_variation_data?.price_money?.amount;
        if (!cents) return null;
        const name = v.item_variation_data?.name || '';
        return { id: v.id, name, cents, size: regSizeOf(name, cents) };
      })
      .filter(Boolean)
      .sort((a, b) => a.cents - b.cents);
    // Originals-only items are included (no variations) so the admin Sale window has their images
    if (!variations.length && !originalOnly) continue;
    const painting = idx.bySquare[obj.id] || idx.byTitle[regNormTitle(item.name)] || null;
    const imgId = item.image_ids?.[0];
    prints.push({
      id: obj.id,
      title: item.name,
      img: imgId && imageIds.has(imgId) ? `${SELF}/image?id=${encodeURIComponent(imgId)}` : null,
      variations,
      stock: painting ? { large: painting.stock?.large ?? 0, small: painting.stock?.small ?? 0 } : null,
    });
  }
  prints.sort((a, b) => a.title.localeCompare(b.title));

  return ok({ prints, appId: process.env.SQUARE_APP_ID || '' }, cors);
}

async function registerComplete(body, cors) {
  const txn = String(body.transactionId || '');
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(txn)) return err('Missing or invalid transaction ID', 400, cors);

  let st;
  try { st = typeof body.state === 'string' ? JSON.parse(body.state) : body.state; } catch { st = null; }
  // state.l = [[variationId, channel ('f' fair | 'o' online), usState ('KS'|'MO'|''), priceCents?], ...]; state.r = tax rate (thousandths of a percent)
  // priceCents is the (possibly adjusted) price from the Sell window; if absent, the live catalog price is used.
  const rawLines = Array.isArray(st?.l) ? st.l : [];
  const varIds = rawLines.map(x => String(Array.isArray(x) ? x[0] : ''));
  const lineMeta = rawLines.map(x => ({
    channel: Array.isArray(x) && x[1] === 'o' ? 'online' : 'fair',
    usState: Array.isArray(x) && (x[2] === 'KS' || x[2] === 'MO') ? x[2] : '',
    cents: Array.isArray(x) && Number.isInteger(x[3]) && x[3] >= 0 && x[3] <= 10000000 ? x[3] : null,
    original: Array.isArray(x) && x[4] === 'o',   // 'o' = original painting: ref is the dna-paintings id, price must be given
  }));
  const rateMilli = Number(st?.r);
  const cartId = /^[a-z0-9]{6,24}$/.test(String(st?.c || '')) ? String(st.c) : '';
  if (!varIds.length || varIds.length > 30 || varIds.some(v => !v) || !Number.isInteger(rateMilli) || rateMilli < 0 || rateMilli > 20000) {
    return err('Cart data missing from Square return', 400, cors);
  }

  // 1. The payment must be a real, completed Square order (POS API transaction ID = order ID)
  const orderRes = await squareGet(`/v2/orders/${encodeURIComponent(txn)}`);
  const order = orderRes.order;
  if (!order) return err('Square order not found', 404, cors);
  if (order.state !== 'COMPLETED') return err(`Square order is ${order.state}, not completed`, 409, cors);
  const ageMs = Date.now() - Date.parse(order.created_at || 0);
  if (!(ageMs >= 0 && ageMs < 72 * 3600 * 1000)) return err('Square order is too old to log here', 409, cors);

  // 2. Resolve each line's print/size from the live catalog. Prices come from the cart (adjustable in the Sell
  //    window); the check below still requires Square to have actually charged exactly that total + tax.
  const uniq = [...new Set(varIds.filter((id, i) => !lineMeta[i].original))];
  const cat = uniq.length
    ? await squarePost('/v2/catalog/batch-retrieve', { object_ids: uniq, include_related_objects: true })
    : { objects: [] };
  const itemsById = {};
  for (const o of [...(cat.objects || []), ...(cat.related_objects || [])]) {
    if (o.type === 'ITEM') itemsById[o.id] = o;
  }
  const varById = {};
  for (const o of (cat.objects || [])) {
    if (o.type !== 'ITEM_VARIATION') continue;
    const vd = o.item_variation_data || {};
    const item = itemsById[vd.item_id];
    varById[o.id] = {
      itemId: vd.item_id,
      title: item?.item_data?.name || '',
      cents: vd.price_money?.amount || 0,
      size: regSizeOf(vd.name, vd.price_money?.amount),
    };
  }
  const origRows = {};
  for (const [i, id] of varIds.entries()) {
    if (!lineMeta[i].original || origRows[id] !== undefined) continue;
    origRows[id] = (await dynamo.send(new GetCommand({ TableName: PAINTINGS_TABLE, Key: { id } }))).Item || null;
  }
  const lines = varIds.map((id, i) => {
    if (lineMeta[i].original) {
      const p = origRows[id];
      return p && lineMeta[i].cents != null ? { paintingId: p.id, title: p.title, size: 'original', cents: lineMeta[i].cents } : null;
    }
    return varById[id] && { ...varById[id], cents: lineMeta[i].cents ?? varById[id].cents };
  });
  if (lines.some(l => !l || l.cents == null)) return err('An item in the cart no longer exists in Square or inventory', 409, cors);

  const subtotal = lines.reduce((a, l) => a + l.cents, 0);
  const taxTotal = regTaxCents(subtotal, rateMilli);
  const expected = subtotal + taxTotal;
  // Split the tax across lines (per-line rounding, remainder on the last line) so line taxes sum to what was charged
  const lineTax = lines.map(l => regTaxCents(l.cents, rateMilli));
  lineTax[lineTax.length - 1] += taxTotal - lineTax.reduce((a, t) => a + t, 0);
  const paid = (order.total_money?.amount || 0) - (order.total_tip_money?.amount || 0);
  if (paid !== expected) {
    return err(`Square charged $${(paid / 100).toFixed(2)} but the cart totals $${(expected / 100).toFixed(2)} — log these by hand in admin`, 409, cors);
  }

  // 3. Log one sale per print (idempotent: sale IDs derive from the transaction) and take stock out
  const idx = await regPaintingIndex();
  const date = new Date(order.created_at).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const logged = [], unmatched = [];
  let already = 0;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const painting = l.paintingId ? origRows[l.paintingId] : (idx.bySquare[l.itemId] || idx.byTitle[regNormTitle(l.title)]);
    if (!painting) { unmatched.push(l.title); continue; }
    const meta = lineMeta[i];
    const sale = {
      id: `sq_${txn}_${i}`,
      paintingId: painting.id,
      date,
      type: l.size,
      channel: meta.channel,
      price: l.cents / 100,
      tax: lineTax[i] / 100,
      squareTxn: txn,
      ...(cartId ? { cartId } : {}),
      ...(meta.channel === 'fair' && meta.usState ? { state: meta.usState } : {}),
    };
    try {
      await dynamo.send(new PutCommand({ TableName: SALES_TABLE, Item: sale, ConditionExpression: 'attribute_not_exists(id)' }));
    } catch (e) {
      if (e.name === 'ConditionalCheckFailedException') { already++; continue; }
      throw e;
    }
    if (l.size !== 'original') await noteStockChange(sale.id, await takePrintStock(painting.id, l.size, 'Register'));
    logged.push({ paintingId: painting.id, title: painting.title, size: l.size, price: l.cents / 100 });
  }

  return ok({ logged, already, unmatched, total: paid / 100 }, cors);
}

// Lets the admin window that started a checkout learn it was logged — needed because iOS often
// returns from Square into Safari, not the home-screen app that still holds the cart.
async function registerStatus(cartId, cors) {
  if (!/^[a-z0-9]{6,24}$/.test(String(cartId || ''))) return err('Invalid cart id', 400, cors);
  let found = false, ExclusiveStartKey;
  do {
    const res = await dynamo.send(new ScanCommand({
      TableName: SALES_TABLE,
      FilterExpression: 'cartId = :c',
      ExpressionAttributeValues: { ':c': cartId },
      ProjectionExpression: 'id',
      ExclusiveStartKey,
    }));
    if ((res.Items || []).length) found = true;
    ExclusiveStartKey = res.LastEvaluatedKey;
  } while (!found && ExclusiveStartKey);
  return ok({ done: found }, cors);
}

async function getFeed() {
  const products = await buildProductList();
  // Paintings switched off in the Ads tab's Google prints list (Dec 8 2026) carry custom_label_0 "off"; the
  // Performance Max listing tree excludes that label.
  const gOff = new Set((((await igGet('ads_settings').catch(() => null)) || {}).googleOff) || []);
  const SITE = 'https://davidnicholsonart.com';

  const items = products.flatMap(p => {
    if (!p.variations || !p.variations.length) return [];
    return p.variations.map(v => {
      const price = v.price ? parseFloat(v.price).toFixed(2) : '0.00';
      const id = `${p.id}_${v.id}`;
      const title = p.variations.length > 1 ? `${p.title} — ${v.name}` : p.title;
      const desc = (p.alt || p.desc)
        ? xmlEsc(p.alt || p.desc)
        : xmlEsc(`${p.title} — fine art print by David Nicholson. Available in multiple sizes.`);
      const img = p.rawImg || p.img || '';
      const link = `${SITE}/gallery.html?product_id=${encodeURIComponent(id)}`;

      return `    <item>
      <g:id>${xmlEsc(id)}</g:id>
      <g:item_group_id>${xmlEsc(p.id)}</g:item_group_id>
      <title>${xmlEsc(title)}</title>
      <description>${desc}</description>
      <link>${link}</link>
      <g:image_link>${xmlEsc(img)}</g:image_link>
      <g:price>${price} USD</g:price>
      <g:availability>in stock</g:availability>
      <g:condition>new</g:condition>
      <g:brand>David Nicholson Art</g:brand>
      <g:google_product_category>Arts &amp; Entertainment &gt; Hobbies &amp; Creative Arts &gt; Artwork &gt; Prints</g:google_product_category>
      <g:product_type>Fine Art Print</g:product_type>${gOff.has(p.id) ? '\n      <g:custom_label_0>off</g:custom_label_0>' : ''}
    </item>`;
    });
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>David Nicholson Art</title>
    <link>${SITE}/gallery.html</link>
    <description>Fine art prints by David Nicholson — Kansas-based artist.</description>
${items.join('\n')}
  </channel>
</rss>`;

  return {
    statusCode: 200,
    headers: {
      ...CORS,
      'Content-Type': 'application/xml; charset=UTF-8',
      'Cache-Control': 'public, max-age=3600',
    },
    body: xml,
  };
}

function xmlEsc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function getHero() {
  const products = await buildProductList();
  const recent = products.filter(p => p.img && p.year && [2025, 2026].includes(parseInt(p.year)));
  const pool = recent.length ? recent : products.filter(p => p.img);
  if (!pool.length) return err('No products with images', 404);
  const p = pool[Math.floor(Math.random() * pool.length)];
  return ok({ img: p.img, title: p.title, id: p.id });
}

async function proxyImage(imageId) {
  const res = await squareGet(`/v2/catalog/object/${encodeURIComponent(imageId)}`);
  const url = res.object?.image_data?.url;
  if (!url) return { statusCode: 404, headers: CORS, body: 'Not found' };

  const { buffer, contentType } = await fetchBinary(url);
  return {
    statusCode: 200,
    headers: {
      ...CORS,
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=86400',
    },
    body: buffer.toString('base64'),
    isBase64Encoded: true,
  };
}

async function sendLink(body) {
  const { type, to, url, title } = body;
  if (!type || !to || !url) return err('Missing required fields');
  if (type !== 'email') return err('Invalid type');
  if (!to.includes('@')) return err('Invalid email');
  const text = `Here's the print you were looking at:\n\n${title || 'David Nicholson Art'}\n${url}\n\ndavidnicholsonart.com`;
  await sendEmail({ to, subject: 'Print from David Nicholson Art', body: text });
  return ok({ sent: true });
}

async function guestbook(body) {
  const { name, email, note, subscribed } = body;
  if (!name || !email) return err('Missing name or email');

  const time = new Date().toLocaleString('en-US', { timeZone: 'America/Chicago' });
  const text = `New guest book entry:\n\nName:  ${name}\nEmail: ${email}\nNote:  ${note || '(none)'}\nSubscribed: ${subscribed ? 'yes' : 'no'}\nTime:  ${time}`;

  await Promise.all([
    saveGuest({ name, email, note, subscribed }),
    sendEmail({ to: NOTIFY_EMAIL, subject: `Guest Book — ${name}`, body: text }),
  ]);

  return ok({ received: true });
}

// ── Print shipping: USPS Ground Advantage, retail (post office counter) prices by zone (David, Dec 6 2026) ──
// Every order ships in one package: the large mailer if it holds any large print, else the small one. Weight =
// package + each print (David: small mailer 1 oz, small print 3 oz; large mailer 2 oz, large print 6 oz).
// Zones: USPS Domestic Zone Chart for origin 662 (ships from 66205), effective Dec 1 2026; a prefix the chart leaves out
// (unassigned) is charged as zone 8. Prices: Notice 123, USPS Ground Advantage — Retail, effective Oct 4 2026.
// USPS changes prices Jan 17 2027 (and zones quarterly): replace USPS_ZONES_662 and USPS_GA_RETAIL then.
const SHIP_PRINT_OZ = { small: 3, large: 6 };
const SHIP_PACKAGE_OZ = { small: 1, large: 2 };
const USPS_ZONES_662 = '005=6 006-009=8 010-045=6 046-047=7 048-089=6 090-099=6 100-130=6 131=5 132-139=6 140-179=5 180-185=6 186=5 187=6 188=5 189-199=6 200-212=5 214-215=5 216=6 217=5 218-219=6 220-232=5 233=6 234=5 235=6 236=5 237=6 238-268=5 270-278=5 279=6 280-284=5 285=6 286-306=5 307=4 308-326=5 327-342=6 344=5 346-347=6 349=6 350-352=4 354-359=4 360-368=5 369-372=4 373=5 374-375=4 376-379=5 380-393=4 394-395=5 396-397=4 398-399=5 400-407=4 408-409=5 410=4 411-418=5 420-427=4 430-434=5 435=4 436-449=5 450-455=4 456-457=5 458-479=4 480-487=5 488-495=4 496-499=5 500-507=3 508=2 509-511=3 512=4 513-515=3 516=2 520-521=4 522-528=3 530-532=4 534-535=4 537-551=4 553-555=4 556=5 557-565=4 566-567=5 570-577=4 580-581=4 582-583=5 584=4 585-588=5 590-593=5 594=6 595-596=5 597-599=6 600-611=4 612=3 613=4 614-616=3 617-619=4 620=3 622-623=3 624=4 625-627=3 628-629=4 630-631=3 633-634=3 635=2 636-637=3 638=4 639=3 640-641=1 644-648=2 649=1 650=3 651-653=2 654=3 655=2 656-657=3 658=2 660-662=1 664-668=2 669-672=3 673=2 674-676=3 677-679=4 680-681=3 683-686=3 687=4 688-689=3 690-693=4 700-701=5 703-705=5 706-707=4 708=5 710-714=4 716-723=4 724-729=3 730=4 731=3 733=5 734-736=4 737=3 738-739=4 740-741=3 743-746=3 747=4 748-749=3 750-768=4 769-770=5 772=5 773=4 774-775=5 776=4 777=5 778=4 779-789=5 790-796=4 797-799=5 800-803=4 804=5 805-810=4 811-816=5 820=4 821=5 822=4 823-831=5 832-833=6 834=5 835-838=6 840-847=5 850-853=6 855=5 856-857=6 859-860=5 863-864=6 865=5 870-871=5 873-876=5 877=4 878-880=5 881=4 882-883=5 884=4 885=5 889-891=6 893-895=6 897-898=6 900-908=6 910-928=6 930=6 931=7 932-933=6 934=7 935-938=6 939-941=7 942=6 943-951=7 952=6 953-956=7 957=6 958-960=7 961=6 962-966=7 967=8 968=8 969=9 970-975=7 976-979=6 980-986=7 988=7 989-994=6 995-999=8';
const USPS_ZONE_BY_PREFIX = (() => {
  const m = {};
  for (const part of USPS_ZONES_662.split(' ')) {
    const [range, zone] = part.split('=');
    const [a, b] = range.split('-').map(Number);
    for (let z = a; z <= (b ?? a); z++) m[String(z).padStart(3, '0')] = Number(zone);
  }
  return m;
})();
// [weight not over (oz), price for zones 1..9]
const USPS_GA_RETAIL = [
  [4,      [8.40, 8.55, 8.65, 8.80, 9.35, 9.50, 9.70, 10.20, 10.20]],
  [8,      [8.40, 8.55, 8.65, 8.80, 9.35, 9.50, 9.70, 10.20, 10.20]],
  [12,     [10.05, 10.45, 10.70, 11.10, 11.70, 12.10, 12.70, 13.65, 13.65]],
  [15.999, [10.05, 10.45, 10.70, 11.10, 11.70, 12.10, 12.70, 13.65, 13.65]],
  [32,     [11.30, 12.00, 12.70, 13.50, 14.85, 15.85, 17.20, 19.80, 19.80]],
  [48,     [11.80, 12.50, 13.15, 14.20, 15.70, 17.20, 19.70, 23.15, 23.15]],
  [64,     [13.05, 13.55, 14.45, 15.65, 17.80, 19.70, 22.30, 25.65, 25.65]],
  [80,     [13.75, 14.35, 15.35, 16.60, 18.85, 21.00, 23.80, 27.45, 27.45]],
];
function uspsZone(zip) { return USPS_ZONE_BY_PREFIX[String(zip || '').slice(0, 3)] || 8; }
function shipWeightOz(sizes) {
  if (!sizes.length) return 0;
  const pkg = sizes.includes('large') ? 'large' : 'small';
  return SHIP_PACKAGE_OZ[pkg] + sizes.reduce((sum, sz) => sum + SHIP_PRINT_OZ[sz], 0);
}
// Shipping in cents for these print sizes to this ZIP. Over 5 lb (a very large order) is charged the 5 lb price.
function shipCents(sizes, zip) {
  const oz = shipWeightOz(sizes);
  if (!oz) return 0;
  const row = USPS_GA_RETAIL.find(([max]) => oz <= max) || USPS_GA_RETAIL[USPS_GA_RETAIL.length - 1];
  return Math.round(row[1][uspsZone(zip) - 1] * 100);
}
// The cart's lines priced from Square (never from the browser): [{ variationId, cents, size }]
async function checkoutLines(items) {
  const ids = items.map((i) => String(i.variation_id || '')).filter(Boolean);
  const uniq = [...new Set(ids)];
  const cat = uniq.length ? await squarePost('/v2/catalog/batch-retrieve', { object_ids: uniq }) : { objects: [] };
  const byId = {};
  for (const o of (cat.objects || [])) if (o.type === 'ITEM_VARIATION') byId[o.id] = o.item_variation_data || {};
  return ids.map((id) => {
    const v = byId[id] || {};
    const cents = Number(v.price_money?.amount) || 0;
    return { variationId: id, cents, size: regSizeOf(v.name, cents) };
  });
}

// Kansas sales tax on prints shipped to Kansas, at the ship-to address's rate (destination sourcing; David, Dec 6 2026).
// Table: KDOR 5-digit ZIP code tax rate file, effective Oct 1 2026 (ksrevenue.gov/5digitzip.html), as
// "city|zip|inside-city rate|outside-city rate" in thousandths of a percent (9.35% → 9350); one row per city and ZIP.
// Lookup: the buyer's city + ZIP; else that city's highest in-city rate; else the highest in-city rate for the ZIP;
// else for the ZIP's first three digits. KDOR updates rates quarterly (Jan, Apr, Jul, Oct): refresh KS_RATES then.
// Shipping is a separately stated delivery charge, which Kansas doesn't tax (KDOR Notice 23-02), so tax is on the prints.
const KS_RATES_EFFECTIVE = '2026-10-01';
const KS_RATES = 'abbyville|67510|7500|7500;abilene|67410|9350|8250;admire|66830|7500|7500;agenda|66930|8500|8500;agra|67621|7000|7000;albert|67511|7500|7500;alden|67512|8500|7500;alexander|67513|6500|6500;allen|66833|7500|7500;alma|66401|9000|8000;almena|67622|8750|8250;altavista|66834|8000|8000;altamont|67330|9250|7750;alton|67623|8000|8000;altoona|66710|9500|7500;americus|66835|8500|7500;andale|67001|7500|7500;andover|67002|8500|6500;anthony|67003|7000|6500;arcadia|66711|7500|7500;argonia|67004|8500|7500;arkansascity|67005|8500|6500;arlington|67514|8500|7500;arma|66712|8500|7500;arnold|67515|6500|6500;ashland|67831|6500|6500;assaria|67416|8000|8000;atchison|66002|8500|7500;athol|66932|8500|8500;atlanta|67008|6500|6500;attica|67009|8500|6500;atwood|67730|8500|8500;auburn|66402|9350|7850;augusta|67010|8500|6500;aurora|67417|7500|7500;axtell|66403|8000|7000;baileyville|66404|8000|8000;baldwincity|66006|9250|7750;barnard|67418|7500|7500;barnes|66933|7500|7500;bartlett|67332|7750|7750;basehor|66007|9000|7500;bassett|66749|7750|7750;baxtersprings|66713|10000|8000;bazine|67516|6500|6500;beattie|66406|7000|7000;beaumont|67012|6500|6500;beeler|67518|6500|6500;belaire|67220|7500|7500;belleplaine|67013|8500|7500;belleville|66935|9000|8500;beloit|67420|8500|7500;belpre|67519|7875|7875;belvue|66407|7500|7500;bendena|66008|8500|8500;benedict|66714|7500|7500;bennington|67422|8500|7500;bentley|67016|7500|7500;benton|67017|8500|6500;bern|66408|8000|8000;berryton|66409|7850|7850;beverly|67423|8500|7500;birdcity|67731|8500|8500;bison|67520|6500|6500;bluemound|66010|7500|7500;bluerapids|66411|9000|7000;bluffcity|67018|6500|6500;bogue|67625|7500|7500;bonnersprings|66226|9725|7975;bonnersprings|66012|9250|7500;bonnersprings|66012|9250|7500;bremen|66412|7000|7000;brewster|67732|8250|8250;bronson|66716|9150|8150;brookville|67425|8000|8000;brownell|67521|6500|6500;bucklin|67834|8500|7500;bucyrus|66013|8000|8000;buffalo|66717|7500|7500;buhler|67522|8500|7500;bunkerhill|67626|8500|8500;burden|67019|7500|6500;burdett|67523|8500|8500;burdick|66838|7500|7500;burlingame|66413|9000|7500;burlington|66839|8500|6500;burns|66840|7500|7500;burroak|66936|7500|7500;burrton|67020|9500|8500;bushong|66833|7500|7500;bushton|67427|7500|7500;byers|67021|8250|8250;caldwell|67022|8500|7500;cambridge|67023|6500|6500;caney|67333|9500|6500;canton|67428|9500|8500;carbondale|66414|9500|7500;carlton|67448|8250|8250;cassoday|66842|6500|6500;catharine|67627|7000|7000;cawkercity|67430|8500|7500;cedar|67628|8500|8500;cedarpoint|66843|7500|7500;cedarvale|67024|8500|7500;centerville|66014|7500|7500;centralia|66415|8000|8000;chanute|66720|9500|8250;chapman|67431|9250|8250;chase|67524|8000|7500;chautauqua|67334|7500|7500;cheney|67025|7500|7500;cherokee|66724|9500|8000;cherokee|66724|9000|7500;cherryvale|67335|9500|6500;chetopa|67336|9250|7750;cimarron|67835|8750|7500;circleville|66416|8150|8150;claflin|67525|8250|7500;claycenter|67432|9500|7500;clayton|67629|7500|7500;clayton|67629|8250|8250;clearviewcity|66019|7975|7975;clearwater|67026|8500|7500;clifton|66937|8500|7500;clifton|66937|8500|7500;climax|67137|7500|7500;clyde|66938|7500|7500;coats|67028|8250|8250;coffeyville|67337|9500|6500;colby|67701|9000|8250;coldwater|67029|8500|6500;collyer|67631|8500|7500;colony|66015|8000|7500;columbus|66725|9000|8000;colwich|67030|7500|7500;concordia|66901|8500|7500;conwaysprings|67031|10500|7500;coolidge|67836|8000|8000;copeland|67837|7500|7500;corning|66417|8000|8000;cottonwoodfalls|66845|8500|7500;councilgrove|66846|9200|7500;courtland|66939|8500|8500;coyville|66736|7500|7500;crestline|66728|8000|8000;cuba|66940|8500|8500;cullison|67124|8250|8250;culver|67484|7500|7500;cummings|66016|7500|7500;cunningham|67035|9000|8000;damar|67632|7000|7000;danville|67036|7500|6500;desoto|66018|9725|7975;desoto|66018|9250|7500;dearing|67340|8500|6500;deerfield|67838|8500|7500;delia|66418|8150|8150;delphos|67436|8500|7500;denison|66419|8150|8150;dennis|67341|7750|7750;denton|66017|8500|8500;derby|67037|8500|7500;dexter|67038|6500|6500;dighton|67839|8500|7500;dodgecity|67801|9000|7500;dodgecity|67843|9000|7500;dorrance|67634|8500|8500;douglass|67039|8500|6500;dover|66420|7850|7850;downs|67437|8500|8000;dresden|67635|7500|7500;dunlap|66846|7500|7500;durham|67438|7500|7500;dwight|66849|7500|7500;earlton|66720|8250|8250;eastborough|67206|7500|7500;easton|66020|8500|7500;edgerton|66021|9975|7975;edmond|67645|8250|8250;edna|67342|9750|7750;edson|67733|8750|8750;edwardsville|66113|10000|7500;effingham|66023|9500|7500;eldorado|67042|7500|6500;elbing|67041|6500|6500;elgin|67361|7500|7500;elkcity|67344|6500|6500;elkfalls|67345|7500|7500;elkhart|67950|8500|7500;ellinwood|67526|8500|7500;ellis|67637|9000|7000;ellsworth|67439|8750|7500;elmdale|66850|7500|7500;elsmore|66732|7750|7750;elwood|66024|9500|8500;emmett|66422|7500|7500;emporia|66801|8500|7500;englewood|67840|6500|6500;ensign|67841|7500|7500;enterprise|67441|8250|8250;erie|66733|9750|8250;esbon|66941|7500|7500;eskridge|66423|9000|8000;eudora|66025|9500|7750;eureka|67045|9500|7500;everest|66424|7500|7500;fairview|66425|8000|7500;fairway|66205|9975|7975;fallriver|67047|7500|7500;falun|67442|8000|8000;farlington|66734|7500|7500;florence|66851|8500|7500;fontana|66026|8500|8000;ford|67842|7500|7500;formoso|66942|7500|7500;fortleavenworth|66027|9500|7500;fortriley|66442|7750|7750;fortscott|66701|9650|8150;fostoria|66426|7500|7500;fowler|67844|8500|7500;frankfort|66427|8500|7000;franklin|66735|7500|7500;frederick|67444|7500|7500;fredonia|66736|10000|7500;freeport|67049|6500|6500;frontenac|66763|9500|7500;fulton|66738|8150|8150;galatia|67565|7500|7500;galena|66739|9000|8000;galesburg|66740|8250|8250;galva|67443|8500|8500;gardencity|67846|9450|8300;gardenplain|67050|8500|7500;gardner|66030|9475|7975;garfield|67529|8500|8500;garland|66741|8150|8150;garnett|66032|9000|7500;gas|66742|8750|7750;gaylord|67638|8500|8500;gem|67734|8250|8250;geneseo|67444|9500|7500;geudasprings|67051|6500|6500;geudasprings|67051|7500|7500;girard|66743|9000|7500;glade|67639|9000|7000;glasco|67445|8500|7500;glenelder|67446|8500|7500;goddard|67052|8500|7500;goessel|67053|7500|7500;goff|66428|8000|8000;goodland|67735|9000|8750;gorham|67640|8500|8500;gove|67736|8500|8500;grainfield|67737|8500|8500;grandviewplaza|66441|9750|7750;grantville|66429|7500|7500;greatbend|67530|8700|7500;greeley|66033|7500|7500;green|67447|7500|7500;greenleaf|66943|7500|7500;greensburg|67054|8500|7500;greenwich|67055|7500|7500;grenola|67346|7500|7500;gridley|66852|8500|6500;grinnell|67738|8750|8500;gypsum|67448|8000|8000;haddam|66944|7500|7500;halstead|67056|8500|8500;hamilton|66853|7500|7500;hamlin|66434|7500|7500;hanover|66945|7500|7500;hanston|67849|7500|7500;hardtner|67057|7500|7500;harper|67058|8500|6500;hartford|66854|8500|7500;harveyville|66431|8000|8000;havana|67347|6500|6500;haven|67543|7500|7500;havensville|66432|7500|7500;haviland|67059|7500|7500;hays|67601|9250|7000;haysville|67060|8500|7500;hazelton|67061|7500|7500;healy|67850|7500|7500;hepler|66746|7500|7500;herington|67449|10250|8250;herington|67449|9500|7500;herndon|67739|8500|8500;hesston|67062|8500|8500;hiawatha|66434|9000|7500;highland|66035|9500|8500;hillcity|67642|8500|7500;hillsboro|67063|8500|7500;hillsdale|66036|8000|8000;hoisington|67544|8250|7500;holcomb|67851|8800|8300;hollenberg|66946|7500|7500;holton|66436|8900|8150;holyrood|67450|7500|7500;home|66438|7000|7000;hope|67451|8250|8250;horace|67879|7500|7500;horton|66439|9500|7500;howard|67349|8500|7500;hoxie|67740|8500|8500;hoyt|66440|8150|8150;hudson|67545|7500|7500;hugoton|67951|9000|7500;humboldt|66748|9500|7750;hunnewell|67140|7500|7500;hunter|67452|7500|7500;huron|66041|7500|7500;hutchinson|67501|9000|7500;hutchinson|67502|9000|7500;hutchinson|67504|9000|7500;independence|67301|9500|6500;ingalls|67853|7500|7500;inman|67546|8500|8500;iola|66749|8750|7750;isabel|67065|7500|7500;iuka|67066|8250|8250;jamestown|66948|7500|7500;jennings|67643|7500|7500;jetmore|67854|10500|7500;jewell|66949|7500|7500;johnsoncity|67855|7500|7500;junctioncity|66441|9750|7750;kanopolis|67454|8500|7500;kanorado|67741|10750|8750;kansascity|66101|9125|9125;kansascity|66102|9125|9125;kansascity|66103|9125|9125;kansascity|66104|9125|9125;kansascity|66105|9125|9125;kansascity|66106|9125|9125;kansascity|66109|9125|7500;kansascity|66110|9125|7500;kansascity|66111|9125|7500;kansascity|66112|9125|9125;kansascity|66115|9125|9125;kansascity|66117|9125|7500;kansascity|66118|9125|9125;kansascity|66119|9125|7500;kansascity|66160|9125|7500;kechi|67067|8500|7500;kendall|67857|8000|8000;kensington|66951|9250|8500;kincaid|66039|8500|7500;kingman|67068|9000|8000;kinsley|67547|8875|7875;kiowa|67070|8250|7500;kirwin|67644|7000|7000;kismet|67859|7750|7750;lacrosse|67548|9500|6500;lacygne|66040|9500|7500;laharpe|66751|9250|7750;labette|67356|7750|7750;lakecity|67071|7500|7500;lakequivira|66217|7975|7975;lakequivira|66217|7500|7500;lakin|67860|8500|7500;lamont|66855|7500|7500;lancaster|66041|7500|7500;lane|66042|9000|8000;langdon|67583|7500|7500;lansing|66043|9400|7500;larned|67550|9000|8500;latham|67072|7000|6500;latimer|67449|7500|7500;lawrence|66044|9350|7750;lawrence|66045|9350|7750;lawrence|66046|9350|7750;lawrence|66047|9350|7750;lawrence|66049|9350|7750;leroy|66857|7500|6500;leavenworth|66048|9500|7500;leawood|66206|9100|7975;leawood|66209|9100|7975;leawood|66211|9100|7975;leawood|66224|9100|7975;lebanon|66952|8500|8500;lebo|66856|8500|6500;lecompton|66050|9500|7750;lehigh|67073|7500|7500;lenexa|66210|9350|7975;lenexa|66214|9350|7975;lenexa|66215|9350|7975;lenexa|66216|9350|7975;lenexa|66217|9350|7975;lenexa|66219|9350|7975;lenexa|66220|9350|7975;lenexa|66227|9350|7975;lenexa|66285|9350|7975;lenexa|66286|9350|7975;lenora|67645|8250|8250;leon|67074|7500|6500;leona|66532|8500|8500;leonardville|66449|8200|7200;leoti|67861|8500|8500;levant|67743|8250|8250;lewis|67552|7875|7875;liberal|67901|9250|7750;liberal|67905|9250|7750;liberty|67351|6500|6500;liebenthal|67553|8000|6500;lincolncenter|67455|8500|7500;lincolnville|66858|7500|7500;lindsborg|67456|10000|8500;linn|66953|7500|7500;linnvalley|66040|8500|7500;linwood|66052|8500|7500;littleriver|67457|8500|7500;logan|67646|8000|7000;loneelm|66039|7500|7500;longisland|67647|7000|7000;longford|67458|8500|7500;longton|67352|7500|7500;lorraine|67459|7500|7500;lostsprings|66859|7500|7500;louisburg|66053|9500|8000;louisville|66547|7500|7500;lucas|67648|9500|8500;ludell|67744|8500|8500;luray|67649|10500|8500;lyndon|66451|9000|7500;lyons|67554|8500|7500;macksville|67557|7500|7500;madison|66860|7500|7500;mahaska|66955|7500|7500;maize|67101|8500|7500;manchester|67410|8250|8250;manhattan|66502|9450|7500;manhattan|66502|9150|7200;manhattan|66503|9150|7200;manhattan|66505|9150|9150;manhattan|66506|9150|9150;mankato|66956|8250|7500;manter|67862|7500|7500;maplecity|67102|6500|6500;maplehill|66507|8750|8000;mapleton|66754|9150|8150;marienthal|67863|8500|8500;marion|66861|8250|7500;marquette|67464|9500|8500;marysville|66508|8600|7000;matfieldgreen|66862|7500|7500;mayetta|66509|9650|8150;mayfield|67103|8000|7500;mcconnellafb|67221|7500|7500;mccracken|67556|6500|6500;mccune|66753|8500|7500;mcdonald|67745|8500|8500;mcfarland|66501|8000|8000;mclouth|66054|8500|7500;mcpherson|67460|9500|8500;meade|67864|8500|7500;medicinelodge|67104|8250|7500;melvern|66510|8500|7500;menlo|67753|8250|8250;meriden|66512|8000|7500;merriam|66202|9475|7975;merriam|66203|9475|7975;merriam|66204|9475|7975;milan|67105|7500|7500;milford|66514|7750|7750;milton|67106|7500|7500;miltonvale|67466|8500|7500;minneapolis|67467|8500|7500;minneola|67865|7500|6500;mission|66201|9725|7975;mission|66202|9725|7975;mission|66205|9725|7975;mission|66222|9725|7975;missionhills|66208|9225|7975;missionwoods|66205|8975|7975;moline|67353|7500|7500;montezuma|67867|9500|7500;monument|67747|8500|8500;moran|66755|8250|7750;morganville|67468|7500|7500;morland|67650|8500|7500;morrill|66515|7500|7500;morrowville|66958|7500|7500;moscow|67952|9500|7500;moundcity|66056|8500|7500;moundvalley|67354|8250|7750;moundridge|67107|9500|8500;mounthope|67108|8500|7500;mulberry|66756|7500|7500;mullinville|67109|8500|7500;mulvane|67110|8500|7500;mulvane|67110|8500|7500;munden|66959|8500|8500;murdock|67111|8000|8000;muscotah|66058|7500|7500;narka|66960|8500|8500;nashville|67112|8000|8000;natoma|67651|8000|8000;neal|66863|7500|7500;nekoma|67559|6500|6500;neodesha|66757|10500|7500;neoshofalls|66758|7500|7500;neoshorapids|66864|8500|7500;nesscity|67560|8500|6500;netawaka|66516|8150|8150;newalbany|66759|7500|7500;newcambria|67470|8000|8000;newcentury|66031|7975|7975;newstrawn|66839|6500|6500;newton|67114|8500|8500;nickerson|67561|8500|7500;niotaze|67355|7500|7500;norcatur|67653|7500|7500;northnewton|67117|8500|8500;norton|67654|9500|8250;nortonville|66060|7500|7500;norway|66961|8500|8500;norwich|67118|8000|8000;oakhill|67432|8500|7500;oakley|67748|10000|8500;oakley|67748|9000|8500;oakley|67748|8750|8250;oberlin|67749|9000|7500;offerle|67563|7875|7875;ogallah|67656|7500|7500;ogden|66517|8200|7200;oketo|66518|7000|7000;olathe|66051|9475|7975;olathe|66061|9475|7975;olathe|66062|9475|7975;olathe|66063|9475|7975;olivet|66856|7500|7500;olmitz|67564|7500|7500;olpe|66865|8500|7500;olsburg|66520|8500|7500;onaga|66521|8500|7500;oneida|66522|8000|8000;opolis|66760|7500|7500;osagecity|66523|9000|7500;osawatomie|66064|9750|8000;osborne|67473|8000|8000;oskaloosa|66066|8500|7500;oswego|67356|9500|8000;oswego|67356|9250|7750;otis|67565|6500|6500;ottawa|66067|9500|8000;overbrook|66524|8500|7500;overlandpark|66062|9350|7975;overlandpark|66085|9350|7975;overlandpark|66201|9350|7975;overlandpark|66202|9350|7975;overlandpark|66203|9350|7975;overlandpark|66204|9350|7975;overlandpark|66207|9350|7975;overlandpark|66209|9350|7975;overlandpark|66210|9350|7975;overlandpark|66211|9350|7975;overlandpark|66212|9350|7975;overlandpark|66213|9350|7975;overlandpark|66214|9350|7975;overlandpark|66215|9350|7975;overlandpark|66221|9350|7975;overlandpark|66223|9350|7975;overlandpark|66224|9350|7975;overlandpark|66225|9350|7975;overlandpark|66251|9350|7975;overlandpark|66282|9350|7975;overlandpark|66283|9350|7975;oxford|67119|8500|7500;ozawkie|66070|8500|7500;palco|67657|8000|7000;palmer|66962|7500|7500;paola|66071|9250|8000;paradise|67658|8500|8500;park|67751|8500|8500;parkcity|67219|8500|7500;parker|66072|9500|7500;parkerfield|67005|6500|6500;parkerville|66872|7500|7500;parsons|67357|9250|7750;partridge|67566|7500|7500;pawneerock|67567|7500|7500;paxico|66526|9000|8000;peabody|66866|8500|7500;peck|67120|7500|7500;peck|67120|7500|7500;penalosa|67035|8000|8000;penokee|67659|7500|7500;perry|66073|8500|7500;peru|67360|7500|7500;pfeifer|67660|7500|7500;phillipsburg|67661|9000|7000;piedmont|67122|7500|7500;pierceville|67868|7800|8300;piqua|66761|7500|7500;pittsburg|66762|9000|7500;plains|67869|7500|7500;plainville|67663|9000|7000;pleasanton|66075|9500|7500;plevna|67568|7500|7500;pomona|66076|10000|8000;portis|67474|8000|8000;potter|66077|7500|7500;potwin|67123|7500|6500;powhattan|66527|7500|7500;prairieview|67664|7000|7000;prairievillage|66202|8975|7975;prairievillage|66204|8975|7975;prairievillage|66206|8975|7975;prairievillage|66207|8975|7975;prairievillage|66208|8975|7975;pratt|67124|9000|8250;prescott|66767|7500|7500;preston|67583|8250|8250;prettyprairie|67570|8500|7500;princeton|66078|10000|8000;protection|67127|8000|6500;quenemo|66528|7500|7500;quinter|67752|9500|8500;radium|67550|7500|7500;rago|67142|8000|8000;ramona|67475|7500|7500;randall|66963|7500|7500;randolph|66554|8200|7200;ransom|67572|7000|6500;rantoul|66079|8000|8000;raymond|67573|7500|7500;reading|66868|7500|7500;redfield|66769|8150|8150;republic|66964|8500|8500;reserve|66434|7500|7500;rexford|67753|8250|8250;richfield|67953|7500|7500;richmond|66080|8250|8000;riley|66531|8200|7200;riverton|66770|8000|8000;robinson|66532|7500|7500;rock|67131|6500|6500;roelandpark|66205|9475|7975;rolla|67954|9500|7500;rosalia|67132|6500|6500;rosehill|67133|7500|6500;roseland|66773|8000|8000;rossville|66533|8850|7850;roxbury|67476|8000|8500;rozel|67574|8500|8500;rushcenter|67575|6500|6500;russell|67665|9250|8500;russellsprings|67764|8500|8500;sabetha|66534|8500|7500;sabetha|66534|9000|8000;stfrancis|67756|9500|8500;stgeorge|66535|9000|7500;stjohn|67576|8500|7500;stmarys|66536|8500|7500;stmarys|66536|9000|8000;stpaul|66771|9250|8250;salina|67401|9250|8000;salina|67402|9250|8000;satanta|67870|8000|7000;savonburg|66772|7750|7750;sawyer|67134|8250|8250;scammon|66773|9000|8000;scandia|66966|8500|8500;schoenchen|67667|7000|7000;scottcity|67871|9000|8500;scottsville|67420|7500|7500;scranton|66537|8500|7500;sedan|67361|9000|7500;sedgwick|67135|9000|8500;sedgwick|67135|8000|7500;selden|67757|8500|8500;seneca|66538|9000|8000;severance|66087|8500|8500;severy|67137|8500|7500;seward|67576|7500|7500;sharon|67138|7500|7500;sharonsprings|67758|7500|7500;shawnee|66203|9600|7975;shawnee|66216|9600|7975;shawnee|66217|9600|7975;shawnee|66218|9600|7975;shawnee|66226|9600|7975;shawnee|66250|9600|7975;shawnee|66276|9600|7975;shawnee|66286|9600|7975;silverlake|66539|8850|7850;simpson|67478|7500|7500;simpson|67478|7500|7500;smithcenter|66967|9500|8500;smolan|67456|8000|8000;soldier|66540|8150|8150;solomon|67480|9250|8250;southhaven|67140|7500|7500;southhutchinson|67505|8250|7500;spearville|67876|7500|7500;speed|67661|8000|7000;spivey|67142|9000|8000;springhill|66083|9475|7975;springhill|66083|9500|8000;stafford|67578|9500|7500;stark|66775|8250|8250;sterling|67579|8500|7500;stilwell|66085|7975|7975;stockton|67669|9500|7000;strongcity|66869|9500|7500;sublette|67877|8250|7000;summerfield|66541|7000|7000;suncity|67143|7500|7500;susank|67544|7500|7500;sycamore|67363|6500|6500;sylvangrove|67481|7500|7500;sylvia|67581|8000|7500;syracuse|67878|9000|8000;talmage|67482|8250|8250;tampa|67483|7500|7500;tecumseh|66542|7850|7850;tescott|67484|7500|7500;thayer|66776|9500|8250;thehighlands|67502|7500|7500;timken|67575|6500|6500;tipton|67485|8500|7500;tonganoxie|66086|9250|7500;topeka|66601|9350|9350;topeka|66603|9350|9350;topeka|66604|9350|9350;topeka|66605|9350|7850;topeka|66606|9350|9350;topeka|66607|9350|7850;topeka|66608|9350|9350;topeka|66609|9350|7850;topeka|66610|9350|7850;topeka|66611|9350|9350;topeka|66612|9350|9350;topeka|66614|9350|7850;topeka|66615|9350|7850;topeka|66616|9350|7850;topeka|66617|9350|7850;topeka|66618|9350|7850;topeka|66619|9350|7850;topeka|66620|9350|7850;topeka|66621|9350|7850;topeka|66622|9350|7850;topeka|66624|9350|7850;topeka|66625|9350|7850;topeka|66626|9350|7850;topeka|66628|9350|7850;topeka|66629|9350|7850;topeka|66634|9350|7850;topeka|66636|9350|7850;topeka|66637|9350|7850;topeka|66638|9350|7850;topeka|66642|9350|7850;topeka|66647|9350|7850;topeka|66652|9350|7850;topeka|66653|9350|7850;topeka|66658|9350|7850;topeka|66667|9350|7850;topeka|66675|9350|7850;topeka|66683|9350|7850;topeka|66686|9350|7850;topeka|66692|9350|7850;topeka|66699|9350|7850;toronto|66777|8000|7500;towanda|67144|8500|6500;treece|66778|8000|8000;tribune|67879|7500|7500;troy|66087|9500|8500;turon|67583|7500|7500;tyro|67364|6500|6500;udall|67146|7500|6500;ulysses|67880|8500|6500;uniontown|66779|9150|8150;utica|67584|7500|6500;valleycenter|67147|8500|7500;valleyfalls|66088|9500|7500;vassar|66543|7500|7500;vermillion|66544|7000|7000;victoria|67671|8000|7000;vining|66937|7500|7500;vining|66937|7500|7500;viola|67149|7500|7500;virgil|66870|7500|7500;wakarusa|66546|7850|7850;wakeeney|67672|8500|7500;wakefield|67487|8500|7500;waldo|67673|8500|8500;waldron|67150|6500|6500;walker|67674|7500|7500;wallace|67761|7500|7500;walnut|66780|7500|7500;walton|67151|8500|8500;wamego|66547|9250|7500;washington|66968|8500|7500;waterville|66548|8500|7000;wathena|66090|9500|8500;waverly|66871|7500|6500;webber|66970|7500|7500;weir|66781|9000|8000;welda|66091|7500|7500;wellington|67152|8500|7500;wellsville|66092|9500|8000;weskan|67762|7500|7500;westmineral|66782|8000|8000;westmoreland|66549|10000|7500;westphalia|66093|7500|7500;westwood|66205|9475|7975;westwoodhills|66205|8975|7975;wetmore|66550|8000|8000;wheaton|66521|7500|7500;whitecity|66872|7500|7500;whitecloud|66094|9500|8500;whitewater|67154|7500|6500;whiting|66552|8150|8150;wichita|67201|7500|7500;wichita|67202|7500|7500;wichita|67203|7500|7500;wichita|67204|7500|7500;wichita|67205|7500|7500;wichita|67206|7500|7500;wichita|67207|7500|7500;wichita|67208|7500|7500;wichita|67209|7500|7500;wichita|67210|7500|7500;wichita|67211|7500|7500;wichita|67212|7500|7500;wichita|67213|7500|7500;wichita|67214|7500|7500;wichita|67215|7500|7500;wichita|67216|7500|7500;wichita|67217|7500|7500;wichita|67218|7500|7500;wichita|67219|7500|7500;wichita|67220|7500|7500;wichita|67223|7500|7500;wichita|67226|7500|7500;wichita|67227|7500|7500;wichita|67228|7500|7500;wichita|67230|7500|7500;wichita|67231|7500|7500;wichita|67232|7500|7500;wichita|67233|7500|7500;wichita|67235|7500|7500;wichita|67236|7500|7500;wichita|67251|7500|7500;wichita|67256|7500|7500;wichita|67257|7500|7500;wichita|67259|7500|7500;wichita|67260|7500|7500;wichita|67275|7500|7500;wichita|67276|7500|7500;wichita|67277|7500|7500;wichita|67278|7500|7500;willard|66615|8600|7850;willard|66615|8750|8000;williamsburg|66095|9000|8000;willis|66434|7500|7500;willowbrook|67504|7500|7500;wilmore|67155|7500|6500;wilsey|66873|7500|7500;wilson|67490|8500|7500;winchester|66097|8000|7500;windom|67491|8500|8500;winfield|67156|8500|6500;winona|67764|8500|8500;woodbine|67492|8250|8250;woodston|67675|7000|7000;wright|67882|7500|7500;yatescenter|66783|9500|7500;yoder|67585|7500|7500;zenda|67159|8000|8000;zurich|67663|7000|7000';
const KS_RATE_ROWS = KS_RATES.split(';').map((r) => { const [c, z, i] = r.split('|'); return { c, z, i: Number(i) }; });
function ksNorm(city) { return String(city || '').toLowerCase().replace(/saint /g, 'st ').replace(/st\./g, 'st ').replace(/[^a-z]/g, ''); }
function ksTaxRate(city, zip) {
  const c = ksNorm(city), z = String(zip || '').slice(0, 5);
  const max = (rows) => rows.reduce((m, r) => Math.max(m, r.i), 0);
  const exact = KS_RATE_ROWS.find((r) => r.c === c && r.z === z);
  if (exact) return exact.i;
  const byCity = KS_RATE_ROWS.filter((r) => r.c === c);
  if (byCity.length) return max(byCity);
  const byZip = KS_RATE_ROWS.filter((r) => r.z === z);
  if (byZip.length) return max(byZip);
  const byArea = KS_RATE_ROWS.filter((r) => r.z.slice(0, 3) === z.slice(0, 3));
  return byArea.length ? max(byArea) : max(KS_RATE_ROWS);
}
function ksPercent(milli) { return (milli / 1000).toFixed(3).replace(/0+$/, '').replace(/\.$/, ''); }

// Ship-to address from the gallery cart: trimmed, capped, US only. Returns null when absent, throws when invalid.
function checkoutAddress(a) {
  if (a == null) return null;
  if (typeof a !== 'object') throw new Error('Enter your shipping address');
  const t = (v, n) => String(v ?? '').trim().slice(0, n);
  const out = { name: t(a.name, 100), line1: t(a.line1, 100), line2: t(a.line2, 100), city: t(a.city, 60), state: t(a.state, 2).toUpperCase(), zip: t(a.zip, 10) };
  if (!out.name || !out.line1 || !out.city) throw new Error('Enter your name and street address');
  if (!/^[A-Z]{2}$/.test(out.state)) throw new Error('Choose a state');
  if (!/^\d{5}(-\d{4})?$/.test(out.zip)) throw new Error('Enter a 5-digit zip code');
  return out;
}

// POST /quote { items: [{ variation_id }], zip, state, city } → the cart's shipping and Kansas tax, in cents, priced from
// Square so the cart shows what checkout will charge. Kansas tax: the ship-to rate from KS_RATES (city + ZIP).
async function quote(body) {
  const items = Array.isArray(body?.items) ? body.items.slice(0, 50) : [];
  const zip = String(body?.zip || '').trim();
  const state = String(body?.state || '').trim().toUpperCase();
  const city = String(body?.city || '').trim().slice(0, 60);
  if (!items.length) return err('No items in cart', 400);
  if (!/^\d{5}(-\d{4})?$/.test(zip)) return err('Enter a 5-digit zip code', 400);
  const lines = await checkoutLines(items);
  const subtotal = lines.reduce((sum, l) => sum + l.cents, 0);
  const shipping = shipCents(lines.map((l) => l.size), zip);
  const rate = state === 'KS' ? ksTaxRate(city, zip) : 0;
  const tax = rate ? regTaxCents(subtotal, rate) : 0;
  return ok({ subtotal, shipping, tax, taxRate: rate ? ksPercent(rate) : null, total: subtotal + shipping + tax, zone: uspsZone(zip), weightOz: shipWeightOz(lines.map((l) => l.size)) });
}

async function checkout(body) {
  const { items } = body;
  if (!items || !items.length) return err('No items in cart', 400);
  let address;
  try { address = checkoutAddress(body.address); } catch (e) { return err(e.message, 400); }
  const nameParts = address ? address.name.split(/\s+/) : [];
  // With an address, shipping is worked out here (USPS by zone and weight) and passed to Square as the order's shipping.
  const shipping = address ? shipCents((await checkoutLines(items)).map((l) => l.size), address.zip) : 0;

  const lineItems = items.map(item => ({
    quantity: '1',
    catalog_object_id: item.variation_id,
  }));

  const idempotencyKey = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const linkRes = await squarePost('/v2/online-checkout/payment-links', {
    idempotency_key: idempotencyKey,
    order: {
      location_id: SQUARE_LOC,
      line_items:  lineItems,
      ...(address?.state === 'KS' ? { taxes: [{ uid: 'ks-sales-tax', name: 'Kansas sales tax', percentage: ksPercent(ksTaxRate(address.city, address.zip)), scope: 'ORDER' }] } : {}),
    },
    checkout_options: {
      ask_for_shipping_address: true,
      redirect_url: 'https://davidnicholsonart.com/gallery.html?success=1',
      ...(shipping ? { shipping_fee: { name: 'USPS Ground Advantage', charge: { amount: shipping, currency: 'USD' } } } : {}),
    },
    ...(address ? { pre_populated_data: { buyer_address: {
      address_line_1: address.line1,
      ...(address.line2 ? { address_line_2: address.line2 } : {}),
      locality: address.city,
      administrative_district_level_1: address.state,
      postal_code: address.zip,
      country: 'US',
      first_name: nameParts.length > 1 ? nameParts.slice(0, -1).join(' ') : nameParts[0],
      ...(nameParts.length > 1 ? { last_name: nameParts[nameParts.length - 1] } : {}),
    } } } : {}),
  });

  if (linkRes.errors) {
    console.error('Square payment link error:', linkRes.errors);
    return err(linkRes.errors[0]?.detail || 'Failed to create payment link', 502);
  }

  const checkoutUrl = linkRes.payment_link?.url;
  if (!checkoutUrl) return err('No checkout URL returned from Square', 502);

  const squareOrder = linkRes.related_resources?.orders?.[0];
  if (squareOrder) saveOrder(squareOrder).catch(e => console.error('DynamoDB saveOrder error:', e));

  return ok({ checkout_url: checkoutUrl });
}

// ── Online sale logging (gallery.html payment-link orders) ──
// Server-side sweep: no dependence on the customer's browser coming back. Runs at the start of every
// admin load (adminGetPaintings) and on the monthly scheduled task. Asks Square for paid, shipped orders
// at the online location since ONLINE_LOG_SINCE and logs any that aren't in dna-sales yet.
// Idempotent: sale IDs derive from the order ID (sq_{orderId}_{n}) with conditional puts.
// Orders before ONLINE_LOG_SINCE were logged by hand (Sept 12 + Sept 21 2026) — don't move it earlier.
const ONLINE_LOG_SINCE = '2026-09-22T00:00:00Z';

function isPaidOnlineOrder(order) {
  if (!order || order.location_id !== SQUARE_LOC || order.state === 'CANCELED') return false;
  if (!(order.fulfillments || []).some(f => f.type === 'SHIPMENT')) return false;   // fair/register orders have no shipment
  if ((order.refunds || []).length) return false;                                   // refunded before it was ever synced
  return (order.tenders || []).length > 0 && order.net_amount_due_money?.amount === 0;
}

async function logOnlineOrder(order) {
  const orderId = order.id;
  const ship = order.fulfillments.find(f => f.type === 'SHIPMENT');
  const paidAt = order.tenders[0].created_at || order.created_at;
  const lineItems = (order.line_items || []).filter(li => li.catalog_object_id);
  const uniq = [...new Set(lineItems.map(li => li.catalog_object_id))];
  const cat = uniq.length ? await squarePost('/v2/catalog/batch-retrieve', { object_ids: uniq }) : { objects: [] };
  const itemIdByVar = {};
  for (const o of (cat.objects || [])) if (o.type === 'ITEM_VARIATION') itemIdByVar[o.id] = o.item_variation_data?.item_id;

  const idx = await regPaintingIndex();
  const date = new Date(paidAt).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const shipState = String(ship.shipment_details?.recipient?.address?.administrative_district_level_1 || '').toUpperCase().slice(0, 3);
  const syncedAt = new Date().toISOString();   // admin.html shows a "new online sale" alert for rows newer than the last "Got it" (__config__.onlineSeen)
  let logged = 0, already = 0, n = 0;
  const unmatched = [];
  for (const li of lineItems) {
    const qty = Math.max(1, parseInt(li.quantity, 10) || 1);
    const unitCents = li.base_price_money?.amount || 0;
    const lineTaxCents = li.total_tax_money?.amount || 0;   // Kansas tax on KS-shipped orders (Dec 6 2026); 0 otherwise
    const size = regSizeOf(li.variation_name, unitCents);
    const itemId = itemIdByVar[li.catalog_object_id];
    const painting = (itemId && idx.bySquare[itemId]) || idx.byTitle[regNormTitle(li.name)];
    for (let u = 0; u < qty; u++, n++) {
      if (!painting) { unmatched.push(li.name); continue; }
      const sale = {
        id: `sq_${orderId}_${n}`,
        paintingId: painting.id,
        date,
        type: size,
        channel: 'online',
        price: unitCents / 100,
        // Split the line's tax across its units; the last unit takes the leftover cent so the rows add up to Square's figure
        ...(lineTaxCents ? { tax: (u === qty - 1 ? lineTaxCents - Math.floor(lineTaxCents / qty) * (qty - 1) : Math.floor(lineTaxCents / qty)) / 100 } : {}),
        squareTxn: orderId,
        // Ship-to state, kept separate from `state` (which means the fair's state for fair sales)
        ...(shipState ? { shipState } : {}),
        syncedAt,
      };
      try {
        await dynamo.send(new PutCommand({ TableName: SALES_TABLE, Item: sale, ConditionExpression: 'attribute_not_exists(id)' }));
      } catch (e) {
        if (e.name === 'ConditionalCheckFailedException') { already++; continue; }
        throw e;
      }
      await noteStockChange(sale.id, await takePrintStock(painting.id, size, 'Online'));
      logged++;
    }
  }
  if (unmatched.length) console.warn('Online order lines not matched to a painting', orderId, unmatched);
  // Marker: this order has been handled. The sync checks this (not the sale rows), so deleting or editing a
  // synced sale in admin — e.g. after a refund — never causes it to be re-logged. paintingId '__sync__' matches
  // no painting, so admin never displays it.
  await dynamo.send(new PutCommand({ TableName: SALES_TABLE, Item: { id: `sync_${orderId}`, paintingId: '__sync__', squareTxn: orderId, syncedAt, logged, unmatched } }));
  return { logged, already, unmatched };
}

async function syncOnlineOrders() {
  const orders = [];
  let cursor;
  for (let page = 0; page < 5; page++) {
    const res = await squarePost('/v2/orders/search', {
      location_ids: [SQUARE_LOC],
      limit: 100,
      ...(cursor ? { cursor } : {}),
      query: {
        filter: {
          state_filter: { states: ['OPEN', 'COMPLETED'] },
          fulfillment_filter: { fulfillment_types: ['SHIPMENT'] },
          date_time_filter: { created_at: { start_at: ONLINE_LOG_SINCE } },
        },
        sort: { sort_field: 'CREATED_AT', sort_order: 'ASC' },
      },
    });
    if (res.errors) { console.error('Online order sync: search failed', res.errors); break; }
    orders.push(...(res.orders || []));
    cursor = res.cursor;
    if (!cursor) break;
  }
  let logged = 0;
  for (const order of orders.filter(isPaidOnlineOrder)) {
    // Skip orders already handled (marker written by logOnlineOrder)
    const done = await dynamo.send(new GetCommand({ TableName: SALES_TABLE, Key: { id: `sync_${order.id}` } }));
    if (done.Item) continue;
    logged += (await logOnlineOrder(order)).logged;
  }
  if (logged) console.log('Online order sync: logged', logged, 'sale(s)');
  return logged;
}

async function cartRedirect(queryParams) {
  let lineItems = [];

  if (queryParams?.products) {
    let items;
    try { items = JSON.parse(queryParams.products); } catch { items = []; }
    for (const item of items) {
      if (!item.id) continue;
      const lastUnderscore = item.id.lastIndexOf('_');
      if (lastUnderscore === -1) continue;
      const variationId = item.id.slice(lastUnderscore + 1);
      const qty = Math.max(1, parseInt(item.quantity) || 1);
      for (let i = 0; i < qty; i++) {
        lineItems.push({ quantity: '1', catalog_object_id: variationId });
      }
    }
  }

  if (!lineItems.length && queryParams?.product_id) {
    const lastUnderscore = queryParams.product_id.lastIndexOf('_');
    if (lastUnderscore !== -1) {
      const variationId = queryParams.product_id.slice(lastUnderscore + 1);
      lineItems.push({ quantity: '1', catalog_object_id: variationId });
    }
  }

  if (!lineItems.length) {
    return { statusCode: 302, headers: { ...CORS, Location: 'https://davidnicholsonart.com/gallery.html' }, body: '' };
  }

  const idempotencyKey = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const linkRes = await squarePost('/v2/online-checkout/payment-links', {
    idempotency_key: idempotencyKey,
    order: { location_id: SQUARE_LOC, line_items: lineItems },
    checkout_options: {
      ask_for_shipping_address: true,
      redirect_url: 'https://davidnicholsonart.com/gallery.html?success=1',
    },
  });

  if (linkRes.errors) {
    console.error('Square cart redirect error:', linkRes.errors);
    return { statusCode: 302, headers: { ...CORS, Location: 'https://davidnicholsonart.com/gallery.html' }, body: '' };
  }

  const checkoutUrl = linkRes.payment_link?.url;
  if (!checkoutUrl) {
    return { statusCode: 302, headers: { ...CORS, Location: 'https://davidnicholsonart.com/gallery.html' }, body: '' };
  }

  const squareOrder = linkRes.related_resources?.orders?.[0];
  if (squareOrder) saveOrder(squareOrder).catch(e => console.error('DynamoDB saveOrder error:', e));

  return { statusCode: 302, headers: { ...CORS, Location: checkoutUrl }, body: '' };
}

// ── Admin: Paintings ──

async function adminGetPaintings(cors) {
  // Log any paid online (gallery) orders first so they show in this load's sales + stock.
  // Never let a Square hiccup block admin: failures are logged and the load continues; capped at 8s.
  // Etsy orders the same way, side by side with Square under the same 8s cap; either failing never blocks the other.
  const capped = (p, label) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000))])
    .catch(e => console.error(label + ' sync skipped:', e.message));
  await Promise.all([capped(syncOnlineOrders(), 'Online order'), capped(syncEtsyOrders(), 'Etsy order')]);

  const [paintingsRes, salesRes, squareRes, configRes] = await Promise.all([
    dynamo.send(new ScanCommand({ TableName: PAINTINGS_TABLE })),
    dynamo.send(new ScanCommand({ TableName: SALES_TABLE })),
    squareGet(`/v2/catalog/list?types=ITEM&location_id=${SQUARE_LOC}`),
    dynamo.send(new GetCommand({ TableName: PAINTINGS_TABLE, Key: { id: '__config__' } })),
  ]);

  function normTitle(t) { return (t || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

  // Build Square catalog map — keyed by both Square item ID and normalized title
  // Skips originals-only items (single "Default Title" variation)
  const squareById = {};    // squareItemId → square data
  const squareByTitle = {}; // normTitle    → square data
  for (const obj of (squareRes.objects || [])) {
    const item = obj.item_data;
    if (!item?.name) continue;
    const variations = item.variations || [];
    if (variations.length === 1 && variations[0].item_variation_data?.name === 'Default Title') continue;

    const attrs = obj.custom_attribute_values || {};
    function getAttr(name) {
      for (const val of Object.values(attrs)) {
        if (val.name === name) {
          if (val.boolean_value !== undefined) return val.boolean_value;
          return val.string_value ?? val.number_value ?? null;
        }
      }
      return null;
    }

    const squareData = {
      squareId:     obj.id,
      title:        item.name,
      originalAvail: getAttr('Original Available') === true,
      marketItem:   getAttr('Market Item') === true,
      year:         getAttr('Year') || extractYear(obj) || '',
      width:        parseFloat(getAttr('Width')) || null,
      height:       parseFloat(getAttr('Height')) || null,
      medium:       getAttr('Medium') || '',
    };

    squareById[obj.id]              = squareData;
    squareByTitle[normTitle(item.name)] = squareData;
  }

  const salesByPainting = {};
  for (const s of (salesRes.Items || [])) {
    if (!salesByPainting[s.paintingId]) salesByPainting[s.paintingId] = [];
    salesByPainting[s.paintingId].push(s);
  }

  // Map existing DynamoDB records, matching Square by ID first, then title
  // If matched by title and no squareId stored yet, back-fill it in DynamoDB
  const matchedSquareIds = new Set();
  const backfillPromises = [];

  const paintings = (paintingsRes.Items || [])
    .filter(p => p.id !== '__config__' && p.type !== 'priceList')
    .map(p => {
      const sq = (p.squareId && squareById[p.squareId])
        || squareByTitle[normTitle(p.title)]
        || null;

      if (sq) {
        matchedSquareIds.add(sq.squareId);
        // Back-fill squareId onto DynamoDB record if missing
        if (!p.squareId) {
          backfillPromises.push(
            dynamo.send(new PutCommand({
              TableName: PAINTINGS_TABLE,
              Item: { ...p, squareId: sq.squareId },
            }))
          );
        }
      }

      return {
        ...p,
        squareId:     sq?.squareId ?? p.squareId ?? null,
        sales:        salesByPainting[p.id] || [],
        originalAvail: sq ? sq.originalAvail : null,
        medium:       sq?.medium || p.medium || '',
      };
    });

  // Auto-create DynamoDB records for Square items with no match
  const autoCreatePromises = [];
  for (const sq of Object.values(squareById)) {
    if (matchedSquareIds.has(sq.squareId)) continue;
    if (sq.marketItem) continue;
    const id   = 'p' + Date.now() + Math.floor(Math.random() * 1000);
    const item = {
      id,
      squareId: sq.squareId,
      title:    sq.title,
      year:     sq.year || '',
      month:    '',
      width:    sq.width || 0,
      height:   sq.height || 0,
      medium:   sq.medium || '',
      stock:    { large: 0, small: 0 },
      momsHas:  false,
    };
    paintings.push({
      ...item,
      sales:        [],
      originalAvail: sq.originalAvail,
    });
    autoCreatePromises.push(
      dynamo.send(new PutCommand({ TableName: PAINTINGS_TABLE, Item: item }))
    );
  }

  // Fire DynamoDB writes in background — don't block the response
  await Promise.all([...backfillPromises, ...autoCreatePromises]);

  const rate = configRes.Item?.rate ?? 1.10;
  const printCostSmall = configRes.Item?.printCostSmall ?? 5;
  const printCostLarge = configRes.Item?.printCostLarge ?? 12;
  const irsRates = configRes.Item?.irsRates || {};
  const onlineSeen = configRes.Item?.onlineSeen || '';
  return ok({ paintings, rate, printCostSmall, printCostLarge, irsRates, onlineSeen }, cors);
}

async function adminAddPainting(body, cors) {
  const { title, month, year, width, height, stock, momsHas, atGallery, galleryStockNo, priceOverride } = body;
  if (!title || !year || !width || !height) return err('Missing required fields', 400, cors);
  const id = 'p' + Date.now();
  const item = { id, title, month: month || '', year, width, height, stock: stock || { large: 0, small: 0 }, momsHas: !!momsHas, atGallery: atGallery || '', galleryStockNo: galleryStockNo || '' };
  if (priceOverride != null && !isNaN(priceOverride)) item.priceOverride = Number(priceOverride);
  await dynamo.send(new PutCommand({ TableName: PAINTINGS_TABLE, Item: item }));
  return ok({ painting: item }, cors);
}

async function adminUpdatePainting(id, body, cors) {
  const { title, month, year, width, height, stock, momsHas, atGallery, galleryStockNo, priceOverride } = body;
  if (!title || !year || !width || !height) return err('Missing required fields', 400, cors);
  const item = { id, title, month: month || '', year, width, height, stock: stock || { large: 0, small: 0 }, momsHas: !!momsHas, atGallery: atGallery || '', galleryStockNo: galleryStockNo || '' };
  if (priceOverride != null && !isNaN(priceOverride)) item.priceOverride = Number(priceOverride);
  await dynamo.send(new PutCommand({ TableName: PAINTINGS_TABLE, Item: item }));
  return ok({ painting: item }, cors);
}

// ── Price Lists (named alternate price sets, e.g. "Fair pricing" vs "Online") ──
// Stored as items in the paintings table with id prefix 'pricelist_' so no new
// table/infra is needed. Shape: { id, type:'priceList', name, prices:{paintingId:price}, createdAt, updatedAt }
async function adminGetPriceLists(cors) {
  const res = await dynamo.send(new ScanCommand({ TableName: PAINTINGS_TABLE }));
  const lists = (res.Items || []).filter(p => p.type === 'priceList');
  lists.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  return ok({ priceLists: lists }, cors);
}

async function adminAddPriceList(body, cors) {
  const { name, prices } = body;
  if (!name || !name.trim()) return err('Name is required', 400, cors);
  if (!prices || typeof prices !== 'object') return err('Missing prices', 400, cors);
  const id = 'pricelist_' + Date.now();
  const item = { id, type: 'priceList', name: name.trim(), prices, createdAt: new Date().toISOString() };
  await dynamo.send(new PutCommand({ TableName: PAINTINGS_TABLE, Item: item }));
  return ok({ priceList: item }, cors);
}

async function adminUpdatePriceList(id, body, cors) {
  const existing = await dynamo.send(new GetCommand({ TableName: PAINTINGS_TABLE, Key: { id } }));
  if (!existing.Item || existing.Item.type !== 'priceList') return err('Price list not found', 404, cors);
  const { name, prices } = body;
  const item = {
    ...existing.Item,
    name: name != null && name.trim() ? name.trim() : existing.Item.name,
    prices: prices && typeof prices === 'object' ? prices : existing.Item.prices,
    updatedAt: new Date().toISOString(),
  };
  await dynamo.send(new PutCommand({ TableName: PAINTINGS_TABLE, Item: item }));
  return ok({ priceList: item }, cors);
}

async function adminDeletePriceList(id, cors) {
  await dynamo.send(new DeleteCommand({ TableName: PAINTINGS_TABLE, Key: { id } }));
  return ok({ deleted: true }, cors);
}

async function adminApplyPriceList(id, cors) {
  const res = await dynamo.send(new GetCommand({ TableName: PAINTINGS_TABLE, Key: { id } }));
  if (!res.Item || res.Item.type !== 'priceList') return err('Price list not found', 404, cors);
  const prices = res.Item.prices || {};
  const entries = Object.entries(prices);
  let applied = 0;
  for (const [paintingId, price] of entries) {
    const p = await dynamo.send(new GetCommand({ TableName: PAINTINGS_TABLE, Key: { id: paintingId } }));
    if (!p.Item || p.Item.type === 'priceList') continue;
    await dynamo.send(new PutCommand({ TableName: PAINTINGS_TABLE, Item: { ...p.Item, priceOverride: Number(price) } }));
    applied++;
  }
  return ok({ applied }, cors);
}

async function adminDeletePainting(id, cors) {
  await dynamo.send(new DeleteCommand({ TableName: PAINTINGS_TABLE, Key: { id } }));
  const salesRes = await dynamo.send(new QueryCommand({
    TableName: SALES_TABLE,
    IndexName: 'paintingId-index',
    KeyConditionExpression: 'paintingId = :pid',
    ExpressionAttributeValues: { ':pid': id },
  }));
  await Promise.all((salesRes.Items || []).map(s =>
    dynamo.send(new DeleteCommand({ TableName: SALES_TABLE, Key: { id: s.id } }))
  ));
  return ok({ deleted: true }, cors);
}

// ── Stock change log (David, Dec 5 2026) ──
// Every sale that takes a print out of stock records what changed on the sale row itself as
// stockChange: { where: 'home' | <gallery name>, size, from, to } — or { where, size, none: true }
// when there was nothing to take, or { where, size, error: true } when the write failed.
// Admin shows it on the sale, so a count can always be traced back to the sale that moved it.
async function takePrintStock(paintingId, size, logTag) {
  try {
    const r = await dynamo.send(new UpdateCommand({
      TableName: PAINTINGS_TABLE,
      Key: { id: paintingId },
      UpdateExpression: 'SET #stock.#sz = if_not_exists(#stock.#sz, :z) - :one',
      ConditionExpression: 'attribute_exists(#stock)',
      ExpressionAttributeNames: { '#stock': 'stock', '#sz': size },
      ExpressionAttributeValues: { ':z': 0, ':one': 1 },
      ReturnValues: 'UPDATED_NEW',
    }));
    const to = Number(r?.Attributes?.stock?.[size]);
    return Number.isFinite(to) ? { where: 'home', size, from: to + 1, to } : { where: 'home', size };
  } catch (e) {
    console.error(`${logTag} stock decrement failed`, paintingId, e.name);
    return { where: 'home', size, error: true };
  }
}
async function noteStockChange(saleId, change) {
  if (!change) return;
  try {
    await dynamo.send(new UpdateCommand({
      TableName: SALES_TABLE, Key: { id: saleId },
      UpdateExpression: 'SET stockChange = :c', ExpressionAttributeValues: { ':c': change },
    }));
  } catch (e) { console.error('Stock change note failed', saleId, e.name); }
}

async function adminAddSale(paintingId, body, cors) {
  const { date, type, channel, price, pct, net, state } = body;
  if (!type || !channel || price == null) return err('Missing required fields', 400, cors);
  const id = 's' + Date.now();
  const item = { id, paintingId, date: date || '', type, channel, price: Number(price) };
  if (state) item.state = state;
  if (channel === 'gallery') {
    item.pct = Number(pct);
    item.net = Number(net ?? price * (pct / 100));
  }
  await dynamo.send(new PutCommand({ TableName: SALES_TABLE, Item: item }));
  // Opt-in: decrement print stock server-side with an atomic update, so the painting record
  // isn't rewritten from client fields. Sent by the Sell window's Log sale, and by the
  // sale modal for gallery sales only (its other sales still decrement via a painting PUT).
  const isPrint = type === 'large' || type === 'small';
  if (body.decrementStock === true && isPrint && channel === 'gallery') {
    // A gallery sells from its own consignment stock (dna-gallery-stock) — main print stock
    // is left alone. The sale is already saved; a stock failure is reported, never thrown.
    const galleryName = String(body.galleryName || DEFAULT_GALLERY);
    let gs;
    try { gs = await reduceGalleryStock(paintingId, galleryName, type); }
    catch (e) { console.error('Gallery stock decrement failed', paintingId, galleryName, e.name, e.message); gs = { reduced: false, record: null, error: true }; }
    const field = type === 'large' ? 'stockLg' : 'stockSm';
    item.stockChange = gs.error ? { where: galleryName, size: type, error: true }
      : !gs.reduced ? { where: galleryName, size: type, none: true }
      : { where: galleryName, size: type, from: Number(gs.record[field]) + 1, to: Number(gs.record[field]) };
    await noteStockChange(id, item.stockChange);
    return ok({ sale: item, galleryStock: { galleryName, ...gs } }, cors);
  }
  if (body.decrementStock === true && isPrint) {
    item.stockChange = await takePrintStock(paintingId, type, 'Sale');
    await noteStockChange(id, item.stockChange);
  }
  return ok({ sale: item }, cors);
}

async function adminUpdateSale(paintingId, saleId, body, cors) {
  const { date, type, channel, price, pct, net, state } = body;
  if (!type || !channel || price == null) return err('Missing required fields', 400, cors);
  const item = { id: saleId, paintingId, date: date || '', type, channel, price: Number(price) };
  // Keep fields the edit modal doesn't know about (tax + Square transaction from Sell-window checkouts)
  const prev = (await dynamo.send(new GetCommand({ TableName: SALES_TABLE, Key: { id: saleId } }))).Item;
  if (prev?.tax != null) item.tax = prev.tax;
  if (prev?.squareTxn) item.squareTxn = prev.squareTxn;
  if (prev?.shipState) item.shipState = prev.shipState;   // online sync fields
  if (prev?.syncedAt)  item.syncedAt  = prev.syncedAt;
  if (prev?.etsyReceipt) item.etsyReceipt = prev.etsyReceipt;   // Etsy sync fields
  if (prev?.etsyFees != null) item.etsyFees = prev.etsyFees;
  if (prev?.stockChange) item.stockChange = prev.stockChange;   // stock change log
  if (state) item.state = state;
  if (channel === 'gallery') {
    item.pct = Number(pct);
    item.net = Number(net ?? price * (pct / 100));
  }
  await dynamo.send(new PutCommand({ TableName: SALES_TABLE, Item: item }));
  return ok({ sale: item }, cors);
}

async function adminDeleteSale(saleId, cors) {
  await dynamo.send(new DeleteCommand({ TableName: SALES_TABLE, Key: { id: saleId } }));
  return ok({ deleted: true }, cors);
}

async function adminGetConfig(cors) {
  const res = await dynamo.send(new GetCommand({ TableName: PAINTINGS_TABLE, Key: { id: '__config__' } }));
  return ok({
    rate: res.Item?.rate ?? 1.10,
    printCostSmall: res.Item?.printCostSmall ?? 5,
    printCostLarge: res.Item?.printCostLarge ?? 12,
    irsRates: res.Item?.irsRates || {},
    onlineSeen: res.Item?.onlineSeen || '',
  }, cors);
}

// "Got it" on the new-online-sale alert, shared across devices (David, Dec 5 2026). Stores the newest
// syncedAt David has dismissed on __config__.onlineSeen. UpdateCommand touches only that field, and the
// condition keeps it from ever moving backwards (a stale device dismissing an older batch).
async function adminSetOnlineSeen(body, cors) {
  const seen = String(body?.seen || '');
  if (!/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(seen)) return err('Invalid seen', 400, cors);
  try {
    await dynamo.send(new UpdateCommand({
      TableName: PAINTINGS_TABLE,
      Key: { id: '__config__' },
      UpdateExpression: 'SET onlineSeen = :s',
      ConditionExpression: 'attribute_not_exists(onlineSeen) OR onlineSeen < :s',
      ExpressionAttributeValues: { ':s': seen },
    }));
  } catch (e) {
    if (e.name !== 'ConditionalCheckFailedException') throw e;
  }
  const res = await dynamo.send(new GetCommand({ TableName: PAINTINGS_TABLE, Key: { id: '__config__' } }));
  return ok({ onlineSeen: res.Item?.onlineSeen || '' }, cors);
}

// IRS mileage rates by year, set in admin Settings: { "2026": 0.70, ... }
function cleanIrsRates(v) {
  const out = {};
  for (const [y, r] of Object.entries(v || {})) {
    const n = Number(r);
    if (/^20\d\d$/.test(y) && n > 0 && n < 5) out[y] = Math.round(n * 1000) / 1000;
  }
  return out;
}

async function adminUpdateConfig(body, cors) {
  const { rate, printCostSmall, printCostLarge, irsRates } = body;
  if (!rate || isNaN(rate)) return err('Invalid rate', 400, cors);
  if (printCostSmall != null && isNaN(printCostSmall)) return err('Invalid printCostSmall', 400, cors);
  if (printCostLarge != null && isNaN(printCostLarge)) return err('Invalid printCostLarge', 400, cors);
  // Read-merge-write: PutCommand replaces the whole __config__ item, so any field
  // not explicitly passed here would otherwise be silently dropped.
  const existing = await dynamo.send(new GetCommand({ TableName: PAINTINGS_TABLE, Key: { id: '__config__' } }));
  const item = {
    ...(existing.Item || {}),
    id: '__config__',
    rate: Number(rate),
    printCostSmall: printCostSmall != null ? Number(printCostSmall) : (existing.Item?.printCostSmall ?? 5),
    printCostLarge: printCostLarge != null ? Number(printCostLarge) : (existing.Item?.printCostLarge ?? 12),
    irsRates: irsRates != null ? cleanIrsRates(irsRates) : (existing.Item?.irsRates || {}),
  };
  await dynamo.send(new PutCommand({ TableName: PAINTINGS_TABLE, Item: item }));
  return ok({ rate: item.rate, printCostSmall: item.printCostSmall, printCostLarge: item.printCostLarge, irsRates: item.irsRates }, cors);
}

// ── Admin: print prices (Settings) ──
// Square is the source of truth for print prices. Settings shows what Square currently charges per size and can
// set every print of one size to a new price in Square (admin.html warns and lists what changes first).
// Size comes from the variation name via regSizeOf (12x16 mat = large, 8x10 mat = small). Originals-only items
// and Market Item quick-charge items are never touched.
async function printVariationsBySize() {
  // Page through the whole catalog — a price change must never silently miss items past the first page.
  const objects = [];
  let cursor = '';
  for (let page = 0; page < 20; page++) {
    const res = await squareGet(`/v2/catalog/list?types=ITEM&location_id=${SQUARE_LOC}` + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''));
    if (res.errors) throw new Error(res.errors[0]?.detail || 'Square catalog read failed');
    objects.push(...(res.objects || []));
    cursor = res.cursor || '';
    if (!cursor) break;
  }
  if (cursor) throw new Error('Catalog too large to read completely — no prices changed');
  const out = { large: [], small: [] };
  for (const obj of objects) {
    const item = obj.item_data;
    if (!item?.name || obj.is_deleted) continue;
    const vars = item.variations || [];
    if (vars.length === 1 && vars[0].item_variation_data?.name === 'Default Title') continue;
    let market = false;
    for (const val of Object.values(obj.custom_attribute_values || {})) {
      if (val.name === 'Market Item' && val.boolean_value === true) market = true;
    }
    if (market) continue;
    for (const v of vars) {
      const vd = v.item_variation_data || {};
      const cents = vd.price_money?.amount;
      if (!cents) continue;
      out[regSizeOf(vd.name, cents)].push({ title: item.name, variation: v, cents });
    }
  }
  return out;
}

function summarizePrices(list) {
  const byCents = {};
  for (const x of list) byCents[x.cents] = (byCents[x.cents] || 0) + 1;
  return Object.entries(byCents).map(([cents, count]) => ({ cents: Number(cents), count })).sort((a, b) => b.count - a.count);
}

async function adminGetPrintPrices(cors) {
  const bySize = await printVariationsBySize();
  const describe = list => ({
    count: list.length,
    prices: summarizePrices(list),
    items: list.map(x => ({ title: x.title, cents: x.cents })).sort((a, b) => a.title.localeCompare(b.title)),
  });
  return ok({ large: describe(bySize.large), small: describe(bySize.small) }, cors);
}

async function adminSetPrintPrice(body, cors) {
  const size = body.size;
  const cents = Number(body.cents);
  if (size !== 'large' && size !== 'small') return err('Size must be large or small', 400, cors);
  if (!Number.isInteger(cents) || cents < 100 || cents > 100000) return err('Price must be between $1 and $1,000', 400, cors);
  const bySize = await printVariationsBySize();
  const changing = bySize[size].filter(x => x.cents !== cents);
  if (!changing.length) return ok({ updated: 0, size, cents }, cors);
  const objects = changing.map(x => ({
    ...x.variation,
    item_variation_data: { ...x.variation.item_variation_data, price_money: { amount: cents, currency: 'USD' } },
  }));
  const res = await squarePost('/v2/catalog/batch-upsert', {
    idempotency_key: `price-${size}-${cents}-${Date.now()}`,
    batches: [{ objects }],
  });
  if (res.errors) {
    console.error('Print price update failed', res.errors);
    return err(res.errors[0]?.detail || 'Square rejected the price change', 502, cors);
  }
  const updated = (res.objects || []).length;
  console.log('Print price updated', size, cents, 'variations:', updated);
  return ok({ updated, size, cents, titles: changing.map(x => x.title) }, cors);
}

// ── Admin: Expenses ──

async function adminGetExpenses(cors) {
  const res = await dynamo.send(new ScanCommand({ TableName: EXPENSES_TABLE }));
  const items = res.Items || [];
  const expenses  = items.filter(x => x.type === 'expense');
  const mileage   = items.filter(x => x.type === 'mileage');
  const recurring = items.filter(x => x.type === 'recurring');
  return ok({ expenses, mileage, recurring }, cors);
}

async function adminAddExpense(body, cors) {
  const { date, category, desc, amount, receiptUrl } = body;
  if (!date || amount == null) return err('Missing required fields', 400, cors);
  const id = 'e' + Date.now() + Math.random().toString(36).slice(2,5);
  const item = { id, type: 'expense', date, category: category || 'Other', desc: desc || '', amount: Number(amount), receiptUrl: receiptUrl || '' };
  await dynamo.send(new PutCommand({ TableName: EXPENSES_TABLE, Item: item }));
  return ok({ expense: item }, cors);
}

async function adminUpdateExpense(id, body, cors) {
  const { date, category, desc, amount, receiptUrl } = body;
  if (!date || amount == null) return err('Missing required fields', 400, cors);
  // Preserve existing receiptUrl if not provided in update
  const existing = await dynamo.send(new GetCommand({ TableName: EXPENSES_TABLE, Key: { id } }));
  const existingReceiptUrl = existing.Item?.receiptUrl || '';
  const item = { id, type: 'expense', date, category: category || 'Other', desc: desc || '', amount: Number(amount), receiptUrl: receiptUrl !== undefined ? receiptUrl : existingReceiptUrl };
  await dynamo.send(new PutCommand({ TableName: EXPENSES_TABLE, Item: item }));
  return ok({ expense: item }, cors);
}

async function adminDeleteExpense(id, cors) {
  await dynamo.send(new DeleteCommand({ TableName: EXPENSES_TABLE, Key: { id } }));
  return ok({ deleted: true }, cors);
}

// ── Admin: Checklists ──

function sanitizeChecklistItems(items) {
  return Array.isArray(items) ? items.map(i => ({
    paintingId: i.paintingId,
    title: i.title || '',
    qtyLarge: Number(i.qtyLarge) || 0,
    qtySmall: Number(i.qtySmall) || 0,
    done: !!i.done,
  })) : [];
}

async function adminGetChecklists(cors) {
  const res = await dynamo.send(new ScanCommand({ TableName: CHECKLISTS_TABLE }));
  const checklists = (res.Items || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return ok({ checklists }, cors);
}

async function adminAddChecklist(body, cors) {
  const { title, narrative, items } = body;
  const id = 'cl' + Date.now() + Math.random().toString(36).slice(2, 6);
  const now = Date.now();
  const item = {
    id,
    title: (title || 'Untitled checklist').slice(0, 120),
    narrative: (narrative || '').slice(0, 2000),
    items: sanitizeChecklistItems(items),
    createdAt: now,
    updatedAt: now,
  };
  await dynamo.send(new PutCommand({ TableName: CHECKLISTS_TABLE, Item: item }));
  return ok({ checklist: item }, cors);
}

async function adminUpdateChecklist(id, body, cors) {
  const existing = await dynamo.send(new GetCommand({ TableName: CHECKLISTS_TABLE, Key: { id } }));
  if (!existing.Item) return err('Not found', 404, cors);
  const { title, narrative, items } = body;
  const item = {
    ...existing.Item,
    title: title !== undefined ? String(title).slice(0, 120) : existing.Item.title,
    narrative: narrative !== undefined ? String(narrative).slice(0, 2000) : existing.Item.narrative,
    items: items !== undefined ? sanitizeChecklistItems(items) : existing.Item.items,
    updatedAt: Date.now(),
  };
  await dynamo.send(new PutCommand({ TableName: CHECKLISTS_TABLE, Item: item }));
  return ok({ checklist: item }, cors);
}

async function adminDeleteChecklist(id, cors) {
  await dynamo.send(new DeleteCommand({ TableName: CHECKLISTS_TABLE, Key: { id } }));
  return ok({ deleted: true }, cors);
}

// ── Recurring expenses (stored in dna-expenses as type:'recurring') ──
function clampDay(d) {
  d = parseInt(d, 10);
  if (!Number.isFinite(d)) d = 1;
  return Math.min(28, Math.max(1, d)); // cap at 28 so every month is valid
}
function currentMonth() {
  return new Date().toISOString().slice(0, 7); // 'YYYY-MM' (UTC)
}

async function adminAddRecurring(body, cors) {
  const { category, desc, amount, dayOfMonth, active, startMonth } = body;
  if (amount == null) return err('Missing required fields', 400, cors);
  const item = {
    id: 'r' + Date.now() + Math.random().toString(36).slice(2, 5),
    type: 'recurring',
    category: category || 'Other',
    desc: desc || '',
    amount: Number(amount),
    dayOfMonth: clampDay(dayOfMonth),
    startMonth: /^\d{4}-\d{2}$/.test(startMonth || '') ? startMonth : currentMonth(),
    active: active !== false,
    lastRun: '', // 'YYYY-MM' of the last month an expense was generated
  };
  await dynamo.send(new PutCommand({ TableName: EXPENSES_TABLE, Item: item }));
  return ok({ recurring: item }, cors);
}

async function adminUpdateRecurring(id, body, cors) {
  const existing = await dynamo.send(new GetCommand({ TableName: EXPENSES_TABLE, Key: { id } }));
  if (!existing.Item || existing.Item.type !== 'recurring') return err('Not found', 404, cors);
  const { category, desc, amount, dayOfMonth, active, startMonth } = body;
  const item = {
    ...existing.Item,
    category:   category   != null ? (category || 'Other') : existing.Item.category,
    desc:       desc       != null ? desc                  : existing.Item.desc,
    amount:     amount     != null ? Number(amount)        : existing.Item.amount,
    dayOfMonth: dayOfMonth != null ? clampDay(dayOfMonth)  : existing.Item.dayOfMonth,
    startMonth: /^\d{4}-\d{2}$/.test(startMonth || '') ? startMonth : (existing.Item.startMonth || currentMonth()),
    active:     active     != null ? !!active              : existing.Item.active,
  };
  await dynamo.send(new PutCommand({ TableName: EXPENSES_TABLE, Item: item }));
  return ok({ recurring: item }, cors);
}

async function adminDeleteRecurring(id, cors) {
  await dynamo.send(new DeleteCommand({ TableName: EXPENSES_TABLE, Key: { id } }));
  return ok({ deleted: true }, cors);
}

function monthsFromTo(from, to) {
  const out = [];
  let [y, m] = (from || '').split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  if (!y || !m) return out;
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}

// Bring every active recurring def current: create a monthly expense from the def's
// startMonth through the current month. Idempotent — skips any month that already has a
// generated row for that def — so it doubles as both the catch-up button and the monthly cron.
async function generateAllRecurring(table = EXPENSES_TABLE) {
  const to = currentMonth();
  const items = table === EXPENSES_TABLE
    ? ((await dynamo.send(new ScanCommand({ TableName: EXPENSES_TABLE }))).Items || [])
    : await scanAll(table);
  const defs = items.filter(x => x.type === 'recurring' && x.active);
  const expenses = items.filter(x => x.type === 'expense');
  const created = [];
  for (const d of defs) {
    const start = d.startMonth || to;   // unset → only the current month
    if (start > to) continue;           // hasn't started yet
    const day = String(clampDay(d.dayOfMonth)).padStart(2, '0');
    let maxMonth = d.lastRun || '';
    for (const month of monthsFromTo(start, to)) {
      if (month > maxMonth) maxMonth = month;
      const exists = expenses.some(e => e.recurringId === d.id && (e.date || '').startsWith(month));
      if (exists) continue;
      const expense = {
        id: 'e' + Date.now() + Math.random().toString(36).slice(2, 5),
        type: 'expense',
        date: `${month}-${day}`,
        category: d.category || 'Other',
        desc: d.desc || '',
        amount: Number(d.amount),
        receiptUrl: '',
        recurringId: d.id,
        auto: true,
      };
      await dynamo.send(new PutCommand({ TableName: table, Item: expense }));
      expenses.push(expense); // so later months in this loop see it
      created.push(expense);
    }
    if (maxMonth && maxMonth !== d.lastRun) {
      await dynamo.send(new PutCommand({ TableName: table, Item: { ...d, lastRun: maxMonth } }));
    }
  }
  return created;
}

async function adminRunRecurring(cors) {
  const created = await generateAllRecurring();
  return ok({ generated: created.length, expenses: created }, cors);
}

// IRS $/mile locked onto each mileage entry when it's logged (admin Settings → Mileage rate), so a later
// rate change never rewrites past deductions. Entries logged before this have no rate; admin falls back
// to its per-year table for those.
function validMileRate(r) { const n = Number(r); return n > 0 && n < 5 ? Math.round(n * 1000) / 1000 : null; }

async function adminAddMileage(body, cors) {
  const { date, miles, purpose, notes } = body;
  if (!date || !miles || !purpose) return err('Missing required fields', 400, cors);
  const id = 'm' + Date.now() + Math.random().toString(36).slice(2,5);
  const rate = validMileRate(body.rate);
  const item = { id, type: 'mileage', date, miles: Number(miles), purpose, notes: notes || '', ...(rate ? { rate } : {}) };
  await dynamo.send(new PutCommand({ TableName: EXPENSES_TABLE, Item: item }));
  return ok({ entry: item }, cors);
}

async function adminUpdateMileage(id, body, cors) {
  const { date, miles, purpose, notes } = body;
  if (!date || !miles || !purpose) return err('Missing required fields', 400, cors);
  // Keep the rate the entry was logged at; an edit never re-rates it
  const prev = (await dynamo.send(new GetCommand({ TableName: EXPENSES_TABLE, Key: { id } }))).Item;
  const rate = validMileRate(prev?.rate) || validMileRate(body.rate);
  const item = { id, type: 'mileage', date, miles: Number(miles), purpose, notes: notes || '', ...(rate ? { rate } : {}) };
  await dynamo.send(new PutCommand({ TableName: EXPENSES_TABLE, Item: item }));
  return ok({ entry: item }, cors);
}

async function adminDeleteMileage(id, cors) {
  await dynamo.send(new DeleteCommand({ TableName: EXPENSES_TABLE, Key: { id } }));
  return ok({ deleted: true }, cors);
}

// ── Admin: Receipt pre-signed URL ──

async function adminReceiptUploadUrl(body, cors) {
  const { filename, contentType, date, amount, category } = body;
  if (!filename || !contentType) return err('Missing filename or contentType', 400, cors);
  const ext = filename.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  // Build a readable filename: 2026-04-08_40.01_Insurance
  const safeCat = (category || 'other').replace(/[^a-z0-9]/gi, '-').replace(/-+/g, '-').toLowerCase();
  const safeDate = (date || new Date().toISOString().slice(0,10));
  const safeAmt  = amount != null ? Number(amount).toFixed(2) : '0.00';
  const baseName = `${safeDate}_${safeAmt}_${safeCat}`;
  const key = `${RECEIPTS_PREFIX}${baseName}.${ext}`;
  const command = new PutObjectCommand({
    Bucket: RECEIPTS_BUCKET,
    Key: key,
    ContentType: contentType,
  });
  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 }); // 5 min
  const fileUrl = `https://davidnicholsonart.com/${key}`;
  return ok({ uploadUrl, fileUrl }, cors);
}

// ── Admin: Gallery Stock ──

async function adminGetGalleryStock(cors) {
  const res = await dynamo.send(new ScanCommand({ TableName: GALLERY_TABLE }));
  return ok({ stock: res.Items || [] }, cors);
}

async function adminPutGalleryStock(body, cors) {
  // Upsert a single painting's stock at a gallery
  // body: { paintingId, galleryName, stockSm, stockLg }
  const { paintingId, galleryName, stockSm, stockLg } = body;
  if (!paintingId || !galleryName) return err('Missing paintingId or galleryName', 400, cors);
  const id = `${paintingId}__${galleryName.replace(/\s+/g, '_')}`;
  const item = {
    id,
    paintingId,
    galleryName,
    stockSm: Math.max(0, Number(stockSm) || 0),
    stockLg: Math.max(0, Number(stockLg) || 0),
  };
  await dynamo.send(new PutCommand({ TableName: GALLERY_TABLE, Item: item }));
  return ok({ stock: item }, cors);
}

// Take one print off a gallery's record for a sale. Never goes below zero: with no record, or
// none of that size, nothing changes and `reduced` is false so the admin can say so.
// Deliberately Scan + conditional Put — the only operations the routes above already use on
// this table, so it needs no IAM change (UpdateItem/GetItem on it are unconfirmed for the role).
// The condition makes the read-then-write safe: if the count changed in between, re-read and retry.
async function reduceGalleryStock(paintingId, galleryName, type) {
  const id = `${paintingId}__${galleryName.replace(/\s+/g, '_')}`;
  const field = type === 'large' ? 'stockLg' : 'stockSm';
  for (let attempt = 0; attempt < 3; attempt++) {
    let rec = null, startKey;
    do {
      const res = await dynamo.send(new ScanCommand({
        TableName: GALLERY_TABLE, ConsistentRead: true, ExclusiveStartKey: startKey,
        FilterExpression: 'id = :id', ExpressionAttributeValues: { ':id': id },
      }));
      rec = (res.Items || [])[0] || rec;
      startKey = res.LastEvaluatedKey;
    } while (!rec && startKey);
    const cur = Number(rec?.[field]) || 0;
    if (!rec || cur < 1) return { reduced: false, record: null };
    const next = { ...rec, [field]: cur - 1 };
    try {
      await dynamo.send(new PutCommand({
        TableName: GALLERY_TABLE, Item: next,
        ConditionExpression: '#f = :cur',
        ExpressionAttributeNames: { '#f': field },
        ExpressionAttributeValues: { ':cur': rec[field] },
      }));
      return { reduced: true, record: next };
    } catch (e) { if (e.name !== 'ConditionalCheckFailedException') throw e; }
  }
  throw new Error('gallery stock kept changing');
}

async function adminDeleteGalleryStock(id, cors) {
  await dynamo.send(new DeleteCommand({ TableName: GALLERY_TABLE, Key: { id } }));
  return ok({ deleted: true }, cors);
}

// ── Jill Nicholson expenses (expenses-jill-nicholson.html) ──
// Separate practice-bookkeeping page for Jill (counseling practice). Walled off from DNA data:
// own table (JILL_TABLE), own password (env JILL_PASSWORD), own token (env JILL_TOKEN), own receipts
// prefix (receipts/jill/). The DNA ADMIN_TOKEN is NOT accepted here and JILL_TOKEN is NOT accepted on /admin/*.
// One table, `type` = expense | revenue | mileage | recurring, plus a single `__config__` row holding her
// editable category list, revenue streams and IRS mileage rate. No sales, inventory or sales tax.

const JILL_DEFAULT_CONFIG = {
  categories: [
    'Rent & Office', 'Licensing & CE', 'Professional Liability Insurance', 'EHR & Practice Software',
    'Telehealth & Phone', 'Clinical Supervision & Consultation', 'Professional Memberships',
    'Billing & Card Fees', 'Marketing & Directory Listings', 'Website & Domain', 'Office Supplies',
    'Books & Assessments', 'Accounting & Legal', 'Travel', 'Other',
  ],
  streams: [
    'Self-pay sessions', 'Insurance reimbursements', 'Copays', 'Out-of-network / superbills',
    'Consultation & supervision', 'Workshops & speaking', 'Other income',
  ],
  mileageRate: 0.70,
};

function checkJillAuth(event) {
  const token = event.queryStringParameters?.token
    || event.headers?.['x-admin-token']
    || event.headers?.['X-Admin-Token']
    || '';
  if (!JILL_TOKEN || !token) return false;
  return safeEqual(token, JILL_TOKEN);
}

async function scanAll(table) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const res = await dynamo.send(new ScanCommand({ TableName: table, ExclusiveStartKey }));
    items.push(...(res.Items || []));
    ExclusiveStartKey = res.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}

const jillId  = (p) => p + Date.now() + Math.random().toString(36).slice(2, 5);
const jillPut = (Item) => dynamo.send(new PutCommand({ TableName: JILL_TABLE, Item }));
const jillGet = async (id) => (await dynamo.send(new GetCommand({ TableName: JILL_TABLE, Key: { id } }))).Item;
const validDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
const cleanList = (v) => [...new Set((Array.isArray(v) ? v : []).map(x => String(x || '').trim().slice(0, 60)).filter(Boolean))].slice(0, 60);

function jillConfigOut(item) {
  const c = item || {};
  return {
    categories: Array.isArray(c.categories) && c.categories.length ? c.categories : JILL_DEFAULT_CONFIG.categories,
    streams:    Array.isArray(c.streams)    && c.streams.length    ? c.streams    : JILL_DEFAULT_CONFIG.streams,
    mileageRate: validMileRate(c.mileageRate) || JILL_DEFAULT_CONFIG.mileageRate,
    onboarded: !!c.onboarded,
  };
}

async function jillGetData(cors) {
  const items = await scanAll(JILL_TABLE);
  return ok({
    expenses:  items.filter(x => x.type === 'expense'),
    revenue:   items.filter(x => x.type === 'revenue'),
    mileage:   items.filter(x => x.type === 'mileage'),
    recurring: items.filter(x => x.type === 'recurring'),
    config:    jillConfigOut(items.find(x => x.id === '__config__')),
  }, cors);
}

async function jillUpdateConfig(body, cors) {
  const prev = await jillGet('__config__');
  const cur = jillConfigOut(prev);
  const categories = body.categories != null ? cleanList(body.categories) : cur.categories;
  const streams    = body.streams    != null ? cleanList(body.streams)    : cur.streams;
  if (!categories.length) return err('At least one category is required', 400, cors);
  if (!streams.length)    return err('At least one revenue stream is required', 400, cors);
  const mileageRate = body.mileageRate != null ? validMileRate(body.mileageRate) : cur.mileageRate;
  if (!mileageRate) return err('Invalid mileage rate', 400, cors);
  const onboarded = body.onboarded != null ? !!body.onboarded : cur.onboarded;
  const item = { ...(prev || {}), id: '__config__', type: 'config', categories, streams, mileageRate, onboarded };
  await jillPut(item);
  return ok({ config: jillConfigOut(item) }, cors);
}

async function jillSaveExpense(id, body, cors) {
  const { date, category, desc, amount, receiptUrl } = body;
  if (!validDate(date) || amount == null || isNaN(amount)) return err('Missing required fields', 400, cors);
  const prev = id ? await jillGet(id) : null;
  if (id && (!prev || prev.type !== 'expense')) return err('Not found', 404, cors);
  const item = {
    ...(prev || {}),
    id: id || jillId('e'), type: 'expense', date,
    category: category || 'Other', desc: desc || '', amount: Number(amount),
    receiptUrl: receiptUrl !== undefined ? (receiptUrl || '') : (prev?.receiptUrl || ''),
  };
  await jillPut(item);
  return ok({ expense: item }, cors);
}

async function jillSaveRevenue(id, body, cors) {
  const { date, stream, desc, amount } = body;
  if (!validDate(date) || amount == null || isNaN(amount)) return err('Missing required fields', 400, cors);
  const prev = id ? await jillGet(id) : null;
  if (id && (!prev || prev.type !== 'revenue')) return err('Not found', 404, cors);
  const item = { id: id || jillId('v'), type: 'revenue', date, stream: stream || 'Other income', desc: desc || '', amount: Number(amount) };
  await jillPut(item);
  return ok({ revenue: item }, cors);
}

async function jillSaveMileage(id, body, cors) {
  const { date, miles, purpose, notes } = body;
  if (!validDate(date) || !miles || !purpose) return err('Missing required fields', 400, cors);
  const prev = id ? await jillGet(id) : null;
  if (id && (!prev || prev.type !== 'mileage')) return err('Not found', 404, cors);
  // Rate is locked when the entry is first logged; edits never re-rate it.
  const rate = validMileRate(prev?.rate) || validMileRate(body.rate) || jillConfigOut(await jillGet('__config__')).mileageRate;
  const item = { id: id || jillId('m'), type: 'mileage', date, miles: Number(miles), purpose, notes: notes || '', rate };
  await jillPut(item);
  return ok({ entry: item }, cors);
}

async function jillSaveRecurring(id, body, cors) {
  const prev = id ? await jillGet(id) : null;
  if (id && (!prev || prev.type !== 'recurring')) return err('Not found', 404, cors);
  const { category, desc, amount, dayOfMonth, active, startMonth } = body;
  if (!id && (amount == null || isNaN(amount))) return err('Missing required fields', 400, cors);
  const p = prev || {};
  const item = {
    ...p,
    id: id || jillId('r'), type: 'recurring',
    category:   category   != null ? (category || 'Other') : (p.category || 'Other'),
    desc:       desc       != null ? desc                  : (p.desc || ''),
    amount:     amount     != null ? Number(amount)        : p.amount,
    dayOfMonth: dayOfMonth != null ? clampDay(dayOfMonth)  : clampDay(p.dayOfMonth),
    startMonth: /^\d{4}-\d{2}$/.test(startMonth || '') ? startMonth : (p.startMonth || currentMonth()),
    active:     active     != null ? !!active              : (prev ? p.active : true),
    lastRun:    p.lastRun || '',
  };
  await jillPut(item);
  return ok({ recurring: item }, cors);
}

async function jillDelete(id, type, cors) {
  const prev = await jillGet(id);
  if (!prev || prev.type !== type) return err('Not found', 404, cors);
  await dynamo.send(new DeleteCommand({ TableName: JILL_TABLE, Key: { id } }));
  return ok({ deleted: true }, cors);
}

async function jillReceiptUploadUrl(body, cors) {
  const { filename, contentType, date, amount, category } = body;
  if (!filename || !contentType) return err('Missing filename or contentType', 400, cors);
  const ext = filename.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const safeCat  = (category || 'other').replace(/[^a-z0-9]/gi, '-').replace(/-+/g, '-').toLowerCase();
  const safeDate = validDate(date) ? date : new Date().toISOString().slice(0, 10);
  const safeAmt  = amount != null && !isNaN(amount) ? Number(amount).toFixed(2) : '0.00';
  // Random suffix: two receipts with the same date/amount/category must never overwrite each other.
  const key = `${JILL_RECEIPTS}${safeDate}_${safeAmt}_${safeCat}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({ Bucket: RECEIPTS_BUCKET, Key: key, ContentType: contentType }), { expiresIn: 300 });
  return ok({ uploadUrl, fileUrl: `https://davidnicholsonart.com/${key}` }, cors);
}

// Bulk import from the page's CSV importer. Rows are already parsed/mapped client-side; validated again here.
// Duplicate skipping happens client-side (preview shows it); this just writes what it's given.
async function jillImport(body, cors) {
  const kind = ['expense', 'revenue', 'mileage'].includes(body.kind) ? body.kind : 'expense';
  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (!rows.length) return err('No rows', 400, cors);
  if (rows.length > 2000) return err('Import at most 2000 rows at a time', 400, cors);
  const str = (v, n) => String(v || '').slice(0, n);
  const url = (v) => /^https?:\/\//i.test(String(v || '').trim()) ? String(v).trim().slice(0, 1000) : '';
  const items = [];
  for (const r of rows) {
    const bad = () => err(`Invalid row: ${JSON.stringify(r).slice(0, 120)}`, 400, cors);
    if (!validDate(r.date)) return bad();
    if (kind === 'mileage') {
      if (!(Number(r.miles) > 0) || !String(r.purpose || '').trim()) return bad();
      const rate = validMileRate(r.rate);
      items.push({ id: jillId('m'), type: 'mileage', date: r.date, miles: Number(r.miles), purpose: str(r.purpose, 200), notes: str(r.notes, 300), ...(rate ? { rate } : {}), imported: true });
      continue;
    }
    if (r.amount == null || isNaN(r.amount)) return bad();
    items.push(kind === 'expense'
      ? { id: jillId('e'), type: 'expense', date: r.date, category: str(r.category || 'Other', 60), desc: str(r.desc, 300), amount: Math.abs(Number(r.amount)), receiptUrl: url(r.receiptUrl), imported: true }
      : { id: jillId('v'), type: 'revenue', date: r.date, stream: str(r.stream || 'Other income', 60), desc: str(r.desc, 300), amount: Math.abs(Number(r.amount)), imported: true });
  }
  for (let i = 0; i < items.length; i += 10) await Promise.all(items.slice(i, i + 10).map(jillPut));
  return ok({ imported: items.length, items }, cors);
}

// Jill can change her password in Settings. The new one is stored as an scrypt hash on her __config__ row
// (`passwordHash` = 'scrypt$<saltHex>$<hashHex>') and, once set, replaces env JILL_PASSWORD.
// Forgotten password → David deletes the passwordHash attribute in DynamoDB and JILL_PASSWORD works again.
function jillHash(pw, saltHex) {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : randomBytes(16);
  return `scrypt$${salt.toString('hex')}$${scryptSync(String(pw), salt, 32).toString('hex')}`;
}
async function jillCheckPassword(pw) {
  if (!pw) return false;
  const stored = (await jillGet('__config__'))?.passwordHash;
  if (stored && stored.startsWith('scrypt$')) return safeEqual(jillHash(pw, stored.split('$')[1]), stored);
  const envPassword = process.env.JILL_PASSWORD;
  return !!envPassword && safeEqual(pw, envPassword);
}
async function jillChangePassword(body, cors) {
  const { current, next } = body || {};
  if (!(await jillCheckPassword(current))) return err('Current password is incorrect', 401, cors);
  if (typeof next !== 'string' || next.length < 8) return err('New password must be at least 8 characters', 400, cors);
  const prev = await jillGet('__config__');
  await jillPut({ ...(prev || {}), id: '__config__', type: 'config', passwordHash: jillHash(next) });
  return ok({ changed: true }, cors);
}

async function jillRoute(method, path, event, cors) {
  const b = () => JSON.parse(event.body || '{}');

  // Public: password check returns JILL_TOKEN
  if (method === 'POST' && path === '/admin/jill/verify-password') {
    const password = b().password;
    if (!process.env.JILL_PASSWORD || !JILL_TOKEN) return err('Server not configured', 500, cors);
    if (!password) return err('Password required', 400, cors);
    if (await jillCheckPassword(password)) return ok({ verified: true, token: JILL_TOKEN }, cors);
    return err('Incorrect password', 401, cors);
  }

  if (!checkJillAuth(event)) return err('Unauthorized', 401, cors);

  if (method === 'GET' && path === '/admin/jill/data')   return await jillGetData(cors);
  if (method === 'PUT' && path === '/admin/jill/config') return await jillUpdateConfig(b(), cors);
  if (method === 'POST' && path === '/admin/jill/import') return await jillImport(b(), cors);
  if (method === 'PUT'  && path === '/admin/jill/password') return await jillChangePassword(b(), cors);
  if (method === 'POST' && path === '/admin/jill/expenses/receipt-url') return await jillReceiptUploadUrl(b(), cors);
  if (method === 'POST' && path === '/admin/jill/recurring/run') {
    const created = await generateAllRecurring(JILL_TABLE);
    return ok({ generated: created.length, expenses: created }, cors);
  }

  const savers = { expenses: [jillSaveExpense, 'expense'], revenue: [jillSaveRevenue, 'revenue'], mileage: [jillSaveMileage, 'mileage'], recurring: [jillSaveRecurring, 'recurring'] };
  const m = path.match(/^\/admin\/jill\/(expenses|revenue|mileage|recurring)(?:\/([^/]+))?$/);
  if (m) {
    const [save, type] = savers[m[1]];
    const id = m[2];
    if (!id && method === 'POST')  return await save(null, b(), cors);
    if (id && id !== '__config__') {
      if (method === 'PUT')    return await save(id, b(), cors);
      if (method === 'DELETE') return await jillDelete(id, type, cors);
    }
  }
  return err('Not found', 404, cors);
}

// ── Sean Pringle expenses (expenses-sean-pringle.html) ──
// Separate bookkeeping page for Sean (trim carpentry, Colorado). Same shape as Jill's section and walled off
// the same way: own table (SEAN_TABLE), own password (env SEAN_PASSWORD), own token (env SEAN_TOKEN), own
// receipts prefix (receipts/sean/). SEAN_TOKEN works only on /admin/sean/*; ADMIN_TOKEN and JILL_TOKEN do not work here.
// Differences from Jill's: every expense, revenue and mileage entry can carry an optional `job` (a name; blank =
// overhead), expenses carry `vendor` and `tax` (sales tax paid, part of amount), and the __config__ row also holds
// `jobs` ([{ name, done, address, contact, phone, email }]; only the name is required) and `threshold1099`. Jill's code is left as it is (her page: big bugs only).

const SEAN_DEFAULT_CONFIG = {
  categories: [
    'Lumber & Trim Stock', 'Fasteners & Adhesives', 'Finishing Supplies', 'Tools & Blades', 'Equipment Repair',
    'Subcontractors', 'Job Supplies', 'Dump & Disposal', 'Permits & Licenses', 'Insurance',
    'Shop & Storage Rent', 'Phone & Software', 'Advertising', 'Accounting & Legal', 'Other',
  ],
  streams: ['Trim & finish carpentry', 'Deposits', 'Change orders', 'Materials reimbursed', 'Other income'],
  mileageRate: 0.70,
  threshold1099: 2000,   // 1099-NEC reporting threshold for payments made in 2026; editable in Settings
  cat1099: 'Subcontractors',   // the expense category the 1099 report totals by vendor; follows a rename in Settings
};

function checkSeanAuth(event) {
  const token = event.queryStringParameters?.token
    || event.headers?.['x-admin-token']
    || event.headers?.['X-Admin-Token']
    || '';
  if (!SEAN_TOKEN || !token) return false;
  return safeEqual(token, SEAN_TOKEN);
}

const seanId  = (p) => p + Date.now() + Math.random().toString(36).slice(2, 5);
const seanPut = (Item) => dynamo.send(new PutCommand({ TableName: SEAN_TABLE, Item }));
const seanGet = async (id) => (await dynamo.send(new GetCommand({ TableName: SEAN_TABLE, Key: { id } }))).Item;
const seanStr = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const seanAmt = (v) => v != null && v !== '' && !isNaN(v) && Number(v) >= 0;
// Sales tax paid: part of the amount, never more than it. Anything else is stored as 0.
const seanTax = (tax, amount) => { const t = Number(tax); return t > 0 && t <= Number(amount) ? Math.round(t * 100) / 100 : 0; };
function seanJobs(v) {
  const out = [], seen = new Set();
  for (const j of Array.isArray(v) ? v : []) {
    const name = seanStr(typeof j === 'string' ? j : j?.name, 80);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const d = j && typeof j === 'object' ? j : {};
    out.push({ name, done: !!d.done, address: seanStr(d.address, 200), contact: seanStr(d.contact, 80), phone: seanStr(d.phone, 40), email: seanStr(d.email, 120) });
  }
  return out.slice(0, 500);
}
const validThreshold = (v) => { const n = Number(v); return n > 0 && n <= 100000 ? Math.round(n) : null; };

function seanConfigOut(item) {
  const c = item || {};
  return {
    categories: Array.isArray(c.categories) && c.categories.length ? c.categories : SEAN_DEFAULT_CONFIG.categories,
    streams:    Array.isArray(c.streams)    && c.streams.length    ? c.streams    : SEAN_DEFAULT_CONFIG.streams,
    mileageRate: validMileRate(c.mileageRate) || SEAN_DEFAULT_CONFIG.mileageRate,
    threshold1099: validThreshold(c.threshold1099) || SEAN_DEFAULT_CONFIG.threshold1099,
    cat1099: seanStr(c.cat1099, 60) || SEAN_DEFAULT_CONFIG.cat1099,
    jobs: seanJobs(c.jobs),
    onboarded: !!c.onboarded,
  };
}

async function seanGetData(cors) {
  const items = await scanAll(SEAN_TABLE);
  return ok({
    expenses:  items.filter(x => x.type === 'expense'),
    revenue:   items.filter(x => x.type === 'revenue'),
    mileage:   items.filter(x => x.type === 'mileage'),
    recurring: items.filter(x => x.type === 'recurring'),
    config:    seanConfigOut(items.find(x => x.id === '__config__')),
  }, cors);
}

async function seanUpdateConfig(body, cors) {
  const prev = await seanGet('__config__');
  const cur = seanConfigOut(prev);
  const categories = body.categories != null ? cleanList(body.categories) : cur.categories;
  const streams    = body.streams    != null ? cleanList(body.streams)    : cur.streams;
  if (!categories.length) return err('At least one category is required', 400, cors);
  if (!streams.length)    return err('At least one revenue stream is required', 400, cors);
  const mileageRate = body.mileageRate != null ? validMileRate(body.mileageRate) : cur.mileageRate;
  if (!mileageRate) return err('Invalid mileage rate', 400, cors);
  const threshold1099 = body.threshold1099 != null ? validThreshold(body.threshold1099) : cur.threshold1099;
  if (!threshold1099) return err('Invalid 1099 threshold', 400, cors);
  const jobs = body.jobs != null ? seanJobs(body.jobs) : cur.jobs;
  const cat1099 = body.cat1099 != null ? (seanStr(body.cat1099, 60) || cur.cat1099) : cur.cat1099;
  const onboarded = body.onboarded != null ? !!body.onboarded : cur.onboarded;
  const item = { ...(prev || {}), id: '__config__', type: 'config', categories, streams, mileageRate, threshold1099, cat1099, jobs, onboarded };
  await seanPut(item);
  return ok({ config: seanConfigOut(item) }, cors);
}

async function seanSaveExpense(id, body, cors) {
  const { date, category, desc, amount, receiptUrl } = body;
  if (!validDate(date) || !seanAmt(amount)) return err('Missing required fields', 400, cors);
  const prev = id ? await seanGet(id) : null;
  if (id && (!prev || prev.type !== 'expense')) return err('Not found', 404, cors);
  const item = {
    ...(prev || {}),
    id: id || seanId('e'), type: 'expense', date,
    category: seanStr(category, 60) || 'Other', desc: seanStr(desc, 300), amount: Number(amount),
    vendor: body.vendor !== undefined ? seanStr(body.vendor, 80) : (prev?.vendor || ''),
    job:    body.job    !== undefined ? seanStr(body.job, 80)    : (prev?.job || ''),
    tax:    seanTax(body.tax !== undefined ? body.tax : prev?.tax, amount),
    receiptUrl: receiptUrl !== undefined ? (receiptUrl || '') : (prev?.receiptUrl || ''),
  };
  await seanPut(item);
  return ok({ expense: item }, cors);
}

async function seanSaveRevenue(id, body, cors) {
  const { date, stream, desc, amount } = body;
  if (!validDate(date) || !seanAmt(amount)) return err('Missing required fields', 400, cors);
  const prev = id ? await seanGet(id) : null;
  if (id && (!prev || prev.type !== 'revenue')) return err('Not found', 404, cors);
  const item = {
    ...(prev || {}),
    id: id || seanId('v'), type: 'revenue', date, stream: seanStr(stream, 60) || 'Other income', desc: seanStr(desc, 300), amount: Number(amount),
    job: body.job !== undefined ? seanStr(body.job, 80) : (prev?.job || ''),
  };
  await seanPut(item);
  return ok({ revenue: item }, cors);
}

async function seanSaveMileage(id, body, cors) {
  const { date, miles, purpose, notes } = body;
  if (!validDate(date) || !(Number(miles) > 0) || !seanStr(purpose, 200)) return err('Missing required fields', 400, cors);
  const prev = id ? await seanGet(id) : null;
  if (id && (!prev || prev.type !== 'mileage')) return err('Not found', 404, cors);
  // Rate is locked when the entry is first logged; edits never re-rate it.
  const rate = validMileRate(prev?.rate) || validMileRate(body.rate) || seanConfigOut(await seanGet('__config__')).mileageRate;
  const item = {
    ...(prev || {}),
    id: id || seanId('m'), type: 'mileage', date, miles: Number(miles), purpose: seanStr(purpose, 200), notes: seanStr(notes, 300), rate,
    job: body.job !== undefined ? seanStr(body.job, 80) : (prev?.job || ''),
  };
  await seanPut(item);
  return ok({ entry: item }, cors);
}

async function seanSaveRecurring(id, body, cors) {
  const prev = id ? await seanGet(id) : null;
  if (id && (!prev || prev.type !== 'recurring')) return err('Not found', 404, cors);
  const { category, desc, amount, dayOfMonth, active, startMonth } = body;
  if (!id && !seanAmt(amount)) return err('Missing required fields', 400, cors);
  if (amount != null && !seanAmt(amount)) return err('Invalid amount', 400, cors);
  const p = prev || {};
  const item = {
    ...p,
    id: id || seanId('r'), type: 'recurring',
    category:   category   != null ? (seanStr(category, 60) || 'Other') : (p.category || 'Other'),
    desc:       desc       != null ? seanStr(desc, 300)    : (p.desc || ''),
    amount:     amount     != null ? Number(amount)        : p.amount,
    dayOfMonth: dayOfMonth != null ? clampDay(dayOfMonth)  : clampDay(p.dayOfMonth),
    startMonth: /^\d{4}-\d{2}$/.test(startMonth || '') ? startMonth : (p.startMonth || currentMonth()),
    active:     active     != null ? !!active              : (prev ? p.active : true),
    lastRun:    p.lastRun || '',
  };
  await seanPut(item);
  return ok({ recurring: item }, cors);
}

async function seanDelete(id, type, cors) {
  const prev = await seanGet(id);
  if (!prev || prev.type !== type) return err('Not found', 404, cors);
  await dynamo.send(new DeleteCommand({ TableName: SEAN_TABLE, Key: { id } }));
  return ok({ deleted: true }, cors);
}

// Renaming a job relabels every entry that carries it and the job list, in one request. The job keeps its details.
async function seanRenameJob(body, cors) {
  const from = seanStr(body.from, 80), to = seanStr(body.to, 80);
  if (!from || !to) return err('Both job names are required', 400, cors);
  const items = await scanAll(SEAN_TABLE);
  const hits = items.filter(x => ['expense', 'revenue', 'mileage'].includes(x.type) && x.job === from);
  for (let i = 0; i < hits.length; i += 10) await Promise.all(hits.slice(i, i + 10).map(x => seanPut({ ...x, job: to })));
  const prev = items.find(x => x.id === '__config__');
  const cur = seanConfigOut(prev);
  const old = cur.jobs.find(j => j.name === from), dest = cur.jobs.find(j => j.name === to);
  const jobs = seanJobs([...cur.jobs.filter(j => j.name !== from && j.name !== to), { ...(dest || {}), ...(old || {}), name: to, done: !!old?.done || !!dest?.done }]);
  const item = { ...(prev || {}), id: '__config__', type: 'config', jobs };
  await seanPut(item);
  return ok({ renamed: hits.length, config: seanConfigOut(item) }, cors);
}

// Deleting a job never deletes money records: its entries are kept and become overhead (job cleared).
async function seanDeleteJob(body, cors) {
  const name = seanStr(body.name, 80);
  if (!name) return err('Job name is required', 400, cors);
  const items = await scanAll(SEAN_TABLE);
  const hits = items.filter(x => ['expense', 'revenue', 'mileage'].includes(x.type) && x.job === name);
  for (let i = 0; i < hits.length; i += 10) await Promise.all(hits.slice(i, i + 10).map(x => seanPut({ ...x, job: '' })));
  const prev = items.find(x => x.id === '__config__');
  const item = { ...(prev || {}), id: '__config__', type: 'config', jobs: seanConfigOut(prev).jobs.filter(j => j.name !== name) };
  await seanPut(item);
  return ok({ cleared: hits.length, config: seanConfigOut(item) }, cors);
}

async function seanReceiptUploadUrl(body, cors) {
  const { filename, contentType, date, amount, category } = body;
  if (!filename || !contentType) return err('Missing filename or contentType', 400, cors);
  const ext = filename.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const safeCat  = (category || 'other').replace(/[^a-z0-9]/gi, '-').replace(/-+/g, '-').toLowerCase();
  const safeDate = validDate(date) ? date : new Date().toISOString().slice(0, 10);
  const safeAmt  = amount != null && !isNaN(amount) ? Number(amount).toFixed(2) : '0.00';
  // Random suffix: two receipts with the same date/amount/category must never overwrite each other.
  const key = `${SEAN_RECEIPTS}${safeDate}_${safeAmt}_${safeCat}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({ Bucket: RECEIPTS_BUCKET, Key: key, ContentType: contentType }), { expiresIn: 300 });
  return ok({ uploadUrl, fileUrl: `https://davidnicholsonart.com/${key}` }, cors);
}

// Bulk import from the page's CSV importer. Rows are parsed and mapped client-side and validated again here.
async function seanImport(body, cors) {
  const kind = ['expense', 'revenue', 'mileage'].includes(body.kind) ? body.kind : 'expense';
  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (!rows.length) return err('No rows', 400, cors);
  if (rows.length > 2000) return err('Import at most 2000 rows at a time', 400, cors);
  const url = (v) => /^https?:\/\//i.test(String(v || '').trim()) ? String(v).trim().slice(0, 1000) : '';
  const items = [];
  for (const r of rows) {
    const bad = () => err(`Invalid row: ${JSON.stringify(r).slice(0, 120)}`, 400, cors);
    if (!r || !validDate(r.date)) return bad();
    const job = seanStr(r.job, 80);
    if (kind === 'mileage') {
      if (!(Number(r.miles) > 0) || !seanStr(r.purpose, 200)) return bad();
      const rate = validMileRate(r.rate);
      items.push({ id: seanId('m'), type: 'mileage', date: r.date, miles: Number(r.miles), purpose: seanStr(r.purpose, 200), notes: seanStr(r.notes, 300), ...(rate ? { rate } : {}), job, imported: true });
      continue;
    }
    if (r.amount == null || r.amount === '' || isNaN(r.amount)) return bad();
    const amount = Math.abs(Number(r.amount));
    items.push(kind === 'expense'
      ? { id: seanId('e'), type: 'expense', date: r.date, category: seanStr(r.category, 60) || 'Other', vendor: seanStr(r.vendor, 80), desc: seanStr(r.desc, 300), amount, tax: seanTax(r.tax, amount), job, receiptUrl: url(r.receiptUrl), imported: true }
      : { id: seanId('v'), type: 'revenue', date: r.date, stream: seanStr(r.stream, 60) || 'Other income', desc: seanStr(r.desc, 300), amount, job, imported: true });
  }
  for (let i = 0; i < items.length; i += 10) await Promise.all(items.slice(i, i + 10).map(seanPut));
  return ok({ imported: items.length, items }, cors);
}

// Password change: same scheme as Jill's (scrypt hash on the __config__ row replaces env SEAN_PASSWORD once set).
// Forgotten password → David deletes the passwordHash attribute in DynamoDB and SEAN_PASSWORD works again.
async function seanCheckPassword(pw) {
  if (!pw) return false;
  const stored = (await seanGet('__config__'))?.passwordHash;
  if (stored && stored.startsWith('scrypt$')) return safeEqual(jillHash(pw, stored.split('$')[1]), stored);
  const envPassword = process.env.SEAN_PASSWORD;
  return !!envPassword && safeEqual(pw, envPassword);
}
async function seanChangePassword(body, cors) {
  const { current, next } = body || {};
  if (!(await seanCheckPassword(current))) return err('Current password is incorrect', 401, cors);
  if (typeof next !== 'string' || next.length < 8) return err('New password must be at least 8 characters', 400, cors);
  const prev = await seanGet('__config__');
  await seanPut({ ...(prev || {}), id: '__config__', type: 'config', passwordHash: jillHash(next) });
  return ok({ changed: true }, cors);
}

async function seanRoute(method, path, event, cors) {
  const b = () => JSON.parse(event.body || '{}');

  // Public: password check returns SEAN_TOKEN
  if (method === 'POST' && path === '/admin/sean/verify-password') {
    const password = b().password;
    if (!process.env.SEAN_PASSWORD || !SEAN_TOKEN) return err('Server not configured', 500, cors);
    if (!password) return err('Password required', 400, cors);
    if (await seanCheckPassword(password)) return ok({ verified: true, token: SEAN_TOKEN }, cors);
    return err('Incorrect password', 401, cors);
  }

  if (!checkSeanAuth(event)) return err('Unauthorized', 401, cors);

  if (method === 'GET' && path === '/admin/sean/data')   return await seanGetData(cors);
  if (method === 'PUT' && path === '/admin/sean/config') return await seanUpdateConfig(b(), cors);
  if (method === 'POST' && path === '/admin/sean/import') return await seanImport(b(), cors);
  if (method === 'PUT'  && path === '/admin/sean/password') return await seanChangePassword(b(), cors);
  if (method === 'POST' && path === '/admin/sean/jobs/rename') return await seanRenameJob(b(), cors);
  if (method === 'POST' && path === '/admin/sean/jobs/delete') return await seanDeleteJob(b(), cors);
  if (method === 'POST' && path === '/admin/sean/expenses/receipt-url') return await seanReceiptUploadUrl(b(), cors);
  if (method === 'POST' && path === '/admin/sean/recurring/run') {
    const created = await generateAllRecurring(SEAN_TABLE);
    return ok({ generated: created.length, expenses: created }, cors);
  }

  const savers = { expenses: [seanSaveExpense, 'expense'], revenue: [seanSaveRevenue, 'revenue'], mileage: [seanSaveMileage, 'mileage'], recurring: [seanSaveRecurring, 'recurring'] };
  const m = path.match(/^\/admin\/sean\/(expenses|revenue|mileage|recurring)(?:\/([^/]+))?$/);
  if (m) {
    const [save, type] = savers[m[1]];
    const id = m[2];
    if (!id && method === 'POST')  return await save(null, b(), cors);
    if (id && id !== '__config__') {
      if (method === 'PUT')    return await save(id, b(), cors);
      if (method === 'DELETE') return await seanDelete(id, type, cors);
    }
  }
  return err('Not found', 404, cors);
}

// ── Etsy (Seller App, own shop only) ──
// Keys: Secrets Manager `dna/etsy` (us-east-1) = { keystring, shared_secret }, entered by David in the console;
// this code only reads it. Tokens and one-time connect states: table `dna-etsy` (key `id`).
// Connect flow: a `pending_<state>` row (with a PKCE verifier) is written ahead of time, then David opens
// /admin/etsy/start?state=… once, approves on Etsy, and Etsy returns to /admin/etsy/callback. Both routes are
// public (a browser navigation carries no admin token) but do nothing without an unexpired, unused pending row.
const ETSY_TABLE    = 'dna-etsy';
const ETSY_SECRET   = 'dna/etsy';
const ETSY_REDIRECT = 'https://davidnicholsonart.com/admin/etsy/callback';
const ETSY_SCOPES   = 'listings_r listings_w shops_r shops_w transactions_r';
const ETSY_API      = 'https://api.etsy.com/v3/application';
const ETSY_TOKEN_URL = 'https://api.etsy.com/v3/public/oauth/token';
const ETSY_PENDING_MS = 30 * 60 * 1000;
const secrets = new SecretsManagerClient({ region: 'us-east-1' });
let etsyKeysCache = null;

async function etsyKeys() {
  if (etsyKeysCache) return etsyKeysCache;
  const r = await secrets.send(new GetSecretValueCommand({ SecretId: ETSY_SECRET }));
  const j = JSON.parse(r.SecretString || '{}');
  if (!j.keystring || !j.shared_secret) throw new Error('dna/etsy secret is missing keystring or shared_secret');
  etsyKeysCache = { keystring: String(j.keystring).trim(), shared_secret: String(j.shared_secret).trim() };
  return etsyKeysCache;
}
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const etsyChallenge = (verifier) => b64url(createHash('sha256').update(verifier).digest());
const ETSY_STATE_RE = /^[A-Za-z0-9_-]{20,100}$/;

function etsyPage(status, title, lines) {
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title></head>` +
    `<body style="font:16px/1.5 system-ui,sans-serif;max-width:40rem;margin:2rem;color:#222"><h1 style="font-size:1.3rem">${esc(title)}</h1>` +
    lines.map((l) => `<p>${esc(l)}</p>`).join('') + `</body></html>`;
  return { statusCode: status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }, body };
}

async function etsyPending(state) {
  if (!state || !ETSY_STATE_RE.test(state)) return null;
  const r = await dynamo.send(new GetCommand({ TableName: ETSY_TABLE, Key: { id: `pending_${state}` } }));
  const p = r.Item;
  if (!p || !p.verifier || !(Date.now() - Number(p.createdAt || 0) < ETSY_PENDING_MS)) return null;
  return p;
}

async function etsyStart(q) {
  const p = await etsyPending(q?.state);
  if (!p) return etsyPage(400, 'Link expired', ['This Etsy connect link is invalid or has expired. Ask for a new one.']);
  const { keystring } = await etsyKeys();
  const qs = new URLSearchParams({
    response_type: 'code', client_id: keystring, redirect_uri: ETSY_REDIRECT, scope: ETSY_SCOPES,
    state: q.state, code_challenge: etsyChallenge(p.verifier), code_challenge_method: 'S256',
  });
  return { statusCode: 302, headers: { Location: `https://www.etsy.com/oauth/connect?${qs}`, 'Cache-Control': 'no-store' }, body: '' };
}

async function etsyTokenRequest(params) {
  const res = await fetch(ETSY_TOKEN_URL, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params).toString(),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new Error(`Etsy token request failed (${res.status}): ${j.error_description || j.error || 'no token'}`);
  return j;
}

async function etsySaveTokens(j, extra = {}) {
  const prev = (await dynamo.send(new GetCommand({ TableName: ETSY_TABLE, Key: { id: 'tokens' } }))).Item || {};
  const item = {
    ...prev, ...extra, id: 'tokens',
    accessToken: j.access_token, refreshToken: j.refresh_token || prev.refreshToken,
    expiresAt: Date.now() + (Number(j.expires_in) || 3600) * 1000, scope: j.scope || prev.scope, updatedAt: new Date().toISOString(),
  };
  await dynamo.send(new PutCommand({ TableName: ETSY_TABLE, Item: item }));
  return item;
}

// Current access token; refreshes (and stores the new refresh token) when under two minutes remain.
async function etsyAccessToken() {
  const t = (await dynamo.send(new GetCommand({ TableName: ETSY_TABLE, Key: { id: 'tokens' } }))).Item;
  if (!t?.refreshToken) throw new Error('Etsy is not connected');
  if (Number(t.expiresAt) - Date.now() > 120000) return t.accessToken;
  const { keystring } = await etsyKeys();
  const j = await etsyTokenRequest({ grant_type: 'refresh_token', client_id: keystring, refresh_token: t.refreshToken });
  return (await etsySaveTokens(j)).accessToken;
}

// Calls the Etsy Open API v3 for the connected shop. `path` starts with '/', e.g. `/shops/123/listings/active`.
async function etsyApi(path, { method = 'GET', body, headers = {} } = {}) {
  const { keystring, shared_secret } = await etsyKeys();
  const token = await etsyAccessToken();
  const res = await fetch(ETSY_API + path, {
    method, body,
    headers: { 'x-api-key': `${keystring}:${shared_secret}`, Authorization: `Bearer ${token}`, Accept: 'application/json', ...headers },
  });
  const text = await res.text();
  let j; try { j = text ? JSON.parse(text) : {}; } catch { j = { raw: text }; }
  if (!res.ok) throw new Error(`Etsy ${method} ${path} failed (${res.status}): ${j.error || text.slice(0, 200)}`);
  return j;
}

// ── Etsy tasks (one at a time, single use) ──
// A `task_<state>` row in dna-etsy ({ action, payload, createdAt }) is written ahead of time by someone with
// DynamoDB access (David, or Claude through the AWS connector), then GET /admin/etsy/task?state=… runs it once.
// Public like the connect routes, and inert without a fresh row. Actions are a fixed list; each calls only
// the connected shop's own endpoints. Results come back as JSON (never tokens or keys).
const ETSY_TASKS = {
  // Read-only lookups needed to build listings.
  async info() {
    const shopId = await etsyShopId();
    const [ship, ready] = await Promise.all([
      etsyApi(`/shops/${shopId}/shipping-profiles`),
      etsyApi(`/shops/${shopId}/readiness-state-definitions`).catch((e) => ({ error: e.message })),
    ]);
    const tax = await etsyApi('/seller-taxonomy/nodes');
    const prints = [];
    const walk = (nodes, trail) => (nodes || []).forEach((n) => {
      const t = [...trail, n.name];
      if (/print/i.test(n.name)) prints.push({ id: n.id, path: t.join(' > ') });
      walk(n.children, t);
    });
    walk(tax.results, []);
    return {
      shopId,
      shippingProfiles: (ship.results || []).map((p) => ({ id: p.shipping_profile_id, title: p.title, type: p.profile_type })),
      readiness: ready.results ? ready.results.map((r) => ({ id: r.readiness_state_id, state: r.readiness_state, min: r.min_processing_days ?? r.min_processing_time, max: r.max_processing_days ?? r.max_processing_time })) : ready,
      printTaxonomy: prints.slice(0, 40),
    };
  },
  // Create one draft listing with size variations. payload: { squareItemId, listing: {...createDraftListing fields}, variations: [{ name, price, sku }], readinessStateId }
  async draft(p) {
    if (!p?.squareItemId || !p?.listing || !Array.isArray(p.variations) || !p.variations.length) throw new Error('draft: missing squareItemId, listing or variations');
    const shopId = await etsyShopId();
    const prior = (await dynamo.send(new GetCommand({ TableName: ETSY_TABLE, Key: { id: `listing_${p.squareItemId}` } }))).Item;
    if (prior?.listingId) return { skipped: true, reason: 'already listed', listingId: prior.listingId };
    const created = await etsyApi(`/shops/${shopId}/listings`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...p.listing, type: 'physical', quantity: 1 }),
    });
    const listingId = created.listing_id;
    await dynamo.send(new PutCommand({ TableName: ETSY_TABLE, Item: { id: `listing_${p.squareItemId}`, listingId, createdAt: new Date().toISOString(), state: 'draft' } }));
    const SIZE = 513; // custom property slot for "Size"
    const inv = await etsyApi(`/listings/${listingId}/inventory`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        products: p.variations.map((v) => ({
          sku: v.sku || '',
          property_values: [{ property_id: SIZE, property_name: 'Size', value_ids: [], values: [v.name] }],
          offerings: [{ price: Number(v.price), quantity: 999, is_enabled: true, readiness_state_id: p.readinessStateId }],
        })),
        price_on_property: [SIZE], quantity_on_property: [], sku_on_property: [SIZE], readiness_state_on_property: [],
      }),
    });
    return { listingId, url: created.url, state: created.state, products: (inv.products || []).length };
  },
  // Change fields on an existing listing. payload: { listingId, fields: { should_auto_renew, item_weight, ... } }
  async update(p) {
    const ALLOWED = ['should_auto_renew', 'item_weight', 'item_weight_unit', 'item_length', 'item_width', 'item_height',
      'item_dimensions_unit', 'title', 'description', 'tags', 'shipping_profile_id', 'taxonomy_id', 'when_made', 'who_made',
      'shop_section_id'];
    if (!p?.listingId || !p?.fields || typeof p.fields !== 'object') throw new Error('update: missing listingId or fields');
    const fields = Object.fromEntries(Object.entries(p.fields).filter(([k]) => ALLOWED.includes(k)));
    if (!Object.keys(fields).length) throw new Error('update: no allowed fields');
    const shopId = await etsyShopId();
    const r = await etsyApi(`/shops/${shopId}/listings/${p.listingId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields),
    });
    return { listingId: r.listing_id, state: r.state, changed: Object.keys(fields),
      should_auto_renew: r.should_auto_renew, item_weight: r.item_weight, item_weight_unit: r.item_weight_unit };
  },
  // Shop sections (Dec 5 2026: "Prints" and "Original Paintings"). payload: { titles: [..] } → each title's section id,
  // creating any that don't exist yet. Empty sections stay hidden on the shop page.
  async sections(p) {
    const titles = Array.isArray(p?.titles) ? p.titles.map((t) => String(t).trim()).filter(Boolean) : [];
    if (!titles.length || titles.some((t) => t.length > 24)) throw new Error('sections: titles (each at most 24 characters) required');
    const shopId = await etsyShopId();
    const have = (await etsyApi(`/shops/${shopId}/sections`)).results || [];
    const out = {};
    for (const t of titles) {
      let sec = have.find((x) => x.title === t);
      if (!sec) sec = await etsyApi(`/shops/${shopId}/sections`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ title: t }).toString() });
      out[t] = { id: sec.shop_section_id, created: !have.includes(sec) };
    }
    return out;
  },
  // Find or create a fixed-price, US-only shipping profile by title (Dec 5 2026: originals ship free in the US; David
  // buys the cheapest label per sale, usually UPS Ground). payload: { title, cost (dollars, default 0), minDays, maxDays,
  // minProcessing, maxProcessing, postalCode }. Returns { id, created }.
  async shipprofile(p) {
    const title = String(p?.title || '').trim();
    if (!title || title.length > 100) throw new Error('shipprofile: title required');
    const shopId = await etsyShopId();
    const have = ((await etsyApi(`/shops/${shopId}/shipping-profiles`)).results || []).find((x) => x.title === title);
    if (have) return { id: have.shipping_profile_id, created: false };
    const cost = Number(p.cost ?? 0);
    const body = new URLSearchParams({
      title, origin_country_iso: 'US', destination_country_iso: 'US',
      primary_cost: cost.toFixed(2), secondary_cost: cost.toFixed(2),
      min_processing_time: String(p.minProcessing ?? 3), max_processing_time: String(p.maxProcessing ?? 5),
      processing_time_unit: 'business_days',
      origin_postal_code: String(p.postalCode || '66205'),
      shipping_carrier_id: '0', min_delivery_days: String(p.minDays ?? 2), max_delivery_days: String(p.maxDays ?? 7),
    });
    const r = await etsyApi(`/shops/${shopId}/shipping-profiles`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
    return { id: r.shipping_profile_id, created: true };
  },
  // Read-only: a category's full subtree and its attributes (properties). payload: { nodeId }
  async taxonomy(p) {
    const nodeId = Number(p?.nodeId);
    if (!Number.isInteger(nodeId) || nodeId <= 0) throw new Error('taxonomy: missing nodeId');
    const tax = await etsyApi('/seller-taxonomy/nodes');
    let node = null;
    const find = (nodes, trail) => (nodes || []).forEach((n) => { const t = [...trail, n.name]; if (n.id === nodeId) node = { n, path: t.join(' > ') }; else find(n.children, t); });
    find(tax.results, []);
    if (!node) throw new Error('taxonomy: no such category');
    const sub = [];
    const walk = (nodes, trail) => (nodes || []).forEach((n) => { const t = [...trail, n.name]; sub.push({ id: n.id, path: t.join(' > ') }); walk(n.children, t); });
    walk(node.n.children, [node.path]);
    const props = await etsyApi(`/seller-taxonomy/nodes/${nodeId}/properties`);
    return {
      path: node.path, children: sub,
      properties: (props.results || []).map((q) => ({
        id: q.property_id, name: q.display_name || q.name, required: !!q.is_required, multi: !!q.is_multivalued,
        scales: (q.scales || []).map((x) => ({ id: x.scale_id, name: x.display_name })),
        values: (q.possible_values || []).map((v) => ({ id: v.value_id, name: v.name })),
        selected: (q.selected_values || []).map((v) => ({ id: v.value_id, name: v.name })),
      })),
    };
  },
  // Set one attribute on one of our listings. payload: { listingId, propertyId, valueIds: [..], values: [..], scaleId? }
  // Only listings this shop's draft task created (a listing_<squareItemId> row points at them).
  async property(p) {
    const listingId = Number(p?.listingId), propertyId = Number(p?.propertyId);
    if (!Number.isInteger(listingId) || !Number.isInteger(propertyId)) throw new Error('property: missing listingId or propertyId');
    const ours = { ...(await etsyListingMap()), ...(await etsyOrigMap()) };
    if (!ours[String(listingId)]) throw new Error('property: not one of our listings');
    const valueIds = (p.valueIds || []).map(Number).filter(Number.isInteger);
    const values = (p.values || []).map(String);
    if (!valueIds.length && !values.length) throw new Error('property: no values');
    const shopId = await etsyShopId();
    const body = { value_ids: valueIds, values, ...(p.scaleId != null ? { scale_id: Number(p.scaleId) } : {}) };
    const r = await etsyApi(`/shops/${shopId}/listings/${listingId}/properties/${propertyId}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return { listingId, propertyId: r.property_id, values: r.values, valueIds: r.value_ids };
  },
  // Upload one video to a listing (Etsy allows one per listing). payload: { listingId, url, name }
  async video(p) {
    if (!p?.listingId || !p?.url) throw new Error('video: missing listingId or url');
    const u = new URL(p.url);
    if (u.hostname !== 'davidnicholsonart.com' || !u.pathname.startsWith('/etsy-videos/')) throw new Error('video: host or path not allowed');
    const v = await fetch(p.url);
    if (!v.ok) throw new Error(`video: fetch failed (${v.status})`);
    const blob = await v.blob();
    const form = new FormData();
    form.append('video', blob, u.pathname.split('/').pop());
    form.append('name', String(p.name || u.pathname.split('/').pop()).slice(0, 100));
    const shopId = await etsyShopId();
    const r = await etsyApi(`/shops/${shopId}/listings/${p.listingId}/videos`, { method: 'POST', body: form });
    return { videoId: r.video_id, state: r.video_state };
  },
  // Find, and optionally remove, duplicate videos on our listings. payload: { listingIds?: [..], dryRun = true }
  // Keeps the first-uploaded video (lowest video_id) on each listing and never deletes a listing's only video.
  // Only listings the draft task created (listing_<squareItemId> rows); default is all of them.
  async videodedupe(p) {
    const ours = await etsyListingMap();
    const ids = (Array.isArray(p?.listingIds) && p.listingIds.length ? p.listingIds.map(String) : Object.keys(ours));
    const foreign = ids.filter((id) => !ours[id]);
    if (foreign.length) throw new Error('videodedupe: not one of our listings: ' + foreign.join(', '));
    const dryRun = p?.dryRun !== false;
    const shopId = dryRun ? null : await etsyShopId();
    const report = [];
    for (const id of ids) {
      const res = await etsyApi(`/listings/${id}/videos`);
      const vids = (res.results || []).map((v) => Number(v.video_id)).filter(Boolean).sort((a, b) => a - b);
      if (vids.length < 2) { report.push({ listingId: Number(id), videos: vids.length }); continue; }
      const [keep, ...extra] = vids;
      const deleted = [];
      if (!dryRun) {
        for (const vid of extra) {
          await etsyApi(`/shops/${shopId}/listings/${id}/videos/${vid}`, { method: 'DELETE' });
          deleted.push(vid);
        }
      }
      report.push({ listingId: Number(id), videos: vids.length, keep, extra, deleted });
    }
    return { dryRun, checked: ids.length, withDuplicates: report.filter((r) => r.videos > 1).length, report: report.filter((r) => r.videos !== 1) };
  },
  // Create one draft listing for an ORIGINAL painting (Dec 3 2026). payload: { squareItemId, listing: {...createDraftListing
  // fields: title, description, tags, taxonomy_id, shipping_profile_id, readiness_state_id, who_made, when_made, materials...} }
  // Price, quantity (1), package size and weight are set here from the live originals data, never from the payload,
  // so the Etsy price is the site price + ETSY_ORIG_MARKUP. Refused for an original that is not available, is at a gallery, already
  // has a listing, or does not fit a standard box. Map row: orig_<squareItemId>.
  async original(p) {
    if (!p?.squareItemId || !p?.listing) throw new Error('original: missing squareItemId or listing');
    const prior = (await dynamo.send(new GetCommand({ TableName: ETSY_TABLE, Key: { id: `orig_${p.squareItemId}` } }))).Item;
    if (prior?.listingId) return { skipped: true, reason: 'already listed', listingId: prior.listingId };
    const o = (await buildOriginals()).find((x) => x.id === p.squareItemId);
    if (!o) throw new Error('original: not an available original');
    if (o.atGallery) throw new Error('original: at a gallery');
    if (!o.price) throw new Error('original: no price');
    const box = etsyOrigBox(o.width, o.height);
    if (!box) throw new Error(`original: ${o.width} x ${o.height} does not fit a standard box`);
    const shopId = await etsyShopId();
    const created = await etsyApi(`/shops/${shopId}/listings`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...p.listing, type: 'physical', quantity: 1, price: o.price + ETSY_ORIG_MARKUP,
        item_weight: box.lb, item_weight_unit: 'lb', item_length: box.l, item_width: box.w, item_height: box.h, item_dimensions_unit: 'in',
      }),
    });
    await dynamo.send(new PutCommand({ TableName: ETSY_TABLE, Item: {
      id: `orig_${p.squareItemId}`, listingId: created.listing_id, createdAt: new Date().toISOString(),
      price: o.price + ETSY_ORIG_MARKUP, readinessStateId: p.listing.readiness_state_id ?? null,
    } }));
    // Attributes (Dec 6 2026; IDs in dna-catalog-and-sales, shared by the Acrylic and Oil categories). A failed
    // attribute is reported, not thrown: the draft exists and can be fixed with the property task.
    const attributes = [];
    for (const a of etsyOrigAttributes(o)) {
      try {
        await etsyApi(`/shops/${shopId}/listings/${created.listing_id}/properties/${a.propertyId}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ value_ids: a.valueIds, values: a.values, ...(a.scaleId != null ? { scale_id: a.scaleId } : {}) }),
        });
        attributes.push({ name: a.name, ok: true });
      } catch (e) {
        attributes.push({ name: a.name, ok: false, error: e.message });
      }
    }
    return { listingId: created.listing_id, url: created.url, state: created.state, price: o.price + ETSY_ORIG_MARKUP, box, attributes };
  },
  // Size fields on original listings (David, Dec 12 2026). payload: { offset = 0, limit = 10, dryRun = true, text = false }.
  // Reads each original listing's title, description and attributes, takes the size from the description's size
  // bullet (checked against Square), and reports the new bullet and size attributes: framed size for canvases, panel
  // size 1.5" deep unframed for wood panels (which also get surface, framing, and "Framed" taken out of the title).
  // Also reports where the opening text differs from Square's line; text: true writes that too. dryRun: false writes.
  // A listing whose bullet isn't found, or whose size disagrees with Square, is reported and left alone. Batches of
  // 10 stay inside API Gateway's 29 s limit.
  async origsize(p) {
    const dryRun = p?.dryRun !== false, withText = p?.text === true;
    const offset = Math.max(0, Number(p?.offset) || 0), limit = Math.min(12, Math.max(1, Number(p?.limit) || 10));
    const all = (await etsyOrigRows()).sort((a, b) => String(a.listingId).localeCompare(String(b.listingId)));
    const rows = all.slice(offset, offset + limit);
    const shopId = await etsyShopId();
    const sq = Object.fromEntries((await buildOriginals()).map((o) => [o.id, o]));
    const report = [];
    for (const r of rows) {
      const id = String(r.listingId);
      const item = { listingId: Number(id), state: r.state };
      try {
        const l = await etsyApi(`/listings/${id}`);
        item.title = l.title;
        const desc = String(l.description || '');
        const m = desc.match(ETSY_SIZE_BULLET);
        if (!m) { item.skipped = 'size bullet not found'; report.push(item); continue; }
        const w = m[1], h = m[2];
        const o = sq[r.id.slice(5)];
        if (o && (Number(o.width) !== Number(w) || Number(o.height) !== Number(h))) {
          item.skipped = `description says ${w} × ${h}, Square says ${o.width} × ${o.height}`; report.push(item); continue;
        }
        const panel = o ? etsyIsPanel(o.medium) : m[3] === ' wood panel';
        const kind = panel ? 'panel' : (m[3] === ' canvas' ? 'canvas' : 'other');
        const props = await etsyApi(`/shops/${shopId}/listings/${id}/properties`);
        const cur = Object.fromEntries((props.results || []).map((x) => [x.property_id, (x.values || []).join(', ')]));
        const want = panel && o ? etsyOrigAttributes(o) : etsyOrigSizeAttributes(w, h, panel);
        const bullet = etsySizeBullet(w, h, kind);
        let newDesc = desc.replace(m[0], bullet);
        const cut = desc.indexOf('\n\n• ');
        const opening = cut > 0 ? desc.slice(0, cut) : '';
        const sqLine = o ? etsyCleanDesc(o.desc) : null;
        if (sqLine != null && opening !== sqLine) {
          item.text = { etsy: opening, square: sqLine };
          if (withText) newDesc = (sqLine ? sqLine + '\n\n' : '') + newDesc.slice(cut > 0 ? cut + 2 : 0);
        }
        const newTitle = panel ? l.title.replace(/, Framed(?=,)/, '') : l.title;
        item.before = { bullet: m[0], ...Object.fromEntries(want.map((a) => [a.name.toLowerCase(), cur[a.propertyId] ?? null])) };
        item.after = { bullet, ...Object.fromEntries(want.map((a) => [a.name.toLowerCase(), a.values[0]])) };
        if (newTitle !== l.title) { item.before.title = l.title; item.after.title = newTitle; }
        if (!dryRun) {
          const fields = {};
          if (newDesc !== desc) fields.description = newDesc;
          if (newTitle !== l.title) fields.title = newTitle;
          if (Object.keys(fields).length) {
            await etsyApi(`/shops/${shopId}/listings/${id}`, {
              method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields),
            });
          }
          for (const a of want) {
            await etsyApi(`/shops/${shopId}/listings/${id}/properties/${a.propertyId}`, {
              method: 'PUT', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ value_ids: a.valueIds, values: a.values, ...(a.scaleId != null ? { scale_id: a.scaleId } : {}) }),
            });
          }
          item.written = true;
        }
      } catch (e) {
        item.error = e.message;
      }
      report.push(item);
    }
    return { dryRun, text: withText, total: all.length, offset, next: offset + limit < all.length ? offset + limit : null, report };
  },
  // Read-only: what the originals sync would do right now, without doing it.
  async originalsync() { return await syncEtsyOriginals({ dryRun: true }); },
  // Upload one image to a listing. payload: { listingId, url, rank, alt }
  async image(p) {
    if (!p?.listingId || !p?.url) throw new Error('image: missing listingId or url');
    const u = new URL(p.url);
    if (!['davidnicholsonart.com', 'items-images-production.s3.us-west-2.amazonaws.com'].includes(u.hostname)) throw new Error('image: host not allowed');
    const img = await fetch(p.url);
    if (!img.ok) throw new Error(`image: fetch failed (${img.status})`);
    const blob = await img.blob();
    const form = new FormData();
    form.append('image', blob, (u.pathname.split('/').pop() || 'image.jpg'));
    if (p.rank) form.append('rank', String(p.rank));
    if (p.alt) form.append('alt_text', String(p.alt).slice(0, 250));
    const shopId = await etsyShopId();
    const r = await etsyApi(`/shops/${shopId}/listings/${p.listingId}/images`, { method: 'POST', body: form });
    return { listingImageId: r.listing_image_id, rank: r.rank };
  },
};

async function etsyShopId() {
  const t = (await dynamo.send(new GetCommand({ TableName: ETSY_TABLE, Key: { id: 'tokens' } }))).Item;
  if (!t?.shopId) throw new Error('Etsy is not connected');
  return t.shopId;
}

async function etsyTask(q) {
  const state = q?.state;
  if (!state || !ETSY_STATE_RE.test(state)) return err('Invalid or expired task', 400);
  const row = (await dynamo.send(new GetCommand({ TableName: ETSY_TABLE, Key: { id: `task_${state}` } }))).Item;
  if (!row || !(Date.now() - Number(row.createdAt || 0) < ETSY_PENDING_MS) || !Object.hasOwn(ETSY_TASKS, row.action)) return err('Invalid or expired task', 400);
  await dynamo.send(new DeleteCommand({ TableName: ETSY_TABLE, Key: { id: row.id } })); // single use
  try {
    const payload = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
    return ok({ action: row.action, result: await ETSY_TASKS[row.action](payload) });
  } catch (e) {
    console.error('Etsy task', row.action, e);
    return err(e.message || 'Etsy task failed', 502);
  }
}

async function etsyCallback(q) {
  if (q?.error) return etsyPage(400, 'Etsy did not connect', [`Etsy returned: ${q.error_description || q.error}`]);
  const p = await etsyPending(q?.state);
  if (!p || !q?.code) return etsyPage(400, 'Link expired', ['This Etsy connect attempt is invalid or has expired. Ask for a new link.']);
  await dynamo.send(new DeleteCommand({ TableName: ETSY_TABLE, Key: { id: p.id } })); // single use
  const { keystring } = await etsyKeys();
  const j = await etsyTokenRequest({ grant_type: 'authorization_code', client_id: keystring, redirect_uri: ETSY_REDIRECT, code: q.code, code_verifier: p.verifier });
  const userId = String(j.access_token).split('.')[0];
  await etsySaveTokens(j, { userId, connectedAt: new Date().toISOString() });
  // Read-only check: find the shop this login owns and record it.
  const shop = await etsyApi(`/users/${encodeURIComponent(userId)}/shops`);
  const s = shop?.shop_id ? shop : (shop?.results?.[0] || {});
  if (!s.shop_id) return etsyPage(200, 'Etsy connected, but no shop found', ['The tokens were saved, but Etsy returned no shop for this login.']);
  await dynamo.send(new UpdateCommand({
    TableName: ETSY_TABLE, Key: { id: 'tokens' },
    UpdateExpression: 'SET shopId = :i, shopName = :n', ExpressionAttributeValues: { ':i': s.shop_id, ':n': s.shop_name || '' },
  }));
  return etsyPage(200, 'Etsy connected', [
    `Shop: ${s.shop_name || '(no name)'} (id ${s.shop_id})`,
    `Active listings: ${s.listing_active_count ?? 'unknown'}`,
    'You can close this page.',
  ]);
}

// ── Etsy order sync (Etsy receipts → dna-sales) ──
// Same shape as the Square online sweep: runs on every admin load (capped with it) and on the scheduled task.
// Each paid receipt becomes one sale row per unit (id etsy_{receiptId}_{n}, conditional put), decrements the
// painting's print stock, and gets a marker row sync_etsy_{receiptId} so it is handled once — editing or deleting
// a synced sale in admin (e.g. after a refund) never re-logs it.
// channel 'etsy'. No `tax` field: Etsy collects and remits sales tax as marketplace
// facilitator, so these rows stay out of the Kansas tax-collected figures. `price` is the item price the buyer
// paid (shipping is not in it, same as Square online rows). Etsy's fees go on each row as `etsyFees` (see etsyFillFees).
// Paintings are matched by the listing_<squareItemId> rows the draft task wrote, then by the title before " | ".
const ETSY_LOG_SINCE = Date.parse('2026-11-29T00:00:00Z') / 1000;   // shop opened with no sales; don't move earlier

// ── Etsy originals (Dec 3 2026) ──
// Etsy price = site price + ETSY_ORIG_MARKUP (David, Dec 5 2026): covers shipping, since originals ship free in
// the US on Etsy (fixed $0 profile, labels bought per sale).
const ETSY_ORIG_MARKUP = 200;
// Standard boxes for framed originals (frame adds ~1" a side, 1.5" deep; 1.5-2" padding). A painting fits a box when
// its long side + 5 and short side + 5 fit the box's length and width. Sizes and weights are estimates (David, Dec 3
// 2026: canvases 1.5" deep, all framed in light wood); correct them here once a packed box is weighed.
const ETSY_ORIG_BOXES = [
  { l: 26, w: 22, h: 6, lb: 7 },
  { l: 34, w: 28, h: 6, lb: 10 },
  { l: 45, w: 35, h: 6, lb: 17 },   // 30 x 40 framed weighs 13.75 lb (David, Dec 5 2026) + box
];
// Etsy attributes for an original (David, Dec 12 2026). Canvases are sold framed: the size fields give the FRAMED
// size (frame adds 1" per side, 2.25" deep; the canvas size stays in the description). Wood panels (1.5" deep) are sold
// unframed: panel size, 1.5" deep, surface "Wood & hardboard", framing "Unframed". Mat included (570246213632) is
// skipped on purpose.
const ETSY_FRAME_ADD = 1, ETSY_FRAMED_DEPTH = '2.25', ETSY_PANEL_DEPTH = '1.5';
const etsyFramed = (n) => String(Number(n) + ETSY_FRAME_ADD);
const etsyIsPanel = (medium) => /\bpanel\b/i.test(medium || '');
function etsyOrigAttributes(o) {
  const panel = etsyIsPanel(o.medium);
  return [
    { name: 'Surface', propertyId: 570246213482, valueIds: [panel ? 4129 : 4128], values: [panel ? 'Wood & hardboard' : 'Stretched canvas'] },
    { name: 'Framing', propertyId: 145330288558, valueIds: [panel ? 2342 : 2341], values: [panel ? 'Unframed' : 'Framed'] },
    ...etsyOrigSizeAttributes(o.width, o.height, panel),
  ];
}
function etsyOrigSizeAttributes(width, height, panel) {
  const INCHES = 5;
  const w = panel ? String(width) : etsyFramed(width), h = panel ? String(height) : etsyFramed(height);
  return [
    { name: 'Width', propertyId: 47626759898, valueIds: [], values: [w], scaleId: INCHES },
    { name: 'Height', propertyId: 47626759834, valueIds: [], values: [h], scaleId: INCHES },
    { name: 'Depth', propertyId: 54142602037, valueIds: [], values: [panel ? ETSY_PANEL_DEPTH : ETSY_FRAMED_DEPTH], scaleId: INCHES },
  ];
}
// The size bullet originals.py writes, old form or new. Old: '• 30 × 40 in canvas, 1.5" deep, framed' or
// '• 16 × 20 in, framed'. New: '• 30 × 40 in canvas, framed to 31 × 41 × 2.25 in', '• 16 × 20 in wood panel, 1.5" deep,
// unframed', other surfaces '• 30 × 30 in, framed to 31 × 31 in'.
const ETSY_SIZE_BULLET = /^• (\d+(?:\.\d+)?) × (\d+(?:\.\d+)?) in( canvas| wood panel)?, (?:1\.5" deep, (?:un)?framed|framed)(?: to [^\n]*)?$/m;
function etsySizeBullet(w, h, kind) {
  if (kind === 'panel') return `• ${w} × ${h} in wood panel, 1.5" deep, unframed`;
  if (kind === 'canvas') return `• ${w} × ${h} in canvas, framed to ${etsyFramed(w)} × ${etsyFramed(h)} × ${ETSY_FRAMED_DEPTH} in`;
  return `• ${w} × ${h} in, framed to ${etsyFramed(w)} × ${etsyFramed(h)} in`;
}
// Square's visible line for an Etsy description: drop any sentence about prints (same as originals.py clean_desc).
const etsyCleanDesc = (d) => String(d || '').trim().split(/(?<=[.!?])\s+/).filter((x) => x && !/\bprints?\b/i.test(x)).join(' ');
function etsyOrigBox(width, height) {
  if (!width || !height) return null;
  const long = Math.max(width, height), short = Math.min(width, height);
  return ETSY_ORIG_BOXES.find((b) => long + 5 <= b.l && short + 5 <= b.w) || null;
}

// orig_<squareItemId> rows → { listingId: row }
async function etsyOrigRows() {
  const rows = [];
  let ExclusiveStartKey;
  do {
    const res = await dynamo.send(new ScanCommand({
      TableName: ETSY_TABLE, FilterExpression: 'begins_with(id, :p)', ExpressionAttributeValues: { ':p': 'orig_' },
      ...(ExclusiveStartKey ? { ExclusiveStartKey } : {}),
    }));
    for (const r of (res.Items || [])) if (r.id?.startsWith('orig_') && r.listingId) rows.push(r);
    ExclusiveStartKey = res.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return rows;
}

// Read-only state check for the public /originals feed (Dec 6 2026): at most once per ETSY_ORIG_CHECK_MS across all
// Lambda instances (claimed with a conditional write on the origcheck row), reads the listings' states from Etsy and
// records changed ones. Only `state` and `syncedAt` are written, so it never overwrites what syncEtsyOriginals sets
// (endedBySync, price). Never writes to Etsy.
const ETSY_ORIG_CHECK_MS = 10 * 60 * 1000;
async function refreshEtsyOrigStates(rows) {
  if (!rows.length) return rows;
  const now = Date.now();
  try {
    await dynamo.send(new UpdateCommand({
      TableName: ETSY_TABLE, Key: { id: 'origcheck' }, UpdateExpression: 'SET checkedAt = :n',
      ConditionExpression: 'attribute_not_exists(checkedAt) OR checkedAt < :c',
      ExpressionAttributeValues: { ':n': now, ':c': now - ETSY_ORIG_CHECK_MS },
    }));
  } catch (e) {
    if (e.name === 'ConditionalCheckFailedException') return rows;   // checked recently
    throw e;
  }
  const ids = rows.map((r) => String(r.listingId));
  const states = {};
  for (let i = 0; i < ids.length; i += 100) {
    const res = await etsyApi(`/listings/batch?listing_ids=${ids.slice(i, i + 100).join(',')}`);
    for (const l of (res.results || [])) states[String(l.listing_id)] = l.state;
  }
  const changed = rows.filter((r) => states[String(r.listingId)] && states[String(r.listingId)] !== r.state);
  await Promise.all(changed.map((r) => dynamo.send(new UpdateCommand({
    TableName: ETSY_TABLE, Key: { id: r.id }, UpdateExpression: 'SET #s = :s, syncedAt = :t',
    ExpressionAttributeNames: { '#s': 'state' },
    ExpressionAttributeValues: { ':s': states[String(r.listingId)], ':t': new Date().toISOString() },
  }))));
  return rows.map((r) => (states[String(r.listingId)] ? { ...r, state: states[String(r.listingId)] } : r));
}

// Keep Etsy original listings in step with the site. For each listing the draft task made:
//  - no longer available (Square toggle off, At Gallery, or an original sale logged in admin) and active on Etsy
//    → deactivated (endedBySync marks it ours to bring back)
//  - available again and deactivated by this sync → reactivated (Etsy charges its listing fee)
//  - active or draft and the site price changed → Etsy price updated
// Drafts are never published here and sold-out listings are left alone. Runs with the order sync.
async function syncEtsyOriginals({ dryRun = false } = {}) {
  const rows = await etsyOrigRows();
  if (!rows.length) return { checked: 0, actions: [] };
  const tok = (await dynamo.send(new GetCommand({ TableName: ETSY_TABLE, Key: { id: 'tokens' } }))).Item;
  if (!tok?.shopId) return { checked: 0, actions: [] };
  const [originals, idx, salesRes] = await Promise.all([
    buildOriginals(),
    regPaintingIndex(),
    dynamo.send(new ScanCommand({ TableName: SALES_TABLE, FilterExpression: '#ty = :o', ExpressionAttributeNames: { '#ty': 'type' }, ExpressionAttributeValues: { ':o': 'original' }, ProjectionExpression: 'paintingId, #ty' })),
  ]);
  const avail = Object.fromEntries(originals.map((o) => [o.id, o]));
  const soldPaintingIds = new Set((salesRes.Items || []).filter((x) => x.type === 'original').map((x) => x.paintingId));
  const ids = rows.map((r) => String(r.listingId));
  const states = {};
  for (let i = 0; i < ids.length; i += 100) {
    const res = await etsyApi(`/listings/batch?listing_ids=${ids.slice(i, i + 100).join(',')}`);
    for (const l of (res.results || [])) states[String(l.listing_id)] = l;
  }
  const actions = [];
  for (const r of rows) {
    const sq = r.id.slice(5);
    const l = states[String(r.listingId)];
    if (!l) continue;
    const o = avail[sq];
    const painting = idx.bySquare[sq];
    const available = !!o && !o.atGallery && !(painting && soldPaintingIds.has(painting.id));
    const etsyCents = l.price ? Math.round(Number(l.price.amount) * 100 / (Number(l.price.divisor) || 100)) : null;
    const stateChanged = r.state !== l.state;
    r.state = l.state;   // what Etsy says now; the site shows a buy link only for 'active'
    let act = null;
    if (!available && l.state === 'active') act = { do: 'deactivate' };
    else if (available && l.state === 'inactive' && r.endedBySync) act = { do: 'reactivate' };
    const etsyPrice = o?.price ? o.price + ETSY_ORIG_MARKUP : null;
    if (available && (l.state === 'active' || l.state === 'draft' || act?.do === 'reactivate') && etsyPrice && etsyCents !== etsyPrice * 100) {
      act = { ...(act || {}), price: etsyPrice };
    }
    if (!act) {
      if (stateChanged && !dryRun) await dynamo.send(new PutCommand({ TableName: ETSY_TABLE, Item: { ...r, syncedAt: new Date().toISOString() } }));
      continue;
    }
    actions.push({ squareItemId: sq, listingId: r.listingId, title: l.title, state: l.state, ...act });
    if (dryRun) continue;
    try {
      if (act.do) {
        await etsyApi(`/shops/${tok.shopId}/listings/${r.listingId}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ state: act.do === 'deactivate' ? 'inactive' : 'active' }),
        });
        r.endedBySync = act.do === 'deactivate';
        r.state = act.do === 'deactivate' ? 'inactive' : 'active';
      }
      if (act.price) {
        await etsyApi(`/listings/${r.listingId}/inventory`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ products: [{ sku: '', property_values: [], offerings: [{
            price: act.price, quantity: 1, is_enabled: true,
            ...(r.readinessStateId ? { readiness_state_id: Number(r.readinessStateId) } : {}),
          }] }] }),
        });
        r.price = act.price;
      }
      await dynamo.send(new PutCommand({ TableName: ETSY_TABLE, Item: { ...r, syncedAt: new Date().toISOString() } }));
    } catch (e) {
      console.error('Etsy originals sync', r.listingId, e.message);
      actions[actions.length - 1].error = e.message;
    }
  }
  if (actions.length && !dryRun) console.log('Etsy originals sync:', JSON.stringify(actions));
  return { checked: rows.length, dryRun, actions };
}

// listingId → squareItemId for original listings (orig_ rows)
async function etsyOrigMap() {
  return Object.fromEntries((await etsyOrigRows()).map((r) => [String(r.listingId), r.id.slice(5)]));
}

async function etsyListingMap() {
  const map = {};
  let ExclusiveStartKey;
  do {
    const res = await dynamo.send(new ScanCommand({
      TableName: ETSY_TABLE, ProjectionExpression: 'id, listingId',
      FilterExpression: 'begins_with(id, :p)', ExpressionAttributeValues: { ':p': 'listing_' },
      ...(ExclusiveStartKey ? { ExclusiveStartKey } : {}),
    }));
    for (const r of (res.Items || [])) if (r.id?.startsWith('listing_') && r.listingId) map[String(r.listingId)] = r.id.slice(8);
    ExclusiveStartKey = res.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return map;
}

function isLoggableEtsyReceipt(r) {
  if (!r || !r.is_paid) return false;
  const st = String(r.status || '').toLowerCase();
  return st !== 'canceled' && st !== 'fully refunded';
}

async function logEtsyReceipt(receipt, idx, listingMap, origMap = {}) {
  const receiptId = String(receipt.receipt_id);
  const syncedAt = new Date().toISOString();
  const shipState = String(receipt.country_iso || 'US').toUpperCase() === 'US'
    ? String(receipt.state || '').toUpperCase().slice(0, 3) : '';
  let logged = 0, already = 0, n = 0;
  const unmatched = [], saleIds = [];
  for (const t of (receipt.transactions || [])) {
    const qty = Math.max(1, parseInt(t.quantity, 10) || 1);
    const div = Number(t.price?.divisor) || 100;
    const unitCents = Math.round((Number(t.price?.amount) || 0) * 100 / div);
    const sizeText = (t.variations || []).map(v => v.formatted_value).join(' ');
    const origSq = origMap[String(t.listing_id)];
    const size = origSq ? 'original' : regSizeOf(sizeText, unitCents);
    const squareId = origSq || listingMap[String(t.listing_id)];
    const painting = (squareId && idx.bySquare[squareId]) || idx.byTitle[regNormTitle(String(t.title || '').split(' | ')[0].replace(/,\s*Fine Art Print\s*$/i, ''))];
    const ts = (t.paid_timestamp || receipt.create_timestamp || receipt.created_timestamp) * 1000;
    const date = new Date(ts || Date.now()).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
    for (let u = 0; u < qty; u++, n++) {
      if (!painting) { unmatched.push(t.title || String(t.listing_id)); continue; }
      const sale = {
        id: `etsy_${receiptId}_${n}`,
        paintingId: painting.id,
        date,
        type: size,
        channel: 'etsy',
        price: unitCents / 100,
        etsyReceipt: receiptId,
        ...(shipState ? { shipState } : {}),
        syncedAt,
      };
      try {
        await dynamo.send(new PutCommand({ TableName: SALES_TABLE, Item: sale, ConditionExpression: 'attribute_not_exists(id)' }));
      } catch (e) {
        if (e.name === 'ConditionalCheckFailedException') { already++; continue; }
        throw e;
      }
      if (size !== 'original') await noteStockChange(sale.id, await takePrintStock(painting.id, size, 'Etsy'));
      logged++;
      saleIds.push({ id: sale.id, cents: unitCents });
    }
  }
  if (unmatched.length) console.warn('Etsy receipt lines not matched to a painting', receiptId, unmatched);
  const marker = {
    id: `sync_etsy_${receiptId}`, paintingId: '__sync__', source: 'etsy', etsyReceipt: receiptId, syncedAt, logged, unmatched,
    receiptTs: Number(receipt.create_timestamp || receipt.created_timestamp) || Math.floor(Date.now() / 1000),
    txnIds: (receipt.transactions || []).map(t => String(t.transaction_id)).filter(x => x && x !== 'undefined'),
    listingIds: [...new Set((receipt.transactions || []).map(t => String(t.listing_id)))],
    saleIds, feesDone: saleIds.length === 0,
  };
  await dynamo.send(new PutCommand({ TableName: SALES_TABLE, Item: marker }));
  return { logged, already, unmatched };
}

// ── Etsy fees on synced sales ──
// Etsy posts its fees to the shop's payment ledger: the transaction fee per order line, the listing renewal
// when a listing sells, and the card processing fee (also on the receipt's Payment as amount_fees). For each
// receipt not yet finished, this sums the fee debits that point at its order lines, its receipt, or (for
// renewals) its listings, and spreads the total over its sale rows by price as `etsyFees` (dollars).
// The processing fee is taken from the Payment only when the ledger has no processing line, so it is never
// counted twice. A receipt is finished once every order line has a fee and the processing fee is in; until then
// it is retried on each sync for 14 days, then kept with whatever was found (feesPartial). Each line found is
// kept on the marker (feeLines) so the figures can be checked against Etsy's order page.
const ETSY_FEE_RETRY_S = 14 * 24 * 3600;
const etsyMoneyCents = (m) => (m && m.amount != null) ? Math.round(Number(m.amount) * 100 / (Number(m.divisor) || 100)) : null;

async function etsyFillFees(shopId, marker) {
  const now = Math.floor(Date.now() / 1000);
  const from = Number(marker.receiptTs) - 3600;
  const to = Math.min(now, Number(marker.receiptTs) + ETSY_FEE_RETRY_S);
  const entries = [];
  for (let page = 0; page < 10; page++) {
    const res = await etsyApi(`/shops/${shopId}/payment-account/ledger-entries?min_created=${from}&max_created=${to}&limit=100&offset=${page * 100}`);
    entries.push(...(res.results || []));
    if ((res.results || []).length < 100) break;
  }
  const txn = new Set((marker.txnIds || []).map(String));
  const listings = new Set((marker.listingIds || []).map(String));
  const rid = String(marker.etsyReceipt);
  const lines = [];
  const feeTxns = new Set();
  for (const e of entries) {
    const amt = Number(e.amount);
    if (!(amt < 0)) continue;                                   // fees are debits
    const ref = String(e.reference_id ?? '');
    const type = String(e.ledger_type || '');
    const renew = /^renew_sold/i.test(type) && listings.has(ref);
    if (!(txn.has(ref) || ref === rid || renew)) continue;
    if (/tax/i.test(type)) continue;                            // Etsy-remitted sales tax is not a fee
    lines.push({ type, ref, cents: -amt });
    if (txn.has(ref)) feeTxns.add(ref);
  }
  let processing = lines.some(l => /process/i.test(l.type));
  if (!processing) {
    const pay = await etsyApi(`/shops/${shopId}/payment-account/receipts/${rid}/payments`).catch(() => null);
    const p0 = pay?.results?.[0];
    const c = etsyMoneyCents(p0?.adjusted_fees) ?? etsyMoneyCents(p0?.amount_fees);
    if (c != null) { lines.push({ type: 'payment_processing_fee', ref: rid, cents: c }); processing = true; }
  }
  const complete = processing && [...txn].every(t => feeTxns.has(t));
  const expired = now > Number(marker.receiptTs) + ETSY_FEE_RETRY_S;
  const totalCents = lines.reduce((a, l) => a + l.cents, 0);
  // Spread over the sale rows by price; the last row takes the rounding remainder.
  const rows = marker.saleIds || [];
  const base = rows.reduce((a, r) => a + (r.cents || 0), 0) || rows.length || 1;
  let left = totalCents;
  for (let i = 0; i < rows.length; i++) {
    const share = i === rows.length - 1 ? left : Math.round(totalCents * ((rows[i].cents || 0) || 1) / base);
    left -= share;
    try {
      await dynamo.send(new UpdateCommand({
        TableName: SALES_TABLE, Key: { id: rows[i].id },
        UpdateExpression: 'SET etsyFees = :f', ConditionExpression: 'attribute_exists(id)',   // never recreate a deleted sale
        ExpressionAttributeValues: { ':f': share / 100 },
      }));
    } catch (e) { if (e.name !== 'ConditionalCheckFailedException') throw e; }
  }
  const done = complete || expired;
  await dynamo.send(new PutCommand({ TableName: SALES_TABLE, Item: {
    ...marker, feeLines: lines, feesCents: totalCents, feesDone: done, ...(done && !complete ? { feesPartial: true } : {}), feesCheckedAt: new Date().toISOString(),
  } }));
  return { totalCents, complete, done };
}

async function etsyFillPendingFees(shopId) {
  const res = await dynamo.send(new ScanCommand({
    TableName: SALES_TABLE, FilterExpression: 'begins_with(id, :p) AND feesDone = :f',
    ExpressionAttributeValues: { ':p': 'sync_etsy_', ':f': false },
  }));
  const pending = (res.Items || []).filter(m => m.id?.startsWith('sync_etsy_') && m.feesDone === false);
  for (const m of pending) {
    try { await etsyFillFees(shopId, m); } catch (e) { console.error('Etsy fees not read for', m.etsyReceipt, e.message); }
  }
  return pending.length;
}

async function syncEtsyOrders() {
  const tok = (await dynamo.send(new GetCommand({ TableName: ETSY_TABLE, Key: { id: 'tokens' } }))).Item;
  if (!tok?.shopId) return 0;   // Etsy not connected: nothing to do, no Etsy calls
  const receipts = [];
  for (let page = 0; page < 5; page++) {
    const res = await etsyApi(`/shops/${tok.shopId}/receipts?was_paid=true&min_created=${ETSY_LOG_SINCE}&sort_on=created&sort_order=asc&limit=100&offset=${page * 100}`);
    receipts.push(...(res.results || []));
    if ((res.results || []).length < 100) break;
  }
  const todo = [];
  for (const r of receipts.filter(isLoggableEtsyReceipt)) {
    const done = await dynamo.send(new GetCommand({ TableName: SALES_TABLE, Key: { id: `sync_etsy_${r.receipt_id}` } }));
    if (!done.Item) todo.push(r);
  }
  let logged = 0;
  if (todo.length) {
    const [idx, listingMap, origMap] = await Promise.all([regPaintingIndex(), etsyListingMap(), etsyOrigMap()]);
    for (const r of todo) logged += (await logEtsyReceipt(r, idx, listingMap, origMap)).logged;
    if (logged) console.log('Etsy order sync: logged', logged, 'sale(s)');
  }
  await etsyFillPendingFees(tok.shopId);
  try { await syncEtsyOriginals(); } catch (e) { console.error('Etsy originals sync failed:', e.message); }
  return logged;
}

// ── Instagram posting (Meta "Instagram API with Unified Login", Dec 1 2026) ──
// Keys: Secrets Manager `dna/meta` (us-east-1) = { appId, appSecret } from the Meta app "DNA Posting", entered by David.
// Optional `configId` there overrides IG_CONFIG_ID (the login configuration id from the app's Login URL).
// Data: table `dna-instagram` (key `id`): `tokens`, `pending_<state>` (connect, 30 min), `q_<time>_<rand>` (queue),
// `post_<time>` (log). Uploaded photos: S3 `instagram/<id>.jpg`, served by CloudFront (excluded from the deploy sync).
// Posting: EventBridge Scheduler sends { task: 'instagram' } twice a week. Oldest queued photo first; when the queue is
// empty, a catalog painting not posted recently. Unified Login returns a Business Integration System User token that
// does not expire by default; API host graph.facebook.com.
const IG_TABLE    = 'dna-instagram';
const IG_SECRET   = 'dna/meta';
const IG_GRAPH    = 'https://graph.facebook.com/v27.0';
const IG_REDIRECT = 'https://davidnicholsonart.com/admin/instagram/callback';
const IG_CONFIG_ID = '1164631086325875'; // from the app's Login URL (config_id); the secret's configId wins if set
const IG_PREFIX   = 'instagram/';
const IG_PENDING_MS = 30 * 60 * 1000;
const IG_MIN_GAP_MS = 12 * 3600 * 1000; // a scheduler retry never posts twice
const IG_REPEAT_DAYS = 120;             // a catalog painting is not reposted within this many days
const IG_MAX_ATTEMPTS = 3;
let igKeysCache = null;

async function igKeys() {
  if (igKeysCache) return igKeysCache;
  const r = await secrets.send(new GetSecretValueCommand({ SecretId: IG_SECRET }));
  const j = JSON.parse(r.SecretString || '{}');
  if (!j.appId || !j.appSecret) throw new Error('dna/meta secret is missing appId or appSecret');
  igKeysCache = { appId: String(j.appId).trim(), appSecret: String(j.appSecret).trim(), configId: String(j.configId || IG_CONFIG_ID).trim() };
  return igKeysCache;
}

const igGet = async (id) => (await dynamo.send(new GetCommand({ TableName: IG_TABLE, Key: { id } }))).Item || null;
const igPut = (Item) => dynamo.send(new PutCommand({ TableName: IG_TABLE, Item }));
const igDel = (id) => dynamo.send(new DeleteCommand({ TableName: IG_TABLE, Key: { id } }));
async function igScan() {
  const items = []; let ExclusiveStartKey;
  do {
    const r = await dynamo.send(new ScanCommand({ TableName: IG_TABLE, ExclusiveStartKey }));
    items.push(...(r.Items || [])); ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}

async function igGraph(path, { method = 'GET', params = {}, token } = {}) {
  const qs = new URLSearchParams({ ...params, ...(token ? { access_token: token } : {}) });
  const url = IG_GRAPH + path + (method === 'GET' ? `?${qs}` : '');
  const res = await fetch(url, method === 'GET' ? {} : { method, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: qs.toString() });
  const text = await res.text();
  let j; try { j = text ? JSON.parse(text) : {}; } catch { j = { raw: text }; }
  if (!res.ok || j.error) throw new Error(`Instagram ${method} ${path} failed (${res.status}): ${j.error?.error_user_msg || j.error?.message || text.slice(0, 200)}`);
  return j;
}

// Admin: start a connect. Returns the Meta login URL; the browser goes there and Meta returns to IG_REDIRECT.
async function igConnect(cors) {
  const { appId, configId } = await igKeys();
  if (!configId) return err('Instagram login configuration id is not set yet', 409, cors);
  const state = b64url(randomBytes(24));
  await igPut({ id: `pending_${state}`, createdAt: Date.now() });
  const qs = new URLSearchParams({ client_id: appId, config_id: configId, redirect_uri: IG_REDIRECT, response_type: 'code', state });
  return ok({ url: `https://www.facebook.com/v27.0/dialog/oauth?${qs}` }, cors);
}

const igPage = (status, title, lines) => {
  const page = etsyPage(status, title, lines);
  page.body = page.body.replace('</body>', '<p><a href="/admin.html#instagram">Back to admin</a></p></body>');
  return page;
};

// Public (a browser navigation carries no admin token) but inert without an unexpired, unused pending row.
async function igCallback(q) {
  if (q?.error) return igPage(400, 'Instagram did not connect', [`Meta returned: ${q.error_description || q.error}`]);
  const state = q?.state;
  if (!state || !ETSY_STATE_RE.test(state) || !q?.code) return igPage(400, 'Link expired', ['This connect attempt is invalid or has expired. Try again from admin.']);
  const p = await igGet(`pending_${state}`);
  if (!p || !(Date.now() - Number(p.createdAt || 0) < IG_PENDING_MS)) return igPage(400, 'Link expired', ['This connect attempt is invalid or has expired. Try again from admin.']);
  await igDel(`pending_${state}`);
  const { appId, appSecret } = await igKeys();
  const t = await igGraph('/oauth/access_token', { params: { client_id: appId, client_secret: appSecret, redirect_uri: IG_REDIRECT, code: q.code } });
  if (!t.access_token) throw new Error('Meta returned no access token');
  const accts = await igGraph('/me/assigned_instagram_accounts', { params: { fields: 'id,username' }, token: t.access_token });
  const acct = (accts.data || [])[0];
  if (!acct?.id) return igPage(200, 'Connected, but no Instagram account', ['Meta returned no Instagram account for this login. Try again and pick the David Nicholson Art account.']);
  const page = await fbFindPage(t.access_token);
  await igPut({
    id: 'tokens', accessToken: t.access_token, igUserId: String(acct.id), username: acct.username || '',
    expiresAt: Number(t.expires_in) > 0 ? Date.now() + Number(t.expires_in) * 1000 : null, connectedAt: new Date().toISOString(),
    ...(page ? { fbPageId: page.id, fbPageName: page.name, fbPageToken: page.token } : {}),
  });
  return igPage(200, 'Instagram connected', [`Posting as @${acct.username || acct.id}.`, page ? `Also posting to the Facebook Page ${page.name}.` : 'No Facebook Page came with this login, so posts go to Instagram only.']);
}

// Admin: state for the Instagram tab.
async function igAdminGet(cors) {
  const items = await igScan();
  const tok = items.find(i => i.id === 'tokens');
  const queue = items.filter(i => i.id.startsWith('q_')).sort((a, b) => a.id.localeCompare(b.id))
    .map(({ id, kind, url, urls, caption, createdAt, attempts, lastError }) => ({ id, kind: kind || 'image', url, count: (urls || [url]).length, caption: caption || '', createdAt, attempts: attempts || 0, lastError: lastError || null }));
  const posts = items.filter(i => i.id.startsWith('post_')).sort((a, b) => b.id.localeCompare(a.id)).slice(0, 10)
    .map(({ id, source, kind, title, imgUrl, permalink, postedAt, caption, error, fb, th, bs }) => ({ id, source, kind: kind || 'image', title: title || '', imgUrl, permalink: permalink || null, postedAt, caption: caption || '', error: error || null, fb: fb || null, th: th || null, bs: bs || null }));
  const th = items.find(i => i.id === 'threads');
  // Bluesky has no sign-in flow here: "connected" means the dna/bluesky secret is readable and complete.
  let bluesky;
  try { const k = JSON.parse((await secrets.send(new GetSecretValueCommand({ SecretId: BS_SECRET }))).SecretString || '{}'); bluesky = k.handle && k.appPassword ? { handle: k.handle } : { error: 'secret incomplete' }; }
  catch (e) { bluesky = { error: /AccessDenied/i.test(e.name || e.message) ? 'no permission to read the secret' : /ResourceNotFound/i.test(e.name || e.message) ? 'not set up' : e.message }; }
  return ok({ connected: !!tok?.accessToken, username: tok?.username || '', queue, posts,
    facebook: fbPage(tok) ? { page: fbPage(tok).name } : null,
    threads: th?.accessToken ? { username: th.username || '', expiresAt: th.expiresAt || null, expired: !!th.expiresAt && th.expiresAt < Date.now() } : null,
    bluesky }, cors);
}

const IG_UPLOAD_TYPES = { 'image/jpeg': 'jpg', 'video/mp4': 'mp4', 'video/quicktime': 'mov' };
async function igUploadUrl(body, cors) {
  const contentType = body?.contentType || 'image/jpeg';
  const ext = IG_UPLOAD_TYPES[contentType];
  if (!ext) return err('Unsupported file type', 400, cors);
  const id = `${Date.now()}_${b64url(randomBytes(6))}`;
  const key = `${IG_PREFIX}${id}.${ext}`;
  const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({ Bucket: RECEIPTS_BUCKET, Key: key, ContentType: contentType }), { expiresIn: 900 });
  return ok({ uploadUrl, key, contentType }, cors);
}

// One photo, or up to 10 as a carousel (Instagram's limit), in the order given.
async function igQueueAdd(body, cors) {
  const keys = (Array.isArray(body?.keys) ? body.keys : [body?.key]).map(k => String(k || ''));
  if (!keys.length || keys.length > 10 || !keys.every(k => /^instagram\/\d+_[A-Za-z0-9_-]+\.(jpg|mp4|mov)$/.test(k))) return err('Bad upload key', 400, cors);
  const isVideo = keys.some(k => !k.endsWith('.jpg'));
  if (isVideo && keys.length > 1) return err('A video posts on its own', 400, cors);
  const caption = String(body?.caption || '').slice(0, 2200);
  const urls = keys.map(k => `https://davidnicholsonart.com/${k}`);
  const item = { id: `q_${keys[0].slice(IG_PREFIX.length, -4)}`, kind: isVideo ? 'video' : 'image', keys, url: urls[0], urls, caption, createdAt: new Date().toISOString(), attempts: 0 };
  await igPut(item);
  return ok({ item }, cors);
}

// Admin "Post now" (Dec 4 2026): posts the next item right away, skipping the 12 h guard. One run at a time: a lock row
// held for 3 minutes (longer than the Lambda timeout). A video can outlast the API gateway's 30 s limit; the run still
// finishes, and admin watches the Posted list for the result.
const IG_LOCK_MS = 3 * 60 * 1000;
async function igPostNow(cors) {
  const now = Date.now();
  try {
    await dynamo.send(new PutCommand({ TableName: IG_TABLE, Item: { id: 'postlock', startedAt: now },
      ConditionExpression: 'attribute_not_exists(id) OR startedAt < :cut', ExpressionAttributeValues: { ':cut': now - IG_LOCK_MS } }));
  } catch (e) {
    if (e.name === 'ConditionalCheckFailedException') return err('A post is already in progress', 409, cors);
    throw e;
  }
  let r;
  try { r = await igPostNext({ force: true }); }
  catch (e) { r = { failed: 'run', error: e.message }; }
  finally { await igDel('postlock').catch(() => {}); }
  console.log('Instagram (post now):', JSON.stringify(r));
  return ok(r, cors);
}

async function igQueueUpdate(id, body, cors) {
  const it = await igGet(id);
  if (!it || !id.startsWith('q_')) return err('Not found', 404, cors);
  it.caption = String(body?.caption || '').slice(0, 2200);
  await igPut(it);
  return ok({ item: it }, cors);
}

async function igQueueDelete(id, cors) {
  if (!id.startsWith('q_') || !(await igGet(id))) return err('Not found', 404, cors);
  await igDel(id);
  return ok({ deleted: id }, cors);
}

// Hashtags: Instagram allows five per post. Two fixed tags, plus three per painting (IG_TAGS below).
// Uploads get the fixed tags unless the caption has its own.
const IG_FIXED_TAGS = ['#kansascityartist'];   // #kcart dropped (David, Dec 12 2026: it reads as "kay cart")
// Per-painting hashtags by Square item id (David, Dec 1 2026): one broad tag (#popart on the 12 most colorful,
// otherwise #originalart / #contemporaryart / #modernart / #midwestart in rotation), then the medium, then the subject.
// A `tags_<squareId>` row in dna-instagram ({ tags: [...] }) overrides an entry.
const IG_TAGS = {
  'IIPGX4EVLBQRYJ2NQIQ2ME4X': ["#originalart", "#oilpainting", "#cityscapepainting"], // On Main
  'GBTIFUZOHG5YHML5ITZPX7YM': ["#contemporaryart", "#acrylicpainting", "#suburbanlandscape"], // Early, Still
  '3DHRYDZWNWT5KDW4VWCH6UG3': ["#popart", "#oilpainting", "#streetscene"], // Johnson Drive, 6:01 am
  'BXI4PU35FAPKP7L6EIZRBBJJ': ["#modernart", "#oilpainting", "#umbrellaart"], // For the Next Hour
  '5QYZXRAF5RBO5MCX3LIABXX6': ["#popart", "#acrylicpainting", "#nelsonatkinsmuseum"], // Shuttlecock No. 3
  'FPHP5UUIALIMB2ETOJF6RPOF': ["#popart", "#oilpainting", "#figurativeart"], // A Walk in Blue and Green
  'DLWFBTVULOA6XLM7XRBMA6XE': ["#popart", "#acrylicpainting", "#nelsonatkinsmuseum"], // Shuttlecock No. 2
  '2IMUNXLEHS7QCZEXOD3DWJCN': ["#midwestart", "#oilpainting", "#windfarm"], // Untitled Turbine
  'K64CKTHCTPIX37G4MC7VMTCT': ["#originalart", "#acrylicpainting", "#landscapepainting"], // Wayside
  'TRFSKLYECDWHFRHYOJTJAHJN': ["#popart", "#acrylicpainting", "#flowerpainting"], // Sunflower No. 2
  'HBZM26Q7DHEEKE3B4MSGRKOV': ["#popart", "#acrylicpainting", "#figurativeart"], // Evening Walkers
  'EQA3QLTBYHQ4XRWFIIGNNLMJ': ["#contemporaryart", "#oilpainting", "#suburbanlandscape"], // Suburbs
  'QJPJSLFLBALOFDAID54NLZHZ': ["#modernart", "#acrylicpainting", "#umbrellaart"], // Umbrella, Lime
  'DHMVTGRVDCMQI2Y5IRHATSM5': ["#popart", "#acrylicpainting", "#umbrellaart"], // Umbrella, Reverie
  '5REES3M35262HA3VFW2427QP': ["#popart", "#acrylicpainting", "#umbrellaart"], // Umbrella Blue
  '7SIFRB7MMEQBX7TLXLR5UFSD': ["#midwestart", "#acrylicpainting", "#roadpainting"], // I-35 No. 1
  '2U22FJTQO4LUVLQRGXILLFOY': ["#popart", "#oilpainting", "#flowerpainting"], // Resurrection Lilies
  'F7YZ6PGPY7RNE3ZD5URLD5GV': ["#originalart", "#acrylicpainting", "#windfarm"], // KS Wind Farm No. 2
  'RCMLG6PWTWZ6YYJI2ILFWIWV': ["#contemporaryart", "#acrylicpainting", "#landscapepainting"], // Waverly Church
  'WEGR5FAFLVUIUXVJAVK7ODL3': ["#popart", "#acrylicpainting", "#cityscapepainting"], // Two Dogs
  '35WNYMDTBW4BCVAR5SQ4WDFA': ["#modernart", "#acrylicpainting", "#landscapepainting"], // Historic Marker, Eve Ball
  'LWVQ4OUTFHSTVPFYOPYVK75T': ["#midwestart", "#oilpainting", "#americana"], // Alley, Western Auto
  '4OBPZF2K77W6DL5GUFYFFU3R': ["#originalart", "#oilpainting", "#telephonepoles"], // Utility, Pastel
  'O7DQPG23N2BS22UKCVKYXJPA': ["#contemporaryart", "#acrylicpainting", "#roadpainting"], // U.S. 50 East
  'DJ3PE5ICH4V3EZFAWECV7TIL': ["#modernart", "#acrylicpainting", "#roadpainting"], // I-435 Exit 81
  'H64CJIGPQIBKEKPLWX4UPJOL': ["#midwestart", "#oilpainting", "#suburbanlandscape"], // Side Street, Suburbs
  'XJJP633PBWCKCFIVD76PVFFH': ["#originalart", "#acrylicpainting", "#figurativeart"], // Beer Drinker
  'SDBXZJXVMLYYWGDVPFCTLCED': ["#contemporaryart", "#oilpainting", "#stilllife"], // Birdhouse, X-Mas 24
  'GJRTHN25LDIA2FAYV7DT6DS2': ["#modernart", "#acrylicpainting", "#flowerpainting"], // Sunflower No. 1
  'X2D4ERRIHAZEJE4YOXKRVNBI': ["#midwestart", "#acrylicpainting", "#landscapepainting"], // U.S. 380
  'MMQKXU7WW5QLKY2XOPEX67WQ': ["#originalart", "#acrylicpainting", "#umbrellaart"], // Yellow Umbrella
  'IKLD2RFYHT7WJRB5BT3LK7HZ': ["#contemporaryart", "#acrylicpainting", "#streetscene"], // Johnson Drive, 6 am
  'G5FR6MSPUQ5QMRDZ7E63ZO3S': ["#modernart", "#oilpainting", "#americana"], // Strasser Hardware
  'QSTD7GD3DI4ATSS2F46OCM3T': ["#midwestart", "#acrylicpainting", "#streetscene"], // Blue Goose
  '46SOXT66ZPZOLTKQDJBSRDV6': ["#originalart", "#acrylicpainting", "#telephonepoles"], // Santa Fe Trail, Burlington KS
  'GD5NOBXKP5KQS72J5H4EKHVP': ["#contemporaryart", "#acrylicpainting", "#treepainting"], // The Tuntre
  '5HL5VQGFE7LNUWGH62YVUTG2': ["#modernart", "#acrylicpainting", "#landscapepainting"], // U.S. 380, TX
  'O6T2SZCDPI7FBYI5RQQQFV5V': ["#midwestart", "#oilpainting", "#streetscene"], // Commuter
  'V4CJUWJUXZCILZRPTSYABLXV': ["#originalart", "#acrylicpainting", "#roadpainting"], // I-35 No. 2
  'L23UL6JSADADRNJFSTRSK7YJ': ["#popart", "#acrylicpainting", "#windfarm"], // KS Wind Farm No. 1
  'G5LBDMYS46M4A4IUZMU2NJNG': ["#contemporaryart", "#oilpainting", "#telephonepoles"], // Junction
  'C4DSVHDY5DDHDU6RZRRI47WJ': ["#modernart", "#oilpainting", "#telephonepoles"], // Terminal
  '6LJAOTR5WKW5T5HUOAWK6ZQG': ["#midwestart", "#acrylicpainting", "#telephonepoles"], // Outside of Town
  'PCHIKIO4FKBOZNFVPLOKWFJI': ["#originalart", "#oilpainting", "#streetscene"], // Off Maple Street
  'IAW6GCNC3K6TBGIZ26QILQLU': ["#contemporaryart", "#oilpainting", "#telephonepoles"], // Errands
  'QSWYPZE3M66GAAI36HKK6NAL': ["#modernart", "#oilpainting", "#telephonepoles"], // Apparition
  'Q47TYQCQSJPHUT47ZY4O3TD3': ["#midwestart", "#oilpainting", "#figurativeart"], // Coming Home
  'U4TVP6RTWUEZEENGENYHOCFR': ["#originalart", "#oilpainting", "#streetscene"], // Fluffy
  'BOEVYH46ZVOJNUOUAVAPPRU2': ["#contemporaryart", "#oilpainting", "#nelsonatkinsmuseum"], // Shuttlecock No. 4
  'FQ35VT3WQQC2CEOAHBCHII4B': ["#modernart", "#acrylicpainting", "#americana"], // Old Mission United
  'A32XTL26RP3JAN36RVESUGYI': ["#popart", "#acrylicpainting", "#americana"], // Fast Eddy
};

const igTagLine = (tags) => [...new Set([...IG_FIXED_TAGS, ...(tags || [])])].slice(0, 5).join(' ');
function igCatalogCaption(p, tags) {
  const size = p.width && p.height ? `${p.width}×${p.height} in.` : '';
  const detail = [p.medium, size].filter(Boolean).join(', ');
  return [p.title, detail].filter(Boolean).concat('', igTagLine(tags)).join('\n');
}
// Uploads with no hashtags of their own: fixed tags, a broad tag in rotation (n = uploads posted so far), #painting.
const IG_UPLOAD_BROAD = ['#originalart', '#contemporaryart', '#modernart', '#midwestart'];
const igUploadCaption = (c, n = 0) => {
  const t = String(c || '').trim();
  if (/(^|\s)#\w/.test(t)) return t;
  const line = igTagLine([IG_UPLOAD_BROAD[n % IG_UPLOAD_BROAD.length], '#painting']);
  return t ? `${t}\n\n${line}` : line;
};

// Create a container, wait until Meta has fetched the image, publish, read the permalink.
async function igWaitReady(token, id, { tries = 8, delayMs = 2000, what = 'image' } = {}) {
  for (let i = 0; i < tries; i++) {
    const s = await igGraph(`/${id}`, { params: { fields: 'status_code' }, token });
    if (s.status_code === 'FINISHED') return;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error(`Instagram could not process the ${what} (${s.status_code})`);
    await new Promise(r => setTimeout(r, igPublish.waitMs ?? delayMs));
  }
  if (what === 'video') throw new Error('Instagram was still processing the video; it will be tried again next time');
}

// A video posts as a Reel (also shown in the feed). Processing can take a minute or more, so the Lambda timeout
// for scheduled runs must allow ~2 minutes; the wait here is capped at about 100 s.
async function igPublishVideo(token, igUserId, videoUrl, caption) {
  const c = await igGraph(`/${igUserId}/media`, { method: 'POST', params: { media_type: 'REELS', video_url: videoUrl, caption, share_to_feed: 'true' }, token });
  await igWaitReady(token, c.id, { tries: 22, delayMs: 4500, what: 'video' });
  const m = await igGraph(`/${igUserId}/media_publish`, { method: 'POST', params: { creation_id: c.id }, token });
  let permalink = null;
  try { permalink = (await igGraph(`/${m.id}`, { params: { fields: 'permalink' }, token })).permalink || null; } catch { /* the post is up either way */ }
  return { mediaId: m.id, permalink };
}

// The painting's pan-and-zoom video, as its 9:16 Reel copy with a silent track (reel-videos/<slug>.mp4, made from
// etsy-videos/ by tools/etsy/reels.py; slug as tools/etsy/video.py names them).
const igVideoSlug = (t) => String(t || '').toLowerCase().replace(/[:,']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const igVideoUrl = (p) => `https://davidnicholsonart.com/reel-videos/${igVideoSlug(p.title)}.mp4`;

// One-time check (Lambda console: { task: 'instagram-check' }): can the API tag shop products on posts?
async function igCheck() {
  const tok = await igGet('tokens');
  if (!tok?.accessToken) return { error: 'not connected' };
  const out = {};
  try { out.account = await igGraph(`/${tok.igUserId}`, { params: { fields: 'username,shopping_product_tag_eligibility' }, token: tok.accessToken }); } catch (e) { out.accountError = e.message; }
  try { out.catalogs = await igGraph(`/${tok.igUserId}/available_catalogs`, { token: tok.accessToken }); } catch (e) { out.catalogsError = e.message; }
  return out;
}
// imageUrls: one URL, or 2–10 for a carousel (children first, caption only on the carousel container).
async function igPublish(token, igUserId, imageUrls, caption) {
  const urls = [].concat(imageUrls);
  let c;
  if (urls.length === 1) {
    c = await igGraph(`/${igUserId}/media`, { method: 'POST', params: { image_url: urls[0], caption }, token });
  } else {
    const kids = [];
    for (const u of urls) {
      const k = await igGraph(`/${igUserId}/media`, { method: 'POST', params: { image_url: u, is_carousel_item: 'true' }, token });
      await igWaitReady(token, k.id);
      kids.push(k.id);
    }
    c = await igGraph(`/${igUserId}/media`, { method: 'POST', params: { media_type: 'CAROUSEL', children: kids.join(','), caption }, token });
  }
  await igWaitReady(token, c.id);
  const m = await igGraph(`/${igUserId}/media_publish`, { method: 'POST', params: { creation_id: c.id }, token });
  let permalink = null;
  try { permalink = (await igGraph(`/${m.id}`, { params: { fields: 'permalink' }, token })).permalink || null; } catch { /* the post is up either way */ }
  return { mediaId: m.id, permalink };
}

// ── Facebook Page and Threads cross-posting (David, Dec 4 2026; built Dec 6 2026) ──
// Every Instagram post also goes to the David Nicholson Art Facebook Page and to Threads, when connected. Instagram
// goes first; Facebook and Threads only post after Instagram succeeds, and their failures never undo or block it.
// Facebook: the Page from the Instagram login (fbFindPage). Photos post to /photos (several as one post), videos as Facebook Reels.
// Threads: its own sign-in (Threads app id/secret in `dna/meta` as threadsAppId/threadsAppSecret), row `threads` in
// dna-instagram. Long-lived token (60 days), refreshed by each scheduled run once it is a day old. Threads text is
// capped at 500 characters and takes one topic tag (thText).
const FB_GRAPH = IG_GRAPH;
const FB_RUPLOAD = 'https://rupload.facebook.com/video-upload/v27.0';
const TH_GRAPH = 'https://graph.threads.net/v1.0';
const TH_TOKEN_HOST = 'https://graph.threads.net';
const TH_REDIRECT = 'https://davidnicholsonart.com/admin/threads/callback';
const TH_REFRESH_MS = 24 * 3600 * 1000;
const xpDeadline = { at: 0 }; // set per run: Threads waits for a video only until here (Lambda timeout 120 s)

async function fbGraph(path, opts) {
  try { return await igGraph(path, opts); }
  catch (e) { throw new Error(e.message.replace(/^Instagram /, 'Facebook ')); }
}

// ── Google connection (Dec 7 2026): one sign-in for Google Ads, Analytics (read) and Search Console ──────────
// OAuth client "DNA Admin Lambda" in Cloud project "API Project" (api-project-101350896106, Ads API at Explorer access);
// keys in Secrets Manager `dna/google` { clientId, clientSecret }; the refresh token lives on the `google` row of dna-instagram.
const G_SECRET   = 'dna/google';
const G_REDIRECT = 'https://davidnicholsonart.com/admin/google/callback';
const G_SCOPES   = ['https://www.googleapis.com/auth/adwords', 'https://www.googleapis.com/auth/analytics.readonly', 'https://www.googleapis.com/auth/webmasters'];
let gKeysCache = null;
async function gKeys() {
  if (gKeysCache) return gKeysCache;
  const r = await secrets.send(new GetSecretValueCommand({ SecretId: G_SECRET }));
  const j = JSON.parse(r.SecretString || '{}');
  if (!j.clientId || !j.clientSecret) throw new Error('dna/google secret is missing clientId or clientSecret');
  gKeysCache = { clientId: String(j.clientId).trim(), clientSecret: String(j.clientSecret).trim() };
  return gKeysCache;
}

async function gConnect(cors) {
  const { clientId } = await gKeys();
  const state = b64url(randomBytes(24));
  await igPut({ id: `gpending_${state}`, createdAt: Date.now() });
  const qs = new URLSearchParams({ client_id: clientId, redirect_uri: G_REDIRECT, response_type: 'code', scope: G_SCOPES.join(' '),
    access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state });
  return ok({ url: `https://accounts.google.com/o/oauth2/v2/auth?${qs}` }, cors);
}

const gPage = (status, title, lines) => {
  const page = etsyPage(status, title, lines);
  page.body = page.body.replace('</body>', '<p><a href="/admin.html#ads">Back to admin</a></p></body>');
  return page;
};

// Public (a browser navigation carries no admin token) but inert without an unexpired, unused pending row.
async function gCallback(q) {
  if (q?.error) return gPage(400, 'Google did not connect', [`Google returned: ${q.error}`]);
  const state = q?.state;
  if (!state || !ETSY_STATE_RE.test(state) || !q?.code) return gPage(400, 'Link expired', ['This connect attempt is invalid or has expired. Try again from admin.']);
  const p = await igGet(`gpending_${state}`);
  if (!p || !(Date.now() - Number(p.createdAt || 0) < IG_PENDING_MS)) return gPage(400, 'Link expired', ['This connect attempt is invalid or has expired. Try again from admin.']);
  await igDel(`gpending_${state}`);
  const { clientId, clientSecret } = await gKeys();
  const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code: q.code, client_id: clientId, client_secret: clientSecret, redirect_uri: G_REDIRECT, grant_type: 'authorization_code' }).toString() });
  const t = await res.json().catch(() => ({}));
  if (!res.ok || !t.refresh_token) throw new Error(`Google token exchange failed (${res.status}): ${t.error_description || t.error || 'no refresh token'}`);
  const granted = String(t.scope || '').split(' ').filter(Boolean);
  await igPut({ id: 'google', refreshToken: t.refresh_token, scope: granted, connectedAt: new Date().toISOString() });
  const missing = G_SCOPES.filter(s => !granted.includes(s)).map(s => s.split('/').pop());
  return gPage(200, 'Google connected', missing.length ? [`Connected, but these were not allowed: ${missing.join(', ')}. Connect again and tick every box.`] : ['Ads, Analytics and Search Console are connected.']);
}

let gAccess = null;
async function gToken() {
  if (gAccess && gAccess.exp > Date.now() + 60000) return gAccess.token;
  const row = await igGet('google');
  if (!row?.refreshToken) throw new Error('Google is not connected');
  const { clientId, clientSecret } = await gKeys();
  const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ refresh_token: row.refreshToken, client_id: clientId, client_secret: clientSecret, grant_type: 'refresh_token' }).toString() });
  const t = await res.json().catch(() => ({}));
  if (!res.ok || !t.access_token) throw new Error(`Google token refresh failed (${res.status}): ${t.error_description || t.error || ''}`);
  gAccess = { token: t.access_token, exp: Date.now() + (Number(t.expires_in) || 3600) * 1000 };
  return gAccess.token;
}

async function gStatus() {
  const row = await igGet('google');
  if (!row?.refreshToken) return { connected: false };
  try { await gToken(); return { connected: true, connectedAt: row.connectedAt, scope: (row.scope || []).map(s => s.split('/').pop()) }; }
  catch (e) { return { connected: false, error: e.message }; }
}

// ── Google Ads (Dec 7 2026): read spend and campaigns, pause/resume. REST v26; Explorer access on "API Project";
// customer id and the monthly budget David uses as a yardstick live on `ads_settings` (googleCustomerId, googleMonthly).
// Google retired developer tokens for Cloud-project access (Sept 2026), so none is sent.
const GADS = 'https://googleads.googleapis.com/v26';
async function gAds(path, body) {
  const token = await gToken();
  const res = await fetch(GADS + path, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = j?.error?.details?.[0]?.errors?.[0]?.message || j?.error?.message || '';
    throw new Error(`Google Ads ${path.split('/').pop()} failed (${res.status}): ${d}`);
  }
  return j;
}
const gSearch = async (cid, query) => (await gAds(`/customers/${cid}/googleAds:search`, { query })).results || [];
const micros = (m) => Math.round(Number(m || 0) / 10000) / 100;

async function googleAdsSummary(set) {
  const cid = String(set.googleCustomerId || '').replace(/\D/g, '');
  if (!cid) return null;
  const out = { customerId: cid, monthlyBudget: Number(set.googleMonthly) || null, monthSpend: null, campaigns: [], warn: null };
  try {
    const [cust, list, month] = await Promise.all([
      gSearch(cid, 'SELECT metrics.cost_micros FROM customer WHERE segments.date DURING THIS_MONTH'),
      gSearch(cid, "SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign_budget.amount_micros FROM campaign WHERE campaign.status != 'REMOVED'"),
      gSearch(cid, "SELECT campaign.id, metrics.cost_micros, metrics.clicks FROM campaign WHERE campaign.status != 'REMOVED' AND segments.date DURING THIS_MONTH"),
    ]);
    out.monthSpend = micros(cust[0]?.metrics?.costMicros);
    const m = Object.fromEntries(month.map(r => [String(r.campaign?.id), r.metrics || {}]));
    out.campaigns = list.map(r => ({ id: String(r.campaign?.id), name: r.campaign?.name || '', status: r.campaign?.status || '',
      channel: r.campaign?.advertisingChannelType || '', dailyBudget: micros(r.campaignBudget?.amountMicros),
      spend: micros(m[String(r.campaign?.id)]?.costMicros), clicks: Number(m[String(r.campaign?.id)]?.clicks || 0) }));
  } catch (e) { out.warn = e.message; console.error('Ads tab Google read:', e.message); }
  return out;
}

async function googleSetStatus(campaignId, status, cors) {
  const set = (await igGet('ads_settings')) || {};
  const cid = String(set.googleCustomerId || '').replace(/\D/g, '');
  if (!cid) return err('No Google Ads customer id', 409, cors);
  if (!/^\d+$/.test(campaignId)) return err('Bad campaign id', 400, cors);
  await gAds(`/customers/${cid}/campaigns:mutate`, { operations: [{ update: { resourceName: `customers/${cid}/campaigns/${campaignId}`, status }, updateMask: 'status' }] });
  return ok({ ok: true }, cors);
}

// ── Google Analytics reports (Dec 7 2026): admin Analytics tab (direction B, David's pick). Read-only, GA4 Data API.
// Route is /admin/traffic, not /analytics: privacy blockers drop request URLs containing "analytics".
// Property: `ads_settings.gaPropertyId` if set, else found once per container through the Admin API by the
// stream's measurement id. Sources are grouped into buckets by trafficBucket(); "all" uses GA's own de-duplicated
// totals, while per-bucket visitor counts are sums over source rows (a person who came twice by two routes counts twice).
const GA_MEASUREMENT = 'G-FL5BKJFVXF';
const GA_EVENTS = ['view_item', 'add_to_cart', 'begin_checkout', 'purchase'];
const GA_DAYS = [1, 7, 30, 90, 365]; // 1 = today
const TRAFFIC_BUCKETS = ['meta', 'google', 'social', 'card', 'search', 'direct', 'other'];
let gaPropCache = null;

async function gApi(url, body) {
  const token = await gToken();
  const res = await fetch(url, body
    ? { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : { headers: { Authorization: `Bearer ${token}` } });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Google Analytics ${url.split('/').pop().split('?')[0]} failed (${res.status}): ${j?.error?.message || ''}`);
  return j;
}

async function gaProperty(set) {
  const fixed = String(set?.gaPropertyId || '').replace(/\D/g, '');
  if (fixed) return fixed;
  if (gaPropCache) return gaPropCache;
  const s = await gApi('https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200');
  const props = (s.accountSummaries || []).flatMap(a => (a.propertySummaries || []).map(p => p.property)).filter(Boolean);
  for (const p of props) {
    const d = await gApi(`https://analyticsadmin.googleapis.com/v1beta/${p}/dataStreams?pageSize=50`);
    if ((d.dataStreams || []).some(x => x.webStreamData?.measurementId === GA_MEASUREMENT)) return (gaPropCache = p.split('/')[1]);
  }
  throw new Error(`No Analytics property this Google sign-in can read has the stream ${GA_MEASUREMENT}`);
}

// meta: our ad links (utm_source=meta, utm_medium=paid_social) or any paid Facebook/Instagram tag.
// google: Google Ads auto-tagging (google / cpc). card: business-card QR (card.html adds utm_source=business_card).
// social: Instagram bio (ig / social), Facebook, Threads posts and referrals. search: any organic search engine.
function trafficBucket(source, medium) {
  const s = String(source || '').toLowerCase().trim(), m = String(medium || '').toLowerCase().trim();
  const paid = /(^|_)(cpc|ppc|cpm|paid|paidsocial|ads?)($|_)|paid_social|^display$/.test(m);
  const metaSrc = /^(meta|fb|ig|facebook|instagram|threads)$|(^|\.)(facebook|instagram|threads)\.(com|net)$/.test(s);
  if (s === 'bluesky' || /(^|\.)bsky\.(app|social)$/.test(s)) return 'social';
  if (s === 'business_card') return 'card';
  if (s === 'meta' || (metaSrc && paid)) return 'meta';
  if (s === 'google' && paid) return 'google';
  if (metaSrc || m === 'social') return 'social';
  if (m === 'organic') return 'search';
  if (s === '(direct)' && (m === '(none)' || m === '(not set)' || !m)) return 'direct';
  return 'other';
}

const gaRows = (rep) => (rep?.rows || []).map(r => ({ d: (r.dimensionValues || []).map(v => v.value), m: (r.metricValues || []).map(v => Number(v.value) || 0) }));
const gaEmpty = () => ({ visitors: 0, sessions: 0, printViewers: 0, printViews: 0, carts: 0, checkouts: 0, sales: 0, revenue: 0, prints: [], pages: [] });
const gaTop = (map, n) => [...map.entries()].map(([k, v]) => ({ name: k, ...v })).sort((a, b) => (b.views - a.views) || (b.carts || 0) - (a.carts || 0)).slice(0, n);

async function trafficReport(q, cors) {
  const days = GA_DAYS.includes(Number(q?.days)) ? Number(q.days) : 30;
  const set = (await igGet('ads_settings')) || {};
  const prop = await gaProperty(set);
  const base = `https://analyticsdata.googleapis.com/v1beta/properties/${prop}`;
  const dateRanges = [{ startDate: `${days - 1}daysAgo`, endDate: 'today' }];
  const src = [{ name: 'sessionSource' }, { name: 'sessionMedium' }];
  const evFilter = { filter: { fieldName: 'eventName', inListFilter: { values: GA_EVENTS } } };
  const batch = await gApi(`${base}:batchRunReports`, { requests: [
    { dateRanges, dimensions: src, metrics: [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'purchaseRevenue' }], limit: 1000 },
    { dateRanges, dimensions: [...src, { name: 'eventName' }], metrics: [{ name: 'activeUsers' }, { name: 'eventCount' }], dimensionFilter: evFilter, limit: 5000 },
    { dateRanges, dimensions: [{ name: 'pagePath' }, ...src], metrics: [{ name: 'screenPageViews' }], limit: 5000 },
    { dateRanges, dimensions: [{ name: 'eventName' }], metrics: [{ name: 'activeUsers' }, { name: 'eventCount' }], dimensionFilter: evFilter },
    { dateRanges, metrics: [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'purchaseRevenue' }] },
  ] });
  const [rSrc, rEv, rPages, rAllEv, rAll] = (batch.reports || []).map(gaRows);
  const out = Object.fromEntries(['all', ...TRAFFIC_BUCKETS].map(k => [k, gaEmpty()]));
  const sources = new Map();   // bucket → raw source / medium pairs, for the "what's in this group" line
  const put = (b, f) => { f(out[b]); };
  for (const r of rSrc || []) {
    const b = trafficBucket(r.d[0], r.d[1]);
    put(b, o => { o.visitors += r.m[0]; o.sessions += r.m[1]; o.revenue += r.m[2]; });
    const key = `${r.d[0]} / ${r.d[1]}`;
    if (!sources.has(b)) sources.set(b, new Map());
    sources.get(b).set(key, (sources.get(b).get(key) || 0) + r.m[1]);
  }
  const evApply = (o, ev, users, count) => {
    if (ev === 'view_item') { o.printViewers += users; o.printViews += count; }
    else if (ev === 'add_to_cart') o.carts += count;
    else if (ev === 'begin_checkout') o.checkouts += count;
    else if (ev === 'purchase') o.sales += count;
  };
  for (const r of rEv || []) put(trafficBucket(r.d[0], r.d[1]), o => evApply(o, r.d[2], r.m[0], r.m[1]));
  for (const r of rAllEv || []) evApply(out.all, r.d[0], r.m[0], r.m[1]);
  const a = rAll?.[0]?.m || [0, 0, 0];
  Object.assign(out.all, { visitors: a[0], sessions: a[1], revenue: a[2] });

  const pageMaps = Object.fromEntries(Object.keys(out).map(k => [k, new Map()]));
  const bump = (m, k, f) => { const v = m.get(k) || { views: 0, carts: 0 }; f(v); m.set(k, v); };
  for (const r of rPages || []) {
    const path = r.d[0] || '/';
    for (const k of ['all', trafficBucket(r.d[1], r.d[2])]) bump(pageMaps[k], path, v => { v.views += r.m[0]; });
  }
  for (const k of Object.keys(out)) out[k].pages = gaTop(pageMaps[k], 10).map(({ name, views }) => ({ path: name, views }));

  // Prints: item-scoped metrics. Split by source when GA allows that combination; otherwise all sources only.
  let printsBySource = true, printWarn = null;
  const itemMetrics = [{ name: 'itemsViewed' }, { name: 'itemsAddedToCart' }];
  const printMaps = Object.fromEntries(Object.keys(out).map(k => [k, new Map()]));
  try {
    const rep = gaRows(await gApi(`${base}:runReport`, { dateRanges, dimensions: [{ name: 'itemName' }, ...src], metrics: itemMetrics, limit: 5000 }));
    for (const r of rep) for (const k of ['all', trafficBucket(r.d[1], r.d[2])]) bump(printMaps[k], r.d[0], v => { v.views += r.m[0]; v.carts += r.m[1]; });
  } catch (e) {
    printsBySource = false;
    try {
      const rep = gaRows(await gApi(`${base}:runReport`, { dateRanges, dimensions: [{ name: 'itemName' }], metrics: itemMetrics, limit: 1000 }));
      for (const r of rep) bump(printMaps.all, r.d[0], v => { v.views += r.m[0]; v.carts += r.m[1]; });
    } catch (e2) { printWarn = e2.message; console.error('Traffic prints:', e2.message); }
  }
  for (const k of Object.keys(out)) out[k].prints = gaTop(printMaps[k], 10).filter(p => p.name && p.name !== '(not set)');
  for (const k of Object.keys(out)) out[k].revenue = Math.round(out[k].revenue * 100) / 100;

  const detail = Object.fromEntries([...sources.entries()].map(([b, m]) => [b, [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([s]) => s)]));
  return ok({ propertyId: prop, days, buckets: out, order: TRAFFIC_BUCKETS, sources: detail, printsBySource, warn: printWarn }, cors);
}

// ── Google Search Console (Dec 7 2026): daily sitemap submit, rolling index check, search reports for admin ──────
// Scheduled `{task:'search'}` (EventBridge Scheduler `search_daily`, 6:00 Central) re-submits sitemap.xml every day
// (harmless when unchanged; the Lambda has no S3 read on sitemap.xml, so it doesn't diff), then inspects the sitemap's
// URLs oldest-checked first, GSC_INSPECT_PER_RUN a run (URL Inspection quota is 2,000/day), into row `gsc_index` of
// dna-instagram: { urls: { url: [verdict, coverageState, lastCrawlTime, checkedAt] }, lastRun }. Site: `ads_settings.gscSite`
// if set, else the sc-domain property, else the https prefix property, as listed for the connected Google account.
const GSC = 'https://www.googleapis.com/webmasters/v3';
const GSC_SITEMAP = 'https://davidnicholsonart.com/sitemap.xml';
const GSC_INSPECT_PER_RUN = 120;
let gscSiteCache = null;

async function gscSite(set) {
  if (set?.gscSite) return String(set.gscSite);
  if (gscSiteCache) return gscSiteCache;
  const j = await gApi(`${GSC}/sites`);
  const sites = (j.siteEntry || []).filter(s => s.permissionLevel !== 'siteUnverifiedUser').map(s => s.siteUrl);
  const pick = ['sc-domain:davidnicholsonart.com', 'https://davidnicholsonart.com/', 'https://www.davidnicholsonart.com/'].find(s => sites.includes(s));
  if (!pick) throw new Error(`No Search Console property for davidnicholsonart.com on this Google sign-in (found: ${sites.join(', ') || 'none'})`);
  return (gscSiteCache = pick);
}

async function gscPut(url) {
  const token = await gToken();
  const res = await fetch(url, { method: 'PUT', headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(`Search Console sitemap submit failed (${res.status}): ${j?.error?.message || ''}`); }
}

const gscLocs = (xml) => [...String(xml).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m => m[1].replace(/&amp;/g, '&'));

async function gscDaily() {
  const out = { at: new Date().toISOString(), submitted: false, inspected: 0, errors: [] };
  const row = (await igGet('gsc_index')) || { id: 'gsc_index', urls: {} };
  let site;
  try {
    site = await gscSite((await igGet('ads_settings')) || {});
    await gscPut(`${GSC}/sites/${encodeURIComponent(site)}/sitemaps/${encodeURIComponent(GSC_SITEMAP)}`);
    out.submitted = true;
  } catch (e) { out.errors.push(e.message); }
  if (site) {
    try {
      const res = await fetch(GSC_SITEMAP, { headers: { 'User-Agent': 'dna-kiosk-lambda (sitemap check)' } });
      if (!res.ok) throw new Error(`sitemap.xml fetch failed (${res.status})`);
      const locs = gscLocs(await res.text());
      if (!locs.length) throw new Error('sitemap.xml has no URLs');
      const keep = {}; for (const u of locs) keep[u] = row.urls?.[u] || null;
      const due = locs.slice().sort((a, b) => String(keep[a]?.[3] || '').localeCompare(String(keep[b]?.[3] || ''))).slice(0, GSC_INSPECT_PER_RUN);
      const token = await gToken();
      for (let i = 0; i < due.length; i += 8) {
        await Promise.all(due.slice(i, i + 8).map(async (u) => {
          const r = await fetch('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
            method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ inspectionUrl: u, siteUrl: site }) });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) { if (out.errors.length < 5) out.errors.push(`inspect ${r.status}: ${j?.error?.message || ''}`); return; }
          const s = j.inspectionResult?.indexStatusResult || {};
          keep[u] = [s.verdict || '', s.coverageState || '', s.lastCrawlTime || '', out.at];
          out.inspected++;
        }));
      }
      row.urls = keep;
    } catch (e) { out.errors.push(e.message); }
  }
  row.lastRun = out;
  await igPut(row);
  console.log('Search Console:', JSON.stringify(out));
  return out;
}

const gscDate = (daysAgo) => new Date(Date.now() - daysAgo * 864e5).toISOString().slice(0, 10);

async function searchReport(q, cors) {
  const days = GA_DAYS.includes(Number(q?.days)) ? Number(q.days) : 30;
  const site = await gscSite((await igGet('ads_settings')) || {});
  const base = `${GSC}/sites/${encodeURIComponent(site)}`;
  const range = { startDate: gscDate(days - 1), endDate: gscDate(0) };
  const rows = (j) => (j.rows || []).map(r => ({ key: r.keys?.[0] || '', clicks: r.clicks || 0, shown: r.impressions || 0, rank: Math.round((r.position || 0) * 10) / 10 }));
  const [tot, queries, pages, sm] = await Promise.all([
    gApi(`${base}/searchAnalytics/query`, { ...range }),
    gApi(`${base}/searchAnalytics/query`, { ...range, dimensions: ['query'], rowLimit: 25 }),
    gApi(`${base}/searchAnalytics/query`, { ...range, dimensions: ['page'], rowLimit: 25 }),
    gApi(`${base}/sitemaps/${encodeURIComponent(GSC_SITEMAP)}`).catch(e => ({ error: e.message })),
  ]);
  const t = rows(tot)[0] || { clicks: 0, shown: 0, rank: 0 };
  const idx = (await igGet('gsc_index')) || { urls: {} };
  const entries = Object.entries(idx.urls || {});
  const checked = entries.filter(([, v]) => v);
  const notIndexed = checked.filter(([, v]) => v[0] !== 'PASS').map(([url, v]) => ({ url, state: v[1] || v[0], lastCrawl: v[2] || null }))
    .sort((a, b) => a.url.localeCompare(b.url));
  return ok({ site, days, totals: { clicks: t.clicks, shown: t.shown, rank: t.rank },
    queries: rows(queries).map(({ key, ...r }) => ({ query: key, ...r })),
    pages: rows(pages).map(({ key, ...r }) => ({ path: key.replace(/^https?:\/\/[^/]+/, '') || '/', ...r })),
    index: { total: entries.length, checked: checked.length, indexed: checked.length - notIndexed.length, notIndexed, lastRun: idx.lastRun || null },
    sitemap: sm.error ? { error: sm.error } : { lastSubmitted: sm.lastSubmitted || null, lastDownloaded: sm.lastDownloaded || null, errors: Number(sm.errors || 0), warnings: Number(sm.warnings || 0) },
  }, cors);
}

// ── Social numbers for the Analytics tab (Dec 8 2026): Instagram, Facebook, Threads, Bluesky ──────────────────
// Reads the posts this pipeline made (post_ rows in dna-instagram, which keep each platform's id) and asks each
// platform for that post's numbers. Instagram: like/comment counts on the media, reach and shares from insights
// (instagram_manage_insights). Facebook: reactions, comments and shares on the Page post (pages_read_engagement;
// no reach, which needs read_insights). Threads: post insights (threads_manage_insights). Bluesky: public
// AppView, no auth. A platform that refuses returns { error } for that cell; the rest still show. Site visits come
// from GA: sessions by source per platform, and Bluesky visits per painting through utm_content.
const BS_APPVIEW = 'https://public.api.bsky.app/xrpc';
const socN = (x) => Number(x || 0);

async function socInstagram(tok, id) {
  const m = await igGraph(`/${id}`, { params: { fields: 'like_count,comments_count' }, token: tok.accessToken });
  const out = { likes: socN(m.like_count), comments: socN(m.comments_count) };
  try {
    const ins = await igGraph(`/${id}/insights`, { params: { metric: 'reach,shares' }, token: tok.accessToken });
    for (const d of ins.data || []) out[d.name] = socN(d.values?.[0]?.value ?? d.total_value?.value);
  } catch (e) { out.insightsError = e.message; }
  return out;
}
async function socFacebook(fb, id) {
  // Each count asked for separately (Dec 8 2026): one refused field no longer hides the others, and the log says which one Meta refuses.
  const get = (fields) => fbGraph(`/${id}`, { params: { fields }, token: fb.token }).catch(e => { console.error(`Facebook ${fields.split('.')[0]}:`, e.message); return null; });
  const [r, c, sh] = await Promise.all([get('reactions.summary(total_count).limit(0)'), get('comments.summary(total_count).limit(0)'), get('shares')]);
  if (!r && !c && !sh) throw new Error('Facebook refused reactions, comments and shares for this post');
  return { likes: socN(r?.reactions?.summary?.total_count), comments: socN(c?.comments?.summary?.total_count), shares: socN(sh?.shares?.count) };
}
async function socThreads(th, id) {
  const j = await thGraph(`/${id}/insights`, { params: { metric: 'views,likes,replies,reposts,quotes' }, token: th.accessToken });
  const v = Object.fromEntries((j.data || []).map(d => [d.name, socN(d.values?.[0]?.value ?? d.total_value?.value)]));
  return { likes: v.likes || 0, comments: v.replies || 0, shares: (v.reposts || 0) + (v.quotes || 0), reach: v.views || 0 };
}

// Read-only check (Dec 8 2026): which permissions Meta actually granted the saved tokens. Scopes only, never tokens.
async function metaPerms() {
  const { appId, appSecret, configId } = await igKeys();
  const row = (await igGet('tokens')) || {};
  const dbg = async (t) => { if (!t) return null; try { const d = (await igGraph('/debug_token', { params: { input_token: t }, token: `${appId}|${appSecret}` })).data || {};
    return { type: d.type, valid: d.is_valid, appMatches: String(d.app_id) === appId, scopes: d.scopes, granular: d.granular_scopes }; } catch (e) { return { error: e.message }; } };
  return { configId, user: await dbg(row.accessToken), page: await dbg(row.fbPageToken) };
}

async function socialReport(q, cors) {
  const days = GA_DAYS.includes(Number(q?.days)) ? Number(q.days) : 30;
  const since = Date.now() - days * 864e5;
  const items = await igScan();
  const tok = items.find(i => i.id === 'tokens');
  const thRow = items.find(i => i.id === 'threads');
  const fb = fbPage(tok);
  const posts = items.filter(i => i.id.startsWith('post_') && !i.error && (Date.parse(i.postedAt) || 0) >= since)
    .sort((a, b) => b.id.localeCompare(a.id)).slice(0, 40);
  let th = null; try { if (thRow?.accessToken) th = await thToken(thRow); } catch { /* shown per cell */ }
  const bsUris = posts.map(p => p.bs?.id).filter(u => /^at:\/\//.test(u || ''));
  const bsMap = {};
  for (let i = 0; i < bsUris.length; i += 25) {
    try {
      const r = await fetch(`${BS_APPVIEW}/app.bsky.feed.getPosts?${bsUris.slice(i, i + 25).map(u => 'uris=' + encodeURIComponent(u)).join('&')}`);
      const j = await r.json();
      for (const p of j.posts || []) bsMap[p.uri] = { likes: socN(p.likeCount), comments: socN(p.replyCount), shares: socN(p.repostCount) + socN(p.quoteCount) };
    } catch (e) { console.error('Bluesky numbers:', e.message); }
  }
  const cell = (pr) => pr.catch(e => { console.error('Social numbers:', e.message); return { error: e.message }; });
  const rows = await Promise.all(posts.map(async p => ({
    id: p.id, postedAt: p.postedAt, title: p.title || (p.source === 'upload' ? 'new work' : ''), squareId: p.squareId || null, kind: p.kind || 'image', imgUrl: p.imgUrl || null,
    instagram: p.mediaId && tok?.accessToken ? await cell(socInstagram(tok, p.mediaId)) : null,
    facebook: p.fb?.id && fb ? await cell(socFacebook(fb, p.fb.id)) : null,
    threads: p.th?.id && th ? await cell(socThreads(th, p.th.id)) : null,
    bluesky: p.bs?.id ? (bsMap[p.bs.id] || { error: 'not found' }) : null,
  })));
  // Followers per platform.
  const followers = {};
  await Promise.all([
    tok?.accessToken && tok.igUserId ? igGraph(`/${tok.igUserId}`, { params: { fields: 'followers_count' }, token: tok.accessToken }).then(j => { followers.instagram = socN(j.followers_count); }).catch(() => {}) : null,
    fb ? fbGraph(`/${fb.id}`, { params: { fields: 'followers_count,fan_count' }, token: fb.token }).then(j => { followers.facebook = socN(j.followers_count ?? j.fan_count); }).catch(() => {}) : null,
    th ? thGraph('/me/threads_insights', { params: { metric: 'followers_count' }, token: th.accessToken }).then(j => { const d = (j.data || [])[0]; followers.threads = socN(d?.total_value?.value ?? d?.values?.[0]?.value); }).catch(() => {}) : null,
    fetch(`${BS_APPVIEW}/app.bsky.actor.getProfile?actor=davidnicholsonart.com`).then(r => r.json()).then(j => { followers.bluesky = socN(j.followersCount); }).catch(() => {}),
  ]);
  // Site visits from GA: by platform (session source) and, for Bluesky, by painting (utm_content).
  const visits = { instagram: 0, facebook: 0, threads: 0, bluesky: 0 }, bsByPainting = {};
  let gaError = null;
  try {
    const prop = await gaProperty((await igGet('ads_settings')) || {});
    const dateRanges = [{ startDate: `${days - 1}daysAgo`, endDate: 'today' }];
    const b = await gApi(`https://analyticsdata.googleapis.com/v1beta/properties/${prop}:batchRunReports`, { requests: [
      { dateRanges, dimensions: [{ name: 'sessionSource' }], metrics: [{ name: 'sessions' }], limit: 500 },
      { dateRanges, dimensions: [{ name: 'sessionManualAdContent' }], metrics: [{ name: 'sessions' }], limit: 500,
        dimensionFilter: { filter: { fieldName: 'sessionSource', stringFilter: { value: 'bluesky' } } } },
    ] });
    const [bySrc, byContent] = (b.reports || []).map(gaRows);
    for (const r of bySrc || []) {
      const s = String(r.d[0] || '').toLowerCase();
      const k = /instagram|^ig$/.test(s) ? 'instagram' : /facebook|^fb$/.test(s) ? 'facebook' : /threads/.test(s) ? 'threads' : /bluesky|bsky/.test(s) ? 'bluesky' : null;
      if (k) visits[k] += r.m[0];
    }
    for (const r of byContent || []) bsByPainting[r.d[0]] = r.m[0];
  } catch (e) { gaError = e.message; }
  for (const r of rows) r.siteVisits = r.squareId && bsByPainting[r.squareId] != null ? bsByPainting[r.squareId] : null;
  const totals = Object.fromEntries(['instagram', 'facebook', 'threads', 'bluesky'].map(k => {
    const ok = rows.map(r => r[k]).filter(x => x && !x.error);
    return [k, { posts: ok.length, likes: ok.reduce((a, x) => a + x.likes, 0), comments: ok.reduce((a, x) => a + x.comments, 0),
      followers: followers[k] ?? null, siteVisits: visits[k], error: rows.map(r => r[k]?.error).find(Boolean) || null }];
  }));
  if (totals.facebook?.error) console.log('Meta perms:', JSON.stringify(await metaPerms().catch(e => ({ error: e.message }))));
  return ok({ days, totals, posts: rows, gaError }, cors);
}

// ── Meta ads (Dec 7 2026) ───────────────────────────────────────────────────────
// Drafts are rows `ad_<id>` in dna-instagram, written by Claude (status 'draft'). Nothing reaches Meta until David
// presses "Approve and launch" in admin; launch builds campaign → ad set → creative → ad, all PAUSED, then turns the
// campaign on last, so a failure part-way never leaves anything spending (the half-built campaign is deleted).
// A draft with `cards` [{ title, imgUrl, link, headline }] (2–10) launches as one carousel ad, in that order
// (multi_share_optimized false, so Meta keeps the order); Edit can drop cards (`keep` = indexes) but not add them.
// Settings row `ads_settings`: { adAccountId: 'act_…', monthlyLimit } (limit is display only; Meta enforces it).
// Token: the `tokens` row's user token, which carries ads_management + ads_read since the Dec 7 2026 reconnect.
async function adGraph(path, opts) {
  try { return await igGraph(path, opts); }
  catch (e) { throw new Error(e.message.replace(/^Instagram /, 'Meta ')); }
}
const AD_EDITABLE = ['primaryText', 'headline', 'dailyBudget', 'days'];

// Ads use their own never-expiring token (system user "DNA Ads", secret `dna/meta-ads` { token }, Dec 7 2026): the posting
// login is a business-integration system user, which Meta would not grant ads_management. Falls back to the posting token.
let adTokenCache = null;
async function adToken() {
  if (adTokenCache !== null) return adTokenCache;
  try {
    const r = await secrets.send(new GetSecretValueCommand({ SecretId: 'dna/meta-ads' }));
    adTokenCache = String(JSON.parse(r.SecretString || '{}').token || '').trim();
  } catch (e) { console.log('dna/meta-ads not readable:', e.name || e.message); adTokenCache = ''; }
  return adTokenCache;
}

async function adCtx() {
  const tok = await igGet('tokens');
  const own = await adToken();
  if (!tok?.accessToken && !own) throw new Error('Meta is not connected. Reconnect from the Social tab.');
  const set = (await igGet('ads_settings')) || {};
  let act = set.adAccountId;
  if (!act) {
    const a = ((await adGraph('/me/adaccounts', { params: { fields: 'id,name' }, token: own || tok.accessToken })).data || [])[0];
    if (!a?.id) throw new Error('No ad account came with the Meta login. Reconnect and tick the ad account.');
    act = a.id;
  }
  return { tok: tok || {}, token: own || tok.accessToken, act: act.startsWith('act_') ? act : `act_${act}`, set };
}

const adPublic = (it) => ({
  id: it.id, status: it.status, title: it.title || '', imgUrl: it.imgUrl, link: it.link, primaryText: it.primaryText || '',
  headline: it.headline || '', placements: it.placements || 'instagram', audience: it.audience || '',
  dailyBudget: Number(it.dailyBudget) || 0, days: Number(it.days) || 0, campaignId: it.campaignId || null,
  cards: Array.isArray(it.cards) ? it.cards.map(c => ({ squareId: cardSquareId(c), title: c.title || '', imgUrl: c.imgUrl, link: c.link, headline: c.headline || '' })) : null,
  launchedAt: it.launchedAt || null, error: it.error || null, replaces: it.replaces || null, replacedBy: it.replacedBy || null,
});

// ── Ads control (Dec 8 2026, David approved the mockups) ───────────────────────────────────────────────────────
// Meta: build a carousel draft in admin from picked paintings (adsNew), clicks per painting on a running carousel
// (adsCards), and "replace paintings" = a new draft with `replaces`; launching it pauses the old campaign.
// Google: daily budget on the existing Performance Max campaign, results per print (shopping_performance_view),
// and per-print on/off through the feed: switched-off paintings get custom_label_0 "off" in /feed.xml, and the
// campaign's listing tree (set up once, googlePrintsSetup) excludes custom_label_0 = off. Merchant Center fetches
// the feed daily, so a switch takes effect within about a day. Google recommends label groups over item ids.
const AD_DEFAULT_TARGETING = { age_min: 25, age_max: 65, geo_locations: { custom_locations: [{ latitude: 39.0997, longitude: -94.5786, radius: 30, distance_unit: 'mile' }] } };
const AD_DEFAULT_AUDIENCE = 'within 30 mi of Kansas City, 25–65';
const adSlug = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Square 1080 card made at deploy by tools/site/bsky-images.mjs (same naming as the Bluesky copy).
const mcardUrl = (p) => `https://davidnicholsonart.com/mcard/${p.id}-${createHash('sha1').update(String(p.rawImg)).digest('hex').slice(0, 10)}.jpg`;
const cardSquareId = (c) => c.squareId || (String(c.link || '').match(/[?&]view=([A-Z0-9]+)/) || [])[1] || null;

async function adsNew(body, cors) {
  const ids = [...new Set((Array.isArray(body?.squareIds) ? body.squareIds : []).map(String))];
  if (ids.length < 2 || ids.length > 10) return err('Pick 2–10 paintings', 400, cors);
  const daily = Number(body?.dailyBudget), days = Number(body?.days);
  if (!(daily >= 1 && daily <= 50)) return err('Daily budget must be $1–$50', 400, cors);
  if (!(Number.isInteger(days) && days >= 1 && days <= 30)) return err('Days must be 1–30', 400, cors);
  const byId = Object.fromEntries((await buildProductList()).map(p => [p.id, p]));
  const picked = ids.map(i => byId[i]);
  if (picked.some(p => !p?.rawImg)) return err('A picked painting is not in the catalog', 400, cors);
  const d = new Date(), stamp = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const id = `ad_${stamp}_${b64url(randomBytes(4)).replace(/[^A-Za-z0-9]/g, 'x')}`;
  const utm = `utm_source=meta&utm_medium=paid_social&utm_campaign=${id}`;
  let replaces = null;
  if (body?.replaces) { const old = await igGet(String(body.replaces)); if (old?.status === 'launched' && old.campaignId) replaces = old.id; }
  const it = { id, status: 'draft', createdAt: d.toISOString(),
    title: String(body?.title || '').slice(0, 80) || (picked.length > 2 ? `${picked[0].title}, ${picked[1].title} and ${picked.length - 2} more` : picked.map(p => p.title).join(' and ')),
    primaryText: String(body?.primaryText || '').slice(0, 600), dailyBudget: daily, days,
    placements: 'instagram+facebook', audience: AD_DEFAULT_AUDIENCE, targeting: AD_DEFAULT_TARGETING,
    link: `https://davidnicholsonart.com/gallery.html?${utm}`,
    cards: picked.map(p => ({ squareId: p.id, title: p.title, headline: p.title, imgUrl: mcardUrl(p), link: `https://davidnicholsonart.com/gallery.html?view=${encodeURIComponent(p.id)}&${utm}` })),
    ...(replaces ? { replaces } : {}) };
  await igPut(it);
  return ok(adPublic(it), cors);
}

// Link clicks per carousel card (Meta reports card-level actions, not impressions or spend per card).
async function adsCards(id, cors) {
  const it = await igGet(id);
  if (!it?.campaignId || !Array.isArray(it.cards)) return err('No running carousel for that ad', 404, cors);
  const { token } = await adCtx();
  const rows = (await adGraph(`/${it.campaignId}/insights`, { token, params: { level: 'ad', date_preset: 'maximum', fields: 'actions',
    action_breakdowns: 'action_carousel_card_id,action_carousel_card_name' } })).data || [];
  // Site visits per card (Dec 8 2026): each card links to gallery.html?view=<squareId> with utm_campaign=<ad id>; GA keeps the landing URL.
  const visits = {};
  try {
    const set = (await igGet('ads_settings')) || {};
    const prop = await gaProperty(set);
    const start = String(it.launchedAt || '').slice(0, 10) || '30daysAgo';
    const rep = gaRows(await gApi(`https://analyticsdata.googleapis.com/v1beta/properties/${prop}:runReport`, {
      dateRanges: [{ startDate: start, endDate: 'today' }], dimensions: [{ name: 'landingPagePlusQueryString' }], metrics: [{ name: 'sessions' }],
      dimensionFilter: { filter: { fieldName: 'sessionCampaignName', stringFilter: { value: id } } }, limit: 200 }));
    for (const r of rep) { const m = /[?&]view=([A-Z0-9]+)/.exec(r.d[0] || ''); if (m) visits[m[1]] = (visits[m[1]] || 0) + r.m[0]; }
  } catch (e) { console.error('Ad cards GA:', e.message); }
  const clicks = {};
  for (const r of rows) for (const a of r.actions || []) {
    if (a.action_type !== 'link_click') continue;
    // Meta names cards "<position>: <name>" (seen Dec 8 2026), so strip the position before matching.
    const k = String(a.action_carousel_card_name || a.action_carousel_card_id).replace(/^\d+:\s*/, '');
    clicks[k] = (clicks[k] || 0) + Number(a.value || 0);
  }
  return ok({ cards: it.cards.map(c => ({ squareId: cardSquareId(c), title: c.title, imgUrl: c.imgUrl, clicks: clicks[c.headline || c.title] ?? clicks[c.title] ?? 0, visits: visits[cardSquareId(c)] || 0 })) }, cors);
}

const gCid = async () => String(((await igGet('ads_settings')) || {}).googleCustomerId || '').replace(/\D/g, '');

async function googleBudget(campaignId, body, cors) {
  const cid = await gCid();
  if (!cid) return err('No Google Ads customer id', 409, cors);
  if (!/^\d+$/.test(campaignId)) return err('Bad campaign id', 400, cors);
  const daily = Math.round(Number(body?.daily) * 100) / 100;
  if (!(daily >= 1 && daily <= 20)) return err('Daily budget must be $1–$20', 400, cors);
  const r = await gSearch(cid, `SELECT campaign.campaign_budget, campaign_budget.amount_micros, campaign_budget.explicitly_shared FROM campaign WHERE campaign.id = ${campaignId}`);
  const res = r[0]?.campaign?.campaignBudget;
  if (!res) return err('Campaign budget not found', 404, cors);
  if (r[0]?.campaignBudget?.explicitlyShared) return err('That budget is shared with other campaigns; change it in Google Ads', 409, cors);
  await gAds(`/customers/${cid}/campaignBudgets:mutate`, { operations: [{ update: { resourceName: res, amountMicros: String(Math.round(daily * 1e6)) }, updateMask: 'amount_micros' }] });
  return ok({ dailyBudget: daily, was: micros(r[0]?.campaignBudget?.amountMicros) }, cors);
}

// Listing tree state for a campaign's asset groups: "ready" when it splits on custom_label_0 with "off" excluded.
async function gListingTree(cid, campaignId) {
  const rows = await gSearch(cid, `SELECT campaign.id, asset_group.resource_name, asset_group_listing_group_filter.resource_name, asset_group_listing_group_filter.type, asset_group_listing_group_filter.parent_listing_group_filter, asset_group_listing_group_filter.case_value.product_custom_attribute.index, asset_group_listing_group_filter.case_value.product_custom_attribute.value FROM asset_group_listing_group_filter WHERE campaign.id = ${campaignId}`);
  const groups = {};
  for (const r of rows) {
    const g = r.assetGroup?.resourceName; const f = r.assetGroupListingGroupFilter || {};
    (groups[g] = groups[g] || []).push({ rn: f.resourceName, type: f.type, parent: f.parentListingGroupFilter || null, attr: f.caseValue?.productCustomAttribute || null });
  }
  const ready = (nodes) => nodes.some(n => n.type === 'UNIT_EXCLUDED' && n.attr?.index === 'INDEX0' && String(n.attr.value || '').toLowerCase() === 'off');
  return { groups, ready: Object.keys(groups).length > 0 && Object.values(groups).every(ready) };
}

async function googlePrints(q, cors) {
  const set = (await igGet('ads_settings')) || {};
  const cid = String(set.googleCustomerId || '').replace(/\D/g, '');
  const campaignId = String(q?.campaignId || '');
  if (!cid) return err('No Google Ads customer id', 409, cors);
  if (!/^\d+$/.test(campaignId)) return err('Bad campaign id', 400, cors);
  const days = [7, 30, 90].includes(Number(q?.days)) ? Number(q.days) : 30;
  const preset = days === 7 ? 'LAST_7_DAYS' : days === 30 ? 'LAST_30_DAYS' : null;
  const range = preset ? `DURING ${preset}` : `BETWEEN '${new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10)}' AND '${new Date().toISOString().slice(0, 10)}'`;
  const [perf, tree, products] = await Promise.all([
    gSearch(cid, `SELECT campaign.id, segments.product_item_id, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions, metrics.conversions_value FROM shopping_performance_view WHERE campaign.id = ${campaignId} AND segments.date ${range}`),
    gListingTree(cid, campaignId).catch(e => ({ error: e.message })),
    buildProductList(),
  ]);
  const off = new Set(set.googleOff || []);
  const by = {};
  for (const r of perf) {
    const pid = String(r.segments?.productItemId || '').split('_')[0].toUpperCase();
    const m = r.metrics || {};
    const o = by[pid] = by[pid] || { shown: 0, clicks: 0, cost: 0, sales: 0, salesValue: 0 };
    o.shown += Number(m.impressions || 0); o.clicks += Number(m.clicks || 0); o.cost += Number(m.costMicros || 0) / 1e6;
    o.sales += Number(m.conversions || 0); o.salesValue += Number(m.conversionsValue || 0);
  }
  const prints = products.filter(p => (p.variations || []).length).map(p => {
    const s = by[p.id] || { shown: 0, clicks: 0, cost: 0, sales: 0, salesValue: 0 };
    return { squareId: p.id, title: p.title, img: p.img, on: !off.has(p.id), shown: s.shown, clicks: s.clicks, cost: Math.round(s.cost * 100) / 100,
      sales: Math.round(s.sales * 10) / 10, salesValue: Math.round(s.salesValue * 100) / 100 };
  }).sort((a, b) => b.cost - a.cost || b.shown - a.shown || a.title.localeCompare(b.title));
  return ok({ days, prints, treeReady: !!tree.ready, treeError: tree.error || null }, cors);
}

async function googlePrintSwitch(body, cors) {
  const id = String(body?.squareId || '');
  if (!/^[A-Z0-9]{10,40}$/.test(id)) return err('Bad painting id', 400, cors);
  const set = (await igGet('ads_settings')) || { id: 'ads_settings' };
  const off = new Set(set.googleOff || []);
  if (body?.on) off.delete(id); else off.add(id);
  await igPut({ ...set, id: 'ads_settings', googleOff: [...off] });
  return ok({ squareId: id, on: !off.has(id) }, cors);
}

// One-time: replace each asset group's tree with root → { custom_label_0 = off: excluded, everything else: included }.
async function googlePrintsSetup(body, cors) {
  const cid = await gCid();
  const campaignId = String(body?.campaignId || '');
  if (!cid) return err('No Google Ads customer id', 409, cors);
  if (!/^\d+$/.test(campaignId)) return err('Bad campaign id', 400, cors);
  const { groups, ready } = await gListingTree(cid, campaignId);
  if (ready) return ok({ ready: true, changed: 0 }, cors);
  const path = `/customers/${cid}/assetGroupListingGroupFilters:mutate`;
  let changed = 0;
  for (const [ag, nodes] of Object.entries(groups)) {
    if (!ag || nodes.some(n => n.type === 'UNIT_EXCLUDED' && n.attr?.index === 'INDEX0')) continue;
    // remove existing nodes, deepest first
    const depth = (n) => { let d = 0, p = n.parent; while (p) { d++; p = nodes.find(x => x.rn === p)?.parent || null; } return d; };
    const rm = nodes.slice().sort((a, b) => depth(b) - depth(a)).map(n => ({ remove: n.rn }));
    if (rm.length) await gAds(path, { operations: rm });
    const agId = ag.split('/').pop();
    const tmp = (n) => `customers/${cid}/assetGroupListingGroupFilters/${agId}~${n}`;
    await gAds(path, { operations: [
      { create: { resourceName: tmp(-1), assetGroup: ag, type: 'SUBDIVISION', listingSource: 'SHOPPING' } },
      { create: { resourceName: tmp(-2), assetGroup: ag, type: 'UNIT_EXCLUDED', listingSource: 'SHOPPING', parentListingGroupFilter: tmp(-1), caseValue: { productCustomAttribute: { index: 'INDEX0', value: 'off' } } } },
      { create: { resourceName: tmp(-3), assetGroup: ag, type: 'UNIT_INCLUDED', listingSource: 'SHOPPING', parentListingGroupFilter: tmp(-1), caseValue: { productCustomAttribute: { index: 'INDEX0' } } } },
    ] });
    changed++;
  }
  return ok({ ready: true, changed }, cors);
}

async function adsAdminGet(cors) {
  const items = (await igScan()).filter(i => i.id.startsWith('ad_'));
  let ctx = null, account = null, monthSpend = null, warn = null;
  try {
    ctx = await adCtx();
    account = await adGraph(`/${ctx.act}`, { params: { fields: 'name,account_status,currency' }, token: ctx.token });
    const m = (await adGraph(`/${ctx.act}/insights`, { params: { fields: 'spend', date_preset: 'this_month' }, token: ctx.token })).data || [];
    monthSpend = Number(m[0]?.spend || 0);
  } catch (e) {
    warn = e.message; console.error('Ads tab Meta read:', e.message);
    if (ctx) {   // diagnostic: what did Meta actually grant this login, and whose login is it
      try {
        const perms = ((await adGraph('/me/permissions', { token: ctx.token })).data || []).filter(p => p.status === 'granted').map(p => p.permission);
        const me = await adGraph('/me', { params: { fields: 'id,name' }, token: ctx.token }).catch(() => ({}));
        warn += ` — login: ${me.name || me.id || 'unknown'}; granted: ${perms.join(', ') || 'none listed'}`;
      } catch (x) { warn += ` — permission check failed: ${x.message}`; }
    }
  }
  const drafts = items.filter(i => i.status === 'draft').sort((a, b) => a.id.localeCompare(b.id)).map(adPublic);
  const launched = items.filter(i => i.status !== 'draft').sort((a, b) => b.id.localeCompare(a.id));
  const campaigns = await Promise.all(launched.map(async (it) => {
    const out = adPublic(it);
    if (!ctx || !it.campaignId) return out;
    try {
      const c = await adGraph(`/${it.campaignId}`, { params: { fields: 'effective_status' }, token: ctx.token });
      const ins = ((await adGraph(`/${it.campaignId}/insights`, { params: { fields: 'spend,inline_link_clicks,impressions', date_preset: 'maximum' }, token: ctx.token })).data || [])[0] || {};
      Object.assign(out, { metaStatus: c.effective_status || null, spend: Number(ins.spend || 0), clicks: Number(ins.inline_link_clicks || 0), impressions: Number(ins.impressions || 0) });
    } catch (e) { out.error = e.message; }
    return out;
  }));
  const google = await gStatus().catch((e) => ({ connected: false, error: e.message }));
  if (google.connected) google.ads = await googleAdsSummary(ctx?.set || (await igGet('ads_settings')) || {});
  return ok({ google, connected: !!ctx, account: ctx ? { id: ctx.act.replace(/^act_/, ''), name: account?.name || '', currency: account?.currency || 'USD' } : null,
    monthSpend, monthlyLimit: Number(ctx?.set.monthlyLimit) || null, warn, drafts, campaigns }, cors);
}

async function adsEdit(id, body, cors) {
  const cur = await igGet(id);
  if (!cur || cur.status !== 'draft') return err('Only a draft can be edited', 409, cors);
  const it = { ...cur };
  for (const k of AD_EDITABLE) if (body?.[k] !== undefined) it[k] = (k === 'dailyBudget' || k === 'days') ? Number(body[k]) : String(body[k]).slice(0, 600);
  if (!(it.dailyBudget >= 1 && it.dailyBudget <= 50)) return err('Daily budget must be $1–$50', 400, cors);
  if (!(Number.isInteger(it.days) && it.days >= 1 && it.days <= 30)) return err('Days must be 1–30', 400, cors);
  if (Array.isArray(body?.keep) && Array.isArray(it.cards)) {
    const keep = [...new Set(body.keep.map(Number))].filter(i => Number.isInteger(i) && i >= 0 && i < it.cards.length).sort((a, b) => a - b);
    if (keep.length < 2) return err('A carousel needs at least 2 paintings', 400, cors);
    it.cards = keep.map(i => it.cards[i]);
  }
  await igPut(it);
  return ok(adPublic(it), cors);
}

async function adsDiscard(id, cors) {
  const it = await igGet(id);
  if (!it || it.status !== 'draft') return err('Only a draft can be discarded', 409, cors);
  await igDel(id);
  return ok({ ok: true }, cors);
}

async function adsLaunch(id, cors) {
  const it = await igGet(id);
  if (!it || it.status !== 'draft') return err('That draft is gone or already launched', 409, cors);
  const { tok, token, act } = await adCtx();
  if (!tok.fbPageId) return err('No Facebook Page on the Meta connection. Reconnect from the Social tab.', 409, cors);
  const daily = Number(it.dailyBudget), days = Number(it.days);
  if (!(daily >= 1 && daily <= 50) || !(Number.isInteger(days) && days >= 1 && days <= 30)) return err('Budget or days out of range', 400, cors);
  const name = `${it.title} (${id})`;
  let campaignId = null;
  try {
    const upload = async (url) => {
      const img = await fetch(url);
      if (!img.ok) throw new Error(`Could not fetch the ad image ${url} (${img.status})`);
      const bytes = Buffer.from(await img.arrayBuffer()).toString('base64');
      const up = await adGraph(`/${act}/adimages`, { method: 'POST', params: { bytes }, token });
      const h = Object.values(up.images || {})[0]?.hash;
      if (!h) throw new Error('Meta returned no image hash');
      return h;
    };
    const cards = Array.isArray(it.cards) ? it.cards : null;
    if (cards && (cards.length < 2 || cards.length > 10)) throw new Error('A carousel needs 2–10 paintings');
    const hash = cards ? null : await upload(it.imgUrl);
    const hashes = cards ? [] : null;
    if (cards) for (const c of cards) hashes.push(await upload(c.imgUrl));
    const c = await adGraph(`/${act}/campaigns`, { method: 'POST', token, params: {
      name, objective: 'OUTCOME_TRAFFIC', status: 'PAUSED', special_ad_categories: '[]', is_adset_budget_sharing_enabled: 'false' } });
    campaignId = c.id;
    const start = new Date(Date.now() + 5 * 60 * 1000), end = new Date(start.getTime() + days * 86400000);
    const platforms = it.placements === 'instagram+facebook' ? ['instagram', 'facebook'] : ['instagram'];
    const targeting = { ...(it.targeting || {}), publisher_platforms: platforms, instagram_positions: ['stream'],
      ...(platforms.includes('facebook') ? { facebook_positions: ['feed'] } : {}), targeting_automation: { advantage_audience: 0 } };
    const s = await adGraph(`/${act}/adsets`, { method: 'POST', token, params: {
      name, campaign_id: campaignId, status: 'PAUSED', daily_budget: String(Math.round(daily * 100)),
      billing_event: 'IMPRESSIONS', optimization_goal: 'LINK_CLICKS', bid_strategy: 'LOWEST_COST_WITHOUT_CAP', destination_type: 'WEBSITE',
      start_time: start.toISOString(), end_time: end.toISOString(), targeting: JSON.stringify(targeting) } });
    const cr = await adGraph(`/${act}/adcreatives`, { method: 'POST', token, params: { name, object_story_spec: JSON.stringify({
      page_id: tok.fbPageId, instagram_user_id: tok.igUserId,
      link_data: cards
        ? { link: it.link, message: it.primaryText || '', multi_share_optimized: false, multi_share_end_card: false,
            child_attachments: cards.map((c, i) => ({ link: c.link, image_hash: hashes[i], name: c.headline || c.title || '', call_to_action: { type: 'SHOP_NOW', value: { link: c.link } } })) }
        : { image_hash: hash, link: it.link, message: it.primaryText || '', name: it.headline || '', call_to_action: { type: 'SHOP_NOW', value: { link: it.link } } } }) } });
    await adGraph(`/${act}/ads`, { method: 'POST', token, params: { name, adset_id: s.id, creative: JSON.stringify({ creative_id: cr.id }), status: 'ACTIVE' } });
    await adGraph(`/${s.id}`, { method: 'POST', token, params: { status: 'ACTIVE' } });
    await adGraph(`/${campaignId}`, { method: 'POST', token, params: { status: 'ACTIVE' } });
  } catch (e) {
    if (campaignId) await adGraph(`/${campaignId}`, { method: 'POST', token, params: { status: 'DELETED' } }).catch((x) => console.error('Ad cleanup:', x.message));
    await igPut({ ...it, error: e.message });
    return err(e.message, 502, cors);
  }
  const done = { ...it, status: 'launched', campaignId, launchedAt: new Date().toISOString(), error: null };
  await igPut(done);
  if (it.replaces) {   // "Replace paintings": the new ad is live, so the old one stops
    const old = await igGet(it.replaces);
    if (old?.campaignId) {
      await adGraph(`/${old.campaignId}`, { method: 'POST', token, params: { status: 'PAUSED' } }).catch((x) => console.error('Pausing replaced ad:', x.message));
      await igPut({ ...old, replacedBy: id });
    }
  }
  return ok(adPublic(done), cors);
}

async function adsSetStatus(id, status, cors) {
  const it = await igGet(id);
  if (!it?.campaignId) return err('No campaign for that ad', 404, cors);
  const { token } = await adCtx();
  await adGraph(`/${it.campaignId}`, { method: 'POST', token, params: { status } });
  return ok({ ok: true }, cors);
}

// The Facebook Page comes with the Instagram login (configuration 1164631086325875 has the Pages asset and
// pages_show_list, pages_manage_posts, pages_read_engagement since Dec 6 2026); its Page token is on the `tokens` row.
async function fbFindPage(token) {
  try {
    const p = ((await igGraph('/me/accounts', { params: { fields: 'id,name,access_token' }, token })).data || [])[0];
    return p?.id ? { id: String(p.id), name: p.name || '', token: p.access_token || token } : null;
  } catch (e) { console.log('Facebook page lookup:', e.message); return null; }
}
const fbPage = (tok) => tok?.fbPageId ? { id: tok.fbPageId, token: tok.fbPageToken || tok.accessToken, name: tok.fbPageName || tok.fbPageId } : null;

async function fbPublish(fb, kind, urls, caption) {
  const page = fb.id, token = fb.token;
  if (kind === 'video') {
    try {
      const s = await fbGraph(`/${page}/video_reels`, { method: 'POST', params: { upload_phase: 'start' }, token });
      const up = await fetch(`${FB_RUPLOAD}/${s.video_id}`, { method: 'POST', headers: { Authorization: `OAuth ${token}`, file_url: urls[0] } });
      const uj = await up.json().catch(() => ({}));
      if (!up.ok || !uj.success) throw new Error(`Facebook reel upload failed (${up.status}): ${uj.error?.message || uj.debug_info?.message || ''}`);
      await fbGraph(`/${page}/video_reels`, { method: 'POST', params: { upload_phase: 'finish', video_id: s.video_id, video_state: 'PUBLISHED', description: caption }, token });
      return { id: String(s.video_id), permalink: `https://www.facebook.com/reel/${s.video_id}` };
    } catch (e) {
      // not reel-shaped (Reels want 9:16, 3–90 s): post it as a plain Page video instead
      console.log('Facebook reel failed, posting as a video:', e.message);
      const v = await fbGraph(`/${page}/videos`, { method: 'POST', params: { file_url: urls[0], description: caption }, token });
      return { id: String(v.id), permalink: `https://www.facebook.com/${page}/videos/${v.id}` };
    }
  }
  if (urls.length === 1) {
    const p = await fbGraph(`/${page}/photos`, { method: 'POST', params: { url: urls[0], message: caption }, token });
    const postId = p.post_id || p.id;
    return { id: String(postId), permalink: await fbPermalink(String(postId), token) };
  }
  const ids = [];
  for (const u of urls) ids.push((await fbGraph(`/${page}/photos`, { method: 'POST', params: { url: u, published: 'false' }, token })).id);
  const params = { message: caption };
  ids.forEach((id, i) => { params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id }); });
  const f = await fbGraph(`/${page}/feed`, { method: 'POST', params, token });
  return { id: String(f.id), permalink: await fbPermalink(String(f.id), token) };
}

// A Page post id is "{pageId}_{postId}"; facebook.com/{that} doesn't open (Dec 8 2026). Ask Graph for the real link,
// else build facebook.com/{pageId}/posts/{postId}. admin.html's fbLink() rewrites links stored the old way.
async function fbPermalink(postId, token) {
  try { const j = await fbGraph(`/${postId}`, { params: { fields: 'permalink_url' }, token }); if (j?.permalink_url) return j.permalink_url; } catch { /* posted either way */ }
  const [pg, ps] = postId.split('_');
  return ps ? `https://www.facebook.com/${pg}/posts/${ps}` : `https://www.facebook.com/${postId}`;
}

async function thGraph(path, { method = 'GET', params = {}, token, base = TH_GRAPH } = {}) {
  const qs = new URLSearchParams({ ...params, ...(token ? { access_token: token } : {}) });
  const url = base + path + (method === 'GET' ? `?${qs}` : '');
  const res = await fetch(url, method === 'GET' ? {} : { method, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: qs.toString() });
  const text = await res.text();
  let j; try { j = text ? JSON.parse(text) : {}; } catch { j = { raw: text }; }
  if (!res.ok || j.error) throw new Error(`Threads ${method} ${path} failed (${res.status}): ${j.error?.error_user_msg || j.error?.message || text.slice(0, 200)}`);
  return j;
}

async function thKeys() {
  const r = await secrets.send(new GetSecretValueCommand({ SecretId: IG_SECRET }));
  const j = JSON.parse(r.SecretString || '{}');
  if (!j.threadsAppId || !j.threadsAppSecret) throw new Error('dna/meta secret is missing threadsAppId or threadsAppSecret');
  return { appId: String(j.threadsAppId).trim(), appSecret: String(j.threadsAppSecret).trim() };
}

async function thConnect(cors) {
  let keys; try { keys = await thKeys(); } catch (e) { return err(e.message, 409, cors); }
  const state = b64url(randomBytes(24));
  await igPut({ id: `thpending_${state}`, createdAt: Date.now() });
  const qs = new URLSearchParams({ client_id: keys.appId, redirect_uri: TH_REDIRECT, scope: 'threads_basic,threads_content_publish,threads_manage_insights', response_type: 'code', state });
  return ok({ url: `https://threads.com/oauth/authorize?${qs}` }, cors);
}

async function thCallback(q) {
  if (q?.error) return igPage(400, 'Threads did not connect', [`Threads returned: ${q.error_description || q.error}`]);
  const state = q?.state;
  if (!state || !ETSY_STATE_RE.test(state) || !q?.code) return igPage(400, 'Link expired', ['This connect attempt is invalid or has expired. Try again from admin.']);
  const p = await igGet(`thpending_${state}`);
  if (!p || !(Date.now() - Number(p.createdAt || 0) < IG_PENDING_MS)) return igPage(400, 'Link expired', ['This connect attempt is invalid or has expired. Try again from admin.']);
  await igDel(`thpending_${state}`);
  const { appId, appSecret } = await thKeys();
  const code = String(q.code).replace(/#_$/, '');
  const short = await thGraph('/oauth/access_token', { method: 'POST', base: TH_TOKEN_HOST, params: { client_id: appId, client_secret: appSecret, grant_type: 'authorization_code', redirect_uri: TH_REDIRECT, code } });
  const long = await thGraph('/access_token', { base: TH_TOKEN_HOST, params: { grant_type: 'th_exchange_token', client_secret: appSecret }, token: short.access_token });
  const me = await thGraph('/me', { params: { fields: 'id,username' }, token: long.access_token });
  const now = Date.now();
  await igPut({ id: 'threads', accessToken: long.access_token, userId: String(me.id || short.user_id), username: me.username || '',
    expiresAt: now + Number(long.expires_in || 5184000) * 1000, refreshedAt: now, connectedAt: new Date(now).toISOString() });
  return igPage(200, 'Threads connected', [`Posting as @${me.username || me.id}.`]);
}

// Keeps the Threads token alive: refreshed once a day old (each scheduled run), which also extends the grant.
async function thToken(row) {
  if (!row?.accessToken) return null;
  if (row.expiresAt && row.expiresAt < Date.now()) throw new Error('the Threads connection has expired; reconnect it in admin');
  if (Date.now() - Number(row.refreshedAt || 0) < TH_REFRESH_MS) return row;
  try {
    const r = await thGraph('/refresh_access_token', { base: TH_TOKEN_HOST, params: { grant_type: 'th_refresh_token' }, token: row.accessToken });
    const next = { ...row, accessToken: r.access_token, expiresAt: Date.now() + Number(r.expires_in || 5184000) * 1000, refreshedAt: Date.now() };
    await igPut(next);
    return next;
  } catch (e) { console.error('Threads token refresh:', e.message); return row; }
}

// Threads text: the caption without its hashtag line (Threads shows only one tag), the first hashtag as the topic
// tag, held to 500 characters.
function thText(caption) {
  const lines = String(caption || '').split('\n');
  const tags = (String(caption || '').match(/(^|\s)#([A-Za-z0-9_]+)/g) || []).map(t => t.trim().slice(1));
  const body = lines.filter(l => !/^\s*(#[A-Za-z0-9_]+\s*)+$/.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const text = [...body].length > 500 ? [...body].slice(0, 499).join('') + '…' : body;
  return { text, topic: tags[0] || null };
}

async function thWait(token, id) {
  while (true) {
    const s = await thGraph(`/${id}`, { params: { fields: 'status,error_message' }, token });
    if (s.status === 'FINISHED') return;
    if (s.status === 'ERROR' || s.status === 'EXPIRED') throw new Error(`Threads could not process the media (${s.status}${s.error_message ? ': ' + s.error_message : ''})`);
    if (Date.now() + 3000 > xpDeadline.at) throw new Error('Threads was still processing the media when time ran out');
    await new Promise(r => setTimeout(r, thPublish.waitMs ?? 3000));
  }
}

// Step 1 (before Instagram, so a video can process meanwhile): the container. Step 2 (after Instagram): publish.
async function thPrepare(row, kind, urls, caption) {
  const token = row.accessToken, uid = row.userId;
  const { text, topic } = thText(caption);
  const base = { ...(text ? { text } : {}), ...(topic ? { topic_tag: topic } : {}) };
  const one = (u, extra = {}) => thGraph(`/${uid}/threads`, { method: 'POST', token,
    params: kind === 'video' ? { media_type: 'VIDEO', video_url: u, ...extra } : { media_type: 'IMAGE', image_url: u, ...extra } });
  if (urls.length === 1) return (await one(urls[0], base)).id;
  const kids = [];
  for (const u of urls.slice(0, 20)) kids.push((await one(u, { is_carousel_item: 'true' })).id);
  // Each photo must finish processing first, or Threads rejects the carousel as having invalid or expired
  // children (Dec 11 2026 failure).
  for (const k of kids) await thWait(token, k);
  // Dec 11 2026: even with every photo FINISHED, Threads refused the carousel ("children ... invalid, nonexistent, or
  // expired") on the retry. Threads asks for a pause before using a container, so on that refusal wait and try again
  // while time allows; if it still refuses, the error carries each photo's status for diagnosis.
  for (let tries = 1; ; tries++) {
    try { return (await thGraph(`/${uid}/threads`, { method: 'POST', token, params: { media_type: 'CAROUSEL', children: kids.join(','), ...base } })).id; }
    catch (e) {
      const gap = Number(process.env.TH_RETRY_MS) || 10000;
      if (/invalid, nonexistent, or expired/.test(e.message) && tries < 4 && Date.now() + gap + 15000 < xpDeadline.at) { await new Promise(r => setTimeout(r, gap)); continue; }
      const st = await Promise.all(kids.map(k => thGraph(`/${k}`, { params: { fields: 'status,error_message' }, token })
        .then(x => `${k} ${x.status}${x.error_message ? ' ' + x.error_message : ''}`).catch(x => `${k} ${x.message}`)));
      throw new Error(`${e.message} [photos: ${st.join('; ')}]`);
    }
  }
}
async function thPublish(row, containerId) {
  const token = row.accessToken, uid = row.userId;
  await thWait(token, containerId);
  const m = await thGraph(`/${uid}/threads_publish`, { method: 'POST', params: { creation_id: containerId }, token });
  let permalink = null;
  try { permalink = (await thGraph(`/${m.id}`, { params: { fields: 'permalink' }, token })).permalink || null; } catch { /* posted either way */ }
  return { id: String(m.id), permalink };
}

// Wraps one Instagram publish: prepares Threads, runs Instagram, then Facebook and Threads side by side.
// Returns Instagram's result plus { fb, th } ({ id, permalink } or { error }, null when not connected).
// ── Bluesky cross-posting (Dec 8 2026): every automated post also goes to @davidnicholsonart.com ───────────────
// Secret `dna/bluesky` = { handle, appPassword } (an app password, never the account password). Images only:
// Bluesky takes up to 4 per post at ≤ 1,000,000 bytes each, so the catalog uses `bsky/<squareId>.jpg` copies the
// deploy makes (tools/site/bsky-images.mjs), falling back to the Square original when that is small enough.
// Video uploads are not sent (Bluesky video needs its own upload service); a catalog video day sends the still.
// Text is capped at 300 characters by dropping trailing hashtags; hashtags get tag facets so they are clickable.
const BS_SECRET = 'dna/bluesky';
const BS_ENTRY = 'https://bsky.social';
const BS_MAX_BYTES = 1000000;
const BS_MAX_TEXT = 300;

async function bsSession() {
  const r = await secrets.send(new GetSecretValueCommand({ SecretId: BS_SECRET }));
  const k = JSON.parse(r.SecretString || '{}');
  if (!k.handle || !k.appPassword) throw new Error('Bluesky secret needs handle and appPassword');
  const res = await fetch(`${BS_ENTRY}/xrpc/com.atproto.server.createSession`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: k.handle, password: k.appPassword }) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Bluesky sign-in failed (${res.status}): ${j.message || j.error || ''}`);
  const pds = (j.didDoc?.service || []).find(s => s.id === '#atproto_pds')?.serviceEndpoint || BS_ENTRY;
  return { did: j.did, handle: j.handle || k.handle, jwt: j.accessJwt, pds };
}

// Text within 300 characters (less `reserve` for the link line): drop hashtags from the end first, then cut.
function bsText(caption, reserve = 0) {
  let t = String(caption || '').trim();
  const max = BS_MAX_TEXT - reserve;
  const len = s => [...s].length;
  while (len(t) > max && /\s#[^\s#]+\s*$/.test(t)) t = t.replace(/\s*#[^\s#]+\s*$/, '');
  if (len(t) > max) t = [...t].slice(0, max - 1).join('').trimEnd() + '…';
  return t;
}
// Link line under the caption (David's pick "A", Dec 8 2026: photo post with the link in the text). Tagged so
// Google Analytics credits the visit to Bluesky and, through utm_content, to the post's painting.
const BS_UTM = 'utm_source=bluesky&utm_medium=social';
const bsSlug = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const bsLinkFor = (p) => p ? { text: `davidnicholsonart.com/prints/${bsSlug(p.title)}`, url: `https://davidnicholsonart.com/gallery.html?view=${encodeURIComponent(p.id)}&${BS_UTM}&utm_content=${encodeURIComponent(p.id)}` }
  : { text: 'davidnicholsonart.com', url: `https://davidnicholsonart.com/?${BS_UTM}&utm_content=new-work` };
function bsFacets(text) {
  const enc = new TextEncoder(), out = [];
  for (const m of text.matchAll(/(^|\s)#([^\s#.,!?;:]+)/g)) {
    const start = enc.encode(text.slice(0, m.index + m[1].length)).length;
    out.push({ index: { byteStart: start, byteEnd: start + enc.encode('#' + m[2]).length }, features: [{ $type: 'app.bsky.richtext.facet#tag', tag: m[2] }] });
  }
  return out;
}
// Width and height from a JPEG's start-of-frame marker (no image library in the Lambda).
function jpegSize(b) {
  if (!(b[0] === 0xFF && b[1] === 0xD8)) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xFF) { i++; continue; }
    const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { height: (b[i + 5] << 8) | b[i + 6], width: (b[i + 7] << 8) | b[i + 8] };
    i += 2 + len;
  }
  return null;
}

// images: [{ urls: [candidate, fallback...], alt }]; link: { text, url } shown as the last line, or null
async function bsPublish(images, caption, link = null) {
  const s = await bsSession();
  const auth = { Authorization: `Bearer ${s.jwt}` };
  const embedImages = [];
  for (const im of images.slice(0, 4)) {
    let bytes = null, type = 'image/jpeg', tooBig = false;
    for (const u of im.urls.filter(Boolean)) {
      const r = await fetch(u).catch(() => null);
      if (!r?.ok) continue;
      const buf = new Uint8Array(await r.arrayBuffer());
      if (buf.length > BS_MAX_BYTES) { tooBig = true; continue; }
      bytes = buf; type = r.headers.get('content-type') || type; break;
    }
    if (!bytes) throw new Error(tooBig ? 'image over Bluesky\'s 1 MB limit (the next deploy makes a smaller copy)' : 'image could not be fetched');
    const up = await fetch(`${s.pds}/xrpc/com.atproto.repo.uploadBlob`, { method: 'POST', headers: { ...auth, 'Content-Type': type }, body: bytes });
    const uj = await up.json().catch(() => ({}));
    if (!up.ok) throw new Error(`Bluesky image upload failed (${up.status}): ${uj.message || ''}`);
    const dim = jpegSize(bytes);
    embedImages.push({ alt: String(im.alt || '').slice(0, 2000), image: uj.blob, ...(dim ? { aspectRatio: dim } : {}) });
  }
  const body = bsText(caption, link ? [...link.text].length + 2 : 0);
  const text = link ? `${body}\n\n${link.text}` : body;
  const facets = bsFacets(body);
  if (link) {
    const start = new TextEncoder().encode(body + '\n\n').length;
    facets.push({ index: { byteStart: start, byteEnd: start + new TextEncoder().encode(link.text).length }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: link.url }] });
  }
  const record = { $type: 'app.bsky.feed.post', text, facets, langs: ['en'], createdAt: new Date().toISOString(),
    ...(embedImages.length ? { embed: { $type: 'app.bsky.embed.images', images: embedImages } } : {}) };
  const cr = await fetch(`${s.pds}/xrpc/com.atproto.repo.createRecord`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ repo: s.did, collection: 'app.bsky.feed.post', record }) });
  const cj = await cr.json().catch(() => ({}));
  if (!cr.ok) throw new Error(`Bluesky post failed (${cr.status}): ${cj.message || ''}`);
  const rkey = String(cj.uri || '').split('/').pop();
  return { id: cj.uri, permalink: `https://bsky.app/profile/${s.handle}/post/${rkey}` };
}
// Same name tools/site/bsky-images.mjs gives the copy: changes when the Square image changes.
const bsCopyUrl = (p) => `https://davidnicholsonart.com/bsky/${p.id}-${createHash('sha1').update(String(p.rawImg)).digest('hex').slice(0, 10)}.jpg`;

// bs: { images: [{ urls, alt }] } for Bluesky, or { skip: reason }, or null when not sent.
async function xpPublish(items, tok, kind, urls, caption, igFn, bs = null) {
  const thRow = items.find(i => i.id === 'threads');
  let thPrep = null;
  if (thRow?.accessToken) {
    thPrep = (async () => { const row = await thToken(thRow); return { row, id: await thPrepare(row, kind, urls, caption) }; })();
    thPrep.catch(() => {}); // handled below; Instagram never waits on it
  }
  const r = await igFn();
  const fbP = fbPage(tok);
  const [fb, th, bsk] = await Promise.all([
    fbP ? fbPublish(fbP, kind, urls, caption).catch(e => ({ error: e.message })) : null,
    thPrep ? thPrep.then(p => thPublish(p.row, p.id)).catch(e => ({ error: e.message })) : null,
    bs?.images ? bsPublish(bs.images, caption, bs.link || null).catch(e => ({ error: e.message })) : (bs?.skip ? { skipped: bs.skip } : null),
  ]);
  if (fb?.error) console.error('Facebook:', fb.error);
  if (th?.error) console.error('Threads:', th.error);
  if (bsk?.error) console.error('Bluesky:', bsk.error);
  return { ...r, fb, th, bs: bsk };
}

// Scheduled run: post one item. Returns what happened (also logged).
async function igPostNext({ force = false } = {}) {
  xpDeadline.at = Date.now() + 105 * 1000;
  const items = await igScan();
  const tok = items.find(i => i.id === 'tokens');
  if (!tok?.accessToken || !tok.igUserId) return { skipped: 'not connected' };
  const posts = items.filter(i => i.id.startsWith('post_') && !i.error);
  const last = posts.reduce((m, p) => Math.max(m, Date.parse(p.postedAt) || 0), 0);
  if (!force && Date.now() - last < IG_MIN_GAP_MS) return { skipped: 'posted recently' };
  const now = new Date().toISOString();
  const log = (rec) => igPut({ id: `post_${Date.now()}_${b64url(randomBytes(3))}`, postedAt: now, ...rec });

  const queue = items.filter(i => i.id.startsWith('q_')).sort((a, b) => a.id.localeCompare(b.id));
  if (queue.length) {
    const q = queue[0];
    const caption = igUploadCaption(q.caption, items.filter(i => i.id.startsWith('post_') && i.source === 'upload' && !i.error).length);
    try {
      const r = await xpPublish(items, tok, q.kind || 'image', q.urls || [q.url], caption, () => q.kind === 'video'
        ? igPublishVideo(tok.accessToken, tok.igUserId, q.url, caption)
        : igPublish(tok.accessToken, tok.igUserId, q.urls || [q.url], caption),
        q.kind === 'video' ? { skip: 'videos are not sent to Bluesky' } : { images: (q.urls || [q.url]).map(u => ({ urls: [u], alt: '' })), link: bsLinkFor(null) });
      await log({ source: 'upload', kind: q.kind || 'image', imgUrl: q.url, urls: q.urls || [q.url], count: (q.urls || [q.url]).length, caption, ...r });
      await igDel(q.id);
      return { posted: 'upload', id: q.id, ...r };
    } catch (e) {
      const attempts = (q.attempts || 0) + 1;
      if (attempts >= IG_MAX_ATTEMPTS) {
        await log({ source: 'upload', imgUrl: q.url, caption, error: e.message });
        await igDel(q.id);
      } else {
        await igPut({ ...q, attempts, lastError: e.message });
      }
      return { failed: 'upload', id: q.id, attempts, error: e.message };
    }
  }

  // Catalog fallback: never-posted paintings first, then the longest since posted; random within the same rank.
  // Sold originals are skipped (David, Dec 8 2026), by the originals page's rule: Square "Original Available" off,
  // not at a gallery, with dimensions.
  const [allProducts, isAtGallery] = await Promise.all([buildProductList(), loadAtGalleryMatcher()]);
  const products = allProducts.filter(p => p.rawImg && !(!p.originalAvail && p.width && p.height && !isAtGallery(p.id, p.title)));
  const lastBy = {};
  for (const p of items.filter(i => i.id.startsWith('post_') && i.squareId)) {
    const t = Date.parse(p.postedAt) || 0;
    if (!p.error || p.skip) lastBy[p.squareId] = Math.max(lastBy[p.squareId] || 0, t);
  }
  const cutoff = Date.now() - IG_REPEAT_DAYS * 86400000;
  const pool = products.filter(p => (lastBy[p.id] || 0) < cutoff)
    .map(p => ({ p, rank: lastBy[p.id] || 0, r: Math.random() }))
    .sort((a, b) => a.rank - b.rank || a.r - b.r).map(x => x.p);
  // Catalog posts alternate: after an image, the painting's video as a Reel (an image if the video fails).
  const lastCat = items.filter(i => i.id.startsWith('post_') && i.source === 'catalog' && !i.error).sort((a, b) => b.id.localeCompare(a.id))[0];
  const wantVideo = !!lastCat && (lastCat.kind || 'image') === 'image';
  let lastErr = null;
  for (const p of pool.slice(0, IG_MAX_ATTEMPTS)) {
    const caption = igCatalogCaption(p, items.find(i => i.id === `tags_${p.id}`)?.tags || IG_TAGS[p.id]);
    const bsImg = { images: [{ urls: [bsCopyUrl(p), p.rawImg], alt: p.alt || p.title }], link: bsLinkFor(p) }; // a video day sends the still to Bluesky
    try {
      let r, kind = 'image';
      if (wantVideo) {
        try { r = await xpPublish(items, tok, 'video', [igVideoUrl(p)], caption, () => igPublishVideo(tok.accessToken, tok.igUserId, igVideoUrl(p), caption), bsImg); kind = 'video'; }
        catch (ve) { console.error('Instagram catalog video failed, posting the image:', ve.message); }
      }
      if (!r) r = await xpPublish(items, tok, 'image', [p.rawImg], caption, () => igPublish(tok.accessToken, tok.igUserId, p.rawImg, caption), bsImg);
      await log({ source: 'catalog', kind, squareId: p.id, title: p.title, imgUrl: p.img || p.rawImg, rawImg: p.rawImg,
        urls: [kind === 'video' ? igVideoUrl(p) : p.rawImg], caption, ...r });
      return { posted: 'catalog', kind, squareId: p.id, title: p.title, ...r };
    } catch (e) {
      // e.g. a painting outside Instagram's 4:5 to 1.91:1 shape; skipped for IG_REPEAT_DAYS, then tried again
      await log({ source: 'catalog', squareId: p.id, title: p.title, imgUrl: p.img || p.rawImg, caption, error: e.message, skip: true });
      lastErr = e.message;
    }
  }
  return { failed: 'catalog', tried: Math.min(pool.length, IG_MAX_ATTEMPTS), error: lastErr };
}

// Admin "Retry" (Dec 11 2026): resends one logged post to one site whose cross-post failed (fb, th or bs), using the
// caption and media the log kept. Instagram is never touched. Shares the Post now lock, so a double tap can't post twice.
async function xpRetry(id, to, cors) {
  if (!['fb', 'th', 'bs'].includes(to)) return err('Unknown site', 400, cors);
  const rec = id.startsWith('post_') ? await igGet(id) : null;
  if (!rec) return err('Not found', 404, cors);
  if (!rec[to]?.error) return err('That site did not fail on this post', 409, cors);
  const kind = rec.kind || 'image';
  const urls = rec.urls || (rec.count > 1 ? null : [rec.source === 'catalog' ? (rec.rawImg || rec.imgUrl) : rec.imgUrl]);
  if (!urls) return err('This post was logged before retries were possible; its other photos are not recorded', 409, cors);
  const now = Date.now();
  try {
    await dynamo.send(new PutCommand({ TableName: IG_TABLE, Item: { id: 'postlock', startedAt: now },
      ConditionExpression: 'attribute_not_exists(id) OR startedAt < :cut', ExpressionAttributeValues: { ':cut': now - IG_LOCK_MS } }));
  } catch (e) {
    if (e.name === 'ConditionalCheckFailedException') return err('A post is already in progress', 409, cors);
    throw e;
  }
  xpDeadline.at = Date.now() + 105 * 1000;
  let res;
  try {
    const items = await igScan();
    if (to === 'th') {
      const thRow = items.find(i => i.id === 'threads');
      if (!thRow?.accessToken) throw new Error('Threads is not connected');
      const row = await thToken(thRow);
      res = await thPublish(row, await thPrepare(row, kind, urls, rec.caption));
    } else if (to === 'fb') {
      const fbP = fbPage(items.find(i => i.id === 'tokens'));
      if (!fbP) throw new Error('Facebook is not connected');
      res = await fbPublish(fbP, kind, urls, rec.caption);
    } else {
      // Bluesky gets photos only; a catalog video day sends the painting's still, as the scheduled run does
      const p = rec.squareId ? { id: rec.squareId, title: rec.title, rawImg: rec.rawImg || (kind === 'image' ? urls[0] : null) } : null;
      if (kind === 'video' && !p?.rawImg) throw new Error('videos are not sent to Bluesky');
      const images = p ? [{ urls: [bsCopyUrl(p), p.rawImg], alt: p.title || '' }] : urls.map(u => ({ urls: [u], alt: '' }));
      res = await bsPublish(images, rec.caption, bsLinkFor(p));
    }
  } catch (e) { res = { error: e.message }; }
  finally { await igDel('postlock').catch(() => {}); }
  await igPut({ ...rec, [to]: res });
  console.log('Cross-post retry:', id, to, JSON.stringify(res));
  return ok({ id, to, result: res }, cors);
}

// A scheduled post that didn't go out emails David (Dec 4 2026: Meta dropped the connection without warning).
async function igFailureEmail(r) {
  if (r?.posted && NOTIFY_EMAIL) {
    const bad = [['Facebook', r.fb], ['Threads', r.th], ['Bluesky', r.bs]].filter(([, x]) => x?.error);
    if (bad.length) {
      const body = ['The post went out on Instagram, but not on ' + bad.map(([n]) => n).join(' or ') + '.', '',
        ...bad.map(([n, x]) => `${n} said: ${x.error}`), '',
        'To resend it: davidnicholsonart.com/admin.html, Social tab, Retry under the post. If it says access is blocked, the token is invalid, or the connection expired, reconnect there first.'].join('\n');
      try { await sendEmail({ to: NOTIFY_EMAIL, subject: `${bad.map(([n]) => n).join(' and ')} post failed`, body }); } catch (e) { console.error('Cross-post failure email:', e.message); }
    }
  }
  if (!r || !(r.failed || r.skipped === 'not connected') || !NOTIFY_EMAIL) return;
  const what = r.skipped === 'not connected' ? 'Instagram is not connected, so nothing was posted.'
    : r.failed === 'upload' ? `Your uploaded post failed (attempt ${r.attempts}); it will be tried again at the next scheduled time.`
    : 'Today\'s Instagram post did not go out.';
  const body = [what, '', r.error ? `Meta said: ${r.error}` : '', '',
    'If Meta says access is blocked or the token is invalid, reconnect: davidnicholsonart.com/admin.html, Social tab, Connect.'].filter((l, i, a) => l || a[i - 1]).join('\n');
  try { await sendEmail({ to: NOTIFY_EMAIL, subject: 'Instagram post failed', body }); } catch (e) { console.error('Instagram failure email:', e.message); }
}

// ── Router ──
export const handler = async (event) => {
  // EventBridge scheduled trigger → generate this month's recurring expenses
  if (event && event.task === 'recurring') {
    const created = await generateAllRecurring();
    console.log('Recurring generated:', created.length);
    let jillCreated = 0;
    try { jillCreated = (await generateAllRecurring(JILL_TABLE)).length; } catch (e) { console.error('Jill recurring failed:', e.message); }
    console.log('Jill recurring generated:', jillCreated);
    let seanCreated = 0;
    try { seanCreated = (await generateAllRecurring(SEAN_TABLE)).length; } catch (e) { console.error('Sean recurring failed:', e.message); }
    console.log('Sean recurring generated:', seanCreated);
    let online = 0;
    try { online = await syncOnlineOrders(); } catch (e) { console.error('Online order sync failed:', e.message); }
    let etsy = 0;
    try { etsy = await syncEtsyOrders(); } catch (e) {
      console.error('Etsy order sync failed:', e.message);
      // Each Etsy call refreshes the connection, and this monthly run keeps it inside Etsy's 90-day limit; the `tokens`
      // row's updatedAt is the last refresh. If the call fails, tell David now rather than finding out in 90 days (Dec 6 2026).
      if (/not connected|token request failed/i.test(e.message || '')) {
        try { await sendEmail({ to: NOTIFY_EMAIL, subject: 'Etsy connection needs reconnecting', body: `The monthly Etsy sync failed: ${e.message}\n\nReconnect Etsy from admin (steps in CHANGELOG, Nov 29 2026).` }); } catch (m) { console.error('Etsy alert email failed:', m.message); }
      }
    }
    return { generated: created.length, jillGenerated: jillCreated, seanGenerated: seanCreated, onlineLogged: online, etsyLogged: etsy };
  }
  // EventBridge Scheduler `search_daily` → submit sitemap.xml to Search Console and check index status (Dec 7 2026)
  if (event && event.task === 'search') return await gscDaily();
  // EventBridge Scheduler (twice a week) → post one Instagram item
  if (event && event.task === 'instagram-check') return await igCheck();
  if (event && event.task === 'instagram') {
    let r;
    try { r = await igPostNext({ force: event.force === true }); } // force: a manual test run from the Lambda console skips the 12 h guard
    catch (e) { r = { failed: 'run', error: e.message }; }
    console.log('Instagram:', JSON.stringify(r));
    await igFailureEmail(r);
    return r;
  }
  const method = event.requestContext?.http?.method || event.httpMethod || 'GET';
  const path   = event.requestContext?.http?.path   || event.path       || '/';
  console.log('Request:', method, path);
  const cors = corsHeaders(event);
  if (method === 'OPTIONS') return { statusCode: 200, headers: cors, body: '' };

  try {
    // Public routes
    if (method === 'GET'  && path === '/products')                        return await getProducts();
    if (method === 'GET'  && path === '/originals')                       return await getOriginals();
    if (method === 'GET'  && path === '/booth-layout')                    return await getBoothLayout(event.queryStringParameters?.id);
    if (method === 'PUT'  && path === '/booth-layout')                    return await putBoothLayout(JSON.parse(event.body || '{}'));
    if (method === 'DELETE' && path === '/booth-layout')                 return await deleteBoothLayout(event.queryStringParameters?.id);
    if (method === 'GET'  && path === '/booth-layouts')                  return await listBoothLayouts();
    if (method === 'GET'  && (path === '/feed' || path === '/feed.xml'))  return await getFeed();
    if (method === 'GET'  && path === '/cart')                            return await cartRedirect(event.queryStringParameters);
    if (method === 'GET'  && path === '/hero')                            return await getHero();
    if (method === 'GET'  && path.startsWith('/image'))                   return await proxyImage(event.queryStringParameters?.id);
    if (method === 'POST' && path === '/send-link')                       return await sendLink(JSON.parse(event.body || '{}'));
    if (method === 'POST' && path === '/guestbook')                       return await guestbook(JSON.parse(event.body || '{}'));
    if (method === 'POST' && path === '/checkout')                        return await checkout(JSON.parse(event.body || '{}'));
    if (method === 'POST' && path === '/quote')                           return await quote(JSON.parse(event.body || '{}'));

    // Register (register.html) — public; must come before the auth-gated /admin block.
    // Lives under /admin/ so it rides the existing CloudFront /admin/* behavior.
    if (method === 'GET'  && path === '/admin/register/catalog')  return await registerCatalog(cors);
    if (method === 'POST' && path === '/admin/register/complete') return await registerComplete(JSON.parse(event.body || '{}'), cors);
    if (method === 'GET'  && path === '/admin/register/status')   return await registerStatus(event.queryStringParameters?.cart, cors);

    // Etsy connect (one time) — public, but inert without an unexpired pending row in dna-etsy; see etsyStart.
    // Lives under /admin/ so it rides the existing CloudFront /admin/* behavior.
    if (method === 'GET'  && path === '/admin/etsy/start')    return await etsyStart(event.queryStringParameters || {});
    if (method === 'GET'  && path === '/admin/etsy/task')     return await etsyTask(event.queryStringParameters || {});
    if (method === 'GET'  && path === '/admin/etsy/callback') return await etsyCallback(event.queryStringParameters || {}).catch((e) => { console.error('Etsy callback:', e); return etsyPage(502, 'Etsy did not connect', [e.message || 'Unknown error']); });

    // Instagram connect return — public, but inert without an unexpired pending row in dna-instagram; see igCallback.
    if (method === 'GET'  && path === '/admin/threads/callback') return await thCallback(event.queryStringParameters || {}).catch((e) => { console.error('Threads callback:', e); return igPage(502, 'Threads did not connect', [e.message || 'Unknown error']); });
    if (method === 'GET'  && path === '/admin/google/callback') return await gCallback(event.queryStringParameters || {}).catch((e) => { console.error('Google callback:', e); return gPage(502, 'Google did not connect', [e.message || 'Unknown error']); });
    if (method === 'GET'  && path === '/admin/instagram/callback') return await igCallback(event.queryStringParameters || {}).catch((e) => { console.error('Instagram callback:', e); return igPage(502, 'Instagram did not connect', [e.message || 'Unknown error']); });

    // Jill Nicholson expenses (expenses-jill-nicholson.html) — own password/token/table; must come before
    // the /admin gate. Lives under /admin/ so it rides the existing CloudFront /admin/* behavior.
    if (path.startsWith('/admin/jill/')) return await jillRoute(method, path, event, cors);
    if (path.startsWith('/admin/sean/')) return await seanRoute(method, path, event, cors);

    // Admin password verification — public (no token); must come before the auth-gated /admin block
    if (method === 'POST' && path === '/admin/verify-password') return await adminVerifyPassword(JSON.parse(event.body || '{}'), cors);

    // Admin routes
    if (path.startsWith('/admin')) {
      if (!checkAdminAuth(event)) return err('Unauthorized', 401, cors);

      const b = () => JSON.parse(event.body || '{}');

      // Config
      if (method === 'GET' && path === '/admin/config')  return await adminGetConfig(cors);
      if (method === 'PUT' && path === '/admin/config')  return await adminUpdateConfig(b(), cors);
      if (method === 'PUT' && path === '/admin/online-seen') return await adminSetOnlineSeen(b(), cors);
      if (method === 'GET' && path === '/admin/print-prices') return await adminGetPrintPrices(cors);
      if (method === 'PUT' && path === '/admin/print-prices') return await adminSetPrintPrice(b(), cors);

      // Paintings
      if (method === 'GET'  && path === '/admin/paintings') return await adminGetPaintings(cors);
      if (method === 'POST' && path === '/admin/paintings') return await adminAddPainting(b(), cors);

      const paintingMatch = path.match(/^\/admin\/paintings\/([^/]+)$/);
      if (paintingMatch) {
        const paintingId = paintingMatch[1];
        if (method === 'PUT')    return await adminUpdatePainting(paintingId, b(), cors);
        if (method === 'DELETE') return await adminDeletePainting(paintingId, cors);
      }

      // Price Lists
      if (method === 'GET'  && path === '/admin/price-lists') return await adminGetPriceLists(cors);
      if (method === 'POST' && path === '/admin/price-lists') return await adminAddPriceList(b(), cors);

      const priceListApplyMatch = path.match(/^\/admin\/price-lists\/([^/]+)\/apply$/);
      if (priceListApplyMatch && method === 'POST') return await adminApplyPriceList(priceListApplyMatch[1], cors);

      const priceListMatch = path.match(/^\/admin\/price-lists\/([^/]+)$/);
      if (priceListMatch) {
        const plId = priceListMatch[1];
        if (method === 'PUT')    return await adminUpdatePriceList(plId, b(), cors);
        if (method === 'DELETE') return await adminDeletePriceList(plId, cors);
      }

      const salesListMatch = path.match(/^\/admin\/paintings\/([^/]+)\/sales$/);
      if (salesListMatch && method === 'POST') {
        return await adminAddSale(salesListMatch[1], b(), cors);
      }

      const saleMatch = path.match(/^\/admin\/paintings\/([^/]+)\/sales\/([^/]+)$/);
      if (saleMatch) {
        const [, paintingId, saleId] = saleMatch;
        if (method === 'PUT')    return await adminUpdateSale(paintingId, saleId, b(), cors);
        if (method === 'DELETE') return await adminDeleteSale(saleId, cors);
      }

      // Expenses
      if (method === 'GET'  && path === '/admin/expenses') return await adminGetExpenses(cors);
      if (method === 'POST' && path === '/admin/expenses') return await adminAddExpense(b(), cors);
      if (method === 'POST' && path === '/admin/expenses/receipt-url') return await adminReceiptUploadUrl(b(), cors);

      const expenseMatch = path.match(/^\/admin\/expenses\/([^/]+)$/);
      if (expenseMatch) {
        const expId = expenseMatch[1];
        if (method === 'PUT')    return await adminUpdateExpense(expId, b(), cors);
        if (method === 'DELETE') return await adminDeleteExpense(expId, cors);
      }

      // Recurring expenses
      if (method === 'GET'  && path === '/admin/recurring')      return await adminGetExpenses(cors); // recurring is in the expenses payload
      if (method === 'POST' && path === '/admin/recurring')      return await adminAddRecurring(b(), cors);
      if (method === 'POST' && path === '/admin/recurring/run')      return await adminRunRecurring(cors);

      const recurringMatch = path.match(/^\/admin\/recurring\/([^/]+)$/);
      if (recurringMatch && recurringMatch[1] !== 'run') {
        const rid = recurringMatch[1];
        if (method === 'PUT')    return await adminUpdateRecurring(rid, b(), cors);
        if (method === 'DELETE') return await adminDeleteRecurring(rid, cors);
      }

      // Mileage
      if (method === 'POST' && path === '/admin/mileage') return await adminAddMileage(b(), cors);

      const mileageMatch = path.match(/^\/admin\/mileage\/([^/]+)$/);
      if (mileageMatch) {
        const mileId = mileageMatch[1];
        if (method === 'PUT')    return await adminUpdateMileage(mileId, b(), cors);
        if (method === 'DELETE') return await adminDeleteMileage(mileId, cors);
      }

      // Gallery Stock
      if (method === 'GET'  && path === '/admin/gallery-stock') return await adminGetGalleryStock(cors);
      if (method === 'PUT'  && path === '/admin/gallery-stock') return await adminPutGalleryStock(b(), cors);

      const galleryStockMatch = path.match(/^\/admin\/gallery-stock\/(.+)$/);
      if (galleryStockMatch && method === 'DELETE') return await adminDeleteGalleryStock(decodeURIComponent(galleryStockMatch[1]), cors);

      // Instagram
      if (method === 'GET'  && path === '/admin/instagram')            return await igAdminGet(cors);
      if (method === 'POST' && path === '/admin/instagram/connect')    return await igConnect(cors);
      if (method === 'POST' && path === '/admin/threads/connect')      return await thConnect(cors);
      if (method === 'POST' && path === '/admin/instagram/upload-url') return await igUploadUrl(b(), cors);
      if (method === 'POST' && path === '/admin/instagram/queue')      return await igQueueAdd(b(), cors);
      if (method === 'POST' && path === '/admin/instagram/post-now')   return await igPostNow(cors);
      const xpRetryMatch = path.match(/^\/admin\/instagram\/retry\/([^/]+)$/);
      if (xpRetryMatch && method === 'POST') return await xpRetry(decodeURIComponent(xpRetryMatch[1]), String(b()?.to || ''), cors);
      const igQueueMatch = path.match(/^\/admin\/instagram\/queue\/([^/]+)$/);
      if (igQueueMatch) {
        if (method === 'PUT')    return await igQueueUpdate(igQueueMatch[1], b(), cors);
        if (method === 'DELETE') return await igQueueDelete(igQueueMatch[1], cors);
      }

      // Meta ads
      if (method === 'GET'  && path === '/admin/ads') return await adsAdminGet(cors);
      if (method === 'POST' && path === '/admin/google/connect') return await gConnect(cors);
      if (method === 'GET'  && path === '/admin/traffic') return await trafficReport(event.queryStringParameters || {}, cors);
      if (method === 'GET'  && path === '/admin/search') return await searchReport(event.queryStringParameters || {}, cors);
      if (method === 'GET'  && path === '/admin/social') return await socialReport(event.queryStringParameters || {}, cors);
      if (method === 'POST' && path === '/admin/search/run') return ok(await gscDaily(), cors);
      if (method === 'POST' && path === '/admin/ads/new') return await adsNew(b(), cors);
      if (method === 'GET'  && path === '/admin/ads/google/prints') return await googlePrints(event.queryStringParameters || {}, cors);
      if (method === 'POST' && path === '/admin/ads/google/print') return await googlePrintSwitch(b(), cors);
      if (method === 'POST' && path === '/admin/ads/google/prints-setup') return await googlePrintsSetup(b(), cors);
      const gbMatch = path.match(/^\/admin\/ads\/google\/(\d+)\/budget$/);
      if (gbMatch && method === 'POST') return await googleBudget(gbMatch[1], b(), cors);
      const acMatch = path.match(/^\/admin\/ads\/(ad_[A-Za-z0-9_-]+)\/cards$/);
      if (acMatch && method === 'GET') return await adsCards(acMatch[1], cors);
      const gcMatch = path.match(/^\/admin\/ads\/google\/(\d+)\/(pause|resume)$/);
      if (gcMatch && method === 'POST') return await googleSetStatus(gcMatch[1], gcMatch[2] === 'pause' ? 'PAUSED' : 'ENABLED', cors);
      const adMatch = path.match(/^\/admin\/ads\/(ad_[A-Za-z0-9_-]+)(?:\/(launch|pause|resume))?$/);
      if (adMatch) {
        const [, adId, act] = adMatch;
        if (method === 'PUT'    && !act) return await adsEdit(adId, b(), cors);
        if (method === 'DELETE' && !act) return await adsDiscard(adId, cors);
        if (method === 'POST'   && act === 'launch') return await adsLaunch(adId, cors);
        if (method === 'POST'   && act === 'pause')  return await adsSetStatus(adId, 'PAUSED', cors);
        if (method === 'POST'   && act === 'resume') return await adsSetStatus(adId, 'ACTIVE', cors);
      }

      // Checklists
      if (method === 'GET'  && path === '/admin/checklists') return await adminGetChecklists(cors);
      if (method === 'POST' && path === '/admin/checklists') return await adminAddChecklist(b(), cors);

      const checklistMatch = path.match(/^\/admin\/checklists\/([^/]+)$/);
      if (checklistMatch) {
        const clId = checklistMatch[1];
        if (method === 'PUT')    return await adminUpdateChecklist(clId, b(), cors);
        if (method === 'DELETE') return await adminDeleteChecklist(clId, cors);
      }

      return err('Not found', 404, cors);
    }

    return { statusCode: 404, headers: CORS, body: JSON.stringify({ error: 'Not found' }) };
  } catch (e) {
    console.error(e);
    return err(e.message || 'Internal error');
  }
};
