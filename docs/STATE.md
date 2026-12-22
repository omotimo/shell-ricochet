# STATE — SHELL RICOCHET

Last Updated: 2026-12-22

## Current Phase
- **Phase 0.1 / Stability & Balance Tuned**: `~/UnityProjects/shell-ricochet` へ移設完了。亀増加時のクラッシュ（衝撃波・共鳴時の宝石配列破壊バグ）を修正し、移動空間を `1440x960`（面積約2.5倍）へ拡大・コスト曲線を再調整済み。

## Completed
- [x] 新規リポジトリ構成・開発ハーネス移植・MVP 実装
- [x] 亀増加時のクラッシュ修正（`collectGem` 再帰防止・ID ベース安全削除・エフェクト上限ガード＋高密度ストレステスト追加）
- [x] 池サイズ拡大（`1440x960`）、亀サイズ適正化、コスト・進化・脱皮ライン引き上げ

## Active / Next Priorities (for AGY)
- [ ] **P1: 演出＆ドーパミン強化** — ボス宝石（黄金の巨大蓮）、実績ポップアップ、コンボ演出強化
- [ ] **P2: ブラウザ E2E 自動検証** — Playwright 等による PC/スマホ画面スモークテスト追加
- [ ] **P3: Cloudflare Pages 公開接続** — Cloudflare Pages プロジェクト作成と GitHub Secrets 設定

## Next Human Action
1. `cd <repo-root>` で `git push` し、`npm run dev` で修正後の手触りを確認する。
2. 追加の演出・機能拡張を AGY に依頼する場合は、AGY プロンプトを投入する。
