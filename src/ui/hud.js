import {
  MOLT_PERKS,
  MOLT_THRESHOLD,
  TURTLE_SPECIES,
  TURTLE_UPGRADES,
  UPGRADES,
} from '../data/gameConfig.js';
import {
  calculateMoltReward,
  getFeverMultiplier,
  getGlobalScaleMultiplier,
  getMoltPerkCost,
  getNextPondTier,
  getPondTier,
  getTurtleCost,
  getTurtleUpgradeCost,
  getUpgradeCost,
} from '../engine/economy.js';
import { formatInteger, formatMultiplier, formatNumber } from '../engine/format.js';
import { getRollingPearlsPerSec } from '../engine/simulation.js';

const TAB_TITLES = {
  turtles: '亀を呼ぶ',
  turtleUpgrades: '亀を強化',
  upgrades: '池を強化',
  molt: '甲羅脱皮（転生）',
};

const TAB_ORDER = ['turtles', 'turtleUpgrades', 'upgrades', 'molt'];

export function createHud(callbacks) {
  const els = {
    pearls: document.getElementById('stat-pearls'),
    rate: document.getElementById('stat-rate'),
    scales: document.getElementById('stat-scales'),
    combo: document.getElementById('stat-combo'),
    tierBadge: document.getElementById('tier-badge'),
    tierProgress: document.getElementById('tier-progress-fill'),
    tierProgressLabel: document.getElementById('tier-progress-label'),
    feverFill: document.getElementById('fever-fill'),
    feverLabel: document.getElementById('fever-label'),
    feverBox: document.getElementById('fever-box'),
    drawer: document.getElementById('shop-drawer'),
    drawerTitle: document.getElementById('drawer-title'),
    closeDrawerBtn: document.getElementById('btn-close-drawer'),
    shopList: document.getElementById('shop-list'),
    dockButtons: Array.from(document.querySelectorAll('.dock-btn')),
    badges: {
      turtles: document.querySelector('[data-badge="turtles"]'),
      turtleUpgrades: document.querySelector('[data-badge="turtleUpgrades"]'),
      upgrades: document.querySelector('[data-badge="upgrades"]'),
      molt: document.querySelector('[data-badge="molt"]'),
    },
    muteBtn: document.getElementById('btn-mute'),
    resetBtn: document.getElementById('btn-reset'),
    toast: document.getElementById('toast-banner'),
    rotateOverlay: document.getElementById('rotate-overlay'),
    dismissRotateBtn: document.getElementById('btn-dismiss-rotate'),
  };

  // Start closed so the full-screen pond is unobstructed immediately
  let openTab = null;

  function setOpenTab(nextTab) {
    openTab = nextTab;
    const isOpen = openTab !== null;
    els.drawer.hidden = !isOpen;
    if (isOpen) {
      els.drawerTitle.textContent = TAB_TITLES[openTab] || '';
    }
    els.dockButtons.forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === openTab);
    });
    callbacks.onTabChange();
  }

  els.dockButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab || 'turtles';
      setOpenTab(openTab === tab ? null : tab);
    });
  });

  if (els.closeDrawerBtn) {
    els.closeDrawerBtn.addEventListener('click', () => setOpenTab(null));
  }

  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && openTab !== null) {
      setOpenTab(null);
    } else if (ev.key === 'Tab') {
      ev.preventDefault();
      if (openTab === null) {
        setOpenTab(TAB_ORDER[0]);
      } else {
        const idx = TAB_ORDER.indexOf(openTab);
        const nextIdx = (idx + 1) % TAB_ORDER.length;
        setOpenTab(TAB_ORDER[nextIdx]);
      }
    }
  });

  els.muteBtn.addEventListener('click', () => callbacks.onToggleMute());
  if (els.resetBtn) {
    els.resetBtn.addEventListener('click', () => callbacks.onResetClick());
  }
  if (els.dismissRotateBtn && els.rotateOverlay) {
    els.dismissRotateBtn.addEventListener('click', () => {
      els.rotateOverlay.classList.add('dismissed');
    });
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('visible');
    window.setTimeout(() => {
      els.toast.classList.remove('visible');
    }, 4200);
  }

  function updateBadges(sim) {
    const canBuyTurtle = TURTLE_SPECIES.some((spec) => {
      const count = sim.turtleCounts[spec.id] || 0;
      return count < spec.maxCount && sim.pearls >= getTurtleCost(spec.id, count);
    });
    const canBuyTurtleUpgrade = TURTLE_UPGRADES.some((upg) => {
      const lvl = sim.turtleUpgrades[upg.id] || 0;
      return lvl < upg.maxLevel && sim.pearls >= getTurtleUpgradeCost(upg.id, lvl);
    });
    const canBuyUpgrade = UPGRADES.some((upg) => {
      const lvl = sim.upgrades[upg.id] || 0;
      return lvl < upg.maxLevel && sim.pearls >= getUpgradeCost(upg.id, lvl);
    });
    const canMoltOrPerk =
      calculateMoltReward(sim.runPearls) > 0 ||
      MOLT_PERKS.some((perk) => {
        const lvl = sim.moltPerks[perk.id] || 0;
        return lvl < perk.maxLevel && sim.ancientScales >= getMoltPerkCost(perk.id, lvl);
      });

    els.badges.turtles?.classList.toggle('visible', canBuyTurtle);
    els.badges.turtleUpgrades?.classList.toggle('visible', canBuyTurtleUpgrade);
    els.badges.upgrades?.classList.toggle('visible', canBuyUpgrade);
    els.badges.molt?.classList.toggle('visible', canMoltOrPerk);
  }

  function renderShop(sim) {
    if (openTab === null) return;
    els.shopList.innerHTML = '';

    if (openTab === 'turtles') {
      for (const spec of TURTLE_SPECIES) {
        const count = sim.turtleCounts[spec.id] || 0;
        const isMax = count >= spec.maxCount;
        const cost = getTurtleCost(spec.id, count);
        const canBuy = !isMax && sim.pearls >= cost;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `shop-card ${canBuy ? 'affordable' : ''} ${isMax ? 'maxed' : ''}`;
        btn.disabled = !canBuy;
        btn.innerHTML = `
          <div class="card-top">
            <span class="dot" style="background:${spec.shellPrimary}"></span>
            <div class="card-title-wrap">
              <div class="card-name">${spec.name} <span class="card-role">${spec.role}</span></div>
              <div class="card-desc">${spec.desc}</div>
            </div>
            <div class="card-count">${count}/${spec.maxCount}</div>
          </div>
          <div class="card-bottom">
            <span class="card-cost">${isMax ? 'MAX' : `真珠 ${formatNumber(cost)}`}</span>
            <span class="card-meta">倍率 ${formatMultiplier(spec.gemMultiplier)}</span>
          </div>
        `;
        btn.addEventListener('click', () => callbacks.onBuyTurtle(spec.id));
        els.shopList.appendChild(btn);
      }
      return;
    }

    if (openTab === 'turtleUpgrades') {
      for (const upg of TURTLE_UPGRADES) {
        const level = sim.turtleUpgrades[upg.id] || 0;
        const isMax = level >= upg.maxLevel;
        const cost = getTurtleUpgradeCost(upg.id, level);
        const canBuy = !isMax && sim.pearls >= cost;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `shop-card ${canBuy ? 'affordable' : ''} ${isMax ? 'maxed' : ''}`;
        btn.disabled = !canBuy;
        btn.innerHTML = `
          <div class="card-top">
            <div class="card-title-wrap">
              <div class="card-name">${upg.name}</div>
              <div class="card-desc">${upg.desc}</div>
            </div>
            <div class="card-count">Lv.${level}/${upg.maxLevel}</div>
          </div>
          <div class="card-bottom">
            <span class="card-cost">${isMax ? 'MAX' : `真珠 ${formatNumber(cost)}`}</span>
          </div>
        `;
        btn.addEventListener('click', () => callbacks.onBuyTurtleUpgrade(upg.id));
        els.shopList.appendChild(btn);
      }
      return;
    }

    if (openTab === 'upgrades') {
      for (const upg of UPGRADES) {
        const level = sim.upgrades[upg.id] || 0;
        const isMax = level >= upg.maxLevel;
        const cost = getUpgradeCost(upg.id, level);
        const canBuy = !isMax && sim.pearls >= cost;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `shop-card ${canBuy ? 'affordable' : ''} ${isMax ? 'maxed' : ''}`;
        btn.disabled = !canBuy;
        btn.innerHTML = `
          <div class="card-top">
            <div class="card-title-wrap">
              <div class="card-name">${upg.name}</div>
              <div class="card-desc">${upg.desc}</div>
            </div>
            <div class="card-count">Lv.${level}/${upg.maxLevel}</div>
          </div>
          <div class="card-bottom">
            <span class="card-cost">${isMax ? 'MAX' : `真珠 ${formatNumber(cost)}`}</span>
          </div>
        `;
        btn.addEventListener('click', () => callbacks.onBuyUpgrade(upg.id));
        els.shopList.appendChild(btn);
      }
      return;
    }

    const reward = calculateMoltReward(sim.runPearls);
    const header = document.createElement('div');
    header.className = 'molt-summary';
    header.innerHTML = `
      <div class="molt-headline">甲羅脱皮（転生）</div>
      <p class="molt-desc">今回の進行をリセットし、永続倍率（1枚+15%）の<strong>古鱗</strong>を獲得します。</p>
      <div class="molt-stats">
        <span>現在の古鱗: <strong>${formatInteger(sim.ancientScales)}枚</strong>（${formatMultiplier(getGlobalScaleMultiplier(sim.ancientScales))}）</span>
        <span>今回獲得見込み: <strong>+${formatInteger(reward)}枚</strong></span>
      </div>
      <button type="button" id="inner-molt-trigger" class="molt-action-btn ${reward > 0 ? 'ready' : ''}" ${reward > 0 ? '' : 'disabled'}>
        ${reward > 0 ? `甲羅脱皮して古鱗 +${formatInteger(reward)} を獲得！` : `累計真珠 ${formatNumber(MOLT_THRESHOLD)} で解放（現在 ${formatNumber(sim.runPearls)}）`}
      </button>
    `;
    els.shopList.appendChild(header);
    const trigger = header.querySelector('#inner-molt-trigger');
    if (trigger) {
      trigger.addEventListener('click', () => callbacks.onMoltClick());
    }

    for (const perk of MOLT_PERKS) {
      const level = sim.moltPerks[perk.id] || 0;
      const isMax = level >= perk.maxLevel;
      const cost = getMoltPerkCost(perk.id, level);
      const canBuy = !isMax && sim.ancientScales >= cost;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `shop-card ${canBuy ? 'affordable' : ''} ${isMax ? 'maxed' : ''}`;
      btn.disabled = !canBuy;
      btn.innerHTML = `
        <div class="card-top">
          <div class="card-title-wrap">
            <div class="card-name">${perk.name}</div>
            <div class="card-desc">${perk.desc}</div>
          </div>
          <div class="card-count">Lv.${level}/${perk.maxLevel}</div>
        </div>
        <div class="card-bottom">
          <span class="card-cost">${isMax ? 'MAX' : `古鱗 ${formatInteger(cost)}枚`}</span>
        </div>
      `;
      btn.addEventListener('click', () => callbacks.onBuyMoltPerk(perk.id));
      els.shopList.appendChild(btn);
    }
  }

  function update(sim, forceShopRebuild = false) {
    els.pearls.textContent = formatNumber(sim.pearls);
    els.rate.textContent = `${formatNumber(getRollingPearlsPerSec(sim))}/秒`;
    els.scales.textContent = `${formatInteger(sim.ancientScales)}枚`;
    els.combo.textContent = sim.combo > 1 ? `${sim.combo} CHAIN` : '—';

    const tier = getPondTier(sim.lifetimePearls);
    const nextTier = getNextPondTier(sim.lifetimePearls);
    els.tierBadge.textContent = tier.name;
    els.tierBadge.style.borderColor = tier.accent;

    if (nextTier) {
      const span = Math.max(1, nextTier.minLifetimePearls - tier.minLifetimePearls);
      const pct = Math.min(100, Math.max(0, ((sim.lifetimePearls - tier.minLifetimePearls) / span) * 100));
      els.tierProgress.style.width = `${pct.toFixed(1)}%`;
      els.tierProgressLabel.textContent = `次「${nextTier.name}」まで ${formatNumber(Math.max(0, nextTier.minLifetimePearls - sim.lifetimePearls))}`;
    } else {
      els.tierProgress.style.width = '100%';
      els.tierProgressLabel.textContent = '最終進化「銀河の泉」到達！';
    }

    const isFever = sim.feverRemaining > 0;
    els.feverBox.classList.toggle('fever-active', isFever);
    if (isFever) {
      els.feverFill.style.width = '100%';
      els.feverLabel.textContent = `甲羅フィーバー ${formatMultiplier(getFeverMultiplier(sim))} 残り ${sim.feverRemaining.toFixed(1)}秒！`;
    } else {
      els.feverFill.style.width = `${Math.min(100, sim.feverCharge).toFixed(1)}%`;
      els.feverLabel.textContent = `甲羅フィーバー ${Math.floor(sim.feverCharge)}%`;
    }

    els.muteBtn.textContent = sim.muted ? '音OFF' : '音ON';
    updateBadges(sim);

    if (forceShopRebuild && openTab !== null) {
      renderShop(sim);
    }
  }

  return {
    update,
    renderShop,
    showToast,
    isDrawerOpen: () => openTab !== null,
    closeDrawer: () => setOpenTab(null),
  };
}
