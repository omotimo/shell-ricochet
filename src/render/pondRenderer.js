import { getPondTier, getSpeciesById } from '../engine/economy.js';
import { formatNumber } from '../engine/format.js';

export function renderPond(ctx, sim, aimState = null) {
  const { width, height } = sim;
  const tier = getPondTier(sim.lifetimePearls);
  const isFever = sim.feverRemaining > 0;
  const time = sim.elapsedTime;

  ctx.save();

  // Screen shake on high-energy resonance or boss break
  if (sim.shakeIntensity > 0.2) {
    const sx = (Math.random() - 0.5) * sim.shakeIntensity * 1.6;
    const sy = (Math.random() - 0.5) * sim.shakeIntensity * 1.6;
    ctx.translate(sx, sy);
  }

  // Pond background gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  if (isFever) {
    grad.addColorStop(0, '#3b1046');
    grad.addColorStop(0.5, '#6b1d45');
    grad.addColorStop(1, '#7c3a12');
  } else {
    grad.addColorStop(0, tier.bgTop);
    grad.addColorStop(1, tier.bgBottom);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle glowing pond rim for spatial boundary awareness
  ctx.save();
  ctx.strokeStyle = isFever ? 'rgba(253, 224, 71, 0.5)' : tier.rippleColor;
  ctx.lineWidth = isFever ? 5 : 3;
  ctx.strokeRect(4, 4, width - 8, height - 8);
  ctx.restore();

  // Decorative ambient lily pads near edges/corners
  drawLilyPads(ctx, width, height, time, tier, isFever);

  // Subtle animated water caustic rings
  ctx.save();
  ctx.strokeStyle = isFever ? 'rgba(253, 224, 71, 0.14)' : tier.rippleColor;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i += 1) {
    const cx = ((i * 257 + 120) % Math.max(120, width - 140)) + 70;
    const cy = ((i * 193 + 90) % Math.max(120, height - 140)) + 70;
    const r = ((time * 22 + i * 48) % 150) + 18;
    ctx.globalAlpha = Math.max(0, 0.25 * (1 - r / 170));
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Fever speed-lines & aurora shimmer
  if (isFever) {
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i += 1) {
      const yPos = ((i * 137 + time * 260) % (height + 80)) - 40;
      const xPos = ((i * 211) % Math.max(100, width - 120)) + 60;
      ctx.beginPath();
      ctx.moveTo(xPos, yPos);
      ctx.lineTo(xPos, yPos + 46);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Genbu aura motes
  for (const m of sim.auraMotes) {
    const alpha = Math.min(1, m.life / m.maxLife) * 0.4;
    ctx.fillStyle = `rgba(232, 121, 249, ${alpha * 0.45})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(250, 204, 21, ${alpha * 0.5})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expanding shockwave / resonance / pulse rings
  for (const r of sim.rings) {
    const alpha = Math.max(0, r.life / r.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha * (r.isResonance ? 0.92 : 0.7);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.isResonance ? 5 : 3;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    if (r.isResonance) {
      ctx.globalAlpha = alpha * 0.16;
      ctx.fillStyle = r.color;
      ctx.fill();
    }
    ctx.restore();
  }

  // Resonance lightning arcs between turtles (no shadowBlur for mobile 60fps)
  for (const arc of sim.arcs) {
    const alpha = Math.max(0, arc.life / arc.maxLife);
    ctx.save();
    const mx = (arc.x1 + arc.x2) * 0.5 + (Math.random() - 0.5) * 16;
    const my = (arc.y1 + arc.y2) * 0.5 + (Math.random() - 0.5) * 16;
    ctx.globalAlpha = alpha * 0.35;
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(arc.x1, arc.y1);
    ctx.lineTo(mx, my);
    ctx.lineTo(arc.x2, arc.y2);
    ctx.stroke();

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  // Gems (Lotus Crystals & Golden Pearls) — fast layered glow without shadowBlur
  for (const g of sim.gems) {
    const pulse = 1 + Math.sin(g.pulsePhase) * 0.1;
    const r = g.radius * g.spawnScale * pulse;
    ctx.save();
    ctx.translate(g.x, g.y);

    // Outer soft halo
    ctx.fillStyle = g.isGolden ? 'rgba(253, 224, 71, 0.24)' : 'rgba(94, 234, 212, 0.2)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.95, 0, Math.PI * 2);
    ctx.fill();

    // Faceted diamond / lotus shape
    ctx.rotate(g.pulsePhase * 0.25);
    ctx.fillStyle = g.isGolden ? '#fde047' : '#5eead4';
    ctx.strokeStyle = g.isGolden ? '#fffbeb' : '#ccfbf1';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let k = 0; k < 6; k += 1) {
      const a = (Math.PI * 2 * k) / 6;
      const rad = k % 2 === 0 ? r : r * 0.72;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Boss Golden Lotus
  if (sim.bossLotus) {
    drawBossLotus(ctx, sim.bossLotus);
  }

  // Homing star-shards
  for (const s of sim.shards) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Slingshot Aim Guide (drawn under turtles so locked turtle stands out)
  if (aimState && aimState.active) {
    drawSlingshotGuide(ctx, sim, aimState);
  }

  // Turtles
  for (const t of sim.turtles) {
    const spec = getSpeciesById(t.speciesId);
    if (!spec) continue;
    const isFlicked = t.flickTimer > 0;

    // Motion trail when flicked, hyper-spinning, or fever
    for (let i = 0; i < t.trail.length; i += 1) {
      const tr = t.trail[i];
      const a = Math.max(0, tr.life / 0.25) * (isFlicked ? 0.55 : 0.35);
      ctx.fillStyle = isFlicked || isFever ? '#fde047' : spec.glowColor;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, t.radius * (0.45 + (i / t.trail.length) * 0.45), 0, Math.PI * 2);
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
    ctx.font = `900 ${Math.round(17 * ft.scale)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(4, 18, 22, 0.9)';
    ctx.lineWidth = 4;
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
    ctx.font = `900 ${Math.round(22 * c.scale)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(4, 14, 18, 0.92)';
    ctx.lineWidth = 5;
    ctx.strokeText(c.text, 0, 0);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, 0, 0);
    ctx.restore();
  }

  // Kinetic Combo Badge in top-center of pond when combo >= 3
  if (sim.combo >= 3) {
    const pulse = 1 + Math.sin(time * 14) * 0.05;
    const color = sim.combo >= 20 ? '#f472b6' : sim.combo >= 10 ? '#fde047' : '#67e8f9';
    ctx.save();
    ctx.translate(width * 0.5, Math.min(115, height * 0.16));
    ctx.scale(pulse, pulse);
    ctx.font = '900 24px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(4, 16, 20, 0.9)';
    ctx.lineWidth = 5;
    const label = `${sim.combo} COMBO!`;
    ctx.strokeText(label, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }

  ctx.restore();
}

function drawLilyPads(ctx, width, height, time, tier, isFever) {
  const pads = [
    { x: 64, y: height - 74, r: 34, gap: 0.4 },
    { x: width - 72, y: 84, r: 30, gap: 2.3 },
    { x: width - 68, y: height - 86, r: 38, gap: 4.1 },
    { x: 74, y: 140, r: 24, gap: 1.2 },
  ];
  ctx.save();
  for (let i = 0; i < pads.length; i += 1) {
    const p = pads[i];
    const sway = Math.sin(time * 0.8 + i) * 0.04;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.gap + sway);
    ctx.fillStyle = isFever ? 'rgba(250, 204, 21, 0.14)' : 'rgba(52, 211, 153, 0.12)';
    ctx.strokeStyle = isFever ? 'rgba(250, 204, 21, 0.25)' : tier.rippleColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, p.r, 0.22, Math.PI * 2 - 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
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

  // Outer golden aura
  ctx.fillStyle = 'rgba(253, 224, 71, 0.2)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2);
  ctx.fill();

  // Timer ring (outer cyan/pink)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.32, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = timeRatio < 0.3 ? '#f472b6' : '#38bdf8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.32, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * timeRatio);
  ctx.stroke();

  // HP ring (inner bright gold)
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.12, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * hpRatio);
  ctx.stroke();

  // Multi-petal rotating golden lotus
  ctx.save();
  ctx.rotate(boss.pulsePhase * 0.22);
  const petals = 8;
  for (let i = 0; i < petals; i += 1) {
    ctx.save();
    ctx.rotate((Math.PI * 2 * i) / petals);
    ctx.fillStyle = boss.flashTimer > 0 ? '#ffffff' : i % 2 === 0 ? '#fde047' : '#f59e0b';
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(r * 0.45, -r * 0.38, 0, -r * 0.96);
    ctx.quadraticCurveTo(-r * 0.45, -r * 0.38, 0, 0);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Pulsing core
  ctx.fillStyle = boss.flashTimer > 0 ? '#ffffff' : '#fef08a';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
  ctx.fill();

  // HP & prompt badge
  ctx.font = '900 14px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(4, 14, 18, 0.92)';
  ctx.lineWidth = 3.5;
  const label = `黄金蓮 ${boss.hp}/${boss.maxHp}`;
  ctx.strokeText(label, 0, r * 1.62);
  ctx.fillStyle = '#fef08a';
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

  // Locked turtle ring
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(t.x, t.y, t.radius * 1.55, 0, Math.PI * 2);
  ctx.stroke();

  // Elastic pullback line
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.75)';
  ctx.lineWidth = 3;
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
    const alpha = Math.max(0.18, 1 - i / (dots + 2));
    ctx.fillStyle = power01 > 0.75 ? `rgba(244, 114, 182, ${alpha})` : `rgba(253, 224, 71, ${alpha})`;
    ctx.beginPath();
    ctx.arc(px, py, 4.5 - (i / dots) * 2, 0, Math.PI * 2);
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

  // Hyper / Fever / Flick aura ring (fast layered stroke without shadowBlur)
  if (isHyper) {
    const auraColor = isFlicked || isFever ? '#fde047' : spec.glowColor;
    ctx.save();
    ctx.globalAlpha = 0.28;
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

  // Animated flippers
  const swim = Math.sin(t.id * 1.7 + time * 12) * 0.25;
  ctx.fillStyle = spec.skinColor;
  const flippers = [
    { x: r * 0.45, y: -r * 0.82, ang: -0.45 + swim },
    { x: r * 0.45, y: r * 0.82, ang: 0.45 - swim },
    { x: -r * 0.55, y: -r * 0.72, ang: -2.4 - swim },
    { x: -r * 0.55, y: r * 0.72, ang: 2.4 + swim },
  ];
  for (const f of flippers) {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.38, r * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Head
  ctx.beginPath();
  ctx.arc(r * 1.02, 0, r * 0.34, 0, Math.PI * 2);
  ctx.fill();

  // Cute eyes (sparkle when flicked)
  ctx.fillStyle = isFlicked ? '#fde047' : '#06201f';
  ctx.beginPath();
  ctx.arc(r * 1.14, -r * 0.13, r * 0.085, 0, Math.PI * 2);
  ctx.arc(r * 1.14, r * 0.13, r * 0.085, 0, Math.PI * 2);
  ctx.fill();

  // Tail
  ctx.fillStyle = spec.skinColor;
  ctx.beginPath();
  ctx.moveTo(-r * 0.9, -r * 0.12);
  ctx.lineTo(-r * 1.24, 0);
  ctx.lineTo(-r * 0.9, r * 0.12);
  ctx.closePath();
  ctx.fill();

  // Shell outer rim
  ctx.fillStyle = t.flashTimer > 0 ? '#ffffff' : spec.shellSecondary;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.96, r * 0.84, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shell main dome
  ctx.fillStyle = t.flashTimer > 0 ? '#fef9c3' : spec.shellPrimary;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.82, r * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hexagonal shell pattern
  ctx.strokeStyle = spec.shellSecondary;
  ctx.lineWidth = 2;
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

  ctx.restore();
}
