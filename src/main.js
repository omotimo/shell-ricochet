import { SAVE_STORAGE_KEY, SLINGSHOT_CONFIG } from './data/gameConfig.js';
import { createSynthAudio } from './audio/synth.js';
import { calculateOfflineEarnings } from './engine/economy.js';
import { formatNumber } from './engine/format.js';
import { parseSave, serializeSave } from './engine/save.js';
import {
  buyMoltPerk,
  buyTurtle,
  buyTurtleUpgrade,
  buyUpgrade,
  createGameSimulation,
  drainEvents,
  findSlingshotTurtle,
  performMolt,
  setArenaSize,
  setSafeMargins,
  setStage,
  stepSimulation,
  triggerLaunchPulse,
  triggerSlingshotLaunch,
} from './engine/simulation.js';
import { renderPond } from './render/pondRenderer.js';
import { createHud } from './ui/hud.js';

function loadInitialState() {
  const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
  const now = Date.now();
  const { state } = parseSave(raw, now);
  const elapsedSec = Math.max(0, (now - state.lastSavedAt) / 1000);
  const offline = calculateOfflineEarnings(state, elapsedSec);
  if (offline.pearls > 0) {
    state.pearls += offline.pearls;
    state.runPearls += offline.pearls;
    state.lifetimePearls += offline.pearls;
  }
  return { state, offline };
}

function vibrateSafe(ms) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore if blocked by browser policy
    }
  }
}

function bootstrap() {
  const canvas = document.getElementById('pond-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const { state, offline } = loadInitialState();
  const sim = createGameSimulation(state);
  const audio = createSynthAudio(sim.muted);
  let isResetting = false;
  let saveIntervalId = 0;

  function saveNow() {
    if (isResetting) return;
    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY, serializeSave(sim, Date.now()));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  const hud = createHud({
    onTabChange() {
      hud.renderShop(sim);
    },
    onToggleMute() {
      sim.muted = !sim.muted;
      audio.setMuted(sim.muted);
      saveNow();
      hud.update(sim, false);
    },
    onBuyTurtle(id) {
      audio.unlock();
      if (buyTurtle(sim, id)) {
        audio.playPurchase();
        vibrateSafe(10);
        saveNow();
        hud.update(sim, true);
      }
    },
    onBuyTurtleUpgrade(id) {
      audio.unlock();
      if (buyTurtleUpgrade(sim, id)) {
        audio.playPurchase();
        vibrateSafe(10);
        saveNow();
        hud.update(sim, true);
      }
    },
    onBuyUpgrade(id) {
      audio.unlock();
      if (buyUpgrade(sim, id)) {
        audio.playPurchase();
        vibrateSafe(10);
        saveNow();
        hud.update(sim, true);
      }
    },
    onBuyMoltPerk(id) {
      audio.unlock();
      if (buyMoltPerk(sim, id)) {
        audio.playPurchase();
        vibrateSafe(10);
        saveNow();
        hud.update(sim, true);
      }
    },
    onSelectStage(stageId) {
      audio.unlock();
      if (setStage(sim, stageId)) {
        audio.playPurchase();
        vibrateSafe(10);
        saveNow();
        hud.update(sim, true);
      }
    },
    onMoltClick() {
      audio.unlock();
      const reward = performMolt(sim);
      if (reward > 0) {
        audio.playMolt();
        vibrateSafe([20, 40, 30]);
        saveNow();
        hud.showToast(`甲羅脱皮完了！古鱗 +${reward} 枚を獲得し、全収入が永続強化されました！`);
        hud.update(sim, true);
      }
    },
    onResetClick() {
      if (!window.confirm('セーブデータを完全に初期化して最初からやり直しますか？')) return;
      isResetting = true;
      window.removeEventListener('beforeunload', saveNow);
      window.clearInterval(saveIntervalId);
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
      window.location.reload();
    },
  });

  if (offline.pearls > 0) {
    hud.showToast(`おかえりなさい！留守中に亀たちが真珠 ${formatNumber(offline.pearls)} 個を集めました。`);
  }

  window.setTimeout(() => hud.dismissHint(), 8000);

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const vw = Math.max(320, Math.round(rect.width || window.innerWidth));
    const vh = Math.max(260, Math.round(rect.height || window.innerHeight));
    const isPortrait = vh > vw;
    const shortSide = Math.min(vw, vh);
    // Cap mobile DPR at 1.5 to cut GPU fill-rate by ~44% and prevent overheating
    const maxDpr = shortSide < 700 ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    // Portrait-first compact scale so turtles & pearls stay dense and lively without vertical emptiness
    const targetShort = isPortrait ? (shortSide < 700 ? 440 : 620) : (shortSide < 700 ? 600 : 800);
    const scale = Math.max(targetShort / shortSide, 1.0);
    const logicalW = Math.round(vw * scale);
    const logicalH = Math.round(vh * scale);
    setArenaSize(sim, logicalW, logicalH);

    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    ctx.setTransform((vw * dpr) / sim.width, 0, 0, (vh * dpr) / sim.height, 0, 0);

    const topHudEl = document.querySelector('.top-hud');
    const topHudPx = topHudEl ? topHudEl.getBoundingClientRect().bottom : 96;
    const bottomDockPx = 60;
    setSafeMargins(sim, {
      top: Math.round((topHudPx + 14) * scale),
      bottom: Math.round(bottomDockPx * scale),
      left: Math.round(18 * scale),
      right: Math.round(18 * scale),
    });
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('orientationchange', () => window.setTimeout(resizeCanvas, 120));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', resizeCanvas);
  }
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => resizeCanvas());
    ro.observe(canvas);
  }

  // Prevent mobile rapid-tap zoom, pinch zoom, long-press copy menu, and text selection
  const blockDefault = (ev) => ev.preventDefault();
  document.addEventListener('contextmenu', blockDefault);
  document.addEventListener('selectstart', blockDefault);
  document.addEventListener('dblclick', blockDefault, { passive: false });
  document.addEventListener('gesturestart', blockDefault, { passive: false });
  document.addEventListener('gesturechange', blockDefault, { passive: false });
  document.addEventListener('gestureend', blockDefault, { passive: false });
  document.addEventListener(
    'touchstart',
    (ev) => {
      if (ev.touches.length > 1) ev.preventDefault();
      if (!sim.muted) audio.unlock();
    },
    { passive: false }
  );
  document.addEventListener(
    'touchend',
    () => {
      if (!sim.muted) audio.unlock();
    },
    { passive: true }
  );
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (!sim.muted) audio.unlock();
      resumeLoop();
    } else {
      pauseLoop();
      saveNow();
    }
  });
  canvas.addEventListener('touchmove', blockDefault, { passive: false });
  canvas.addEventListener('touchend', blockDefault, { passive: false });

  function toArenaCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    return {
      x: ((ev.clientX - rect.left) / w) * sim.width,
      y: ((ev.clientY - rect.top) / h) * sim.height,
    };
  }

  const aimState = {
    pointerId: null,
    active: false,
    turtleId: null,
    startX: 0,
    startY: 0,
    dragX: 0,
    dragY: 0,
    dirX: 0,
    dirY: 0,
    power01: 0,
  };

  function resetAim() {
    aimState.pointerId = null;
    aimState.active = false;
    aimState.turtleId = null;
    aimState.power01 = 0;
  }

  canvas.addEventListener('pointerdown', (ev) => {
    audio.unlock();
    if (hud.isDrawerOpen()) {
      hud.closeDrawer();
    } else {
      hud.hideDockIfIdle();
    }
    if (aimState.pointerId !== null) return;

    try {
      canvas.setPointerCapture(ev.pointerId);
    } catch {
      // Ignore if synthetic event without active pointer
    }

    const { x, y } = toArenaCoords(ev);
    const locked = findSlingshotTurtle(sim, x, y);
    aimState.pointerId = ev.pointerId;
    aimState.active = false;
    aimState.turtleId = locked ? locked.id : null;
    aimState.startX = x;
    aimState.startY = y;
    aimState.dragX = x;
    aimState.dragY = y;
    aimState.dirX = 0;
    aimState.dirY = 0;
    aimState.power01 = 0;
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (ev.pointerId !== aimState.pointerId || aimState.turtleId === null) return;
    const { x, y } = toArenaCoords(ev);
    const dx = aimState.startX - x;
    const dy = aimState.startY - y;
    const dist = Math.hypot(dx, dy);

    if (dist >= SLINGSHOT_CONFIG.minDrag) {
      aimState.active = true;
      aimState.dragX = x;
      aimState.dragY = y;
      aimState.dirX = dx;
      aimState.dirY = dy;
      const span = Math.max(1, SLINGSHOT_CONFIG.maxDrag - SLINGSHOT_CONFIG.minDrag);
      aimState.power01 = Math.min(1, (dist - SLINGSHOT_CONFIG.minDrag) / span);
    } else {
      aimState.active = false;
      aimState.power01 = 0;
    }
  });

  function finishPointer(ev, cancelled) {
    if (ev.pointerId !== aimState.pointerId) return;
    try {
      if (canvas.hasPointerCapture(ev.pointerId)) {
        canvas.releasePointerCapture(ev.pointerId);
      }
    } catch {
      // Ignore
    }

    if (!cancelled) {
      const { x, y } = toArenaCoords(ev);
      if (aimState.active && aimState.turtleId !== null) {
        triggerSlingshotLaunch(sim, aimState.turtleId, aimState.dirX, aimState.dirY, aimState.power01);
        hud.dismissHint();
        vibrateSafe(14);
      } else {
        triggerLaunchPulse(sim, x, y, false);
        vibrateSafe(8);
      }
    }
    resetAim();
  }

  canvas.addEventListener('pointerup', (ev) => finishPointer(ev, false));
  canvas.addEventListener('pointercancel', (ev) => finishPointer(ev, true));

  window.addEventListener('beforeunload', saveNow);
  saveIntervalId = window.setInterval(saveNow, 5000);

  let lastFrame = performance.now();
  let uiAccum = 0;
  let rafId = 0;
  const MIN_FRAME_MS = 1000 / 62; // Cap at ~60fps on 120Hz ProMotion screens to prevent heat

  hud.update(sim, true);

  function pauseLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function resumeLoop() {
    if (!rafId && !document.hidden) {
      lastFrame = performance.now();
      rafId = window.requestAnimationFrame(frame);
    }
  }

  function frame(now) {
    rafId = 0;
    if (document.hidden) return;
    const elapsedMs = now - lastFrame;
    if (elapsedMs < MIN_FRAME_MS) {
      rafId = window.requestAnimationFrame(frame);
      return;
    }
    const dt = Math.min(0.05, elapsedMs / 1000);
    lastFrame = now;

    // Gentle bullet-time slow-motion while holding/aiming a turtle so moving turtles are easy to grab & aim
    const simDt = aimState.turtleId !== null ? dt * 0.22 : dt;
    stepSimulation(sim, simDt);

    const events = drainEvents(sim);
    for (const ev of events) {
      if (ev.type === 'pulse') audio.playPulse();
      else if (ev.type === 'bumper_hit') audio.playBumper();
      else if (ev.type === 'slingshot_launch') audio.playSlingshot(ev.power);
      else if (ev.type === 'gem_collect') audio.playGem(ev.combo, ev.isGolden);
      else if (ev.type === 'shell_resonance') {
        audio.playResonance(ev.chain, ev.isPerfect);
        if (ev.isPerfect) vibrateSafe(18);
      } else if (ev.type === 'boss_hit') audio.playBossHit(ev.progress);
      else if (ev.type === 'boss_break') {
        audio.playBossBreak();
        vibrateSafe([22, 30, 26]);
      } else if (ev.type === 'fever_start') {
        audio.playFeverStart();
        vibrateSafe([18, 25, 18]);
      }
    }

    renderPond(ctx, sim, aimState);

    uiAccum += dt;
    if (uiAccum >= 0.15) {
      uiAccum = 0;
      hud.update(sim, false);
    }

    rafId = window.requestAnimationFrame(frame);
  }

  resumeLoop();
}

bootstrap();
