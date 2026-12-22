# STATE — SHELL RICOCHET

Last Updated: 2026-12-22

## Current Phase
- **Phase 0 / MVP Bootstrapped**: リポジトリ基盤、静的ガード、単体テスト、ゼロ依存ビルド、および遊べる初期版 MVP（甲羅リコシェ＋甲羅共鳴＋フィーバー＋4段階進化＋甲羅脱皮転生＋Web Audio シンセ）を構築完了。

## Completed
- [x] 新規リポジトリ構成・`AGENTS.md`・`docs/GAME_DESIGN.md`・`docs/OPERATING_PLAYBOOK.md`・`docs/TASK_LEDGER.md`
- [x] 純粋エンジン層（`src/engine/`）＋マスターデータ（`src/data/gameConfig.js`）
- [x] Canvas 2D 描画（`src/render/pondRenderer.js`）＋ Web Audio 効果音（`src/audio/synth.js`）＋ UI（`src/ui/hud.js`）
- [x] `scripts/static-guard.mjs`, `scripts/build.mjs`, `scripts/dev-server.mjs`, `scripts/check-pr-budget.mjs`
- [x] `tests/engine.test.mjs` および GitHub Actions CI / Cloudflare Pages デプロイ定義

## Active / Next Priorities (for AGY)
- [ ] **P1: 演出＆ドーパミン強化** — ボス宝石（大真珠・黄金の鯉イベント）、実績（Achievements）ポップアップ、コンボ数に応じた背景・水面の動的演出強化
- [ ] **P2: ブラウザ E2E 自動検証** — Playwright 等による PC/スマホ画面スモークテスト追加
- [ ] **P3: Cloudflare Pages 公開接続** — Cloudflare Pages プロジェクト作成と GitHub Secrets 設定

## Next Human Action
1. ターミナルで GitHub リポジトリ（`omotimo/shell-ricochet`）作成と初回プッシュを実行する。
2. ローカルで `npm run dev` を開き、`http://localhost:5173` で手触りを確認する。
3. 追加の演出・機能拡張を AGY に依頼する場合は、提示済みの AGY プロンプトをそのまま投入する。
