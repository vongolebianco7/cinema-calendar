# Cinelva 開発引き継ぎ

更新日: 2026-12-01（JST）  
リポジトリ: [vongolebianco7/cinema-calendar](https://github.com/vongolebianco7/cinema-calendar)  
本番ドメイン: https://cinelva.app  
確認した main: `1a05f9c5772f5e1a9abaf7006d757b09b7e83006`

## 目的

Cinelva は、映画を探す、上映・配信予定を追う、作品を記録し、統計や推薦で次の映画を見つける無料の映画サービスです。iPhoneを主要な利用環境とし、既存の視聴記録・評価・ブックマーク・バックアップ互換性を維持します。

## 主な機能

- 映画カレンダー、劇場・配信・テレビ・イベント情報
- 作品検索、作品詳細、上映方式情報、配信先へのリンク
- ランキング、映画賞、監督・作品特集
- My Cinelva、年別統計、My Best 10、視聴記録
- VIVANT診断、ポスター当てクイズなどの特集
- ユーザーデータはブラウザー内保存を含む。別オリジン間で自動同期されるとは扱わない

## 技術構成

- フロントエンド: リポジトリ直下のHTML/CSS/JavaScript、静的JSONデータ。ルートには `package.json` がなく、単一のフロントエンド開発コマンドは確認できていません。
- API/バックエンド: `backend/` の Next.js 16、TypeScript、Prisma、Neon PostgreSQL。Cloudflare Worker向けにVinextも導入されています。
- 検証: Python品質ゲート、Nodeテスト、GitHub Actions上のChromium/WebKitブラウザ検証、バックエンドビルド。
- 公開: 正規ドメインは `https://cinelva.app`。Cloudflare Pages/Worker向けワークフローがあります。PRプレビューが成功しても本番反映の証明にはなりません。現在のホスティング経路はREADMEと過去の運用記録に古い記述が残るため、変更時は最新のActionsと公開URLを確認してください。

## 主なファイル

| 場所 | 内容 |
| --- | --- |
| `index.html`、`discover.html`、`streaming.html`、`search.html` など | 主な画面 |
| `js/`、`assets/` | 画面ロジック、スタイル・画像資産 |
| `data/` | 映画、配信、劇場、テレビ等の静的データ |
| `backend/` | API、DBモデル、Workerビルド |
| `scripts/quality_gate.py` | 統合品質ゲート |
| `scripts/check_work_state.py` | 開発チェックポイント検証 |
| `scripts/capture-cinelva-production.mjs` | iPhone相当の本番スクリーンショット取得 |
| `.github/workflows/` | CI、データ更新、Pages/Worker公開 |
| `quality/production-proof.json` | 公開前のソース検証記録 |
| `docs/operations/work-state.json`、`work-resume.md` | 継続作業チェックポイント |

## 実行・検証・デプロイ

リポジトリルートで品質ゲートを実行します。

```bash
python scripts/quality_gate.py
```

バックエンド開発・ビルドは `backend/` で行います。

```bash
npm ci
npm run dev
npm run build
```

DB同期コマンドは本番DBへ書き込む可能性があるため、対象環境と承認済みの手順を確認してから使用してください。秘密情報を文書・ログ・コミットに貼り付けないでください。

Cloudflare Worker本番用ワークフローは `.github/workflows/cloudflare-worker-production.yml` です。mainブランチと明示的な本番確認入力を要求します。実行前に、その時点の品質ゲート、必要なActions secrets/variables、DB安全性、承認済みリリース手順を確認してください。スクリーンショット取得は `Cinelva production marketing screenshots` ワークフローで、`workflow_dispatch` または対象ファイルのmain更新で動きます。

## #952・#953 の完了状況

### #952 — キャッシュ再検証と作品詳細レイアウト

- PR: https://github.com/vongolebianco7/cinema-calendar/pull/952
- 状態: マージ済み。マージコミット `1946472551bf82618d92b083f6f8d9fa5b486926`
- 対応: 静的JSONの一意タイムスタンプと不要な `cache: no-store` を外し、ブラウザーのETag再検証を可能にしました。リモートAPI/Worker取得や実行時設定のキャッシュ方針は変更していません。iPhone幅の作品詳細でポスターフレームと画像を100px列にそろえました。
- CI: 対象head `67325803ca4dfb32e227da76590303cdb8ef4b04` のAutonomous quality gate、CINELVA smoke、Validate frontend、CINELVA backup safety、isolated Pages stage、Full Python contract suite、brand identity、backend buildがすべて成功。
- 測定: 本番 `availability.json` の初回転送は5,582,984 bytes、ETag付き再取得はHTTP 304・本文0 bytes。これは再取得時の転送量の測定で、初回表示や実機時間の改善値ではありません。

### #953 — 本番画面スクリーンショット取得

- PR: https://github.com/vongolebianco7/cinema-calendar/pull/953
- 状態: マージ済み。マージコミット `1a05f9c5772f5e1a9abaf7006d757b09b7e83006`
- 対応: Playwright WebKitで390×844 CSS pixels、DPR 3のPNGを取得するGitHub Actionsとスクリプトを追加。ブラウザー操作バーや生成画像を使わず、VIVANT診断結果は推薦ポスター3枚の読み込み後に撮る設計です。
- CI: 対象head `4842a0046a3c1df5a176556001de528e244fdb1a` のAutonomous quality gate、CINELVA smoke、Validate frontend、Reproducible backend build、Scorecard contractがすべて成功。Cloudflare PagesのPR previewも成功。
- マージ後の本番取得: run [46465080926](https://github.com/vongolebianco7/cinema-calendar/actions/runs/46465080926) は失敗。VIVANT結果内の推薦ポスター3枚が45秒以内にすべてロードされず、`page.waitForFunction` がタイムアウトしました。11画面分とレポートの部分artifactは作成されていますが、VIVANT結果画像を含む完全セットではありません。artifactは[こちら](https://github.com/vongolebianco7/cinema-calendar/actions/runs/46465080926/artifacts/15400293382)から取得できます（保持期限は2026-12-30予定）。
- この失敗だけでは、原因が本番データ、画像URL、ネットワーク、待機条件のどれかは特定できていません。完全取得は未完了として扱います。

## 実装済み・作業中・未着手

| 状態 | 項目 |
| --- | --- |
| マージ済み | #952 静的JSONのETag再検証、作品詳細ポスター列の修正 |
| マージ済み | #953 WebKit本番スクリーンショット取得ワークフロー |
| CI成功・本番キャプチャ未完了 | VIVANT結果ポスター3枚の読み込みと完全スクリーンショットセット |
| 作業中 | PR #901「feedback status persistence tests」。現在のmain上でmergeabilityとCIを再確認すること |
| 作業中 | PR #903「backend preview deployment fan-out」。取得時点ではopenかつmergeable=false。現行mainとの競合・必要性を確認してから扱うこと |
| 未確認 | 実機iPhone Safariでの全主要画面、全画面の本番受け入れ |
| 未着手 | #953失敗の原因切り分けと、完全な本番スクリーンショットセットの再取得 |

## 既知の不具合・不確実性

1. #953の本番取得でVIVANT診断結果の推薦ポスターが3枚そろわずタイムアウト。対象画像のURLと公開状態を確認し、実際の画面表示も確認してください。
2. #952の5.58MBデータは初回転送サイズです。ETagにより同一データの再取得を304化できますが、初回転送量や初回表示時間は改善していません。
3. `README.md`、`backend/README.md`、`docs/operations/work-resume.md` には旧ホスティングや過去のブランチ状態が残っています。運用判断は現在のmain、Actions、公開先の実測を優先してください。
4. `quality/production-proof.json` の説明文はPR #953のマージ前表現が残っている可能性があります。公開証跡の更新が必要な変更を行う場合は、AGENTS.mdのexact-source手順に従ってください。

## 設計判断・制約

- 無料枠を維持し、有料API・従量課金・新しい継続費用を追加しない。
- スクレイピングをしない。出典・ライセンス・利用規約を守り、秘密情報や個人データをコミットしない。
- 既存の視聴記録、評価、保存キー、バックアップ互換性を壊さない。
- iPhone幅を優先し、ページ全体の横はみ出しや主要操作の隠れを避ける。
- PRプレビュー・CI成功・本番反映を別々の証拠として記録する。
- #952では更新頻度の高くない静的JSONのキャッシュ再検証を許可し、リモートAPIと実行時設定は従来どおり扱う。

## 次の予定

1. #953の部分artifactを必要に応じて保存し、VIVANT診断の本番結果と3つのポスターURLの読込状態を確認する。
2. 原因を特定してから、データ補完か待機処理のどちらが必要か決め、同じワークフローを再実行して完全な12画面セットとレポートを確認する。
3. 最新mainを基準に#901・#903とissue #239のキューを照合する。今回の依頼ではこの再評価を開始せず、状態の引き継ぎとして記録する。

## 参照ルール

`AGENTS.md`、`COMPLIANCE.md`、`docs/free-only-policy.md`を最初に読みます。CIとGitHub上の現状を古い作業メモより優先し、チェックを迂回して公開しません。秘密情報は記録しません。このファイルには追加コードの全文付録を含めません。
