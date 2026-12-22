import {
  FEVER_CONFIG,
  MAX_OFFLINE_SECONDS,
  MOLT_PERKS,
  MOLT_THRESHOLD,
  POND_TIERS,
  TURTLE_SPECIES,
  TURTLE_UPGRADES,
  UPGRADES,
} from '../data/gameConfig.js';

export function sanitizeNonNegative(value, fallback = 0) {
  if (!Number.isFinite(value) || value < 0) return fallback;
  return value;
}

export function getSpeciesById(id) {
  return TURTLE_SPECIES.find((s) => s.id === id) || null;
}

export function getTurtleUpgradeById(id) {
  return TURTLE_UPGRADES.find((u) => u.id === id) || null;
}

export function getUpgradeById(id) {
  return UPGRADES.find((u) => u.id === id) || null;
}

export function getMoltPerkById(id) {
  return MOLT_PERKS.find((p) => p.id === id) || null;
}

export function getTurtleCost(speciesId, ownedCount) {
  const spec = getSpeciesById(speciesId);
  if (!spec) return Infinity;
  const count = Math.max(0, Math.floor(sanitizeNonNegative(ownedCount)));
  return Math.floor(spec.baseCost * spec.costGrowth ** count);
}

export function getTurtleUpgradeCost(upgradeId, currentLevel) {
  const upg = getTurtleUpgradeById(upgradeId);
  if (!upg) return Infinity;
  const lvl = Math.max(0, Math.floor(sanitizeNonNegative(currentLevel)));
  return Math.floor(upg.baseCost * upg.costGrowth ** lvl);
}

export function getUpgradeCost(upgradeId, currentLevel) {
  const upg = getUpgradeById(upgradeId);
  if (!upg) return Infinity;
  const lvl = Math.max(0, Math.floor(sanitizeNonNegative(currentLevel)));
  return Math.floor(upg.baseCost * upg.costGrowth ** lvl);
}

export function getMoltPerkCost(perkId, currentLevel) {
  const perk = getMoltPerkById(perkId);
  if (!perk) return Infinity;
  const lvl = Math.max(0, Math.floor(sanitizeNonNegative(currentLevel)));
  return Math.floor(perk.cost * (lvl + 1));
}

export function getGlobalScaleMultiplier(ancientScales) {
  const scales = sanitizeNonNegative(ancientScales);
  return 1 + scales * 0.15;
}

export function getGemBaseValue(state) {
  const gemLvl = sanitizeNonNegative(state.upgrades.gemValue);
  const scaleMult = getGlobalScaleMultiplier(state.ancientScales);
  return 3 * 1.3 ** gemLvl * scaleMult;
}

export function getTurtleValueMultiplier(state) {
  const lvl = sanitizeNonNegative(state.turtleUpgrades?.turtleValue);
  return 1 + lvl * 0.22;
}

export function getTurtleSizeMultiplier(state) {
  const lvl = sanitizeNonNegative(state.turtleUpgrades?.turtleSize);
  return 1 + lvl * 0.05;
}

export function getHyperDuration(state) {
  const lvl = sanitizeNonNegative(state.turtleUpgrades?.turtleHyper);
  return 4.0 + lvl * 0.4;
}

export function getResonanceRadius(state) {
  const lvl = sanitizeNonNegative(state.upgrades.resonancePower);
  return 78 + lvl * 8;
}

export function getResonanceBonusMultiplier(state, chainDepth = 1) {
  const lvl = sanitizeNonNegative(state.upgrades.resonancePower);
  const perLevel = 1 + lvl * 0.18;
  const chainBoost = 1 + Math.min(chainDepth, 6) * 0.2;
  return perLevel * chainBoost;
}

export function getFeverDuration(state) {
  const perkLvl = sanitizeNonNegative(state.moltPerks.moltFever);
  return FEVER_CONFIG.baseDurationSec + perkLvl * 2;
}

export function getFeverMultiplier(state) {
  const perkLvl = sanitizeNonNegative(state.moltPerks.moltFever);
  return FEVER_CONFIG.baseMultiplier + perkLvl * 0.5;
}

export function getSpeedMultiplier(state) {
  const perkLvl = sanitizeNonNegative(state.moltPerks.moltSpeed);
  const trainLvl = sanitizeNonNegative(state.turtleUpgrades?.turtleSpeed);
  return (1 + perkLvl * 0.15) * (1 + trainLvl * 0.08);
}

export function getPulseRadius(state) {
  const lvl = sanitizeNonNegative(state.upgrades.pulseForce);
  return 125 + lvl * 10;
}

export function getSlingshotPowerMultiplier(state) {
  const lvl = sanitizeNonNegative(state.upgrades?.pulseForce);
  return 1 + lvl * 0.14;
}

export function getMaxGems(state) {
  const lvl = sanitizeNonNegative(state.upgrades.gemDensity);
  return Math.min(18 + lvl * 3, 72);
}

export function getGoldenGemChance(state) {
  const lvl = sanitizeNonNegative(state.upgrades.gemDensity);
  return Math.min(0.06 + lvl * 0.015, 0.35);
}

export function getAutoPulseInterval(state) {
  const lvl = sanitizeNonNegative(state.upgrades.autoPulse);
  if (lvl <= 0) return Infinity;
  return Math.max(0.9, 4.8 - lvl * 0.25);
}

export function getPondTier(lifetimePearls) {
  const total = sanitizeNonNegative(lifetimePearls);
  let current = POND_TIERS[0];
  for (const tier of POND_TIERS) {
    if (total >= tier.minLifetimePearls) {
      current = tier;
    }
  }
  return current;
}

export function getNextPondTier(lifetimePearls) {
  const total = sanitizeNonNegative(lifetimePearls);
  return POND_TIERS.find((tier) => tier.minLifetimePearls > total) || null;
}

export function calculateMoltReward(runPearls) {
  const total = sanitizeNonNegative(runPearls);
  if (total < MOLT_THRESHOLD) return 0;
  return Math.max(1, Math.floor(Math.cbrt(total / MOLT_THRESHOLD)));
}

export function estimateIdleRatePerSec(state) {
  const gemBase = getGemBaseValue(state) * getTurtleValueMultiplier(state);
  let turtleScore = 0;
  for (const spec of TURTLE_SPECIES) {
    const count = sanitizeNonNegative(state.turtleCounts[spec.id]);
    turtleScore += count * spec.gemMultiplier * (spec.baseSpeed / 220);
  }
  const autoLvl = sanitizeNonNegative(state.upgrades.autoPulse);
  const autoFactor = 1 + autoLvl * 0.1;
  return sanitizeNonNegative(turtleScore * gemBase * 0.55 * autoFactor);
}

export function calculateOfflineEarnings(state, elapsedSeconds) {
  const clamped = Math.min(Math.max(0, sanitizeNonNegative(elapsedSeconds)), MAX_OFFLINE_SECONDS);
  if (clamped < 15) return { seconds: 0, pearls: 0 };
  const rate = estimateIdleRatePerSec(state);
  const pearls = Math.floor(rate * clamped * 0.5);
  return { seconds: Math.floor(clamped), pearls: sanitizeNonNegative(pearls) };
}
