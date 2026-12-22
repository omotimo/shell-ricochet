export const ARENA_WIDTH = 1440;
export const ARENA_HEIGHT = 960;
export const SAVE_VERSION = 1;
export const SAVE_STORAGE_KEY = 'shell_ricochet_save_v1';
export const MOLT_THRESHOLD = 500_000;
export const MAX_OFFLINE_SECONDS = 8 * 3600;

export const TURTLE_SPECIES = [
  {
    id: 'dasher',
    name: 'ミドリガメ',
    role: '高速リコシェ',
    desc: '素早く跳ね回り、甲羅共鳴の起点を作る',
    baseCost: 120,
    costGrowth: 2.2,
    radius: 19,
    baseSpeed: 260,
    gemMultiplier: 1.0,
    shellPrimary: '#5ee8a7',
    shellSecondary: '#16875c',
    skinColor: '#c9fce0',
    glowColor: '#86efac',
    maxCount: 10,
  },
  {
    id: 'crusher',
    name: 'ワニガメ',
    role: '衝撃波クラッシャー',
    desc: '宝石に当たるたびに周囲を巻き込む衝撃波を発生',
    baseCost: 1_800,
    costGrowth: 2.45,
    radius: 23,
    baseSpeed: 185,
    gemMultiplier: 2.2,
    shockwaveRadius: 68,
    shellPrimary: '#ffb347',
    shellSecondary: '#c2591a',
    skinColor: '#fff1b8',
    glowColor: '#fcd34d',
    maxCount: 8,
  },
  {
    id: 'magnet',
    name: 'ウミガメ',
    role: '真珠マグネット',
    desc: '泳ぎながら周囲の宝石を引き寄せて密集させる',
    baseCost: 20_000,
    costGrowth: 2.55,
    radius: 21,
    baseSpeed: 215,
    gemMultiplier: 4.0,
    magnetRadius: 170,
    shellPrimary: '#67d4ff',
    shellSecondary: '#1a75a8',
    skinColor: '#d9f4ff',
    glowColor: '#93e5ff',
    maxCount: 6,
  },
  {
    id: 'splitter',
    name: 'ホシガメ',
    role: '星甲羅スプリッター',
    desc: '甲羅共鳴のたびに追尾する星甲羅を3発放つ',
    baseCost: 220_000,
    costGrowth: 2.65,
    radius: 20,
    baseSpeed: 260,
    gemMultiplier: 7.5,
    splitShards: 3,
    shellPrimary: '#ff8cc6',
    shellSecondary: '#c23a7c',
    skinColor: '#ffe0f0',
    glowColor: '#fbcfe8',
    maxCount: 6,
  },
  {
    id: 'genbu',
    name: '玄武',
    role: '霊亀ブースト',
    desc: '光の軌跡を残し、触れた他の亀を加速＆高倍率化',
    baseCost: 3_000_000,
    costGrowth: 2.8,
    radius: 25,
    baseSpeed: 205,
    gemMultiplier: 15.0,
    auraRadius: 130,
    shellPrimary: '#cfa3ff',
    shellSecondary: '#6d35b8',
    skinColor: '#fff7c2',
    glowColor: '#f0abfc',
    maxCount: 4,
  },
];

export const TURTLE_UPGRADES = [
  {
    id: 'turtleSpeed',
    name: '泳速トレーニング',
    desc: 'すべての亀の移動速度が +8% 上昇',
    baseCost: 60,
    costGrowth: 2.35,
    maxLevel: 25,
  },
  {
    id: 'turtleValue',
    name: '甲羅の輝き',
    desc: '亀が宝石を砕いた時の獲得量が +22% 上昇',
    baseCost: 90,
    costGrowth: 2.45,
    maxLevel: 40,
  },
  {
    id: 'turtleSize',
    name: '甲羅サイズ拡大',
    desc: 'すべての亀の大きさが +5% 拡大し、宝石回収・共鳴しやすくなる',
    baseCost: 150,
    costGrowth: 2.55,
    maxLevel: 12,
  },
  {
    id: 'turtleHyper',
    name: 'スピン持続強化',
    desc: '甲羅共鳴後のハイパースピン持続時間が +0.4秒 延長',
    baseCost: 200,
    costGrowth: 2.6,
    maxLevel: 20,
  },
];

export const UPGRADES = [
  {
    id: 'gemValue',
    name: '真珠の純度',
    desc: 'すべての宝石の基本価値が x1.30 倍になる',
    baseCost: 110,
    costGrowth: 2.85,
    maxLevel: 50,
  },
  {
    id: 'pulseForce',
    name: '波紋＆スリング強化',
    desc: 'タップ波紋の吸引範囲・威力とドラッグ弾きの倍率が強化',
    baseCost: 140,
    costGrowth: 2.65,
    maxLevel: 30,
  },
  {
    id: 'resonancePower',
    name: '甲羅共鳴増幅',
    desc: '共鳴リングの範囲と共鳴コンボ倍率が +18% 上昇',
    baseCost: 280,
    costGrowth: 2.8,
    maxLevel: 35,
  },
  {
    id: 'gemDensity',
    name: '蓮池の豊穣',
    desc: '宝石の最大数・湧き速度・黄金蓮（3倍）の出現率が上昇',
    baseCost: 380,
    costGrowth: 2.75,
    maxLevel: 25,
  },
  {
    id: 'autoPulse',
    name: '自動波紋装置',
    desc: '放置中でも自動で波紋パルスを放ち、共鳴連鎖を維持する',
    baseCost: 3_500,
    costGrowth: 3.1,
    maxLevel: 15,
  },
];

export const MOLT_PERKS = [
  {
    id: 'moltSpeed',
    name: '古鱗の流線甲羅',
    desc: 'すべての亀の基本速度 +15%（永続）',
    cost: 2,
    maxLevel: 5,
  },
  {
    id: 'moltFever',
    name: '永遠のフィーバー',
    desc: '甲羅フィーバー時間 +2秒 & 倍率 +0.5x（永続）',
    cost: 3,
    maxLevel: 5,
  },
  {
    id: 'moltHeadstart',
    name: '転生の群れ',
    desc: '脱皮直後からミドリガメを追加で+1匹所持（永続）',
    cost: 4,
    maxLevel: 4,
  },
];

export const POND_TIERS = [
  {
    id: 'garden',
    name: '小さな庭池',
    minLifetimePearls: 0,
    bgTop: '#248f8b',
    bgBottom: '#166670',
    rippleColor: 'rgba(186, 255, 240, 0.42)',
    accent: '#5ee8a7',
  },
  {
    id: 'lotus',
    name: '蓮の秘境',
    minLifetimePearls: 50_000,
    bgTop: '#3e73a8',
    bgBottom: '#5e569c',
    rippleColor: 'rgba(255, 198, 228, 0.45)',
    accent: '#ff8cc6',
  },
  {
    id: 'coral',
    name: '珊瑚の蒼海',
    minLifetimePearls: 1_500_000,
    bgTop: '#1f8ac4',
    bgBottom: '#1d629c',
    rippleColor: 'rgba(186, 238, 255, 0.48)',
    accent: '#67d4ff',
  },
  {
    id: 'galaxy',
    name: '銀河の泉',
    minLifetimePearls: 60_000_000,
    bgTop: '#4c3291',
    bgBottom: '#7842a8',
    rippleColor: 'rgba(255, 236, 153, 0.5)',
    accent: '#fde047',
  },
];

export const FEVER_CONFIG = {
  baseDurationSec: 10,
  baseMultiplier: 4,
  chargePerGem: 2.0,
  chargePerResonance: 8.5,
  chargePerPulse: 1.4,
  chargePerFlick: 3.5,
  decayPerSec: 1.1,
  decayGraceSec: 2.8,
};

export const SLINGSHOT_CONFIG = {
  lockRadius: 220,
  minDrag: 18,
  maxDrag: 170,
  speedBoostMin: 1.65,
  speedBoostMax: 2.75,
  flickDurationSec: 2.4,
  flickValueMult: 1.85,
  perfectResonanceMult: 2.2,
};

export const BOSS_LOTUS_CONFIG = {
  firstSpawnSec: 16,
  spawnIntervalSec: 30,
  durationSec: 15,
  baseHp: 14,
  radius: 44,
  rewardMultiplier: 26,
  feverChargeOnBreak: 38,
  bonusGemsOnBreak: 8,
};

export const STAGES = [
  {
    id: 'garden',
    name: 'ひらけた庭池',
    shortName: '庭池',
    desc: '障害物なしの広々ステージ。のびのび連鎖！',
  },
  {
    id: 'lotus_bumpers',
    name: '蓮バンパー',
    shortName: '蓮バンパー',
    desc: '中央のピンクの蓮クッションで亀が弾んで加速！',
  },
  {
    id: 'twin_islands',
    name: 'ふたご島',
    shortName: 'ふたご島',
    desc: '2つの小島の間を亀が行き交い、甲羅共鳴が起きやすい！',
  },
  {
    id: 'star_pinball',
    name: '星ピンボール',
    shortName: '星ピンボール',
    desc: '4つの星バンパーでピンボールみたいに跳ね回る！',
  },
];

export const ACHIEVEMENTS = [
  {
    id: 'first_resonance',
    title: '初共鳴！',
    desc: '亀同士をぶつけて甲羅共鳴を発動',
    rewardPearls: 60,
  },
  {
    id: 'combo_15',
    title: '連鎖の達人',
    desc: '15コンボを達成',
    rewardPearls: 180,
  },
  {
    id: 'first_fever',
    title: '黄金の狂騒',
    desc: '甲羅フィーバーに初突入',
    rewardPearls: 300,
  },
  {
    id: 'boss_break_1',
    title: '巨大蓮ブレイク',
    desc: '黄金の巨大蓮を1回撃破',
    rewardPearls: 500,
  },
  {
    id: 'turtles_5',
    title: '亀の大群',
    desc: '池に亀を合計5匹以上配置',
    rewardPearls: 800,
  },
  {
    id: 'tier_lotus',
    title: '蓮の秘境へ',
    desc: '池を「蓮の秘境」へ進化',
    rewardPearls: 5_000,
  },
];
