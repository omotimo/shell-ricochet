# SHELL RICOCHET

[![CI](https://github.com/omotimo/shell-ricochet/actions/workflows/ci.yml/badge.svg)](https://github.com/omotimo/shell-ricochet/actions/workflows/ci.yml)
[![Play Live](https://img.shields.io/badge/Play%20Live-GitHub%20Pages-2ea44f)](https://omotimo.github.io/shell-ricochet/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-38bdf8)
![HTML5 Canvas](https://img.shields.io/badge/HTML5-Canvas%20%2B%20Web%20Audio-f59e0b)

外部ライブラリ **ゼロ依存（Pure ES Modules / HTML5 Canvas / Web Audio API）** で開発した、モバイルファーストの 2D リコシェ型インクリメンタルゲームです。  
**純粋なシミュレーション層（`src/engine/`）** と描画・音声・UI を分離した設計により、Node.js 標準テストランナーでの高速な自動検証・高密度ストレステストを実現しています。

🎮 **今すぐ遊ぶ**: https://omotimo.github.io/shell-ricochet/

---

## 主な技術的ハイライトと定量成果

| 領域 | 実装内容 | 結果 |
|---|---|---|
| **ゼロ依存 & 軽量ビルド** | 外部パッケージを使わず ES Modules + 自前ビルドスクリプト（コンテンツハッシュによる自動キャッシュバスト）で構成 | **`142.8 KiB` / 500 KiB 予算** |
| **モバイル発熱・描画最適化** | オフスクリーン **スプライトキャッシュ描画**、`backdrop-filter` 廃止、60fps 上限 & 1.5x DPR キャップ、タッチ座標補正 | スマホ実機でも滑らかな **60fps 駆動** |
| **テスタブルな設計** | `src/engine/` を DOM 非依存の純粋ロジックとして分離し、`scripts/static-guard.mjs` でアーキテクチャ境界を自動検証 | **11/11 自動テスト通過**（高密度・2分間経済バランス含む） |
| **ゲーム体験 & 音声** | スリングショット照準・バレットタイム・ボルテックス吸引・ボス蓮、Web Audio API プロシージャル効果音（iOS マナーモード解除対応） | アセット画像・音声ファイル **0 個** でリッチな手触りを実現 |
| **公開安全性 & CI/CD** | `scripts/check-public-safety.mjs`（pre-commit フック＋CI 全追跡検査）、GitHub Actions による検証・Pages 自動デプロイ | 個人情報・秘密情報の混入を機械的にブロック |

---

## アーキテクチャ

```mermaid
flowchart LR
    subgraph Engine["Pure Simulation Layer (DOM-free)"]
        E1["src/engine/simulation.js"]
        E2["src/engine/economy.js"]
        E3["src/engine/save.js"]
        E4["src/engine/format.js"]
    end

    subgraph Runtime["Browser Runtime"]
        R1["src/render/pondRenderer.js<br/>Sprite-Cache Canvas 2D"]
        R2["src/audio/synth.js<br/>Procedural Web Audio"]
        R3["src/ui/hud.js"]
        R4["src/main.js"]
    end

    subgraph Guard["Quality & Safety Pipeline"]
        G1["scripts/static-guard.mjs"]
        G2["tests/engine.test.mjs (node:test)"]
        G3["scripts/build.mjs (dist/ + hash)"]
        G4["scripts/check-public-safety.mjs"]
    end

    R4 --> E1
    E1 --> E2
    E1 --> E3
    E1 --> R1
    E1 --> R2
    E1 --> R3
    G1 -.-> Engine
    G2 --> Engine
    G3 --> Runtime
    G4 -.-> Guard
```

---

## クイックスタート

```bash
# ローカル開発サーバー起動
npm run dev

# 静的境界ガード + 自動テスト + 本番ビルド (dist/)
npm run verify:all

# 公開安全性スキャン（pre-commit / CI 同等）
npm run safety
```

---

## ディレクトリ構成

```text
shell-ricochet/
├── .github/workflows/
│   ├── ci.yml                  # 公開安全チェック・境界ガード・テスト・ビルド CI
│   ├── github-pages.yml        # GitHub Pages への自動ビルド＆デプロイ
│   └── deploy-pages.yml        # Cloudflare Pages デプロイ定義
├── src/
│   ├── data/gameConfig.js      # ゲームバランス・ステージ・種族定義
│   ├── engine/                 # DOM 非依存の純粋ロジック層
│   ├── render/pondRenderer.js  # スプライトキャッシュ Canvas 2D レンダラ
│   ├── audio/synth.js          # Web Audio API プロシージャル効果音
│   ├── ui/hud.js               # 2列コンパクトショップ / HUD
│   └── main.js                 # エントリーポイント & 入力制御
├── scripts/
│   ├── static-guard.mjs        # アーキテクチャ境界 & 予算ガード
│   ├── build.mjs               # dist/ ビルド & コンテンツハッシュ付与
│   ├── dev-server.mjs          # ゼロ依存ローカル開発サーバー
│   └── check-public-safety.mjs # 公開安全スキャナー (pre-commit / CI)
├── tests/engine.test.mjs       # 単体・高密度ストレス・経済バランス検証 (11 tests)
├── index.html / style.css      # レスポンシブ & タッチ最適化 UI
└── package.json                # ゼロ依存スクリプト定義
```

---

## ライセンス

[MIT License](LICENSE) — Copyright (c) 2026 omotimo
