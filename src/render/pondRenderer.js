import { getPondTier, getSpeciesById } from '../engine/economy.js';
import { formatNumber } from '../engine/format.js';
import { getStageObstacles } from '../engine/simulation.js';

const CUTE_FONT = "'Hiragino Maru Gothic ProN', 'YuGothic', ui-rounded, system-ui, sans-serif";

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

  // Dreamy sunlit pond gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  if (isFever) {
    grad.addColorStop(0, '#8d3676');
    grad.addColorStop(0.55, '#c9537b');
    grad.addColorStop(1, '#e89543');
  } else {
    grad.addColorStop(0, tier.bgTop);
    grad.addColorStop(1, tier.bgBottom);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Soft sunlit water dapples
  ctx.save();
  ctx.fillStyle = isFever ? 'rgba(255, 245, 196, 0.08)' : 'rgba(220, 255, 248, 0.07)';
  for (let i = 0; i < 6; i += 1) {
    const cx = ((i * 239 + 110 + Math.sin(time * 0.4 + i) * 30) % Math.max(120, width));
    const cy = ((i * 173 + 80 + Math.cos(time * 0.35 + i) * 24) % Math.max(120, height));
    const rx = 68 + (i % 3) * 26;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, rx * 0.55, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Cute decorative lily pads & tiny lotus flowers near corners
  drawLilyPads(ctx, width, height, time, tier, isFever);

  // Playable stage obstacles (bumpers / islands / star pinball)
  drawStageObstacles(ctx, sim, time);

  // Soft animated water caustic rings
  ctx.save();
  ctx.strokeStyle = isFever ? 'rgba(255, 244, 179, 0.22)' : tier.rippleColor;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i += 1) {
    const cx = ((i * 257 + 120) % Math.max(120, width - 140)) + 70;
    const cy = ((i * 193 + 90) % Math.max(120, height - 140)) + 70;
    const r = ((time * 20 + i * 48) % 150) + 18;
    ctx.globalAlpha = Math.max(0, 0.28 * (1 - r / 170));
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Fever twinkling stars & soft speed-lines
  if (isFever) {
    ctx.save();
    for (let i = 0; i < 10; i += 1) {
      const yPos = ((i * 137 + time * 210) % (height + 80)) - 40;
      const xPos = ((i * 211) % Math.max(100, width - 120)) + 60;
      ctx.fillStyle = 'rgba(255, 250, 205, 0.32)';
      drawSparkle(ctx, xPos, yPos, 6 + (i % 3) * 2);
    }
    ctx.restore();
  }

  // Genbu aura motes
  for (const m of sim.auraMotes) {
    const alpha = Math.min(1, m.life / m.maxLife) * 0.45;
    ctx.fillStyle = `rgba(244, 180, 255, ${alpha * 0.5})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255, 243, 176, ${alpha * 0.6})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expanding shockwave / resonance / pulse rings
  for (const r of sim.rings) {
    const alpha = Math.max(0, r.life / r.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha * (r.isResonance ? 0.92 : 0.72);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.isResonance ? 5 : 3;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    if (r.isResonance) {
      ctx.globalAlpha = alpha * 0.18;
      ctx.fillStyle = r.color;
      ctx.fill();
    }
    ctx.restore();
  }

  // Resonance sparkle arcs between turtles
  for (const arc of sim.arcs) {
    const alpha = Math.max(0, arc.life / arc.maxLife);
    ctx.save();
    const mx = (arc.x1 + arc.x2) * 0.5 + (Math.random() - 0.5) * 14;
    const my = (arc.y1 + arc.y2) * 0.5 + (Math.random() - 0.5) * 14;
    ctx.globalAlpha = alpha * 0.38;
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(arc.x1, arc.y1);
    ctx.lineTo(mx, my);
    ctx.lineTo(arc.x2, arc.y2);
    ctx.stroke();

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#fffef5';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.restore();
  }

  // Cute Glossy Pearls (regular milky aqua pearl & golden star-pearl)
  for (const g of sim.gems) {
    const pulse = 1 + Math.sin(g.pulsePhase) * 0.09;
    const r = g.radius * g.spawnScale * pulse;
    ctx.save();
    ctx.translate(g.x, g.y);

    // Soft pastel halo
    ctx.fillStyle = g.isGolden ? 'rgba(255, 232, 128, 0.32)' : 'rgba(210, 255, 248, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.75, 0, Math.PI * 2);
    ctx.fill();

    // Plump glossy pearl sphere
    ctx.fillStyle = g.isGolden ? '#ffe066' : '#c4fff2';
    ctx.strokeStyle = g.isGolden ? '#fffbe6' : '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Soft lower tint crescent
    ctx.fillStyle = g.isGolden ? 'rgba(245, 158, 11, 0.35)' : 'rgba(56, 189, 248, 0.28)';
    ctx.beginPath();
    ctx.arc(r * 0.14, r * 0.18, r * 0.62, 0, Math.PI * 2);
    ctx.fill();

    // Glossy white highlight dot
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, -r * 0.3, r * 0.28, r * 0.18, -0.6, 0, Math.PI * 2);
    ctx.fill();

    // Little sparkle on golden pearl
    if (g.isGolden) {
      ctx.fillStyle = '#fffef0';
      drawSparkle(ctx, r * 0.72, -r * 0.68, r * 0.38);
    }
    ctx.restore();
  }

  // Boss Golden Lotus
  if (sim.bossLotus) {
    drawBossLotus(ctx, sim.bossLotus);
  }

  // Homing cute star-shards
  for (const s of sim.shards) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fffef5';
    drawSparkle(ctx, 0, 0, 7.5);
    ctx.restore();
  }

  // Slingshot Aim Guide
  if (aimState && aimState.active) {
    drawSlingshotGuide(ctx, sim, aimState);
  }

  // Turtles
  for (const t of sim.turtles) {
    const spec = getSpeciesById(t.speciesId);
    if (!spec) continue;
    const isFlicked = t.flickTimer > 0;

    // Soft pastel bubble trail
    for (let i = 0; i < t.trail.length; i += 1) {
      const tr = t.trail[i];
      const a = Math.max(0, tr.life / 0.25) * (isFlicked ? 0.55 : 0.35);
      ctx.fillStyle = isFlicked || isFever ? '#ffe680' : spec.glowColor;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, t.radius * (0.42 + (i / t.trail.length) * 0.42), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawTurtle(ctx, t, spec, isFever, time);
  }

  // Particles
  for (const p of sim.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Floating pearl numbers
  for (const ft of sim.floatingTexts) {
    const alpha = Math.max(0, ft.life / ft.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${Math.round(17 * ft.scale)}px ${CUTE_FONT}`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(18, 56, 62, 0.85)';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    const label = `+${formatNumber(ft.amount)}`;
    ctx.strokeText(label, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(label, ft.x, ft.y);
    ctx.restore();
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
    ctx.font = `900 ${Math.round(22 * c.scale)}px ${CUTE_FONT}`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(20, 48, 58, 0.88)';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.strokeText(c.text, 0, 0);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, 0, 0);
    ctx.restore();
  }

  // Cute Kinetic Combo Badge in top-center of pond when combo >= 3
  if (sim.combo >= 3) {
    const pulse = 1 + Math.sin(time * 14) * 0.05;
    const color = sim.combo >= 20 ? '#ff9ed2' : sim.combo >= 10 ? '#ffe566' : '#c4fff2';
    ctx.save();
    ctx.translate(width * 0.5, Math.min(82, height * 0.12));
    ctx.scale(pulse, pulse);
    ctx.font = `900 22px ${CUTE_FONT}`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(18, 52, 60, 0.85)';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    const label = `${sim.combo} COMBO!`;
    ctx.strokeText(label, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(label, 0, 0);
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
  ctx.save();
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

    // Cute tiny pink lotus blossom on select lily pads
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
  ctx.restore();
}

function drawBossLotus(ctx, boss) {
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
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-r * 0.1, -r * 0.1, r * 0.12, 0, Math.PI * 2);
  ctx.fill();

  // HP badge
  ctx.font = `900 14px ${CUTE_FONT}`;
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(20, 52, 58, 0.88)';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  const label = `黄金蓮 ${boss.hp}/${boss.maxHp}`;
  ctx.strokeText(label, 0, r * 1.62);
  ctx.fillStyle = '#fff5b8';
  ctx.fillText(label, 0, r * 1.62);

  ctx.restore();
}

function drawSlingshotGuide(ctx, sim, aimState) {
  const t = sim.turtles.find((item) => item.id === aimState.turtleId);
  if (!t) return;

  const { dirX, dirY, power01, dragX, dragY } = aimState;
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;

  ctx.save();

  // Cute locked turtle ring
  ctx.strokeStyle = '#fff08a';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(t.x, t.y, t.radius * 1.52, 0, Math.PI * 2);
  ctx.stroke();

  // Soft elastic pullback line
  ctx.strokeStyle = 'rgba(255, 240, 138, 0.8)';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(t.x, t.y);
  ctx.lineTo(dragX, dragY);
  ctx.stroke();

  // Dotted trajectory preview with 1 wall-bounce
  const previewLen = 140 + power01 * 210;
  let px = t.x;
  let py = t.y;
  let vx = nx;
  let vy = ny;
  const step = 22;
  const dots = Math.floor(previewLen / step);

  for (let i = 1; i <= dots; i += 1) {
    px += vx * step;
    py += vy * step;
    if (px < t.radius) {
      px = t.radius + (t.radius - px);
      vx = Math.abs(vx);
    } else if (px > sim.width - t.radius) {
      px = sim.width - t.radius - (px - (sim.width - t.radius));
      vx = -Math.abs(vx);
    }
    if (py < t.radius) {
      py = t.radius + (t.radius - py);
      vy = Math.abs(vy);
    } else if (py > sim.height - t.radius) {
      py = sim.height - t.radius - (py - (sim.height - t.radius));
      vy = -Math.abs(vy);
    }
    const alpha = Math.max(0.22, 1 - i / (dots + 2));
    ctx.fillStyle = power01 > 0.75 ? `rgba(255, 166, 214, ${alpha})` : `rgba(255, 240, 140, ${alpha})`;
    ctx.beginPath();
    ctx.arc(px, py, 5 - (i / dots) * 2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawTurtle(ctx, t, spec, isFever, time) {
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate(t.rotation);
  const sx = t.squash;
  const sy = 1 / Math.max(0.7, t.squash);
  ctx.scale(sx, sy);

  const r = t.radius;
  const isFlicked = t.flickTimer > 0;
  const isHyper = t.hyperTimer > 0 || isFever || isFlicked;

  // Soft pastel aura when boosted
  if (isHyper) {
    const auraColor = isFlicked || isFever ? '#ffe566' : spec.glowColor;
    ctx.save();
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = auraColor;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Cute chubby animated flippers
  const swim = Math.sin(t.id * 1.7 + time * 11) * 0.25;
  ctx.fillStyle = spec.skinColor;
  ctx.strokeStyle = spec.shellSecondary;
  ctx.lineWidth = 1.4;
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

  // Rosy pink cheeks (ほっぺ)
  ctx.fillStyle = 'rgba(255, 132, 178, 0.62)';
  ctx.beginPath();
  ctx.ellipse(r * 0.98, -r * 0.23, r * 0.09, r * 0.06, 0, 0, Math.PI * 2);
  ctx.ellipse(r * 0.98, r * 0.23, r * 0.09, r * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();

  // Big glossy kawaii eyes (happy ^ ^ eyes during Fever or flick!)
  if (isFlicked || isFever) {
    ctx.strokeStyle = '#2b1b17';
    ctx.lineWidth = 2;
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
    // Sparkling white eye highlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(r * 1.15, -r * 0.17, r * 0.042, 0, Math.PI * 2);
    ctx.arc(r * 1.15, r * 0.11, r * 0.042, 0, Math.PI * 2);
    ctx.fill();
  }

  // Plump shell outer rim
  ctx.fillStyle = t.flashTimer > 0 ? '#ffffff' : spec.shellSecondary;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.96, r * 0.86, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shell main pastel dome
  ctx.fillStyle = t.flashTimer > 0 ? '#fffbe6' : spec.shellPrimary;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.83, r * 0.73, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft rounded shell hexagon pattern
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 1.8;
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

  ctx.restore();
}
