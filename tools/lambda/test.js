#!/usr/bin/env node
// Lambda route tests — run `node tools/lambda/test.js` (check.js runs it too). No network, no AWS,
// no SDK: hooks.mjs swaps every @aws-sdk import for tools/lambda/aws-stubs.mjs and https.request
// is replaced with a fake Square. The real index.mjs handler is called with API Gateway v2 events.
//
// Invariants (Kiosk-Project-Summary.md → Pending → Lambda route tests):
//   1. no token → 401 on every /admin/* route, and nothing is read or written
//   2. JILL_TOKEN is rejected on every /admin/* route; ADMIN_TOKEN is rejected on every /admin/jill/* route
//   2b. SEAN_TOKEN works only on /admin/sean/*; ADMIN_TOKEN and JILL_TOKEN are rejected there; Sean's data lands only in sean-expenses
//   3. online checkout (/checkout and /cart) sends exactly SQUARE_LOC and never the Missouri location
//   4. a gallery print sale decrements dna-gallery-stock, never dna-paintings (a fair sale does the reverse)
'use strict';
const path = require('path');
const fs = require('fs');
const https = require('https');
const { register } = require('node:module');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..', '..');
const MISSOURI = 'LHXVQB0QCW9R1';
const ENV = {
  ADMIN_TOKEN: 'admin-token-test', JILL_TOKEN: 'jill-token-test', PASSWORD: 'admin-pin', JILL_PASSWORD: 'jill-pin-test',
  SEAN_TOKEN: 'sean-token-test', SEAN_PASSWORD: 'sean-pin-test',
  SQUARE_TOKEN: 'sq-test', SQUARE_LOC: 'TESTLOC00000', SES_FROM: 'test@example.invalid', NOTIFY_EMAIL: 'test@example.invalid',
  API_URL: 'https://davidnicholsonart.com',
};
Object.assign(process.env, ENV);

// Variations the fake catalog knows (batch-retrieve), for shipping and /quote
const SQ_VARIATIONS = {
  VSM: { name: '5 x 7 Matted to 8 x 10', price_money: { amount: 2500, currency: 'USD' } },
  VLG: { name: '9 x 12 Matted to 12 x 16', price_money: { amount: 4000, currency: 'USD' } },
};
// ── fake Square: records every request, answers with a payment link ──
const square = [];
https.request = (opts, cb) => {
  const rec = { method: opts.method, path: opts.path, body: '' };
  square.push(rec);
  return {
    on() {},
    write(d) { rec.body += d; },
    end() {
      const res = { statusCode: 200, headers: {}, _h: {}, on(ev, fn) { this._h[ev] = fn; } };
      cb(res);
      const reply = opts.path === '/v2/catalog/batch-retrieve'
        ? JSON.stringify({ objects: (JSON.parse(rec.body || '{}').object_ids || []).filter((id) => SQ_VARIATIONS[id]).map((id) => ({ type: 'ITEM_VARIATION', id, item_variation_data: SQ_VARIATIONS[id] })) })
        : JSON.stringify({ payment_link: { url: 'https://square.link/u/test' }, related_resources: { orders: [{ id: 'ord1', location_id: opts.method === 'POST' ? JSON.parse(rec.body || '{}').order?.location_id : undefined }] } });
      setImmediate(() => { res._h.data?.(reply); res._h.end?.(); });
    },
  };
};

// ── silence the handler's logging unless asked ──
const VERBOSE = process.argv.includes('-v');
if (!VERBOSE) { console.log = () => {}; console.error = () => {}; console.warn = () => {}; }
const out = (s) => process.stdout.write(s + '\n');

const failures = [];
let passes = 0;
function check(cond, msg) { if (cond) passes++; else failures.push(msg); }

const event = (method, p, { token, body, query } = {}) => ({
  requestContext: { http: { method, path: p } },
  headers: token ? { 'x-admin-token': token } : {},
  queryStringParameters: query,
  body: body === undefined ? undefined : JSON.stringify(body),
});

// Every route pattern in the auth-gated /admin block of index.mjs (one concrete path per pattern).
const ADMIN_ROUTES = [
  ['GET', '/admin/config'], ['PUT', '/admin/config'], ['GET', '/admin/print-prices'], ['PUT', '/admin/print-prices'],
  ['GET', '/admin/paintings'], ['POST', '/admin/paintings'], ['PUT', '/admin/paintings/p1'], ['DELETE', '/admin/paintings/p1'],
  ['GET', '/admin/price-lists'], ['POST', '/admin/price-lists'], ['POST', '/admin/price-lists/pl1/apply'],
  ['PUT', '/admin/price-lists/pl1'], ['DELETE', '/admin/price-lists/pl1'],
  ['POST', '/admin/paintings/p1/sales'], ['PUT', '/admin/paintings/p1/sales/s1'], ['DELETE', '/admin/paintings/p1/sales/s1'],
  ['GET', '/admin/expenses'], ['POST', '/admin/expenses'], ['POST', '/admin/expenses/receipt-url'],
  ['PUT', '/admin/expenses/e1'], ['DELETE', '/admin/expenses/e1'],
  ['GET', '/admin/recurring'], ['POST', '/admin/recurring'], ['POST', '/admin/recurring/run'],
  ['PUT', '/admin/recurring/r1'], ['DELETE', '/admin/recurring/r1'],
  ['POST', '/admin/mileage'], ['PUT', '/admin/mileage/m1'], ['DELETE', '/admin/mileage/m1'],
  ['GET', '/admin/gallery-stock'], ['PUT', '/admin/gallery-stock'], ['DELETE', '/admin/gallery-stock/p1__Phoenix_Gallery'],
  ['GET', '/admin/checklists'], ['POST', '/admin/checklists'], ['PUT', '/admin/checklists/c1'], ['DELETE', '/admin/checklists/c1'],
  ['GET', '/admin/ads'], ['PUT', '/admin/ads/ad_1'], ['DELETE', '/admin/ads/ad_1'],
  ['POST', '/admin/google/connect'], ['GET', '/admin/traffic'], ['GET', '/admin/search'], ['GET', '/admin/social'], ['POST', '/admin/ads/new'], ['GET', '/admin/ads/google/prints'], ['POST', '/admin/ads/google/print'], ['POST', '/admin/ads/google/prints-setup'], ['POST', '/admin/ads/google/1/budget'], ['GET', '/admin/ads/ad_x/cards'], ['POST', '/admin/search/run'], ['POST', '/admin/ads/google/123/pause'], ['POST', '/admin/ads/google/123/resume'],
  ['POST', '/admin/ads/ad_1/launch'], ['POST', '/admin/ads/ad_1/pause'], ['POST', '/admin/ads/ad_1/resume'],
  ['GET', '/admin/nothing-here'],
];
// Every token-gated route in jillRoute (verify-password is public and is tested separately).
const JILL_ROUTES = [
  ['GET', '/admin/jill/data'], ['PUT', '/admin/jill/config'], ['POST', '/admin/jill/import'], ['PUT', '/admin/jill/password'],
  ['POST', '/admin/jill/expenses/receipt-url'], ['POST', '/admin/jill/recurring/run'],
  ['POST', '/admin/jill/expenses'], ['PUT', '/admin/jill/expenses/e1'], ['DELETE', '/admin/jill/expenses/e1'],
  ['POST', '/admin/jill/revenue'], ['PUT', '/admin/jill/revenue/r1'], ['DELETE', '/admin/jill/revenue/r1'],
  ['POST', '/admin/jill/mileage'], ['PUT', '/admin/jill/mileage/m1'], ['DELETE', '/admin/jill/mileage/m1'],
  ['POST', '/admin/jill/recurring'], ['PUT', '/admin/jill/recurring/x1'], ['DELETE', '/admin/jill/recurring/x1'],
  ['GET', '/admin/jill/nothing-here'],
];
// Every token-gated route in seanRoute: Jill's set under /admin/sean plus the job rename.
const SEAN_ROUTES = [...JILL_ROUTES.map(([m, p]) => [m, p.replace('/admin/jill/', '/admin/sean/')]), ['POST', '/admin/sean/jobs/rename'], ['POST', '/admin/sean/jobs/delete']];

(async () => {
  register('./hooks.mjs', pathToFileURL(__filename));
  const stubs = await import('./aws-stubs.mjs');
  const { handler } = await import(pathToFileURL(path.join(ROOT, 'index.mjs')).href);
  const call = (...a) => handler(event(...a));
  const sends = (pred) => stubs.log.filter(pred);
  const touched = (t) => sends((s) => s.input?.TableName === t);

  // Sanity: the router must still exist in the shape these tests assume.
  const src = fs.readFileSync(path.join(ROOT, 'index.mjs'), 'utf8');
  check(/if \(path\.startsWith\('\/admin'\)\) \{\s*if \(!checkAdminAuth\(event\)\) return err\('Unauthorized', 401, cors\);/.test(src),
    'index.mjs: the /admin block no longer starts with the checkAdminAuth gate');
  check(!src.includes(MISSOURI), `index.mjs: contains the Missouri location id ${MISSOURI} — it must only ever come from Square-side config, never code`);

  // ── 1. no token → 401, and no table is touched ──
  for (const [m, p] of [...ADMIN_ROUTES, ...JILL_ROUTES, ...SEAN_ROUTES]) {
    stubs.reset();
    const r = await call(m, p, { body: {} });
    check(r.statusCode === 401, `no token: ${m} ${p} → ${r.statusCode}, expected 401`);
    check(stubs.log.length === 0, `no token: ${m} ${p} touched AWS (${stubs.log.map((s) => s.name).join(',')})`);
  }
  // Public /admin/* routes stay public (they sit in front of the gate on purpose).
  for (const [m, p, body] of [['POST', '/admin/verify-password', { password: 'wrong' }], ['POST', '/admin/jill/verify-password', { password: 'wrong' }], ['POST', '/admin/sean/verify-password', { password: 'wrong' }]]) {
    const r = await call(m, p, { body });
    check(r.statusCode === 401 && JSON.parse(r.body).error === 'Incorrect password', `${p}: wrong PIN should be 401 "Incorrect password", got ${r.statusCode} ${r.body}`);
  }
  {
    const r = await call('POST', '/admin/verify-password', { body: { password: ENV.PASSWORD } });
    check(r.statusCode === 200 && JSON.parse(r.body).token === ENV.ADMIN_TOKEN, 'admin verify-password: correct PIN should return ADMIN_TOKEN');
    const j = await call('POST', '/admin/jill/verify-password', { body: { password: ENV.JILL_PASSWORD } });
    check(j.statusCode === 200 && JSON.parse(j.body).token === ENV.JILL_TOKEN, "jill verify-password: correct PIN should return JILL_TOKEN");
    check(JSON.parse(j.body).token !== ENV.ADMIN_TOKEN, 'jill verify-password must never hand out ADMIN_TOKEN');
  }

  // ── 2. the wrong token is a 401 on the other side, with nothing touched ──
  for (const [m, p] of ADMIN_ROUTES) {
    stubs.reset();
    const r = await call(m, p, { token: ENV.JILL_TOKEN, body: {} });
    check(r.statusCode === 401, `JILL_TOKEN on ${m} ${p} → ${r.statusCode}, expected 401`);
    check(stubs.log.length === 0, `JILL_TOKEN on ${m} ${p} touched AWS`);
  }
  for (const [m, p] of JILL_ROUTES) {
    stubs.reset();
    const r = await call(m, p, { token: ENV.ADMIN_TOKEN, body: {} });
    check(r.statusCode === 401, `ADMIN_TOKEN on ${m} ${p} → ${r.statusCode}, expected 401`);
    check(stubs.log.length === 0, `ADMIN_TOKEN on ${m} ${p} touched AWS`);
  }
  // Token in the query string is accepted too (admin.html uses the header; kiosk links use ?token=) — and only the right one.
  {
    const r = await call('GET', '/admin/config', { query: { token: ENV.ADMIN_TOKEN } });
    check(r.statusCode === 200, `?token=ADMIN_TOKEN on /admin/config → ${r.statusCode}, expected 200`);
    const j = await call('GET', '/admin/config', { query: { token: ENV.JILL_TOKEN } });
    check(j.statusCode === 401, `?token=JILL_TOKEN on /admin/config → ${j.statusCode}, expected 401`);
  }

  // ── 3. online checkout: exactly SQUARE_LOC, never Missouri, even when the client tries to inject one ──
  const checkouts = [
    ['POST', '/checkout', { body: { items: [{ variation_id: 'VAR1' }], location_id: MISSOURI, order: { location_id: MISSOURI } } }],
    ['GET', '/cart', { query: { product_id: 'item_VAR1', location_id: MISSOURI } }],
    ['GET', '/cart', { query: { products: JSON.stringify([{ id: 'item_VAR2', quantity: '2' }]), location_id: MISSOURI } }],
  ];
  for (const [m, p, opts] of checkouts) {
    square.length = 0; stubs.reset();
    const r = await call(m, p, opts);
    const posts = square.filter((s) => s.method === 'POST' && s.path === '/v2/online-checkout/payment-links');
    check(posts.length === 1, `${m} ${p}: expected one payment-link POST, saw ${posts.length}`);
    for (const s of posts) {
      const body = JSON.parse(s.body);
      check(body.order?.location_id === ENV.SQUARE_LOC, `${m} ${p}: order.location_id = ${body.order?.location_id}, expected SQUARE_LOC`);
      check(!s.body.includes(MISSOURI), `${m} ${p}: Missouri location leaked into the Square request`);
      check(!s.path.includes(MISSOURI), `${m} ${p}: Missouri location leaked into the Square path`);
    }
    if (m === 'POST') check(r.statusCode === 200 && JSON.parse(r.body).checkout_url, `/checkout: expected 200 with checkout_url, got ${r.statusCode} ${r.body}`);
    else check(r.statusCode === 302 && r.headers.Location === 'https://square.link/u/test', `/cart: expected 302 to the Square link, got ${r.statusCode} ${r.headers?.Location}`);
  }
  // Quantity on /cart expands to one line item per unit.
  { const b = square.at(-1) ? JSON.parse(square.at(-1).body) : null; check(b?.order?.line_items?.length === 2, `/cart qty 2: ${b?.order?.line_items?.length} line items, expected 2`); }

  // ── 3b. ship-to address (Dec 6 2026): prefilled on Square's page; Kansas gets Square's catalog Kansas tax ──
  {
    const post = async (address) => {
      square.length = 0; stubs.reset();
      const r = await call('POST', '/checkout', { body: { items: [{ variation_id: 'VAR1' }], address } });
      const s = square.find((x) => x.method === 'POST' && x.path === '/v2/online-checkout/payment-links');
      return { r, b: s ? JSON.parse(s.body) : null };
    };
    const ks = await post({ name: 'Ann Q Buyer', line1: '1 Main St', line2: 'Apt 2', city: 'Lawrence', state: 'ks', zip: '66044' });
    check(ks.r.statusCode === 200 && ks.b?.order?.taxes?.length === 1 && ks.b.order.taxes[0].percentage === '9.35' && ks.b.order.taxes[0].scope === 'ORDER',
      `checkout KS (Lawrence 66044): expected 9.35% order tax, got ${JSON.stringify(ks.b?.order?.taxes)}`);
    const ba = ks.b?.pre_populated_data?.buyer_address || {};
    check(ba.address_line_1 === '1 Main St' && ba.address_line_2 === 'Apt 2' && ba.locality === 'Lawrence' && ba.administrative_district_level_1 === 'KS' && ba.postal_code === '66044' && ba.country === 'US' && ba.first_name === 'Ann Q' && ba.last_name === 'Buyer',
      `checkout KS: address not prefilled as sent: ${JSON.stringify(ba)}`);
    check(ks.b?.order?.location_id === ENV.SQUARE_LOC, 'checkout KS: must stay on the Kansas location');
    const mo = await post({ name: 'Bo', line1: '2 Elm', city: 'Kansas City', state: 'MO', zip: '64111-1234' });
    check(mo.r.statusCode === 200 && !mo.b?.order?.taxes && mo.b?.pre_populated_data?.buyer_address?.administrative_district_level_1 === 'MO' && mo.b.pre_populated_data.buyer_address.first_name === 'Bo',
      `checkout MO: no tax, address prefilled: ${JSON.stringify(mo.b)}`);
    const none = await post(undefined);
    check(none.r.statusCode === 200 && !none.b?.order?.taxes && !none.b?.pre_populated_data, 'checkout without an address (legacy shop page): no tax, no prefill');
    const bad = await post({ name: 'X', line1: '3 Oak', city: 'Topeka', state: 'KS', zip: '6604' });
    check(bad.r.statusCode === 400 && !bad.b, `checkout with a bad zip: expected 400 and no Square call, got ${bad.r.statusCode}`);
  }

  // ── 3c. USPS shipping by zone and weight (Dec 6 2026) ──
  {
    const q = async (items, zip, state, city) => { square.length = 0; return call('POST', '/quote', { body: { items: items.map((v) => ({ variation_id: v })), zip, state, city } }); };
    let r = await q(['VSM'], '66044', 'KS', 'Lawrence');   // 4 oz, zone 1, $8.40; Lawrence 9.35% of $25 = 234
    let b = JSON.parse(r.body);
    check(r.statusCode === 200 && b.weightOz === 4 && b.zone === 1 && b.shipping === 840 && b.tax === 234 && b.taxRate === '9.35' && b.subtotal === 2500 && b.total === 3574,
      `quote small to Lawrence 66044 KS: ${r.body}`);
    // destination rates from the KDOR table (Oct 1 2026)
    check(JSON.parse((await q(['VLG'], '66205', 'KS', 'Roeland Park')).body).taxRate === '9.475', 'quote: Roeland Park must be 9.475%');
    check(JSON.parse((await q(['VLG'], '66208', 'KS', 'prairie village')).body).taxRate === '8.975', 'quote: Prairie Village 66208 must be 8.975%');
    check(JSON.parse((await q(['VLG'], '66213', 'KS', 'Overland Park')).body).taxRate === '9.35', 'quote: Overland Park must be 9.35%');
    check(JSON.parse((await q(['VLG'], '66205', 'KS', 'Nowhere')).body).taxRate === '9.975', 'quote: unknown city in 66205 takes the ZIP highest (Fairway 9.975%)');
    check(JSON.parse((await q(['VLG'], '64111', 'MO', 'Kansas City')).body).tax === 0, 'quote: Missouri address has no tax');
    r = await q(['VSM', 'VLG'], '90210', 'CA');   // 2 + 3 + 6 = 11 oz → 12 oz row, zone 6 → $12.10; no tax
    b = JSON.parse(r.body);
    check(b.weightOz === 11 && b.zone === 6 && b.shipping === 1210 && b.tax === 0 && b.total === 6500 + 1210, `quote small+large to 90210: ${r.body}`);
    r = await q(['VLG', 'VLG', 'VLG'], '99501', 'AK');   // 2 + 18 = 20 oz → 2 lb row, zone 8 → $19.80
    b = JSON.parse(r.body);
    check(b.weightOz === 20 && b.zone === 8 && b.shipping === 1980, `quote 3 large to 99501: ${r.body}`);
    r = await q(['VLG'], '213', 'MD');
    check(r.statusCode === 400, 'quote with a bad zip must be refused');
    check(JSON.parse((await q(['VLG'], '21301', 'MD')).body).zone === 8, 'quote: an unassigned prefix (213) is charged as zone 8');
    square.length = 0; stubs.reset();
    r = await call('POST', '/checkout', { body: { items: [{ variation_id: 'VLG' }], address: { name: 'Cy D', line1: '9 Pine', city: 'Denver', state: 'CO', zip: '80202' } } });
    const link = square.find((x) => x.path === '/v2/online-checkout/payment-links');
    const fee = link && JSON.parse(link.body).checkout_options?.shipping_fee;
    check(r.statusCode === 200 && fee?.charge?.amount === 880 && fee.charge.currency === 'USD',   // 8 oz, 802 → zone 4, $8.80
      `checkout to 80202: shipping_fee must be $8.80, got ${JSON.stringify(fee)}`);
    square.length = 0; stubs.reset();
    await call('POST', '/checkout', { body: { items: [{ variation_id: 'VLG' }] } });
    const legacy = square.find((x) => x.path === '/v2/online-checkout/payment-links');
    check(legacy && !JSON.parse(legacy.body).checkout_options?.shipping_fee, 'checkout without an address: no shipping_fee (Square flat rate as before)');
  }

  // ── 4. gallery sale → dna-gallery-stock only; fair sale → dna-paintings only ──
  {
    stubs.reset();
    stubs.table('dna-gallery-stock').set('p1__Phoenix_Gallery', { id: 'p1__Phoenix_Gallery', paintingId: 'p1', galleryName: 'Phoenix Gallery', stockLg: 3, stockSm: 1 });
    stubs.table('dna-paintings').set('p1', { id: 'p1', title: 'Test', stock: { large: 5, small: 5 } });
    const r = await call('POST', '/admin/paintings/p1/sales', { token: ENV.ADMIN_TOKEN, body: { date: '2026-11-06', type: 'large', channel: 'gallery', price: 100, pct: 50, decrementStock: true, galleryName: 'Phoenix Gallery' } });
    const body = JSON.parse(r.body);
    check(r.statusCode === 200, `gallery sale → ${r.statusCode}`);
    check(touched('dna-sales').some((s) => s.name === 'PutCommand' && s.input.Item.channel === 'gallery' && s.input.Item.net === 50), 'gallery sale: sale row not written to dna-sales with net 50');
    const gsWrites = touched('dna-gallery-stock').filter((s) => s.name === 'PutCommand');
    check(gsWrites.length === 1 && gsWrites[0].input.Item.stockLg === 2 && gsWrites[0].input.Item.stockSm === 1, `gallery sale: expected one dna-gallery-stock write with stockLg 3→2, saw ${JSON.stringify(gsWrites.map((s) => s.input.Item))}`);
    check(gsWrites.length && gsWrites[0].input.ConditionExpression === '#f = :cur', 'gallery sale: stock write is not conditional (lost-update guard missing)');
    const paintingWrites = touched('dna-paintings').filter((s) => s.name !== 'GetCommand' && s.name !== 'ScanCommand');
    check(paintingWrites.length === 0, `gallery sale: dna-paintings was written (${paintingWrites.map((s) => s.name).join(',')})`);
    check(body.galleryStock?.reduced === true && body.galleryStock.record.stockLg === 2, `gallery sale: response galleryStock = ${JSON.stringify(body.galleryStock)}`);
    { const sc = body.sale?.stockChange;
      check(sc && sc.where === 'Phoenix Gallery' && sc.size === 'large' && sc.from === 3 && sc.to === 2, `gallery sale: stockChange should be Phoenix Gallery large 3→2, got ${JSON.stringify(sc)}`);
      const note = touched('dna-sales').filter((s) => s.name === 'UpdateCommand' && s.input.UpdateExpression === 'SET stockChange = :c');
      check(note.length === 1 && note[0].input.ExpressionAttributeValues[':c'].to === 2, 'gallery sale: stockChange not written to the sale row'); }

    // Default gallery name applies when none is sent.
    stubs.reset();
    stubs.table('dna-gallery-stock').set('p1__Phoenix_Gallery', { id: 'p1__Phoenix_Gallery', stockLg: 0, stockSm: 2 });
    const r2 = await call('POST', '/admin/paintings/p1/sales', { token: ENV.ADMIN_TOKEN, body: { type: 'small', channel: 'gallery', price: 40, pct: 50, decrementStock: true } });
    const w2 = touched('dna-gallery-stock').filter((s) => s.name === 'PutCommand');
    check(r2.statusCode === 200 && w2.length === 1 && w2[0].input.Item.stockSm === 1, 'gallery sale without galleryName: should decrement Phoenix Gallery stockSm 2→1');

    // Gallery stock at zero: sale still saved, nothing written, reduced:false — never negative.
    stubs.reset();
    stubs.table('dna-gallery-stock').set('p1__Phoenix_Gallery', { id: 'p1__Phoenix_Gallery', stockLg: 0, stockSm: 0 });
    const r3 = await call('POST', '/admin/paintings/p1/sales', { token: ENV.ADMIN_TOKEN, body: { type: 'large', channel: 'gallery', price: 100, pct: 50, decrementStock: true } });
    check(r3.statusCode === 200 && JSON.parse(r3.body).galleryStock.reduced === false, 'gallery sale at zero stock: expected reduced:false');
    check(touched('dna-gallery-stock').every((s) => s.name === 'ScanCommand'), 'gallery sale at zero stock: wrote to dna-gallery-stock');
    check(touched('dna-sales').filter((s) => s.name === 'PutCommand').length === 1, 'gallery sale at zero stock: sale row should still be saved');
    check(JSON.parse(r3.body).sale.stockChange?.none === true, 'gallery sale at zero stock: stockChange should record none');

    // Contrast: a fair sale with decrementStock touches dna-paintings and leaves gallery stock alone.
    stubs.reset();
    const r4 = await call('POST', '/admin/paintings/p1/sales', { token: ENV.ADMIN_TOKEN, body: { type: 'large', channel: 'fair', price: 100, state: 'KS', decrementStock: true } });
    const upd = touched('dna-paintings').filter((s) => s.name === 'UpdateCommand');
    check(r4.statusCode === 200 && upd.length === 1 && upd[0].input.ExpressionAttributeNames['#sz'] === 'large', 'fair sale: expected one UpdateCommand on dna-paintings stock.large');
    check(touched('dna-gallery-stock').length === 0, 'fair sale: dna-gallery-stock was touched');
    check(upd.length === 1 && upd[0].input.ReturnValues === 'UPDATED_NEW', 'fair sale: stock update should return the new count for the stock change log');
    check(JSON.parse(r4.body).sale.stockChange?.where === 'home', 'fair sale: stockChange should record where: home');

    // No decrementStock flag → no stock change anywhere (the sale modal's painting PUT handles it).
    stubs.reset();
    await call('POST', '/admin/paintings/p1/sales', { token: ENV.ADMIN_TOKEN, body: { type: 'large', channel: 'gallery', price: 100, pct: 50 } });
    check(touched('dna-gallery-stock').length === 0 && touched('dna-paintings').length === 0, 'sale without decrementStock: stock tables were touched');
  }

  // ── 2b. Sean's page: three-way token wall, own table, job / vendor / tax fields ──
  {
    const others = [ENV.ADMIN_TOKEN, ENV.JILL_TOKEN];
    for (const [m, p] of SEAN_ROUTES) for (const tok of others) {
      stubs.reset();
      const r = await call(m, p, { token: tok, body: {} });
      check(r.statusCode === 401, `${tok} on ${m} ${p} → ${r.statusCode}, expected 401`);
      check(stubs.log.length === 0, `${tok} on ${m} ${p} touched AWS`);
    }
    for (const [m, p] of [...ADMIN_ROUTES, ...JILL_ROUTES]) {
      stubs.reset();
      const r = await call(m, p, { token: ENV.SEAN_TOKEN, body: {} });
      check(r.statusCode === 401, `SEAN_TOKEN on ${m} ${p} → ${r.statusCode}, expected 401`);
      check(stubs.log.length === 0, `SEAN_TOKEN on ${m} ${p} touched AWS`);
    }
    stubs.reset();
    const v = await call('POST', '/admin/sean/verify-password', { body: { password: ENV.SEAN_PASSWORD } });
    check(v.statusCode === 200 && JSON.parse(v.body).token === ENV.SEAN_TOKEN, 'sean verify-password: correct password should return SEAN_TOKEN');
    for (const pw of [ENV.PASSWORD, ENV.JILL_PASSWORD]) {
      const w = await call('POST', '/admin/sean/verify-password', { body: { password: pw } });
      check(w.statusCode === 401, `sean verify-password accepted another page's password (${pw})`);
    }
    const jp = await call('POST', '/admin/jill/verify-password', { body: { password: ENV.SEAN_PASSWORD } });
    check(jp.statusCode === 401, "jill verify-password accepted Sean's password");

    const T = { token: ENV.SEAN_TOKEN };
    const J = (r) => JSON.parse(r.body);
    stubs.reset();
    const d0 = J(await call('GET', '/admin/sean/data', T));
    check(d0.config.threshold1099 === 2000 && d0.config.categories.includes('Subcontractors') && Array.isArray(d0.config.jobs) && d0.config.jobs.length === 0, `sean defaults: ${JSON.stringify(d0.config).slice(0, 200)}`);

    const e1 = J(await call('POST', '/admin/sean/expenses', { ...T, body: { date: '2026-11-20', category: 'Lumber & Trim Stock', vendor: ' Mill Co ', desc: 'casing', amount: 108.5, tax: 8.5, job: ' Henderson ' } })).expense;
    check(e1 && e1.job === 'Henderson' && e1.vendor === 'Mill Co' && e1.tax === 8.5 && e1.amount === 108.5 && e1.type === 'expense', `sean expense save: ${JSON.stringify(e1)}`);
    const e2 = J(await call('POST', '/admin/sean/expenses', { ...T, body: { date: '2026-11-21', category: 'Insurance', amount: 50, tax: 80 } })).expense;
    check(e2.tax === 0 && e2.job === '' && e2.vendor === '', `sean expense: tax above amount must store 0, no job = overhead: ${JSON.stringify(e2)}`);
    const neg = await call('POST', '/admin/sean/expenses', { ...T, body: { date: '2026-11-21', amount: -5 } });
    check(neg.statusCode === 400, `sean expense: negative amount → ${neg.statusCode}, expected 400`);
    // An edit that omits job/vendor/tax keeps them; an edit that sends job '' clears it.
    const e1b = J(await call('PUT', '/admin/sean/expenses/' + e1.id, { ...T, body: { date: '2026-11-20', category: 'Lumber & Trim Stock', amount: 108.5 } })).expense;
    check(e1b.job === 'Henderson' && e1b.vendor === 'Mill Co' && e1b.tax === 8.5, `sean expense edit dropped fields: ${JSON.stringify(e1b)}`);
    const rv = J(await call('POST', '/admin/sean/revenue', { ...T, body: { date: '2026-11-22', stream: 'Deposits', amount: 2600, job: 'Henderson' } })).revenue;
    const mi = J(await call('POST', '/admin/sean/mileage', { ...T, body: { date: '2026-11-22', miles: 40, purpose: 'Site visit', job: 'Henderson' } })).entry;
    check(rv.job === 'Henderson' && mi.job === 'Henderson' && mi.rate === 0.7, `sean revenue/mileage job: ${JSON.stringify([rv, mi])}`);
    const cfg = J(await call('PUT', '/admin/sean/config', { ...T, body: { jobs: [{ name: 'Henderson', done: true, address: ' 12 Sample St ', contact: 'Pat', phone: '555-0100', email: 'pat@example.invalid', extra: 'x' }, 'henderson', { name: ' Morales ' }, { name: '' }], threshold1099: 2100 } })).config;
    check(JSON.stringify(cfg.jobs[0]) === JSON.stringify({ name: 'Henderson', done: true, address: '12 Sample St', contact: 'Pat', phone: '555-0100', email: 'pat@example.invalid' }) && cfg.jobs[1].address === '', `sean job details: ${JSON.stringify(cfg.jobs)}`);
    check(cfg.jobs.length === 2 && cfg.jobs[0].done === true && cfg.jobs[1].name === 'Morales' && cfg.threshold1099 === 2100, `sean config jobs: ${JSON.stringify(cfg.jobs)}`);
    const rn = J(await call('POST', '/admin/sean/jobs/rename', { ...T, body: { from: 'Henderson', to: 'Henderson crown' } }));
    const d1 = J(await call('GET', '/admin/sean/data', T));
    check(rn.renamed === 3 && [...d1.expenses, ...d1.revenue, ...d1.mileage].filter((x) => x.job === 'Henderson crown').length === 3 && !JSON.stringify(d1).includes('"job":"Henderson"'), `sean job rename: renamed ${rn.renamed}`);
    check(d1.config.jobs.some((j) => j.name === 'Henderson crown' && j.done && j.address === '12 Sample St' && j.email === 'pat@example.invalid') && !d1.config.jobs.some((j) => j.name === 'Henderson') && d1.config.threshold1099 === 2100, `sean job rename config: ${JSON.stringify(d1.config.jobs)}`);
    // Deleting a job keeps its entries (they become overhead) and drops it from the list.
    const before = stubs.table('sean-expenses').size;
    const dj = J(await call('POST', '/admin/sean/jobs/delete', { ...T, body: { name: 'Henderson crown' } }));
    const d1b = J(await call('GET', '/admin/sean/data', T));
    check(dj.cleared === 3 && stubs.table('sean-expenses').size === before && [...d1b.expenses, ...d1b.revenue, ...d1b.mileage].every((x) => x.job === '') && !d1b.config.jobs.some((j) => j.name === 'Henderson crown') && d1b.config.jobs.length === 1 && d1b.config.threshold1099 === 2100, `sean job delete: ${JSON.stringify(dj).slice(0, 200)}`);
    const im = J(await call('POST', '/admin/sean/import', { ...T, body: { kind: 'expense', rows: [{ date: '2026-10-01', amount: -20, tax: 1.5, vendor: 'Ace', job: 'Morales', category: 'Job Supplies' }] } }));
    check(im.imported === 1 && im.items[0].amount === 20 && im.items[0].tax === 1.5 && im.items[0].job === 'Morales' && im.items[0].vendor === 'Ace', `sean import: ${JSON.stringify(im.items)}`);
    const del = await call('DELETE', '/admin/sean/revenue/' + e1.id, T);
    check(del.statusCode === 404, 'sean delete: an expense id on the revenue route must be 404');
    const delCfg = await call('DELETE', '/admin/sean/expenses/__config__', T);
    check(delCfg.statusCode === 404 && stubs.table('sean-expenses').has('__config__'), 'sean delete: __config__ must not be deletable');
    await call('POST', '/admin/sean/expenses/receipt-url', { ...T, body: { filename: 'r.jpg', contentType: 'image/jpeg', date: '2026-11-20', amount: 5, category: 'Other' } });
    const s3put = sends((s) => s.name === 'PutObjectCommand');
    check(s3put.length === 0 || s3put.every((s) => s.input.Key.startsWith('receipts/sean/')), 'sean receipt key must sit under receipts/sean/');
    const tablesHit = new Set(sends((s) => s.input?.TableName).map((s) => s.input.TableName));
    check(tablesHit.size === 1 && tablesHit.has('sean-expenses'), `sean routes touched tables other than sean-expenses: ${[...tablesHit].join(',')}`);
    // Password change: hash on Sean's own row; Jill's password still does not work here.
    const pc = await call('PUT', '/admin/sean/password', { ...T, body: { current: ENV.SEAN_PASSWORD, next: 'new-sean-password' } });
    const v2 = await call('POST', '/admin/sean/verify-password', { body: { password: 'new-sean-password' } });
    const v3 = await call('POST', '/admin/sean/verify-password', { body: { password: ENV.SEAN_PASSWORD } });
    check(pc.statusCode === 200 && v2.statusCode === 200 && v3.statusCode === 401, `sean password change: ${pc.statusCode}/${v2.statusCode}/${v3.statusCode}`);
    const d2 = J(await call('GET', '/admin/sean/data', T));
    check(!JSON.stringify(d2).includes('scrypt') && d2.config.jobs.length === 1, 'sean /data must not expose the password hash, and a password change must keep the config');
    // Scheduled run covers Sean's table too.
    stubs.reset();
    stubs.table('sean-expenses').set('r1', { id: 'r1', type: 'recurring', active: true, amount: 148, category: 'Insurance', desc: 'GL', dayOfMonth: 12, startMonth: new Date().toISOString().slice(0, 7) });
    const sched = await handler({ task: 'recurring' });
    check(sched.seanGenerated === 1 && [...stubs.table('sean-expenses').values()].some((x) => x.type === 'expense' && x.recurringId === 'r1'), `scheduled recurring for Sean: ${JSON.stringify(sched)}`);
  }

  // ── 5. Etsy connect: public routes are inert without a fresh pending row; start never leaks the shared secret ──
  {
    const realFetch = global.fetch;
    let fetched = 0;
    global.fetch = async () => { fetched++; throw new Error('no network in tests'); };
    const get = (p, q) => handler({ ...event('GET', p, {}), queryStringParameters: q });
    stubs.reset();
    for (const q of [{}, { state: 'short' }, { state: 'x'.repeat(32) }]) {
      const r = await get('/admin/etsy/start', q);
      check(r.statusCode === 400 && !r.headers.Location, `etsy start with ${JSON.stringify(q)} → ${r.statusCode}, expected 400 and no redirect`);
      const c = await get('/admin/etsy/callback', { ...q, code: 'abc' });
      check(c.statusCode === 400, `etsy callback with ${JSON.stringify(q)} → ${c.statusCode}, expected 400`);
    }
    const st = 'S'.repeat(40);
    stubs.table('dna-etsy').set(`pending_${st}`, { id: `pending_${st}`, verifier: 'v'.repeat(64), createdAt: Date.now() - 31 * 60 * 1000 });
    check((await get('/admin/etsy/start', { state: st })).statusCode === 400, 'etsy start: a pending row older than 30 minutes must be refused');
    stubs.table('dna-etsy').set(`pending_${st}`, { id: `pending_${st}`, verifier: 'v'.repeat(64), createdAt: Date.now() });
    const r = await get('/admin/etsy/start', { state: st });
    const loc = new URL(r.headers?.Location || 'https://invalid/');
    check(r.statusCode === 302 && loc.origin === 'https://www.etsy.com' && loc.pathname === '/oauth/connect', `etsy start: expected 302 to Etsy, got ${r.statusCode} ${loc}`);
    check(loc.searchParams.get('client_id') === 'etsy-key-test' && loc.searchParams.get('code_challenge_method') === 'S256' && loc.searchParams.get('state') === st, 'etsy start: wrong client_id, state or challenge method');
    check(loc.searchParams.get('redirect_uri') === 'https://davidnicholsonart.com/admin/etsy/callback', 'etsy start: redirect_uri changed');
    check(!r.headers.Location.includes('etsy-secret-test') && !r.headers.Location.includes('v'.repeat(64)), 'etsy start: the shared secret or the PKCE verifier leaked into the redirect');
    const e = await get('/admin/etsy/callback', { error: 'access_denied', state: st });
    check(e.statusCode === 400 && stubs.table('dna-etsy').has(`pending_${st}`), 'etsy callback: an Etsy error must be shown and leave the pending row');
    // Task route: refuses missing, malformed, unknown, expired and unlisted actions, and is single use.
    for (const q of [{}, { state: 'bad' }, { state: 'T'.repeat(40) }]) {
      const r = await get('/admin/etsy/task', q);
      check(r.statusCode === 400, `etsy task with ${JSON.stringify(q)} → ${r.statusCode}, expected 400`);
    }
    const ts = 'T'.repeat(40);
    stubs.table('dna-etsy').set(`task_${ts}`, { id: `task_${ts}`, action: 'info', createdAt: Date.now() - 31 * 60 * 1000 });
    check((await get('/admin/etsy/task', { state: ts })).statusCode === 400, 'etsy task: a row older than 30 minutes must be refused');
    stubs.table('dna-etsy').set(`task_${ts}`, { id: `task_${ts}`, action: 'constructor', createdAt: Date.now() });
    check((await get('/admin/etsy/task', { state: ts })).statusCode === 400, 'etsy task: an action outside the fixed list must be refused');
    stubs.table('dna-etsy').set(`task_${ts}`, { id: `task_${ts}`, action: 'info', createdAt: Date.now() });
    const t1 = await get('/admin/etsy/task', { state: ts });
    check(t1.statusCode === 502 && !stubs.table('dna-etsy').has(`task_${ts}`), `etsy task: a valid row must be consumed (got ${t1.statusCode})`);
    check((await get('/admin/etsy/task', { state: ts })).statusCode === 400, 'etsy task: a used row must not run again');
    stubs.table('dna-etsy').set('tokens', { id: 'tokens', shopId: 777, accessToken: 'at', refreshToken: 'rt', expiresAt: Date.now() + 3600e3 });
    stubs.table('dna-etsy').set(`task_${ts}`, { id: `task_${ts}`, action: 'property', payload: JSON.stringify({ listingId: 123, propertyId: 200, values: ['Blue'] }), createdAt: Date.now() });
    const pr = await get('/admin/etsy/task', { state: ts });
    check(pr.statusCode === 502 && /not one of our listings/.test(pr.body), `etsy property: a listing we did not create must be refused (got ${pr.statusCode})`);
    stubs.table('dna-etsy').set(`task_${ts}`, { id: `task_${ts}`, action: 'sections', payload: JSON.stringify({ titles: ['x'.repeat(25)] }), createdAt: Date.now() });
    const sc = await get('/admin/etsy/task', { state: ts });
    check(sc.statusCode === 502 && /at most 24/.test(sc.body), `etsy sections: a title over Etsy's 24-character limit must be refused before calling Etsy (got ${sc.statusCode})`);
    stubs.table('dna-etsy').delete('tokens');
    check(fetched === 0, 'etsy: refused requests must not call Etsy');
    const tablesHit = new Set(sends((s) => s.input?.TableName).map((s) => s.input.TableName));
    check([...tablesHit].every((t) => t === 'dna-etsy'), `etsy routes touched other tables: ${[...tablesHit].join(',')}`);
    global.fetch = realFetch;
  }

  // ── 6. Etsy order sync: paid receipts → sale rows once, no tax field, canceled skipped, nothing when not connected ──
  {
    const realFetch = global.fetch;
    const calls = [];
    let receipts = [], ledger = [], payments = {};
    global.fetch = async (url, opts) => {
      calls.push({ url: String(url), auth: opts?.headers?.Authorization });
      const u = String(url), reply = (j) => ({ ok: true, status: 200, text: async () => JSON.stringify(j) });
      if (u.startsWith('https://api.etsy.com/v3/application/shops/777/receipts?')) return reply({ count: receipts.length, results: receipts });
      if (u.startsWith('https://api.etsy.com/v3/application/shops/777/payment-account/ledger-entries?')) return reply({ results: ledger });
      const pm = u.match(/^https:\/\/api\.etsy\.com\/v3\/application\/shops\/777\/payment-account\/receipts\/(\d+)\/payments$/);
      if (pm) return reply({ results: payments[pm[1]] ? [payments[pm[1]]] : [] });
      throw new Error('unexpected Etsy call ' + u);
    };
    // Not connected: no Etsy calls, nothing logged.
    stubs.reset();
    const s0 = await handler({ task: 'recurring' });
    check(s0.etsyLogged === 0 && calls.length === 0, `etsy sync without tokens must not call Etsy (logged ${s0.etsyLogged}, calls ${calls.length})`);
    // Connected, fresh token.
    stubs.reset();
    stubs.table('dna-etsy').set('tokens', { id: 'tokens', shopId: 777, accessToken: 'at-test', refreshToken: 'rt-test', expiresAt: Date.now() + 3600e3 });
    stubs.table('dna-etsy').set('listing_SQITEM1', { id: 'listing_SQITEM1', listingId: 5001 });
    stubs.table('dna-paintings').set('p1', { id: 'p1', title: 'On Main', squareId: 'SQITEM1', stock: { large: 3, small: 2 } });
    stubs.table('dna-paintings').set('p2', { id: 'p2', title: 'Shade Tree', stock: { large: 1, small: 1 } });
    const ts = Date.parse('2026-12-02T03:00:00Z') / 1000;   // Dec 1 evening in Kansas
    receipts = [
      { receipt_id: 9001, status: 'Paid', is_paid: true, create_timestamp: ts, country_iso: 'US', state: 'co', transactions: [
        { transaction_id: 71, listing_id: 5001, title: 'On Main | Kansas Art Print, Matted 12 x 16 or 8 x 10 | Original Acrylic Painting by David Nicholson', quantity: 2,
          price: { amount: 4500, divisor: 100 }, variations: [{ formatted_name: 'Size', formatted_value: '9 x 12 Matted to 12 x 16' }], paid_timestamp: ts },
        { transaction_id: 72, listing_id: 5999, title: 'Shade Tree, Fine Art Print', quantity: 1,
          price: { amount: 3000, divisor: 100 }, variations: [{ formatted_name: 'Size', formatted_value: '5 x 7 Matted to 8 x 10' }], paid_timestamp: ts },
      ] },
      { receipt_id: 9002, status: 'Canceled', is_paid: true, create_timestamp: ts, transactions: [{ listing_id: 5001, quantity: 1, price: { amount: 4500, divisor: 100 } }] },
      { receipt_id: 9003, status: 'Paid', is_paid: true, create_timestamp: ts, country_iso: 'CA', state: 'ON', transactions: [{ listing_id: 4242, title: 'Not A Painting | x', quantity: 1, price: { amount: 4500, divisor: 100 } }] },
    ];
    const s1 = await handler({ task: 'recurring' });
    const sales = stubs.table('dna-sales');
    const rows = [...sales.values()].filter((x) => x.channel === 'etsy');
    check(s1.etsyLogged === 3 && rows.length === 3, `etsy sync: expected 3 sale rows, got ${s1.etsyLogged} / ${rows.length}`);
    const a = sales.get('etsy_9001_0'), b = sales.get('etsy_9001_1'), c = sales.get('etsy_9001_2');
    check(a && a.paintingId === 'p1' && a.type === 'large' && a.price === 45 && a.channel === 'etsy' && a.shipState === 'CO' && a.date === '2026-12-01' && b?.paintingId === 'p1',
      `etsy sync: On Main rows wrong: ${JSON.stringify(a)}`);
    check(c && c.paintingId === 'p2' && c.type === 'small' && c.price === 30, `etsy sync: title fallback / small size wrong: ${JSON.stringify(c)}`);
    check(rows.every((x) => !('tax' in x)), 'etsy sync: Etsy rows must have no tax field (Etsy remits the tax)');
    check(!sales.has('sync_etsy_9002') && ![...sales.keys()].some((k) => k.startsWith('etsy_9002')), 'etsy sync: a canceled receipt must not be logged');
    check(sales.get('sync_etsy_9003')?.unmatched?.length === 1 && !sales.has('etsy_9003_0'), 'etsy sync: an unmatched line must be noted on the marker, not logged');
    check(sales.get('sync_etsy_9001')?.paintingId === '__sync__', 'etsy sync: marker row missing');
    const decs = sends((x) => x.name === 'UpdateCommand' && x.input.TableName === 'dna-paintings');
    check(decs.length === 3 && decs.filter((x) => x.input.Key.id === 'p1' && x.input.ExpressionAttributeNames['#sz'] === 'large').length === 2, `etsy sync: expected 3 stock decrements (2 large On Main), got ${decs.length}`);
    check(calls.every((x) => x.auth === 'Bearer at-test') && calls.filter((x) => x.url.includes('/receipts?')).every((x) => x.url.includes('was_paid=true')), 'etsy sync: wrong auth or missing was_paid filter');
    check(sales.get('sync_etsy_9001')?.feesDone === false && a.etsyFees === undefined, 'etsy fees: with nothing in the ledger yet, fees must stay pending and unset');
    // Fees arrive: transaction fees per line, a renewal, Etsy-remitted tax (ignored), an unrelated fee (ignored);
    // no processing line in the ledger, so the Payment's processing fee is used.
    ledger = [
      { ledger_type: 'transaction', reference_id: '71', amount: -585 },        // 6.5% of $90
      { ledger_type: 'transaction', reference_id: '72', amount: -195 },
      { ledger_type: 'renew_sold_auto', reference_id: '5001', amount: -40 },
      { ledger_type: 'renew_sold_auto', reference_id: '5999', amount: -20 },
      { ledger_type: 'sales_tax', reference_id: '9001', amount: -900 },
      { ledger_type: 'listing', reference_id: '5555', amount: -20 },
      { ledger_type: 'sale', reference_id: '9001', amount: 12000 },
    ];
    payments = { 9001: { amount_fees: { amount: 385, divisor: 100 } } };
    await handler({ task: 'recurring' });
    const m = sales.get('sync_etsy_9001');
    check(m?.feesDone === true && m.feesCents === 1225 && !m.feesPartial, `etsy fees: expected 1225 cents, done (got ${m?.feesCents}, done ${m?.feesDone})`);
    const feeSets = sends((x) => x.name === 'UpdateCommand' && x.input.TableName === 'dna-sales' && x.input.UpdateExpression === 'SET etsyFees = :f');
    const share = Object.fromEntries(feeSets.map((x) => [x.input.Key.id, x.input.ExpressionAttributeValues[':f']]));
    check(Math.abs((share.etsy_9001_0 + share.etsy_9001_1 + share.etsy_9001_2) - 12.25) < 1e-9 && share.etsy_9001_0 > share.etsy_9001_2,
      `etsy fees: shares must add to $12.25 and follow price: ${JSON.stringify(share)}`);
    check(feeSets.every((x) => x.input.ConditionExpression === 'attribute_exists(id)'), 'etsy fees: a fee write must never recreate a deleted sale');
    // Editing an Etsy sale in admin keeps its Etsy fields.
    sales.set('etsy_9001_0', { ...sales.get('etsy_9001_0'), etsyFees: 4.9 });
    await handler(event('PUT', '/admin/paintings/p1/sales/etsy_9001_0', { token: ENV.ADMIN_TOKEN, body: { date: '2026-12-01', type: 'large', channel: 'etsy', price: 46 } }));
    const ed = sales.get('etsy_9001_0');
    check(ed?.price === 46 && ed.etsyFees === 4.9 && ed.etsyReceipt === '9001' && ed.shipState === 'CO', `etsy: editing a sale must keep its Etsy fields: ${JSON.stringify(ed)}`);
    // Second run: markers stop re-logging, even after a synced sale is deleted in admin.
    sales.delete('etsy_9001_0');
    const before = sends((x) => x.name === 'UpdateCommand').length;
    const s2 = await handler({ task: 'recurring' });
    check(s2.etsyLogged === 0 && !sales.has('etsy_9001_0') && sends((x) => x.name === 'UpdateCommand').length === before, 'etsy sync: a handled receipt must never be logged again');
    // Etsy down: the scheduled run still finishes.
    global.fetch = async () => { throw new Error('etsy down'); };
    const s3 = await handler({ task: 'recurring' });
    check(s3.etsyLogged === 0 && typeof s3.generated === 'number', 'etsy sync: an Etsy failure must not break the scheduled run');
    global.fetch = realFetch;
  }

  // ── 7. Etsy duplicate videos: report by default, delete keeps the first, never touches other listings ──
  {
    const realFetch = global.fetch;
    const calls = [];
    const videos = { 5001: [{ video_id: 30 }, { video_id: 10 }, { video_id: 20 }], 5002: [{ video_id: 40 }] };
    global.fetch = async (url, opts) => {
      const u = String(url), m = (opts?.method || 'GET');
      calls.push(m + ' ' + u);
      const reply = (j, status = 200) => ({ ok: true, status, text: async () => (j == null ? '' : JSON.stringify(j)) });
      const g = u.match(/\/v3\/application\/listings\/(\d+)\/videos$/);
      if (g && m === 'GET') return reply({ results: videos[g[1]] || [] });
      const d = u.match(/\/shops\/777\/listings\/(\d+)\/videos\/(\d+)$/);
      if (d && m === 'DELETE') { videos[d[1]] = videos[d[1]].filter((v) => String(v.video_id) !== d[2]); return reply(null, 204); }
      throw new Error('unexpected Etsy call ' + m + ' ' + u);
    };
    stubs.reset();
    const et = stubs.table('dna-etsy');
    et.set('tokens', { id: 'tokens', shopId: 777, accessToken: 'at', refreshToken: 'rt', expiresAt: Date.now() + 3600e3 });
    et.set('listing_SQ1', { id: 'listing_SQ1', listingId: 5001 });
    et.set('listing_SQ2', { id: 'listing_SQ2', listingId: 5002 });
    const run = async (payload) => {
      const st = 'vd' + Math.random().toString(36).slice(2) + 'xxxxxxxxxxxxxxxxxxxx';
      et.set(`task_${st}`, { id: `task_${st}`, action: 'videodedupe', payload: JSON.stringify(payload), createdAt: Date.now() });
      return handler(event('GET', '/admin/etsy/task', { query: { state: st } }));
    };
    const r1 = await run({});
    const j1 = JSON.parse(r1.body).result;
    check(r1.statusCode === 200 && j1.dryRun === true && j1.withDuplicates === 1 && !calls.some((c) => c.startsWith('DELETE')),
      `videodedupe: default must only report (got ${r1.statusCode} ${r1.body.slice(0, 160)})`);
    const r2 = await run({ dryRun: false });
    const j2 = JSON.parse(r2.body).result;
    check(r2.statusCode === 200 && videos[5001].length === 1 && videos[5001][0].video_id === 10 && videos[5002].length === 1,
      `videodedupe: must keep the first video and leave single-video listings alone: ${JSON.stringify(videos)} ${r2.body.slice(0, 160)}`);
    check(JSON.stringify(j2.report[0].deleted) === '[20,30]', 'videodedupe: deleted list wrong');
    const r3 = await run({ listingIds: [9999], dryRun: false });
    check(r3.statusCode === 502 && /not one of our listings/.test(r3.body), `videodedupe: foreign listing must be refused (got ${r3.statusCode})`);
    global.fetch = realFetch;
  }

  // ── 8. Instagram: routes are admin-only, queue add/edit/delete, posting from the queue, catalog fallback ──
  {
    stubs.secretValues['dna/meta'] = { appId: 'meta-app-test', appSecret: 'meta-secret-test', configId: 'cfg-test' };
    for (const [m, p] of [['GET', '/admin/instagram'], ['POST', '/admin/instagram/connect'], ['POST', '/admin/instagram/upload-url'],
      ['POST', '/admin/instagram/queue'], ['PUT', '/admin/instagram/queue/q_1'], ['DELETE', '/admin/instagram/queue/q_1'],
      ['POST', '/admin/instagram/post-now']]) {
      stubs.reset();
      const r = await handler(event(m, p, { body: {} }));
      check(r.statusCode === 401 && stubs.log.length === 0, `instagram: ${m} ${p} must be 401 without a token (got ${r.statusCode})`);
      const rj = await handler(event(m, p, { token: ENV.JILL_TOKEN, body: {} }));
      check(rj.statusCode === 401, `instagram: ${m} ${p} must reject Jill's token`);
    }
    const A = { token: ENV.ADMIN_TOKEN };
    stubs.reset();
    const ig = stubs.table('dna-instagram');
    const bad = await handler(event('POST', '/admin/instagram/queue', { ...A, body: { key: 'receipts/x.jpg' } }));
    check(bad.statusCode === 400 && ig.size === 0, 'instagram: a key outside instagram/ must be refused');
    const up = JSON.parse((await handler(event('POST', '/admin/instagram/upload-url', { ...A, body: {} }))).body);
    check(/^instagram\/\d+_[A-Za-z0-9_-]+\.jpg$/.test(up.key) && up.uploadUrl, `instagram: upload-url key ${up.key}`);
    const add = JSON.parse((await handler(event('POST', '/admin/instagram/queue', { ...A, body: { key: up.key, caption: 'New piece' } }))).body);
    check(add.item?.url === `https://davidnicholsonart.com/${up.key}` && ig.has(add.item.id), 'instagram: queue add');
    await handler(event('PUT', `/admin/instagram/queue/${add.item.id}`, { ...A, body: { caption: 'New piece, in progress' } }));
    check(ig.get(add.item.id).caption === 'New piece, in progress', 'instagram: caption edit');
    const nf = await handler(event('DELETE', '/admin/instagram/queue/tokens', A));
    check(nf.statusCode === 404 && true, 'instagram: delete must only touch queue rows');

    // connect: returns Meta's dialog with config_id; callback refuses an unknown state
    const con = JSON.parse((await handler(event('POST', '/admin/instagram/connect', A))).body);
    check(/^https:\/\/www\.facebook\.com\/v27\.0\/dialog\/oauth\?/.test(con.url) && /config_id=cfg-test/.test(con.url) && [...ig.keys()].some(k => k.startsWith('pending_')), 'instagram: connect url');
    const cb = await handler(event('GET', '/admin/instagram/callback', { query: { state: 'x'.repeat(30), code: 'c' } }));
    check(cb.statusCode === 400 && !ig.has('tokens'), 'instagram: callback with unknown state must do nothing');

    // callback with a real pending state stores the token and account
    const realFetch = global.fetch;
    const calls = [];
    let mediaN = 0;
    const carouselBodies = [];
    global.fetch = async (url, opts) => {
      const u = String(url); calls.push((opts?.method || 'GET') + ' ' + u);
      if (opts?.body) carouselBodies.push(new URLSearchParams(opts.body));
      const reply = (j) => ({ ok: true, status: 200, text: async () => JSON.stringify(j) });
      if (u.includes('/oauth/access_token')) return reply({ access_token: 'sys-token', token_type: 'bearer' });
      if (u.includes('/me/assigned_instagram_accounts')) return reply({ data: [{ id: '1784', username: 'davidnicholsonart' }] });
      if (/\/1784\/media$/.test(u)) { const b = new URLSearchParams(opts.body); if (/bad\.jpg/.test(b.get('image_url'))) return { ok: false, status: 400, text: async () => JSON.stringify({ error: { message: 'aspect ratio' } }) }; return reply({ id: `c${++mediaN}` }); }
      if (/\/c\d+\?/.test(u)) return reply({ status_code: 'FINISHED' });
      if (/\/1784\/media_publish$/.test(u)) return reply({ id: `m${mediaN}` });
      if (/\/m\d+\?/.test(u)) return reply({ permalink: 'https://www.instagram.com/p/test/' });
      throw new Error('unexpected fetch ' + u);
    };
    const realFetch2 = global.fetch;
    const st = [...ig.keys()].find(k => k.startsWith('pending_')).slice(8);
    const cb2 = await handler(event('GET', '/admin/instagram/callback', { query: { state: st, code: 'c' } }));
    const tok = ig.get('tokens');
    check(cb2.statusCode === 200 && tok?.accessToken === 'sys-token' && tok.igUserId === '1784' && tok.expiresAt === null && !ig.has(`pending_${st}`), `instagram: callback stores token ${cb2.statusCode}`);
    check(calls.some(c => c.includes('client_secret=meta-secret-test') && c.includes('redirect_uri=')), 'instagram: code exchange uses app secret and redirect_uri');

    // scheduled run: oldest queued photo goes first, queue row removed, post logged; a second run is held off
    const r1 = await handler({ task: 'instagram' });
    check(r1.posted === 'upload' && !ig.has(add.item.id) && [...ig.values()].some(i => i.id.startsWith('post_') && i.permalink && i.caption === 'New piece, in progress\n\n#kcart #kansascityartist #originalart #painting'), `instagram: post from queue ${JSON.stringify(r1)}`);
    const r2 = await handler({ task: 'instagram' });
    check(r2.skipped === 'posted recently', 'instagram: no second post inside 12 hours');
    const rf = await handler({ task: 'instagram', force: true });
    check(rf.skipped !== 'posted recently', 'instagram: force skips the 12 hour guard');
    for (const [k, v] of ig) if (k.startsWith('post_') && v.source === 'catalog') ig.delete(k);

    // empty queue → catalog painting with the template caption; a painting Instagram refuses is skipped
    for (const [k, v] of ig) if (k.startsWith('post_')) ig.set(k, { ...v, postedAt: '2026-01-01T00:00:00.000Z' });
    const realReq = https.request;
    https.request = (opts, cbk) => {
      const res = { statusCode: 200, headers: {}, _h: {}, on(ev, fn) { this._h[ev] = fn; } };
      let reply = '{}';
      if (/catalog\/list\?types=ITEM/.test(opts.path)) reply = JSON.stringify({ objects: [
        { id: 'SQ1', created_at: '2026-01-01', item_data: { name: 'Bad Shape', image_ids: ['I1'], variations: [] } },
        { id: 'SQ2', created_at: '2026-01-02', item_data: { name: 'Off Maple Street', image_ids: ['I2'], variations: [] },
          custom_attribute_values: { a: { name: 'Medium', string_value: 'Oil on canvas' }, b: { name: 'Width', string_value: '18' }, c: { name: 'Height', string_value: '24' }, d: { name: 'Original Available', boolean_value: true } } },
        { id: 'SQ3', created_at: '2026-01-03', item_data: { name: 'Sold One', image_ids: ['I2'], variations: [] },
          custom_attribute_values: { b: { name: 'Width', string_value: '30' }, c: { name: 'Height', string_value: '40' }, d: { name: 'Original Available', boolean_value: false } } },
      ] });
      else if (/catalog\/list\?types=IMAGE/.test(opts.path)) reply = JSON.stringify({ objects: [
        { id: 'I1', image_data: { url: 'https://img.example/bad.jpg' } }, { id: 'I2', image_data: { url: 'https://img.example/good.jpg' } }] });
      return { on() {}, write() {}, end() { cbk(res); setImmediate(() => { res._h.data?.(reply); res._h.end?.(); }); } };
    };
    ig.set('tags_SQ2', { id: 'tags_SQ2', tags: ['#oilpainting', '#cityscape'] });
    // make the refused painting come first
    const realRandom = Math.random; let n = 0; Math.random = () => [0.9, 0.1][n++ % 2]; // product list is newest first, so SQ2 draws first
    const r3 = await handler({ task: 'instagram' });
    Math.random = realRandom; https.request = realReq;
    const logs = [...ig.values()].filter(i => i.id.startsWith('post_') && i.source === 'catalog');
    check(!logs.some(l => l.squareId === 'SQ3'), 'instagram: catalog fallback skips sold originals');
    check(r3.posted === 'catalog' && r3.squareId === 'SQ2' && logs.some(l => l.squareId === 'SQ1' && l.skip) &&
      logs.some(l => l.squareId === 'SQ2' && l.caption === 'Off Maple Street\nOil on canvas, 18×24 in.\n\n#kcart #kansascityartist #oilpainting #cityscape'),
      `instagram: catalog fallback ${JSON.stringify(r3)} ${JSON.stringify(logs.map(l => [l.squareId, l.caption, l.error]))}`);

    // carousel: three photos post as one carousel (children, then CAROUSEL container), caption only on the parent
    calls.length = 0; global.fetch = realFetch2;
    const keys = ['instagram/1_aaa.jpg', 'instagram/2_bbb.jpg', 'instagram/3_ccc.jpg'];
    const tooMany = await handler(event('POST', '/admin/instagram/queue', { ...A, body: { keys: Array(11).fill(keys[0]) } }));
    check(tooMany.statusCode === 400, 'instagram: more than 10 photos must be refused');
    const car = JSON.parse((await handler(event('POST', '/admin/instagram/queue', { ...A, body: { keys, caption: 'Studio, three views #studio' } }))).body);
    check(car.item?.urls?.length === 3, 'instagram: carousel queue item keeps 3 urls');
    for (const [k, v] of ig) if (k.startsWith('post_')) ig.set(k, { ...v, postedAt: '2026-01-01T00:00:00.000Z' });
    const rc = await handler({ task: 'instagram' });
    const kidCalls = calls.filter(c => c.startsWith('POST') && /\/1784\/media$/.test(c));
    check(rc.posted === 'upload' && kidCalls.length === 4 && carouselBodies.some(b => b.get('media_type') === 'CAROUSEL' && b.get('children').split(',').length === 3 && b.get('caption') === 'Studio, three views #studio') &&
      carouselBodies.filter(b => b.get('is_carousel_item') === 'true').every(b => !b.get('caption')), `instagram: carousel publish ${JSON.stringify(rc)} ${kidCalls.length}`);
    // video upload: one video only; posts as a Reel with the upload caption
    const vu = JSON.parse((await handler(event('POST', '/admin/instagram/upload-url', { ...A, body: { contentType: 'video/quicktime' } }))).body);
    check(/\.mov$/.test(vu.key), 'instagram: video upload key keeps its type');
    const badType = await handler(event('POST', '/admin/instagram/upload-url', { ...A, body: { contentType: 'application/pdf' } }));
    check(badType.statusCode === 400, 'instagram: other file types refused');
    const mixed = await handler(event('POST', '/admin/instagram/queue', { ...A, body: { keys: [vu.key, 'instagram/1_aaa.jpg'] } }));
    check(mixed.statusCode === 400, 'instagram: a video cannot join a carousel');
    await handler(event('POST', '/admin/instagram/queue', { ...A, body: { keys: [vu.key], caption: 'Time-lapse' } }));
    for (const [k, v] of ig) if (k.startsWith('post_')) ig.set(k, { ...v, postedAt: '2026-01-01T00:00:00.000Z' });
    carouselBodies.length = 0;
    const rv = await handler({ task: 'instagram' });
    check(rv.posted === 'upload' && carouselBodies.some(b => b.get('media_type') === 'REELS' && /\.mov$/.test(b.get('video_url')) && /^Time-lapse\n\n#kcart #kansascityartist #(originalart|contemporaryart|modernart|midwestart) #painting$/.test(b.get('caption'))),
      `instagram: video upload posts as a Reel ${JSON.stringify(rv)} ${JSON.stringify(carouselBodies.map(b => Object.fromEntries(b)).slice(-3))}`);

    // catalog alternation: the last catalog post was an image, so the next one is the painting's video
    for (const [k, v] of ig) if (k.startsWith('post_')) ig.set(k, { ...v, postedAt: '2026-01-01T00:00:00.000Z' });
    ig.set('post_1', { id: 'post_1', source: 'catalog', kind: 'image', squareId: 'ZZ', postedAt: '2026-01-01T00:00:00.000Z' });
    https.request = (opts, cbk) => {
      const res = { statusCode: 200, headers: {}, _h: {}, on(ev, fn) { this._h[ev] = fn; } };
      let reply = '{}';
      if (/catalog\/list\?types=ITEM/.test(opts.path)) reply = JSON.stringify({ objects: [{ id: 'SQ9', created_at: '2026-01-03', item_data: { name: 'Johnson Drive, 6:01 am', image_ids: ['I9'], variations: [] } }] });
      else if (/catalog\/list\?types=IMAGE/.test(opts.path)) reply = JSON.stringify({ objects: [{ id: 'I9', image_data: { url: 'https://img.example/jd.jpg' } }] });
      return { on() {}, write() {}, end() { cbk(res); setImmediate(() => { res._h.data?.(reply); res._h.end?.(); }); } };
    };
    carouselBodies.length = 0;
    const rcv = await handler({ task: 'instagram' });
    const mailBefore = sends((x) => x.name === 'SendEmailCommand').length;
    https.request = realReq;
    check(rcv.posted === 'catalog' && rcv.kind === 'video' && carouselBodies.some(b => b.get('video_url') === 'https://davidnicholsonart.com/reel-videos/johnson-drive-601-am.mp4'),
      `instagram: catalog alternates to the painting video ${JSON.stringify(rcv)}`);
    check(sends((x) => x.name === 'SendEmailCommand').length === mailBefore, 'instagram: a successful post sends no email');

    // eligibility check reads the account and catalogs
    const chk = await handler({ task: 'instagram-check' });
    check(chk && ('account' in chk || 'accountError' in chk), 'instagram: check task answers');
    global.fetch = realFetch;

    // not connected → nothing happens
    stubs.reset();
    // post now: runs once, refuses while another run holds the lock, releases the lock afterward
    stubs.table('dna-instagram').set('postlock', { id: 'postlock', startedAt: Date.now() });
    const pn1 = await handler(event('POST', '/admin/instagram/post-now', { token: ENV.ADMIN_TOKEN }));
    check(pn1.statusCode === 409, `instagram: post now refuses while a post is in progress (got ${pn1.statusCode})`);
    stubs.table('dna-instagram').set('postlock', { id: 'postlock', startedAt: Date.now() - 10 * 60 * 1000 });
    const pn2 = await handler(event('POST', '/admin/instagram/post-now', { token: ENV.ADMIN_TOKEN }));
    check(pn2.statusCode === 200 && JSON.parse(pn2.body).skipped === 'not connected' && !stubs.table('dna-instagram').has('postlock'),
      `instagram: post now takes a stale lock, runs, and releases it (${pn2.statusCode} ${pn2.body})`);
    stubs.reset();
    const r4 = await handler({ task: 'instagram' });
    check(r4.skipped === 'not connected', 'instagram: no token means no post');
    check(sends((x) => x.name === 'SendEmailCommand' && /Instagram post failed/.test(JSON.stringify(x.input))).length === 1,
      'instagram: a run that posts nothing emails David');
  }

  // ── 8b. Facebook Page and Threads cross-posting (Dec 6 2026) ──
  {
    stubs.reset();
    stubs.secretValues['dna/meta'] = { appId: 'meta-app-test', appSecret: 'meta-secret-test', configId: 'cfg-test', threadsAppId: 'th-app', threadsAppSecret: 'th-secret' };
    const ig = stubs.table('dna-instagram');
    const A = { token: ENV.ADMIN_TOKEN };
    const realFetch = global.fetch;
    const calls = [];
    let fbFail = false, thFail = false, reelFail = false, bsFail = false; const bsCalls = [];
    let carRefuse = 0;
    stubs.secretValues['dna/bluesky'] = { handle: 'davidnicholsonart.com', appPassword: 'app-pw' };
    global.fetch = async (url, opts) => {
      const u = String(url), m = opts?.method || 'GET';
      const body = typeof opts?.body === 'string' ? new URLSearchParams(opts.body) : null;
      calls.push({ m, u, body, headers: opts?.headers || {} });
      const reply = (j, status = 200) => ({ ok: status < 300, status, text: async () => JSON.stringify(j), json: async () => j });
      // Instagram
      if (u.includes('graph.facebook.com') && u.includes('/oauth/access_token')) return reply({ access_token: 'sys-token' });
      if (u.includes('/me/assigned_instagram_accounts')) return reply({ data: [{ id: '1784', username: 'davidnicholsonart' }] });
      if (u.includes('/me/accounts')) return reply({ data: [{ id: 'PG1', name: 'David Nicholson Art', access_token: 'page-token' }] });
      if (/\/1784\/media$/.test(u)) return reply({ id: 'c1' });
      if (/facebook\.com\/v27\.0\/c1\?/.test(u)) return reply({ status_code: 'FINISHED' });
      if (/\/1784\/media_publish$/.test(u)) return reply({ id: 'm1' });
      if (/facebook\.com\/v27\.0\/m1\?/.test(u)) return reply({ permalink: 'https://www.instagram.com/p/x/' });
      // Facebook Page
      if (/\/PG1\/photos$/.test(u)) { if (fbFail) return reply({ error: { message: 'token invalid' } }, 400); return reply(body.get('published') === 'false' ? { id: `ph${calls.length}` } : { id: 'ph1', post_id: 'PG1_99' }); }
      if (/\/PG1\/feed$/.test(u)) return reply({ id: 'PG1_100' });
      if (/\/PG1\/video_reels$/.test(u)) return reply(body.get('upload_phase') === 'start' ? { video_id: 'V1', upload_url: 'x' } : { success: true });
      if (u.startsWith('https://rupload.facebook.com/video-upload/v27.0/V1')) return reellFail(reply);
      if (/\/PG1\/videos$/.test(u)) return reply({ id: 'V2' });
      // Threads
      if (u === 'https://graph.threads.net/oauth/access_token') return reply({ access_token: 'th-short', user_id: 'TU1' });
      if (u.startsWith('https://graph.threads.net/access_token?')) return reply({ access_token: 'th-long', expires_in: 5184000 });
      if (u.startsWith('https://graph.threads.net/refresh_access_token?')) return reply({ access_token: 'th-refreshed', expires_in: 5184000 });
      if (u.startsWith('https://graph.threads.net/v1.0/me?')) return reply({ id: 'TU1', username: 'dave_nichol_son' });
      if (/threads\.net\/v1\.0\/TU1\/threads$/.test(u) && body.get('media_type') === 'CAROUSEL' && carRefuse > 0) { carRefuse--; return reply({ error: { message: 'Invalid parameter', error_user_msg: 'The children with IDs 1 are invalid, nonexistent, or expired.' } }, 400); }
      if (/threads\.net\/v1\.0\/TU1\/threads$/.test(u)) { if (thFail) return reply({ error: { message: 'threads down' } }, 500); return reply({ id: `tc${calls.length}` }); }
      if (/threads\.net\/v1\.0\/tc\d+\?/.test(u)) return reply({ status: 'FINISHED' });
      if (/threads\.net\/v1\.0\/TU1\/threads_publish$/.test(u)) return reply({ id: 'TP1' });
      if (/threads\.net\/v1\.0\/TP1\?/.test(u)) return reply({ permalink: 'https://www.threads.net/@dave_nichol_son/post/x' });
      // Bluesky
      if (u === 'https://bsky.social/xrpc/com.atproto.server.createSession') { bsCalls.push(['session', JSON.parse(opts.body)]); return reply({ did: 'did:plc:x', handle: 'davidnicholsonart.com', accessJwt: 'bj', didDoc: { service: [{ id: '#atproto_pds', serviceEndpoint: 'https://pds.example' }] } }); }
      if (u === 'https://pds.example/xrpc/com.atproto.repo.uploadBlob') { bsCalls.push(['blob', opts.headers.Authorization]); return reply({ blob: { $type: 'blob', ref: { $link: 'b1' }, mimeType: 'image/jpeg', size: 10 } }); }
      if (u === 'https://pds.example/xrpc/com.atproto.repo.createRecord') { bsCalls.push(['post', JSON.parse(opts.body)]); return bsFail ? reply({ message: 'bsky down' }, 500) : reply({ uri: 'at://did:plc:x/app.bsky.feed.post/3kabc' }); }
      if (/davidnicholsonart\.com\/bsky\//.test(u) || /\.jpg$/.test(u) || /instagram\//.test(u)) return { ok: true, status: 200, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => new Uint8Array([0xFF, 0xD8, 0xFF, 0xC0, 0, 17, 8, 0, 50, 0, 40, 3]).buffer, json: async () => ({}) };
      throw new Error('unexpected fetch ' + m + ' ' + u);
    };
    function reellFail(reply) { return reelFail ? reply({ success: false, debug_info: { message: 'aspect' } }, 400) : reply({ success: true }); }

    // routes are admin-only
    const un = await handler(event('POST', '/admin/threads/connect', {}));
    check(un.statusCode === 401, 'threads: connect must be 401 without a token');
    // Instagram connect also stores the Facebook Page
    await handler(event('POST', '/admin/instagram/connect', A));
    const st = [...ig.keys()].find(k => k.startsWith('pending_')).slice(8);
    await handler(event('GET', '/admin/instagram/callback', { query: { state: st, code: 'c' } }));
    check(ig.get('tokens')?.fbPageId === 'PG1' && ig.get('tokens')?.fbPageToken === 'page-token', 'facebook: the Page comes with the Instagram login');
    // Threads connect and callback
    const tc = JSON.parse((await handler(event('POST', '/admin/threads/connect', A))).body);
    check(/^https:\/\/threads\.com\/oauth\/authorize\?/.test(tc.url) && /client_id=th-app/.test(tc.url) && /threads_content_publish/.test(tc.url), `threads: connect url ${tc.url}`);
    const bad = await handler(event('GET', '/admin/threads/callback', { query: { state: 'y'.repeat(30), code: 'c' } }));
    check(bad.statusCode === 400 && !ig.has('threads'), 'threads: callback with unknown state must do nothing');
    const tst = [...ig.keys()].find(k => k.startsWith('thpending_')).slice(10);
    const tcb = await handler(event('GET', '/admin/threads/callback', { query: { state: tst, code: 'abc#_' } }));
    const th = ig.get('threads');
    check(tcb.statusCode === 200 && th?.accessToken === 'th-long' && th.userId === 'TU1' && th.username === 'dave_nichol_son' && !ig.has(`thpending_${tst}`), `threads: callback stores the long-lived token (${tcb.statusCode})`);
    check(calls.some(c => c.u === 'https://graph.threads.net/oauth/access_token' && c.body.get('code') === 'abc' && c.body.get('client_secret') === 'th-secret'), 'threads: code exchange strips #_ and uses the Threads secret');
    const adm = JSON.parse((await handler(event('GET', '/admin/instagram', A))).body);
    check(adm.facebook?.page === 'David Nicholson Art' && adm.threads?.username === 'dave_nichol_son', 'admin: shows Facebook and Threads');

    // a queued photo posts to all three; Threads text drops the hashtag line and takes the first tag as its topic
    const up = JSON.parse((await handler(event('POST', '/admin/instagram/upload-url', { ...A, body: {} }))).body);
    await handler(event('POST', '/admin/instagram/queue', { ...A, body: { key: up.key, caption: 'New piece' } }));
    ig.set('threads', { ...ig.get('threads'), refreshedAt: Date.now() - 2 * 86400000 });
    calls.length = 0;
    const r1 = await handler({ task: 'instagram' });
    const thBody = calls.find(c => /TU1\/threads$/.test(c.u))?.body;
    check(r1.posted === 'upload' && r1.fb?.permalink === 'https://www.facebook.com/PG1/posts/99' && r1.th?.permalink?.includes('threads.net'), `cross-post: photo to all three ${JSON.stringify(r1)}`);
    check(thBody?.get('text') === 'New piece' && thBody?.get('topic_tag') === 'kcart' && thBody?.get('media_type') === 'IMAGE', `threads: text and topic ${thBody && JSON.stringify(Object.fromEntries(thBody))}`);
    check(calls.find(c => /PG1\/photos$/.test(c.u))?.body.get('message') === 'New piece\n\n#kcart #kansascityartist #originalart #painting', 'facebook: same caption as Instagram');
    check(calls.find(c => /PG1\/photos$/.test(c.u))?.body.get('access_token') === 'page-token', 'facebook: posts with the Page token');
    check(ig.get('threads').accessToken === 'th-refreshed', 'threads: a token a day old is refreshed on the run');
    const log1 = [...ig.values()].find(i => i.id.startsWith('post_') && i.fb);
    check(log1?.fb?.id && log1?.th?.id, 'cross-post: results logged on the post row');
    check(sends((x) => x.name === 'SendEmailCommand').length === 0, 'cross-post: success sends no email');
    const bsPost = bsCalls.find(c => c[0] === 'post')?.[1];
    check(r1.bs?.permalink === 'https://bsky.app/profile/davidnicholsonart.com/post/3kabc' && bsCalls[0]?.[1]?.password === 'app-pw' && bsCalls.some(c => c[0] === 'blob' && c[1] === 'Bearer bj'), `bluesky: photo posted with the app password ${JSON.stringify(r1.bs)}`);
    check(bsPost?.repo === 'did:plc:x' && bsPost.record.text.startsWith('New piece') && bsPost.record.embed?.images?.[0]?.aspectRatio?.width === 40 && bsPost.record.embed.images[0].aspectRatio.height === 50, `bluesky: record with image and aspect ratio ${JSON.stringify(bsPost?.record?.embed)}`);
    check(bsPost.record.facets.some(f => f.features[0].tag === 'kcart'), 'bluesky: hashtags are tag facets');
    const lf = bsPost.record.facets.find(f => f.features[0].$type === 'app.bsky.richtext.facet#link');
    const bytes = new TextEncoder().encode(bsPost.record.text);
    check(lf && lf.features[0].uri.includes('utm_source=bluesky') && new TextDecoder().decode(bytes.slice(lf.index.byteStart, lf.index.byteEnd)) === 'davidnicholsonart.com' && bsPost.record.text.endsWith('\n\ndavidnicholsonart.com'), `bluesky: new work links the homepage, tagged ${JSON.stringify(lf)}`);

    // a carousel posts as one Facebook post with attached photos and one Threads carousel
    const keys = ['instagram/1_aaa.jpg', 'instagram/2_bbb.jpg'];
    await handler(event('POST', '/admin/instagram/queue', { ...A, body: { keys, caption: 'Two views' } }));
    for (const [k, v] of ig) if (k.startsWith('post_')) ig.set(k, { ...v, postedAt: '2026-01-01T00:00:00.000Z' });
    calls.length = 0;
    carRefuse = 1; process.env.TH_RETRY_MS = '5';
    const r2 = await handler({ task: 'instagram' });
    check(r2.th?.permalink && calls.filter(c => /TU1\/threads$/.test(c.u) && c.body.get('media_type') === 'CAROUSEL').length === 2, `threads: a refused carousel is tried again after a pause ${JSON.stringify(r2.th)}`);
    const feed = calls.find(c => /PG1\/feed$/.test(c.u))?.body;
    check(r2.posted === 'upload' && feed?.get('attached_media[1]') && feed.get('message') === 'Two views\n\n#kcart #kansascityartist #contemporaryart #painting', `facebook: multi-photo post ${feed && JSON.stringify(Object.fromEntries(feed))}`);
    check(calls.some(c => /TU1\/threads$/.test(c.u) && c.body.get('media_type') === 'CAROUSEL' && c.body.get('children').split(',').length === 2), 'threads: carousel');
    {
      carRefuse = 99;
      await handler(event('POST', '/admin/instagram/queue', { ...A, body: { keys: ['instagram/4_ddd.jpg', 'instagram/5_eee.jpg'], caption: 'Refused' } }));
      for (const [k, v] of ig) if (k.startsWith('post_')) ig.set(k, { ...v, postedAt: '2026-01-01T00:00:00.000Z' });
      calls.length = 0;
      const rr = await handler({ task: 'instagram' });
      check(rr.posted === 'upload' && /\[photos: tc\d+ FINISHED; tc\d+ FINISHED\]/.test(rr.th?.error || '') && calls.filter(c => /TU1\/threads$/.test(c.u) && c.body.get('media_type') === 'CAROUSEL').length === 4,
        `threads: refused 4 times, the error lists each photo's status ${JSON.stringify(rr.th)}`);
      carRefuse = 0;
      check(sends((x) => x.name === 'SendEmailCommand').length === 1, 'threads: a refused carousel emails once');
      for (let i = stubs.log.length - 1; i >= 0; i--) if (stubs.log[i].name === 'SendEmailCommand') stubs.log.splice(i, 1);
    }
    {
      const iCar = calls.findIndex(c => /TU1\/threads$/.test(c.u) && c.body.get('media_type') === 'CAROUSEL');
      const kids = calls[iCar].body.get('children').split(',');
      check(kids.every(k => calls.slice(0, iCar).some(c => c.u.includes(`/v1.0/${k}?`))), 'threads: each carousel photo is checked as finished before the carousel is made');
      const lg = [...ig.values()].find(i => i.id.startsWith('post_') && i.caption?.startsWith('Two views'));
      check(lg?.urls?.length === 2, 'cross-post: the log keeps every photo url for a retry');
    }

    // Facebook fails, Threads fails: Instagram still posts, the queue row is gone, one email names both
    fbFail = true; thFail = true; bsFail = true;
    await handler(event('POST', '/admin/instagram/queue', { ...A, body: { key: 'instagram/9_zzz.jpg', caption: 'Third' } }));
    for (const [k, v] of ig) if (k.startsWith('post_')) ig.set(k, { ...v, postedAt: '2026-01-01T00:00:00.000Z' });
    const r3 = await handler({ task: 'instagram' });
    check(r3.posted === 'upload' && r3.fb?.error && r3.th?.error && r3.bs?.error && !ig.has('q_9_zzz'), `cross-post: failures never block Instagram ${JSON.stringify(r3)}`);
    const mails = sends((x) => x.name === 'SendEmailCommand');
    check(mails.length === 1 && /Facebook and Threads and Bluesky post failed/.test(JSON.stringify(mails[0].input)), 'cross-post: one email names every platform');
    fbFail = false; thFail = false; bsFail = false;

    // Retry (Dec 11 2026): resends one failed site from the log; Instagram is not touched; nothing to retry is refused
    {
      const failed = [...ig.values()].find(i => i.id.startsWith('post_') && i.caption?.startsWith('Third'));
      const un = await handler(event('POST', `/admin/instagram/retry/${failed.id}`, { body: { to: 'th' } }));
      check(un.statusCode === 401, 'retry: 401 without a token');
      const unj = await handler(event('POST', `/admin/instagram/retry/${failed.id}`, { token: ENV.JILL_TOKEN, body: { to: 'th' } }));
      check(unj.statusCode === 401, "retry: rejects Jill's token");
      calls.length = 0;
      const rt = JSON.parse((await handler(event('POST', `/admin/instagram/retry/${failed.id}`, { ...A, body: { to: 'th' } }))).body);
      const after = ig.get(failed.id);
      check(rt.result?.permalink && after.th?.id === 'TP1' && after.fb?.error && after.bs?.error && !calls.some(c => /\/1784\/|PG1\//.test(c.u)) && !ig.has('postlock'),
        `retry: Threads resent, other sites and Instagram untouched ${JSON.stringify(rt)}`);
      const again = await handler(event('POST', `/admin/instagram/retry/${failed.id}`, { ...A, body: { to: 'th' } }));
      check(again.statusCode === 409, 'retry: a site that posted is not resent');
      const rfb = JSON.parse((await handler(event('POST', `/admin/instagram/retry/${failed.id}`, { ...A, body: { to: 'fb' } }))).body);
      check(rfb.result?.id && ig.get(failed.id).fb?.id, `retry: Facebook resent ${JSON.stringify(rfb)}`);
      const bad = await handler(event('POST', `/admin/instagram/retry/${failed.id}`, { ...A, body: { to: 'ig' } }));
      check(bad.statusCode === 400, 'retry: unknown site refused');
      ig.set('postlock', { id: 'postlock', startedAt: Date.now() });
      const busy = await handler(event('POST', `/admin/instagram/retry/${failed.id}`, { ...A, body: { to: 'bs' } }));
      check(busy.statusCode === 409, 'retry: waits for a post in progress');
      ig.delete('postlock');
    }

    // a video goes to Facebook as a Reel (file_url header), or as a Page video when the Reel is refused
    const vu = JSON.parse((await handler(event('POST', '/admin/instagram/upload-url', { ...A, body: { contentType: 'video/mp4' } }))).body);
    await handler(event('POST', '/admin/instagram/queue', { ...A, body: { keys: [vu.key], caption: 'Time-lapse' } }));
    for (const [k, v] of ig) if (k.startsWith('post_')) ig.set(k, { ...v, postedAt: '2026-01-01T00:00:00.000Z' });
    calls.length = 0;
    const realReels = global.fetch;
    const r4 = await handler({ task: 'instagram' });
    check(r4.fb?.permalink === 'https://www.facebook.com/reel/V1' && calls.some(c => c.u.startsWith('https://rupload') && c.headers.file_url === `https://davidnicholsonart.com/${vu.key}`), `facebook: video as a Reel ${JSON.stringify(r4.fb)}`);
    check(calls.some(c => /TU1\/threads$/.test(c.u) && c.body.get('media_type') === 'VIDEO'), 'threads: video');
    reelFail = true;
    await handler(event('POST', '/admin/instagram/queue', { ...A, body: { keys: [vu.key.replace('.mp4', 'b.mp4')], caption: 'Wide' } }));
    for (const [k, v] of ig) if (k.startsWith('post_')) ig.set(k, { ...v, postedAt: '2026-01-01T00:00:00.000Z' });
    const r5 = await handler({ task: 'instagram' });
    check(r5.fb?.id === 'V2', `facebook: a refused Reel posts as a Page video ${JSON.stringify(r5.fb)}`);
    reelFail = false;

    // Instagram fails: nothing goes to Facebook or Threads
    global.fetch = async (url, opts) => /\/1784\/media$/.test(String(url)) ? { ok: false, status: 400, text: async () => '{"error":{"message":"nope"}}' } : realReels(url, opts);
    await handler(event('POST', '/admin/instagram/queue', { ...A, body: { key: 'instagram/8_yyy.jpg', caption: 'Fourth' } }));
    for (const [k, v] of ig) if (k.startsWith('post_')) ig.set(k, { ...v, postedAt: '2026-01-01T00:00:00.000Z' });
    calls.length = 0;
    const r6 = await handler({ task: 'instagram' });
    check(r6.failed === 'upload' && !calls.some(c => /PG1\/|threads_publish/.test(c.u)), 'cross-post: an Instagram failure posts nothing elsewhere');

    // an expired Threads connection: Instagram and Facebook still post; Threads reports the expiry
    global.fetch = realReels;
    ig.delete('q_8_yyy');
    ig.set('threads', { ...ig.get('threads'), expiresAt: Date.now() - 1000 });
    await handler(event('POST', '/admin/instagram/queue', { ...A, body: { key: 'instagram/7_xxx.jpg', caption: 'Fifth' } }));
    for (const [k, v] of ig) if (k.startsWith('post_')) ig.set(k, { ...v, postedAt: '2026-01-01T00:00:00.000Z' });
    const r7 = await handler({ task: 'instagram' });
    check(r7.posted === 'upload' && r7.fb?.id && /expired/.test(r7.th?.error || ''), `threads: expired connection reported ${JSON.stringify(r7)}`);
    global.fetch = realFetch;
  }

  // ── 9. Etsy originals (Dec 3 2026): draft at site price with box size, sync ends/relists/reprices, original sale logs as type original ──
  {
    const realFetch = global.fetch, realReq = https.request;
    const calls = [];
    let receipts = [];
    const etsyState = { 6001: { state: 'active', price: 80000 }, 6002: { state: 'active', price: 80000 }, 6003: { state: 'inactive', price: 50000 }, 6004: { state: 'draft', price: 70000 } };
    const attrs = (avail, w, h) => ({ a: { name: 'Original Available', boolean_value: avail }, b: { name: 'Width', string_value: String(w) }, c: { name: 'Height', string_value: String(h) } });
    const items = [
      { id: 'SQA', item_data: { name: 'Apparition', variations: [] }, custom_attribute_values: attrs(true, 20, 24) },   // rate 1.25 → $600
      { id: 'SQB', item_data: { name: 'Gallery One', variations: [] }, custom_attribute_values: attrs(true, 22, 28) },  // at gallery
      { id: 'SQC', item_data: { name: 'Back Home', variations: [] }, custom_attribute_values: attrs(true, 18, 24) },    // $550, was ended by sync
      { id: 'SQD', item_data: { name: 'Sold Now', variations: [] }, custom_attribute_values: attrs(false, 22, 28) },    // toggle off, draft
      { id: 'SQE', item_data: { name: 'Fast Eddy', variations: [] }, custom_attribute_values: attrs(true, 37, 33) },   // no box
    ];
    https.request = (opts, cbk) => {
      const res = { statusCode: 200, headers: {}, _h: {}, on(ev, fn) { this._h[ev] = fn; } };
      let reply = '{}';
      if (/catalog\/list\?types=ITEM/.test(opts.path)) reply = JSON.stringify({ objects: items });
      else if (/catalog\/list\?types=IMAGE/.test(opts.path)) reply = JSON.stringify({ objects: [] });
      return { on() {}, write() {}, end() { cbk(res); setImmediate(() => { res._h.data?.(reply); res._h.end?.(); }); } };
    };
    global.fetch = async (url, opts) => {
      const u = String(url), m = opts?.method || 'GET';
      calls.push({ m, u, body: opts?.body });
      const reply = (j) => ({ ok: true, status: 200, text: async () => JSON.stringify(j) });
      if (u.includes('/listings/batch?listing_ids=')) {
        const ids = new URL(u).searchParams.get('listing_ids').split(',');
        return reply({ results: ids.filter((i) => etsyState[i]).map((i) => ({ listing_id: Number(i), title: 't' + i, state: etsyState[i].state, price: { amount: etsyState[i].price, divisor: 100 } })) });
      }
      if (m === 'POST' && /\/shops\/777\/listings$/.test(u)) return reply({ listing_id: 6100, state: 'draft', url: 'https://etsy.test/6100' });
      if (u.startsWith('https://api.etsy.com/v3/application/shops/777/receipts?')) return reply({ results: receipts });
      if (u.includes('/payment-account/')) return reply({ results: [] });
      if (m === 'PATCH') {   // like Etsy: a state change sticks, so a later read (the /originals re-check) sees it
        const id = u.split('/').pop(), b = JSON.parse(opts.body || '{}');
        if (etsyState[id] && b.state) etsyState[id].state = b.state;
        return reply({});
      }
      if (m === 'PUT' && /\/inventory$/.test(u)) return reply({});
      if (m === 'PUT' && /\/listings\/\d+\/properties\/\d+$/.test(u)) return reply({ property_id: Number(u.split('/').pop()) });
      throw new Error('unexpected Etsy call ' + m + ' ' + u);
    };
    stubs.reset();
    const et = stubs.table('dna-etsy');
    et.set('tokens', { id: 'tokens', shopId: 777, accessToken: 'at', refreshToken: 'rt', expiresAt: Date.now() + 3600e3 });
    stubs.table('dna-paintings').set('__config__', { id: '__config__', rate: 1.25 });
    stubs.table('dna-paintings').set('pA', { id: 'pA', title: 'Apparition', squareId: 'SQA', stock: { large: 2, small: 2 } });
    stubs.table('dna-paintings').set('pB', { id: 'pB', title: 'Gallery One', squareId: 'SQB', atGallery: 'Phoenix' });
    const runTask = async (action, payload) => {
      const st = 'or' + Math.random().toString(36).slice(2) + 'xxxxxxxxxxxxxxxxxxxx';
      et.set(`task_${st}`, { id: `task_${st}`, action, payload: JSON.stringify(payload), createdAt: Date.now() });
      return handler(event('GET', '/admin/etsy/task', { query: { state: st } }));
    };
    // draft: price and box come from the site data, not the payload
    const d1 = await runTask('original', { squareItemId: 'SQA', listing: { title: 'Apparition', price: 1, quantity: 9, readiness_state_id: 42 } });
    const sent = JSON.parse(calls.find((c) => c.m === 'POST').body);
    check(d1.statusCode === 200 && sent.price === 800 && sent.quantity === 1 && sent.item_length === 34 && sent.item_width === 28 && sent.item_weight === 10 && sent.item_dimensions_unit === 'in',
      `etsy original: draft must use site price + $200, qty 1 and the medium box (got ${d1.statusCode} ${JSON.stringify(sent)})`);
    const origAttrs = JSON.parse(d1.body).result?.attributes || [];
    const props = calls.filter((c) => c.m === 'PUT' && /\/properties\//.test(c.u)).map((c) => [c.u.split('/').pop(), JSON.parse(c.body)]);
    check(origAttrs.length === 5 && origAttrs.every((a) => a.ok) && props.some(([id, b]) => id === '570246213482' && b.value_ids[0] === 4128)
      && props.some(([id, b]) => id === '54142602037' && b.values[0] === '2.25' && b.scale_id === 5) && !props.some(([id]) => id === '570246213632'),
      `etsy original: draft must set Surface, Framing, Width, Height and Depth (not Mat included): ${JSON.stringify(props)}`);
    check(et.get('orig_SQA')?.listingId === 6100 && et.get('orig_SQA')?.price === 800, 'etsy original: map row orig_SQA missing');
    const d2 = await runTask('original', { squareItemId: 'SQA', listing: {} });
    check(JSON.parse(d2.body).result?.skipped === true, 'etsy original: a second draft for the same painting must be skipped');
    const d3 = await runTask('original', { squareItemId: 'SQB', listing: {} });
    check(d3.statusCode === 502 && /at a gallery/.test(d3.body), 'etsy original: an At Gallery painting must be refused');
    const d4 = await runTask('original', { squareItemId: 'SQE', listing: {} });
    check(d4.statusCode === 502 && /standard box/.test(d4.body), 'etsy original: a painting too big for the boxes must be refused');
    check(!stubs.table('dna-etsy').has('listing_SQA'), 'etsy original: must not write a print listing row');

    // sync
    et.set('orig_SQA', { id: 'orig_SQA', listingId: 6001, price: 600, readinessStateId: 42 });
    et.set('orig_SQB', { id: 'orig_SQB', listingId: 6002, price: 800 });
    et.set('orig_SQC', { id: 'orig_SQC', listingId: 6003, price: 500, endedBySync: true });
    et.set('orig_SQD', { id: 'orig_SQD', listingId: 6004, price: 700 });
    calls.length = 0;
    const dry = await runTask('originalsync', {});
    const plan = JSON.parse(dry.body).result;
    check(dry.statusCode === 200 && plan.dryRun && !calls.some((c) => c.m !== 'GET'), 'etsy originals: originalsync task must only report');
    calls.length = 0;
    await handler({ task: 'recurring' });
    const patches = calls.filter((c) => c.m === 'PATCH').map((c) => [c.u.split('/').pop(), JSON.parse(c.body).state]);
    const prices = calls.filter((c) => c.m === 'PUT').map((c) => [c.u.split('/').slice(-2)[0], JSON.parse(c.body).products[0].offerings[0]]);
    check(JSON.stringify(patches.sort()) === JSON.stringify([['6002', 'inactive'], ['6003', 'active']]),
      `etsy originals: expected At Gallery ended and returned painting relisted, got ${JSON.stringify(patches)}`);
    check(prices.length === 1 && prices[0][0] === '6003' && prices[0][1].price === 750 && prices[0][1].quantity === 1,
      `etsy originals: only the relisted one needed a new price ($550 site + $200): ${JSON.stringify(prices)}`);
    check(et.get('orig_SQB').endedBySync === true && et.get('orig_SQC').endedBySync === false, 'etsy originals: endedBySync flags not kept');
    check(!patches.some(([id]) => id === '6004'), 'etsy originals: a draft must never be published or ended');
    // the site gets an Etsy link only for listings the sync saw live, never for At Gallery
    calls.length = 0;
    const og = JSON.parse((await handler(event('GET', '/originals', {}))).body).originals;
    check(calls.some((c) => c.u.includes('/listings/batch?')) && calls.every((c) => c.m === 'GET'),
      'etsy originals: /originals must re-check listing states with reads only');
    const link = Object.fromEntries(og.map((o) => [o.id, o.etsyUrl || null]));
    check(link.SQA === 'https://www.etsy.com/listing/6001' && link.SQC === 'https://www.etsy.com/listing/6003' && link.SQB === null && link.SQE === null,
      `etsy originals: /originals links wrong: ${JSON.stringify(link)}`);
    check(et.get('orig_SQD').state === 'draft' && et.get('orig_SQB').state === 'inactive', 'etsy originals: sync must record each listing state');
    // an original sold in admin ends its active listing
    stubs.table('dna-sales').set('s1', { id: 's1', paintingId: 'pA', type: 'original', price: 600 });
    etsyState[6002].state = 'inactive'; etsyState[6003].state = 'active'; etsyState[6003].price = 75000;
    calls.length = 0;
    await handler({ task: 'recurring' });
    const p2 = calls.filter((c) => c.m === 'PATCH').map((c) => c.u.split('/').pop() + ':' + JSON.parse(c.body).state);
    check(JSON.stringify(p2) === JSON.stringify(['6001:inactive']), `etsy originals: an original sale must end its listing, got ${JSON.stringify(p2)}`);
    stubs.table('dna-sales').delete('s1');

    // an Etsy sale of an original logs as type original, with no print stock change
    receipts = [{ receipt_id: 9100, status: 'Paid', is_paid: true, create_timestamp: Date.parse('2026-12-04T18:00:00Z') / 1000, country_iso: 'US', state: 'KS',
      transactions: [{ transaction_id: 81, listing_id: 6001, title: 'Apparition, Original Oil Painting', quantity: 1, price: { amount: 60000, divisor: 100 }, variations: [] }] }];
    const before = sends((x) => x.name === 'UpdateCommand' && x.input.TableName === 'dna-paintings').length;
    await handler({ task: 'recurring' });
    const sale = stubs.table('dna-sales').get('etsy_9100_0');
    check(sale?.type === 'original' && sale.paintingId === 'pA' && sale.price === 600, `etsy originals: Etsy sale of an original must log as type original: ${JSON.stringify(sale)}`);
    const ups = sends((x) => x.name === 'UpdateCommand' && x.input.TableName === 'dna-paintings');
    check(ups.length === before, 'etsy originals: an original sale must not touch print stock ' + JSON.stringify(ups.slice(before).map((x) => x.input)));
    global.fetch = realFetch; https.request = realReq;
  }

  // ── 9. Meta ads: nothing reaches Meta for a draft until launch; launch turns things on last; a failed launch cleans up ──
  {
    const A = { token: ENV.ADMIN_TOKEN };
    const ig = stubs.table('dna-instagram');
    ig.set('tokens', { id: 'tokens', accessToken: 'tok', igUserId: '1784', fbPageId: 'PG1' });
    ig.set('ads_settings', { id: 'ads_settings', adAccountId: 'act_111', monthlyLimit: 50 });
    const draft = { id: 'ad_20261207a', status: 'draft', title: 'Blue Goose — prints', imgUrl: 'https://davidnicholsonart.com/x.jpg',
      link: 'https://davidnicholsonart.com/gallery.html?utm_source=meta', primaryText: 'oil on canvas', headline: 'prints',
      placements: 'instagram', dailyBudget: 5, days: 7, targeting: { geo_locations: { countries: ['US'] } } };
    ig.set(draft.id, { ...draft });
    const realFetch = global.fetch;
    const calls = []; let failAt = null;
    global.fetch = async (url, opts) => {
      const u = String(url), m = opts?.method || 'GET', body = new URLSearchParams(opts?.body || '');
      calls.push({ m, u, body });
      const reply = (j, okk = true) => ({ ok: okk, status: okk ? 200 : 400, text: async () => JSON.stringify(j), arrayBuffer: async () => new ArrayBuffer(4) });
      if (u === draft.imgUrl) return reply({});
      if (failAt && u.includes(failAt) && m === 'POST') return reply({ error: { message: 'nope' } }, false);
      if (/act_111\/adimages$/.test(u)) return reply({ images: { x: { hash: 'H1' } } });
      if (/act_111\/campaigns$/.test(u)) return reply({ id: 'C1' });
      if (/act_111\/adsets$/.test(u)) return reply({ id: 'S1' });
      if (/act_111\/adcreatives$/.test(u)) return reply({ id: 'CR1' });
      if (/act_111\/ads$/.test(u)) return reply({ id: 'AD1' });
      if (/\/(C1|S1)(\?|$)/.test(u)) return reply(m === 'GET' ? { effective_status: 'ACTIVE' } : { success: true });
      if (/insights/.test(u)) return reply({ data: [{ spend: '3.50', inline_link_clicks: '9' }] });
      if (/\/act_111\?/.test(u)) return reply({ name: 'DNA', currency: 'USD' });
      throw new Error('unexpected fetch ' + m + ' ' + u);
    };
    // GET lists the draft and makes no POST to Meta
    const g = JSON.parse((await handler(event('GET', '/admin/ads', A))).body);
    check(g.drafts.length === 1 && g.monthSpend === 3.5 && !calls.some(c => c.m === 'POST'), `ads: GET must list drafts and never POST to Meta ${JSON.stringify(g).slice(0, 200)}`);
    // edit range checks
    const bad = await handler(event('PUT', `/admin/ads/${draft.id}`, { ...A, body: { dailyBudget: 500 } }));
    check(bad.statusCode === 400 && ig.get(draft.id).dailyBudget === 5, 'ads: a daily budget over $50 must be refused and not saved');
    // failed launch: campaign made, then ad set fails → campaign deleted, row stays a draft with the error
    calls.length = 0; failAt = '/adsets';
    const f = await handler(event('POST', `/admin/ads/${draft.id}/launch`, A));
    check(f.statusCode === 502 && ig.get(draft.id).status === 'draft' && /nope/.test(ig.get(draft.id).error) && calls.some(c => c.m === 'POST' && /\/C1$/.test(c.u) && c.body.get('status') === 'DELETED'),
      `ads: a failed launch must delete the campaign and keep the draft (${f.statusCode})`);
    // good launch: everything created PAUSED; the ad set and campaign go ACTIVE only after the ad exists
    calls.length = 0; failAt = null;
    const l = await handler(event('POST', `/admin/ads/${draft.id}/launch`, A));
    const posts = calls.filter(c => c.m === 'POST');
    const idx = (re) => posts.findIndex(c => re.test(c.u));
    const camp = posts[idx(/campaigns$/)], set = posts[idx(/adsets$/)];
    check(l.statusCode === 200 && ig.get(draft.id).status === 'launched' && ig.get(draft.id).campaignId === 'C1', `ads: launch ${l.statusCode} ${l.body.slice(0, 160)}`);
    check(camp.body.get('status') === 'PAUSED' && set.body.get('status') === 'PAUSED' && set.body.get('daily_budget') === '500', 'ads: campaign and ad set must be created PAUSED at $5.00');
    check(idx(/\/S1$/) > idx(/act_111\/ads$/) && idx(/\/C1$/) === posts.length - 1, 'ads: the campaign must be switched on last');
    check(JSON.parse(set.body.get('targeting')).publisher_platforms.join() === 'instagram', 'ads: instagram-only placement');
    // a launched ad can't be relaunched, edited or discarded
    const again = await handler(event('POST', `/admin/ads/${draft.id}/launch`, A));
    const del = await handler(event('DELETE', `/admin/ads/${draft.id}`, A));
    check(again.statusCode === 409 && del.statusCode === 409 && ig.has(draft.id), 'ads: a launched ad must not relaunch or be discarded');
    // pause
    calls.length = 0;
    const pz = await handler(event('POST', `/admin/ads/${draft.id}/pause`, A));
    check(pz.statusCode === 200 && calls.some(c => c.m === 'POST' && /\/C1$/.test(c.u) && c.body.get('status') === 'PAUSED'), 'ads: pause sets the campaign PAUSED');
    // carousel: one ad, cards in the drafted order, Meta not allowed to reorder; Edit can drop cards but never below 2
    const car = { id: 'ad_20261207c', status: 'draft', title: 'Prints — carousel', link: 'https://davidnicholsonart.com/gallery.html', primaryText: 'prints',
      placements: 'instagram', dailyBudget: 5, days: 7, cards: ['a', 'b', 'c'].map(x => ({ title: x, imgUrl: draft.imgUrl, link: `https://davidnicholsonart.com/gallery.html?view=${x}` })) };
    ig.set(car.id, JSON.parse(JSON.stringify(car)));
    const one = await handler(event('PUT', `/admin/ads/${car.id}`, { ...A, body: { keep: [0] } }));
    check(one.statusCode === 400 && ig.get(car.id).cards.length === 3, 'ads: a carousel must keep at least 2 cards');
    await handler(event('PUT', `/admin/ads/${car.id}`, { ...A, body: { keep: [0, 2] } }));
    check(ig.get(car.id).cards.map(c => c.title).join() === 'a,c', 'ads: keep must drop the removed card and keep order');
    calls.length = 0;
    const cl = await handler(event('POST', `/admin/ads/${car.id}/launch`, A));
    const crb = calls.find(c => c.m === 'POST' && /adcreatives$/.test(c.u));
    const ld = crb && JSON.parse(crb.body.get('object_story_spec')).link_data;
    check(cl.statusCode === 200 && ld?.child_attachments?.length === 2 && ld.multi_share_optimized === false && ld.child_attachments[1].link.endsWith('view=c')
      && calls.filter(c => /adimages$/.test(c.u)).length === 2, `ads: carousel launch ${cl.statusCode} ${JSON.stringify(ld || {}).slice(0, 160)}`);
    ig.delete(car.id);
    // with the dedicated ads token stored, ad calls use it, not the posting token (cache is per cold start, so only presence is checked here)
    check(calls.every(c => !c.u.includes('graph.facebook.com') || c.body.get('access_token') === 'tok' || /access_token=tok\b/.test(c.u)), 'ads: without dna/meta-ads the posting token is used');
    for (const k of ['tokens', 'ads_settings', draft.id]) ig.delete(k);
    global.fetch = realFetch;
  }

  // ── 10. Google connect: callback is inert without a pending row; with one it stores only the refresh token row ──
  {
    stubs.secretValues['dna/google'] = { clientId: 'g-client', clientSecret: 'g-secret' };
    const ig = stubs.table('dna-instagram');
    const bad = await handler(event('GET', '/admin/google/callback', { query: { state: 'y'.repeat(30), code: 'c' } }));
    check(bad.statusCode === 400 && !ig.has('google'), 'google: callback with unknown state must do nothing');
    const con = JSON.parse((await handler(event('POST', '/admin/google/connect', { token: ENV.ADMIN_TOKEN }))).body);
    check(/^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/.test(con.url) && /access_type=offline/.test(con.url) && /adwords/.test(con.url), 'google: connect url');
    const st = [...ig.keys()].find(k => k.startsWith('gpending_')).slice(9);
    const realFetch = global.fetch; let body = null;
    global.fetch = async (u, o) => { body = new URLSearchParams(o.body); return { ok: true, status: 200, json: async () => ({ access_token: 'a', refresh_token: 'r1', expires_in: 3600, scope: 'https://www.googleapis.com/auth/adwords' }) }; };
    const cb = await handler(event('GET', '/admin/google/callback', { query: { state: st, code: 'c' } }));
    global.fetch = realFetch;
    check(cb.statusCode === 200 && ig.get('google')?.refreshToken === 'r1' && !ig.has(`gpending_${st}`) && body.get('client_secret') === 'g-secret' && /not allowed/.test(cb.body),
      `google: callback stores the token and names missing permissions (${cb.statusCode})`);
    const again = await handler(event('GET', '/admin/google/callback', { query: { state: st, code: 'c' } }));
    check(again.statusCode === 400, 'google: a used state must not work twice');
    ig.delete('google');
  }

  // ── 11. Google Ads: Ads tab reads spend and campaigns; pause sends a status-only update ──
  {
    stubs.secretValues['dna/google'] = { clientId: 'g-client', clientSecret: 'g-secret' };
    const ig = stubs.table('dna-instagram');
    ig.set('google', { id: 'google', refreshToken: 'r1' });
    ig.set('ads_settings', { id: 'ads_settings', googleCustomerId: '379-679-7636', googleMonthly: 60 });
    const realFetch = global.fetch; const calls = [];
    global.fetch = async (u, o) => {
      u = String(u); const body = o?.body ? (o.headers?.['Content-Type'] === 'application/json' ? JSON.parse(o.body) : String(o.body)) : null;
      calls.push({ u, body, auth: o?.headers?.Authorization });
      const j = (x) => ({ ok: true, status: 200, json: async () => x, text: async () => JSON.stringify(x) });
      if (u.includes('oauth2.googleapis.com/token')) return j({ access_token: 'ga', expires_in: 3600 });
      if (u.endsWith(':search')) {
        const q = body.query;
        if (q.includes('FROM customer')) return j({ results: [{ metrics: { costMicros: '38000000' } }] });
        if (q.includes('segments.date')) return j({ results: [{ campaign: { id: '555' }, metrics: { costMicros: '38000000', clicks: '214' } }] });
        return j({ results: [{ campaign: { id: '555', name: 'PMax prints', status: 'ENABLED', advertisingChannelType: 'PERFORMANCE_MAX' }, campaignBudget: { amountMicros: '2000000' } }] });
      }
      if (u.endsWith('campaigns:mutate')) return j({ results: [{}] });
      if (u.includes('graph.facebook.com')) return { ok: false, status: 400, text: async () => JSON.stringify({ error: { message: 'no meta in this test' } }) };
      throw new Error('unexpected fetch ' + u);
    };
    const g = JSON.parse((await handler(event('GET', '/admin/ads', { token: ENV.ADMIN_TOKEN }))).body);
    const ga = g.google?.ads;
    check(ga && ga.customerId === '3796797636' && ga.monthSpend === 38 && ga.campaigns[0]?.dailyBudget === 2 && ga.campaigns[0]?.clicks === 214 && ga.campaigns[0]?.spend === 38,
      `google ads: summary ${JSON.stringify(ga).slice(0, 200)}`);
    check(calls.filter(c => c.u.includes('googleads')).every(c => c.u.startsWith('https://googleads.googleapis.com/v26/customers/3796797636/') && c.auth === 'Bearer ga'), 'google ads: v26, right customer, bearer token');
    calls.length = 0;
    const pz = await handler(event('POST', '/admin/ads/google/555/pause', { token: ENV.ADMIN_TOKEN }));
    const m = calls.find(c => c.u.endsWith('campaigns:mutate'));
    check(pz.statusCode === 200 && m?.body?.operations?.[0]?.updateMask === 'status' && m.body.operations[0].update.status === 'PAUSED' && m.body.operations[0].update.resourceName === 'customers/3796797636/campaigns/555', 'google ads: pause is a status-only update');
    global.fetch = realFetch;
    for (const k of ['google', 'ads_settings']) ig.delete(k);
  }

  // ── 12. Analytics tab: finds the GA property by stream, groups sources, prints split by source with a fallback ──
  {
    stubs.secretValues['dna/google'] = { clientId: 'g-client', clientSecret: 'g-secret' };
    const ig = stubs.table('dna-instagram');
    ig.set('google', { id: 'google', refreshToken: 'r1' });
    const realFetch = global.fetch; const calls = []; let itemsSplitFails = false;
    const R = (rows) => ({ rows: rows.map(([d, m]) => ({ dimensionValues: d.map(value => ({ value })), metricValues: m.map(v => ({ value: String(v) })) })) });
    global.fetch = async (u, o) => {
      u = String(u); const body = o?.body ? (o.headers?.['Content-Type'] === 'application/json' ? JSON.parse(o.body) : String(o.body)) : null;
      calls.push({ u, body, auth: o?.headers?.Authorization, method: o?.method || 'GET' });
      const j = (x, status = 200) => ({ ok: status < 300, status, json: async () => x, text: async () => JSON.stringify(x) });
      if (u.includes('oauth2.googleapis.com/token')) return j({ access_token: 'ga', expires_in: 3600 });
      if (u.includes('/accountSummaries')) return j({ accountSummaries: [{ propertySummaries: [{ property: 'properties/111' }, { property: 'properties/222' }] }] });
      if (u.includes('properties/111/dataStreams')) return j({ dataStreams: [{ webStreamData: { measurementId: 'G-OTHER' } }] });
      if (u.includes('properties/222/dataStreams')) return j({ dataStreams: [{ webStreamData: { measurementId: 'G-FL5BKJFVXF' } }] });
      if (u.endsWith('properties/222:batchRunReports')) return j({ reports: [
        R([[['google', 'organic'], [100, 120, 0]], [['meta', 'paid_social'], [40, 44, 40]], [['google', 'cpc'], [30, 31, 0]], [['(direct)', '(none)'], [50, 60, 40]],
           [['ig', 'social'], [20, 22, 0]], [['business_card', 'qr'], [5, 5, 0]], [['etsy.com', 'referral'], [3, 3, 0]]]),
        R([[['meta', 'paid_social', 'view_item'], [25, 60]], [['meta', 'paid_social', 'add_to_cart'], [3, 3]], [['meta', 'paid_social', 'purchase'], [1, 1]],
           [['google', 'organic', 'view_item'], [30, 50]], [['(direct)', '(none)', 'purchase'], [1, 1]], [['(direct)', '(none)', 'begin_checkout'], [2, 2]]]),
        R([[['/gallery.html', 'meta', 'paid_social'], [80]], [['/', 'google', 'organic'], [90]], [['/gallery.html', 'google', 'organic'], [20]]]),
        R([[['view_item'], [50, 110]], [['add_to_cart'], [3, 3]], [['begin_checkout'], [2, 2]], [['purchase'], [2, 2]]]),
        R([[[], [230, 285, 80]]]),
      ] });
      if (u.endsWith('properties/222:runReport')) {
        if (body.dimensions.length > 1 && itemsSplitFails) return j({ error: { message: 'incompatible' } }, 400);
        if (body.dimensions.length > 1) return j(R([[['Errands', 'meta', 'paid_social'], [30, 2]], [['Errands', 'google', 'organic'], [10, 0]], [['Fluffy', 'meta', 'paid_social'], [12, 1]]]));
        return j(R([[['Errands'], [40, 2]], [['Fluffy'], [12, 1]]]));
      }
      throw new Error('unexpected fetch ' + u);
    };
    const res = await handler(event('GET', '/admin/traffic', { token: ENV.ADMIN_TOKEN, query: { days: '90' } }));
    const t = JSON.parse(res.body), B = t.buckets || {};
    check(res.statusCode === 200 && t.propertyId === '222' && t.days === 90, `traffic: property found by stream id (${res.statusCode} ${String(res.body).slice(0, 160)})`);
    const batch = calls.find(c => c.u.endsWith(':batchRunReports'));
    check(batch?.body?.requests?.[0]?.dateRanges?.[0]?.startDate === '89daysAgo' && calls.filter(c => c.u.includes('googleapis.com/v1beta')).every(c => c.auth === 'Bearer ga'), 'traffic: 90-day range, bearer token');
    check(B.search?.visitors === 100 && B.meta?.visitors === 40 && B.google?.visitors === 30 && B.direct?.visitors === 50 && B.social?.visitors === 20 && B.card?.visitors === 5 && B.other?.visitors === 3,
      `traffic: sources grouped ${JSON.stringify(Object.fromEntries(Object.entries(B).map(([k, v]) => [k, v.visitors])))}`);
    check(B.meta.printViewers === 25 && B.meta.carts === 3 && B.meta.sales === 1 && B.meta.revenue === 40 && B.direct.checkouts === 2, 'traffic: funnel per source');
    check(B.all.visitors === 230 && B.all.printViewers === 50 && B.all.sales === 2 && B.all.revenue === 80, 'traffic: "all" uses GA totals');
    check(B.all.pages[0]?.path === '/gallery.html' && B.all.pages[0].views === 100 && B.meta.pages[0]?.views === 80, 'traffic: pages summed per source');
    check(t.printsBySource === true && B.all.prints[0]?.name === 'Errands' && B.all.prints[0].views === 40 && B.meta.prints.length === 2 && B.search.prints[0]?.views === 10, 'traffic: prints split by source');
    itemsSplitFails = true; calls.length = 0;
    const t2 = JSON.parse((await handler(event('GET', '/admin/traffic', { token: ENV.ADMIN_TOKEN }))).body);
    check(t2.days === 30 && t2.printsBySource === false && t2.buckets.all.prints[0]?.views === 40 && t2.buckets.meta.prints.length === 0 && !calls.some(c => c.u.includes('accountSummaries')),
      'traffic: prints fall back to all sources; default 30 days; property cached');
    check(calls.every(c => c.method === 'GET' ? !c.u.includes('analyticsdata') : /:(batchRunReports|runReport)$/.test(c.u) || c.u.includes('oauth2')), 'traffic: read-only calls only');
    global.fetch = realFetch;
    ig.delete('google');
  }

  // ── 13. Search Console: daily submit + rolling index check; admin search report ──
  {
    stubs.secretValues['dna/google'] = { clientId: 'g-client', clientSecret: 'g-secret' };
    const ig = stubs.table('dna-instagram');
    ig.set('google', { id: 'google', refreshToken: 'r1' });
    ig.set('gsc_index', { id: 'gsc_index', urls: { 'https://davidnicholsonart.com/': ['PASS', 'Submitted and indexed', '', '2026-12-01T00:00:00Z'], 'https://davidnicholsonart.com/gone.html': ['PASS', '', '', '2026-11-01'] } });
    const realFetch = global.fetch; const calls = [];
    global.fetch = async (u, o) => {
      u = String(u); const body = o?.body ? (o.headers?.['Content-Type'] === 'application/json' ? JSON.parse(o.body) : String(o.body)) : null;
      calls.push({ u, body, method: o?.method || 'GET', auth: o?.headers?.Authorization });
      const j = (x, status = 200) => ({ ok: status < 300, status, json: async () => x, text: async () => (typeof x === 'string' ? x : JSON.stringify(x)) });
      if (u.includes('oauth2.googleapis.com/token')) return j({ access_token: 'ga', expires_in: 3600 });
      if (u.endsWith('/webmasters/v3/sites')) return j({ siteEntry: [{ siteUrl: 'https://davidnicholsonart.com/', permissionLevel: 'siteOwner' }, { siteUrl: 'sc-domain:davidnicholsonart.com', permissionLevel: 'siteOwner' }] });
      if (u === 'https://davidnicholsonart.com/sitemap.xml') return j('<urlset><url><loc>https://davidnicholsonart.com/</loc></url><url><loc>https://davidnicholsonart.com/gallery.html</loc></url><url><loc>https://davidnicholsonart.com/study/a.html?x=1&amp;y=2</loc></url></urlset>');
      if (u.includes('/sitemaps/') && o?.method === 'PUT') return j({});
      if (u.includes('urlInspection')) return j({ inspectionResult: { indexStatusResult: body.inspectionUrl.includes('study') ? { verdict: 'NEUTRAL', coverageState: 'Crawled - currently not indexed' } : { verdict: 'PASS', coverageState: 'Submitted and indexed', lastCrawlTime: '2026-12-05T00:00:00Z' } } });
      if (u.endsWith('/searchAnalytics/query')) {
        if (!body.dimensions) return j({ rows: [{ clicks: 63, impressions: 2140, position: 17.04 }] });
        if (body.dimensions[0] === 'query') return j({ rows: [{ keys: ['david nicholson art'], clicks: 41, impressions: 120, position: 1.23 }] });
        return j({ rows: [{ keys: ['https://davidnicholsonart.com/gallery.html'], clicks: 9, impressions: 400, position: 8 }] });
      }
      if (u.includes('/sitemaps/')) return j({ lastSubmitted: '2026-12-07T12:00:00Z', lastDownloaded: '2026-12-07T13:00:00Z', errors: '0', warnings: '1' });
      throw new Error('unexpected fetch ' + u);
    };
    const run = await handler({ task: 'search' });
    const put = calls.find(c => c.method === 'PUT');
    check(run.submitted && put?.u === 'https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Adavidnicholsonart.com/sitemaps/https%3A%2F%2Fdavidnicholsonart.com%2Fsitemap.xml', `search: daily run submits the sitemap to the domain property (${put?.u})`);
    const row = ig.get('gsc_index');
    check(run.inspected === 3 && Object.keys(row.urls).length === 3 && !row.urls['https://davidnicholsonart.com/gone.html'] && row.urls['https://davidnicholsonart.com/study/a.html?x=1&y=2']?.[0] === 'NEUTRAL' && row.lastRun?.submitted,
      `search: index check stores sitemap URLs only (${JSON.stringify(run)})`);
    check(calls.filter(c => c.u.includes('urlInspection')).every(c => c.body.siteUrl === 'sc-domain:davidnicholsonart.com'), 'search: inspections name the property');
    const r = JSON.parse((await handler(event('GET', '/admin/search', { token: ENV.ADMIN_TOKEN, query: { days: '7' } }))).body);
    check(r.totals?.clicks === 63 && r.totals.rank === 17 && r.queries[0]?.query === 'david nicholson art' && r.queries[0].rank === 1.2 && r.pages[0]?.path === '/gallery.html',
      `search: report totals, searches, pages (${JSON.stringify(r).slice(0, 200)})`);
    check(r.index?.checked === 3 && r.index.indexed === 2 && r.index.notIndexed[0]?.state === 'Crawled - currently not indexed' && r.sitemap?.warnings === 1, 'search: index summary and sitemap status');
    const tq = calls.find(c => c.u.endsWith('/searchAnalytics/query') && c.body.dimensions?.[0] === 'query');
    check(tq && (Date.parse(tq.body.endDate) - Date.parse(tq.body.startDate)) / 864e5 === 6, 'search: 7-day range');
    global.fetch = realFetch;
    for (const k of ['google', 'gsc_index']) ig.delete(k);
  }

  // ── 14. Social numbers for the Analytics tab ──
  {
    stubs.reset();
    stubs.secretValues['dna/meta'] = { appId: 'a', appSecret: 'b', threadsAppId: 't', threadsAppSecret: 'u' };
    const ig = stubs.table('dna-instagram');
    ig.set('tokens', { id: 'tokens', accessToken: 'ut', igUserId: 'IGU', fbPageId: 'PG', fbPageToken: 'pt', fbPageName: 'DNA' });
    ig.set('threads', { id: 'threads', accessToken: 'tt', userId: 'TU', refreshedAt: Date.now(), expiresAt: Date.now() + 9e9 });
    const now = new Date().toISOString();
    ig.set('post_2', { id: 'post_2', postedAt: now, source: 'catalog', squareId: 'SQ9', title: 'Errands', mediaId: 'M1', fb: { id: 'PG_5' }, th: { id: 'TH1' }, bs: { id: 'at://did:plc:x/app.bsky.feed.post/3k' } });
    ig.set('post_1', { id: 'post_1', postedAt: '2020-01-01T00:00:00Z', source: 'catalog', mediaId: 'OLD' });
    const realFetch = global.fetch;
    global.fetch = async (url) => {
      const u = String(url); const j = (x, st = 200) => ({ ok: st < 300, status: st, text: async () => JSON.stringify(x), json: async () => x });
      if (u.includes('/M1?')) return j({ like_count: 12, comments_count: 2 });
      if (u.includes('/M1/insights')) return j({ data: [{ name: 'reach', values: [{ value: 300 }] }, { name: 'shares', values: [{ value: 1 }] }] });
      if (u.includes('/PG_5?')) return j({ reactions: { summary: { total_count: 5 } }, comments: { summary: { total_count: 1 } }, shares: { count: 2 } });
      if (u.includes('/TH1/insights')) return j({ error: { message: 'missing threads_manage_insights' } }, 403);
      if (u.includes('app.bsky.feed.getPosts')) return j({ posts: [{ uri: 'at://did:plc:x/app.bsky.feed.post/3k', likeCount: 7, replyCount: 1, repostCount: 2, quoteCount: 0 }] });
      if (u.includes('/IGU?')) return j({ followers_count: 400 });
      if (u.includes('/PG?')) return j({ followers_count: 90 });
      if (u.includes('threads_insights')) return j({ data: [{ name: 'followers_count', total_value: { value: 30 } }] });
      if (u.includes('app.bsky.actor.getProfile')) return j({ followersCount: 12 });
      if (u.includes('oauth2.googleapis.com') || u.includes('analytics')) return j({ error: { message: 'no google here' } }, 401);
      throw new Error('unexpected fetch ' + u);
    };
    const r = JSON.parse((await handler(event('GET', '/admin/social', { token: ENV.ADMIN_TOKEN, query: { days: '30' } }))).body);
    const p = r.posts?.[0];
    check(r.posts?.length === 1 && p.instagram?.likes === 12 && p.instagram.reach === 300 && p.facebook?.likes === 5 && p.facebook.shares === 2 && p.threads?.error && p.bluesky?.likes === 7 && p.bluesky.shares === 2,
      `social: per-post numbers, one platform failing alone ${JSON.stringify(r).slice(0, 300)}`);
    check(r.totals?.instagram?.followers === 400 && r.totals.facebook.followers === 90 && r.totals.bluesky.followers === 12 && r.totals.threads.posts === 0 && r.totals.threads.error && r.gaError, 'social: totals, followers, GA failure reported');
    global.fetch = realFetch;
  }

  // ── 15. Ads control: new Meta draft, clicks per card, replace; Google budget, prints, switch, tree setup ──
  {
    stubs.reset();
    stubs.secretValues['dna/google'] = { clientId: 'g', clientSecret: 's' };
    stubs.secretValues['dna/meta-ads'] = { token: 'sys', adAccountId: 'act_1' };
    const ig = stubs.table('dna-instagram');
    ig.set('google', { id: 'google', refreshToken: 'r1' });
    ig.set('ads_settings', { id: 'ads_settings', googleCustomerId: '379-679-7636', adAccountId: 'act_1' });
    ig.set('tokens', { id: 'tokens', accessToken: 'ut', igUserId: 'IGU', fbPageId: 'PG' });
    const realReq = https.request;
    https.request = (opts, cbk) => {
      const res = { statusCode: 200, headers: {}, _h: {}, on(ev, fn) { this._h[ev] = fn; } };
      let reply = '{}';
      if (/catalog\/list\?types=ITEM/.test(opts.path)) reply = JSON.stringify({ objects: [
        { id: 'AAAAAAAAAA1', created_at: '2026-01-01', item_data: { name: 'Errands', image_ids: ['I1'], variations: [{ id: 'V1', item_variation_data: { name: 'Small', price_money: { amount: 2500 } } }] } },
        { id: 'BBBBBBBBBB2', created_at: '2026-01-02', item_data: { name: 'Fluffy', image_ids: ['I2'], variations: [{ id: 'V2', item_variation_data: { name: 'Small', price_money: { amount: 2500 } } }] } },
      ] });
      else if (/catalog\/list\?types=IMAGE/.test(opts.path)) reply = JSON.stringify({ objects: [{ id: 'I1', image_data: { url: 'https://img/1.jpg' } }, { id: 'I2', image_data: { url: 'https://img/2.jpg' } }] });
      return { on() {}, write() {}, end() { cbk(res); setImmediate(() => { res._h.data?.(reply); res._h.end?.(); }); } };
    };
    const realFetch = global.fetch; const calls = [];
    global.fetch = async (url, o) => {
      const u = String(url); const body = o?.body && typeof o.body === 'string' && o.headers?.['Content-Type'] === 'application/json' ? JSON.parse(o.body) : (o?.body || null);
      calls.push({ u, body, method: o?.method || 'GET' });
      const j = (x, st = 200) => ({ ok: st < 300, status: st, text: async () => JSON.stringify(x), json: async () => x });
      if (u.includes('oauth2.googleapis.com')) return j({ access_token: 'ga', expires_in: 3600 });
      if (u.endsWith('googleAds:search')) {
        const q = body.query;
        if (/campaign_budget\.explicitly_shared/.test(q)) return j({ results: [{ campaign: { campaignBudget: 'customers/3796797636/campaignBudgets/55' }, campaignBudget: { amountMicros: '2000000', explicitlyShared: false } }] });
        if (/shopping_performance_view/.test(q)) return j({ results: [{ segments: { productItemId: 'bbbbbbbbbb2_v2' }, metrics: { impressions: '300', clicks: '9', costMicros: '2400000', conversions: 1, conversionsValue: 25 } }] });
        if (/asset_group_listing_group_filter/.test(q)) return j({ results: treeReady
          ? [{ assetGroup: { resourceName: 'customers/3796797636/assetGroups/9' }, assetGroupListingGroupFilter: { resourceName: 'r1', type: 'SUBDIVISION' } },
             { assetGroup: { resourceName: 'customers/3796797636/assetGroups/9' }, assetGroupListingGroupFilter: { resourceName: 'r2', type: 'UNIT_EXCLUDED', parentListingGroupFilter: 'r1', caseValue: { productCustomAttribute: { index: 'INDEX0', value: 'off' } } } }]
          : [{ assetGroup: { resourceName: 'customers/3796797636/assetGroups/9' }, assetGroupListingGroupFilter: { resourceName: 'customers/3796797636/assetGroupListingGroupFilters/9~1', type: 'UNIT_INCLUDED' } }] });
        return j({ results: [] });
      }
      if (u.endsWith(':mutate')) return j({ results: [{}] });
      if (u.includes('/insights') && u.includes('action_breakdowns')) return j({ data: [{ actions: [{ action_type: 'link_click', action_carousel_card_name: 'Errands', value: '12' }, { action_type: 'link_click', action_carousel_card_name: 'Fluffy', value: '4' }] }] });
      if (u.includes('graph.facebook.com')) return j({ id: 'x', success: true });
      throw new Error('unexpected fetch ' + u);
    };
    let treeReady = false;
    const A = { token: ENV.ADMIN_TOKEN };
    // Meta: new draft from picked paintings
    const bad = await handler(event('POST', '/admin/ads/new', { ...A, body: { squareIds: ['AAAAAAAAAA1'], dailyBudget: 2, days: 10 } }));
    check(bad.statusCode === 400, 'ads new: one painting is refused');
    const nd = JSON.parse((await handler(event('POST', '/admin/ads/new', { ...A, body: { squareIds: ['BBBBBBBBBB2', 'AAAAAAAAAA1'], primaryText: 'Hi', dailyBudget: 3, days: 7 } }))).body);
    const row = ig.get(nd.id);
    check(row?.status === 'draft' && row.cards.length === 2 && row.cards[0].title === 'Fluffy' && /\/mcard\/BBBBBBBBBB2-[0-9a-f]{10}\.jpg$/.test(row.cards[0].imgUrl) && row.cards[0].link.includes(`utm_campaign=${nd.id}`) && row.targeting?.geo_locations && row.placements === 'instagram+facebook',
      `ads new: carousel draft in picked order ${JSON.stringify(row).slice(0, 300)}`);
    // clicks per card on a launched carousel; replace pauses the old campaign on launch
    ig.set('ad_old', { id: 'ad_old', status: 'launched', campaignId: 'C1', cards: [{ title: 'Errands', headline: 'Errands', link: 'https://davidnicholsonart.com/gallery.html?view=AAAAAAAAAA1&x=1', imgUrl: 'i' }, { title: 'Fluffy', headline: 'Fluffy', link: 'https://davidnicholsonart.com/gallery.html?view=BBBBBBBBBB2', imgUrl: 'j' }] });
    const cc = JSON.parse((await handler(event('GET', '/admin/ads/ad_old/cards', A))).body);
    check(cc.cards?.[0]?.clicks === 12 && cc.cards[1].clicks === 4 && cc.cards[0].squareId === 'AAAAAAAAAA1', `ads cards: clicks per painting ${JSON.stringify(cc)}`);
    const rd = JSON.parse((await handler(event('POST', '/admin/ads/new', { ...A, body: { squareIds: ['AAAAAAAAAA1', 'BBBBBBBBBB2'], dailyBudget: 2, days: 5, replaces: 'ad_old' } }))).body);
    check(ig.get(rd.id)?.replaces === 'ad_old', 'ads new: replace keeps the old ad id');
    // Google budget
    calls.length = 0;
    const gb = await handler(event('POST', '/admin/ads/google/123/budget', { ...A, body: { daily: 3 } }));
    const mut = calls.find(c => c.u.endsWith('campaignBudgets:mutate'));
    check(gb.statusCode === 200 && mut?.body?.operations?.[0]?.update?.amountMicros === '3000000' && mut.body.operations[0].updateMask === 'amount_micros' && mut.u.includes('/customers/3796797636/'), `google budget: one mutate ${JSON.stringify(mut?.body)}`);
    check((await handler(event('POST', '/admin/ads/google/123/budget', { ...A, body: { daily: 40 } }))).statusCode === 400, 'google budget: over $20/day refused');
    // prints report + switch + feed label
    const gp = JSON.parse((await handler(event('GET', '/admin/ads/google/prints', { ...A, query: { campaignId: '123', days: '30' } }))).body);
    check(gp.prints?.[0]?.squareId === 'BBBBBBBBBB2' && gp.prints[0].clicks === 9 && gp.prints[0].cost === 2.4 && gp.prints[0].sales === 1 && gp.prints[1].shown === 0 && gp.treeReady === false, `google prints: per painting ${JSON.stringify(gp).slice(0, 300)}`);
    await handler(event('POST', '/admin/ads/google/print', { ...A, body: { squareId: 'AAAAAAAAAA1', on: false } }));
    const feed = (await handler(event("GET", "/feed.xml", {}))).body || "";
    const items = feed.split('<item>').slice(1);
    const itemA = items.find(x => x.includes('AAAAAAAAAA1_V1')) || '', itemB = items.find(x => x.includes('BBBBBBBBBB2_V2')) || '';
    check(ig.get('ads_settings').googleOff.includes('AAAAAAAAAA1') && itemA.includes('<g:custom_label_0>off</g:custom_label_0>') && itemB && !itemB.includes('custom_label_0'), 'google prints: switched-off painting carries custom_label_0 off in the feed');
    // one-time tree setup: remove the old root, then root → {off excluded, everything else included}
    calls.length = 0;
    const su = JSON.parse((await handler(event('POST', '/admin/ads/google/prints-setup', { ...A, body: { campaignId: '123' } }))).body);
    const muts = calls.filter(c => c.u.endsWith('assetGroupListingGroupFilters:mutate'));
    check(su.changed === 1 && muts.length === 2 && muts[0].body.operations[0].remove && muts[1].body.operations.length === 3 && muts[1].body.operations[1].create.type === 'UNIT_EXCLUDED' && muts[1].body.operations[1].create.caseValue.productCustomAttribute.value === 'off' && muts[1].body.operations[2].create.caseValue.productCustomAttribute.index === 'INDEX0' && !('value' in muts[1].body.operations[2].create.caseValue.productCustomAttribute),
      `google setup: tree replaced ${JSON.stringify(muts.map(m => m.body))}`.slice(0, 400));
    treeReady = true; calls.length = 0;
    const su2 = JSON.parse((await handler(event('POST', '/admin/ads/google/prints-setup', { ...A, body: { campaignId: '123' } }))).body);
    check(su2.changed === 0 && !calls.some(c => c.u.endsWith(':mutate')), 'google setup: nothing changes when already set up');
    global.fetch = realFetch; https.request = realReq;
  }

  // ── report ──
  out(`lambda tests: ${passes} passed, ${failures.length} failed`);
  for (const f of failures) out('  FAIL ' + f);
  process.exit(failures.length ? 1 : 0);
})().catch((e) => { process.stdout.write('lambda tests: crashed — ' + (e.stack || e) + '\n'); process.exit(1); });
