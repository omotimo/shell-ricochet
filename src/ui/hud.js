import {
  MOLT_PERKS,
  MOLT_THRESHOLD,
  STAGES,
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

const TAB_TITLES = {
  turtles: '亀を呼ぶ',
  turtleUpgrades: '亀を強化',
  upgrades: '池・ステージ',
  molt: '甲羅脱皮（転生）',
};

export function createHud(callbacks) {
  const els = {
    pearls: document.getElementById('stat-pearls'),
    scales: document.getElementById('stat-scales'),
    scalesPill: document.getElementById('stat-scales-pill'),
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
    dock: document.getElementById('icon-dock'),
    dockPeekBtn: document.getElementById('dock-peek-btn'),
    dockButtons: Array.from(document.querySelectorAll('.dock-btn')),
    moltDockBtn: document.querySelector('.dock-btn[data-tab="molt"]'),
    badges: {
      turtles: document.querySelector('[data-badge="turtles"]'),
      turtleUpgrades: document.querySelector('[data-badge="turtleUpgrades"]'),
      upgrades: document.querySelector('[data-badge="upgrades"]'),
      molt: document.querySelector('[data-badge="molt"]'),
    },
    muteBtn: document.getElementById('btn-mute'),
    toast: document.getElementById('toast-banner'),
    hintPill: document.getElementById('hint-pill'),
  };

  let openTab = null;
  let lastShopKey = '';
  let toastTimeoutId = 0;
  let dockManuallyShown = false;
  let lastAnyAffordable = false;
  let lastMoltUnlocked = false;

  function syncDockVisibility() {
    const showDock = lastAnyAffordable || openTab !== null || dockManuallyShown;
    els.dock?.classList.toggle('dock-hidden', !showDock);
    if (els.dockPeekBtn) {
      els.dockPeekBtn.hidden = showDock;
    }
  }

  function setOpenTab(nextTab) {
    openTab = nextTab;
    lastShopKey = '';
    const isOpen = openTab !== null;
    els.drawer.hidden = !isOpen;
    if (isOpen) {
      els.drawerTitle.textContent = TAB_TITLES[openTab] || '';
      dismissHint();
    }
    els.dockButtons.forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === openTab);
    });
    syncDockVisibility();
    callbacks.onTabChange();
  }

  els.dockButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab || 'turtles';
      setOpenTab(openTab === tab ? null : tab);
    });
  });

  if (els.dockPeekBtn) {
    els.dockPeekBtn.addEventListener('click', () => {
      dockManuallyShown = true;
      syncDockVisibility();
    });
  }

  if (els.closeDrawerBtn) {
    els.closeDrawerBtn.addEventListener('click', () => {
      dockManuallyShown = false;
      setOpenTab(null);
    });
  }

  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && (openTab !== null || dockManuallyShown)) {
      dockManuallyShown = false;
      setOpenTab(null);
    } else if (ev.key === 'Tab') {
      ev.preventDefault();
      const order = lastMoltUnlocked
        ? ['turtles', 'turtleUpgrades', 'upgrades', 'molt']
        : ['turtles', 'turtleUpgrades', 'upgrades'];
      if (openTab === null) {
        setOpenTab(order[0]);
      } else {
        const idx = order.indexOf(openTab);
        const nextIdx = (idx + 1) % order.length;
        setOpenTab(order[nextIdx]);
      }
    }
  });

  els.muteBtn.addEventListener('click', () => callbacks.onToggleMute());

  function dismissHint() {
    if (els.hintPill && !els.hintPill.classList.contains('hidden')) {
      els.hintPill.classList.add('hidden');
    }
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('visible');
    if (toastTimeoutId) window.clearTimeout(toastTimeoutId);
    toastTimeoutId = window.setTimeout(() => {
      els.toast.classList.remove('visible');
    }, 4200);
  }

  function isMoltUnlocked(sim) {
    return sim.ancientScales > 0 || sim.totalMolts > 0 || calculateMoltReward(sim.runPearls) > 0;
  }

  function computeShopKey(sim) {
    if (openTab === null) return '';
    if (openTab === 'turtles') {
      return `t:${TURTLE_SPECIES.map((s) => {
        const c = sim.turtleCounts[s.id] || 0;
        const ok = c < s.maxCount && sim.pearls >= getTurtleCost(s.id, c) ? 1 : 0;
        return `${c}_${ok}`;
      }).join(',')}`;
    }
    if (openTab === 'turtleUpgrades') {
      return `tu:${TURTLE_UPGRADES.map((u) => {
        const l = sim.turtleUpgrades[u.id] || 0;
        const ok = l < u.maxLevel && sim.pearls >= getTurtleUpgradeCost(u.id, l) ? 1 : 0;
        return `${l}_${ok}`;
      }).join(',')}`;
    }
    if (openTab === 'upgrades') {
      const stageKey = sim.stageId || 'garden';
      const moltFlag = isMoltUnlocked(sim) ? 1 : 0;
      return `u:${stageKey}:${moltFlag}:${UPGRADES.map((u) => {
        const l = sim.upgrades[u.id] || 0;
        const ok = l < u.maxLevel && sim.pearls >= getUpgradeCost(u.id, l) ? 1 : 0;
        return `${l}_${ok}`;
      }).join(',')}`;
    }
    const reward = calculateMoltReward(sim.runPearls);
    const perksKey = MOLT_PERKS.map((p) => {
      const l = sim.moltPerks[p.id] || 0;
      const ok = l < p.maxLevel && sim.ancientScales >= getMoltPerkCost(p.id, l) ? 1 : 0;
      return `${l}_${ok}`;
    }).join(',');
    return `m:${reward}:${sim.ancientScales}:${perksKey}`;
  }

  function updateBadges(sim) {
    const moltUnlocked = isMoltUnlocked(sim);
    lastMoltUnlocked = moltUnlocked;
    if (els.scalesPill) els.scalesPill.hidden = !moltUnlocked;
    if (els.moltDockBtn) els.moltDockBtn.hidden = !moltUnlocked;
    if (!moltUnlocked && openTab === 'molt') {
      setOpenTab(null);
    }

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
      moltUnlocked &&
      (calculateMoltReward(sim.runPearls) > 0 ||
        MOLT_PERKS.some((perk) => {
          const lvl = sim.moltPerks[perk.id] || 0;
          return lvl < perk.maxLevel && sim.ancientScales >= getMoltPerkCost(perk.id, lvl);
        }));

    const flags = {
      turtles: canBuyTurtle,
      turtleUpgrades: canBuyTurtleUpgrade,
      upgrades: canBuyUpgrade,
      molt: canMoltOrPerk,
    };

    for (const [tab, active] of Object.entries(flags)) {
      els.badges[tab]?.classList.toggle('visible', active);
    }
    for (const btn of els.dockButtons) {
      const tab = btn.dataset.tab;
      btn.classList.toggle('has-affordable', Boolean(flags[tab]));
    }

    lastAnyAffordable = canBuyTurtle || canBuyTurtleUpgrade || canBuyUpgrade || canMoltOrPerk;
    syncDockVisibility();
  }

  function appendResetFooter() {
    const resetFooter = document.createElement('div');
    resetFooter.className = 'reset-footer';
    resetFooter.innerHTML = `<button type="button" class="reset-danger-btn">セーブデータ初期化</button>`;
    resetFooter.querySelector('.reset-danger-btn')?.addEventListener('click', () => callbacks.onResetClick());
    els.shopList.appendChild(resetFooter);
  }

  function renderShop(sim) {
    if (openTab === null) return;
    lastShopKey = computeShopKey(sim);
    const prevScroll = els.shopList.scrollTop;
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
      els.shopList.scrollTop = prevScroll;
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
      els.shopList.scrollTop = prevScroll;
      return;
    }

    if (openTab === 'upgrades') {
      const stageBox = document.createElement('div');
      stageBox.className = 'stage-picker-box';
      const currentStage = STAGES.find((s) => s.id === sim.stageId) || STAGES[0];
      stageBox.innerHTML = `
        <div class="stage-picker-header">
          <span class="stage-picker-title">ステージ切替</span>
          <span class="stage-picker-desc">${currentStage.desc}</span>
        </div>
        <div class="stage-picker-grid"></div>
      `;
      const grid = stageBox.querySelector('.stage-picker-grid');
      for (const st of STAGES) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `stage-chip ${st.id === currentStage.id ? 'active' : ''}`;
        chip.textContent = st.shortName;
        chip.addEventListener('click', () => callbacks.onSelectStage(st.id));
        grid.appendChild(chip);
      }
      els.shopList.appendChild(stageBox);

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
      if (!isMoltUnlocked(sim)) {
        appendResetFooter();
      }
      els.shopList.scrollTop = prevScroll;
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

    appendResetFooter();
    els.shopList.scrollTop = prevScroll;
  }

  function update(sim, forceShopRebuild = false) {
    els.pearls.textContent = formatNumber(sim.pearls);
    els.scales.textContent = `${formatInteger(sim.ancientScales)}枚`;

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

    if (openTab !== null) {
      const nextKey = computeShopKey(sim);
      if (forceShopRebuild || nextKey !== lastShopKey) {
        renderShop(sim);
      }
    }
  }

  return {
    update,
    renderShop,
    showToast,
    dismissHint,
    isDrawerOpen: () => openTab !== null,
    closeDrawer: () => {
      dockManuallyShown = false;
      setOpenTab(null);
    },
    hideDockIfIdle: () => {
      if (dockManuallyShown && openTab === null) {
        dockManuallyShown = false;
        syncDockVisibility();
      }
    },
  };
}
