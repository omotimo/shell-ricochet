import { SAVE_STORAGE_KEY } from './data/gameConfig.js';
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
  performMolt,
  setArenaSize,
  stepSimulation,
  triggerLaunchPulse,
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

function bootstrap() {
  const canvas = document.getElementById('pond-canvas');
  const ctx = canvas.getContext('2d');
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
        saveNow();
        hud.update(sim, true);
      }
    },
    onBuyTurtleUpgrade(id) {
      audio.unlock();
      if (buyTurtleUpgrade(sim, id)) {
        audio.playPurchase();
        saveNow();
        hud.update(sim, true);
      }
    },
    onBuyUpgrade(id) {
      audio.unlock();
      if (buyUpgrade(sim, id)) {
        audio.playPurchase();
        saveNow();
        hud.update(sim, true);
      }
    },
    onBuyMoltPerk(id) {
      audio.unlock();
      if (buyMoltPerk(sim, id)) {
        audio.playPurchase();
        saveNow();
        hud.update(sim, true);
      }
    },
    onMoltClick() {
      audio.unlock();
      const reward = performMolt(sim);
      if (reward > 0) {
        audio.playMolt();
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

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = Math.max(320, window.innerWidth);
    const vh = Math.max(320, window.innerHeight);
    // Keep spacious logical pond dimensions scaled cleanly to viewport aspect ratio
    const baseScale = Math.max(1440 / vw, 960 / vh, 1.15);
    const logicalW = Math.round(vw * baseScale);
    const logicalH = Math.round(vh * baseScale);
    setArenaSize(sim, logicalW, logicalH);

    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    ctx.setTransform((vw * dpr) / sim.width, 0, 0, (vh * dpr) / sim.height, 0, 0);
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  function handlePointer(ev) {
    audio.unlock();
    if (hud.isDrawerOpen()) {
      hud.closeDrawer();
    }
    const rect = canvas.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * sim.width;
    const y = ((ev.clientY - rect.top) / rect.height) * sim.height;
    triggerLaunchPulse(sim, x, y, false);
  }

  canvas.addEventListener('pointerdown', handlePointer);

  window.addEventListener('beforeunload', saveNow);
  saveIntervalId = window.setInterval(saveNow, 5000);

  let lastFrame = performance.now();
  let uiAccum = 0;
  let shopAccum = 0;

  hud.update(sim, true);

  function frame(now) {
    const dt = (now - lastFrame) / 1000;
    lastFrame = now;

    stepSimulation(sim, dt);

    const events = drainEvents(sim);
    for (const ev of events) {
      if (ev.type === 'pulse') audio.playPulse();
      else if (ev.type === 'gem_collect') audio.playGem(ev.combo, ev.isGolden);
      else if (ev.type === 'shell_resonance') audio.playResonance(ev.chain);
      else if (ev.type === 'fever_start') audio.playFeverStart();
    }

    renderPond(ctx, sim);

    uiAccum += dt;
    shopAccum += dt;
    if (uiAccum >= 0.1) {
      uiAccum = 0;
      const rebuildShop = shopAccum >= 0.45;
      if (rebuildShop) shopAccum = 0;
      hud.update(sim, rebuildShop);
    }

    window.requestAnimationFrame(frame);
  }

  window.requestAnimationFrame(frame);
}

bootstrap();
