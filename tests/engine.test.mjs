import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BOSS_LOTUS_CONFIG,
  MOLT_THRESHOLD,
  TURTLE_SPECIES,
  TURTLE_UPGRADES,
  UPGRADES,
} from '../src/data/gameConfig.js';
import {
  calculateMoltReward,
  calculateOfflineEarnings,
  getPondTier,
  getSlingshotPowerMultiplier,
  getTurtleCost,
  getTurtleUpgradeCost,
  getUpgradeCost,
} from '../src/engine/economy.js';
import { formatNumber } from '../src/engine/format.js';
import { createInitialPersistentState, parseSave, serializeSave } from '../src/engine/save.js';
import {
  buyMoltPerk,
  buyTurtle,
  buyTurtleUpgrade,
  buyUpgrade,
  createDeterministicRng,
  createGameSimulation,
  drainEvents,
  findSlingshotTurtle,
  performMolt,
  setArenaSize,
  stepSimulation,
  triggerLaunchPulse,
  triggerSlingshotLaunch,
} from '../src/engine/simulation.js';

test('formatNumber handles boundaries and invalid values safely', () => {
  assert.equal(formatNumber(0), '0');
  assert.equal(formatNumber(-50), '0');
  assert.equal(formatNumber(Number.NaN), '0');
  assert.equal(formatNumber(Number.POSITIVE_INFINITY), '0');
  assert.equal(formatNumber(950), '950');
  assert.equal(formatNumber(1_250), '1.25K');
  assert.equal(formatNumber(4_800_000), '4.8M');
  assert.equal(formatNumber(12_000_000_000), '12B');
});

test('economy cost scaling and cube-root molt reward behave monotonically', () => {
  assert.ok(ARENA_WIDTH >= 1440 && ARENA_HEIGHT >= 960);
  assert.ok(getTurtleCost('dasher', 1) > getTurtleCost('dasher', 0));
  assert.ok(getTurtleUpgradeCost('turtleSpeed', 1) > getTurtleUpgradeCost('turtleSpeed', 0));
  assert.ok(getUpgradeCost('gemValue', 2) > getUpgradeCost('gemValue', 1));
  assert.ok(getSlingshotPowerMultiplier({ upgrades: { pulseForce: 3 } }) > 1);
  assert.equal(calculateMoltReward(MOLT_THRESHOLD - 1), 0);
  assert.equal(calculateMoltReward(MOLT_THRESHOLD), 1);
  assert.equal(calculateMoltReward(MOLT_THRESHOLD * 8), 2);
  assert.equal(calculateMoltReward(MOLT_THRESHOLD * 27), 3);
  assert.equal(getPondTier(0).id, 'garden');
  assert.equal(getPondTier(65_000_000).id, 'galaxy');
});

test('save serialization round-trips new fields and recovers from legacy/corrupted JSON', () => {
  const initial = createInitialPersistentState(1_000);
  assert.equal(initial.turtleCounts.dasher, 2);
  initial.pearls = 1234;
  initial.ancientScales = 5;
  initial.bossBreaks = 3;
  initial.unlockedAchievements = ['first_resonance', 'boss_break_1'];
  initial.turtleCounts.crusher = 2;
  initial.turtleUpgrades.turtleSpeed = 3;
  const raw = serializeSave(initial, 2_000);
  const { state, recovered } = parseSave(raw, 3_000);
  assert.equal(recovered, false);
  assert.equal(state.pearls, 1234);
  assert.equal(state.ancientScales, 5);
  assert.equal(state.bossBreaks, 3);
  assert.deepEqual(state.unlockedAchievements, ['first_resonance', 'boss_break_1']);
  assert.equal(state.turtleCounts.crusher, 2);
  assert.equal(state.turtleUpgrades.turtleSpeed, 3);

  // Backward-compatible legacy save without bossBreaks / unlockedAchievements
  const legacyRaw = JSON.stringify({
    version: 1,
    pearls: 500,
    turtleCounts: { dasher: 2 },
  });
  const legacy = parseSave(legacyRaw, 3_000);
  assert.equal(legacy.recovered, false);
  assert.equal(legacy.state.bossBreaks, 0);
  assert.deepEqual(legacy.state.unlockedAchievements, []);

  const broken = parseSave('{broken json', 3_000);
  assert.equal(broken.recovered, true);
  assert.equal(broken.state.turtleCounts.dasher, 2);
});

test('turtle training upgrades increase size and persist through simulation', () => {
  const sim = createGameSimulation(null, createDeterministicRng(11));
  const initialRadius = sim.turtles[0].radius;
  sim.pearls = 10_000;
  assert.equal(buyTurtleUpgrade(sim, 'turtleSize'), true);
  assert.equal(buyTurtleUpgrade(sim, 'turtleSpeed'), true);
  assert.equal(buyTurtleUpgrade(sim, 'turtleValue'), true);
  assert.equal(buyTurtleUpgrade(sim, 'turtleHyper'), true);
  assert.ok(sim.turtles[0].radius > initialRadius);

  setArenaSize(sim, 680, 1470);
  assert.equal(sim.width, 680);
  assert.equal(sim.height, 1470);
});

test('offline earnings award pearls after 15s and cap at max offline window', () => {
  const state = createInitialPersistentState(0);
  state.turtleCounts.dasher = 4;
  assert.equal(calculateOfflineEarnings(state, 10).pearls, 0);
  const earned = calculateOfflineEarnings(state, 300);
  assert.ok(earned.pearls > 0);
  const capped = calculateOfflineEarnings(state, 999_999);
  assert.equal(capped.seconds, 8 * 3600);
});

test('slingshot launch triggers Perfect Shell Resonance, hit-stop, and achievement', () => {
  const sim = createGameSimulation(null, createDeterministicRng(42));
  assert.equal(sim.turtles.length, 2);

  sim.turtles[0].x = 400;
  sim.turtles[0].y = 300;
  sim.turtles[0].vx = 0;
  sim.turtles[0].vy = 0;

  sim.turtles[1].x = 436;
  sim.turtles[1].y = 300;
  sim.turtles[1].vx = -150;
  sim.turtles[1].vy = 0;

  const locked = findSlingshotTurtle(sim, 402, 302);
  assert.equal(locked?.id, sim.turtles[0].id);
  assert.equal(triggerSlingshotLaunch(sim, locked.id, 1, 0, 1), true);
  assert.ok(sim.turtles[0].flickTimer > 0);

  const beforePearls = sim.pearls;
  stepSimulation(sim, 0.016);
  const events = drainEvents(sim);

  assert.equal(sim.totalResonances, 1);
  assert.ok(sim.pearls > beforePearls);
  assert.ok(sim.hitStopTimer > 0);
  assert.ok(events.some((e) => e.type === 'shell_resonance' && e.isPerfect === true));
  assert.ok(events.some((e) => e.type === 'achievement' && e.id === 'first_resonance'));
  assert.ok(sim.rings.some((r) => r.isResonance));
});

test('vortex pulse pulls nearby turtles inward toward tap point', () => {
  const sim = createGameSimulation(null, createDeterministicRng(7));
  sim.turtles[0].x = 300;
  sim.turtles[0].y = 300;
  sim.turtles[0].vx = -100;
  sim.turtles[0].vy = 0;

  triggerLaunchPulse(sim, 400, 300, false);
  assert.ok(sim.turtles[0].vx > 0, 'Expected turtle to be pulled inward toward tap point');
});

test('Boss Golden Lotus spawns, takes damage, and breaks with jackpot & bonus gems', () => {
  const sim = createGameSimulation(null, createDeterministicRng(123));
  sim.bossSpawnTimer = 0.02;
  stepSimulation(sim, 0.03);
  assert.ok(sim.bossLotus, 'Expected Boss Golden Lotus to spawn');

  const boss = sim.bossLotus;
  const beforePearls = sim.pearls;
  const beforeGems = sim.gems.length;
  boss.hp = 2;

  // Flick turtle into boss to deal 3 damage and break it
  const t = sim.turtles[0];
  t.bossHitCooldown = 0;
  t.x = boss.x - boss.radius - t.radius + 4;
  t.y = boss.y;
  t.vx = 400;
  t.vy = 0;
  t.flickTimer = 2.0;

  stepSimulation(sim, 0.016);
  const events = drainEvents(sim);

  assert.equal(sim.bossLotus, null);
  assert.equal(sim.bossBreaks, 1);
  assert.ok(sim.pearls > beforePearls);
  assert.ok(sim.gems.length >= beforeGems + BOSS_LOTUS_CONFIG.bonusGemsOnBreak - 2);
  assert.ok(events.some((e) => e.type === 'boss_break'));
  assert.ok(events.some((e) => e.type === 'achievement' && e.id === 'boss_break_1'));
});

test('high-density crusher & splitter stress test enforces all caps cleanly', () => {
  const sim = createGameSimulation(null, createDeterministicRng(777));
  sim.pearls = 1e15;
  for (let i = 0; i < 5; i += 1) buyTurtle(sim, 'dasher');
  for (let i = 0; i < 5; i += 1) buyTurtle(sim, 'crusher');
  for (let i = 0; i < 3; i += 1) buyTurtle(sim, 'magnet');
  for (let i = 0; i < 3; i += 1) buyTurtle(sim, 'splitter');
  for (let i = 0; i < 2; i += 1) buyTurtle(sim, 'genbu');
  for (let i = 0; i < 5; i += 1) buyUpgrade(sim, 'gemDensity');
  buyUpgrade(sim, 'autoPulse');

  for (const t of sim.turtles) {
    t.x = 700 + (sim.rng() - 0.5) * 40;
    t.y = 480 + (sim.rng() - 0.5) * 40;
  }
  for (let i = 0; i < 45; i += 1) {
    sim.gems.push({
      id: sim.nextEntityId++,
      x: 700 + (sim.rng() - 0.5) * 80,
      y: 480 + (sim.rng() - 0.5) * 80,
      radius: 12,
      isGolden: i % 5 === 0,
      valueFactor: i % 5 === 0 ? 3 : 1,
      pulsePhase: 0,
      spawnScale: 1,
    });
  }

  for (let tick = 0; tick < 500; tick += 1) {
    if (tick % 40 === 0) triggerLaunchPulse(sim, 700, 480, false);
    stepSimulation(sim, 0.02);
    assert.ok(sim.rings.length <= 32);
    assert.ok(sim.arcs.length <= 24);
    assert.ok(sim.shards.length <= 32);
    assert.ok(sim.particles.length <= 120);
    assert.ok(sim.floatingTexts.length <= 36);
    assert.ok(sim.callouts.length <= 8);
  }

  assert.ok(Number.isFinite(sim.pearls) && sim.pearls >= 0);
  assert.ok(sim.totalResonances > 0);
});

test('2-minute active player pacing stays steady with turtle upgrades and steeper costs', () => {
  const sim = createGameSimulation(null, createDeterministicRng(2026));
  const dt = 0.05;
  const totalTicks = Math.floor(120 / dt);

  for (let tick = 0; tick < totalTicks; tick += 1) {
    if (tick % 16 === 0) {
      const target = sim.turtles[tick % sim.turtles.length];
      triggerLaunchPulse(sim, target.x, target.y, false);
    }
    stepSimulation(sim, dt);

    if (tick % 20 === 0) {
      for (const upg of TURTLE_UPGRADES) buyTurtleUpgrade(sim, upg.id);
      for (const spec of TURTLE_SPECIES) buyTurtle(sim, spec.id);
      for (const upg of UPGRADES) buyUpgrade(sim, upg.id);
    }
  }

  const scalesAt2Min = calculateMoltReward(sim.runPearls);
  assert.ok(
    sim.runPearls > 150 && sim.runPearls < 1000,
    `Expected steady progression (150..1000) in 2 min, got ${sim.runPearls}`
  );
  assert.equal(scalesAt2Min, 0, `Expected 0 Ancient Scales at 2 min, got ${scalesAt2Min}`);
});

test('1000-tick simulation with all species, fever, and molt stays finite and in-bounds', () => {
  const sim = createGameSimulation(null, createDeterministicRng(99));
  sim.pearls = 1e12;
  buyTurtle(sim, 'dasher');
  buyTurtle(sim, 'crusher');
  buyTurtle(sim, 'magnet');
  buyTurtle(sim, 'splitter');
  buyTurtle(sim, 'genbu');
  buyTurtleUpgrade(sim, 'turtleValue');
  buyUpgrade(sim, 'gemValue');
  buyUpgrade(sim, 'resonancePower');
  buyUpgrade(sim, 'autoPulse');

  for (let i = 0; i < 1000; i += 1) {
    if (i % 120 === 0) triggerLaunchPulse(sim, 720, 480, false);
    stepSimulation(sim, 0.02);
  }

  assert.ok(Number.isFinite(sim.pearls) && sim.pearls >= 0);
  assert.ok(Number.isFinite(sim.lifetimePearls) && sim.lifetimePearls > 0);
  for (const t of sim.turtles) {
    assert.ok(Number.isFinite(t.x) && t.x >= t.radius && t.x <= sim.width - t.radius);
    assert.ok(Number.isFinite(t.y) && t.y >= t.radius && t.y <= sim.height - t.radius);
  }

  sim.runPearls = MOLT_THRESHOLD * 27;
  const gained = performMolt(sim);
  assert.equal(gained, 3);
  assert.equal(sim.ancientScales, 3);
  assert.equal(buyMoltPerk(sim, 'moltSpeed'), true);
  assert.equal(sim.moltPerks.moltSpeed, 1);
});
