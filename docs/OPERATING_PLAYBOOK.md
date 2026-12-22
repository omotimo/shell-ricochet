# OPERATING PLAYBOOK — SHELL RICOCHET

`turf-3d-derby` で確立した自律開発フローを、超軽量 2D Web ゲーム向けに最適化した運用手順。

## 役割分担
- **Gemini Task（設計・初期実装・軽量改修・レビュー）**:
  - アーキテクチャ設計、純粋ロジック・UI・描画の改修、`npm run verify:all` によるオフライン検証、ローカルコミット準備、PR レビュー判定を担当。
  - ネットワーク操作（`git push`, `gh pr create`）が必要な場合は、省略なしのコピー用コマンドを人間に提示する。
- **AGY（Antigravity — ブラウザ実機検証・大型機能拡張・PR オートパイロット）**:
  - ローカルサーバー起動＋ブラウザでの実機プレイ確認、演出チューニング、E2E テスト追加、`git push` 〜 PR 作成 〜 CI 監視までの一気通貫を担当。

## 開発の基本サイクル
1. `docs/STATE.md` と `docs/TASK_LEDGER.md` を確認し、目的を 1 つに絞る。
2. `feat/<topic>` または `fix/<topic>` ブランチで作業する。
3. 変更後は必ず `npm run verify:all` を実行し、静的ガード・単体テスト・ビルドサイズ（500 KiB 未満）をすべてグリーンにする。
4. `docs/STATE.md` を 50 行以内で更新する。
5. PR を作成し、GitHub Actions CI のグリーンを確認してから `Squash and merge` する。マージ後は不要なローカルブランチを削除する。
