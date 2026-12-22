import { ACHIEVEMENTS, MOLT_PERKS, SAVE_VERSION, STAGES, TURTLE_SPECIES, TURTLE_UPGRADES, UPGRADES } from '../data/gameConfig.js';
import { sanitizeNonNegative } from './economy.js';

const VALID_ACHIEVEMENT_IDS = new Set(ACHIEVEMENTS.map((a) => a.id));
const VALID_STAGE_IDS = new Set(STAGES.map((s) => s.id));

export function createInitialPersistentState(nowMs = Date.now()) {
  const turtleCounts = {};
  for (const spec of TURTLE_SPECIES) {
    turtleCounts[spec.id] = spec.id === 'dasher' ? 2 : 0;
  }
  const turtleUpgrades = {};
  for (const upg of TURTLE_UPGRADES) {
    turtleUpgrades[upg.id] = 0;
  }
  const upgrades = {};
  for (const upg of UPGRADES) {
    upgrades[upg.id] = 0;
  }
  const moltPerks = {};
  for (const perk of MOLT_PERKS) {
    moltPerks[perk.id] = 0;
  }

  return {
    version: SAVE_VERSION,
    pearls: 0,
    runPearls: 0,
    lifetimePearls: 0,
    ancientScales: 0,
    totalMolts: 0,
    totalResonances: 0,
    bestCombo: 0,
    bossBreaks: 0,
    unlockedAchievements: [],
    turtleCounts,
    turtleUpgrades,
    upgrades,
    moltPerks,
    stageId: 'garden',
    muted: false,
    lastSavedAt: nowMs,
  };
}

export function serializeSave(state, nowMs = Date.now()) {
  const payload = {
    version: SAVE_VERSION,
    pearls: sanitizeNonNegative(state.pearls),
    runPearls: sanitizeNonNegative(state.runPearls),
    lifetimePearls: sanitizeNonNegative(state.lifetimePearls),
    ancientScales: Math.floor(sanitizeNonNegative(state.ancientScales)),
    totalMolts: Math.floor(sanitizeNonNegative(state.totalMolts)),
    totalResonances: Math.floor(sanitizeNonNegative(state.totalResonances)),
    bestCombo: Math.floor(sanitizeNonNegative(state.bestCombo)),
    bossBreaks: Math.floor(sanitizeNonNegative(state.bossBreaks)),
    unlockedAchievements: Array.isArray(state.unlockedAchievements)
      ? state.unlockedAchievements.filter((id) => VALID_ACHIEVEMENT_IDS.has(id))
      : [],
    turtleCounts: { ...state.turtleCounts },
    turtleUpgrades: { ...state.turtleUpgrades },
    upgrades: { ...state.upgrades },
    moltPerks: { ...state.moltPerks },
    stageId: VALID_STAGE_IDS.has(state.stageId) ? state.stageId : 'garden',
    muted: Boolean(state.muted),
    lastSavedAt: Number.isFinite(nowMs) ? nowMs : Date.now(),
  };
  return JSON.stringify(payload);
}

export function parseSave(rawJson, nowMs = Date.now()) {
  const base = createInitialPersistentState(nowMs);
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    return { state: base, recovered: false };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { state: base, recovered: true };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { state: base, recovered: true };
  }

  const next = createInitialPersistentState(nowMs);
  next.pearls = sanitizeNonNegative(parsed.pearls);
  next.runPearls = sanitizeNonNegative(parsed.runPearls);
  next.lifetimePearls = Math.max(next.runPearls, sanitizeNonNegative(parsed.lifetimePearls));
  next.ancientScales = Math.floor(sanitizeNonNegative(parsed.ancientScales));
  next.totalMolts = Math.floor(sanitizeNonNegative(parsed.totalMolts));
  next.totalResonances = Math.floor(sanitizeNonNegative(parsed.totalResonances));
  next.bestCombo = Math.floor(sanitizeNonNegative(parsed.bestCombo));
  next.bossBreaks = Math.floor(sanitizeNonNegative(parsed.bossBreaks));
  if (Array.isArray(parsed.unlockedAchievements)) {
    next.unlockedAchievements = Array.from(
      new Set(parsed.unlockedAchievements.filter((id) => typeof id === 'string' && VALID_ACHIEVEMENT_IDS.has(id)))
    );
  }
  next.stageId = typeof parsed.stageId === 'string' && VALID_STAGE_IDS.has(parsed.stageId) ? parsed.stageId : 'garden';
  next.muted = Boolean(parsed.muted);
  next.lastSavedAt = Number.isFinite(parsed.lastSavedAt) ? parsed.lastSavedAt : nowMs;

  if (parsed.turtleCounts && typeof parsed.turtleCounts === 'object') {
    let totalTurtles = 0;
    for (const spec of TURTLE_SPECIES) {
      const val = Math.min(
        spec.maxCount,
        Math.floor(sanitizeNonNegative(parsed.turtleCounts[spec.id]))
      );
      next.turtleCounts[spec.id] = val;
      totalTurtles += val;
    }
    if (totalTurtles === 0) {
      next.turtleCounts.dasher = 2;
    }
  }

  if (parsed.turtleUpgrades && typeof parsed.turtleUpgrades === 'object') {
    for (const upg of TURTLE_UPGRADES) {
      next.turtleUpgrades[upg.id] = Math.min(
        upg.maxLevel,
        Math.floor(sanitizeNonNegative(parsed.turtleUpgrades[upg.id]))
      );
    }
  }

  if (parsed.upgrades && typeof parsed.upgrades === 'object') {
    for (const upg of UPGRADES) {
      next.upgrades[upg.id] = Math.min(
        upg.maxLevel,
        Math.floor(sanitizeNonNegative(parsed.upgrades[upg.id]))
      );
    }
  }

  if (parsed.moltPerks && typeof parsed.moltPerks === 'object') {
    for (const perk of MOLT_PERKS) {
      next.moltPerks[perk.id] = Math.min(
        perk.maxLevel,
        Math.floor(sanitizeNonNegative(parsed.moltPerks[perk.id]))
      );
    }
  }

  return { state: next, recovered: false };
}
