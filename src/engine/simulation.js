import {
  ACHIEVEMENTS,
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BOSS_LOTUS_CONFIG,
  FEVER_CONFIG,
  SLINGSHOT_CONFIG,
  STAGES,
  TURTLE_SPECIES,
} from '../data/gameConfig.js';
import {
  calculateMoltReward,
  getAutoPulseInterval,
  getFeverDuration,
  getFeverMultiplier,
  getGemBaseValue,
  getGoldenGemChance,
  getHyperDuration,
  getMaxGems,
  getMoltPerkById,
  getMoltPerkCost,
  getPondTier,
  getPulseRadius,
  getResonanceBonusMultiplier,
  getResonanceRadius,
  getSlingshotPowerMultiplier,
  getSpeciesById,
  getSpeedMultiplier,
  getTurtleCost,
  getTurtleSizeMultiplier,
  getTurtleUpgradeById,
  getTurtleUpgradeCost,
  getTurtleValueMultiplier,
  getUpgradeById,
  getUpgradeCost,
  sanitizeNonNegative,
} from './economy.js';
import { createInitialPersistentState } from './save.js';

const MAX_RINGS = 18;
const MAX_ARCS = 12;
const MAX_SHARDS = 18;
const MAX_PARTICLES = 60;
const MAX_FLOATING_TEXTS = 16;
const MAX_CALLOUTS = 6;
const MAX_EVENTS = 64;

function pushRing(sim, ring) {
  if (sim.rings.length >= MAX_RINGS) sim.rings.shift();
  sim.rings.push(ring);
}

function pushArc(sim, arc) {
  if (sim.arcs.length >= MAX_ARCS) sim.arcs.shift();
  sim.arcs.push(arc);
}

function pushCallout(sim, text, x, y, color = '#fde047', scale = 1.0) {
  if (sim.callouts.length >= MAX_CALLOUTS) sim.callouts.shift();
  sim.callouts.push({
    text,
    x,
    y,
    color,
    scale,
    life: 0.95,
    maxLife: 0.95,
  });
}

export function createDeterministicRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createGameSimulation(initialPersistent = null, rng = Math.random) {
  const base = createInitialPersistentState();
  const persistent = initialPersistent
    ? {
        ...base,
        ...initialPersistent,
        turtleCounts: { ...base.turtleCounts, ...initialPersistent.turtleCounts },
        turtleUpgrades: { ...base.turtleUpgrades, ...initialPersistent.turtleUpgrades },
        upgrades: { ...base.upgrades, ...initialPersistent.upgrades },
        moltPerks: { ...base.moltPerks, ...initialPersistent.moltPerks },
        unlockedAchievements: Array.isArray(initialPersistent.unlockedAchievements)
          ? [...initialPersistent.unlockedAchievements]
          : [],
      }
    : base;

  const sim = {
    ...persistent,
    width: ARENA_WIDTH,
    height: ARENA_HEIGHT,
    safeMargins: { top: 120, bottom: 84, left: 28, right: 28 },
    turtles: [],
    gems: [],
    shards: [],
    rings: [],
    arcs: [],
    auraMotes: [],
    floatingTexts: [],
    particles: [],
    callouts: [],
    events: [],
    combo: 0,
    comboTimer: 0,
    feverCharge: 0,
    feverRemaining: 0,
    feverDecayGrace: 0,
    hitStopTimer: 0,
    bossLotus: null,
    bossSpawnTimer: BOSS_LOTUS_CONFIG.firstSpawnSec,
    autoPulseTimer: 0,
    gemSpawnTimer: 0,
    shakeIntensity: 0,
    recentEarnings: [],
    elapsedTime: 0,
    nextEntityId: 1,
    rng,
  };

  syncTurtlesWithCounts(sim);
  for (let i = 0; i < 14; i += 1) {
    spawnGem(sim);
  }
  return sim;
}

export function getStageObstacles(sim) {
  const stageId = sim.stageId || 'garden';
  if (stageId === 'garden') return [];
  const m = sim.safeMargins || { top: 120, bottom: 84, left: 28, right: 28 };
  const playW = Math.max(200, sim.width - m.left - m.right);
  const playH = Math.max(200, sim.height - m.top - m.bottom);
  const cx = m.left + playW * 0.5;
  const cy = m.top + playH * 0.5;
  const minDim = Math.min(playW, playH);
  const isPortrait = sim.height > sim.width;

  if (stageId === 'lotus_bumpers') {
    const r = Math.max(22, Math.min(34, minDim * 0.066));
    const spreadX = playW * (isPortrait ? 0.24 : 0.22);
    const spreadY = playH * (isPortrait ? 0.18 : 0.22);
    return [
      { x: cx, y: cy - spreadY, radius: r, kind: 'bumper', boost: 1.25, color: '#ff9ed2' },
      { x: cx - spreadX, y: cy + spreadY * 0.85, radius: r, kind: 'bumper', boost: 1.25, color: '#ff9ed2' },
      { x: cx + spreadX, y: cy + spreadY * 0.85, radius: r, kind: 'bumper', boost: 1.25, color: '#ff9ed2' },
    ];
  }

  if (stageId === 'twin_islands') {
    const r = Math.max(30, Math.min(46, minDim * 0.092));
    if (isPortrait) {
      return [
        { x: cx - playW * 0.24, y: cy - playH * 0.16, radius: r, kind: 'island', boost: 1.08, color: '#6ee7b7' },
        { x: cx + playW * 0.24, y: cy + playH * 0.16, radius: r, kind: 'island', boost: 1.08, color: '#6ee7b7' },
      ];
    }
    return [
      { x: cx - playW * 0.24, y: cy, radius: r, kind: 'island', boost: 1.08, color: '#6ee7b7' },
      { x: cx + playW * 0.24, y: cy, radius: r, kind: 'island', boost: 1.08, color: '#6ee7b7' },
    ];
  }

  if (stageId === 'star_pinball') {
    const r = Math.max(19, Math.min(28, minDim * 0.055));
    const dx = playW * (isPortrait ? 0.25 : 0.22);
    const dy = playH * (isPortrait ? 0.22 : 0.25);
    return [
      { x: cx, y: cy - dy, radius: r, kind: 'star', boost: 1.3, color: '#ffe066' },
      { x: cx, y: cy + dy, radius: r, kind: 'star', boost: 1.3, color: '#ffe066' },
      { x: cx - dx, y: cy, radius: r, kind: 'star', boost: 1.3, color: '#93e5ff' },
      { x: cx + dx, y: cy, radius: r, kind: 'star', boost: 1.3, color: '#93e5ff' },
    ];
  }

  return [];
}

function clampEntityToPlayfield(sim, entity, pad) {
  const m = sim.safeMargins || { top: 120, bottom: 84, left: 28, right: 28 };
  const minX = Math.min(sim.width * 0.45, m.left + pad);
  const maxX = Math.max(sim.width * 0.55, sim.width - m.right - pad);
  const minY = Math.min(sim.height * 0.45, m.top + pad);
  const maxY = Math.max(sim.height * 0.55, sim.height - m.bottom - pad);
  entity.x = Math.max(minX, Math.min(maxX, entity.x));
  entity.y = Math.max(minY, Math.min(maxY, entity.y));
}

function resolveObstacleOverlap(sim, entity, extraPad = 6) {
  const obstacles = getStageObstacles(sim);
  for (const obs of obstacles) {
    const dx = entity.x - obs.x;
    const dy = entity.y - obs.y;
    const minD = (entity.radius || 14) + obs.radius + extraPad;
    const d2 = dx * dx + dy * dy;
    if (d2 < minD * minD) {
      const d = Math.sqrt(d2) || 1;
      entity.x = obs.x + (dx / d) * minD;
      entity.y = obs.y + (dy / d) * minD;
    }
  }
}

export function setSafeMargins(sim, margins = {}) {
  const top = Math.max(24, Math.min(sim.height * 0.35, Math.round(sanitizeNonNegative(margins.top, 120))));
  const bottom = Math.max(24, Math.min(sim.height * 0.28, Math.round(sanitizeNonNegative(margins.bottom, 84))));
  const left = Math.max(20, Math.min(sim.width * 0.2, Math.round(sanitizeNonNegative(margins.left, 28))));
  const right = Math.max(20, Math.min(sim.width * 0.2, Math.round(sanitizeNonNegative(margins.right, 28))));
  sim.safeMargins = { top, bottom, left, right };
  for (const t of sim.turtles) {
    const minY = Math.min(sim.height * 0.45, Math.max(t.radius, top - 8));
    const maxY = Math.max(sim.height * 0.55, Math.min(sim.height - t.radius, sim.height - Math.max(16, bottom - 22)));
    t.y = Math.max(minY, Math.min(maxY, t.y));
    resolveObstacleOverlap(sim, t, 4);
  }
  for (const g of sim.gems) {
    clampEntityToPlayfield(sim, g, g.radius + 8);
    resolveObstacleOverlap(sim, g, 8);
  }
  if (sim.bossLotus) {
    clampEntityToPlayfield(sim, sim.bossLotus, sim.bossLotus.radius + 14);
    resolveObstacleOverlap(sim, sim.bossLotus, 16);
  }
}

export function setStage(sim, stageId) {
  if (!STAGES.some((s) => s.id === stageId)) return false;
  sim.stageId = stageId;
  for (const t of sim.turtles) {
    resolveObstacleOverlap(sim, t, 4);
  }
  for (const g of sim.gems) {
    resolveObstacleOverlap(sim, g, 8);
    clampEntityToPlayfield(sim, g, g.radius + 8);
  }
  if (sim.bossLotus) {
    resolveObstacleOverlap(sim, sim.bossLotus, 16);
    clampEntityToPlayfield(sim, sim.bossLotus, sim.bossLotus.radius + 14);
  }
  return true;
}

export function setArenaSize(sim, width, height) {
  const w = Math.max(360, Math.min(2400, Math.round(sanitizeNonNegative(width, ARENA_WIDTH))));
  const h = Math.max(360, Math.min(2400, Math.round(sanitizeNonNegative(height, ARENA_HEIGHT))));
  sim.width = w;
  sim.height = h;
  for (const t of sim.turtles) {
    t.x = Math.max(t.radius, Math.min(sim.width - t.radius, t.x));
    t.y = Math.max(t.radius, Math.min(sim.height - t.radius, t.y));
    resolveObstacleOverlap(sim, t, 4);
  }
  for (const g of sim.gems) {
    clampEntityToPlayfield(sim, g, g.radius + 8);
    resolveObstacleOverlap(sim, g, 8);
  }
  if (sim.bossLotus) {
    clampEntityToPlayfield(sim, sim.bossLotus, sim.bossLotus.radius + 14);
    resolveObstacleOverlap(sim, sim.bossLotus, 16);
  }
}

function pushEvent(sim, type, payload = {}) {
  if (sim.events.length >= MAX_EVENTS) sim.events.shift();
  sim.events.push({ type, ...payload });
}

export function drainEvents(sim) {
  const out = sim.events;
  sim.events = [];
  return out;
}

export function syncTurtlesWithCounts(sim) {
  const existingBySpecies = new Map();
  for (const t of sim.turtles) {
    const arr = existingBySpecies.get(t.speciesId) || [];
    arr.push(t);
    existingBySpecies.set(t.speciesId, arr);
  }

  const sizeMult = getTurtleSizeMultiplier(sim);
  const nextTurtles = [];
  for (const spec of TURTLE_SPECIES) {
    const targetCount = Math.min(spec.maxCount, Math.floor(sanitizeNonNegative(sim.turtleCounts[spec.id])));
    const current = existingBySpecies.get(spec.id) || [];
    for (let i = 0; i < targetCount; i += 1) {
      if (i < current.length) {
        current[i].radius = spec.radius * sizeMult;
        nextTurtles.push(current[i]);
      } else {
        nextTurtles.push(createTurtleEntity(sim, spec));
      }
    }
  }
  sim.turtles = nextTurtles;
}

function createTurtleEntity(sim, spec) {
  const radius = spec.radius * getTurtleSizeMultiplier(sim);
  const m = sim.safeMargins || { top: 120, bottom: 84, left: 28, right: 28 };
  const minX = Math.min(sim.width * 0.45, m.left + radius + 12);
  const maxX = Math.max(sim.width * 0.55, sim.width - m.right - radius - 12);
  const minY = Math.min(sim.height * 0.45, Math.max(radius + 12, m.top + radius));
  const maxY = Math.max(sim.height * 0.55, sim.height - m.bottom - radius);
  const x = minX + sim.rng() * Math.max(10, maxX - minX);
  const y = minY + sim.rng() * Math.max(10, maxY - minY);
  const angle = sim.rng() * Math.PI * 2;
  const speed = spec.baseSpeed * getSpeedMultiplier(sim);
  return {
    id: sim.nextEntityId++,
    speciesId: spec.id,
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius,
    rotation: angle,
    spinVelocity: 0,
    hyperTimer: 0,
    hyperChain: 0,
    flickTimer: 0,
    bossHitCooldown: 0,
    resonanceCooldown: 0,
    squash: 1,
    flashTimer: 0,
    auraSpawnTimer: 0,
    trail: [],
  };
}

function spawnGem(sim) {
  const maxGems = getMaxGems(sim);
  if (sim.gems.length >= maxGems) return;
  const isGolden = sim.rng() < getGoldenGemChance(sim);
  const radius = isGolden ? 15 : 10 + sim.rng() * 3;
  const m = sim.safeMargins || { top: 120, bottom: 84, left: 28, right: 28 };
  const minX = Math.min(sim.width * 0.45, m.left + radius + 10);
  const maxX = Math.max(sim.width * 0.55, sim.width - m.right - radius - 10);
  const minY = Math.min(sim.height * 0.45, m.top + radius + 10);
  const maxY = Math.max(sim.height * 0.55, sim.height - m.bottom - radius - 10);
  const obstacles = getStageObstacles(sim);

  let x = minX + sim.rng() * Math.max(10, maxX - minX);
  let y = minY + sim.rng() * Math.max(10, maxY - minY);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const blocked = obstacles.some((o) => (x - o.x) ** 2 + (y - o.y) ** 2 < (radius + o.radius + 14) ** 2);
    if (!blocked) break;
    x = minX + sim.rng() * Math.max(10, maxX - minX);
    y = minY + sim.rng() * Math.max(10, maxY - minY);
  }

  sim.gems.push({
    id: sim.nextEntityId++,
    x,
    y,
    radius,
    isGolden,
    valueFactor: isGolden ? 2.5 : 1,
    pulsePhase: sim.rng() * Math.PI * 2,
    spawnScale: 0.1,
  });
}

function addPearls(sim, amount, x, y, color = '#fef08a', isBig = false) {
  const safeAmount = sanitizeNonNegative(amount);
  if (safeAmount <= 0) return;
  sim.pearls += safeAmount;
  sim.runPearls += safeAmount;
  sim.lifetimePearls += safeAmount;
  sim.recentEarnings.push({ time: sim.elapsedTime, amount: safeAmount });

  if (sim.floatingTexts.length < MAX_FLOATING_TEXTS) {
    sim.floatingTexts.push({
      x,
      y,
      vy: isBig ? -68 : -48,
      amount: safeAmount,
      color,
      life: isBig ? 1.05 : 0.78,
      maxLife: isBig ? 1.05 : 0.78,
      scale: isBig ? 1.28 : 1.0,
    });
  }
}

function spawnParticles(sim, x, y, color, count = 6, speed = 130) {
  for (let i = 0; i < count; i += 1) {
    if (sim.particles.length >= MAX_PARTICLES) break;
    const ang = sim.rng() * Math.PI * 2;
    const spd = speed * (0.4 + sim.rng() * 0.9);
    sim.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: 2.5 + sim.rng() * 3.5,
      color,
      life: 0.35 + sim.rng() * 0.35,
      maxLife: 0.7,
    });
  }
}

function chargeFever(sim, delta) {
  sim.feverDecayGrace = FEVER_CONFIG.decayGraceSec;
  if (sim.feverRemaining > 0) return;
  sim.feverCharge = Math.min(100, sim.feverCharge + delta);
  if (sim.feverCharge >= 100) {
    sim.feverCharge = 0;
    sim.feverRemaining = getFeverDuration(sim);
    sim.shakeIntensity = Math.max(sim.shakeIntensity, 10);
    const hyperDur = getHyperDuration(sim);
    for (const t of sim.turtles) {
      t.hyperTimer = Math.max(t.hyperTimer, hyperDur);
      t.spinVelocity = 16;
    }
    pushCallout(sim, 'FEVER TIME!', sim.width * 0.5, sim.height * 0.32, '#fde047', 1.35);
    pushEvent(sim, 'fever_start', { duration: sim.feverRemaining });
  }
}

function bumpCombo(sim) {
  sim.combo += 1;
  sim.comboTimer = 2.6;
  if (sim.combo > sim.bestCombo) {
    sim.bestCombo = sim.combo;
  }
}

function collectGem(sim, gemIndex, sourceTurtle, extraMultiplier = 1, allowShockwave = true) {
  if (gemIndex < 0 || gemIndex >= sim.gems.length) return;
  const gem = sim.gems[gemIndex];
  if (!gem) return;
  sim.gems.splice(gemIndex, 1);

  bumpCombo(sim);
  const spec = sourceTurtle ? getSpeciesById(sourceTurtle.speciesId) : null;
  const speciesMult = spec ? spec.gemMultiplier : 1;
  const turtleTrainMult = sourceTurtle ? getTurtleValueMultiplier(sim) : 1;
  const hyperMult =
    sourceTurtle && sourceTurtle.hyperTimer > 0
      ? 1.15 + Math.min(sourceTurtle.hyperChain, 4) * 0.1
      : 1;
  const flickMult =
    sourceTurtle && sourceTurtle.flickTimer > 0 ? SLINGSHOT_CONFIG.flickValueMult : 1;
  const comboMult = 1 + Math.min(sim.combo, 25) * 0.015;
  const feverMult = sim.feverRemaining > 0 ? getFeverMultiplier(sim) : 1;
  const totalValue =
    getGemBaseValue(sim) *
    gem.valueFactor *
    speciesMult *
    turtleTrainMult *
    hyperMult *
    flickMult *
    comboMult *
    feverMult *
    extraMultiplier;

  const textColor = gem.isGolden ? '#fde047' : sim.feverRemaining > 0 ? '#f9a8d4' : '#a7f3d0';
  addPearls(sim, totalValue, gem.x, gem.y, textColor, gem.isGolden || extraMultiplier > 1.5);
  spawnParticles(sim, gem.x, gem.y, gem.isGolden ? '#fde047' : '#5eead4', gem.isGolden ? 12 : 6, gem.isGolden ? 185 : 120);
  chargeFever(sim, gem.isGolden ? FEVER_CONFIG.chargePerGem * 2.0 : FEVER_CONFIG.chargePerGem);

  pushEvent(sim, 'gem_collect', {
    combo: sim.combo,
    isGolden: gem.isGolden,
    value: totalValue,
  });

  if (allowShockwave && spec && spec.shockwaveRadius) {
    pushRing(sim, {
      x: gem.x,
      y: gem.y,
      radius: 10,
      maxRadius: spec.shockwaveRadius,
      color: spec.glowColor,
      life: 0.32,
      maxLife: 0.32,
    });
    shatterGemsInRadius(sim, gem.x, gem.y, spec.shockwaveRadius, sourceTurtle, 1.15);
  }
}

function shatterGemsInRadius(sim, cx, cy, radius, sourceTurtle, extraMult = 1) {
  const r2 = radius * radius;
  const targetIds = [];
  for (let i = 0; i < sim.gems.length; i += 1) {
    const g = sim.gems[i];
    const dx = g.x - cx;
    const dy = g.y - cy;
    if (dx * dx + dy * dy <= r2) {
      targetIds.push(g.id);
    }
  }
  for (const id of targetIds) {
    const idx = sim.gems.findIndex((g) => g.id === id);
    if (idx !== -1) {
      collectGem(sim, idx, sourceTurtle, extraMult, false);
    }
  }
}

function spawnBossLotus(sim) {
  const r = BOSS_LOTUS_CONFIG.radius;
  const m = sim.safeMargins || { top: 120, bottom: 84, left: 28, right: 28 };
  const minX = Math.min(sim.width * 0.45, Math.max(m.left + r + 18, sim.width * 0.18));
  const maxX = Math.max(sim.width * 0.55, Math.min(sim.width - m.right - r - 18, sim.width * 0.82));
  const minY = Math.min(sim.height * 0.45, Math.max(m.top + r + 24, sim.height * 0.24));
  const maxY = Math.max(sim.height * 0.55, Math.min(sim.height - m.bottom - r - 24, sim.height * 0.76));
  const obstacles = getStageObstacles(sim);
  let x = minX + sim.rng() * Math.max(10, maxX - minX);
  let y = minY + sim.rng() * Math.max(10, maxY - minY);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const blocked = obstacles.some((o) => (x - o.x) ** 2 + (y - o.y) ** 2 < (r + o.radius + 22) ** 2);
    if (!blocked) break;
    x = minX + sim.rng() * Math.max(10, maxX - minX);
    y = minY + sim.rng() * Math.max(10, maxY - minY);
  }
  const scaledHp = BOSS_LOTUS_CONFIG.baseHp + Math.min(18, Math.floor(sim.turtles.length * 1.2));

  sim.bossLotus = {
    x,
    y,
    radius: r,
    hp: scaledHp,
    maxHp: scaledHp,
    timeLeft: BOSS_LOTUS_CONFIG.durationSec,
    maxTime: BOSS_LOTUS_CONFIG.durationSec,
    pulsePhase: 0,
    flashTimer: 0,
    squash: 1.3,
  };
  pushCallout(sim, '黄金蓮出現！亀をぶつけて！', x, y - r - 24, '#fde047', 1.05);
  pushEvent(sim, 'boss_spawn', { x, y });
}

function damageBossLotus(sim, damage, sourceTurtle, hitX, hitY) {
  const boss = sim.bossLotus;
  if (!boss || damage <= 0) return;

  boss.hp = Math.max(0, boss.hp - damage);
  boss.flashTimer = 0.16;
  boss.squash = 1.24;
  sim.feverDecayGrace = FEVER_CONFIG.decayGraceSec;

  const progress = 1 - boss.hp / Math.max(1, boss.maxHp);
  spawnParticles(sim, hitX, hitY, '#fde047', 8, 175);
  pushRing(sim, {
    x: boss.x,
    y: boss.y,
    radius: boss.radius * 0.7,
    maxRadius: boss.radius * 1.6,
    color: '#fde047',
    life: 0.28,
    maxLife: 0.28,
  });

  if (boss.hp > 0) {
    const chipBonus =
      getGemBaseValue(sim) *
      getTurtleValueMultiplier(sim) *
      1.6 *
      (sim.feverRemaining > 0 ? getFeverMultiplier(sim) : 1);
    addPearls(sim, chipBonus, hitX, hitY - 12, '#fef08a', damage >= 3);
    pushEvent(sim, 'boss_hit', { progress, damage });
    return;
  }

  // Boss Broken!
  const bx = boss.x;
  const by = boss.y;
  sim.bossLotus = null;
  sim.bossBreaks += 1;
  sim.hitStopTimer = Math.max(sim.hitStopTimer, 0.055);
  sim.shakeIntensity = Math.max(sim.shakeIntensity, 14);

  const feverMult = sim.feverRemaining > 0 ? getFeverMultiplier(sim) : 1;
  const jackpot =
    getGemBaseValue(sim) *
    getTurtleValueMultiplier(sim) *
    BOSS_LOTUS_CONFIG.rewardMultiplier *
    feverMult;

  addPearls(sim, jackpot, bx, by - 14, '#fde047', true);
  spawnParticles(sim, bx, by, '#fde047', 26, 290);
  pushRing(sim, {
    x: bx,
    y: by,
    radius: 20,
    maxRadius: 240,
    color: '#fde047',
    life: 0.6,
    maxLife: 0.6,
    isResonance: true,
  });

  for (let i = 0; i < BOSS_LOTUS_CONFIG.bonusGemsOnBreak; i += 1) {
    if (sim.gems.length >= getMaxGems(sim) + 10) break;
    const ang = (Math.PI * 2 * i) / BOSS_LOTUS_CONFIG.bonusGemsOnBreak + sim.rng() * 0.25;
    const dist = 54 + sim.rng() * 68;
    sim.gems.push({
      id: sim.nextEntityId++,
      x: Math.max(28, Math.min(sim.width - 28, bx + Math.cos(ang) * dist)),
      y: Math.max(28, Math.min(sim.height - 28, by + Math.sin(ang) * dist)),
      radius: 15,
      isGolden: true,
      valueFactor: 2.5,
      pulsePhase: sim.rng() * Math.PI * 2,
      spawnScale: 0.2,
    });
  }

  chargeFever(sim, BOSS_LOTUS_CONFIG.feverChargeOnBreak);
  pushCallout(sim, 'LOTUS BREAK!', bx, by - 26, '#fde047', 1.45);
  pushEvent(sim, 'boss_break', { reward: jackpot, x: bx, y: by });
}

function checkAchievements(sim) {
  if (!Array.isArray(sim.unlockedAchievements)) {
    sim.unlockedAchievements = [];
  }
  const totalTurtles = sim.turtles.length;
  const tierId = getPondTier(sim.lifetimePearls).id;

  const checks = {
    first_resonance: sim.totalResonances >= 1,
    combo_15: sim.bestCombo >= 15,
    first_fever: sim.feverRemaining > 0,
    boss_break_1: sim.bossBreaks >= 1,
    turtles_5: totalTurtles >= 5,
    tier_lotus: tierId !== 'garden',
  };

  for (const ach of ACHIEVEMENTS) {
    if (sim.unlockedAchievements.includes(ach.id)) continue;
    if (!checks[ach.id]) continue;
    sim.unlockedAchievements.push(ach.id);
    const reward = 0;
    pushEvent(sim, 'achievement', {
      id: ach.id,
      title: ach.title,
      desc: ach.desc,
      reward,
    });
  }
}

function triggerShellResonance(sim, a, b) {
  const mx = (a.x + b.x) * 0.5;
  const my = (a.y + b.y) * 0.5;
  const isPerfect = a.flickTimer > 0 || b.flickTimer > 0;
  const chain = Math.min(6, Math.max(a.hyperChain, b.hyperChain) + 1);
  const hyperDur = getHyperDuration(sim);

  a.hyperTimer = hyperDur;
  b.hyperTimer = hyperDur;
  a.hyperChain = chain;
  b.hyperChain = chain;
  a.resonanceCooldown = 0.65;
  b.resonanceCooldown = 0.65;
  a.spinVelocity = 18;
  b.spinVelocity = -18;
  a.squash = isPerfect ? 1.5 : 1.35;
  b.squash = isPerfect ? 1.5 : 1.35;
  a.flashTimer = 0.24;
  b.flashTimer = 0.24;

  sim.totalResonances += 1;
  bumpCombo(sim);

  const ringRadius = getResonanceRadius(sim) * (isPerfect ? 1.25 : 1);
  const bonusMult =
    getResonanceBonusMultiplier(sim, chain) * (isPerfect ? SLINGSHOT_CONFIG.perfectResonanceMult : 1);

  pushRing(sim, {
    x: mx,
    y: my,
    radius: 14,
    maxRadius: ringRadius,
    color: isPerfect || chain >= 3 ? '#fde047' : '#38bdf8',
    life: 0.48,
    maxLife: 0.48,
    isResonance: true,
  });

  pushArc(sim, {
    x1: a.x,
    y1: a.y,
    x2: b.x,
    y2: b.y,
    life: 0.34,
    maxLife: 0.34,
    color: isPerfect || chain >= 3 ? '#fde047' : '#67e8f9',
  });

  if (isPerfect) {
    sim.hitStopTimer = Math.max(sim.hitStopTimer, 0.035);
    pushCallout(sim, chain >= 2 ? `PERFECT x${chain}!` : 'PERFECT!', mx, my - 24, '#fde047', 1.25);
  } else if (chain >= 2) {
    pushCallout(sim, `CHAIN x${chain}!`, mx, my - 20, '#67e8f9', 1.05);
  }

  sim.shakeIntensity = Math.max(sim.shakeIntensity, Math.min(11, (isPerfect ? 5.5 : 3.5) + chain * 0.9));
  spawnParticles(sim, mx, my, '#fde047', isPerfect ? 18 : 14, isPerfect ? 240 : 210);
  chargeFever(sim, FEVER_CONFIG.chargePerResonance * (isPerfect ? 1.35 : 1));

  const instantBonus =
    getGemBaseValue(sim) *
    getTurtleValueMultiplier(sim) *
    bonusMult *
    (sim.feverRemaining > 0 ? getFeverMultiplier(sim) : 1);
  addPearls(sim, instantBonus, mx, my - 10, '#fde047', true);

  shatterGemsInRadius(sim, mx, my, ringRadius, a, bonusMult);

  if (sim.bossLotus) {
    const boss = sim.bossLotus;
    const bdx = boss.x - mx;
    const bdy = boss.y - my;
    if (bdx * bdx + bdy * bdy <= (ringRadius + boss.radius) ** 2) {
      damageBossLotus(sim, isPerfect ? 5 : 4, a, mx, my);
    }
  }

  for (const t of [a, b]) {
    const spec = getSpeciesById(t.speciesId);
    if (spec && spec.splitShards) {
      for (let s = 0; s < spec.splitShards; s += 1) {
        if (sim.shards.length >= MAX_SHARDS) break;
        const ang = (Math.PI * 2 * s) / spec.splitShards + sim.rng() * 0.5;
        sim.shards.push({
          x: mx,
          y: my,
          vx: Math.cos(ang) * 420,
          vy: Math.sin(ang) * 420,
          life: 1.4,
          color: spec.glowColor,
          sourceTurtle: t,
        });
      }
    }
  }

  pushEvent(sim, 'shell_resonance', { chain, isPerfect, x: mx, y: my, bonus: instantBonus });
}

export function triggerLaunchPulse(sim, x, y, isAuto = false) {
  const cx = Math.max(0, Math.min(sim.width, sanitizeNonNegative(x, sim.width * 0.5)));
  const cy = Math.max(0, Math.min(sim.height, sanitizeNonNegative(y, sim.height * 0.5)));
  const radius = getPulseRadius(sim);
  const pulseLvl = sanitizeNonNegative(sim.upgrades.pulseForce);
  const boostFactor = isAuto ? 1.48 + pulseLvl * 0.06 : 1.78 + pulseLvl * 0.08;

  pushRing(sim, {
    x: cx,
    y: cy,
    radius: isAuto ? 8 : radius * 1.15,
    maxRadius: isAuto ? radius : radius * 1.15,
    color: isAuto ? '#38bdf8' : '#67e8f9',
    life: 0.42,
    maxLife: 0.42,
    isPulse: true,
    inward: !isAuto,
  });

  if (!isAuto) {
    chargeFever(sim, FEVER_CONFIG.chargePerPulse);
    spawnParticles(sim, cx, cy, '#67e8f9', 8, 120);
    pushEvent(sim, 'pulse', { x: cx, y: cy });
  }

  const influenceRadius = isAuto ? radius : radius * 1.7;
  let pulledCount = 0;
  for (const t of sim.turtles) {
    const dx = cx - t.x;
    const dy = cy - t.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= influenceRadius + t.radius) {
      const spec = getSpeciesById(t.speciesId);
      const targetSpeed = (spec ? spec.baseSpeed : 220) * getSpeedMultiplier(sim) * boostFactor;
      if (!isAuto && dist > 22) {
        // Strong vortex pull with visible suction tether arc
        const nx = dx / dist;
        const ny = dy / dist;
        t.vx = nx * targetSpeed;
        t.vy = ny * targetSpeed;
        t.flashTimer = Math.max(t.flashTimer, 0.14);
        pulledCount += 1;
        if (pulledCount <= 4) {
          pushArc(sim, {
            x1: cx,
            y1: cy,
            x2: t.x,
            y2: t.y,
            life: 0.24,
            maxLife: 0.24,
            color: '#67e8f9',
          });
        }
      } else {
        const nx = dist > 1 ? -dx / dist : Math.cos(sim.rng() * Math.PI * 2);
        const ny = dist > 1 ? -dy / dist : Math.sin(sim.rng() * Math.PI * 2);
        t.vx = nx * targetSpeed;
        t.vy = ny * targetSpeed;
      }
      t.spinVelocity = (sim.rng() > 0.5 ? 1 : -1) * 16;
      t.squash = 1.3;
      t.hyperTimer = Math.max(t.hyperTimer, 1.8);
    }
  }

  if (!isAuto) {
    const gemPullR2 = (radius * 1.55) ** 2;
    for (const g of sim.gems) {
      const dx = cx - g.x;
      const dy = cy - g.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 16 && d2 < gemPullR2) {
        g.x += dx * 0.26;
        g.y += dy * 0.26;
      }
    }
  }

  shatterGemsInRadius(sim, cx, cy, radius * 0.78, null, 1.15 + pulseLvl * 0.18);

  if (!isAuto && sim.bossLotus) {
    const boss = sim.bossLotus;
    const bdx = boss.x - cx;
    const bdy = boss.y - cy;
    if (bdx * bdx + bdy * bdy <= (boss.radius + radius * 0.45) ** 2) {
      damageBossLotus(sim, 1, null, cx, cy);
    }
  }
}

export function findSlingshotTurtle(sim, x, y) {
  const px = sanitizeNonNegative(x, sim.width * 0.5);
  const py = sanitizeNonNegative(y, sim.height * 0.5);
  const maxR2 = SLINGSHOT_CONFIG.lockRadius ** 2;
  let best = null;
  let bestD2 = maxR2;
  for (const t of sim.turtles) {
    const dx = t.x - px;
    const dy = t.y - py;
    const d2 = dx * dx + dy * dy;
    if (d2 <= bestD2) {
      bestD2 = d2;
      best = t;
    }
  }
  return best;
}

export function triggerSlingshotLaunch(sim, turtleId, dirX, dirY, power01 = 1) {
  const t = sim.turtles.find((item) => item.id === turtleId);
  if (!t) return false;
  const len = Math.hypot(dirX, dirY);
  const nx = len > 0.001 ? dirX / len : 1;
  const ny = len > 0.001 ? dirY / len : 0;
  const clampedPower = Math.max(0.15, Math.min(1, Number.isFinite(power01) ? power01 : 0.5));

  const spec = getSpeciesById(t.speciesId);
  const baseSpeed = (spec ? spec.baseSpeed : 240) * getSpeedMultiplier(sim) * getSlingshotPowerMultiplier(sim);
  const boost =
    SLINGSHOT_CONFIG.speedBoostMin +
    (SLINGSHOT_CONFIG.speedBoostMax - SLINGSHOT_CONFIG.speedBoostMin) * clampedPower;

  t.vx = nx * baseSpeed * boost;
  t.vy = ny * baseSpeed * boost;
  t.flickTimer = SLINGSHOT_CONFIG.flickDurationSec;
  t.hyperTimer = Math.max(t.hyperTimer, 2.4);
  t.spinVelocity = 22;
  t.squash = 1.42;
  t.flashTimer = 0.18;
  t.rotation = Math.atan2(ny, nx);

  pushRing(sim, {
    x: t.x,
    y: t.y,
    radius: t.radius * 0.9,
    maxRadius: 95 + clampedPower * 45,
    color: '#fde047',
    life: 0.34,
    maxLife: 0.34,
    isPulse: true,
  });
  spawnParticles(sim, t.x, t.y, '#fde047', 10, 175);
  chargeFever(sim, FEVER_CONFIG.chargePerFlick);
  pushEvent(sim, 'slingshot_launch', { turtleId: t.id, power: clampedPower, x: t.x, y: t.y });
  return true;
}

export function buyTurtle(sim, speciesId) {
  const spec = getSpeciesById(speciesId);
  if (!spec) return false;
  const current = Math.floor(sanitizeNonNegative(sim.turtleCounts[speciesId]));
  if (current >= spec.maxCount) return false;
  const cost = getTurtleCost(speciesId, current);
  if (sim.pearls < cost) return false;

  sim.pearls -= cost;
  sim.turtleCounts[speciesId] = current + 1;
  syncTurtlesWithCounts(sim);
  checkAchievements(sim);
  pushEvent(sim, 'purchase', { kind: 'turtle', id: speciesId });
  return true;
}

export function buyTurtleUpgrade(sim, upgradeId) {
  const upg = getTurtleUpgradeById(upgradeId);
  if (!upg) return false;
  const current = Math.floor(sanitizeNonNegative(sim.turtleUpgrades[upgradeId]));
  if (current >= upg.maxLevel) return false;
  const cost = getTurtleUpgradeCost(upgradeId, current);
  if (sim.pearls < cost) return false;

  sim.pearls -= cost;
  sim.turtleUpgrades[upgradeId] = current + 1;
  syncTurtlesWithCounts(sim);
  pushEvent(sim, 'purchase', { kind: 'turtle_upgrade', id: upgradeId });
  return true;
}

export function buyUpgrade(sim, upgradeId) {
  const upg = getUpgradeById(upgradeId);
  if (!upg) return false;
  const current = Math.floor(sanitizeNonNegative(sim.upgrades[upgradeId]));
  if (current >= upg.maxLevel) return false;
  const cost = getUpgradeCost(upgradeId, current);
  if (sim.pearls < cost) return false;

  sim.pearls -= cost;
  sim.upgrades[upgradeId] = current + 1;
  pushEvent(sim, 'purchase', { kind: 'upgrade', id: upgradeId });
  return true;
}

export function buyMoltPerk(sim, perkId) {
  const perk = getMoltPerkById(perkId);
  if (!perk) return false;
  const current = Math.floor(sanitizeNonNegative(sim.moltPerks[perkId]));
  if (current >= perk.maxLevel) return false;
  const cost = getMoltPerkCost(perkId, current);
  if (sim.ancientScales < cost) return false;

  sim.ancientScales -= cost;
  sim.moltPerks[perkId] = current + 1;
  pushEvent(sim, 'purchase', { kind: 'molt_perk', id: perkId });
  return true;
}

export function performMolt(sim) {
  const reward = calculateMoltReward(sim.runPearls);
  if (reward <= 0) return 0;

  sim.ancientScales += reward;
  sim.totalMolts += 1;
  sim.pearls = 0;
  sim.runPearls = 0;
  sim.combo = 0;
  sim.comboTimer = 0;
  sim.feverCharge = 0;
  sim.feverRemaining = 0;

  const headstart = Math.floor(sanitizeNonNegative(sim.moltPerks.moltHeadstart));
  for (const spec of TURTLE_SPECIES) {
    sim.turtleCounts[spec.id] = spec.id === 'dasher' ? 2 + headstart : 0;
  }
  for (const key of Object.keys(sim.turtleUpgrades)) {
    sim.turtleUpgrades[key] = 0;
  }
  for (const key of Object.keys(sim.upgrades)) {
    sim.upgrades[key] = 0;
  }

  sim.turtles = [];
  sim.gems = [];
  sim.shards = [];
  sim.auraMotes = [];
  sim.callouts = [];
  sim.bossLotus = null;
  sim.bossSpawnTimer = BOSS_LOTUS_CONFIG.firstSpawnSec;
  sim.hitStopTimer = 0;
  sim.feverDecayGrace = 0;
  syncTurtlesWithCounts(sim);
  for (let i = 0; i < 14; i += 1) {
    spawnGem(sim);
  }
  sim.shakeIntensity = 12;
  pushEvent(sim, 'molt', { reward, totalScales: sim.ancientScales });
  return reward;
}

export function getRollingPearlsPerSec(sim) {
  const cutoff = sim.elapsedTime - 5;
  let sum = 0;
  for (const entry of sim.recentEarnings) {
    if (entry.time >= cutoff) sum += entry.amount;
  }
  return sanitizeNonNegative(sum / 5);
}

export function stepSimulation(sim, rawDt) {
  const dt = Math.min(Math.max(0, Number.isFinite(rawDt) ? rawDt : 0), 0.05);
  if (dt <= 0) return;

  if (sim.hitStopTimer > 0) {
    sim.hitStopTimer = Math.max(0, sim.hitStopTimer - dt);
    if (sim.shakeIntensity > 0) {
      sim.shakeIntensity = Math.max(0, sim.shakeIntensity - dt * 14);
    }
    return;
  }

  sim.elapsedTime += dt;

  const cutoff = sim.elapsedTime - 5;
  while (sim.recentEarnings.length > 0 && sim.recentEarnings[0].time < cutoff) {
    sim.recentEarnings.shift();
  }

  if (sim.feverDecayGrace > 0) {
    sim.feverDecayGrace = Math.max(0, sim.feverDecayGrace - dt);
  }

  if (sim.feverRemaining > 0) {
    sim.feverRemaining = Math.max(0, sim.feverRemaining - dt);
    if (sim.feverRemaining === 0) {
      pushEvent(sim, 'fever_end');
    }
  } else if (sim.feverCharge > 0 && sim.feverDecayGrace <= 0) {
    sim.feverCharge = Math.max(0, sim.feverCharge - FEVER_CONFIG.decayPerSec * dt);
  }

  if (sim.comboTimer > 0) {
    sim.comboTimer = Math.max(0, sim.comboTimer - dt);
    if (sim.comboTimer === 0) {
      sim.combo = 0;
    }
  }

  if (sim.shakeIntensity > 0) {
    sim.shakeIntensity = Math.max(0, sim.shakeIntensity - dt * 28);
  }

  const autoInterval = getAutoPulseInterval(sim);
  if (Number.isFinite(autoInterval)) {
    sim.autoPulseTimer += dt;
    if (sim.autoPulseTimer >= autoInterval) {
      sim.autoPulseTimer = 0;
      const target = sim.turtles.length > 0 ? sim.turtles[Math.floor(sim.rng() * sim.turtles.length)] : null;
      const px = target ? target.x : sim.width * 0.5;
      const py = target ? target.y : sim.height * 0.5;
      triggerLaunchPulse(sim, px, py, true);
    }
  }

  const densityLvl = sanitizeNonNegative(sim.upgrades.gemDensity);
  const spawnInterval = (sim.feverRemaining > 0 ? 0.42 : 0.95) / (1 + densityLvl * 0.1);
  sim.gemSpawnTimer += dt;
  while (sim.gemSpawnTimer >= spawnInterval) {
    sim.gemSpawnTimer -= spawnInterval;
    spawnGem(sim);
  }

  for (const g of sim.gems) {
    g.pulsePhase += dt * 3.5;
    if (g.spawnScale < 1) {
      g.spawnScale = Math.min(1, g.spawnScale + dt * 5);
    }
  }

  if (!sim.bossLotus) {
    sim.bossSpawnTimer -= dt;
    if (sim.bossSpawnTimer <= 0) {
      spawnBossLotus(sim);
      sim.bossSpawnTimer = BOSS_LOTUS_CONFIG.spawnIntervalSec;
    }
  } else {
    sim.bossLotus.pulsePhase += dt * 4.2;
    if (sim.bossLotus.flashTimer > 0) {
      sim.bossLotus.flashTimer = Math.max(0, sim.bossLotus.flashTimer - dt);
    }
    sim.bossLotus.squash += (1 - sim.bossLotus.squash) * Math.min(1, dt * 10);
    sim.bossLotus.timeLeft -= dt;
    if (sim.bossLotus.timeLeft <= 0) {
      sim.bossLotus = null;
    }
  }

  const globalSpeedMult = getSpeedMultiplier(sim) * (sim.feverRemaining > 0 ? 1.35 : 1);
  const stageObstacles = getStageObstacles(sim);
  for (const t of sim.turtles) {
    const spec = getSpeciesById(t.speciesId);
    const baseSpeed = (spec ? spec.baseSpeed : 200) * globalSpeedMult;

    if (t.hyperTimer > 0) {
      t.hyperTimer = Math.max(0, t.hyperTimer - dt);
      if (t.hyperTimer === 0) t.hyperChain = 0;
    }
    if (t.flickTimer > 0) t.flickTimer = Math.max(0, t.flickTimer - dt);
    if (t.bossHitCooldown > 0) t.bossHitCooldown = Math.max(0, t.bossHitCooldown - dt);
    if (t.resonanceCooldown > 0) t.resonanceCooldown = Math.max(0, t.resonanceCooldown - dt);
    if (t.flashTimer > 0) t.flashTimer = Math.max(0, t.flashTimer - dt);
    t.squash += (1 - t.squash) * Math.min(1, dt * 12);

    const curSpeed = Math.hypot(t.vx, t.vy);
    const targetSpeed =
      t.flickTimer > 0 ? baseSpeed * 1.9 : t.hyperTimer > 0 ? baseSpeed * 1.38 : baseSpeed;
    if (curSpeed < 10) {
      const ang = sim.rng() * Math.PI * 2;
      t.vx = Math.cos(ang) * targetSpeed;
      t.vy = Math.sin(ang) * targetSpeed;
    } else {
      const blended = curSpeed + (targetSpeed - curSpeed) * Math.min(1, dt * 1.8);
      t.vx = (t.vx / curSpeed) * blended;
      t.vy = (t.vy / curSpeed) * blended;
    }

    t.x += t.vx * dt;
    t.y += t.vy * dt;

    let bounced = false;
    if (t.x - t.radius < 0) {
      t.x = t.radius;
      t.vx = Math.abs(t.vx);
      bounced = true;
    } else if (t.x + t.radius > sim.width) {
      t.x = sim.width - t.radius;
      t.vx = -Math.abs(t.vx);
      bounced = true;
    }
    const m = sim.safeMargins || { top: 120, bottom: 84, left: 28, right: 28 };
    const topWall = Math.min(sim.height * 0.35, Math.max(0, m.top - 10));
    const bottomWall = Math.max(sim.height * 0.65, sim.height - Math.max(0, m.bottom - 24));
    if (t.y - t.radius < topWall) {
      t.y = topWall + t.radius;
      t.vy = Math.abs(t.vy);
      bounced = true;
    } else if (t.y + t.radius > bottomWall) {
      t.y = bottomWall - t.radius;
      t.vy = -Math.abs(t.vy);
      bounced = true;
    }
    if (bounced) {
      t.squash = 0.82;
    }

    for (const obs of stageObstacles) {
      const odx = t.x - obs.x;
      const ody = t.y - obs.y;
      const minD = t.radius + obs.radius;
      const od2 = odx * odx + ody * ody;
      if (od2 > 0 && od2 <= minD * minD) {
        const od = Math.sqrt(od2);
        const nx = odx / od;
        const ny = ody / od;
        t.x = obs.x + nx * (minD + 1.5);
        t.y = obs.y + ny * (minD + 1.5);
        const dot = t.vx * nx + t.vy * ny;
        if (dot < 0) {
          t.vx = (t.vx - 2 * dot * nx) * obs.boost;
          t.vy = (t.vy - 2 * dot * ny) * obs.boost;
        }
        t.squash = 1.28;
        if (obs.kind !== 'island') {
          t.spinVelocity = (sim.rng() > 0.5 ? 1 : -1) * 14;
          pushRing(sim, {
            x: obs.x,
            y: obs.y,
            radius: obs.radius * 0.9,
            maxRadius: obs.radius * 2.1,
            color: obs.color,
            life: 0.26,
            maxLife: 0.26,
          });
          spawnParticles(sim, t.x, t.y, obs.color, 5, 130);
          pushEvent(sim, 'bumper_hit', { kind: obs.kind, x: obs.x, y: obs.y });
        }
      }
    }

    if (Math.abs(t.spinVelocity) > 0.4) {
      t.rotation += t.spinVelocity * dt;
      t.spinVelocity *= Math.max(0, 1 - dt * 2.2);
    } else {
      t.rotation = Math.atan2(t.vy, t.vx);
    }

    if (t.hyperTimer > 0 || sim.feverRemaining > 0) {
      t.trail.push({ x: t.x, y: t.y, life: 0.25 });
      if (t.trail.length > 6) t.trail.shift();
    }
    for (let i = t.trail.length - 1; i >= 0; i -= 1) {
      t.trail[i].life -= dt;
      if (t.trail[i].life <= 0) t.trail.splice(i, 1);
    }

    if (spec && spec.magnetRadius) {
      const mr2 = spec.magnetRadius * spec.magnetRadius;
      for (const g of sim.gems) {
        const dx = t.x - g.x;
        const dy = t.y - g.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 4 && d2 < mr2) {
          const d = Math.sqrt(d2);
          g.x += (dx / d) * 140 * dt;
          g.y += (dy / d) * 140 * dt;
        }
      }
    }

    if (spec && spec.auraRadius) {
      t.auraSpawnTimer += dt;
      if (t.auraSpawnTimer >= 0.9 && sim.auraMotes.length < 18) {
        t.auraSpawnTimer = 0;
        sim.auraMotes.push({ x: t.x, y: t.y, radius: 26, life: 4.0, maxLife: 4.0 });
      }
    }

    for (let i = sim.gems.length - 1; i >= 0; i -= 1) {
      if (i >= sim.gems.length) continue;
      const g = sim.gems[i];
      if (!g) continue;
      const hitDist = t.radius + g.radius;
      const dx = t.x - g.x;
      const dy = t.y - g.y;
      if (dx * dx + dy * dy <= hitDist * hitDist) {
        t.squash = 1.16;
        collectGem(sim, i, t, 1, true);
      }
    }

    if (sim.bossLotus && t.bossHitCooldown <= 0) {
      const boss = sim.bossLotus;
      const bdx = t.x - boss.x;
      const bdy = t.y - boss.y;
      const minD = t.radius + boss.radius;
      const d2 = bdx * bdx + bdy * bdy;
      if (d2 <= minD * minD) {
        const d = Math.sqrt(d2) || 1;
        const nx = bdx / d;
        const ny = bdy / d;
        t.x = boss.x + nx * (minD + 2);
        t.y = boss.y + ny * (minD + 2);
        const dot = t.vx * nx + t.vy * ny;
        if (dot < 0) {
          t.vx -= 2 * dot * nx;
          t.vy -= 2 * dot * ny;
        }
        t.bossHitCooldown = 0.22;
        t.squash = 1.32;
        const dmg = t.flickTimer > 0 ? 3 : 1;
        damageBossLotus(sim, dmg, t, t.x, t.y);
      }
    }
  }

  for (let i = sim.auraMotes.length - 1; i >= 0; i -= 1) {
    const m = sim.auraMotes[i];
    m.life -= dt;
    if (m.life <= 0) {
      sim.auraMotes.splice(i, 1);
      continue;
    }
    for (const t of sim.turtles) {
      if (t.speciesId === 'genbu') continue;
      const dx = t.x - m.x;
      const dy = t.y - m.y;
      if (dx * dx + dy * dy <= (t.radius + m.radius) ** 2) {
        t.hyperTimer = Math.max(t.hyperTimer, 3.0);
        t.hyperChain = Math.max(t.hyperChain, 2);
        t.spinVelocity = 15;
      }
    }
  }

  for (let i = 0; i < sim.turtles.length; i += 1) {
    for (let j = i + 1; j < sim.turtles.length; j += 1) {
      const a = sim.turtles[i];
      const b = sim.turtles[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = a.radius + b.radius;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0 && d2 <= minDist * minDist) {
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const overlap = (minDist - d) * 0.52;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velAlongNormal = rvx * nx + rvy * ny;
        if (velAlongNormal < 0) {
          const impulse = -1.12 * velAlongNormal;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;
        }

        if (a.resonanceCooldown <= 0 && b.resonanceCooldown <= 0) {
          triggerShellResonance(sim, a, b);
        }
      }
    }
  }

  for (let i = sim.shards.length - 1; i >= 0; i -= 1) {
    const s = sim.shards[i];
    s.life -= dt;
    if (s.life <= 0) {
      sim.shards.splice(i, 1);
      continue;
    }
    if (sim.gems.length > 0) {
      let nearest = sim.gems[0];
      let bestD2 = Infinity;
      for (const g of sim.gems) {
        const d2 = (g.x - s.x) ** 2 + (g.y - s.y) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          nearest = g;
        }
      }
      const d = Math.sqrt(bestD2) || 1;
      s.vx += ((nearest.x - s.x) / d) * 900 * dt;
      s.vy += ((nearest.y - s.y) / d) * 900 * dt;
      const spd = Math.hypot(s.vx, s.vy) || 1;
      s.vx = (s.vx / spd) * 440;
      s.vy = (s.vy / spd) * 440;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;

    for (let gi = sim.gems.length - 1; gi >= 0; gi -= 1) {
      if (gi >= sim.gems.length) continue;
      const g = sim.gems[gi];
      if (!g) continue;
      if ((g.x - s.x) ** 2 + (g.y - s.y) ** 2 <= (g.radius + 10) ** 2) {
        collectGem(sim, gi, s.sourceTurtle, 1.5, false);
        sim.shards.splice(i, 1);
        break;
      }
    }
  }

  for (let i = sim.rings.length - 1; i >= 0; i -= 1) {
    const r = sim.rings[i];
    r.life -= dt;
    const progress = 1 - Math.max(0, r.life / r.maxLife);
    if (r.inward) {
      r.radius = Math.max(4, r.maxRadius * (1 - progress) ** 1.4);
    } else {
      r.radius = r.maxRadius * (0.15 + 0.85 * (1 - (1 - progress) ** 3));
    }
    if (r.life <= 0) sim.rings.splice(i, 1);
  }

  for (let i = sim.arcs.length - 1; i >= 0; i -= 1) {
    sim.arcs[i].life -= dt;
    if (sim.arcs[i].life <= 0) sim.arcs.splice(i, 1);
  }

  for (let i = sim.floatingTexts.length - 1; i >= 0; i -= 1) {
    const ft = sim.floatingTexts[i];
    ft.life -= dt;
    ft.y += ft.vy * dt;
    ft.vy *= 0.94;
    if (ft.life <= 0) sim.floatingTexts.splice(i, 1);
  }

  for (let i = sim.particles.length - 1; i >= 0; i -= 1) {
    const p = sim.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    if (p.life <= 0) sim.particles.splice(i, 1);
  }

  for (let i = sim.callouts.length - 1; i >= 0; i -= 1) {
    const c = sim.callouts[i];
    c.life -= dt;
    c.y -= 18 * dt;
    if (c.life <= 0) sim.callouts.splice(i, 1);
  }

  checkAchievements(sim);
}
