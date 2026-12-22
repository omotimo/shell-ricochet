import assert from 'node:assert/strict';
import test from 'node:test';
import { ARENA_HEIGHT, ARENA_WIDTH, MOLT_THRESHOLD } from '../src/data/gameConfig.js';
import {
  calculateMoltReward,
  calculateOfflineEarnings,
  getPondTier,
  getTurtleCost,
  getUpgradeCost,
} from '../src/engine/economy.js';
import { formatNumber } from '../src/engine/format.js';
import { createInitialPersistentState, parseSave, serializeSave } from '../src/engine/save.js';
import {
  buyMoltPerk,
  buyTurtle,
  buyUpgrade,
  createDeterministicRng,
  createGameSimulation,
  drainEvents,
  performMolt,
  stepSimulation,
  triggerLaunchPulse,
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

test('economy cost scaling and molt threshold behave monotonically', () => {
  assert.ok(ARENA_WIDTH >= 1440 && ARENA_HEIGHT >= 960);
  assert.ok(getTurtleCost('dasher', 1) > getTurtleCost('dasher', 0));
  assert.ok(getUpgradeCost('gemValue', 2) > getUpgradeCost('gemValue', 1));
  assert.equal(calculateMoltReward(MOLT_THRESHOLD - 1), 0);
  assert.equal(calculateMoltReward(MOLT_THRESHOLD), 1);
  assert.equal(calculateMoltReward(MOLT_THRESHOLD * 9), 3);
  assert.equal(getPondTier(0).id, 'garden');
  assert.equal(getPondTier(20_000_000).id, 'galaxy');
});

test('save serialization round-trips and recovers from corrupted JSON', () => {
  const initial = createInitialPersistentState(1_000);
  initial.pearls = 1234;
  initial.ancientScales = 5;
  initial.turtleCounts.crusher = 2;
  const raw = serializeSave(initial, 2_000);
  const { state, recovered } = parseSave(raw, 3_000);
  assert.equal(recovered, false);
  assert.equal(state.pearls, 1234);
  assert.equal(state.ancientScales, 5);
  assert.equal(state.turtleCounts.crusher, 2);

  const broken = parseSave('{broken json', 3_000);
  assert.equal(broken.recovered, true);
  assert.equal(broken.state.turtleCounts.dasher, 1);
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

test('turtle-to-turtle collision triggers Shell Resonance and awards bonus pearls', () => {
  const sim = createGameSimulation(null, createDeterministicRng(42));
  sim.pearls = 500;
  assert.equal(buyTurtle(sim, 'dasher'), true);
  assert.equal(sim.turtles.length, 2);

  // Place two turtles colliding head-on
  sim.turtles[0].x = 400;
  sim.turtles[0].y = 300;
  sim.turtles[0].vx = 200;
  sim.turtles[0].vy = 0;

  sim.turtles[1].x = 425;
  sim.turtles[1].y = 300;
  sim.turtles[1].vx = -200;
  sim.turtles[1].vy = 0;

  const beforePearls = sim.pearls;
  stepSimulation(sim, 0.016);
  const events = drainEvents(sim);

  assert.equal(sim.totalResonances, 1);
  assert.ok(sim.pearls > beforePearls);
  assert.ok(events.some((e) => e.type === 'shell_resonance'));
  assert.ok(sim.rings.some((r) => r.isResonance));
});

test('high-density crusher & splitter stress test never crashes on overlapping shockwaves', () => {
  const sim = createGameSimulation(null, createDeterministicRng(777));
  sim.pearls = 1e12;
  for (let i = 0; i < 6; i += 1) buyTurtle(sim, 'dasher');
  for (let i = 0; i < 6; i += 1) buyTurtle(sim, 'crusher');
  for (let i = 0; i < 4; i += 1) buyTurtle(sim, 'magnet');
  for (let i = 0; i < 4; i += 1) buyTurtle(sim, 'splitter');
  for (let i = 0; i < 2; i += 1) buyTurtle(sim, 'genbu');
  for (let i = 0; i < 5; i += 1) buyUpgrade(sim, 'gemDensity');
  buyUpgrade(sim, 'autoPulse');

  // Force tight cluster of turtles and gems to stress-test splice & shockwave re-entrancy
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
      valueFactor: i % 5 === 0 ? 5 : 1,
      pulsePhase: 0,
      spawnScale: 1,
    });
  }

  for (let tick = 0; tick < 500; tick += 1) {
    if (tick % 40 === 0) triggerLaunchPulse(sim, 700, 480, false);
    stepSimulation(sim, 0.02);
    assert.ok(sim.rings.length <= 40);
    assert.ok(sim.arcs.length <= 30);
    assert.ok(sim.shards.length <= 40);
  }

  assert.ok(Number.isFinite(sim.pearls) && sim.pearls >= 0);
  assert.ok(sim.totalResonances > 0);
});

test('1000-tick simulation with all species, fever, and molt stays finite and in-bounds', () => {
  const sim = createGameSimulation(null, createDeterministicRng(99));
  sim.pearls = 10_000_000;
  buyTurtle(sim, 'dasher');
  buyTurtle(sim, 'crusher');
  buyTurtle(sim, 'magnet');
  buyTurtle(sim, 'splitter');
  buyTurtle(sim, 'genbu');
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

  // Verify Molt & Molt Perk purchase
  sim.runPearls = MOLT_THRESHOLD * 9;
  const gained = performMolt(sim);
  assert.equal(gained, 3);
  assert.equal(sim.ancientScales, 3);
  assert.equal(buyMoltPerk(sim, 'moltSpeed'), true);
  assert.equal(sim.moltPerks.moltSpeed, 1);
});
