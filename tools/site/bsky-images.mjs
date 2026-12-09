// Deploy-time image copies of catalog paintings (Dec 8 2026). Run by deploy.yml with sharp installed in the runner:
//   node bsky-images.mjs <outDir> <existingBsky> <existingMcard>   (copied next to a node_modules holding sharp:
//   ESM ignores NODE_PATH)
// Writes, for each Square image not already in S3 (existing lists = `aws s3 ls` output):
//   <outDir>/bsky/<squareId>-<sha1(rawImg)[0:10]>.jpg  Bluesky copy: long edge ≤ 2000 px, never upscaled, JPEG quality
//       stepped down from 88 until under 950,000 bytes (Bluesky refuses images over 1 MB). index.mjs bsCopyUrl.
//   <outDir>/mcard/<same name>  Meta carousel card: the whole painting centred on white, 1080 × 1080, q88 (as the
//       hand-made meta-cards/ of Dec 7). index.mjs mcardUrl.
import { createHash } from 'crypto';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'fs';
import sharp from 'sharp';

const [outDir = 'img-out', bsList, mcList] = process.argv.slice(2);
const API = 'https://doqg3wcta7.execute-api.us-east-1.amazonaws.com';
const LIMIT = 950000;
const nameOf = (id, rawImg) => `${id}-${createHash('sha1').update(String(rawImg)).digest('hex').slice(0, 10)}.jpg`;
const listed = (f) => new Set(f && existsSync(f) ? readFileSync(f, 'utf8').split('\n').map(l => l.trim().split(/\s+/).pop()).filter(Boolean) : []);
const haveB = listed(bsList), haveM = listed(mcList);
mkdirSync(`${outDir}/bsky`, { recursive: true }); mkdirSync(`${outDir}/mcard`, { recursive: true });
const { products = [] } = await (await fetch(`${API}/products`)).json();
const n = { bsky: 0, mcard: 0, kept: 0, failed: 0 };
for (const p of products) {
  if (!p.rawImg || !p.id) continue;
  const name = nameOf(p.id, p.rawImg);
  const needB = !haveB.has(name), needM = !haveM.has(name);
  if (!needB && !needM) { n.kept++; continue; }
  try {
    const src = Buffer.from(await (await fetch(p.rawImg)).arrayBuffer());
    if (needB) {
      let out, q = 88, edge = 2000;
      for (;;) {
        out = await sharp(src).rotate().resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: q, mozjpeg: true }).toBuffer();
        if (out.length < LIMIT) break;
        if (q > 60) q -= 8; else if (edge > 1200) { edge -= 400; q = 85; } else break;
      }
      if (out.length >= LIMIT) throw new Error(`still ${out.length} bytes`);
      writeFileSync(`${outDir}/bsky/${name}`, out); n.bsky++;
    }
    if (needM) {
      const card = await sharp(src).rotate().resize({ width: 920, height: 920, fit: 'inside' }).toBuffer();
      const out = await sharp({ create: { width: 1080, height: 1080, channels: 3, background: '#ffffff' } })
        .composite([{ input: card, gravity: 'centre' }])
        .jpeg({ quality: 88, mozjpeg: true }).toBuffer();
      writeFileSync(`${outDir}/mcard/${name}`, out); n.mcard++;
    }
  } catch (e) { n.failed++; console.error(`image copy failed for ${p.title}: ${e.message}`); }
}
console.log(`image copies: ${n.bsky} bsky, ${n.mcard} mcard made, ${n.kept} already there, ${n.failed} failed`);
