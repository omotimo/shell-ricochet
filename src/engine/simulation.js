import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  FEVER_CONFIG,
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
  getPulseRadius,
  getResonanceBonusMultiplier,
  getResonanceRadius,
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

const MAX_RINGS = 40;
const MAX_ARCS = 30;
const MAX_SHARDS = 40;

function pushRing(sim, ring) {
  if (sim.rings.length >= MAX_RINGS) sim.rings.shift();
  sim.rings.push(ring);
}

function pushArc(sim, arc) {
  if (sim.arcs.length >= MAX_ARCS) sim.arcs.shift();
  sim.arcs.push(arc);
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
      }
    : base;

  const sim = {
    ...persistent,
    width: ARENA_WIDTH,
    height: ARENA_HEIGHT,
    turtles: [],
    gems: [],
    shards: [],
    rings: [],
    arcs: [],
    auraMotes: [],
    floatingTexts: [],
    particles: [],
    events: [],
    combo: 0,
    comboTimer: 0,
    feverCharge: 0,
    feverRemaining: 0,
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

export function setArenaSize(sim, width, height) {
  const w = Math.max(800, Math.min(2600, Math.round(sanitizeNonNegative(width, ARENA_WIDTH))));
  const h = Math.max(600, Math.min(2000, Math.round(sanitizeNonNegative(height, ARENA_HEIGHT))));
  sim.width = w;
  sim.height = h;
  for (const t of sim.turtles) {
    t.x = Math.max(t.radius, Math.min(sim.width - t.radius, t.x));
    t.y = Math.max(t.radius, Math.min(sim.height - t.radius, t.y));
  }
  for (const g of sim.gems) {
    g.x = Math.max(24, Math.min(sim.width - 24, g.x));
    g.y = Math.max(24, Math.min(sim.height - 24, g.y));
  }
}

function pushEvent(sim, type, payload = {}) {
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
  const margin = radius + 36;
  const x = margin + sim.rng() * Math.max(10, sim.width - margin * 2);
  const y = margin + sim.rng() * Math.max(10, sim.height - margin * 2);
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
  const margin = 48;
  const x = margin + sim.rng() * Math.max(10, sim.width - margin * 2);
  const y = margin + sim.rng() * Math.max(10, sim.height - margin * 2);
  sim.gems.push({
    id: sim.nextEntityId++,
    x,
    y,
    radius: isGolden ? 15 : 10 + sim.rng() * 3,
    isGolden,
    valueFactor: isGolden ? 3 : 1,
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

  if (sim.floatingTexts.length < 48) {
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
  const cap = 140;
  for (let i = 0; i < count; i += 1) {
    if (sim.particles.length >= cap) break;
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
      ? 1.25 + Math.min(sourceTurtle.hyperChain, 6) * 0.15
      : 1;
  const comboMult = 1 + Math.min(sim.combo, 40) * 0.025;
  const feverMult = sim.feverRemaining > 0 ? getFeverMultiplier(sim) : 1;
  const totalValue =
    getGemBaseValue(sim) *
    gem.valueFactor *
    speciesMult *
    turtleTrainMult *
    hyperMult *
    comboMult *
    feverMult *
    extraMultiplier;

  const textColor = gem.isGolden ? '#fde047' : sim.feverRemaining > 0 ? '#f9a8d4' : '#a7f3d0';
  addPearls(sim, totalValue, gem.x, gem.y, textColor, gem.isGolden || extraMultiplier > 1.5);
  spawnParticles(sim, gem.x, gem.y, gem.isGolden ? '#fde047' : '#5eead4', gem.isGolden ? 12 : 6, gem.isGolden ? 185 : 120);
  chargeFever(sim, gem.isGolden ? FEVER_CONFIG.chargePerGem * 2.5 : FEVER_CONFIG.chargePerGem);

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

function triggerShellResonance(sim, a, b) {
  const mx = (a.x + b.x) * 0.5;
  const my = (a.y + b.y) * 0.5;
  const chain = Math.min(6, Math.max(a.hyperChain, b.hyperChain) + 1);
  const hyperDur = getHyperDuration(sim);

  a.hyperTimer = hyperDur;
  b.hyperTimer = hyperDur;
  a.hyperChain = chain;
  b.hyperChain = chain;
  a.resonanceCooldown = 0.75;
  b.resonanceCooldown = 0.75;
  a.spinVelocity = 18;
  b.spinVelocity = -18;
  a.squash = 1.35;
  b.squash = 1.35;
  a.flashTimer = 0.22;
  b.flashTimer = 0.22;

  sim.totalResonances += 1;
  bumpCombo(sim);

  const ringRadius = getResonanceRadius(sim);
  const bonusMult = getResonanceBonusMultiplier(sim, chain);

  pushRing(sim, {
    x: mx,
    y: my,
    radius: 14,
    maxRadius: ringRadius,
    color: chain >= 3 ? '#fde047' : '#38bdf8',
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
    color: chain >= 3 ? '#fde047' : '#67e8f9',
  });

  sim.shakeIntensity = Math.max(sim.shakeIntensity, Math.min(9, 3.5 + chain * 0.9));
  spawnParticles(sim, mx, my, '#fde047', 14, 210);
  chargeFever(sim, FEVER_CONFIG.chargePerResonance);

  const instantBonus =
    getGemBaseValue(sim) *
    getTurtleValueMultiplier(sim) *
    bonusMult *
    (sim.feverRemaining > 0 ? getFeverMultiplier(sim) : 1);
  addPearls(sim, instantBonus, mx, my - 10, '#fde047', true);

  shatterGemsInRadius(sim, mx, my, ringRadius, a, bonusMult);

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

  pushEvent(sim, 'shell_resonance', { chain, x: mx, y: my, bonus: instantBonus });
}

export function triggerLaunchPulse(sim, x, y, isAuto = false) {
  const cx = Math.max(0, Math.min(sim.width, sanitizeNonNegative(x, sim.width * 0.5)));
  const cy = Math.max(0, Math.min(sim.height, sanitizeNonNegative(y, sim.height * 0.5)));
  const radius = getPulseRadius(sim);
  const pulseLvl = sanitizeNonNegative(sim.upgrades.pulseForce);
  const boostFactor = 1.45 + pulseLvl * 0.06;

  pushRing(sim, {
    x: cx,
    y: cy,
    radius: 8,
    maxRadius: radius,
    color: isAuto ? '#38bdf8' : '#a7f3d0',
    life: 0.4,
    maxLife: 0.4,
    isPulse: true,
  });

  if (!isAuto) {
    chargeFever(sim, FEVER_CONFIG.chargePerPulse);
    spawnParticles(sim, cx, cy, '#a7f3d0', 7, 130);
    pushEvent(sim, 'pulse', { x: cx, y: cy });
  }

  for (const t of sim.turtles) {
    const dx = t.x - cx;
    const dy = t.y - cy;
    const dist = Math.hypot(dx, dy);
    if (dist <= radius + t.radius) {
      const spec = getSpeciesById(t.speciesId);
      const targetSpeed = (spec ? spec.baseSpeed : 200) * getSpeedMultiplier(sim) * boostFactor;
      const nx = dist > 1 ? dx / dist : Math.cos(sim.rng() * Math.PI * 2);
      const ny = dist > 1 ? dy / dist : Math.sin(sim.rng() * Math.PI * 2);
      t.vx = nx * targetSpeed;
      t.vy = ny * targetSpeed;
      t.spinVelocity = (sim.rng() > 0.5 ? 1 : -1) * 14;
      t.squash = 1.25;
      t.hyperTimer = Math.max(t.hyperTimer, 1.5);
    }
  }

  shatterGemsInRadius(sim, cx, cy, radius * 0.68, null, 1 + pulseLvl * 0.15);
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
    sim.turtleCounts[spec.id] = spec.id === 'dasher' ? 1 + headstart : 0;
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

  sim.elapsedTime += dt;

  const cutoff = sim.elapsedTime - 5;
  while (sim.recentEarnings.length > 0 && sim.recentEarnings[0].time < cutoff) {
    sim.recentEarnings.shift();
  }

  if (sim.feverRemaining > 0) {
    sim.feverRemaining = Math.max(0, sim.feverRemaining - dt);
    if (sim.feverRemaining === 0) {
      pushEvent(sim, 'fever_end');
    }
  } else if (sim.feverCharge > 0) {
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
  const spawnInterval = (sim.feverRemaining > 0 ? 0.24 : 0.68) / (1 + densityLvl * 0.14);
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

  const globalSpeedMult = getSpeedMultiplier(sim) * (sim.feverRemaining > 0 ? 1.35 : 1);
  for (const t of sim.turtles) {
    const spec = getSpeciesById(t.speciesId);
    const baseSpeed = (spec ? spec.baseSpeed : 200) * globalSpeedMult;

    if (t.hyperTimer > 0) {
      t.hyperTimer = Math.max(0, t.hyperTimer - dt);
      if (t.hyperTimer === 0) t.hyperChain = 0;
    }
    if (t.resonanceCooldown > 0) t.resonanceCooldown = Math.max(0, t.resonanceCooldown - dt);
    if (t.flashTimer > 0) t.flashTimer = Math.max(0, t.flashTimer - dt);
    t.squash += (1 - t.squash) * Math.min(1, dt * 12);

    const curSpeed = Math.hypot(t.vx, t.vy);
    const targetSpeed = t.hyperTimer > 0 ? baseSpeed * 1.38 : baseSpeed;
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
    if (t.y - t.radius < 0) {
      t.y = t.radius;
      t.vy = Math.abs(t.vy);
      bounced = true;
    } else if (t.y + t.radius > sim.height) {
      t.y = sim.height - t.radius;
      t.vy = -Math.abs(t.vy);
      bounced = true;
    }
    if (bounced) {
      t.squash = 0.82;
    }

    if (Math.abs(t.spinVelocity) > 0.4) {
      t.rotation += t.spinVelocity * dt;
      t.spinVelocity *= Math.max(0, 1 - dt * 2.2);
    } else {
      t.rotation = Math.atan2(t.vy, t.vx);
    }

    if (t.hyperTimer > 0 || sim.feverRemaining > 0) {
      t.trail.push({ x: t.x, y: t.y, life: 0.25 });
      if (t.trail.length > 10) t.trail.shift();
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
    r.radius = r.maxRadius * (0.15 + 0.85 * (1 - (1 - progress) ** 3));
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
}
