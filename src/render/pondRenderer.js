import { getPondTier, getSpeciesById } from '../engine/economy.js';
import { formatNumber } from '../engine/format.js';

export function renderPond(ctx, sim) {
  const { width, height } = sim;
  const tier = getPondTier(sim.lifetimePearls);
  const isFever = sim.feverRemaining > 0;

  ctx.save();

  // Screen shake on high-energy resonance or fever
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

  // Subtle animated water caustic rings
  ctx.save();
  ctx.strokeStyle = isFever ? 'rgba(253, 224, 71, 0.12)' : tier.rippleColor;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i += 1) {
    const cx = ((i * 257 + 120) % (width - 140)) + 70;
    const cy = ((i * 193 + 90) % (height - 140)) + 70;
    const r = ((sim.elapsedTime * 22 + i * 48) % 150) + 18;
    ctx.globalAlpha = Math.max(0, 0.28 * (1 - r / 170));
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Genbu aura motes
  for (const m of sim.auraMotes) {
    const alpha = Math.min(1, m.life / m.maxLife) * 0.45;
    const mg = ctx.createRadialGradient(m.x, m.y, 2, m.x, m.y, m.radius);
    mg.addColorStop(0, `rgba(232, 121, 249, ${alpha})`);
    mg.addColorStop(1, 'rgba(232, 121, 249, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expanding shockwave / resonance / pulse rings
  for (const r of sim.rings) {
    const alpha = Math.max(0, r.life / r.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha * (r.isResonance ? 0.9 : 0.65);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.isResonance ? 4.5 : 2.5;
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

  // Resonance lightning arcs between turtles
  for (const arc of sim.arcs) {
    const alpha = Math.max(0, arc.life / arc.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = 4;
    ctx.shadowColor = arc.color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(arc.x1, arc.y1);
    const mx = (arc.x1 + arc.x2) * 0.5 + (Math.random() - 0.5) * 16;
    const my = (arc.y1 + arc.y2) * 0.5 + (Math.random() - 0.5) * 16;
    ctx.lineTo(mx, my);
    ctx.lineTo(arc.x2, arc.y2);
    ctx.stroke();
    ctx.restore();
  }

  // Gems (Lotus Crystals & Golden Pearls)
  for (const g of sim.gems) {
    const pulse = 1 + Math.sin(g.pulsePhase) * 0.1;
    const r = g.radius * g.spawnScale * pulse;
    ctx.save();
    ctx.translate(g.x, g.y);

    // Glow halo
    const halo = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.1);
    if (g.isGolden) {
      halo.addColorStop(0, 'rgba(253, 224, 71, 0.75)');
      halo.addColorStop(1, 'rgba(253, 224, 71, 0)');
    } else {
      halo.addColorStop(0, 'rgba(94, 234, 212, 0.55)');
      halo.addColorStop(1, 'rgba(94, 234, 212, 0)');
    }
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Faceted diamond / lotus shape
    ctx.rotate(g.pulsePhase * 0.25);
    ctx.fillStyle = g.isGolden ? '#fde047' : '#5eead4';
    ctx.strokeStyle = g.isGolden ? '#fffbeb' : '#ccfbf1';
    ctx.lineWidth = 1.6;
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

  // Homing star-shards
  for (const s of sim.shards) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = s.color;
    ctx.shadowColor = s.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Turtles
  for (const t of sim.turtles) {
    const spec = getSpeciesById(t.speciesId);
    if (!spec) continue;

    // Motion trail when hyper-spinning or fever
    for (let i = 0; i < t.trail.length; i += 1) {
      const tr = t.trail[i];
      const a = Math.max(0, tr.life / 0.25) * 0.35;
      ctx.fillStyle = isFever ? `rgba(253, 224, 71, ${a})` : spec.glowColor;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, t.radius * (0.45 + (i / t.trail.length) * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawTurtle(ctx, t, spec, isFever);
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
    ctx.font = `800 ${Math.round(16 * ft.scale)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(4, 18, 22, 0.85)';
    ctx.lineWidth = 3.5;
    const label = `+${formatNumber(ft.amount)}`;
    ctx.strokeText(label, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(label, ft.x, ft.y);
    ctx.restore();
  }

  // Fever banner overlay inside arena
  if (isFever) {
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.65)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, width - 6, height - 6);
    ctx.restore();
  }

  ctx.restore();
}

function drawTurtle(ctx, t, spec, isFever) {
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate(t.rotation);
  const sx = t.squash;
  const sy = 1 / Math.max(0.7, t.squash);
  ctx.scale(sx, sy);

  const r = t.radius;
  const isHyper = t.hyperTimer > 0 || isFever;

  // Hyper / Fever aura ring
  if (isHyper) {
    ctx.save();
    ctx.strokeStyle = isFever ? '#fde047' : spec.glowColor;
    ctx.lineWidth = 3;
    ctx.shadowColor = isFever ? '#fde047' : spec.glowColor;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Animated flippers
  const swim = Math.sin(t.id * 1.7 + performance.now() * 0.012) * 0.25;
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

  // Cute eyes
  ctx.fillStyle = '#06201f';
  ctx.beginPath();
  ctx.arc(r * 1.14, -r * 0.13, r * 0.08, 0, Math.PI * 2);
  ctx.arc(r * 1.14, r * 0.13, r * 0.08, 0, Math.PI * 2);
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
