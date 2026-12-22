import { getPondTier, getSpeciesById } from '../engine/economy.js';
import { formatNumber } from '../engine/format.js';
import { getStageObstacles } from '../engine/simulation.js';

const CUTE_FONT = "'Hiragino Maru Gothic ProN', 'YuGothic', ui-rounded, system-ui, sans-serif";
let bgGradCache = { key: '', ctx: null, grad: null };

// Offscreen sprite caches to slash per-frame Canvas 2D draw calls by >80%
const turtleSpriteCache = new Map();
const pearlSpriteCache = new Map();
const SPRITE_SIZE = 128;
const SPRITE_HALF = SPRITE_SIZE / 2;
const SPRITE_REF_R = 36; // logical radius inside 128x128 sprite (fits flippers + head + aura)

function canCreateOffscreen() {
  return typeof document !== 'undefined' && typeof document.createElement === 'function';
}

function getTurtleSprite(spec, isHappy, isFlashing) {
  if (!canCreateOffscreen()) return null;
  const key = `${spec.id}:${isHappy ? 1 : 0}:${isFlashing ? 1 : 0}`;
  let cached = turtleSpriteCache.get(key);
  if (cached) return cached;

  const off = document.createElement('canvas');
  off.width = SPRITE_SIZE;
  off.height = SPRITE_SIZE;
  const octx = off.getContext('2d');
  if (!octx) return null;

  octx.translate(SPRITE_HALF, SPRITE_HALF);
  drawTurtleVector(octx, SPRITE_REF_R, spec, isHappy, isFlashing, 0);
  turtleSpriteCache.set(key, off);
  return off;
}

function getPearlSprite(isGolden) {
  if (!canCreateOffscreen()) return null;
  const key = isGolden ? 'gold' : 'aqua';
  let cached = pearlSpriteCache.get(key);
  if (cached) return cached;

  const size = 64;
  const half = size / 2;
  const r = 16;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return null;

  octx.translate(half, half);
  // Soft pastel halo
  octx.fillStyle = isGolden ? 'rgba(255, 232, 128, 0.34)' : 'rgba(210, 255, 248, 0.26)';
  octx.beginPath();
  octx.arc(0, 0, r * 1.75, 0, Math.PI * 2);
  octx.fill();

  // Plump glossy pearl sphere
  octx.fillStyle = isGolden ? '#ffe066' : '#c4fff2';
  octx.strokeStyle = isGolden ? '#fffbe6' : '#ffffff';
  octx.lineWidth = 2.2;
  octx.beginPath();
  octx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
  octx.fill();
  octx.stroke();

  // Soft lower tint crescent
  octx.fillStyle = isGolden ? 'rgba(245, 158, 11, 0.35)' : 'rgba(56, 189, 248, 0.28)';
  octx.beginPath();
  octx.arc(r * 0.14, r * 0.18, r * 0.62, 0, Math.PI * 2);
  octx.fill();

  // Glossy white highlight dot
  octx.fillStyle = '#ffffff';
  octx.beginPath();
  octx.ellipse(-r * 0.3, -r * 0.3, r * 0.28, r * 0.18, -0.6, 0, Math.PI * 2);
  octx.fill();

  if (isGolden) {
    octx.fillStyle = '#fffef0';
    drawSparkle(octx, r * 0.72, -r * 0.68, r * 0.38);
  }

  pearlSpriteCache.set(key, off);
  return off;
}

export function renderPond(ctx, sim, aimState = null) {
  const { width, height } = sim;
  const tier = getPondTier(sim.lifetimePearls);
  const isFever = sim.feverRemaining > 0;
  const time = sim.elapsedTime;

  ctx.save();

  // Gentle screen shake on high-energy resonance or boss break
  if (sim.shakeIntensity > 0.2) {
    const sx = (Math.random() - 0.5) * sim.shakeIntensity * 1.5;
    const sy = (Math.random() - 0.5) * sim.shakeIntensity * 1.5;
    ctx.translate(sx, sy);
  }

  // Cached dreamy sunlit pond gradient (avoids per-frame gradient allocation)
  const gradKey = `${height}:${isFever ? 'fever' : tier.id}`;
  if (bgGradCache.key !== gradKey || bgGradCache.ctx !== ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    if (isFever) {
      grad.addColorStop(0, '#8d3676');
      grad.addColorStop(0.55, '#c9537b');
      grad.addColorStop(1, '#e89543');
    } else {
      grad.addColorStop(0, tier.bgTop);
      grad.addColorStop(1, tier.bgBottom);
    }
    bgGradCache = { key: gradKey, ctx, grad };
  }
  ctx.fillStyle = bgGradCache.grad;
  ctx.fillRect(0, 0, width, height);

  // Soft sunlit water dapples
  ctx.fillStyle = isFever ? 'rgba(255, 245, 196, 0.08)' : 'rgba(220, 255, 248, 0.07)';
  for (let i = 0; i < 5; i += 1) {
    const cx = ((i * 239 + 110 + Math.sin(time * 0.4 + i) * 30) % Math.max(120, width));
    const cy = ((i * 173 + 80 + Math.cos(time * 0.35 + i) * 24) % Math.max(120, height));
    const rx = 68 + (i % 3) * 26;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, rx * 0.55, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute decorative lily pads & tiny lotus flowers near corners
  drawLilyPads(ctx, width, height, time, tier, isFever);

  // Playable stage obstacles (bumpers / islands / star pinball)
  drawStageObstacles(ctx, sim, time);

  // Soft animated water caustic rings
  ctx.strokeStyle = isFever ? 'rgba(255, 244, 179, 0.22)' : tier.rippleColor;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i += 1) {
    const cx = ((i * 257 + 120) % Math.max(120, width - 140)) + 70;
    const cy = ((i * 193 + 90) % Math.max(120, height - 140)) + 70;
    const r = ((time * 20 + i * 58) % 150) + 18;
    ctx.globalAlpha = Math.max(0, 0.26 * (1 - r / 170));
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Fever twinkling stars
  if (isFever) {
    ctx.fillStyle = 'rgba(255, 250, 205, 0.32)';
    for (let i = 0; i < 8; i += 1) {
      const yPos = ((i * 137 + time * 210) % (height + 80)) - 40;
      const xPos = ((i * 211) % Math.max(100, width - 120)) + 60;
      drawSparkle(ctx, xPos, yPos, 6 + (i % 3) * 2);
    }
  }

  // Genbu aura motes
  for (const m of sim.auraMotes) {
    const alpha = Math.min(1, m.life / m.maxLife) * 0.45;
    ctx.fillStyle = `rgba(244, 180, 255, ${alpha * 0.5})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expanding shockwave / resonance / inward vortex pulse rings (no per-ring save/restore)
  for (const r of sim.rings) {
    const alpha = Math.max(0, r.life / r.maxLife);
    ctx.globalAlpha = alpha * (r.isResonance ? 0.92 : r.inward ? 0.85 : 0.72);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.isResonance ? 5 : r.inward ? 3.8 : 3;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    if (r.isResonance || r.inward) {
      ctx.globalAlpha = alpha * (r.inward ? 0.14 : 0.18);
      ctx.fillStyle = r.color;
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Resonance & vortex suction tether arcs
  ctx.lineCap = 'round';
  for (const arc of sim.arcs) {
    const alpha = Math.max(0, arc.life / arc.maxLife);
    const mx = (arc.x1 + arc.x2) * 0.5 + (Math.random() - 0.5) * 10;
    const my = (arc.y1 + arc.y2) * 0.5 + (Math.random() - 0.5) * 10;
    ctx.globalAlpha = alpha * 0.42;
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(arc.x1, arc.y1);
    ctx.lineTo(mx, my);
    ctx.lineTo(arc.x2, arc.y2);
    ctx.stroke();

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#fffef5';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Cute Glossy Pearls (cached sprite drawImage when in browser)
  const aquaSprite = getPearlSprite(false);
  const goldSprite = getPearlSprite(true);
  for (const g of sim.gems) {
    const pulse = 1 + Math.sin(g.pulsePhase) * 0.08;
    const r = g.radius * g.spawnScale * pulse;
    const sprite = g.isGolden ? goldSprite : aquaSprite;
    if (sprite) {
      const drawHalf = r * 2.0;
      ctx.drawImage(sprite, g.x - drawHalf, g.y - drawHalf, drawHalf * 2, drawHalf * 2);
    } else {
      ctx.fillStyle = g.isGolden ? '#ffe066' : '#c4fff2';
      ctx.beginPath();
      ctx.arc(g.x, g.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Boss Golden Lotus
  if (sim.bossLotus) {
    drawBossLotus(ctx, sim.bossLotus, time);
  }

  // Homing cute star-shards
  for (const s of sim.shards) {
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fffef5';
    drawSparkle(ctx, s.x, s.y, 7);
  }

  // Slingshot Aim Guide (shows lock ring immediately on touch + full guide while dragging)
  if (aimState && aimState.turtleId !== null) {
    drawSlingshotGuide(ctx, sim, aimState, time);
  }

  // Turtles (sprite-cached for ultra-low mobile CPU/GPU load)
  for (const t of sim.turtles) {
    const spec = getSpeciesById(t.speciesId);
    if (!spec) continue;
    const isFlicked = t.flickTimer > 0;

    // Soft pastel bubble trail (no save/restore)
    if (t.trail.length > 0) {
      ctx.fillStyle = isFlicked || isFever ? '#ffe680' : spec.glowColor;
      const tLen = t.trail.length;
      for (let i = 0; i < tLen; i += 1) {
        const tr = t.trail[i];
        ctx.globalAlpha = Math.max(0, tr.life / 0.25) * (isFlicked ? 0.52 : 0.32);
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, t.radius * (0.4 + (i / tLen) * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    drawTurtle(ctx, t, spec, isFever, time);
  }

  // Particles (no per-particle save/restore!)
  for (const p of sim.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating pearl numbers (lightweight shadow offset instead of slow mobile strokeText)
  if (sim.floatingTexts.length > 0) {
    ctx.textAlign = 'center';
    let lastFontSize = -1;
    for (const ft of sim.floatingTexts) {
      const alpha = Math.max(0, ft.life / ft.maxLife);
      const fontSize = Math.round(17 * ft.scale);
      if (fontSize !== lastFontSize) {
        ctx.font = `900 ${fontSize}px ${CUTE_FONT}`;
        lastFontSize = fontSize;
      }
      const label = `+${formatNumber(ft.amount)}`;
      ctx.globalAlpha = alpha * 0.72;
      ctx.fillStyle = '#0f383e';
      ctx.fillText(label, ft.x + 1.2, ft.y + 1.5);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = ft.color;
      ctx.fillText(label, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
  }

  // Impact Callouts (PERFECT!, CHAIN xN!, LOTUS BREAK!)
  for (const c of sim.callouts) {
    const progress = 1 - Math.max(0, c.life / c.maxLife);
    const pop = progress < 0.16 ? 0.7 + (progress / 0.16) * 0.45 : 1.15 - progress * 0.15;
    const alpha = Math.min(1, (c.life / c.maxLife) * 2.2);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(c.x, c.y);
    ctx.scale(pop, pop);
    ctx.font = `900 ${Math.round(21 * c.scale)}px ${CUTE_FONT}`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(20, 48, 58, 0.88)';
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';
    ctx.strokeText(c.text, 0, 0);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, 0, 0);
    ctx.restore();
  }

  ctx.restore();
}

function drawStageObstacles(ctx, sim, time) {
  const obstacles = getStageObstacles(sim);
  if (obstacles.length === 0) return;
  for (let i = 0; i < obstacles.length; i += 1) {
    const obs = obstacles[i];
    const pulse = 1 + Math.sin(time * 3.5 + i * 1.4) * 0.04;
    const r = obs.radius * pulse;
    ctx.save();
    ctx.translate(obs.x, obs.y);

    if (obs.kind === 'island') {
      ctx.fillStyle = 'rgba(220, 255, 245, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5ee8a7';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffb3d9';
      for (let k = 0; k < 5; k += 1) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * k) / 5);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.28, r * 0.16, r * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#fff59d';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    } else if (obs.kind === 'star') {
      ctx.fillStyle = 'rgba(255, 240, 150, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = obs.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      drawSparkle(ctx, 0, 0, r * 0.56);
    } else {
      ctx.fillStyle = 'rgba(255, 180, 220, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9ed2';
      ctx.strokeStyle = '#fff5fb';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd6ec';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(-r * 0.25, -r * 0.25, r * 0.22, r * 0.12, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawSparkle(ctx, x, y, size) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x, y, x + size, y);
  ctx.quadraticCurveTo(x, y, x, y + size);
  ctx.quadraticCurveTo(x, y, x - size, y);
  ctx.quadraticCurveTo(x, y, x, y - size);
  ctx.closePath();
  ctx.fill();
}

function drawLilyPads(ctx, width, height, time, tier, isFever) {
  const pads = [
    { x: 64, y: height - 74, r: 34, gap: 0.4, flower: true },
    { x: width - 72, y: 84, r: 30, gap: 2.3, flower: false },
    { x: width - 68, y: height - 86, r: 38, gap: 4.1, flower: true },
    { x: 74, y: 140, r: 24, gap: 1.2, flower: false },
  ];
  for (let i = 0; i < pads.length; i += 1) {
    const p = pads[i];
    const sway = Math.sin(time * 0.8 + i) * 0.04;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.gap + sway);
    ctx.fillStyle = isFever ? 'rgba(255, 224, 130, 0.22)' : 'rgba(125, 232, 184, 0.22)';
    ctx.strokeStyle = isFever ? 'rgba(255, 240, 179, 0.35)' : tier.rippleColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, p.r, 0.25, Math.PI * 2 - 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (p.flower) {
      ctx.translate(-p.r * 0.28, -p.r * 0.12);
      for (let k = 0; k < 5; k += 1) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * k) / 5);
        ctx.fillStyle = '#ffb3d9';
        ctx.beginPath();
        ctx.ellipse(0, -6.5, 4.2, 7.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#fff08a';
      ctx.beginPath();
      ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawBossLotus(ctx, boss, time) {
  const pulse = 1 + Math.sin(boss.pulsePhase) * 0.06;
  const r = boss.radius * pulse * boss.squash;
  const hpRatio = Math.max(0, boss.hp / Math.max(1, boss.maxHp));
  const timeRatio = Math.max(0, boss.timeLeft / Math.max(1, boss.maxTime));

  ctx.save();
  ctx.translate(boss.x, boss.y);

  // Soft pastel gold aura
  ctx.fillStyle = 'rgba(255, 236, 153, 0.28)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2);
  ctx.fill();

  // Timer ring
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.32, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = timeRatio < 0.3 ? '#ff8cc6' : '#a5f3fc';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.32, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * timeRatio);
  ctx.stroke();

  // HP ring
  ctx.strokeStyle = '#ffe066';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.12, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * hpRatio);
  ctx.stroke();

  // Fluffy layered pastel-gold lotus petals
  ctx.save();
  ctx.rotate(boss.pulsePhase * 0.22);
  const petals = 8;
  for (let i = 0; i < petals; i += 1) {
    ctx.save();
    ctx.rotate((Math.PI * 2 * i) / petals);
    ctx.fillStyle = boss.flashTimer > 0 ? '#ffffff' : i % 2 === 0 ? '#ffe57f' : '#ffb86c';
    ctx.strokeStyle = '#fffdf0';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(r * 0.5, -r * 0.42, 0, -r * 0.96);
    ctx.quadraticCurveTo(-r * 0.5, -r * 0.42, 0, 0);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Cute glowing pearl center
  ctx.fillStyle = boss.flashTimer > 0 ? '#ffffff' : '#fff8c9';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
  ctx.fill();

  // HP badge + clear instruction label so first-time players know what to do
  ctx.font = `900 14px ${CUTE_FONT}`;
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(20, 52, 58, 0.88)';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  const label = `黄金蓮 ${boss.hp}/${boss.maxHp}`;
  ctx.strokeText(label, 0, r * 1.62);
  ctx.fillStyle = '#fff5b8';
  ctx.fillText(label, 0, r * 1.62);

  // Cute action hint directly below HP
  const hintBounce = Math.sin(time * 7) * 2;
  ctx.font = `900 12px ${CUTE_FONT}`;
  ctx.strokeStyle = 'rgba(20, 52, 58, 0.85)';
  ctx.lineWidth = 3.5;
  const hint = '亀をぶつけて割ろう！';
  ctx.strokeText(hint, 0, r * 1.62 + 17 + hintBounce);
  ctx.fillStyle = '#ffd6ec';
  ctx.fillText(hint, 0, r * 1.62 + 17 + hintBounce);

  ctx.restore();
}

function drawSlingshotGuide(ctx, sim, aimState, time) {
  const t = sim.turtles.find((item) => item.id === aimState.turtleId);
  if (!t) return;

  ctx.save();

  // Instant lock ring around grabbed turtle (even before dragging past minDrag)
  const lockPulse = 1 + Math.sin(time * 12) * 0.06;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(t.x, t.y, t.radius * 1.55 * lockPulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffe066';
  ctx.lineWidth = 3;
  ctx.stroke();

  if (!aimState.active) {
    ctx.restore();
    return;
  }

  const { dirX, dirY, power01, dragX, dragY } = aimState;
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;

  // Soft elastic pullback band
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(t.x, t.y);
  ctx.lineTo(dragX, dragY);
  ctx.stroke();
  ctx.strokeStyle = '#ffe066';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Dotted trajectory preview respecting actual top/bottom walls with 1 bounce marker
  const m = sim.safeMargins || { top: 120, bottom: 84, left: 28, right: 28 };
  const topWall = Math.min(sim.height * 0.35, Math.max(0, m.top - 10));
  const bottomWall = Math.max(sim.height * 0.65, sim.height - Math.max(0, m.bottom - 24));

  const previewLen = 170 + power01 * 240;
  let px = t.x;
  let py = t.y;
  let vx = nx;
  let vy = ny;
  const step = 20;
  const dots = Math.floor(previewLen / step);
  let bouncePoint = null;

  for (let i = 1; i <= dots; i += 1) {
    px += vx * step;
    py += vy * step;
    let bouncedHere = false;
    if (px < t.radius) {
      px = t.radius + (t.radius - px);
      vx = Math.abs(vx);
      bouncedHere = true;
    } else if (px > sim.width - t.radius) {
      px = sim.width - t.radius - (px - (sim.width - t.radius));
      vx = -Math.abs(vx);
      bouncedHere = true;
    }
    if (py < topWall + t.radius) {
      py = topWall + t.radius + (topWall + t.radius - py);
      vy = Math.abs(vy);
      bouncedHere = true;
    } else if (py > bottomWall - t.radius) {
      py = bottomWall - t.radius - (py - (bottomWall - t.radius));
      vy = -Math.abs(vy);
      bouncedHere = true;
    }
    if (bouncedHere && !bouncePoint) {
      bouncePoint = { x: px, y: py };
    }
    const alpha = Math.max(0.32, 1 - i / (dots + 3));
    const dotR = 5.5 - (i / dots) * 2;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#144048';
    ctx.beginPath();
    ctx.arc(px, py, dotR + 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = power01 > 0.72 ? '#ff9ed2' : '#fff08a';
    ctx.beginPath();
    ctx.arc(px, py, dotR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Highlight bounce point if trajectory hits a wall
  if (bouncePoint) {
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(bouncePoint.x, bouncePoint.y, 10, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Crisp arrowhead at tip of trajectory
  const headAng = Math.atan2(vy, vx);
  ctx.globalAlpha = 0.95;
  ctx.translate(px, py);
  ctx.rotate(headAng);
  ctx.fillStyle = power01 > 0.72 ? '#ff9ed2' : '#fff08a';
  ctx.strokeStyle = '#144048';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(-6, -7);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawTurtle(ctx, t, spec, isFever, time) {
  const isFlicked = t.flickTimer > 0;
  const isHyper = t.hyperTimer > 0 || isFever || isFlicked;
  const isHappy = isFlicked || isFever;
  const isFlashing = t.flashTimer > 0;

  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate(t.rotation);
  const sx = t.squash;
  const sy = 1 / Math.max(0.7, t.squash);
  if (Math.abs(sx - 1) > 0.01) {
    ctx.scale(sx, sy);
  }

  // Soft pastel aura when boosted (single lightweight stroke)
  if (isHyper) {
    ctx.strokeStyle = isFlicked || isFever ? '#ffe566' : spec.glowColor;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, t.radius * 1.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  const sprite = getTurtleSprite(spec, isHappy, isFlashing);
  if (sprite) {
    // 1 single drawImage call instead of 25 vector ops!
    const drawHalf = (t.radius / SPRITE_REF_R) * SPRITE_HALF;
    ctx.drawImage(sprite, -drawHalf, -drawHalf, drawHalf * 2, drawHalf * 2);
  } else {
    drawTurtleVector(ctx, t.radius, spec, isHappy, isFlashing, Math.sin(t.id * 1.7 + time * 11) * 0.22);
  }

  ctx.restore();
}

function drawTurtleVector(ctx, r, spec, isHappy, isFlashing, swim) {
  // Cute chubby flippers
  ctx.fillStyle = spec.skinColor;
  ctx.strokeStyle = spec.shellSecondary;
  ctx.lineWidth = 1.6;
  const flippers = [
    { x: r * 0.42, y: -r * 0.82, ang: -0.45 + swim },
    { x: r * 0.42, y: r * 0.82, ang: 0.45 - swim },
    { x: -r * 0.52, y: -r * 0.72, ang: -2.4 - swim },
    { x: -r * 0.52, y: r * 0.72, ang: 2.4 + swim },
  ];
  for (const f of flippers) {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.38, r * 0.21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Tiny round tail
  ctx.beginPath();
  ctx.ellipse(-r * 1.02, 0, r * 0.22, r * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Plump cute head
  ctx.beginPath();
  ctx.arc(r * 0.98, 0, r * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rosy pink cheeks
  ctx.fillStyle = 'rgba(255, 132, 178, 0.62)';
  ctx.beginPath();
  ctx.ellipse(r * 0.98, -r * 0.23, r * 0.09, r * 0.06, 0, 0, Math.PI * 2);
  ctx.ellipse(r * 0.98, r * 0.23, r * 0.09, r * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();

  // Big glossy kawaii eyes (happy ^ ^ eyes during Fever or flick!)
  if (isHappy) {
    ctx.strokeStyle = '#2b1b17';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(r * 1.12, -r * 0.14, r * 0.085, Math.PI * 0.75, Math.PI * 1.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 1.12, r * 0.14, r * 0.085, Math.PI * 0.75, Math.PI * 1.25);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#2b1b17';
    ctx.beginPath();
    ctx.arc(r * 1.12, -r * 0.14, r * 0.105, 0, Math.PI * 2);
    ctx.arc(r * 1.12, r * 0.14, r * 0.105, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(r * 1.15, -r * 0.17, r * 0.042, 0, Math.PI * 2);
    ctx.arc(r * 1.15, r * 0.11, r * 0.042, 0, Math.PI * 2);
    ctx.fill();
  }

  // Plump shell outer rim
  ctx.fillStyle = isFlashing ? '#ffffff' : spec.shellSecondary;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.96, r * 0.86, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shell main pastel dome
  ctx.fillStyle = isFlashing ? '#fffbe6' : spec.shellPrimary;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.83, r * 0.73, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft rounded shell hexagon pattern
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let k = 0; k < 6; k += 1) {
    const a = (Math.PI * 2 * k) / 6;
    const px = Math.cos(a) * r * 0.42;
    const py = Math.sin(a) * r * 0.36;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  // Glossy candy shine on top-left of shell
  ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.22, -r * 0.28, r * 0.28, r * 0.15, -0.5, 0, Math.PI * 2);
  ctx.fill();
}
