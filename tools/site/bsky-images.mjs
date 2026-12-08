// Bluesky-size copies of catalog images (Dec 8 2026). Run by deploy.yml with sharp installed in the runner:
//   node bsky-images.mjs <outDir> <existingList>   (copied next to a node_modules holding sharp: ESM ignores NODE_PATH)
// Bluesky refuses images over 1,000,000 bytes, and the Lambda has no image library, so each Square image gets a
// copy at bsky/<squareId>-<sha1(rawImg) first 10>.jpg (index.mjs bsCopyUrl builds the same name). Only copies not
// already in S3 (existingList = `aws s3 ls` output) are made. Long edge at most 2000 px, never upscaled; JPEG
// quality steps down from 88 until the file is under 950,000 bytes.
import { createHash } from 'crypto';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'fs';
import sharp from 'sharp';

const [outDir = 'bsky-out', listFile] = process.argv.slice(2);
const API = 'https://doqg3wcta7.execute-api.us-east-1.amazonaws.com';
const LIMIT = 950000;
export const bsName = (id, rawImg) => `${id}-${createHash('sha1').update(String(rawImg)).digest('hex').slice(0, 10)}.jpg`;

const have = new Set(listFile && existsSync(listFile) ? readFileSync(listFile, 'utf8').split('\n').map(l => l.trim().split(/\s+/).pop()).filter(Boolean) : []);
mkdirSync(outDir, { recursive: true });
const { products = [] } = await (await fetch(`${API}/products`)).json();
let made = 0, kept = 0, failed = 0;
for (const p of products) {
  if (!p.rawImg || !p.id) continue;
  const name = bsName(p.id, p.rawImg);
  if (have.has(name)) { kept++; continue; }
  try {
    const src = Buffer.from(await (await fetch(p.rawImg)).arrayBuffer());
    let out, q = 88, edge = 2000;
    for (;;) {
      out = await sharp(src).rotate().resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: q, mozjpeg: true }).toBuffer();
      if (out.length < LIMIT) break;
      if (q > 60) q -= 8; else if (edge > 1200) { edge -= 400; q = 85; } else break;
    }
    if (out.length >= LIMIT) throw new Error(`still ${out.length} bytes`);
    writeFileSync(`${outDir}/${name}`, out); made++;
  } catch (e) { failed++; console.error(`bsky copy failed for ${p.title}: ${e.message}`); }
}
console.log(`bsky copies: ${made} made, ${kept} already there, ${failed} failed`);
