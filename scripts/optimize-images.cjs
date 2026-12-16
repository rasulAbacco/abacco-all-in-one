#!/usr/bin/env node
/**
 * Convert the website's PNG / JPG images to WebP, shrink oversized ones, and update the code that names them.
 *
 *   npm run images              convert everything new, then delete the originals (they are in the backup)
 *   npm run images -- --dry-run show what would happen; change nothing
 *
 * Run it after adding images to any folder in FOLDERS. Each run:
 *   1. backs up every file it will touch to .pre-webp-images-<date-time>.tgz in the repo root (gitignored, never built)
 *   2. writes <name>.webp next to <name>.png, transparency kept, no wider than the folder's limit
 *   3. removes the original, so Vite does not ship both
 *   4. renames references in frontend code (/images/Retail.png -> /images/Retail.webp, home/hero-hub.png -> .webp)
 * Favicons stay PNG (Safari does not reliably show WebP favicons) and are only resized.
 * With nothing new to convert it does nothing, so it is safe to run at any time. Needs `npm install` in the repo root.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
const DRY = process.argv.includes('--dry-run');
const QUALITY = { quality: 82, alphaQuality: 90, effort: 6, smartSubsample: true };
const FAVICON_WIDTH = 192;

/** Image folders and the widest size each is shown at, doubled for sharp (retina) screens. First match wins. */
const FOLDERS = [
  { dir: 'frontend/public/images', width: 1200 },
  { dir: 'frontend/public/brand', width: 1200 },
  { dir: 'frontend/src/core/marketing/assets/platforms', width: 1200 },
  { dir: 'frontend/src/core/marketing/assets/home', match: /^module-/, width: 640 },
  { dir: 'frontend/src/core/marketing/assets/home', match: /^(why-abacco|customer-success|cta-city)/, width: 1000 },
  { dir: 'frontend/src/core/marketing/assets/home', width: 1600 },
];

const abs = (rel) => path.join(ROOT, rel);
const mb = (n) => `${(n / 1e6).toFixed(n < 1e5 ? 3 : 2)} MB`;
const list = (dir) => (fs.existsSync(abs(dir)) ? fs.readdirSync(abs(dir)) : []);

function findImages() {
  const jobs = new Map();
  for (const { dir, match, width } of FOLDERS) {
    for (const name of list(dir)) {
      const src = `${dir}/${name}`;
      if (!/\.(png|jpe?g)$/i.test(name) || (match && !match.test(name)) || jobs.has(src)) continue;
      jobs.set(src, { src, dst: src.replace(/\.\w+$/, '.webp'), width });
    }
  }
  const targets = new Map();
  for (const j of jobs.values()) {
    if (targets.has(j.dst)) throw new Error(`${j.src} and ${targets.get(j.dst)} would both become ${j.dst}. Remove one.`);
    targets.set(j.dst, j.src);
  }
  return [...jobs.values()];
}

async function findFavicons() {
  const out = [];
  for (const name of list('frontend/public')) {
    if (!/^(favicon|apple-touch-icon).*\.png$/i.test(name)) continue;
    const src = `frontend/public/${name}`;
    if ((await sharp(abs(src)).metadata()).width > FAVICON_WIDTH) out.push(src);
  }
  return out;
}

function codeFiles(dir = 'frontend/src') {
  return fs.readdirSync(abs(dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) return codeFiles(rel);
    return /\.(jsx?|css|html)$/.test(e.name) ? [rel] : [];
  });
}

/** Files whose text names a converted image, with the new text. Matches on "<folder>/<file>" so equal names elsewhere are safe. */
function findReferences(jobs) {
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const names = new Map(jobs.map((j) => [j.src.split('/').slice(-2).join('/'), j.dst.split('/').slice(-2).join('/')]));
  if (!names.size) return [];
  const re = new RegExp(`(?<![\\w-])(${[...names.keys()].map(escape).join('|')})(?![\\w])`, 'g');
  return ['frontend/index.html', ...codeFiles()].flatMap((file) => {
    const before = fs.readFileSync(abs(file), 'utf8');
    const after = before.replace(re, (m) => names.get(m));
    return after === before ? [] : [{ file, after }];
  });
}

function backUp(files) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const name = `.pre-webp-images-${stamp}.tgz`;
  const run = (args, opts) => execFileSync('tar', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8, ...opts });
  run(['-czf', name, '-T', '-'], { input: files.join('\n') });
  const saved = new Set(run(['-tzf', name]).split('\n'));
  const missing = files.filter((f) => !saved.has(f));
  if (missing.length) throw new Error(`Backup is missing ${missing.length} file(s), nothing was changed: ${missing[0]}`);
  return name;
}

/** Write to a temporary file and check it opens before it takes its final name. */
async function write(pipeline, dst) {
  const tmp = `${abs(dst)}.tmp`;
  await pipeline.toFile(tmp);
  const meta = await sharp(tmp).metadata();
  if (!meta.width || !meta.height) throw new Error(`Could not read back ${dst}`);
  fs.renameSync(tmp, abs(dst));
  return { ...meta, bytes: fs.statSync(abs(dst)).size };
}

async function main() {
  const jobs = findImages();
  const favicons = await findFavicons();
  const refs = findReferences(jobs);
  if (!jobs.length && !favicons.length) return console.log('Nothing to do: every image is already optimised.');

  if (DRY) {
    for (const j of jobs) console.log(`convert  ${j.src} (${mb(fs.statSync(abs(j.src)).size)}, max ${j.width} px)`);
    for (const f of favicons) console.log(`resize   ${f}`);
    for (const r of refs) console.log(`update   ${r.file}`);
    return undefined;
  }

  const replaced = jobs.map((j) => j.dst).filter((f) => fs.existsSync(abs(f)));
  const backup = backUp([...jobs.map((j) => j.src), ...replaced, ...favicons, ...refs.map((r) => r.file)]);
  console.log(`Backup: ${backup}`);

  let before = 0;
  let after = 0;
  const report = (src, dst, bytes, out) => {
    before += bytes;
    after += out.bytes;
    console.log(`${src} ${mb(bytes)} -> ${path.basename(dst)} ${out.width}x${out.height} ${mb(out.bytes)}`);
  };
  for (const j of jobs) {
    const input = fs.readFileSync(abs(j.src));
    const alpha = (await sharp(input).metadata()).hasAlpha && !(await sharp(input).stats()).isOpaque;
    const out = await write(sharp(input).rotate().resize({ width: j.width, withoutEnlargement: true }).webp(QUALITY), j.dst);
    if (alpha && !out.hasAlpha) throw new Error(`${j.dst} lost its transparency; the original was kept`);
    report(j.src, j.dst, input.length, out);
  }
  for (const f of favicons) {
    const input = fs.readFileSync(abs(f));
    report(f, f, input.length, await write(sharp(input).resize({ width: FAVICON_WIDTH }).png({ compressionLevel: 9 }), f));
  }
  // Every image converted: now switch the code over and drop the originals.
  for (const r of refs) { fs.writeFileSync(abs(r.file), r.after); console.log(`Updated ${r.file}`); }
  for (const j of jobs) fs.unlinkSync(abs(j.src));
  console.log(`\n${jobs.length + favicons.length} images: ${mb(before)} -> ${mb(after)} (${Math.round((1 - after / before) * 100)}% smaller)`);
  return undefined;
}

main().catch((e) => { console.error(e.message); process.exit(1); });
