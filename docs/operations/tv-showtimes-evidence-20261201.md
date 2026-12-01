# テレビ放映・劇場上映時刻 受け入れ証跡 2026-12-01 (#244)

出典: `data/source-status.json`(generated_at 2026-12-01T08:41Z)、`data/tv.json`、`data/theater_schedules.json`、GitHub Actions 実行履歴。

## 区分と現状

| カテゴリ | 区分 | 取得元 | 更新頻度 | 最終観測 | 件数 | 鮮度閾値 |
|---|---|---|---|---|---|---|
| テレビ放映(アニメ関連の映画枠) | 部分自動 | しょぼいカレンダー公開番組表 API | 毎日 03:37 JST(`update-tv-movie-broadcasts.yml`) | 2026-12-01 08:41Z、直近の scheduled 実行は success | 4 | 48 時間 |
| テレビ放映(その他) | 手動 | 各放送局の公式番組案内(記録ごとに出典 URL) | 人手 | 2026-11-07 | 44 件中の手動分 | 168 時間 |
| 劇場上映時刻 | 自動(109シネマズ 20 館のみ) | 109シネマズ公式上映スケジュール | 毎日 05:25 JST(`update-theaters.yml`)、PR 経由 | 2026-12-01 03:36Z | 4885 | 48 時間(画面側は 24 時間超で非表示) |

- テレビは全国・全局の網羅ではない。`data/tv.json` の note と画面の注記で明示済み。日付は 2026-09-24〜2026-12-27、うち 2026-12 が 26 件。
- 放送予定の「今後の放送」は今日以降のものだけを表示する(index.html の upcoming 判定)。期限切れを現行情報として出さない。
- 劇場上映時刻は `js/cinelva-theater-schedule.js` が 24 時間を超えたデータを表示しない。対象は 109シネマズのみで、他系列は未対応・未確認と表示する。

## 不具合: 劇場上映時刻の自動更新が PR 作成で失敗する

2026-12-01 の手動実行 2 件が、いずれも最後の「Open pull request with showtimes」で失敗した。

1. run 46570418488: ブランチ `bot/theaters-…` の push は成功したが、`gh pr create` が
   `GitHub Actions is not permitted to create or approve pull requests` で失敗。
2. run 46573855893: `git push` が `Permission to vongolebianco7/cinema-calendar.git denied` で失敗(`CINELVA_BOT_TOKEN` の権限不足の可能性)。

毎日の scheduled 実行(05:25 JST)も同じ手順なので、このままでは毎日失敗する。11/29〜11/30 の scheduled 実行は「ジョブ無効化」により skipped で、新方式での scheduled 成功実績はまだない。

必要な対応(いずれも人の操作。無料):
- リポジトリの Settings → Actions → General →「Allow GitHub Actions to create and approve pull requests」を有効にする、または
- `CINELVA_BOT_TOKEN` に、このリポジトリへの Contents と Pull requests の書き込み権限を付ける(権限不足でない場合は秘密情報の期限切れも確認)。

対応後に `update-theaters.yml` を手動実行して PR が作られること、その PR の CI とマージ、続く `sync-theaters-db.yml` までを確認すれば、劇場上映時刻は「自動化済み」の証跡になる。それまでは「更新ジョブの成功は未実証」と扱う。

## 完了条件に対する未達

- 劇場上映時刻: 自動更新の成功(PR 作成から本番反映まで)が未実証。
- テレビ(手動分): 最終確認 2026-11-07 が 168 時間の閾値を超過している。手動確認フローで再確認が必要。
