# STATE — SHELL RICOCHET

Last Updated: 2026-12-22

## Current Phase
- **Phase 0.2 / Economy & Prestige Pacing Balanced**: 2分で古鱗29Kに達するインフレ暴走を解消。古鱗を3乗根スケーリングへ変更し、倍率暴走を抑制したうえで「2分→5分→10分」の段階的な成長曲線を自動ベンチマーク検証済み。

## Completed
- [x] 新規リポジトリ構成・開発ハーネス移植・MVP 実装
- [x] 亀増加時のクラッシュ修正＋高密度ストレステスト追加
- [x] 池サイズ拡大（`1440x960`）・亀サイズ適正化
- [x] 古鱗3乗根スケーリング・コスト再設計・2分間インフレ防止テスト・UI「初期化」ボタン追加

## Active / Next Priorities (for AGY)
- [ ] **P1: 演出＆ドーパミン強化** — ボス宝石（黄金の巨大蓮）、実績ポップアップ、コンボ演出強化
- [ ] **P2: ブラウザ E2E 自動検証** — Playwright 等による PC/スマホ画面スモークテスト追加
- [ ] **P3: Cloudflare Pages 公開接続** — Cloudflare Pages プロジェクト作成と GitHub Secrets 設定

## Next Human Action
1. `cd <repo-root>` で `git push` し、ブラウザ右上「初期化」ボタンで旧セーブを消してから新しいバランスでプレイ確認する。
