# SHELL RICOCHET — Agent Guide

2D 軽量・高ドーパミン亀インクリメンタルゲーム「SHELL RICOCHET（甲羅リコシェ）」の開発リポジトリ。
ゲーム設計の正本は [docs/GAME_DESIGN.md](./docs/GAME_DESIGN.md)、現在地ボードは [docs/STATE.md](./docs/STATE.md)、運用方針は [docs/OPERATING_PLAYBOOK.md](./docs/OPERATING_PLAYBOOK.md)、タスク台帳は [docs/TASK_LEDGER.md](./docs/TASK_LEDGER.md) を参照すること。

## 記憶レス運用ルール
1. **着手前・完了時の状態同期**:
   - 作業開始前と完了時に [docs/STATE.md](./docs/STATE.md) を確認・更新すること（50 行以内を維持）。
2. **タスク台帳の維持**:
   - 未解決課題・技術的負債・次期改善案は [docs/TASK_LEDGER.md](./docs/TASK_LEDGER.md) に記帳する。

## 絶対遵守ルール
1. **ゼロ依存・超軽量 Web ファースト**:
   - ランタイムは純粋な ES Modules + Canvas 2D + Web Audio API で構成し、`dist/` 合計サイズを **500 KiB 未満**に維持する。
   - 外部 CDN 読み込み（Google Fonts や外部画像 URL 等）は禁止。オフラインでも即起動できること。
2. **Engine / Presentation の完全分離**:
   - `src/engine/` 配下は純粋な JavaScript（DOM・`window`・`document`・`localStorage`・Canvas 参照禁止）とし、`node --test` で単体検証できること。
   - 数値バランス・亀種別・アップグレード・進化段階はすべて `src/data/gameConfig.js` に集約し、ロジック内にマジックナンバーを散らさないこと。
3. **ドーパミン品質・手触り基準**:
   - クリック／タップ、宝石破壊、亀同士の「甲羅共鳴（Shell Resonance）」、フィーバー突入、アップグレード購入のすべてに視覚フィードバック（弾み・パーティクル・浮遊数値・揺れ）と Web Audio 効果音を伴わせること。
   - PC（横画面）とスマホ（縦画面・タップ領域 44px 以上）の両方で破綻なく遊べるレスポンシブ設計を維持すること。
4. **アセット・ライセンス規約**:
   - 2D 描画は Canvas 2D ベクター描画、効果音は Web Audio API シンセ生成を標準とする。
   - 外部 CC0 素材を追加する場合は、Kenney.nl など信頼できる配布元に限定し、必ず `ASSETS_LICENSE.md` にファイル名・配布元 URL・ライセンス種別を記録すること。権利不明な画像の無断取得は禁止。
5. **セーブデータ互換と数値安全**:
   - `localStorage` のセーブデータには `version` を持たせ、破損データや旧バージョンでもクラッシュせず安全に復旧できること。
   - `NaN` / `Infinity` / 負の資源量が絶対に発生しないよう `src/engine/` で防御し、テストで検証すること。

## ディレクトリ構成
- `src/data/gameConfig.js` — 亀種別・アップグレード・進化ティア・脱皮特典のマスターデータ
- `src/engine/` — 純粋ロジック層（`format.js`, `economy.js`, `save.js`, `simulation.js`）
- `src/audio/synth.js` — Web Audio API プロシージャル効果音エンジン
- `src/render/pondRenderer.js` — Canvas 2D 池・亀・共鳴リング・パーティクル描画
- `src/ui/hud.js` — HUD・ショップ・脱皮モーダル・オフライン報酬表示
- `src/main.js` — アプリ起動・ループ・イベント結線・自動セーブ
- `scripts/static-guard.mjs` — 構造・依存・ドキュメント行数・データ整合性の静的ガード
- `scripts/build.mjs` — `dist/` ビルド＆サイズ検証スクリプト
- `scripts/dev-server.mjs` — ローカル確認用ゼロ依存 HTTP サーバー
- `tests/` — `node --test` によるエンジン単体テスト

## 検証コマンド（コミット前必須）
```bash
npm run verify:all
```
上記 1 コマンドで `static-guard` → `node --test` → `dist/` ビルド＆サイズ検証がすべて実行される。

## ブランチ・PR 運用
- `main` は常にグリーンを維持する。作業は `feat/...` / `fix/...` ブランチで行い、`npm run verify:all` を通してからコミット・PR 作成すること。
- PR 作成時は差分が過大にならないよう `npm run check:budget` で規模を確認する。
