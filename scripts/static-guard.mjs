import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MOLT_PERKS, POND_TIERS, TURTLE_SPECIES, UPGRADES } from '../src/data/gameConfig.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];

function check(condition, message) {
  if (!condition) failures.push(message);
}

function listFiles(dir, ext = '.js') {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full, ext));
    else if (entry.name.endsWith(ext)) out.push(full);
  }
  return out;
}

// 1. Engine purity check (no DOM / window / document / localStorage)
const engineFiles = listFiles(path.join(ROOT, 'src', 'engine'), '.js');
check(engineFiles.length >= 4, 'src/engine/ must contain core engine modules');
const forbiddenEnginePattern = /\b(window|document|localStorage|sessionStorage|requestAnimationFrame|performance)\b/;
for (const file of engineFiles) {
  const text = fs.readFileSync(file, 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const match = text.match(forbiddenEnginePattern);
  check(!match, `Engine purity violation in ${path.relative(ROOT, file)}: forbidden reference "${match?.[0]}"`);
}

// 2. Zero external CDN check in index.html & style.css
for (const rel of ['index.html', 'style.css']) {
  const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  check(!/https?:\/\//i.test(text), `External URL forbidden in ${rel} (keep offline-first)`);
}

// 3. docs/STATE.md 50-line cap
const statePath = path.join(ROOT, 'docs', 'STATE.md');
check(fs.existsSync(statePath), 'docs/STATE.md is required');
if (fs.existsSync(statePath)) {
  const lines = fs.readFileSync(statePath, 'utf8').split(/\r?\n/).length;
  check(lines <= 50, `docs/STATE.md exceeds 50-line cap (${lines} lines)`);
}

// 4. Master data integrity
const speciesIds = new Set();
for (const spec of TURTLE_SPECIES) {
  check(!speciesIds.has(spec.id), `Duplicate species id: ${spec.id}`);
  speciesIds.add(spec.id);
  check(spec.baseCost > 0 && spec.costGrowth > 1, `Invalid cost config for species ${spec.id}`);
  check(spec.baseSpeed > 0 && spec.radius > 0 && spec.maxCount > 0, `Invalid physics config for species ${spec.id}`);
}

const upgradeIds = new Set();
for (const upg of UPGRADES) {
  check(!upgradeIds.has(upg.id), `Duplicate upgrade id: ${upg.id}`);
  upgradeIds.add(upg.id);
  check(upg.baseCost > 0 && upg.costGrowth > 1 && upg.maxLevel > 0, `Invalid config for upgrade ${upg.id}`);
}

for (const perk of MOLT_PERKS) {
  check(perk.cost > 0 && perk.maxLevel > 0, `Invalid config for molt perk ${perk.id}`);
}

check(POND_TIERS.length >= 4, 'At least 4 pond evolution tiers are required');
for (let i = 1; i < POND_TIERS.length; i += 1) {
  check(
    POND_TIERS[i].minLifetimePearls > POND_TIERS[i - 1].minLifetimePearls,
    'POND_TIERS must be strictly ascending by minLifetimePearls'
  );
}

if (failures.length > 0) {
  console.error('[static-guard] FAILED:');
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`[static-guard] OK (${engineFiles.length} engine modules verified, STATE.md within 50-line cap)`);
