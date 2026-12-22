import { MOLT_PERKS, MOLT_THRESHOLD, TURTLE_SPECIES, UPGRADES } from '../data/gameConfig.js';
import {
  calculateMoltReward,
  getFeverMultiplier,
  getGlobalScaleMultiplier,
  getMoltPerkCost,
  getNextPondTier,
  getPondTier,
  getTurtleCost,
  getUpgradeCost,
} from '../engine/economy.js';
import { formatInteger, formatMultiplier, formatNumber } from '../engine/format.js';
import { getRollingPearlsPerSec } from '../engine/simulation.js';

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
    shopList: document.getElementById('shop-list'),
    tabButtons: Array.from(document.querySelectorAll('.tab-btn')),
    muteBtn: document.getElementById('btn-mute'),
    moltBtn: document.getElementById('btn-molt'),
    resetBtn: document.getElementById('btn-reset'),
    toast: document.getElementById('toast-banner'),
  };

  let activeTab = 'turtles';

  els.tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab || 'turtles';
      els.tabButtons.forEach((b) => b.classList.toggle('active', b === btn));
      callbacks.onTabChange();
    });
  });

  els.muteBtn.addEventListener('click', () => callbacks.onToggleMute());
  els.moltBtn.addEventListener('click', () => callbacks.onMoltClick());
  if (els.resetBtn) {
    els.resetBtn.addEventListener('click', () => callbacks.onResetClick());
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('visible');
    window.setTimeout(() => {
      els.toast.classList.remove('visible');
    }, 4500);
  }

  function renderShop(sim) {
    els.shopList.innerHTML = '';

    if (activeTab === 'turtles') {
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

    if (activeTab === 'upgrades') {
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

    // Molt / Prestige tab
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
      els.tierProgressLabel.textContent = `次の進化「${nextTier.name}」まで ${formatNumber(Math.max(0, nextTier.minLifetimePearls - sim.lifetimePearls))}`;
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

    const moltReward = calculateMoltReward(sim.runPearls);
    els.moltBtn.classList.toggle('ready', moltReward > 0);
    els.moltBtn.textContent = moltReward > 0 ? `脱皮 +${formatInteger(moltReward)}` : '脱皮';
    els.muteBtn.textContent = sim.muted ? '音OFF' : '音ON';

    if (forceShopRebuild) {
      renderShop(sim);
    }
  }

  return {
    update,
    renderShop,
    showToast,
  };
}
