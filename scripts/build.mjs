import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const MAX_DIST_BYTES = 500 * 1024;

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

const totalBytes = measureDirBytes(DIST);
const kib = (totalBytes / 1024).toFixed(1);

if (totalBytes >= MAX_DIST_BYTES) {
  console.error(`[build] FAILED: dist/ size ${kib} KiB exceeds 500 KiB limit.`);
  process.exit(1);
}

console.log(`[build] OK: dist/ built cleanly (${kib} KiB / 500 KiB budget)`);
