import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const MAX_DIST_BYTES = 500 * 1024;

function listFilesSorted(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFilesSorted(full));
    else out.push(full);
  }
  return out.sort();
}

function computeBuildHash() {
  const hash = crypto.createHash('sha256');
  const files = [
    path.join(ROOT, 'index.html'),
    path.join(ROOT, 'style.css'),
    ...listFilesSorted(path.join(ROOT, 'src')),
  ];
  for (const file of files) {
    hash.update(path.relative(ROOT, file));
    hash.update(fs.readFileSync(file));
  }
  return hash.digest('hex').slice(0, 10);
}

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function applyCacheBusting(buildHash) {
  const distIndex = path.join(DIST, 'index.html');
  let html = fs.readFileSync(distIndex, 'utf8');
  html = html
    .replace(/href="\.\/style\.css"/g, `href="./style.css?v=${buildHash}"`)
    .replace(/src="\.\/src\/main\.js"/g, `src="./src/main.js?v=${buildHash}"`);
  fs.writeFileSync(distIndex, html);

  const jsFiles = listFilesSorted(path.join(DIST, 'src')).filter((f) => f.endsWith('.js'));
  const relImportPattern = /(from\s+['"])(\.\.?\/[^'"]+\.js)(['"])/g;
  for (const file of jsFiles) {
    const original = fs.readFileSync(file, 'utf8');
    const updated = original.replace(relImportPattern, `$1$2?v=${buildHash}$3`);
    if (updated !== original) {
      fs.writeFileSync(file, updated);
    }
  }

  const headers = [
    '/',
    '  Cache-Control: no-cache, no-store, must-revalidate',
    '/index.html',
    '  Cache-Control: no-cache, no-store, must-revalidate',
    '/*.css',
    '  Cache-Control: public, max-age=0, must-revalidate',
    '/src/*',
    '  Cache-Control: public, max-age=0, must-revalidate',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(DIST, '_headers'), headers);
}

function measureDirBytes(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += measureDirBytes(full);
    else total += fs.statSync(full).size;
  }
  return total;
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

copyRecursive(path.join(ROOT, 'index.html'), path.join(DIST, 'index.html'));
copyRecursive(path.join(ROOT, 'style.css'), path.join(DIST, 'style.css'));
copyRecursive(path.join(ROOT, 'src'), path.join(DIST, 'src'));

const buildHash = computeBuildHash();
applyCacheBusting(buildHash);

const totalBytes = measureDirBytes(DIST);
const kib = (totalBytes / 1024).toFixed(1);

if (totalBytes >= MAX_DIST_BYTES) {
  console.error(`[build] FAILED: dist/ size ${kib} KiB exceeds 500 KiB limit.`);
  process.exit(1);
}

console.log(`[build] OK: dist/ built cleanly (${kib} KiB / 500 KiB budget, cache-bust v=${buildHash})`);
