# Cinelva 開発引き継ぎ

更新日: 2026-12-01 (JST)
リポジトリ: https://github.com/vongolebianco7/cinema-calendar
作業コピー: `/workspace/scratch/4fd5095a97f7/cinema-calendar`
本番URL: https://cinelva.app/
GitHub保存先ブランチ: `docs/cinelva-handoff-20261201`

> この文書は、この作業コピーのGit状態、コード、運用ドキュメントと、2026-12-01に確認できたGitHub情報を基に作成しています。状態が食い違う場合は、最新のGitHub main / PR / CI / デプロイ実績を優先してください。以下の「推測」はコード構成からの判断で、運用実績の保証ではありません。秘密値は記載していません。

## 1. 目的と製品概要

Cinelvaは、映画を探す、劇場公開・配信・テレビ放映・イベント予定を確認する、鑑賞記録を残す、記録を可視化する、次の作品を見つけるための無料サービスです。iPhoneを主要ターゲットとし、既存の鑑賞履歴・評価・ブックマーク・バックアップ互換性を守ります。

主要な機能群:

- カレンダーと公開予定、配信、テレビ放映、イベント
- 映画検索・作品詳細・監督や関連作品の探索
- 配信中の作品、劇場情報・上映スケジュール・上映方式
- 興行収入・評価ランキング・映画賞
- My Cinelva、年間統計、鑑賞履歴、My Best 10
- VIVANT人物診断と結果のSNS共有
- ポスター当てクイズ
- フィードバック受付、運営用管理画面、匿名集計メトリクス

既知の重要方針は [AGENTS.md](AGENTS.md)、[COMPLIANCE.md](COMPLIANCE.md)、[docs/free-only-policy.md](docs/free-only-policy.md)、[Issue #239](https://github.com/vongolebianco7/cinema-calendar/issues/239) を参照してください。要点は、無料枠を維持する、スクレイピング・無許可データ取得をしない、認証情報や個人情報をコミットしない、ユーザーの保存データを壊さない、P0/P1品質と本番証拠なしに完了を宣言しないことです。Ocean機能は廃止対象で、新規開発しません。互換性のある保存データは保護してください。

## 2. 技術構成

### フロントエンド

- ルート直下にあるHTML/CSS/JavaScript中心の静的サイト。HTMLページごとに機能を持つ構成で、一般的なSPAビルドは必須ではありません。
- JSONスナップショットを `data/` から読み込む。主要外部データの照合元としてTMDBを使用。
- `cinelva/` にも複数の同名ページがあり、レガシーURL/パスとの互換性を保つための重複配信コピーと見られます（**推測**）。ルート版だけを直すと配信先によって挙動がずれる可能性があるため、対応する両方のページを確認してください。
- ブラウザ内の鑑賞履歴等はオリジン単位で保存されます。ドメイン間で自動同期されないため、ストレージキー・バックアップ互換性を壊さないこと。

### API・DB

- `backend/`: Next.js 16 / TypeScript / React 19、Prisma、PostgreSQL (Neon)、Vinext/Cloudflare Vite pluginを使用。
- Worker設定は `backend/cloudflare.config.ts`。本番Worker名は `cinelva-api`、プレビューは `cinelva-api-preview` と設定されています。
- APIルートは `backend/app/api/` 配下（後述）。映画、カレンダー、配信、テレビ、劇場、人物、詳細、フィードバック、メトリクス等を提供。
- PrismaモデルにはMovie、Release、TvBroadcast、TheaterShowtime、Theater、Feedback、FeedbackRateBucket、FeatureMetricがあります。
- フィードバックやメトリクスはカタログ・ユーザーの鑑賞記録から分離されています。WorkerデプロイWorkflowはDBに対する最小権限ロールを準備する処理を含みます。

### 配信・CI

- 静的フロントエンドとAPI Workerは別々に公開・検証されます。
- Cloudflare向け設定とワークフローは存在しますが、ローカルREADMEには旧Vercel/GitHub Pagesの記述が残っており、文書が実際の公開経路に追いついていません。
- 現在の作業状態記録はCloudflare側の `https://cinelva.app/` を検証先としています。各セッションで最新のGitHub Actionsと実際の配信SHAを再確認してください。
- 主要な品質入口は `python scripts/quality_gate.py`、静的スモークは `node scripts/smoke-test.mjs`。ブラウザテストはPlaywrightのChromium/WebKitを使うものがあります。

## 3. ファイル構成

| パス | 用途 |
|---|---|
| `index.html`, `search.html`, `discover.html`, `streaming.html`, `theaters.html` 等 | 静的なユーザー向け各画面 |
| `cinelva/` | 旧パス互換用と思われるページコピー（推測） |
| `js/` | 共通クライアント処理、ナビゲーション、記録・データ補助 |
| `data/` | 映画、配信、ランキング、イベント、上映、出典台帳等のJSON |
| `backend/app/api/` | Next.js Route Handlers |
| `backend/lib/` | DB、API、検索、フィードバック、スナップショット等の共通処理 |
| `backend/prisma/` | DBスキーマとSQL変更 |
| `scripts/` | データ更新、検証、品質ゲート、リリース確認 |
| `tests/` | Node/Python/Playwrightの回帰テスト |
| `.github/workflows/` | CI、データ更新、Pages/Workerデプロイ |
| `quality/` | データソース台帳、ルート台帳、リリース証明 |
| `docs/operations/` | 運用・再開チェックポイント、データ網羅性・公開確認 |
| `docs/architecture/`, `docs/free-only-policy.md` | 設計と利用制約 |

### APIエンドポイント

現行ファイルから確認したルート一覧:

- `GET /api/health`, `GET /api/status`
- `GET /api/calendar`, `GET /api/movies`, `GET /api/movie-detail`, `GET /api/discover`, `GET /api/people`, `GET /api/watch-providers`, `GET /api/boxoffice-world`
- `GET /api/releases`, `GET /api/tv`, `GET /api/theaters`, `GET /api/theater-directory`
- `/api/feedback`, `/api/admin/feedback`, `/api/metrics`, `/api/critic-videos`

HTTP method/auth detailsは各route.tsを確認してください。上記はルートファイル名から列挙しており、すべてが匿名GETであることを意味しません。

## 4. ローカル実行・検証・デプロイ

### 静的フロントエンド

リポジトリルートで例:

```sh
python3 -m http.server 8000
```

その後 `http://localhost:8000/` を開きます。APIと連動する機能はAPI到達性や環境変数に依存します。ローカル静的表示だけでバックエンド機能の成功を判断しないでください。

### バックエンド

```sh
cd backend
cp .env.example .env
# .envにはローカル用DATABASE_URL等を安全な方法で設定する
npm ci
npm run db:generate
npm run dev
```

- Node.js 22をCIワークフローが使用します。
- `.env.example` は値の記入例です。実資格情報をリポジトリやHANDOFFに記載しないでください。
- `db:sync` / `db:push` はDB変更・データ取込を伴うため、作業目的と接続先を確認せずに実行しないでください。
- ビルドスクリプトにはproduction checksとPrisma生成が含まれます。

### 品質ゲート

```sh
python scripts/quality_gate.py
node scripts/smoke-test.mjs
```

UI変更は関連する既存Playwright/モバイルCIも確認します。実行前に `AGENTS.md` の最新要件とワークフローを読み、CIが同じ検査を行う場合は不要な二重実行を避けてください。

### デプロイ

- フロントエンド: `.github/workflows/publish-pages.yml` 等の現在のmain向け公開経路を確認。Cloudflare前段/custom domainがある可能性はありますが、READMEの古い説明と本番状態を混同しないこと。
- API Worker: `.github/workflows/cloudflare-worker-production.yml` はmain限定の手動Workflow Dispatchで、`confirm_production` 入力が必要です。PR previewは別Workflowです。
- DB同期/データ更新WorkflowとWorkerデプロイを混同しないこと。既存の本番データに書き込む操作は、Workflowのガード・リリース証明・最新CIに従ってください。
- GitHub設定に必要なSecret/Variable名はWorkflowから確認できます。値はHANDOFF、ログ、コードにコピーしません。Cloudflareのtoken/account、DB接続文字列、TMDBキー等を表示・コミットしないでください。
- 本番公開前に、正確なmain SHA、必要なCI、実配信HTML/JS/JSON、API health、主要画面を確認します。プレビュー成功やCI成功だけで本番公開済みとは言えません。

## 5. 実装状態

状態は証拠の範囲を明示します。「実装済み」はコードがあること、「本番確認済み」は該当SHAの実配信を確認できたことを指します。

### 実装済み・記録上本番確認済み

- ポスター当てクイズ: PR #947はmerged。作業状態記録には2026-11-30にCloudflare本番で300件カタログ、モバイルChromium/WebKitを確認したとあります。GitHubではPR #947はclosedを確認しました。PR本文や状態ファイルの実績記述に基づくもので、この作業コピーのHEADから本番を再検証したわけではありません。
- VIVANT診断の推薦ポスター・共有カード・SNS共有UI: PR #945はclosedで、GitHub issue取得結果は2026-11-30更新。診断結果のポスターとシェアフローの修正が取り込まれた記録です。
- #593のポスター補完、各UI改修、Best 10関連: `docs/operations/work-state.json` は一部をproduction_verifiedまたは最新main実装済みと記録。ただしこの記録のPR状態に古い情報が混じるため、個別の現行main/本番SHAを再照合してください。
- 個人の鑑賞データと映画カタログを分離した構成、データ・品質スクリプト、多数のCIワークフローは現行ツリーに実装されています。

### 作業中（この作業コピー）

ブランチ `codex/p0-static-data-cache-revalidation-20261201`:

- HEAD: `21bda74652f2d88e174ac2ce1c6221a4290bda11`
- 直近コミット: `perf: allow revalidation for static data snapshots`
- `origin/main` はこのコピーで `c1259c4e48f26897668ab2e7bf13b2036a9bbd8f`。HEADに対し1コミット遅れています。
- ローカル `main` は `3129d48376570c0e259f162854905f56e611284e` で、`origin/main` よりさらに1コミット遅れています。
- HEADから `origin/main` までに静的JSONの `cache: "no-store"` / `Date.now()` query bypassを取り除き、ブラウザの通常キャッシュとETagによる条件付き再検証を許容する性能改善が12ファイルに入っています。ルートHTMLと `cinelva/` コピーにまたがります。新しい性能回帰テストも追加されています。
- このブランチをmainへマージした記録はこの作業コピーでは確認できません。PR番号・CI・本番反映は未確認です。
- さらに5ファイルが未コミットです。内容は、2つの検索ページにモバイル作品詳細ポスターの幅/本文揃えを追加し、それを検査する回帰テストを追加、テストfixtureのリクエストmatcherをquery文字列の有無に左右されない形へ直すことです。
- 今回この引き継ぎ作成時にテストを実行していません。したがって、コミット済み性能改善・未コミット修正とも検証結果は未確認として扱ってください。

### 未着手・継続課題（記録ベース）

- #244: 配信開始日の網羅的な自動発見、変更・中止ソース、サービス別カバレッジは未完了。公式RSS等は候補発見にとどまり、配信先の現在観測と開始日を混同しない。許諾済みの公式開始日フィードが確認できないサービスの自動追加を有効化しない。
- 2026年12月の配信データ: PR #891の468件/12月9件というシミュレーション・ソース実績は記録されていますが、本番反映は古いwork-stateでdeployment_pending、Vercelデプロイcancelledと記載。Cloudflare本番での当該データ反映は別途確認が必要です。
- #243: 全画面品質監視の本番実測、データ鮮度と全主要導線、実機Safari確認が残ると記録。
- #242: UI不具合修正コードと本番受け入れの区別を再確認。特にユーザー報告の表示不具合を実機相当で再検証。
- #683: My Best 10の画像・保存/共有・Safari実機受け入れはproduction verificationが未完了と記録。
- #585: フィードバック送信→DB永続化→管理画面更新、権限、解析を本番で通す受け入れ確認が必要と記録。
- iPhone実機Safariの確認。CI WebKitは実機Safariの代替ではありません。
- Oceanの完全削除作業は、保存データ・バックアップ互換性を維持する独立の非破壊タスクとして扱います。

### 最近報告された不具合・再確認事項

- VIVANT診断の最終イラストの解像度が低いというユーザー報告。修正PR #945の内容・実配信画像サイズを確認し、iPhone画面と共有画像の双方で再評価してください。
- 診断結果の推薦ポスター欠落と、共有対象画像が画面結果と異なる問題はPR #945で対応されたと記録されていますが、現行本番で3枚のポスター読込、共有画像内容、SNS共有シートの挙動を再確認してください。
- 2026-11-29時点で「12月配信作品が少なすぎる（約200件を期待）」という報告があります。期待件数だけで追加せず、公式ソース・対象範囲・配信開始日・作品ID・ポスターを個別に検証してください。
- テレビ放映カレンダーで同じ映画が3重表示されるという報告があります。放送元ID/作品ID/日時/チャンネルを使った重複判定を調査し、意図的な複数放送と重複行を区別してください。
- 静的JSONのキャッシュ改善が運用上の更新遅延を招かないか確認してください。公開側は `_headers` で `Cache-Control: no-cache, must-revalidate` を設定していますが、実際のCloudflare/CDN応答ヘッダーとETag/304挙動はこの作業で確認していません。
- ローカル作業コピーと `work-state.json` の本番/branch記録にずれがあります（次節）。mainを最新取得するまで、どの状態も単独で真実とみなさないでください。

## 6. 設計判断・制約

- 正式ブランド表記は「Cinelva」（Cのみ大文字）。
- iPhone優先。幅390px前後で横はみ出しを起こさず、主要操作を使える状態にする。
- 無料枠内、スクレイピング禁止、外部画像やデータの権利・利用規約を尊重。取得できないデータを推測で埋めない。
- 鑑賞記録、評価、ブックマーク、バックアップ、保存キーを保持する。大きなデータ移行・DB変更は既存データへの影響とロールバックを確認する。
- 配信サービスの「現在見放題である」という観測と、公式発表の「配信開始日」を別データとして扱う。ニュース候補だけで開始日を自動確定しない。
- 外部データ取得失敗、空応答、急減、照合の曖昧さでは直前の有効スナップショットを保持する。出典・生成時刻を根拠なく更新しない。
- #244の各サービス自動発見フラグを根拠なく有効化しない。更新元の許諾が確認できない場合は手動確認/未対応を明示する。
- 公開証明 `quality/production-proof.json` と `scripts/verify-production-release.cjs` はガードであり、CI/API制限を回避するために無効化しない。
- この作業ブランチで変更中のキャッシュ方針は、静的データのURLに毎回時刻を付けたり `cache: "no-store"` にしたりせず、HTTPキャッシュ再検証を利用することです。これは内容を長時間固定する意図ではありません（コミットの内容からの説明）。本番の実際のCache-Controlは未確認。

## 7. 状態の食い違いと次の予定

### 状態の食い違い（要解決）

- `docs/operations/work-state.json` は #947 production_verified、main SHA `a134fce8738fd2f1629b61d3b84e2b704b49150c` と記録しますが、ローカル `origin/main` は `c1259c4...`、作業HEADは `21bda74...` です。この作業コピーでは `git fetch` をしておらず、どちらのSHAが現在のGitHub mainかをGit情報から確定できません。
- work-stateのopen PR記録に#945が含まれますが、GitHub issue/PRツールでは#945はclosedでした。#901と#903はopenでした。
- `README.md` と `backend/README.md` は旧Vercel中心の記述を含む一方、`work-state.json` はCloudflare本番 `https://cinelva.app/` を検証先として記録しています。READMEのHosting節を実際の現行公開構成に合わせる必要があります。
- Issue #239はGitHub上でopen。最新main、全open PR、CI、Cloudflare Pages/Workerの配信SHA、既存定期Workflowの実行結果を読み直してから変更を引き継いでください。
- Issue #242、#243、#244、#585、#683はGitHub情報/作業記録上openまたは未完了として扱われています。各Issueの最新受け入れ条件と状態を再取得してください。

### 次の予定（優先順）

1. **作業を保全し、最新mainと比較する。** 未コミット5ファイルをレビューし、目的を確認。GitHub main/PR/CI/Cloudflareデプロイを取得して、このブランチのベース/衝突を更新する。ユーザーデータや本番データを書き換えない。
2. **キャッシュ変更を検証。** 性能の回帰テストと既存の品質ゲートを該当ブランチで実行し、ETag/304およびCDN応答ヘッダー、更新データの鮮度を確認する。結果・正確なSHAを記録。
3. **モバイル作品詳細の修正を検証。** 390px幅のChromium/WebKitでポスターとテキストの揃いを確認。キャッシュ変更とは独立した差分にできるか判断する。
4. **変更を小さくPRへまとめる。** branch protection/必要CIを確認し、production-proofポリシーどおり進める。Green checksなしでマージ・本番デプロイしない。
5. **P0継続。** #242/#243/#244で、実装済みと本番確認済みを分けて残件を進める。最初は最新のユーザー報告（VIVANT最終イラスト解像度）を本番ソースと共有アセットから追跡する。
6. **記録を更新。** `docs/operations/work-resume.md` と `work-state.json` の古い状態をライブGitHub証拠に合わせて更新する。秘密情報は含めない。
7. **実機Safari確認と公開反映。** CI成功後に正確なmain SHAの静的サイト/APIを確認し、可能ならiPhone Safariでも最終確認。CIやプレビューだけを本番完了と扱わない。

## 8. 秘密情報の取り扱い

Secretの**名前**や設定手順はGitHub Actions workflowを参照し、値はGitHub Secrets/Variablesの該当欄にだけ保管してください。DATABASE_URL、TMDB API key、Cloudflare token/account credential、管理者token、ユーザー情報、ログインCookieはこの文書やissue、テストfixtureに記載しません。もしログや差分に値が含まれていたら、文書へ転載せず安全な保管場所からのローテーションを検討してください。

## 9. 未反映ファイル全文

以下は、この作業コピーにおける `origin/main...HEAD` のブランチ差分と、5件の未コミット変更の**現在のファイル全文**です。変更がmain/本番に反映済みかは別途確認が必要です。ここに掲載した内容を基に作業を再開する前に、最新mainを取得して差分を再確認してください。

### `cinelva/discover.html`

````text
<!doctype html><html lang="ja"><head><base href="../"><meta name="robots" content="noindex,nofollow"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>見る映画を探す | Cinelva</title><script src="js/theme.js"></script>
<style>
:root{--bg:#090909;--panel:#131313;--line:#292929;--text:#f4f2ed;--muted:#9398a1;--red:#e54848}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Yu Gothic",sans-serif}.wrap{width:100%;max-width:1080px;min-width:0;overflow-x:hidden;margin:auto;padding:0 16px}.top{position:sticky;top:0;z-index:20;background:#090909f2;border-bottom:1px solid var(--line);backdrop-filter:blur(14px)}.nav{height:62px;display:flex;align-items:center;gap:10px}.logo{height:30px}.search{margin-left:auto;display:flex;flex:1;max-width:370px;border:1px solid #333;border-radius:22px;overflow:hidden}.search input{min-width:0;flex:1;background:transparent;border:0;color:#fff;padding:10px 14px;outline:0}.search button{width:42px;border:0;background:transparent;color:#aaa}.back{color:#ddd;text-decoration:none;font-size:12px;font-weight:800}.hero{padding:27px 0 10px}.hero h1{font-size:29px;margin:0 0 7px}.hero p{margin:0;color:var(--muted);line-height:1.6;font-size:14px}.personMode{display:none;margin:16px 0 6px;border:1px solid #333;border-radius:13px;padding:14px;background:#101010}.personMode.show{display:block}.personModeKicker{font-size:9px;color:#777;letter-spacing:.14em}.personMode h2{margin:5px 0 3px;font-size:20px}.personMode p{margin:0;color:#999;font-size:11px;line-height:1.6}.personModeActions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}.personModeActions a{border:1px solid #383838;border-radius:999px;padding:7px 10px;color:#ddd;text-decoration:none;font-size:10px}.originCard{margin-top:10px;border-top:1px solid #292929;padding-top:10px}.originCard strong{display:block;font-size:9px;color:#777;letter-spacing:.08em}.originCard a{display:inline-block;margin-top:6px;color:#ddd;font-size:11px;text-decoration:none}.presets{display:flex;gap:8px;overflow:auto;scrollbar-width:none;padding:17px 0 5px}.presets::-webkit-scrollbar{display:none}.morePresets{padding-top:6px}.row{display:flex;gap:8px;flex-wrap:wrap;overflow:visible}.popularShelves{display:grid;gap:16px;margin:10px 0 20px}.presetShelf{margin:0}.presetShelfHead{display:flex;align-items:end;justify-content:space-between;gap:10px;margin:8px 0}.presetShelfHead h2{margin:0;font-size:17px}.presetShelfGrid{display:flex!important;grid-template-columns:none!important;gap:9px;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x proximity;padding:2px 1px 9px;scrollbar-width:none;-webkit-overflow-scrolling:touch}.presetShelfGrid::-webkit-scrollbar{display:none}.presetCard{flex:0 0 92px;width:92px;max-width:92px;scroll-snap-align:start;padding:0;text-align:left;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:#111;color:inherit;cursor:pointer}.presetCardPoster{width:100%;aspect-ratio:2/3;background:#1c1c1c}.presetCardPoster img{display:block;width:100%;height:100%;object-fit:cover}.presetCardBody{padding:6px}.presetCardTitle{font-size:10px;font-weight:800;line-height:1.3}.presetCardMeta{font-size:8px;color:var(--muted);margin-top:4px;line-height:1.3}.providerChecks{display:flex;gap:7px;flex-wrap:wrap;margin-top:6px}.providerCheck{display:inline-flex;align-items:center;gap:6px;border:1px solid #333;border-radius:999px;padding:7px 9px;background:#161616;color:#ddd;font-size:10px;cursor:pointer}.providerCheck input{accent-color:#eee}.providerCheck:has(input:checked){background:#eee;color:#111;border-color:#eee}@media(max-width:650px){.presetCard{flex-basis:84px;width:84px;max-width:84px}}.preset,.chip{white-space:nowrap;word-break:keep-all;border:1px solid var(--line);background:#141414;color:#eee;border-radius:20px;padding:9px 13px;font-weight:750}.presetMore{border-style:dashed;color:#bbb}.specialLinks{display:flex;gap:8px;flex-wrap:wrap;padding:10px 0 2px}.specialLink{display:inline-flex;align-items:center;min-height:38px;border:1px solid #5a4a2d;background:#211b12;color:#ead9ad;border-radius:20px;padding:9px 13px;font-weight:800;font-size:13px;text-decoration:none;white-space:nowrap}.exploreTabs{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:16px 0}.exploreTab{border:1px solid #333;background:#111;color:#ddd;border-radius:8px;padding:11px 12px;font-weight:850;cursor:pointer}.exploreTab.active{background:#f1f1f1;color:#111;border-color:#f1f1f1}.explorePane[hidden]{display:none!important}.concierge{border:1px solid var(--line);border-radius:13px;background:#101010;padding:14px;margin-bottom:26px}.conciergeLead{color:#999;font-size:12px;line-height:1.6;margin-bottom:10px}.conciergeExamples{display:flex;gap:7px;overflow:auto;padding-bottom:8px}.conciergeExamples button{white-space:nowrap;border:1px solid #333;background:#151515;color:#ddd;border-radius:999px;padding:7px 10px;font-size:10px}.conciergeChat{display:grid;gap:8px;max-height:420px;overflow:auto;padding:10px;background:#141416;border:1px solid #24262a;border-radius:10px}.conciergeMsg{max-width:88%;padding:10px 11px;border-radius:10px;font-size:12px;line-height:1.55}.conciergeMsg.ai{background:#171717;border:1px solid #292929}.conciergeMsg.user{justify-self:end;background:#ececec;color:#111}.conciergeMovies{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.conciergeMovie{display:block;color:inherit;text-decoration:none;border:1px solid #292929;border-radius:8px;overflow:hidden}.conciergeMovie img{width:100%;aspect-ratio:2/3;object-fit:cover;background:#222}.conciergeMovie b{display:block;padding:7px;font-size:10px;line-height:1.35}.conciergeInput{display:flex;gap:7px;margin-top:9px}.conciergeInput input{min-width:0;flex:1;background:#171717;border:1px solid #333;border-radius:8px;color:#fff;padding:11px}.conciergeInput button{border:0;border-radius:8px;padding:0 15px;font-weight:850}@media(max-width:650px){.conciergeMovies{grid-template-columns:repeat(2,1fr)}}.conditionHint{font-size:10px;color:#777;margin:0 0 9px}.selects label{min-width:0}.selects select{white-space:normal}.preset.active,.chip.active{background:#eee;color:#111;border-color:#eee}.filters{border:1px solid var(--line);border-radius:13px;padding:14px;margin:14px 0 20px;background:#101010}.label{font-size:11px;color:var(--muted);font-weight:800;margin:13px 0 7px}.label:first-child{margin-top:0}.selects{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}label{font-size:11px;color:var(--muted)}.personBox{position:relative}.personInput{width:100%;margin-top:5px;background:#171717;color:#fff;border:1px solid #333;border-radius:8px;padding:10px}.suggest{position:absolute;z-index:10;left:0;right:0;background:#181818;border:1px solid #333;border-radius:8px;overflow:hidden}.suggest button{display:block;width:100%;padding:10px;border:0;border-bottom:1px solid #292929;background:#181818;color:#fff;text-align:left}.suggest small{display:block;color:#888;margin-top:3px}select{width:100%;margin-top:5px;background:#171717;color:#fff;border:1px solid #333;border-radius:8px;padding:10px}.apply{width:100%;margin-top:14px;border:0;border-radius:9px;padding:12px;background:var(--red);color:#fff;font-weight:900}.head{display:flex;align-items:end;justify-content:space-between;margin:20px 0 12px}.head h2{font-size:19px;margin:0}.status{font-size:12px;color:var(--muted)}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding-bottom:25px}.card{display:block;padding:0;text-align:left;border:1px solid var(--line);border-radius:9px;overflow:hidden;background:#111;color:inherit;cursor:pointer;min-width:0}.poster{width:100%;aspect-ratio:2/3;background:#1c1c1c;overflow:hidden}.poster img{width:100%;height:100%;object-fit:cover}.body{padding:8px;min-width:0}.title{font-size:13px;font-weight:800;line-height:1.35}.meta{font-size:11px;color:var(--muted);margin-top:5px}.more{display:block;margin:0 auto 40px;border:1px solid #444;background:#171717;color:#fff;border-radius:9px;padding:11px 28px;font-weight:800}.empty{grid-column:1/-1;color:var(--muted);padding:30px 0}.foot{text-align:center;color:#666;font-size:11px;padding:20px 0 40px}@media(max-width:650px){.nav{height:58px}.logo{height:27px}.back{display:none}.hero{padding-top:21px}.hero h1{font-size:25px}.selects{grid-template-columns:1fr 1fr}.grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.card .body{padding:6px}.card .title{font-size:10px}.card .meta{font-size:8px}}
.gTop{position:sticky;top:0;z-index:90;background:rgba(9,9,9,.97);backdrop-filter:blur(14px);border-bottom:1px solid #262626}.gNav{height:62px;display:flex;align-items:center;gap:12px}.gLogo{display:block;height:31px;width:auto;max-width:180px}.gSearchForm{margin-left:auto;display:flex;align-items:center;width:min(360px,42vw);height:36px;border:1px solid #333;border-radius:18px;background:#111;overflow:hidden}.gSearch{min-width:0;flex:1;height:100%;border:0;outline:0;background:transparent;color:#f2f2f2;padding:0 4px 0 13px}.gSearchBtn{width:38px;height:100%;border:0;background:transparent;color:#aaa;font-size:19px}.gMenuBtn{width:40px;height:40px;border:0;background:transparent;color:#f2f2f2;display:grid;place-items:center}.gMenuLines,.gMenuLines:before,.gMenuLines:after{display:block;width:19px;height:1px;background:currentColor;content:""}.gMenuLines{position:relative}.gMenuLines:before{position:absolute;top:-6px}.gMenuLines:after{position:absolute;top:6px}.gDrawerMask{position:fixed;inset:0;background:#0009;z-index:98;display:none}.gDrawerMask.show{display:block}.gDrawer{position:fixed;top:0;right:0;height:100dvh;width:min(320px,84vw);background:#111318;border-left:1px solid #292929;z-index:99;transform:translateX(100%);transition:.22s ease;padding:20px}.gDrawer.show{transform:translateX(0)}.gDrawerHead{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}.gDrawerClose{width:38px;height:38px;border:0;border-radius:50%;background:#1b1d22;color:#f2f2f2;font-size:22px}.gDrawer a{display:block;color:#f2f2f2;text-decoration:none}.gDrawer>a{font-size:17px;font-weight:750;padding:14px 4px;border-bottom:1px solid #292929}@media(max-width:600px){.gNav{height:58px;gap:8px}.gLogo{height:28px;max-width:150px}.gSearchForm{width:auto;flex:1;min-width:0;height:34px}.gSearchBtn{width:32px}.gMenuBtn{width:36px}}
/* split recommendation shelves + 3-column condition results */
#grid.grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:10px}
@media(max-width:650px){#grid.grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:6px}#grid .body{padding:6px}#grid .title{font-size:10px}#grid .meta{font-size:8px}}
.recommendShelfBlock{margin:10px 0 16px}.recommendShelfBlock .presetShelfHead{margin-bottom:7px}

/* recommendation rail hard lock */
.popularShelves,.popularShelves .presetShelf{min-width:0;max-width:100%;overflow:hidden}
.popularShelves .presetShelfGrid{display:flex!important;flex-wrap:nowrap!important;grid-template-columns:none!important;width:100%!important;max-width:100%!important;min-width:0!important;overflow-x:auto!important;overflow-y:hidden!important;overscroll-behavior-x:contain;touch-action:pan-x;-webkit-overflow-scrolling:touch;scroll-snap-type:x proximity;padding:2px 1px 10px!important}
.popularShelves .presetCard{display:block!important;flex:0 0 92px!important;width:92px!important;min-width:92px!important;max-width:92px!important;scroll-snap-align:start}
@media(max-width:650px){.popularShelves .presetCard{flex-basis:84px!important;width:84px!important;min-width:84px!important;max-width:84px!important}}
</style>

<link rel="icon" href="../assets/cinelva_original_colors_transparent.png?v=20261023-clean" type="image/png">
<link rel="apple-touch-icon" href="../assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<link rel="manifest" href="../manifest.webmanifest">
<meta name="theme-color" content="#0a0c0f">

<style id="cinemap-brand-v1">
/* Cinemap brandTagline: premium editorial identity */
.brand{
  color:#f4efe5!important;
  font-family:Georgia,"Times New Roman","Yu Mincho","Hiragino Mincho ProN",serif!important;
  font-size:22px!important;
  font-weight:500!important;
  letter-spacing:-.035em!important;
  line-height:.92!important;
  display:inline-flex!important;
  flex-direction:column!important;
  align-items:flex-start!important;
  justify-content:center!important;
  text-decoration:none!important;
  white-space:nowrap!important;
  min-width:max-content;
}
.brand::after{
  content:"EXPLORE CINEMA";
  display:block;
  margin-top:6px;
  padding-left:1px;
  color:#cdbfa9;
  font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Yu Gothic",Meiryo,sans-serif;
  font-size:5.8px;
  font-weight:650;
  line-height:1;
  letter-spacing:.28em;
}
.brandA:after{display:none!important}
.brandTagline{font-family:inherit}
@media(max-width:430px){
  .brand{font-size:20px!important}
  .brand::after{font-size:5.2px;letter-spacing:.22em;margin-top:5px}
}
</style>

<style id="cinemap-brand-image-v3">
/* Approved B brand is a fixed artwork asset. CSS only controls placement/size. */
.gBrand{display:inline-flex!important;align-items:center!important;justify-content:flex-start!important;flex:0 0 auto;min-width:0;text-decoration:none!important;line-height:0}
.gBrandImage{display:block;width:132px;height:auto;max-width:none}
.gNav{height:58px!important;gap:8px!important}
@media(max-width:430px){
  .gNav{height:56px!important;gap:8px!important}
  .gBrandImage{width:132px}
  .gSearchForm{height:33px!important}
}
@media(max-width:370px){.gBrandImage{width:118px}}
</style>
<style id="cinemap-person-profile-v2">
/* discover-three-column-results-v2 */
#grid.grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:10px!important;width:100%!important;max-width:100%!important;overflow:visible!important;padding-bottom:25px!important}
#grid .card{width:auto!important;min-width:0!important;max-width:none!important;flex:none!important}
.personProfile{display:none;margin:18px 0 10px;padding:16px;border:1px solid #343434;border-radius:14px;background:#101010}.personProfile.show{display:block}.personProfileHead{display:flex;align-items:flex-end;justify-content:space-between;gap:12px}.personProfileName{margin:0;font-size:25px;line-height:1.15}.personProfileRole{margin-top:5px;color:#8d929a;font-size:11px}.personRoleTabs,.personDecades{display:flex;gap:7px;overflow-x:auto;scrollbar-width:none}.personRoleTabs{margin-top:13px}.personDecades{margin-top:9px}.personRoleTabs::-webkit-scrollbar,.personDecades::-webkit-scrollbar{display:none}.personRoleTab,.personDecade{white-space:nowrap;border:1px solid #343434;background:#171717;color:#ddd;border-radius:999px;padding:7px 10px;font-size:10px;font-weight:800}.personRoleTab.active,.personDecade.active{background:#eee;color:#111;border-color:#eee}.personProfileSection{margin-top:18px}.personProfileSectionHead{display:flex;align-items:end;justify-content:space-between;gap:10px;margin-bottom:9px}.personProfileSectionHead h3{margin:0;font-size:16px}.personProfileSectionHead span{color:#777;font-size:9px}.personHighlightGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.personFeatureCard{display:block;border:1px solid #292929;border-radius:8px;background:#111;color:inherit;overflow:hidden;text-align:left;padding:0}.personFeatureCard .poster{aspect-ratio:2/3}.personFeatureCard .body{padding:6px}.personFeatureCard .title{font-size:10px}.personFeatureCard .meta{font-size:8px}.personProfileEmpty{color:#777;font-size:11px;padding:8px 0}
@media(max-width:650px){#grid.grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:6px!important}.personProfile{padding:13px}.personProfileName{font-size:22px}.personHighlightGrid{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}}
</style>
<style id="cinemap-person-explorer-v1">
.personExploreLink{appearance:none;font:inherit;cursor:pointer}
.personExploreIntro{margin:14px 0 12px;padding:15px;border:1px solid #343434;border-radius:13px;background:linear-gradient(180deg,#151515,#101010)}
.personExploreIntro h2{margin:0;font-size:18px}.personExploreIntro p{margin:6px 0 11px;color:#979797;font-size:11px;line-height:1.6}
.personExploreChoices{display:flex;flex-wrap:wrap;gap:8px}.personExploreChoice{display:inline-flex;align-items:center;min-height:44px;width:auto;border:1px solid #5a4a2d;border-radius:20px;background:#211b12;color:#ead9ad;padding:9px 13px;font-size:13px;font-weight:800;white-space:nowrap;cursor:pointer}.personExploreChoice small{display:none}
.resultTools{display:flex;justify-content:flex-end;margin:-4px 0 10px}.resultTools label{display:flex;align-items:center;gap:7px;color:#888;font-size:10px}.resultTools select{width:auto;min-width:154px;margin:0;padding:8px 28px 8px 9px}
.personBox.personFocus{outline:1px solid #777;outline-offset:6px;border-radius:8px}
@media(max-width:650px){.personExploreIntro{padding:13px}.resultTools{justify-content:stretch}.resultTools label{width:100%;justify-content:space-between}.resultTools select{min-width:0;flex:1}}
</style>
<style id="discover-special-links-equal-v1">
/* discover-special-links-equal-v1 */
.specialLinks{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important;align-items:stretch!important}
.specialLink{width:100%!important;min-height:44px!important;justify-content:center!important;text-align:center!important;padding:9px 10px!important;font-size:12px!important;line-height:1.25!important;white-space:nowrap!important}
@media(max-width:430px){.specialLinks{grid-template-columns:repeat(2,minmax(0,1fr))!important}.specialLink{min-height:44px!important;font-size:11.5px!important;padding:9px 7px!important}}
</style>
<style id="cinelva-wordmark">
.gBrand{gap:5px!important;line-height:1!important}
.gBrandImage{width:33px!important;height:33px!important;object-fit:contain!important;flex:none}
.gBrandWord{color:#f2dfbb;font:600 21px/1 Georgia,"Times New Roman",serif;letter-spacing:-.045em;white-space:nowrap}
@media(max-width:370px){.gBrandImage{width:29px!important;height:29px!important}.gBrandWord{font-size:18px}}
</style><link rel="stylesheet" href="assets/theme.css">
<meta property="og:image" content="https://cinelva.app/assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<script src="js/cinelva-movie-identity.js?v=20261107-movie-metadata"></script><script src="js/cinelva-discovery-shelves.js"></script>
<style id="cinelva-now-playing-style">
#nowPlaying{margin:20px 0 24px;padding:16px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line);min-width:0}
#nowPlaying .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
#nowPlaying h2{font-size:20px;margin:0 0 10px}#nowPlaying p,#nowPlaying time{font-size:12px;line-height:1.65;color:var(--text)}#nowPlaying a{color:inherit}#nowPlaying [data-now-controls]{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;margin:12px 0}#nowPlaying [hidden]{display:none!important}
#nowPlaying label{display:grid;gap:6px;font-size:12px;min-width:0}#nowPlaying input,#nowPlaying select{min-width:0;max-width:100%;width:100%;font:inherit;font-size:16px;padding:9px;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--text)}
#nowPlayingGrid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important}#nowPlayingGrid>.cinelva-discover-review-wrap{min-width:0;display:flex;flex-direction:column;gap:3px}#nowPlaying .presetCard{width:100%;max-width:none;display:block;text-decoration:none;flex:1;min-width:0;background:var(--panel)!important;color:var(--text)!important;border-color:var(--line)}#nowPlaying .presetCardTitle{overflow-wrap:anywhere}#nowPlaying .empty{grid-column:1/-1}
</style><style id="cinelva-discovery-mobile-containment">.wrap,.hero,.popularShelves,.presetShelf,.presetShelfGrid,.grid{width:100%;min-width:0;max-width:100%}.popularShelves{grid-template-columns:minmax(0,1fr)}.presets{width:100%;min-width:0;max-width:100%}</style></head><body><header class="gTop"><div class="wrap gNav"><a class="gBrand" href="cinelva/index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><form class="gSearchForm" action="cinelva/search.html"><input class="gSearch" name="search" type="search" placeholder="作品を検索" aria-label="作品を検索"><button class="gSearchBtn" aria-label="検索">⌕</button></form><button class="gMenuBtn" id="gMenuBtn" aria-label="メニュー"><span class="gMenuLines"></span></button></div></header><div class="gDrawerMask" id="gDrawerMask"></div><aside class="gDrawer" id="gDrawer">
 <div class="gDrawerHead"><a class="gBrand" href="cinelva/index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><button class="gDrawerClose" id="gDrawerClose" aria-label="閉じる">×</button></div>
 <a href="cinelva/index.html">カレンダー</a>
 <a href="cinelva/discover.html">映画を探す</a>
 <a href="cinelva/rankings.html">ランキング</a>
 <a href="cinelva/theaters.html">映画館を探す</a>
 <a href="cinelva/experience.html">上映方式</a>
 <a href="cinelva/my-cinemap.html">My Cinelva</a>
 <a href="../feedback.html">ご意見・ご要望</a>
</aside><main class="wrap"><section class="hero"><h1>見る映画を探す</h1><section id="nowPlaying" aria-labelledby="nowPlayingTitle">
<h2 id="nowPlayingTitle">上映中（全国）</h2>
<p class="sr-only" data-now-status role="status" aria-live="polite"></p>
<div data-now-controls hidden><label>作品名で絞り込む<input data-now-search type="search" placeholder="作品名" autocomplete="off"></label><label>並び順<select data-now-sort><option value="popular">人気順</option><option value="title">作品名順</option></select></label></div>
<div data-now-grid class="presetShelfGrid" id="nowPlayingGrid"></div><button data-now-more type="button" class="chip" hidden aria-expanded="false">すべて表示</button>
</section><div class="presets" aria-label="おすすめの切り口"><button class="preset active" data-p="rated">高評価</button><button class="preset" data-p="classic">名作</button><button class="preset" data-p="hidden">隠れた良作</button><button class="preset" data-p="recentbest">近年の傑作</button><button class="preset" data-p="history">史実・実話</button><button class="preset" data-p="short">100分以内</button><button class="preset" data-p="long">2時間超の大作</button><button class="preset" data-p="think">考察したくなる</button><button class="preset" data-p="tension">緊張感</button><button class="preset" data-p="visual">映像を楽しむ</button><button class="preset" data-p="social">社会派</button><button class="preset" data-p="new">新作</button><button class="preset presetMore" id="presetMoreToggle" type="button">もっと見る ＋</button></div><div class="presets morePresets" id="morePresets" hidden><button class="preset" data-p="nineties">90年代名作</button><button class="preset" data-p="twoThousands">2000年代名作</button><button class="preset" data-p="cry">泣ける</button><button class="preset" data-p="laugh">笑える</button><button class="preset" data-p="music">音楽を楽しむ</button><button class="preset" data-p="crime">犯罪・サスペンス</button><button class="preset" data-p="sf">SFの傑作</button><button class="preset" data-p="horror">ホラーの傑作</button><button class="preset" data-p="animation">アニメの傑作</button><button class="preset" data-p="easy">気軽に観る</button><button class="preset" data-p="popular">話題作</button></div><div class="specialLinks"><button class="specialLink personExploreLink" id="openPersonExplorer" type="button">監督・キャストから探す</button><a class="specialLink" href="cinelva/rankings.html?axis=awards">受賞作から探す</a><a class="specialLink" href="cinelva/rankings.html">ランキングから探す</a></div></section><section class="popularShelves"><section class="presetShelf"><div class="presetShelfHead"><h2 id="theatricalShelfTitle">劇場で観る · 高評価</h2><div class="status" id="theatricalPopularStatus"></div></div><div class="presetShelfGrid" id="theatricalPopularGrid"></div></section><section class="presetShelf"><div class="presetShelfHead"><h2 id="streamingShelfTitle">配信で観る · 高評価</h2><div class="status" id="streamingPopularStatus"></div></div><div class="presetShelfGrid" id="streamingPopularGrid"></div></section></section><section class="personExploreIntro" id="personExploreIntro"><h2>監督・キャストから探す</h2><p>好きな作り手や俳優を起点に、その人が関わった作品をまとめて辿れます。</p><div class="personExploreChoices"><button class="personExploreChoice" type="button" data-person-focus="director">監督から探す<small>監督名を検索してフィルモグラフィーを見る</small></button><button class="personExploreChoice" type="button" data-person-focus="cast">キャストから探す<small>俳優名を検索して出演作品を見る</small></button></div></section><div class="exploreTabs"><button class="exploreTab active" data-explore-mode="filter">条件から探す</button><button class="exploreTab" data-explore-mode="concierge">AIで探す</button></div><div id="filterMode" class="explorePane"><section class="personProfile" id="personProfile"><div class="personProfileHead"><div><h2 class="personProfileName" id="personProfileName"></h2><div class="personProfileRole" id="personProfileRole"></div></div></div><div class="personRoleTabs" id="personRoleTabs"><button class="personRoleTab" type="button" data-person-role="director">監督作品</button><button class="personRoleTab" type="button" data-person-role="cast">出演作品</button></div><div class="personDecades" id="personDecades"><button class="personDecade active" type="button" data-person-decade="">すべて</button><button class="personDecade" type="button" data-person-decade="2020">2020年代</button><button class="personDecade" type="button" data-person-decade="2010">2010年代</button><button class="personDecade" type="button" data-person-decade="2000">2000年代</button><button class="personDecade" type="button" data-person-decade="older">1999年以前</button></div></section><section class="personMode" id="personMode"><div class="personModeKicker">作り手の作品をたどる</div><h2 id="personModeTitle"></h2><p id="personModeText"></p><div class="personModeActions" id="personModeActions"></div></section><section class="filters"><div class="label">ジャンル</div><div class="row" id="genres"></div><div class="label">条件</div><div class="conditionHint">年代・評価・上映時間・製作国・サブスクなど、複数の条件を組み合わせて検索できます。</div><div class="selects"><label>年代<select id="era"><option value="">すべて</option><option value="2020">2020年代</option><option value="2010">2010年代</option><option value="2000">2000年代</option><option value="1990">1990年代</option><option value="1980">1980年代</option><option value="1970">1970年代</option><option value="1960">1960年代</option><option value="1950">1950年代</option><option value="1940">1940年代</option><option value="1930">1930年代</option><option value="1920">1920年代</option></select></label><label>最低評価<select id="rating"><option value="">指定なし</option><option value="7">7.0+</option><option value="7.5">7.5+</option><option value="8">8.0+</option></select></label><label>上映時間<select id="runtime"><option value="">指定なし</option><option value="100">100分以内</option><option value="130">130分以内</option><option value="160">160分以内</option></select></label><label>製作国<select id="country"><option value="">すべて</option><option value="JP">日本</option><option value="US">アメリカ</option><option value="GB">イギリス</option><option value="FR">フランス</option><option value="KR">韓国</option><option value="IT">イタリア</option><option value="ES">スペイン</option><option value="DE">ドイツ</option><option value="IN">インド</option></select></label><label style="grid-column:1/-1">サブスク <span style="color:#777">複数選択可</span><div class="providerChecks" id="providerChecks"><label class="providerCheck"><input type="checkbox" value="8">Netflix</label><label class="providerCheck"><input type="checkbox" value="9">Prime Video</label><label class="providerCheck"><input type="checkbox" value="337">Disney+</label><label class="providerCheck"><input type="checkbox" value="84">U-NEXT</label><label class="providerCheck"><input type="checkbox" value="15">Hulu</label><label class="providerCheck"><input type="checkbox" value="350">Apple TV+</label></div></label><label class="personBox" id="directorPersonBox">監督から探す<input class="personInput" id="director" placeholder="例：ノーラン"><div class="suggest" id="directorSuggest" hidden></div></label><label class="personBox" id="castPersonBox">キャストから探す<input class="personInput" id="cast" placeholder="例：ブラッド・ピット"><div class="suggest" id="castSuggest" hidden></div></label></div><button class="apply" id="apply">この条件で探す</button></section><section id="conditionResults" hidden><div class="head"><h2 id="heading">条件検索の結果</h2><div class="status" id="status"></div></div><div class="resultTools" id="personResultTools" hidden><label>並び替え<select id="personSort"><option value="popularity.desc">人気順</option><option value="vote_average.desc">評価が高い順</option><option value="primary_release_date.desc">制作年 新しい順</option><option value="primary_release_date.asc">制作年 古い順</option><option value="title.asc">タイトル順</option></select></label></div><div class="grid" id="grid"></div><button class="more" id="more" style="display:none">もっと見る</button></section></div><section id="conciergeMode" class="explorePane concierge" hidden><div class="conciergeLead">観たい条件を言葉で入力すると、AIが作品カタログ・評価・スタッフ・日本の配信情報を横断して候補をすぐ出します。</div><div class="conciergeExamples"><button>インターステラーが好き。似た映画を5本</button><button>130分以内で評価の高いSF</button><button>U-NEXTで見られる重厚な映画</button><button>90分前後で後味がいい映画</button><button>雨の日に観たい静かな映画</button><button>映像美が圧倒的なSF</button><button>実話ベースで重い作品</button><button>家族と観られる高評価作品</button><button>2000年代の隠れた名作</button><button>Prime Videoで観られる犯罪映画</button><button>2時間超でも退屈しない大作</button><button>映画史的に重要な作品</button></div><div id="conciergeChat" class="conciergeChat"><div class="conciergeMsg ai">観たい条件を入力してください。すぐに候補を探します。</div></div><div class="conciergeInput"><input id="conciergeQ" maxlength="500" placeholder="例：映像が綺麗なSFを5本"><button id="conciergeSend">送信</button></div><div class="conditionHint" style="margin-top:8px">Cinelva/TMDBの作品データに基づく無料検索です。</div></section></main><div class="foot">Cinelva</div><script>
const API="https://cinelva-api.vongole-bianco-7.workers.dev",genres=[["すべて",""],["ドラマ","18"],["コメディ","35"],["アクション","28"],["SF","878"],["スリラー","53"],["ホラー","27"],["恋愛","10749"],["アニメ","16"],["犯罪","80"],["ドキュメンタリー","99"],["ファンタジー","14"]];let genre="",preset="rated",page=1,totalPages=1,items=[],presetItems=[],theatricalPopular=[],streamingPopular=[],theatricalSource=[],streamingSource=[],directorId="",castId="",currentPersonId="",currentPersonName="",currentPersonKind="",personDecade="";const $=s=>document.querySelector(s),E=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function genreUI(){$("#genres").innerHTML=genres.map(x=>'<button class="chip '+(x[1]===genre?"active":"")+'" data-g="'+x[1]+'">'+x[0]+'</button>').join("");document.querySelectorAll("[data-g]").forEach(b=>b.onclick=()=>{genre=b.dataset.g;genreUI()})}
function build(){let p=new URLSearchParams({page:String(page)}),era=$("#era").value,r=$("#rating").value,rt=$("#runtime").value,sort=$("#personSort")?.value||"popularity.desc";if(genre)p.set("genre",genre);if(era){p.set("from",era);p.set("to",String(+era+9))}if(r)p.set("rating",r);if(rt)p.set("runtime",rt);let country=$("#country").value,providers=[...document.querySelectorAll("#providerChecks input:checked")].map(x=>x.value);if(country)p.set("country",country);if(providers.length)p.set("provider",providers.join("|"));if(directorId)p.set("crew",directorId);if(castId)p.set("cast",castId);if((directorId||castId)&&personDecade){if(personDecade==="older")p.set("to","1999");else{p.set("from",personDecade);p.set("to",String(+personDecade+9))}}p.set("sort",sort);return p}
function buildPreset(which){let p=new URLSearchParams({page:"1",sort:"popularity.desc"});if(which==="rated"){p.set("rating","7.5");p.set("votes","500");p.set("sort","vote_average.desc")}if(which==="short"){p.set("runtime","100");p.set("votes","100")}if(which==="classic"){p.set("to","1999");p.set("rating","7.5");p.set("votes","500");p.set("sort","vote_average.desc")}if(which==="new"){p.set("from","2024");p.set("sort","primary_release_date.desc")}return p}
function discoverDate(m){return String(CinelvaDiscoveryShelves.displayDate(m)||'')}
function discoverYear(m){const match=discoverDate(m).match(/^(\d{4})/);return match?match[1]:''}
function discoverTitle(m){const title=String(m.title||'');const year=discoverYear(m);return year?title.replace(new RegExp('\\s*[（(]'+year+'[）)]$'),''):title}
function discoverMeta(m){const date=discoverDate(m),dateLabel=date?(/^\d{4}-\d{2}-\d{2}$/.test(date)?'日本公開日 '+date.replaceAll('-','/'):'日本公開年 '+date+'年'):'日本公開日未確認',runtime=Number(m.runtime||m.runtime_minutes||m.duration||0),runtimeLabel=Number.isFinite(runtime)&&runtime>0?runtime+'分':'上映時間未確認';return [dateLabel,runtimeLabel].filter(Boolean).join(' · ')}
function popularCardHtml(m,kind){const id=m.tmdbId||m.id||"",title=discoverTitle(m),year=discoverMeta(m),score=Number(m.score||0),poster=m.poster||"";return '<button class="presetCard" data-popular-kind="'+kind+'" data-popular-id="'+E(id)+'"><div class="presetCardPoster">'+(poster?'<img loading="lazy" src="'+E(poster)+'">':'')+'</div><div class="presetCardBody"><div class="presetCardTitle">'+E(title)+'</div><div class="presetCardMeta">'+E(year)+(score?' · ★ '+score.toFixed(1):'')+'</div></div></button>'}
function bindPopularClicks(){document.querySelectorAll("[data-popular-id]").forEach(b=>b.onclick=()=>{const list=b.dataset.popularKind==="theatrical"?theatricalPopular:streamingPopular,m=list.find(x=>String(x.tmdbId||x.id)===b.dataset.popularId);location.href="cinelva/search.html?"+new URLSearchParams({id:b.dataset.popularId,search:m?.title||""}).toString()})}
function renderPopularShelves(){$("#theatricalPopularGrid").innerHTML=theatricalPopular.slice(0,16).map(m=>popularCardHtml(m,"theatrical")).join("")||'<div class="empty">この条件で現在上映中の作品は見つかりませんでした。</div>';$("#streamingPopularGrid").innerHTML=streamingPopular.slice(0,16).map(m=>popularCardHtml(m,"streaming")).join("")||'<div class="empty">この条件で配信中の作品は見つかりませんでした。</div>';bindPopularClicks()}
function popularityValue(m){return Number(m.popularity||0)*1000+Number(m.votes||0)*10+Number(m.score||0)}
function dedupePopular(list){const seen=new Set();return list.filter(m=>{const k=String(m.tmdbId||m.id||m.title);if(!k||seen.has(k))return false;seen.add(k);return true})}
function isCurrentTheatrical(m){const raw=m.date||"";if(!raw)return false;const d=new Date(raw+"T00:00:00");if(Number.isNaN(d.getTime()))return false;const now=new Date(),start=new Date(now),end=new Date(now);start.setDate(start.getDate()-60);end.setDate(end.getDate()+21);return d>=start&&d<=end}
function hasAny(text,words){return words.some(x=>text.includes(x))}
function recMatch(m,axis){
 const score=Number(m.score||0),votes=Number(m.votes||0),runtime=Number(m.runtime||0),year=Number(m.year||0),now=new Date().getFullYear();
 const text=[m.title,m.originalTitle,m.overview,...(m.genres||[])].join(" ").toLowerCase();
 const genres=(m.genres||[]).join(" ").toLowerCase();
 if(axis==="rated")return score>=7.2&&votes>=20;
 if(axis==="classic")return year>0&&year<=2005&&score>=7&&votes>=20;
 if(axis==="hidden")return score>=7&&votes>=15&&votes<=1800;
 if(axis==="recentbest")return year>=now-5&&score>=7.2&&votes>=20;
 if(axis==="history")return /実話|実在|史実|実録|伝記|歴史|histor|biograph|based on (a )?true story/i.test(text);
 if(axis==="short")return runtime>0&&runtime<=100;
 if(axis==="long")return runtime>=135&&score>=6.5;
 if(axis==="think")return score>=6.5&&(hasAny(genres,["謎","ミステリー","サイエンスフィクション","science fiction","スリラー","thriller"])||hasAny(text,["記憶","時間","タイム","意識","夢","真相","謎","ループ","世界","現実","正体"]));
 if(axis==="tension")return score>=6.3&&hasAny(genres,["スリラー","thriller","犯罪","crime","ホラー","horror","アクション","action"]);
 if(axis==="visual")return score>=6.7&&(hasAny(genres,["サイエンスフィクション","science fiction","ファンタジー","fantasy","アニメーション","animation","アドベンチャー","adventure"])||hasAny(text,["映像","宇宙","自然","海","美しい","壮大","世界"]));
 if(axis==="social")return score>=6.5&&(hasAny(genres,["ドラマ","documentary","ドキュメンタリー","履歴","history"])&&hasAny(text,["社会","政治","差別","戦争","事件","家族","格差","労働","権力","国家","報道","裁判"]));
 if(axis==="new")return year>=now-1;
 if(axis==="nineties")return year>=1990&&year<=1999&&score>=7&&votes>=20;
 if(axis==="twoThousands")return year>=2000&&year<=2009&&score>=7&&votes>=20;
 if(axis==="cry")return score>=6.7&&(hasAny(genres,["ドラマ","ロマンス","romance"])&&hasAny(text,["家族","愛","別れ","死","病","人生","友情","母","父","娘","息子","再会"]));
 if(axis==="laugh")return score>=6.5&&hasAny(genres,["コメディ","comedy"]);
 if(axis==="music")return score>=6.5&&(hasAny(genres,["音楽","music"])||hasAny(text,["音楽","バンド","歌","ライブ","ミュージシャン","ピアノ","ジャズ","ロック"]));
 if(axis==="crime")return score>=6.6&&hasAny(genres,["犯罪","crime","スリラー","thriller","謎","mystery"]);
 if(axis==="sf")return score>=7&&hasAny(genres,["サイエンスフィクション","science fiction","sf"]);
 if(axis==="horror")return score>=6.5&&hasAny(genres,["ホラー","horror"]);
 if(axis==="animation")return score>=7&&hasAny(genres,["アニメーション","animation","アニメ"]);
 if(axis==="easy")return runtime>0&&runtime<=110&&score>=6.5&&!hasAny(genres,["ホラー","horror","戦争","war"]);
 if(axis==="popular")return Number(m.popularity||0)>0||votes>=100;
 return true
}
function recSort(axis){return (a,b)=>{if(axis==="new")return String(b.date||"").localeCompare(String(a.date||""))||popularityValue(b)-popularityValue(a);if(axis==="hidden"){const aFit=Math.abs(Number(a.votes||0)-400),bFit=Math.abs(Number(b.votes||0)-400);return Number(b.score||0)-Number(a.score||0)||aFit-bFit}if(axis==="popular"||axis==="short"||axis==="easy"||axis==="visual")return popularityValue(b)-popularityValue(a);return Number(b.score||0)-Number(a.score||0)||Number(b.votes||0)-Number(a.votes||0)||popularityValue(b)-popularityValue(a)}}
function applyRecommendationAxis(axis){const names={rated:"高評価",classic:"名作",hidden:"隠れた良作",recentbest:"近年の傑作",history:"史実・実話",short:"100分以内",long:"2時間超の大作",think:"考察したくなる",tension:"緊張感",visual:"映像を楽しむ",social:"社会派",new:"新作",nineties:"90年代名作",twoThousands:"2000年代名作",cry:"泣ける",laugh:"笑える",music:"音楽を楽しむ",crime:"犯罪・サスペンス",sf:"SFの傑作",horror:"ホラーの傑作",animation:"アニメの傑作",easy:"気軽に観る",popular:"話題作"},label=names[axis]||"おすすめ";theatricalPopular=dedupePopular(theatricalSource.filter(isCurrentTheatrical).filter(m=>recMatch(m,axis))).sort(recSort(axis));streamingPopular=dedupePopular(streamingSource.filter(m=>recMatch(m,axis))).sort(recSort(axis));$("#theatricalShelfTitle").textContent="劇場で観る · "+label;$("#streamingShelfTitle").textContent="配信で観る · "+label;$("#theatricalPopularStatus").textContent=theatricalPopular.length?theatricalPopular.length+"作品":"";$("#streamingPopularStatus").textContent=streamingPopular.length?streamingPopular.length+"作品":"";renderPopularShelves()}
async function localPopularFallback(){const [t,s]=await Promise.all([fetch("data/theatrical.json").then(r=>r.json()),fetch("data/streaming.json").then(r=>r.json())]);theatricalSource=dedupePopular((t.movies||[]).map(normalizeLocalMovie));streamingSource=dedupePopular((s.movies||[]).map(normalizeLocalMovie));applyRecommendationAxis(preset)}
async function loadPopularShelves(){$("#theatricalPopularStatus").textContent="読み込み中…";$("#streamingPopularStatus").textContent="読み込み中…";try{const r=await fetch(API+"/api/calendar",{cache:"no-store"});if(!r.ok)throw 0;const d=await r.json(),all=d.movies||[];theatricalSource=dedupePopular(all.filter(m=>m.event==="theatrical"||m.service==="劇場公開").map(normalizeLocalMovie));streamingSource=dedupePopular(all.filter(m=>m.event==="streaming").map(normalizeLocalMovie));if(!theatricalSource.length&&!streamingSource.length)throw 0;applyRecommendationAxis(preset)}catch{try{await localPopularFallback()}catch{$("#theatricalPopularStatus").textContent="取得できませんでした";$("#streamingPopularStatus").textContent="取得できませんでした"}}}
function normalizeLocalMovie(m){return {tmdbId:m.tmdbId||m.tmdb_id||m.id,title:m.title||m.name||m.original_title||"",originalTitle:m.original_title||"",overview:m.overview||"",genres:Array.isArray(m.genres)?m.genres:[],date:m.date||m.release_date||"",year:m.release_year||m.year||String(m.release_date||m.releaseDate||"").slice(0,4),score:m.score??m.vote_average??0,poster:m.poster||m.poster_url||(m.poster_path?"https://image.tmdb.org/t/p/w342"+m.poster_path:null),popularity:Number(m.popularity||0),votes:Number(m.votes||m.vote_count||0),runtime:Number(m.runtime||0)}}
async function load(reset=true){if(reset){page=1;items=[]}$("#status").textContent="読み込み中…";try{let res=await fetch(API+"/api/discover?"+build(),{cache:"no-store"});if(!res.ok)throw Error(res.status);let d=await res.json();totalPages=d.total_pages||1;items=items.concat(d.movies||[]);render();renderPersonProfile();$("#status").textContent=(d.total_results||items.length).toLocaleString()+"作品";$("#more").style.display=page<Math.min(totalPages,500)?"block":"none"}catch(e){$("#status").textContent="取得できませんでした";$("#grid").innerHTML='<div class="empty">作品データを取得できませんでした。</div>';$("#more").style.display="none"}}
function render(){$("#grid").innerHTML=items.map(m=>'<button class="card" data-id="'+m.tmdbId+'"><div class="poster">'+(m.poster?'<img loading="lazy" src="'+E(m.poster)+'">':'')+'</div><div class="body"><div class="title">'+E(discoverTitle(m))+'</div><div class="meta">'+E(discoverMeta(m))+" · 見た人の評価（TMDB） "+(Number(m.score)>0?(Number(m.score)/2).toFixed(1)+" / 5.0":"評価なし")+'</div></div></button>').join("")||'<div class="empty">条件に合う作品がありません。</div>';document.querySelectorAll("#grid .card").forEach(b=>b.onclick=()=>{const movie=items.find(x=>String(x.tmdbId)===b.dataset.id),p=new URLSearchParams({id:b.dataset.id,search:movie?.title||""});if(person){p.set("creator",personName||"");p.set("role",role||"");p.set("person",person||"")}location.href="cinelva/search.html?"+p.toString()})}
function focusPersonField(kind){const id=kind==="director"?"director":"cast",box=$("#"+(kind==="director"?"directorPersonBox":"castPersonBox")),input=$("#"+id);document.querySelectorAll(".personBox.personFocus").forEach(x=>x.classList.remove("personFocus"));box?.classList.add("personFocus");input?.focus();input?.scrollIntoView({behavior:"smooth",block:"center"});setTimeout(()=>box?.classList.remove("personFocus"),1400)}
function personCardHtml(m){return '<button class="personFeatureCard" data-person-movie="'+E(m.tmdbId||m.id||"")+'"><div class="poster">'+(m.poster?'<img loading="lazy" src="'+E(m.poster)+'">':'')+'</div><div class="body"><div class="title">'+E(discoverTitle(m))+'</div><div class="meta">'+E(discoverMeta(m))+' · ★ '+Number(m.score||0).toFixed(1)+'</div></div></button>'}
function renderPersonProfile(){const profile=$("#personProfile");if(!profile)return;const active=!!(currentPersonId&&(directorId||castId));profile.classList.toggle("show",active);if(!active)return;$("#personProfileName").textContent=currentPersonName||"人物";$("#personProfileRole").textContent=currentPersonKind==="director"?"監督作品を探索中":"出演作品を探索中";document.querySelectorAll("[data-person-role]").forEach(b=>b.classList.toggle("active",b.dataset.personRole===currentPersonKind));document.querySelectorAll("[data-person-decade]").forEach(b=>b.classList.toggle("active",b.dataset.personDecade===personDecade));}
function setPersonRole(kind){if(!currentPersonId)return;currentPersonKind=kind;if(kind==="director"){directorId=currentPersonId;castId=""}else{castId=currentPersonId;directorId=""}$("#heading").textContent=currentPersonName+(kind==="director"?"の監督作品":"の出演作品");load(true)}
function runPersonExplore(kind,id,name){currentPersonId=id;currentPersonName=name;currentPersonKind=kind;personDecade="";if(kind==="director"){directorId=id;castId="";$("#cast").value=""}else{castId=id;directorId="";$("#director").value=""}$("#conditionResults").hidden=false;$("#personResultTools").hidden=false;$("#heading").textContent=name+(kind==="director"?"の監督作品":"の出演作品");renderPersonProfile();load(true);$("#conditionResults").scrollIntoView({behavior:"smooth",block:"start"})}
async function people(inputId,boxId,kind){const el=$("#"+inputId),box=$("#"+boxId);let timer;el.oninput=()=>{if(kind==="director")directorId="";else castId="";clearTimeout(timer);const q=el.value.trim();if(q.length<2){box.hidden=true;return}timer=setTimeout(async()=>{try{const d=await (await fetch(API+"/api/people?q="+encodeURIComponent(q))).json();box.innerHTML=(d.people||[]).map(x=>'<button data-id="'+x.id+'" data-name="'+E(x.name)+'">'+E(x.name)+'<small>'+E(x.department||"")+(x.known_for?.length?" · "+E(x.known_for.join(" / ")):"")+'</small></button>').join("");box.hidden=!box.innerHTML;box.querySelectorAll("button").forEach(b=>b.onclick=()=>{el.value=b.dataset.name;box.hidden=true;runPersonExplore(kind,b.dataset.id,b.dataset.name)})}catch{box.hidden=true}},250)}}people("director","directorSuggest","director");people("cast","castSuggest","cast");const qp=new URLSearchParams(location.search),person=qp.get("person"),role=qp.get("role"),personName=qp.get("name"),fromId=qp.get("fromId"),fromTitle=qp.get("from");if(person){currentPersonId=person;currentPersonName=personName||"人物";currentPersonKind=(role==="監督"||role==="脚本"||role==="撮影"||role==="音楽"||role==="編集")?"director":"cast";if(role==="監督"||role==="脚本"||role==="撮影"||role==="音楽"||role==="編集"){directorId=person;$("#director").value=personName||""}else{castId=person;$("#cast").value=personName||""}const pm=$("#personMode"),label=role||"作り手",roleText={監督:"演出と作品全体の統括",脚本:"物語・台詞・構成",撮影:"画面・光・カメラ設計",音楽:"劇伴・音楽設計",編集:"時間・リズム・構成",出演:"演技・人物表現"}[label]||"この人物が関わった作品";pm.classList.add("show");$("#personModeTitle").textContent=(personName||"人物")+" · "+label;$("#personModeText").textContent=roleText+"という視点で、この人物のフィルモグラフィーを辿ります。";$("#personModeActions").innerHTML='<a href="cinelva/discover.html">通常の映画探索へ戻る</a>'+(fromId?'<a href="cinelva/critic.html?id='+encodeURIComponent(fromId)+'&search='+encodeURIComponent(fromTitle||'')+'">元の作品の批評へ戻る</a>':'');if(fromId||fromTitle){const origin=document.createElement("div");origin.className="originCard";origin.innerHTML='<strong>この作り手を辿った元の作品</strong>'+(fromId?'<a href="cinelva/search.html?id='+encodeURIComponent(fromId)+'">'+E(fromTitle||"作品詳細へ戻る")+'</a>':E(fromTitle||""));pm.appendChild(origin)};$("#heading").textContent=(personName||"人物")+"の作品";$("#conditionResults").hidden=false;$("#personResultTools").hidden=false;setTimeout(()=>load(true),0)}genreUI();document.querySelectorAll("[data-p]").forEach(b=>b.onclick=()=>{preset=b.dataset.p;document.querySelectorAll("[data-p]").forEach(x=>x.classList.toggle("active",x===b));applyRecommendationAxis(preset)});const moreToggle=$("#presetMoreToggle"),morePresets=$("#morePresets");if(moreToggle&&morePresets)moreToggle.onclick=()=>{const opening=morePresets.hidden;morePresets.hidden=!opening;moreToggle.textContent=opening?"閉じる −":"もっと見る ＋"};$("#apply").onclick=()=>{$("#conditionResults").hidden=false;$("#personResultTools").hidden=!(directorId||castId);$("#heading").textContent=directorId?($("#director").value+"の監督作品"):castId?($("#cast").value+"の出演作品"):"条件検索の結果";load(true)};$("#more").onclick=()=>{page++;load(false)};
function setExploreMode(mode){const concierge=mode==="concierge";$("#filterMode").hidden=concierge;$("#conciergeMode").hidden=!concierge;document.querySelectorAll("[data-explore-mode]").forEach(b=>b.classList.toggle("active",b.dataset.exploreMode===mode));const u=new URL(location.href);if(concierge)u.searchParams.set("mode","concierge");else u.searchParams.delete("mode");history.replaceState(null,"",u)}
document.querySelectorAll("[data-explore-mode]").forEach(b=>b.onclick=()=>setExploreMode(b.dataset.exploreMode));document.querySelectorAll("[data-person-focus]").forEach(b=>b.onclick=()=>{setExploreMode("filter");focusPersonField(b.dataset.personFocus)});const openPersonExplorer=$("#openPersonExplorer");if(openPersonExplorer)openPersonExplorer.onclick=()=>{setExploreMode("filter");$("#personExploreIntro")?.scrollIntoView({behavior:"smooth",block:"center"})};const personSort=$("#personSort");if(personSort)personSort.onchange=()=>{if(!$("#conditionResults").hidden&&items.length)load(true)};document.querySelectorAll("[data-person-role]").forEach(b=>b.onclick=()=>setPersonRole(b.dataset.personRole));document.querySelectorAll("[data-person-decade]").forEach(b=>b.onclick=()=>{if(!currentPersonId)return;personDecade=b.dataset.personDecade;load(true)});
const cq=$("#conciergeQ"),cs=$("#conciergeSend"),cc=$("#conciergeChat");function cmsg(text,kind){const d=document.createElement("div");d.className="conciergeMsg "+kind;d.textContent=text;cc.appendChild(d);cc.scrollTop=cc.scrollHeight;return d}
async function askConcierge(v){v=v.trim();if(!v||cs.disabled)return;cq.value="";cmsg(v,"user");cs.disabled=true;const wait=cmsg("作品データを調べています…","ai");try{const r=await fetch(API+"/api/agent",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:v})}),d=await r.json();wait.textContent=r.ok?d.answer:(r.status===503?"映画データAPIが現在利用できません。":"現在回答できません。");if(r.ok&&d.movies?.length){const box=document.createElement("div");box.className="conciergeMovies";d.movies.forEach(m=>{const a=document.createElement("a");a.className="conciergeMovie";a.href="cinelva/search.html?"+new URLSearchParams({id:String(m.tmdbId||m.id||""),search:m.title||""}).toString();if(m.poster){const im=document.createElement("img");im.src=m.poster;im.loading="lazy";a.appendChild(im)}const b=document.createElement("b");b.textContent=m.title+(m.year?" ("+m.year+")":"");a.appendChild(b);box.appendChild(a)});cc.appendChild(box);cc.scrollTop=cc.scrollHeight}}catch{wait.textContent="通信に失敗しました。"}finally{cs.disabled=false;cq.focus()}}
cs.onclick=()=>askConcierge(cq.value);cq.addEventListener("keydown",e=>{if(e.key==="Enter")askConcierge(cq.value)});document.querySelectorAll(".conciergeExamples button").forEach(b=>b.onclick=()=>askConcierge(b.textContent));
setExploreMode(new URLSearchParams(location.search).get("mode")==="concierge"?"concierge":"filter");loadPopularShelves();if(person){$("#conditionResults").hidden=false;load(true)}
</script><script>(()=>{const b=document.getElementById("gMenuBtn"),d=document.getElementById("gDrawer"),m=document.getElementById("gDrawerMask"),x=document.getElementById("gDrawerClose");if(!b||!d||!m)return;const o=()=>{d.classList.add("show");m.classList.add("show")},c=()=>{d.classList.remove("show");m.classList.remove("show")};b.onclick=o;m.onclick=c;if(x)x.onclick=c})();</script><script src="js/movie-grid-sort.js?v=20261024-concrete-sort" defer></script><script src="js/cinelva-library-records.js"></script><script src="js/cinelva-quick-rate.js?v=20261021-remove-tv-method"></script><script src="js/cinelva-now-playing.js?v=20261024-now-playing" defer></script><script src="js/cinelva-watch-providers.js?v=20261026-japan-providers"></script><script>CinelvaWatchProviders.mount({container:document.getElementById("providerChecks"),api:API});</script></body></html>
````

### `cinelva/index.html`

````text
<!doctype html>
<html lang="ja">
<head><base href="../"><meta name="robots" content="noindex,nofollow">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Cinelva</title>
<meta name="description" content="Cinelva｜映画の劇場公開、配信開始、テレビ放映、映画祭をまとめて確認できるカレンダー。">
<meta property="og:title" content="Cinelva｜映画の公開・配信カレンダー">
<meta property="og:description" content="映画の劇場公開、配信開始、テレビ放映、映画祭をまとめて確認できるカレンダー。">
<meta property="og:image" content="https://cinelva.app/assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<link rel="icon" href="../assets/cinelva_original_colors_transparent.png?v=20261023-clean" type="image/png">
<link rel="apple-touch-icon" href="../assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<link rel="manifest" href="../manifest.webmanifest">
<meta name="theme-color" content="#0a0c0f">
<script src="js/theme.js?v=20261023-frame-2"></script>
<style>
:root{--bg:#0a0a0a;--panel:#111;--panel2:#171717;--text:#f2f2f2;--muted:#888;--accent:#ef3f3f;--line:#262626}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic",Meiryo,sans-serif;font-size:14px;letter-spacing:0}
button,input{font:inherit}.modeTab,.chip,.heroAction,.gDrawer>a,.searchFilterBtn,.revivalEditorialLink{word-break:keep-all;white-space:nowrap}.wrap{max-width:1180px;margin:auto;padding:0 18px}.top{position:sticky;top:0;z-index:20;background:rgba(10,10,10,.97);border-bottom:1px solid var(--line)}
.nav{height:56px;display:flex;align-items:center;gap:12px}.menuBtn{margin-left:auto;width:38px;height:38px;border:0;background:transparent;color:var(--text);display:grid;place-items:center;padding:0}.menuLines,.menuLines:before,.menuLines:after{display:block;width:18px;height:1px;background:currentColor;content:""}.menuLines{position:relative}.menuLines:before{position:absolute;top:-6px}.menuLines:after{position:absolute;top:6px}.drawerMask{position:fixed;inset:0;background:#0008;z-index:80;display:none}.drawerMask.show{display:block}.drawer{position:fixed;top:0;right:0;height:100dvh;width:min(320px,84vw);background:#111318;border-left:1px solid var(--line);z-index:81;transform:translateX(100%);transition:.22s ease;padding:20px}.drawer.show{transform:translateX(0)}.drawerHead{display:flex;align-items:center;justify-content:space-between;margin-bottom:24px}.drawerClose{width:38px;height:38px;border:0;border-radius:50%;background:var(--panel2);color:var(--text);font-size:22px}.drawer a{display:block;color:var(--text);text-decoration:none;font-size:17px;font-weight:750;padding:14px 4px;border-bottom:1px solid var(--line)}.brand{font-weight:850;letter-spacing:-.035em;font-size:20px;color:var(--text);text-decoration:none}.brandA{position:relative;display:inline-block}
.search{margin-left:auto;background:var(--panel);border:1px solid var(--line);border-radius:6px;color:white;padding:9px 12px;width:min(280px,44vw);font-size:16px}.searchBox{position:relative;margin-left:auto;width:min(390px,56vw)}.searchRow{display:flex;gap:7px;align-items:center}.searchBox .search{margin-left:0;width:100%}.searchFilterBtn{height:36px;border:1px solid #d8d8d8;background:#fff;color:#333;border-radius:7px;padding:0 10px;font-size:11px;font-weight:700;white-space:nowrap}.searchFilterPanel{display:none;position:absolute;z-index:65;top:calc(100% + 7px);right:0;width:min(360px,88vw);background:#fff;border:1px solid #ddd;border-radius:9px;padding:12px;box-shadow:0 14px 32px #0002}.searchFilterPanel.show{display:block}.searchFilterGrid{display:grid;grid-template-columns:1.2fr .8fr .8fr;gap:8px}.searchFilterGrid label{display:grid;gap:5px;font-size:10px;color:#666}.searchFilterGrid select,.searchFilterGrid input{width:100%;height:34px;border:1px solid #d9d9d9;background:#fff;color:#171717;border-radius:6px;padding:0 8px}.searchResults{position:absolute;z-index:60;top:calc(100% + 7px);left:0;right:0;display:none;background:#17191e;border:1px solid var(--line);border-radius:7px;box-shadow:0 14px 32px #0009;max-height:60vh;overflow:auto}.searchResults.show{display:block}.searchResult{display:grid;grid-template-columns:38px 1fr;gap:9px;padding:8px;border-top:1px solid var(--line);cursor:pointer}.searchResult:first-child{border-top:0}.searchResult img,.searchResult .searchThumb{width:38px;aspect-ratio:2/3;object-fit:cover;border-radius:5px;background:#25272d}.searchResult b{display:block;font-size:12px;line-height:1.3}.searchResult span{display:block;font-size:10px;color:var(--muted);margin-top:3px}.searchEmpty{padding:12px;color:var(--muted);font-size:11px}
.hero{padding:24px 0 12px}.eyebrow{color:var(--muted);font-size:10px;font-weight:700;letter-spacing:.12em}.hero h1{font-size:clamp(26px,6vw,44px);line-height:1.08;font-weight:800;margin:6px 0 8px;max-width:760px}.hero p{color:var(--muted);max-width:620px;line-height:1.55;font-size:13px}
.modeTabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:8px 0 14px}.modeTab{border:1px solid var(--line);background:var(--panel);color:var(--text);padding:12px 5px;border-radius:7px;font-weight:700;font-size:13px;touch-action:manipulation}.modeTab.active{background:#2b1d20;color:#fff;border-color:var(--accent);box-shadow:inset 0 -3px 0 var(--accent),0 0 0 1px #ef3f3f55;font-weight:850}.chips{display:flex;gap:8px;overflow:auto;padding:8px 0 18px;scrollbar-width:none}.chip{white-space:nowrap;border:1px solid var(--line);background:var(--panel);color:var(--text);border-radius:6px;padding:9px 13px}.chip.active{background:var(--text);color:#111}
.section{padding:18px 0 34px}.sectionHead{display:flex;align-items:end;justify-content:space-between;gap:12px;margin-bottom:14px}.revivalEditorialLink{font-size:11px;color:#999;text-decoration:none;white-space:nowrap}.revivalEditorialLink:hover{color:#ddd}.section h2{font-size:20px;font-weight:800;margin:0;letter-spacing:-.01em}.small{color:var(--muted);font-size:13px}
.grid{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}.card{background:var(--panel);border:1px solid var(--line);border-radius:13px;overflow:hidden;cursor:pointer;transition:.18s}.card:hover{transform:translateY(-3px)}
.poster{aspect-ratio:2/3;background:linear-gradient(145deg,#30343d,#17191f);display:grid;place-items:center;color:#777;font:700 18px/1.35 inherit;text-align:center;overflow:hidden}.poster img{width:100%;height:100%;object-fit:cover;display:block}
.body{padding:8px}.title{font-weight:700;line-height:1.3;font-size:12px}.meta{display:flex;gap:7px;flex-wrap:wrap;margin-top:9px}.tag{font-size:10px;background:var(--panel2);padding:4px 6px;border-radius:6px;color:#d5d7dc}.score{color:var(--accent);font-weight:800}
.calendar{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:14px}.calHead{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}.calHead button{background:var(--panel2);color:white;border:0;border-radius:9px;padding:8px 12px}
.days,.dates{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.calendar.theatricalCompact .days,.calendar.theatricalCompact .dates{grid-template-columns:repeat(4,minmax(0,1fr))}.calendar.theatricalCompact .weekdayRange{display:flex;justify-content:space-between;gap:4px;font-size:9px;color:var(--muted);margin-bottom:4px}.calendar.theatricalCompact .weekdayRange b{font-size:10px;color:var(--text)}.days div{text-align:center;color:var(--muted);font-size:11px;padding:6px}.days div:nth-last-child(2){color:#6baeff;font-weight:800}.days div:last-child{color:#ff6577;font-weight:800}.day.saturday > b,.festivalDate.saturday{color:#6baeff!important}.day.sunday > b,.day.holiday > b,.festivalDate.sunday,.festivalDate.holiday{color:#ff6577!important}.calendar .weekdayRange b.holiday{color:#ff6577!important}.day.today.saturday > b{background:var(--accent);color:#6baeff!important}.day.today.sunday > b,.day.today.holiday > b{background:var(--accent);color:#e33e55!important}.day{min-height:184px;border:1px solid var(--line);border-radius:9px;padding:7px;font-size:12px}.day.dim{opacity:.25}.day.today{border:2px solid var(--accent);background:rgba(232,180,79,.10);box-shadow:0 0 0 1px rgba(232,180,79,.2) inset}.day.today b{background:var(--accent);color:#111;border-radius:6px;padding:2px 6px}.dot{display:block;margin-top:4px;padding:4px 5px;border-radius:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;cursor:pointer}.dot.theatrical{background:#6b3a3a}.dot.netflix{background:#7a1717}.dot.prime-video{background:#18527a}.dot.disney{background:#263f82}.dot.u-next{background:#563477}.dot.hulu{background:#23623d}.legend{display:flex;gap:7px;flex-wrap:wrap;margin:8px 0 12px}.legend span{font-size:11px;padding:5px 8px;border-radius:6px;display:inline-flex;align-items:center;gap:6px;width:auto!important;height:auto!important;line-height:1.2;white-space:nowrap;background:#1b1d22;border:1px solid var(--line)}.legend i{width:10px;height:10px;border-radius:50%;display:inline-block;flex:0 0 10px;box-shadow:0 0 0 1px #ffffff22}.legend .l-theatrical i{background:#6b3a3a}.legend .l-revival i{background:#7d5aa8}.legend .l-asa10 i{background:#c69232}.legend .l-netflix i{background:#7a1717}.legend .l-prime-video i{background:#18527a}.legend .l-disney i{background:#263f82}.legend .l-u-next i{background:#563477}.legend .l-hulu i{background:#23623d}.legend i.netflix{background:#7a1717!important}.legend i.prime-video{background:#18527a!important}.legend i.disney{background:#263f82!important}.legend i.u-next{background:#563477!important}.legend i.hulu{background:#23623d!important}.legend i.tv{background:#5a6472!important}.streamMovieService.tv{background:#4b5563}.calGroups{display:flex;flex-direction:column;gap:4px;margin-top:5px}.calGroup{position:relative;display:grid;grid-template-columns:1fr;gap:2px;padding:18px 2px 14px;border:2px solid transparent;border-radius:6px;overflow:hidden;cursor:pointer}.calGroupHead{display:flex;align-items:center;justify-content:flex-end;min-height:12px}.calPosters{display:flex;gap:2px;flex-wrap:wrap}.calGroup.theatrical{border-color:#6b3a3a}.calGroup.revival{border-color:#7d5aa8}.calGroup.asa10{border-color:#c69232}.calGroup.netflix{border-color:#7a1717}.calGroup.prime-video{border-color:#18527a}.calGroup.disney{border-color:#263f82}.calGroup.u-next{border-color:#563477}.calGroup.hulu{border-color:#23623d}.calGroup.tv{border-color:#765116}.calGroup.festival-domestic{border-color:#7b61d1}.calGroup.festival-overseas{border-color:#c65a8a}.calGroup.event-domestic{border-color:#b07a2d}.tag.revival{background:#5a4077}.tag.asa10{background:#6f521f}.tag.festival-domestic{background:#4a3b86}.tag.festival-overseas{background:#7f3557}.tag.event-domestic{background:#6e4b1e}.calMissing{display:flex;align-items:center;justify-content:center;width:28px;height:42px;aspect-ratio:2/3;min-width:0;min-height:0;padding:0;overflow:hidden;flex:0 0 auto;border-radius:4px;background:#24272e;color:#888e9b}.calMissing svg{width:70%;height:70%;max-height:100%;opacity:.6}.calendar.festivalMode .dates{display:block}.festivalCover{width:100%;aspect-ratio:2/3;display:flex;flex-direction:column;justify-content:flex-end;padding:12px;background:linear-gradient(145deg,#29213c,#15161b 58%,#40253b);color:#fff;overflow:hidden}.festivalCover b{font-size:15px;line-height:1.25}.festivalCover span{margin-top:7px;font-size:10px;color:#d8d2df}.calendar{background:#0b0b0c}.calendar .dates{padding:0;background:transparent;border:0;border-radius:0}.streamingWeeks{grid-column:1/-1;width:100%;display:flex;flex-direction:column;gap:14px}.streamingWeekBlock.isCurrentWeek{scroll-margin-top:8px}.weekGroups{display:flex;flex-direction:column;gap:12px}.weekGroup{border-top:1px solid #2d3036;padding-top:9px}.weekGroup:first-child{border-top:0;padding-top:0}.weekGroupHead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 7px}.weekGroupTitle{font-size:10px;font-weight:900;letter-spacing:.02em}.weekGroupCount{font-size:9px;color:var(--muted)}.streamingWeekBlock{width:100%}.streamingWeekLabel{font-size:12px;font-weight:850;color:var(--muted);margin:0 0 6px 2px}.streamingWeekFrame{width:100%;border:1px solid var(--line);border-radius:7px;padding:10px;background:var(--panel)}.streamingWeekMovies{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:7px}.streamMovie{cursor:pointer;min-width:0}.streamMoviePoster{position:relative;aspect-ratio:2/3;border-radius:7px;overflow:hidden;background:#222}.streamMoviePoster img{width:100%;height:100%;object-fit:cover;display:block}.streamMovieDate{position:absolute;left:4px;top:4px;background:rgba(0,0,0,.82);color:#fff;border-radius:6px;padding:3px 6px;font-size:9px;font-weight:900}.streamMovieService{display:inline-flex;align-items:center;max-width:100%;font-size:9px;font-weight:900;color:#fff;margin-top:5px;padding:3px 6px;border-radius:6px;background:#444;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.streamMovieService.netflix{background:#7a1717}.streamMovieService.prime-video{background:#18527a}.streamMovieService.disney{background:#263f82}.streamMovieService.u-next{background:#563477}.streamMovieService.hulu{background:#23623d}.streamMovieService.theatrical{background:#6b3a3a}.streamMovieService.revival{background:#5a4077}.streamMovieService.asa10{background:#6f521f}.theatricalPosterFallback{width:100%;height:100%;display:flex;align-items:flex-end;padding:8px;background:linear-gradient(145deg,#292929,#151515);font-size:10px;font-weight:800;line-height:1.3;color:#ddd}.streamMovieAvail{display:flex;flex-wrap:wrap;gap:3px;margin-top:4px}.streamMovieAvail span{font-size:8px;border:1px solid var(--line);border-radius:6px;padding:2px 5px;color:#c9ccd3;background:#1a1c21}.streamMovieTitle{font-size:10px;line-height:1.3;margin-top:4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.tvWeekMovies{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.tvMovie{cursor:pointer;min-width:0;border:1px solid var(--line);border-radius:9px;padding:8px;background:#1b1d22;display:grid;grid-template-columns:72px 1fr;gap:8px}.tvMoviePoster{width:72px;aspect-ratio:2/3;border-radius:7px;overflow:hidden;background:#24272e}.tvMoviePoster img{width:100%;height:100%;object-fit:cover;display:block}.tvMovieBody{min-width:0}.tvMovieTop{display:flex;justify-content:space-between;gap:8px;align-items:center}.tvMovieDate{font-size:10px;font-weight:900;color:#fff}.tvMovieTime{font-size:10px;color:#e2c66b;font-weight:800}.tvMovieChannel{display:inline-block;margin-top:7px;font-size:10px;font-weight:850;padding:3px 6px;border-radius:6px;background:#493814;color:#f6dda0}.tvMovieProgram{font-size:11px;font-weight:800;line-height:1.35;margin-top:6px;color:#f0f1f4}.tvMovieTitle{font-size:10px;line-height:1.35;margin-top:4px;color:#cfd2d8}.tvMovieStatus{margin-top:5px;font-size:9px;color:var(--muted);display:flex;align-items:center;gap:5px;flex-wrap:wrap}.tvFirstBadge{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:18px;padding:0 6px;border-radius:6px;border:1px solid #d3a72c;color:#f0d58f;background:#2c2618;font-size:9px;font-weight:900;line-height:1}.tvStatusMuted{color:var(--muted)}@media(max-width:760px){.tvWeekMovies{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}.tvMovie{display:block;padding:5px}.tvMoviePoster{width:100%;aspect-ratio:2/3}.tvMovieTop{margin-top:5px;display:block}.tvMovieDate,.tvMovieTime{display:block;font-size:8px}.tvMovieChannel{font-size:8px;margin-top:4px;padding:2px 4px}.tvMovieProgram{font-size:9px;margin-top:4px}.tvMovieTitle{font-size:8px}.tvMovieStatus{font-size:7px}.tvFirstBadge{min-width:18px;height:15px;font-size:7px;padding:0 4px}}.legendStatus{gap:5px!important}.legendStatus .tvFirstBadge{margin:0}
.festivalWeek{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;margin-bottom:5px;align-items:stretch}.festivalDate{min-height:48px;border:1px solid var(--line);border-radius:8px;padding:5px;font-size:10px;color:var(--muted);background:var(--panel)}.festivalDate.dim{opacity:.28}.festivalDate.today{border-color:var(--accent);color:var(--text)}.festivalSpan{min-height:26px;height:26px;align-self:start;z-index:2;border:2px solid;border-radius:6px;padding:4px 6px;font-size:10px;line-height:15px;font-weight:800;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;cursor:pointer;background:#171920;min-width:0}.festivalSpan.domestic{border-color:#7b61d1}.festivalSpan.overseas{border-color:#c65a8a}.festivalSpan.event{border-color:#b07a2d}.festivalSpan.cont{color:#d9dce2;background:#15171c}.detailScore{display:flex;gap:10px;flex-wrap:wrap;margin:0 0 14px}.detailScore .scorePill{border:1px solid #6e5a2f;background:#2c2618;border-radius:6px;padding:7px 10px;font-size:14px;font-weight:850;color:#f0d58f}.detailSection{margin:12px 0;padding:13px 14px;border:1px solid var(--line);border-radius:7px;background:var(--panel2)}.detailSection h3{font-size:14px;margin:0 0 9px}.watchSummaryGrid{display:flex;flex-direction:column;gap:0}.watchSummaryRow{display:grid;grid-template-columns:74px 1fr;gap:10px;padding:9px 0;border-top:1px solid var(--line);align-items:start}.watchSummaryRow:first-child{border-top:0;padding-top:0}.watchSummaryLabel{font-size:11px;font-weight:850;color:var(--muted)}.watchSummaryValue{font-size:12px;line-height:1.55}.watchSummaryValue b{font-size:12px}.watchSummaryValue .small{font-size:10px}.compactDetails{margin-top:8px}.compactDetails summary{font-size:11px;color:var(--muted);cursor:pointer}.compactDetails[open] summary{margin-bottom:8px}.detailSection.info{border-left:4px solid #6c7480}.detailSection.release{border-left:4px solid #4d78a8;background:#18202a}.detailSection.streaming{border-left:4px solid #4c8b68;background:#17231c}.detailSection.tv{border-left:4px solid #9b7630;background:#241f16}.detailSection.location{border-left:4px solid #8a5d98;background:#221a25}.detailSection.history{border-left:4px solid #676d78}.detailSection.story{border-left:4px solid #547082;background:#182026}.detailSection.theater{border-left:4px solid #a14f4f;background:#261a1a}.detailSection.linksSec{border-left:4px solid #777;background:#1b1d22}.detailSection.deepDive{border-left:4px solid #8d6bb3;background:#1b1721}.deepDiveActions{display:flex;gap:8px;flex-wrap:wrap}.deepDiveActions a{display:inline-flex;align-items:center;border:1px solid #4a3f55;border-radius:7px;padding:9px 11px;color:#eee;text-decoration:none;font-size:11px;font-weight:800}.detailSection .links{margin-top:4px}.locationList{display:flex;flex-direction:column;gap:8px;margin:10px 0 18px}.locationCard{border:1px solid var(--line);background:var(--panel2);border-radius:6px;padding:10px 11px}.locationCard b{display:block;font-size:13px}.locationCard .small{line-height:1.5}.locationLinks{display:flex;gap:8px;flex-wrap:wrap;margin-top:7px}.locationLinks a{font-size:11px;color:var(--accent);text-decoration:none}.historyList{display:flex;flex-direction:column;gap:6px;margin:10px 0 20px}.historyEntry{padding:9px 10px;border:1px solid var(--line);background:var(--panel2);border-radius:9px;font-size:12px;line-height:1.5}.historyEntry small{color:var(--muted);font-size:11px}.historyEntry a{color:var(--accent)}.theaterRegion{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:10px 0}.theaterRegion label{font-size:12px;color:var(--muted)}.theaterRegion select{min-width:140px;max-width:100%;padding:9px 10px;border:1px solid var(--line);background:var(--panel2);border-radius:9px;color:var(--text);font-size:14px}.theaterMore{margin:9px 0;padding:9px 13px;border:1px solid var(--line);background:var(--panel2);color:var(--text);border-radius:9px;font-weight:700}.theaterSchedules{display:flex;flex-direction:column;gap:6px;margin-top:8px}.theaterBox{border-top:1px solid var(--line);padding:9px 2px}.theaterHead{display:flex;justify-content:space-between;gap:8px;align-items:baseline}.theaterName{font-weight:850;font-size:13px}.showDate{font-size:11px;font-weight:800;color:#d8dbe3;margin-top:8px}.screenGroup{display:grid;grid-template-columns:minmax(76px,auto) 1fr;gap:7px;align-items:start;margin-top:5px}.screenName{font-size:10px;color:var(--muted);padding-top:5px}.showTimes{display:flex;flex-wrap:wrap;gap:4px}.showTime{font-size:11px;font-weight:800;background:#0f1115;border:1px solid var(--line);border-radius:7px;padding:4px 6px}.tag.tv-first{background:#2c2618;color:#f0d58f;border:1px solid #d3a72c}.tag.tv-repeat,.tag.tv-unknown{background:#252525;color:#999;border:1px solid #444}.calGroup img{width:28px;height:42px;object-fit:cover;border-radius:4px;flex:0 0 auto}.calCount{font-size:9px;font-weight:800;color:var(--text);padding:0 2px;white-space:nowrap}
.empty{text-align:center;padding:50px 20px;color:var(--muted);grid-column:1/-1}.notice{border:1px dashed #575d69;border-radius:7px;padding:12px 14px;color:var(--muted);font-size:12px;line-height:1.5;margin:4px 0 22px}
.detailHero{margin:0 -4px 14px;padding:14px 14px 13px;border-radius:8px;background:linear-gradient(145deg,#20242d,#17191f);border:1px solid #343944}.detailHero h2{margin:6px 0 8px;font-size:25px;line-height:1.2}.detailRatings{display:flex;gap:8px;flex-wrap:wrap}.detailRating{padding:6px 9px;border-radius:6px;background:#121419;border:1px solid #3a3f49;font-size:14px;font-weight:850}.detailSection{margin:12px 0;padding:13px 14px;border:1px solid var(--line);border-radius:13px;background:#1d2026}.detailSection h3{margin:0 0 9px;font-size:15px}.detailSection p{margin:7px 0;line-height:1.6}.detailSection.release{background:#201f19;border-color:#54472c}.detailSection.streaming{background:#182126;border-color:#284a59}.detailSection.tv{background:#221d18;border-color:#5a4326}.detailSection.location{background:#201b27;border-color:#4a365d}.detailSection.history{background:#1b2026;border-color:#35424f}.detailSection.story{background:#1c1e22}.detailSection.actions{background:transparent;padding:4px 0 0;border:0}.detailSection.theaters{background:#191d22;border-color:#3b4652;margin-top:18px}.detailMeta{font-size:12px;color:var(--muted);line-height:1.65}.detailKicker{font-size:10px;letter-spacing:.13em;color:var(--muted);font-weight:800}.detailLabel{font-size:11px;color:var(--muted);margin-bottom:3px}.modal{position:fixed;inset:0;background:#000b;z-index:50;display:none;align-items:flex-end;justify-content:center;overscroll-behavior:contain}.modal.show{display:flex}.sheet{position:relative;width:min(650px,100%);max-height:88dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;background:#181a20;border-radius:22px 22px 0 0;padding:22px}.modalOpen{overflow:hidden;position:fixed;width:100%;left:0;right:0}.close{position:sticky;top:0;z-index:10;float:right;background:#292d35;border:1px solid #444a55;color:white;border-radius:50%;width:42px;height:42px;box-shadow:0 4px 14px #0009}.links{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px}.links a{color:#111;background:var(--text);text-decoration:none;border-radius:6px;padding:10px 13px;font-weight:750}.filmography{display:flex;gap:10px;overflow:auto;padding:6px 0 4px;scrollbar-width:none}.filmItem{min-width:108px;width:108px}.filmItem img{width:108px;aspect-ratio:2/3;object-fit:cover;border-radius:8px;background:#222;display:block}.filmItem b{display:block;font-size:12px;line-height:1.35;margin-top:5px}.rankGrid{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}.rankCard{background:var(--panel);border:1px solid var(--line);border-radius:7px;overflow:hidden}.rankCard img{width:100%;aspect-ratio:2/3;object-fit:cover;display:block;background:#222}.rankBody{padding:8px}.rankNo{color:var(--accent);font-weight:900;font-size:12px}.countBadge.tv{background:#765116}.legend .l-tv i{background:#765116}
@media(max-width:760px){.tvWeekMovies{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}.tvMovie{padding:7px}.streamingWeeks{gap:12px}.streamingWeekFrame{padding:8px}.streamingWeekMovies{grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.streamMovieDate{font-size:8px;padding:2px 5px}.streamMovieService{font-size:8px}.streamMovieTitle{font-size:9px}.streamingWeekLabel{font-size:11px}.festivalCover{aspect-ratio:3/2;min-height:120px}.wrap{padding:0 12px}.grid{grid-template-columns:repeat(3,1fr);gap:5px}.card{border-radius:6px}.body{padding:6px}.title{font-size:11px}.tag{font-size:9px;padding:3px 5px}.section{padding:14px 0 24px}.hero{padding:18px 0 8px}.modeTabs{gap:6px}.modeTab{font-size:13px;padding:10px 5px}.chips{padding:5px 0 12px}.chip{padding:7px 10px;font-size:12px}.calendar{padding:10px;border-radius:8px}.rankGrid{grid-template-columns:repeat(3,1fr)}.hero{padding-top:28px}.day{min-height:164px;padding:4px}.calGroups{gap:3px}.calGroup{gap:2px;padding:14px 2px 12px;border-width:1.5px;border-radius:4px}.calGroupHead{display:none}.calPosters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px}.calGroup img{width:100%;height:auto;aspect-ratio:2/3;object-fit:cover}.calPosters .calMissing{width:100%;height:auto;aspect-ratio:2/3;min-height:0;flex:initial}.calTotal{position:absolute;top:2px;right:2px;min-width:17px;height:17px;padding:0 4px;border-radius:6px;background:rgba(0,0,0,.72);color:#fff;font-size:9px;font-weight:800;display:flex;align-items:center;justify-content:center;line-height:1}.calHidden{position:absolute;right:3px;bottom:2px;font-size:9px;font-weight:800;color:var(--muted);line-height:1}.dot{font-size:0;width:6px;height:6px;border-radius:50%;padding:0;background:var(--accent)}}

/* Cinemap visual pass: flatter, quieter, editorial rather than dashboard-like */
body{background:#090909}
.wrap{max-width:1240px}
.top{background:#fff;border-bottom:1px solid #e9e9e9}
.nav{height:54px}
.hero{padding:22px 0 8px;border-bottom:0}
.hero h1{font-size:20px;line-height:1.2;font-weight:700;letter-spacing:-.02em;margin:0 0 14px}
.modeTabs{display:flex;gap:22px;margin:0 0 8px;border-bottom:1px solid var(--line)}
.modeTab{flex:0 0 auto;border:0;background:transparent;padding:11px 0 10px;border-radius:0;color:var(--muted);font-weight:600}
.modeTab.active{background:transparent;color:var(--text);border:0;box-shadow:inset 0 -1px 0 var(--text);font-weight:700}
.chips{gap:6px;padding:8px 0 16px}
.chip{background:transparent;border:1px solid #2b2b2b;padding:7px 10px;color:#aaa}
.chip.active{background:#f0f0f0;color:#111;border-color:#f0f0f0}
.section{padding:14px 0 30px}
.sectionHead{margin-bottom:10px}
.section h2{font-size:15px;font-weight:700;letter-spacing:0}
.grid{gap:14px 10px}
.card{background:transparent;border:0;border-radius:0;transition:none}
.card:hover{transform:none}
.poster{background:#161616;border-radius:2px}
.body{padding:7px 0 0}
.title{font-size:12px;font-weight:600}
.meta{margin-top:5px;gap:5px}
.tag{background:transparent;border:1px solid #292929;color:#8f8f8f;padding:2px 5px;border-radius:3px}
.score{color:#aaa;font-weight:600}
.calendar{background:transparent;border:0;border-radius:0;padding:0}
.calHead{padding:2px 0 10px;border-bottom:1px solid var(--line);margin-bottom:8px}
.calHead button{background:transparent;border:1px solid var(--line);border-radius:4px;padding:7px 10px}
.day{border:1px solid #222;border-radius:3px;background:#0d0d0d}
.day.today{border:1px solid #666;background:#101010;box-shadow:none}
.day.today b{background:transparent;color:var(--text);padding:0}
.dot{border-radius:2px}
.detailSection{background:transparent!important;border:0!important;border-top:1px solid var(--line)!important;border-radius:0!important;padding:14px 0!important;margin:0!important}
.detailSection:first-of-type{border-top:0!important}
.detailSection.info,.detailSection.release,.detailSection.streaming,.detailSection.tv,.detailSection.location,.detailSection.history,.detailSection.story,.detailSection.theater,.detailSection.linksSec{border-left:0!important}
.detailSection h3{font-size:13px;font-weight:700;margin-bottom:10px}
.contextGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.contextCard{border:1px solid #292929;border-radius:5px;padding:10px;display:grid;gap:5px}
.contextCard b{font-size:11px}.contextCard span{font-size:11px;color:#aaa;line-height:1.55}
.traceGroup{margin-top:16px}.traceTitle{display:block;font-size:12px;margin-bottom:9px;color:#ddd}
.timelineHead{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:6px}.timelineHead h3{font-size:17px;margin:2px 0 0}.movieTimeline{margin-top:8px}.timelineItem{display:grid;grid-template-columns:18px 1fr;gap:10px;min-height:72px}.timelineRail{position:relative}.timelineRail:before{content:"";position:absolute;left:7px;top:0;bottom:0;width:1px;background:#333}.timelineRail i{position:absolute;left:3px;top:7px;width:9px;height:9px;border-radius:50%;background:#ddd;border:2px solid #101010;z-index:1}.timelineBody{padding:0 0 19px}.timelineMeta{display:flex;align-items:center;gap:8px;margin-bottom:4px}.timelineMeta time{font-size:11px;color:#ddd;font-variant-numeric:tabular-nums}.timelineMeta span{font-size:9px;letter-spacing:.08em;color:#888}.timelineBody>b{font-size:13px}.timelineNote{margin-top:5px;color:#777}.timelineCaution{margin:5px 0 0;color:#777;line-height:1.6}
@media(max-width:600px){.contextGrid{grid-template-columns:1fr}}
.sheet{background:#101010;border-radius:10px 10px 0 0;padding:20px 18px}
.close{background:transparent;border:1px solid var(--line);box-shadow:none;border-radius:50%;width:36px;height:36px}
.links{margin-top:10px}
.links a{background:transparent;color:var(--text);border:1px solid #343434;border-radius:4px;padding:8px 10px;font-weight:600}
.historyEntry,.locationCard,.theaterBox{background:transparent!important;border:1px solid #272727!important;border-radius:4px!important}
.watchSummaryRow{padding:10px 0}
.watchSummaryLabel{font-weight:600}
.search{background:transparent;border-color:#292929;border-radius:4px}
.searchResults{background:#111;border-color:#292929;border-radius:4px}
.drawer{background:#0d0d0d}
.drawerClose{background:transparent;border:1px solid var(--line)}
@media(max-width:760px){
  .heroActions{grid-template-columns:repeat(2,minmax(0,1fr))}.heroAction{min-height:42px;height:auto;padding:9px 10px;font-size:10.5px}.heroAction:last-child:nth-child(odd){grid-column:auto}
  .wrap{padding:0 14px}
  .hero{padding-top:16px}
  .hero h1{font-size:18px}
  .modeTabs{gap:16px;overflow-x:auto;scrollbar-width:none}
  .modeTab{font-size:12px;white-space:nowrap}
  .grid{gap:12px 8px}
  .sheet{border-radius:8px 8px 0 0}
}

.brand{display:flex;align-items:center;text-decoration:none;min-width:104px}
.brandLogo{display:block;width:auto;height:34px;object-fit:contain}
.top .brandLogo{height:32px}
.heroActions{margin-top:16px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.heroAction{display:flex;align-items:center;justify-content:space-between;gap:8px;text-decoration:none;font-weight:750;border-radius:9px;padding:10px 12px;border:1px solid #343434;color:#f5f5f5;background:#151515;min-width:0;min-height:46px;height:auto;font-size:11px;line-height:1.35;overflow:hidden}.heroAction:after{content:"›";font-size:18px;color:#aaa}
.heroAction.alt{background:#e8edf0}
.heroAction.ghost{background:#171717}.festivalHero{min-height:150px;border-radius:12px;padding:18px;display:flex;flex-direction:column;justify-content:flex-end;background:radial-gradient(circle at 80% 15%,#7b61d155,transparent 36%),linear-gradient(145deg,#18131f,#111);border:1px solid #342b43;margin:10px 0 16px;overflow:hidden}.festivalHero img{width:100%;max-height:260px;object-fit:cover;border-radius:8px;margin-bottom:12px}.festivalHero .festivalKind{font-size:11px;color:#cdbef5;font-weight:800;letter-spacing:.08em}.festivalHero .festivalVenue{font-size:12px;color:#aaa;margin-top:7px}

@media(max-width:600px){.brandLogo{display:block;width:auto;height:34px;object-fit:contain}.top .brandLogo{height:32px}}

/* Cinemap light header */
.top{background:#fff!important;border-bottom-color:#e7e7e7!important}
.top .search{color:#171717;background:#fff;border-color:#d8d8d8}
.top .search::placeholder{color:#777}
.top .menuBtn{color:#1b1b1b}
.top .brand{color:#111}

button.active,.chip.active,.dateBtn.active{background:#f4f4f4!important;color:#111!important;border-color:#f4f4f4!important}.modeTab.active{background:#2b1d20!important;color:#fff!important;border-color:var(--accent)!important;box-shadow:inset 0 -3px 0 var(--accent),0 0 0 1px #ef3f3f55!important}
button.active *,.chip.active *,.dateBtn.active *{color:#111!important}.modeTab.active *{color:#fff!important}
@media(max-width:600px){.brandLogo{height:29px}.top .brandLogo{height:28px}}
.heroSearchWrap{margin-top:14px}.heroSearchWrap .searchBox{margin-left:0;width:min(560px,100%)}


/* unified Cinemap header v2 */
.gTop{position:sticky;top:0;z-index:90;background:rgba(9,9,9,.97);backdrop-filter:blur(14px);border-bottom:1px solid #262626}
.gTop .wrap{max-width:1180px;margin:auto;padding:0 18px}
.gNav{height:62px;display:flex;align-items:center;gap:12px}
.gBrand{display:flex;align-items:center;flex:0 0 auto;text-decoration:none}
.gLogo{display:block;height:31px;width:auto;max-width:170px;object-fit:contain}
.gSearchForm{margin-left:auto;display:flex;align-items:center;width:min(360px,42vw);height:36px;border:1px solid #333;border-radius:18px;background:#111;overflow:hidden}
.gSearch{min-width:0;flex:1;height:100%;border:0;outline:0;background:transparent;color:#f2f2f2;padding:0 4px 0 13px;font:inherit;font-size:13px}
.gSearch::placeholder{color:#777}
.gSearchBtn{width:38px;height:100%;border:0;background:transparent;color:#aaa;font-size:19px;display:grid;place-items:center}
.gMenuBtn{flex:0 0 auto;width:40px;height:40px;border:0;background:transparent;color:#f2f2f2;display:grid;place-items:center;padding:0}
.gMenuLines,.gMenuLines:before,.gMenuLines:after{display:block;width:19px;height:1px;background:currentColor;content:""}
.gMenuLines{position:relative}.gMenuLines:before{position:absolute;top:-6px}.gMenuLines:after{position:absolute;top:6px}
.gDrawerMask{position:fixed;inset:0;background:#0009;z-index:98;display:none}.gDrawerMask.show{display:block}
.gDrawer{position:fixed;top:0;right:0;height:100dvh;width:min(320px,84vw);background:#111318;border-left:1px solid #292929;z-index:99;transform:translateX(100%);transition:.22s ease;padding:20px}
.gDrawer.show{transform:translateX(0)}
.gDrawerHead{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}
.gDrawerClose{width:38px;height:38px;border:0;border-radius:50%;background:#1b1d22;color:#f2f2f2;font-size:22px}
.gDrawer>a{display:block;color:#f2f2f2;text-decoration:none;font-size:17px;font-weight:750;padding:14px 4px;border-bottom:1px solid #292929}
@media(max-width:600px){
 .gTop .wrap{padding:0 12px}.gNav{height:58px;gap:8px}.gLogo{height:27px;max-width:124px}
 .gSearchForm{width:auto;flex:1;min-width:0;height:34px}.gSearch{font-size:12px;padding-left:10px}.gSearchBtn{width:32px}
 .gMenuBtn{width:36px}
}


/* 2026-09-26 calendar UX fixes */
.tvWeekMovies{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:7px!important}
.tvMovie{min-width:0!important}
@media(max-width:760px){.tvWeekMovies{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:5px!important}.tvMovie{display:block!important;padding:5px!important}.tvMoviePoster{width:100%!important}.tvMovieProgram{font-size:9px!important;line-height:1.25}.tvMovieTitle{font-size:8px!important;line-height:1.25}}
.festivalSpan.cont{font-weight:850;opacity:.96}
.outdoorEventList{display:grid;gap:14px;margin-top:18px}.outdoorEventItem{border:1px solid #333;border-radius:10px;padding:14px;background:#171717}.outdoorEventItem h3{margin:7px 0}.outdoorFilmGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(105px,1fr));gap:9px;margin-top:12px}.outdoorFilmItem{display:block;text-decoration:none;color:inherit;border:1px solid #333;border-radius:7px;overflow:hidden}.outdoorFilmItem img,.outdoorFilmPlaceholder{width:100%;aspect-ratio:2/3;object-fit:cover;display:grid;place-items:center;background:#292929;color:#888}.outdoorFilmItem span{display:block;font-size:12px;padding:6px}
</style>
<style id="outdoor-film-light-contrast">html[data-theme="light"] .outdoorFilmGrid .outdoorFilmItem span,html[data-theme="light"] .outdoorFilmGrid .outdoorFilmPlaceholder{color:#292a27!important}.outdoorFilmPlaceholder{color:#f1f1f1}</style>
<style id="experience-fit-v1">
.experienceFitGrid{display:grid;gap:9px}.experienceFitCard{display:block;padding:13px 14px;border:1px solid #ffffff18;border-radius:14px;background:linear-gradient(135deg,#11161d,#0b0d11);color:inherit;text-decoration:none}.experienceFitCard span{display:flex;align-items:center;justify-content:space-between;gap:10px}.experienceFitCard b{font-size:15px}.experienceFitCard em{font-style:normal;font-size:11px;color:#aeb8c8;border:1px solid #ffffff18;border-radius:999px;padding:3px 8px}.experienceFitCard small{display:block;color:#b8c0cc;line-height:1.55;margin-top:7px}.experienceFitCard i{display:block;font-style:normal;font-size:12px;font-weight:800;margin-top:8px;color:#8dcfff}.experienceTheaterLink{display:block;margin-top:11px;padding:12px 14px;border-radius:12px;background:#ffffff0c;border:1px solid #ffffff16;color:#fff;text-decoration:none;font-weight:800;font-size:13px}

/* timeline integrated + format stars */
.timelineNow{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0 15px}.timelineNow>div{border:1px solid #2d3036;border-radius:7px;padding:9px 10px;background:#111}.timelineNow strong{display:block;font-size:10px;color:#ddd;margin-bottom:5px}.timelineNow span{display:block;font-size:10px;line-height:1.55;color:#aaa}.experienceFitCard.best{border-color:#75652f;background:linear-gradient(135deg,#191710,#0b0d11)}.experienceStars{font-style:normal!important;color:#f0c86a!important;border:0!important;padding:0!important;font-size:12px!important;letter-spacing:.03em!important}.experienceFitCard.best b:after{content:"  おすすめ";font-size:8px;color:#f0c86a;font-weight:700}
@media(max-width:600px){.timelineNow{grid-template-columns:1fr}}
</style><style id="cinelva-mobile-grid-patch">
@media(max-width:760px){
 .grid,.movieGrid,.filmGrid,.posterGrid,.cardsGrid,.theatricalGrid,.streamingGrid,.streamingWeekMovies{grid-template-columns:repeat(3,minmax(0,1fr))!important}
 .calendar.theatricalCompact .days,.calendar.theatricalCompact .dates{grid-template-columns:repeat(3,minmax(0,1fr))!important}
 .heroActions{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important}
 .heroAction{min-width:0!important;display:flex!important;align-items:center!important;justify-content:center!important;gap:5px!important;text-align:center!important;padding:10px 6px!important;font-size:11px!important;white-space:normal!important;overflow:visible!important}
 .heroAction:after{position:static!important;flex:0 0 auto;font-size:14px!important;line-height:1}
}
</style><script src="js/screening-model-v7.js"></script>
<style>
.posterMissing:after{content:"NO POSTER";font-size:11px;letter-spacing:.08em;color:#bbb;display:grid;place-items:center;min-height:110px}
/* movie-detail-mobile-overflow-v1 */
@media(max-width:760px){
  html,body{max-width:100%;overflow-x:hidden}
  .modal{max-width:100vw;overflow-x:hidden}
  .sheet{width:100%;max-width:100vw;min-width:0;overflow-x:hidden}
  #detail,#detail>*,.detailSection,.detailTop,.criticBody,.criticPanel,.relatedGroups,.traceGroup{min-width:0;max-width:100%}
  .filmography,.works,.criticMatrix{max-width:100%;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}
  .filmography,.works{touch-action:pan-x}
  .criticMatrixGrid{width:max-content}
}
</style>

<style id="cinemap-brand-v1">
/* Cinemap brandTagline: premium editorial identity */
.brand{
  color:#f4efe5!important;
  font-family:Georgia,"Times New Roman","Yu Mincho","Hiragino Mincho ProN",serif!important;
  font-size:22px!important;
  font-weight:500!important;
  letter-spacing:-.035em!important;
  line-height:.92!important;
  display:inline-flex!important;
  flex-direction:column!important;
  align-items:flex-start!important;
  justify-content:center!important;
  text-decoration:none!important;
  white-space:nowrap!important;
  min-width:max-content;
}
.brand::after{
  content:"EXPLORE CINEMA";
  display:block;
  margin-top:6px;
  padding-left:1px;
  color:#cdbfa9;
  font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Yu Gothic",Meiryo,sans-serif;
  font-size:5.8px;
  font-weight:650;
  line-height:1;
  letter-spacing:.28em;
}
.brandA:after{display:none!important}
.brandTagline{font-family:inherit}
@media(max-width:430px){
  .brand{font-size:20px!important}
  .brand::after{font-size:5.2px;letter-spacing:.22em;margin-top:5px}
}
</style>

<style id="cinemap-brand-image-v3">
/* Approved B brand is a fixed artwork asset. CSS only controls placement/size. */
.gBrand{display:inline-flex!important;align-items:center!important;justify-content:flex-start!important;flex:0 0 auto;min-width:0;text-decoration:none!important;line-height:0}
.gBrandImage{display:block;width:132px;height:auto;max-width:none}
.gNav{height:58px!important;gap:8px!important}
@media(max-width:430px){
  .gNav{height:56px!important;gap:8px!important}
  .gBrandImage{width:132px}
  .gSearchForm{height:33px!important}
}
@media(max-width:370px){.gBrandImage{width:118px}}
</style>
<style id="cinelva-wordmark">
.gBrand{gap:5px!important;line-height:1!important}
.gBrandImage{width:33px!important;height:33px!important;object-fit:contain!important;flex:none}
.gBrandWord{color:#f2dfbb;font:600 21px/1 Georgia,"Times New Roman",serif;letter-spacing:-.045em;white-space:nowrap}
@media(max-width:370px){.gBrandImage{width:29px!important;height:29px!important}.gBrandWord{font-size:18px}}
</style><link rel="stylesheet" href="assets/theme.css?v=20261108-movie-detail-contrast">
<link rel="canonical" href="https://cinelva.app/">
<style id="cinelva-modal-compact-20261017">
@media(max-width:760px){#detail .experienceFitGrid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important}#detail .experienceFitCard{min-width:0!important;padding:10px!important}#detail .experienceFitCard span{flex-wrap:wrap;gap:2px!important}#detail .experienceFitCard small{font-size:10px!important;line-height:1.5!important}#detail .experienceFitCard .small{font-size:10px!important}#detail .experienceFitCard .experienceStars{font-size:11px!important}}
#detail .experienceFitGrid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}#detail .history>summary{list-style:revert;min-height:44px;display:list-item;padding:12px}#detail .history .timelineSection{border:0;padding:10px 0}
</style><style id="cinelva-display-fixes">.experienceFitCard:has(.experienceStars[aria-label^="4"]),.experienceFitCard:has(.experienceStars[aria-label^="5"]){outline:2px solid #d6ae56;outline-offset:-2px;border-radius:12px}html[data-theme="light"] body,body[data-theme="light"]{color:#171717}html[data-theme="light"] .gBrand,body[data-theme="light"] .gBrand{background:transparent!important}html[data-theme="light"] .gBrand img,body[data-theme="light"] .gBrand img{background:transparent!important}</style><style id="cinelva-compact-formats">@media(min-width:400px){.experienceFitGrid{grid-template-columns:repeat(2,minmax(0,1fr))}.experienceFitCard{min-width:0;padding:10px}.experienceFitCard b{font-size:13px}.experienceFitCard small{font-size:11px}}.experienceFitCard.best{outline:2px solid #d6ae56;outline-offset:-2px}body:not(.dark) .gBrand{background:transparent!important}</style><script src="js/cinelva-data-quality.js"></script>
<style id="cinelva-calendar-card-frame-restore">
/* Restore the separation between individual movie tiles without adding tall gaps. */
.calendar .cinelva-rate-wrap{display:flex!important;flex-direction:column!important;gap:4px!important;min-width:0!important;height:100%!important}
.calendar .cinelva-rate-wrap>.card{border:1px solid #38383d!important;border-radius:9px!important;overflow:hidden!important;box-sizing:border-box!important;flex:1 1 auto!important;margin:0!important}
.calendar .cinelva-rate-wrap>.cinelva-rating-controls{margin:0!important;border:1px solid #38383d!important;border-radius:8px!important;flex:0 0 auto!important}
.calendar .cinelva-rate-wrap>.card .body{box-sizing:border-box!important}
</style>
<style id="cinelva-movie-row-alignment">
/* CINELVA shared movie-row alignment: equal columns, card heights and actions. */
.presetShelfGrid,#grid.grid,#grid.rankGrid,.rankGrid,.awardGrid{grid-template-columns:repeat(3,minmax(0,1fr))!important;align-items:stretch!important;grid-auto-flow:row!important;gap:9px!important}
.presetShelfGrid>.cinelva-discover-review-wrap,#grid>.cinelva-discover-review-wrap,#grid>.cinelva-rate-wrap,.rankGrid>.rankReviewWrap,.awardGrid>.awardCard{min-width:0!important;align-self:stretch!important;display:flex!important;flex-direction:column!important;height:100%!important}
.cinelva-discover-review-wrap>.presetCard,.cinelva-discover-review-wrap>.card,.cinelva-rate-wrap>.card,.rankReviewWrap>.rankCard{flex:1 1 auto!important;width:100%!important;min-width:0!important;max-width:none!important}
.presetShelfGrid .presetCardPoster,.cinelva-discover-review-wrap .poster,#grid .cinelva-rate-wrap .poster,.rankGrid .rankCard img,.awardGrid .awardPoster{width:100%!important;aspect-ratio:2/3!important;object-fit:cover!important;overflow:hidden!important}
.presetShelfGrid img,.cinelva-discover-review-wrap .poster img,#grid .cinelva-rate-wrap .poster img{display:block;width:100%;height:100%;object-fit:cover}
.cinelva-discover-review,.rankReviewWrap>[data-rank-review],.awardCard [data-rank-review]{margin-top:auto!important;width:100%!important;min-width:0!important;flex:0 0 auto!important}
.cinelva-rating-controls.cinelva-rating-controls-no-gauge{box-sizing:border-box!important;width:100%!important;min-width:0!important;margin:0!important}
</style><style id="outdoor-film-common-review">.outdoorFilmGrid>.outdoorFilmEntry{min-width:0;display:flex;flex-direction:column}.outdoorFilmEntry>.outdoorFilmItem{flex:1}.outdoorFilmReview{margin-top:auto;min-width:0}.outdoorScreeningTime{font-weight:700;color:#b9cde4}</style><style id="festival-details-list">.cinelvaFestivalDetails{display:grid;gap:12px;margin:20px 0}.cinelvaFestivalDetail{border:1px solid #34373c;background:#14171b;border-radius:10px;padding:14px}.cinelvaFestivalDetail h3{margin:7px 0}.cinelvaFestivalDetail p{margin:7px 0;line-height:1.6;color:#c5c9d0}.cinelvaFestivalDetail a{color:#8bc7ff}</style><script src="js/cinelva-movie-identity.js?v=20261107-movie-metadata"></script><link rel="stylesheet" href="assets/calendar-now-playing.css"><script src="js/cinelva-now-playing.js?v=20261024-now-playing"></script><script src="js/cinelva-calendar-now-playing.js?v=20261024-label"></script><script src="js/cinelva-official-offers.js?v=20261024-evidence"></script><style id="calendar-single-poster-size">.calPosters>.cinelva-now-thumb:only-child{width:64px;max-width:100%;align-self:start;margin:0 auto}.calPosters>.cinelva-now-thumb:only-child img{width:100%;height:auto;aspect-ratio:2/3;object-fit:cover}@media(max-width:760px){.calPosters>.cinelva-now-thumb:only-child{grid-column:1/-1;width:min(80%,72px);justify-self:center}.calPosters>.cinelva-now-thumb:only-child img{width:100%;height:auto;aspect-ratio:2/3;object-fit:cover}}</style></head>
<body>


<header class="gTop"><div class="wrap gNav">
 <a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a>
 <form class="gSearchForm" action="search.html" method="get">
  <input class="gSearch" name="search" type="search" placeholder="作品・映画館を検索" autocomplete="off" aria-label="作品・映画館を検索">
  <button class="gSearchBtn" type="submit" aria-label="検索">⌕</button>
 </form>
 <button class="gMenuBtn" id="gMenuBtn" aria-label="メニュー"><span class="gMenuLines" aria-hidden="true"></span></button>
</div></header>
<div class="gDrawerMask" id="gDrawerMask"></div>
<aside class="gDrawer" id="gDrawer">
 <div class="gDrawerHead"><a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><button class="gDrawerClose" id="gDrawerClose" aria-label="閉じる">×</button></div>
 <a href="index.html">カレンダー</a>
 <a href="discover.html">映画を探す</a>
 <a href="rankings.html">ランキング</a>
 <a href="theaters.html">映画館を探す</a>
 <a href="experience.html">上映方式</a>
 <a href="my-cinelva/">My Cinelva</a>
 <a href="../feedback.html">ご意見・ご要望</a>
</aside>
<main class="wrap">
<section class="hero"><h1>映画カレンダー</h1><div class="heroActions"><a href="discover.html" class="heroAction ghost">映画を探す</a><a href="theaters.html#discounts" class="heroAction ghost">映画館の割引比較</a><a href="experience.html" class="heroAction ghost">上映方式</a><a href="rankings.html" class="heroAction ghost">ランキング</a><a href="my-cinelva/" class="heroAction ghost">My Cinelva</a></div></section>
<div class="modeTabs"><button type="button" class="modeTab" data-mode="theatrical" onclick="setMode('theatrical')"> 劇場公開</button><button type="button" class="modeTab active" data-mode="streaming" onclick="setMode('streaming')"> 配信公開</button><button type="button" class="modeTab" data-mode="tv" onclick="setMode('tv')">テレビ放映</button><button type="button" class="modeTab" data-mode="festival" onclick="setMode('festival')">映画祭</button><button type="button" class="modeTab" data-mode="events" onclick="setMode('events')">イベント</button></div><div class="chips" id="chips"></div>
<section class="section"><div class="sectionHead"><h2>カレンダー</h2><a class="revivalEditorialLink" href="revivals.html">劇場公開の特集：再上映情報 →</a></div><div class="legend" id="legend"></div><div class="calendar"><div class="calHead"><button id="prev">‹</button><strong id="month"></strong><button id="next">›</button></div><div class="days" id="weekdays"><div>月</div><div>火</div><div>水</div><div>木</div><div>金</div><div>土</div><div>日</div></div><div class="dates" id="dates"></div></div></section>
<footer class="wrap small" style="padding:24px 18px 50px;line-height:1.7">This product uses the TMDB API but is not endorsed or certified by TMDB.<br>Streaming availability data is provided via TMDB watch providers and JustWatch.<br><a href="credits.html">Credits / Data Sources</a><br><span id="publicVersion" style="display:inline-block;margin-top:8px;color:#888;font-size:11px">Cinelva</span></footer></main>
<div class="modal" id="modal"><div class="sheet"><button class="close" id="close">×</button><div id="detail"></div></div></div>
<script src="js/calendar-context.js"></script><script src="js/calendar-dedupe.js"></script><script>
const STREAMING_SERVICES=["Netflix","Prime Video","Disney+","U-NEXT","Hulu","Apple TV+","ABEMA","Lemino","WOWOWオンデマンド"];
const services=["すべて","劇場公開",...STREAMING_SERVICES];
let outdoorEvents=[],movies=[],directors={},festivalEvents=[],theaterSchedules={},releaseHistory={records:[]},availabilitySnapshot={movies:{}},filmingLocations={movies:{}};
const savedMode=localStorage.getItem("cinemaNow.mode");
const savedActive=localStorage.getItem("cinemaNow.active");
let active=savedActive||"すべて", mode=["streaming","theatrical","tv","festival","events"].includes(savedMode)?savedMode:"theatrical", view=new Date(),streamRangeStart=null,theatricalRangeStart=null;
const calendarReturn=CinemapCalendarContext.initialCalendar(new URLSearchParams(location.search));if(calendarReturn){mode=calendarReturn.mode;view=new Date(calendarReturn.date+"T12:00:00")}
// Saved filters must never make the calendar appear empty after navigation/UI changes.
if(mode!=="streaming"&&active!=="すべて")active="すべて";
let runtimeMin=0,runtimeMax=0;
const $=s=>document.querySelector(s);
let modalScrollY=0;
function showModal(){modalScrollY=window.scrollY||document.documentElement.scrollTop||0;document.body.style.top="-"+modalScrollY+"px";document.body.classList.add("modalOpen");$("#modal").classList.add("show")}
function hideModal(){document.body.classList.remove("modalOpen");document.body.style.top="";$("#modal").classList.remove("show");window.scrollTo(0,modalScrollY)}
function runtimeOk(m){if(!runtimeMin&&!runtimeMax)return true;let r=Number(m.runtime||0);if(!r)return false;return (!runtimeMin||r>=runtimeMin)&&(!runtimeMax||r<=runtimeMax)}
function theatricalCategory(m){return m.special_screening==="asa10"?"午前十時":m.service==="リバイバル上映"?"リバイバル":"通常"}
function filtered(){return movies.filter(m=>{let ok=mode==="streaming"?m.event==="streaming":mode==="theatrical"?(m.event==="theatrical"||m.service==="劇場公開"):mode==="tv"?m.event==="tv":m.event==="festival";let serviceOk=mode==="theatrical"?(active==="すべて"||theatricalCategory(m)===active):(active==="すべて"||m.service===active||(active==="WOWOWオンデマンド"&&m.service==="WOWOW"));return ok&&serviceOk})}
function streamingReleaseServices(){
 const found=[...new Set(movies.filter(m=>m.event==="streaming"&&m.service).map(m=>m.service))];
 const extras=found.filter(s=>!STREAMING_SERVICES.includes(s)&&s!=="WOWOW").sort((a,b)=>a.localeCompare(b,"ja"));
 return [...STREAMING_SERVICES,...extras]
}
function renderChips(){
 let tvPreferred=["日本テレビ","テレビ朝日","TBS","テレビ東京","フジテレビ","NHK総合"];
 let tvFound=[...new Set(movies.filter(m=>m.event==="tv"&&m.service).map(m=>m.service))];
 let tvExtras=tvFound.filter(x=>!tvPreferred.includes(x));
 let ss=mode==="events"?["すべて","東京","神奈川","千葉","その他"]:mode==="streaming"?["すべて",...streamingReleaseServices()]:mode==="theatrical"?["すべて","通常","リバイバル","午前十時"]:mode==="tv"?["すべて",...tvPreferred,...tvExtras]:mode==="festival"?["すべて","国内映画祭","海外映画祭","映画賞"].filter(x=>x==="すべて"||movies.some(m=>m.event==="festival"&&m.service===x)):["すべて"];
 if(!ss.includes(active))active="すべて";
 $("#chips").innerHTML=ss.map(s=>'<button class="chip '+(s===active?'active':'')+'" data-s="'+s+'">'+s+'</button>').join("");
 document.querySelectorAll(".chip").forEach(b=>b.onclick=()=>{active=b.dataset.s;localStorage.setItem("cinemaNow.active",active);render()})
}
function cinelvaCastLinks(names){return (names||[]).filter(Boolean).map(person=>{const name=typeof person==='string'?person:String(person.name||'');const safe=name.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));return '<a href="https://www.themoviedb.org/search/person?query='+encodeURIComponent(name)+'" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" style="color:#cdbef5;text-decoration:underline">'+safe+'</a>';}).join('、')}

function searchMovieResults(){
 let q=normTitle($("#q").value),hasRuntime=!!(runtimeMin||runtimeMax);
 if(!q&&!hasRuntime){$("#searchResults").classList.remove("show");$("#searchResults").innerHTML="";return []}
 let seen=new Set(),rows=[];
 for(let m of movies){
  if(m.event==="festival"||!runtimeOk(m))continue;
  let keys=[m.title,m.original_title,m.director,...(m.cast||[]),...(m.genres||[]),...(m.countries||[])].map(normTitle).filter(Boolean);
  if(q&&!keys.some(k=>k.includes(q)||q.includes(k)))continue;
  let k=m.id?"id:"+m.id:"title:"+normTitle(m.title);
  if(seen.has(k))continue;seen.add(k);rows.push(m)
 }
 rows.sort((a,b)=>q?((normTitle(a.title)===q?0:1)-(normTitle(b.title)===q?0:1)||Number(b.votes||0)-Number(a.votes||0)||a.title.localeCompare(b.title,"ja")):(Number(b.score||0)-Number(a.score||0)||Number(b.votes||0)-Number(a.votes||0)));
 return rows.slice(0,q?16:24)
}
function searchTheaterResults(){
 let q=normTitle($("#q").value);if(!q)return [];
 return theaterDirectory.filter(t=>[t.name,t.prefecture,t.municipality,t.address].map(normTitle).some(k=>k&&k.includes(q))).slice(0,8)
}
function closeSearchFocus(){
 const q=$("#q");
 if(q&&document.activeElement===q)q.blur();
 $("#searchResults").classList.remove("show");
}
let remoteMovieResults=[],remoteSearchTimer=0,remoteSearchSeq=0;
async function fetchRemoteMovieResults(q){
 const seq=++remoteSearchSeq;
 if(!q||q.length<2){remoteMovieResults=[];return}
 try{
  const cfg=await getBackendConfig();if(!cfg||!cfg.enabled||!cfg.base_url)return;
  const base=String(cfg.base_url).replace(/\/$/,"");
  const r=await fetch(base+"/api/movies?q="+encodeURIComponent(q)+"&limit=16",{cache:"no-store"});
  if(!r.ok)return;const d=await r.json();if(seq!==remoteSearchSeq)return;
  remoteMovieResults=[...(d.movies||[]),...(d.external||[])].filter(x=>x&&x.title)
 }catch(e){console.warn("catalog search unavailable",e)}
 if(seq===remoteSearchSeq)renderSearchResults(true)
}
async function openRemoteMovie(m){
 let full=m;
 try{const cfg=await getBackendConfig();if(cfg&&cfg.enabled&&cfg.base_url&&m.tmdbId){const base=String(cfg.base_url).replace(/\/$/,"");const r=await fetch(base+"/api/movie-detail?id="+encodeURIComponent(m.tmdbId),{cache:"no-store"});if(r.ok){const d=await r.json();if(d.movie)full=d.movie}else{console.warn("catalog detail HTTP",r.status)}}}catch(e){console.warn("catalog detail unavailable",e)}
 closeSearchFocus();requestAnimationFrame(()=>openMovie(full))
}
function renderSearchResults(fromRemote=false){
 let rows=searchMovieResults(),theaters=searchTheaterResults(),box=$("#searchResults"),q=$("#q").value.trim(),hasRuntime=!!(runtimeMin||runtimeMax);
 if(!q&&!hasRuntime){box.classList.remove("show");return}
 if(!fromRemote){clearTimeout(remoteSearchTimer);if(q.length>=2)remoteSearchTimer=setTimeout(()=>fetchRemoteMovieResults(q),280);else remoteMovieResults=[]}
 const keys=new Set(rows.map(m=>String(m.tmdbId||m.tmdb_id||m.id||normTitle(m.title))));
 const remote=remoteMovieResults.filter(m=>!keys.has(String(m.tmdbId||m.tmdb_id||m.id||normTitle(m.title)))).slice(0,12);
 let movieHtml=rows.map(m=>'<div class="searchResult" data-mi="'+movies.indexOf(m)+'">'+(m.poster?'<img src="'+m.poster+'" alt="" loading="lazy">':'<div class="searchThumb"></div>')+'<div><b>'+esc(m.title)+'</b><span>'+(m.director?"監督 "+esc(m.director)+" · ":"")+(m.event==="theatrical"?"劇場公開":m.event==="tv"?"TV":m.service||"配信")+(m.date?" · "+m.date:"")+'</span></div></div>').join("");
 let remoteHtml=remote.map((m,i)=>'<div class="searchResult" data-ri="'+i+'">'+(m.poster?'<img src="'+m.poster+'" alt="" loading="lazy">':'<div class="searchThumb"></div>')+'<div><b>'+esc(m.title)+'</b><span>作品カタログ'+((m.year||m.date)?' · '+esc(m.year||String(m.date).slice(0,4)):'')+'</span></div></div>').join("");
 let theaterHtml=theaters.length?'<div class="searchEmpty" style="padding-bottom:5px;color:#bbb;font-weight:800">映画館</div>'+theaters.map(t=>'<a class="searchResult" href="theaters.html?search='+encodeURIComponent(t.name)+'" style="text-decoration:none;color:inherit"><div class="searchThumb" style="aspect-ratio:1;display:grid;place-items:center">▣</div><div><b>'+esc(t.name)+'</b><span>'+esc([t.prefecture,t.municipality].filter(Boolean).join(" "))+'</span></div></a>').join(""):"";
 box.innerHTML=(movieHtml||remoteHtml||theaterHtml)?movieHtml+remoteHtml+theaterHtml:'<div class="searchEmpty">該当する作品・映画館がありません</div>';
 box.classList.add("show");
 document.querySelectorAll(".searchResult[data-mi]").forEach(x=>x.onclick=()=>{closeSearchFocus();requestAnimationFrame(()=>openMovie(movies[+x.dataset.mi]))});
 document.querySelectorAll(".searchResult[data-ri]").forEach(x=>x.onclick=()=>{closeSearchFocus();openRemoteMovie(remote[+x.dataset.ri])})
}
function svcClass(s){return s==="午前十時の映画祭"?"asa10":s==="リバイバル上映"?"revival":s==="劇場公開"?"theatrical":s==="Netflix"?"netflix":s==="Prime Video"?"prime-video":s==="Disney+"?"disney":s==="U-NEXT"?"u-next":s==="Hulu"?"hulu":s==="国内映画祭"?"festival-domestic":s==="海外映画祭"?"festival-overseas":s==="国内イベント"?"event-domestic":s==="映画賞"?"film-award":"tv"}
function popularitySort(a,b){return Number(b.votes||0)-Number(a.votes||0)||Number(b.score||0)-Number(a.score||0)||String(a.title||"").localeCompare(String(b.title||""),"ja")}
function dayMovies(iso){return filtered().filter(m=>m.date===iso).sort(popularitySort)}
function missingPoster(){return '<div class="calMissing" aria-label="画像なし"><svg viewBox="0 0 64 64" role="img" aria-hidden="true"><rect x="8" y="12" width="48" height="40" rx="5" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="23" cy="27" r="5" fill="none" stroke="currentColor" stroke-width="4"/><path d="M12 47l13-13 9 9 7-7 11 11M10 10l44 44" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg></div>'}
const holidayCache=new Map();
function japaneseHolidays(year){
 if(holidayCache.has(year))return holidayCache.get(year);
 let holidays=new Map();
 if(year<2000||year>2099)return holidays;
 const put=(month,day,name)=>{holidays.set(new Date(year,month-1,day).toLocaleDateString("sv-SE"),name)};
 // Legal national holidays (modern calendar); equinox dates are calculated for 2000–2099.
 const nthMonday=(month,n)=>{let first=new Date(year,month-1,1).getDay();return 1+((8-first)%7)+(n-1)*7};
 const equinox=(spring)=>Math.floor((spring?20.8431:23.2488)+0.242194*(year-1980)-Math.floor((year-1980)/4));
 put(1,1,"元日");put(1,nthMonday(1,2),"成人の日");put(2,11,"建国記念の日");
 if(year>=2020)put(2,23,"天皇誕生日");
 put(3,equinox(true),"春分の日");put(4,29,"昭和の日");put(5,3,"憲法記念日");put(5,4,"みどりの日");put(5,5,"こどもの日");
 if(year===2020){put(7,23,"海の日");put(7,24,"スポーツの日");put(8,10,"山の日")}
 else if(year===2021){put(7,22,"海の日");put(7,23,"スポーツの日");put(8,8,"山の日")}
 else{put(7,nthMonday(7,3),"海の日");put(8,11,"山の日");put(10,nthMonday(10,2),"スポーツの日")}
 put(9,nthMonday(9,3),"敬老の日");put(9,equinox(false),"秋分の日");
 put(11,3,"文化の日");put(11,23,"勤労感謝の日");
 // 国民の休日: weekdays sandwiched between two national holidays.
 const original=new Set(holidays.keys());
 for(let d=new Date(year,0,2);d.getFullYear()===year;d.setDate(d.getDate()+1)){
  let key=d.toLocaleDateString("sv-SE");if(holidays.has(key)||d.getDay()===0)continue;
  let prev=new Date(d),next=new Date(d);prev.setDate(prev.getDate()-1);next.setDate(next.getDate()+1);
  if(original.has(prev.toLocaleDateString("sv-SE"))&&original.has(next.toLocaleDateString("sv-SE")))holidays.set(key,"国民の休日");
 }
 // 振替休日: after a Sunday national holiday, the next non-holiday becomes a holiday.
 [...original].sort().forEach(key=>{
  let d=new Date(key+"T00:00:00");if(d.getDay()!==0)return;
  d.setDate(d.getDate()+1);
  while(holidays.has(d.toLocaleDateString("sv-SE")))d.setDate(d.getDate()+1);
  if(d.getFullYear()===year)holidays.set(d.toLocaleDateString("sv-SE"),"振替休日")
 });
 holidayCache.set(year,holidays);
 return holidays
}
function holidayName(d){
 const y=d.getFullYear();
 return japaneseHolidays(y).get([y,String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-"))||""
}
function dayColorClass(d){return holidayName(d)?" holiday":d.getDay()===0?" sunday":d.getDay()===6?" saturday":""}
function monthPageStart(d){
 const first=new Date(d.getFullYear(),d.getMonth(),1),wd=(first.getDay()+6)%7;
 first.setHours(0,0,0,0);first.setDate(first.getDate()-wd);return first
}
function monthPageEnd(d){
 const last=new Date(d.getFullYear(),d.getMonth()+1,0),wd=(last.getDay()+6)%7;
 last.setHours(0,0,0,0);last.setDate(last.getDate()+(6-wd));return last
}
function monthPageWeekCount(d){
 const a=monthPageStart(d),z=monthPageEnd(d);return Math.floor((z-a)/86400000/7)+1
}
function currentWeekStart(){
 const d=new Date(),wd=(d.getDay()+6)%7;d.setHours(0,0,0,0);d.setDate(d.getDate()-wd);return d
}
function sameDay(a,b){return a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth()&&a.getDate()===b.getDate()}
function scrollCalendarToCurrentWeek(){}
function streamingGroupOrder(){
 const preferred=streamingReleaseServices();return new Map(preferred.map((x,i)=>[x,i]))
}
function dedupeMorningTenWeek(rows){
 const seen=new Set();
 return rows.filter(m=>{
  if(m.special_screening!=="asa10")return true;
  const key=revivalNorm(morningTenQuery(m.title));
  if(!key)return true;
  if(seen.has(key))return false;
  seen.add(key);
  return true
 })
}
function groupedMovieCards(weekMovies,modeName){
 const groups=new Map();
 for(const m of weekMovies){const key=String(m.date||'');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(m);}
 const entries=[...groups.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
 const rank=modeName==='streaming'?streamingGroupOrder():new Map();
 const service=m=>modeName==='theatrical'?(m.special_screening==='asa10'?'午前十時の映画祭':m.service==='リバイバル上映'?'リバイバル上映':'通常公開'):(m.service||'その他');
 const colorTag=(label,color)=>{
  const rgb=color.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4),light=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2],ink=light>.179?'#111':'#fff';
  return '<div class="streamMovieService" style="background:'+color+';color:'+ink+'">'+label+'</div>';
 };
 return entries.map(([group,rows])=>{
  const sorted=rows.slice().sort((a,b)=>(rank.get(service(a))??999)-(rank.get(service(b))??999)||service(a).localeCompare(service(b),"ja")||popularitySort(a,b));
  const cardGroups=modeName==='streaming'?CinemapCalendarDedupe.groupStreamingWorks(sorted):sorted.map(primary=>({primary,rows:[primary],services:[service(primary)]}));
  let cards=cardGroups.map(cardGroup=>{
   const m=cardGroup.primary;
   let idx=movies.indexOf(m),date=m.date.slice(5).replace("-","/"),hasPeriod=m.end_date&&m.end_date!==m.date;
   if(hasPeriod)date+="〜"+m.end_date.slice(5).replace("-","/");
   if(modeName==="streaming"){
    let avId=globalThis.CinelvaMovieIdentity?.id(m)||m.tmdbId||m.tmdb_id||m.id,av=(availabilitySnapshot.movies||{})[String(avId)],flat=CinelvaDataQuality.availabilityIsFresh(av)?(av.flatrate||av.services||[]):[],rent=CinelvaDataQuality.availabilityIsFresh(av)?(av.rent||[]):[],badges=[...flat.map(s=>"見放題 "+s),...rent.map(s=>"レンタル "+s)].slice(0,3).map(s=>'<span>'+s+'</span>').join("");
    if(!badges){const announced=globalThis.CinelvaOfficialOffers?.verifiedEvent(m);badges=announced?'<span title="公式発表による配信開始日">'+announced.service+' · 配信開始</span>':'<span class="availabilityUnknown">配信先未確認</span>';}
    const serviceTags=cardGroup.services.map(name=>colorTag(name,streamServiceColor(name))).join('');
    return '<article class="streamMovie" data-mi="'+idx+'"><div class="streamMoviePoster" data-now-film-id="'+(globalThis.CinelvaCalendarNowPlaying?.id(m)||'')+'">'+(m.poster?'<img src="'+m.poster+'" alt="" loading="lazy">':missingPoster())+'<span class="streamMovieDate '+(hasPeriod?'isPeriod':'')+'">'+date+'</span></div><div class="streamMovieServices" aria-label="配信サービス">'+serviceTags+'</div>'+(badges?'<div class="streamMovieAvail">'+badges+'</div>':'')+'<div class="streamMovieTitle">'+m.title+'</div></article>'
   }
   let groupName=service(m),kind=groupName==="午前十時の映画祭"?"asa10":groupName==="リバイバル上映"?"revival":"theatrical";
   return '<article class="streamMovie" data-mi="'+idx+'"><div class="streamMoviePoster" data-now-film-id="'+(globalThis.CinelvaCalendarNowPlaying?.id(m)||'')+'">'+(m.poster?'<img src="'+m.poster+'" alt="" loading="lazy">':'<div class="theatricalPosterFallback">'+m.title+'</div>')+'<span class="streamMovieDate '+(hasPeriod?'isPeriod':'')+'">'+date+'</span></div>'+colorTag(groupName,kind==='asa10'?'#c69232':kind==='revival'?'#7d5aa8':'#6b3a3a')+'<div class="streamMovieTitle">'+m.title+'</div></article>'
  }).join("");
  return '<div class="weekGroup"><div class="weekGroupHead"><div class="weekGroupTitle">'+group.slice(5).replace('-','/')+'</div><div class="weekGroupCount">'+cardGroups.length+'作品</div></div><div class="streamingWeekMovies">'+cards+'</div></div>'
 }).join("")
}

let outdoorPosterCache={};let outdoorMovieCache={};
async function loadOutdoorEvents(){try{const r=await fetch("data/outdoor-events.json");if(!r.ok)throw Error("outdoor feed");const d=await r.json();outdoorEvents=Array.isArray(d.events)?d.events:[]}catch(e){console.warn("Outdoor event feed failed",e);outdoorEvents=[]}if(mode==="events")render();hydrateOutdoorPosters().catch(console.warn)}
async function hydrateOutdoorPosters(){let changed=false;for(const e of outdoorEvents){if(!e.movie)continue;const hit=await window.CinelvaMovieIdentity?.fetchOne({title:e.movie,tmdbId:e.tmdb_id||e.tmdbId,year:e.release_year});if(!hit)continue;e.tmdbId=hit.tmdbId;e.poster_url=hit.poster;outdoorMovieCache[e.movie]=hit;changed=true}if(mode==="events"&&changed)renderOutdoorCalendar()}


function mountCalendarOutdoorReviews(){document.querySelectorAll('[data-outdoor-title]').forEach(el=>{if(el.dataset.gaugeMounted)return;const title=el.dataset.outdoorTitle,id=Number(el.dataset.outdoorId||0),movie=window.CinelvaMovieIdentity?.resolve({title})||{};const found=outdoorMovieCache[title]||movie;const resolved=id||Number(found.tmdbId||found.id||0);if(resolved)window.CinelvaQuickRate?.mountInline(el,{...found,id:resolved,tmdbId:resolved,title:found.title||title})})}
function renderOutdoorCalendar(){
 const cal=document.querySelector(".calendar");
 cal.classList.remove("streamingWeekMode","theatricalCompact");cal.classList.add("festivalMode");
 $("#weekdays").innerHTML="<div>月</div><div>火</div><div>水</div><div>木</div><div>金</div><div>土</div><div>日</div>";
 const groups=new Map();
 for(const e of [...outdoorEvents,...festivalEvents.filter(ev=>ev.service==="国内イベント").map(ev=>({id:"domestic-event:"+ev.title,date:ev.date,start_date:ev.date,end_date:ev.end_date||ev.date,name:ev.title,area:/神奈川|横浜|川崎/.test(ev.venue||"")?"神奈川":/千葉|幕張/.test(ev.venue||"")?"千葉":/東京/.test(ev.venue||"")?"東京":"その他",place:ev.venue||"開催地未確認",url:ev.source_url||"",fee:"",movie:"",kind:"国内イベント",overview:ev.overview||"",source:ev.source||""}))]){
  if(active!=="すべて"&&active!==e.area)continue;
  const key=e.event_id||[e.name,e.area,e.place].join("|");
  if(!groups.has(key))groups.set(key,{...e,first:e.start_date||e.date,last:e.end_date||e.date,films:[]});
  const g=groups.get(key);
  if((e.start_date||e.date)<g.first)g.first=e.start_date||e.date;
  if((e.end_date||e.date)>g.last)g.last=e.end_date||e.date;
  if(e.movie)g.films.push(e)
 }
 const all=[...groups.values()];
 const start=monthPageStart(view),weeks=monthPageWeekCount(view),mo=view.getMonth();
 $("#month").textContent=view.getFullYear()+"年 "+(mo+1)+"月";
 let html="";
 for(let w=0;w<weeks;w++){
  const ws=new Date(start);ws.setDate(start.getDate()+w*7);
  const we=new Date(ws);we.setDate(ws.getDate()+6);
  const shown=all.filter(g=>new Date(g.first+"T00:00:00")<=we&&new Date(g.last+"T00:00:00")>=ws).sort((a,b)=>a.first.localeCompare(b.first));
  const height=40+shown.length*32;
  let cells="";
  for(let k=0;k<7;k++){
   const d=new Date(ws);d.setDate(ws.getDate()+k);
   cells+='<div class="festivalDate '+(d.getMonth()!==mo?'dim':'')+dayColorClass(d)+'" style="grid-column:'+(k+1)+';grid-row:1;min-height:'+height+'px">'+d.getDate()+'</div>'
  }
  const spans=shown.map((g,lane)=>{
   const a=new Date(g.first+"T00:00:00"),z=new Date(g.last+"T00:00:00"),left=a>ws?a:ws,right=z<we?z:we;
   const from=((left.getDay()+6)%7)+1,to=((right.getDay()+6)%7)+2;
   return '<div class="festivalSpan event" data-outdoor="'+encodeURIComponent(g.event_id||g.name)+'" style="grid-column:'+from+' / '+to+';grid-row:1;margin-top:'+(29+lane*32)+'px" title="'+g.name+'">'+(a<ws?'← ':'')+g.name+(z>we?' →':'')+'</div>'
  }).join("");
  html+='<div class="festivalWeek '+(sameDay(ws,currentWeekStart())?'isCurrentWeek':'')+'">'+cells+spans+'</div>'
 }
 const y=view.getFullYear(),m=view.getMonth(),min=y+"-"+String(m+1).padStart(2,"0")+"-01",max=y+"-"+String(m+1).padStart(2,"0")+"-"+String(new Date(y,m+1,0).getDate()).padStart(2,"0");
 html+='<div class="outdoorEventList">';
 for(const g of all.filter(g=>g.first<=max&&g.last>=min)){
  html+='<section class="outdoorEventItem"><div class="small">'+g.first+' 〜 '+g.last+' · '+g.area+'</div><h3>'+g.name+'</h3><div class="small">'+g.place+'</div>'+(g.overview?'<p class="small">'+String(g.overview).replace(/</g,'&lt;')+'</p>':'')+(g.url?'<a href="'+g.url+'" target="_blank" rel="noopener noreferrer">公式情報 ↗</a>':'');
  if(g.films.length){
   html+='<div class="outdoorFilmGrid">';
   for(const film of g.films){
    const name=String(film.movie||''),date=film.date||'日付未発表',time=film.time||film.start_time||'開始時刻未発表',id=Number(film.tmdb_id||film.tmdbId||0),poster=window.CinelvaMovieIdentity?.normalizePoster(film.poster_url)||'';
    html+='<div class="outdoorFilmEntry"><a class="outdoorFilmItem" data-now-film-id="'+(globalThis.CinelvaCalendarNowPlaying?.id({id})||'')+'" href="search.html?'+(id?'id='+encodeURIComponent(id)+'&':'')+'search='+encodeURIComponent(name)+'">'+(poster?'<img loading="lazy" src="'+poster+'" alt="">':'<div class="outdoorFilmPlaceholder">POSTER</div>')+'<span>'+name+'</span><span class="outdoorScreeningTime">'+date+' · '+time+'</span></a><div class="outdoorFilmReview" data-outdoor-title="'+name.replace(/"/g,'&quot;')+'" data-outdoor-id="'+(id||'')+'"></div></div>'
   }
   html+='</div>'
  }
  html+='</section>'
 }
 html+='</div>';
 $("#dates").innerHTML=html;
 mountCalendarOutdoorReviews();
 document.querySelectorAll("[data-outdoor]").forEach(el=>el.onclick=()=>{const key=decodeURIComponent(el.dataset.outdoor);const target=[...document.querySelectorAll(".outdoorEventItem")].find(x=>x.querySelector("h3")?.textContent===all.find(g=>(g.event_id||g.name)===key)?.name);target?.scrollIntoView({behavior:"smooth",block:"center"})})
}

function renderCal(){if(mode==="events"){renderOutdoorCalendar();return;}
 let calendarPriorityBudget=12;
 function calendarThumbUrl(url){return String(url||"").replace(/\/(?:original|w780|w500|w342)\//,"/w185/")}
 function calendarImg(url){let priority=calendarPriorityBudget>0;calendarPriorityBudget--;return '<img src="'+calendarThumbUrl(url)+'" alt="" loading="'+(priority?'eager':'lazy')+'" decoding="async"'+(priority?' fetchpriority="high"':'')+'>'}

 let y=view.getFullYear(),mo=view.getMonth();
 $("#month").textContent=y+"年 "+(mo+1)+"月";
 let cal=document.querySelector(".calendar");
 let first=new Date(y,mo,1),offset=(first.getDay()+6)%7,start=new Date(y,mo,1-offset);
 function isoOf(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
 function groupHtml(ms,dateKey,maxThumbs){
  let grouped={};ms.forEach(m=>{let k=m.service||"劇場公開";(grouped[k]||(grouped[k]=[])).push(m)});
  return Object.entries(grouped).map(([svc,arr])=>{
   arr.sort(popularitySort);let shown=arr.slice(0,maxThumbs);let thumbs=shown.map(m=>'<span class="cinelva-now-thumb" data-now-film-id="'+(globalThis.CinelvaCalendarNowPlaying?.id(m)||'')+'">'+(m.poster?calendarImg(m.poster):missingPoster())+'</span>').join("");
   let hidden=Math.max(0,arr.length-maxThumbs);
   return '<div class="calGroup '+svcClass(svc)+'" data-date="'+dateKey+'" title="'+svc+' '+arr.length+'作品"><span class="calTotal">'+arr.length+'</span><div class="calPosters">'+thumbs+'</div>'+(hidden?'<span class="calHidden">+'+hidden+'</span>':'')+'</div>'
  }).join("")
 }
 if(mode==="streaming"){
  cal.classList.remove("theatricalCompact");cal.classList.remove("festivalMode");cal.classList.remove("streamingWeekMode");cal.classList.add("streamingWeekMode");
  $("#weekdays").innerHTML="";
  if(!streamRangeStart)streamRangeStart=monthPageStart(view);let firstWeek=new Date(streamRangeStart),lastDay=monthPageEnd(view),weekCount=monthPageWeekCount(view);
  $("#month").textContent=view.getFullYear()+"年 "+(view.getMonth()+1)+"月 · "+(firstWeek.getMonth()+1)+"/"+firstWeek.getDate()+" 〜 "+(lastDay.getMonth()+1)+"/"+lastDay.getDate();
  let out='<div class="streamingWeeks">';
  for(let w=0;w<weekCount;w++){
   let ws=new Date(firstWeek);ws.setDate(firstWeek.getDate()+w*7);
   let we=new Date(ws);we.setDate(ws.getDate()+6);
   let weekMovies=filtered().filter(m=>{
    let d=new Date(m.date+"T00:00:00");
    return m.event==="streaming"&&d>=ws&&d<=we
   }).sort((a,b)=>a.date.localeCompare(b.date)||popularitySort(a,b));
   let groups=groupedMovieCards(weekMovies,"streaming"),isCurrent=sameDay(ws,currentWeekStart()),workCount=CinemapCalendarDedupe.groupStreamingWorks(weekMovies).length;
   out+='<section class="streamingWeekBlock '+(isCurrent?'isCurrentWeek':'')+'"><div class="streamingWeekLabel">'+(ws.getMonth()+1)+'/'+ws.getDate()+' 〜 '+(we.getMonth()+1)+'/'+we.getDate()+' · '+workCount+'作品</div><div class="streamingWeekFrame">'+(groups?'<div class="weekGroups">'+groups+'</div>':'<div class="small">この週の配信開始作品はありません</div>')+'</div></section>'
  }
  out+='</div>';
  $("#dates").innerHTML=out;
  document.querySelectorAll(".streamMovie").forEach(x=>x.onclick=()=>openMovie(movies[+x.dataset.mi]))
  return;
 }
 if(mode==="tv"){
  cal.classList.remove("theatricalCompact");cal.classList.remove("festivalMode");cal.classList.remove("streamingWeekMode");cal.classList.add("streamingWeekMode");
  $("#weekdays").innerHTML="";
  let firstWeek=monthPageStart(view),lastDay=monthPageEnd(view),weekCount=monthPageWeekCount(view);
  $("#month").textContent=view.getFullYear()+"年 "+(view.getMonth()+1)+"月 · "+(firstWeek.getMonth()+1)+"/"+firstWeek.getDate()+" 〜 "+(lastDay.getMonth()+1)+"/"+lastDay.getDate();
  let out='<div class="streamingWeeks">';
  for(let w=0;w<weekCount;w++){
   let ws=new Date(firstWeek);ws.setDate(firstWeek.getDate()+w*7);
   let we=new Date(ws);we.setDate(ws.getDate()+6);
   let weekMovies=filtered().filter(m=>{
    let d=new Date(m.date+"T00:00:00");
    return m.event==="tv"&&d>=ws&&d<=we
   }).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||"").localeCompare(b.time||"")||a.title.localeCompare(b.title,"ja"));
   let cards=weekMovies.map(m=>{
    let idx=movies.indexOf(m),date=m.date.slice(5).replace("-","/");
    let status=m.terrestrial_first===true?'<span class="tvFirstBadge">初</span><span>地上波初</span>':m.terrestrial_first===false?'<span class="tvStatusMuted">以前にも放映あり</span>':'<span class="tvStatusMuted">初放送未確認</span>';
    return '<article class="tvMovie" data-mi="'+idx+'"><div class="tvMoviePoster" data-now-film-id="'+(globalThis.CinelvaCalendarNowPlaying?.id(m)||'')+'">'+(m.poster?calendarImg(m.poster):missingPoster())+'</div><div class="tvMovieBody"><div class="tvMovieTop"><span class="tvMovieDate">'+date+'</span><span class="tvMovieTime">'+(m.time||"時間未確認")+'</span></div><div class="tvMovieChannel" style="background:'+tvChannelColor(m.service)+';color:#fff">'+(m.service||"放送局未確認")+'</div><div class="tvMovieProgram">'+(m.program||"番組名未確認")+'</div><div class="tvMovieTitle">'+m.title+'</div><div class="tvMovieStatus">'+status+'</div></div></article>'
   }).join("");
   out+='<section class="streamingWeekBlock '+(sameDay(ws,currentWeekStart())?'isCurrentWeek':'')+'"><div class="streamingWeekLabel">'+(ws.getMonth()+1)+'/'+ws.getDate()+' 〜 '+(we.getMonth()+1)+'/'+we.getDate()+' · '+weekMovies.length+'作品</div><div class="streamingWeekFrame">'+(cards?'<div class="tvWeekMovies">'+cards+'</div>':'<div class="small">この週の映画放映予定はありません</div>')+'</div></section>'
  }
  out+='</div>';
  $("#dates").innerHTML=out;
  document.querySelectorAll(".tvMovie").forEach(x=>x.onclick=()=>openMovie(movies[+x.dataset.mi]))
  return;
 }
 if(mode==="festival"){
  cal.classList.remove("theatricalCompact");cal.classList.remove("streamingWeekMode");cal.classList.add("festivalMode");
  $("#weekdays").innerHTML="<div>月</div><div>火</div><div>水</div><div>木</div><div>金</div><div>土</div><div>日</div>";
  let out="",now=new Date();
  for(let w=0,weekCount=monthPageWeekCount(view);w<weekCount;w++){
   let ws=new Date(start);ws.setDate(start.getDate()+w*7);
   let we=new Date(ws);we.setDate(ws.getDate()+6);
   let activeEvents=festivalEvents.filter(ev=>ev.service!=="国内イベント"&&(active==="すべて"||ev.service===active)).filter(ev=>{
    let a=new Date(ev.date+"T00:00:00"),z=new Date((ev.end_date||ev.date)+"T00:00:00");
    return a<=we&&z>=ws
   }).sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title));
   let height=40+activeEvents.length*32;
   let cells="";
   for(let k=0;k<7;k++){
    let d=new Date(ws);d.setDate(ws.getDate()+k);
    cells+='<div class="festivalDate '+(d.getMonth()!==mo?'dim':'')+(d.toDateString()===now.toDateString()?' today':'')+dayColorClass(d)+'" style="grid-column:'+(k+1)+';grid-row:1;min-height:'+height+'px">'+d.getDate()+'</div>'
   }
   let spans=activeEvents.map((ev,lane)=>{
    let a=new Date(ev.date+"T00:00:00"),z=new Date((ev.end_date||ev.date)+"T00:00:00"),continued=a<ws;
    let segStart=a>ws?a:ws,segEnd=z<we?z:we;
    let colStart=((segStart.getDay()+6)%7)+1,colEnd=((segEnd.getDay()+6)%7)+2;
    let klass=ev.service==="映画賞"?"award":ev.scope==="overseas"?"overseas":ev.service==="国内イベント"?"event":"domestic";
    let firstSeg=a>=ws&&a<=we;
    return '<div class="festivalSpan '+klass+(firstSeg?'':' cont')+'" data-event-title="'+encodeURIComponent(ev.title)+'" style="grid-column:'+colStart+' / '+colEnd+';grid-row:1;margin-top:'+(29+lane*32)+'px" title="'+ev.title+'">'+(firstSeg?ev.title:ev.title+'（継続）')+'</div>'
   }).join("");
   out+='<div class="festivalWeek '+(sameDay(ws,currentWeekStart())?'isCurrentWeek':'')+'">'+cells+spans+'</div>'
  }
  const visible=festivalEvents.filter(ev=>ev.service!=="国内イベント"&&(active==="すべて"||ev.service===active)&&ev.date<=view.getFullYear()+"-"+String(view.getMonth()+1).padStart(2,"0")+"-"+String(new Date(view.getFullYear(),view.getMonth()+1,0).getDate()).padStart(2,"0")&&(ev.end_date||ev.date)>=view.getFullYear()+"-"+String(view.getMonth()+1).padStart(2,"0")+"-01");
  const escapeEvent=x=>String(x||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  out+='<div class="cinelvaFestivalDetails">'+visible.map(ev=>'<article class="cinelvaFestivalDetail"><div class="small">'+escapeEvent(ev.date)+(ev.end_date&&ev.end_date!==ev.date?' 〜 '+escapeEvent(ev.end_date):'')+' · '+escapeEvent(ev.service)+'</div><h3>'+escapeEvent(ev.title)+'</h3><p>'+escapeEvent(ev.venue||"会場未発表")+'</p>'+(ev.overview?'<p>'+escapeEvent(ev.overview)+'</p>':'')+(ev.source_url?'<a href="'+escapeEvent(ev.source_url)+'" target="_blank" rel="noopener noreferrer">公式情報 ↗</a>':'')+'</article>').join("")+'</div>';
  $("#dates").innerHTML=out;
  document.querySelectorAll(".festivalSpan").forEach(x=>x.onclick=()=>{
   let title=decodeURIComponent(x.dataset.eventTitle),m=festivalEvents.find(e=>e.title===title);
   if(m)openMovie({...m,start_date:m.date,event:"festival"})
  });
  return;
 }
 if(mode==="theatrical"){
  cal.classList.remove("theatricalCompact");cal.classList.remove("festivalMode");cal.classList.add("streamingWeekMode");
  $("#weekdays").innerHTML="";
  if(!theatricalRangeStart)theatricalRangeStart=monthPageStart(view)
  let firstWeek=new Date(theatricalRangeStart),lastDay=monthPageEnd(view),weekCount=monthPageWeekCount(view);
  $("#month").textContent=view.getFullYear()+"年 "+(view.getMonth()+1)+"月 · "+(firstWeek.getMonth()+1)+"/"+firstWeek.getDate()+" 〜 "+(lastDay.getMonth()+1)+"/"+lastDay.getDate();
  let out='<div class="streamingWeeks">';
  for(let w=0;w<weekCount;w++){
   let ws=new Date(firstWeek);ws.setDate(firstWeek.getDate()+w*7);
   let we=new Date(ws);we.setDate(ws.getDate()+6);
   let weekMovies=filtered().filter(m=>{
    return CinemapCalendarDedupe.inFirstVisibleWeek(m,isoOf(ws),isoOf(we),isoOf(firstWeek))
   });
   weekMovies=dedupeMorningTenWeek(weekMovies).sort((a,b)=>a.date.localeCompare(b.date)||popularitySort(a,b));
   let groups=groupedMovieCards(weekMovies,"theatrical"),isCurrent=sameDay(ws,currentWeekStart());
   out+='<section class="streamingWeekBlock '+(isCurrent?'isCurrentWeek':'')+'"><div class="streamingWeekLabel">'+(ws.getMonth()+1)+'/'+ws.getDate()+' 〜 '+(we.getMonth()+1)+'/'+we.getDate()+' · '+weekMovies.length+'作品</div><div class="streamingWeekFrame">'+(groups?'<div class="weekGroups">'+groups+'</div>':'<div class="small">この週の劇場公開作品はありません</div>')+'</div></section>'
  }
  out+='</div>';
  $("#dates").innerHTML=out;
  document.querySelectorAll(".streamMovie").forEach(x=>x.onclick=()=>openMovie(movies[+x.dataset.mi]))
  return;
 }
 cal.classList.remove("theatricalCompact");cal.classList.remove("festivalMode");
 $("#weekdays").innerHTML="<div>月</div><div>火</div><div>水</div><div>木</div><div>金</div><div>土</div><div>日</div>";
 let out="",gridDays=monthPageWeekCount(view)*7;
 for(let i=0;i<gridDays;i++){
  let d=new Date(start);d.setDate(start.getDate()+i);
  let iso=isoOf(d),ms=dayMovies(iso),now=new Date(),today=d.toDateString()===now.toDateString();
  let groupsHtml=groupHtml(ms,iso,9);
  out+='<div class="day '+(d.getMonth()!==mo?'dim':'')+(today?' today':'')+dayColorClass(d)+'" data-date="'+iso+'"><b>'+d.getDate()+'</b>'+(groupsHtml?'<div class="calGroups">'+groupsHtml+'</div>':'')+'</div>'
 }
 $("#dates").innerHTML=out;
 document.querySelectorAll(".calGroup[data-date]").forEach(x=>x.onclick=e=>{e.stopPropagation();openDay(x.dataset.date)});
 document.querySelectorAll(".day[data-date]").forEach(x=>x.onclick=()=>openDay(x.dataset.date))
}
function openDateRange(csv){
 let dates=csv.split(","),ms=dates.flatMap(d=>dayMovies(d));
 if(!ms.length)return;
 $("#detail").innerHTML='<p class="eyebrow">'+dates[0]+' 〜 '+dates[dates.length-1]+'</p><h2 style="font-size:26px;line-height:1.2;font-weight:800">月〜木の劇場公開</h2>'+ms.map(m=>'<article class="dayMovie" data-mi="'+movies.indexOf(m)+'" style="padding:14px 0;border-top:1px solid var(--line);cursor:pointer;display:grid;grid-template-columns:64px 1fr;gap:11px">'+(m.poster?'<img src="'+m.poster+'" style="width:64px;aspect-ratio:2/3;object-fit:cover;border-radius:7px;background:#222">':'<div style="width:64px;aspect-ratio:2/3;background:#222;border-radius:7px"></div>')+'<div><b style="font-size:17px;line-height:1.3">'+m.title+'</b><div class="meta"><span class="tag theatrical">劇場公開</span><span class="tag">'+m.date+'</span><span class="tag score">見た人の評価（TMDB） '+(Number(m.score)>0?(Number(m.score)/2).toFixed(1)+' / 5.0':'評価なし')+'</span></div></div></article>').join("");
 showModal();
 document.querySelectorAll(".dayMovie").forEach(x=>x.onclick=()=>openMovie(movies[+x.dataset.mi]))
}
function openDay(iso){let ms=dayMovies(iso);if(!ms.length)return;$("#detail").innerHTML='<p class="eyebrow">'+iso+' の新着</p><h2 style="font-size:26px;line-height:1.2;font-weight:800">作品一覧</h2>'+ms.map(m=>'<article class="dayMovie" data-mi="'+movies.indexOf(m)+'" style="padding:14px 0;border-top:1px solid var(--line);cursor:pointer;display:grid;grid-template-columns:64px 1fr;gap:11px">'+(m.poster?'<img src="'+m.poster+'" style="width:64px;aspect-ratio:2/3;object-fit:cover;border-radius:7px;background:#222">':'<div style="width:64px;aspect-ratio:2/3;background:#222;border-radius:7px"></div>')+'<div><b style="font-size:17px;line-height:1.3">'+m.title+'</b>'+(m.event==="tv"&&m.program?'<div class="small" style="margin-top:5px;font-weight:700;color:#d7d9df">'+m.program+'</div>':'')+(m.event==="festival"&&m.venue?'<div class="small" style="margin-top:5px;color:#d7d9df">'+m.venue+'</div>':'')+'<div class="meta"><span class="tag '+svcClass(m.service)+'">'+m.service+'</span><span class="tag">'+m.date+(m.event==="tv"&&m.time?' '+m.time:'')+'</span>'+(m.event==="tv"?'<span class="tag '+(m.terrestrial_first===true?'tv-first':m.terrestrial_first===false?'tv-repeat':'tv-unknown')+'">'+(m.terrestrial_first===true?'地上波初':m.terrestrial_first===false?'再放送':'初放送未確認')+'</span>':'')+'<span class="tag score">見た人の評価（TMDB） '+(Number(m.score)>0?(Number(m.score)/2).toFixed(1)+' / 5.0':'評価なし')+'</span>'+'<a class="tag" target="_blank" rel="noopener noreferrer" href="https://filmarks.com/search/movies?q='+encodeURIComponent(m.title)+'" onclick="event.stopPropagation()">Filmarksでこの作品を検索</a>'+'</div><div class="small" style="margin-top:7px;line-height:1.55">'+(m.director?'監督：'+m.director+'<br>':'')+(m.cast&&m.cast.length?'出演：'+cinelvaCastLinks(m.cast.slice(0,3))+'<br>':'')+((m.countries&&m.countries.length)||(m.genres&&m.genres.length)||m.runtime?'<span>'+(m.countries&&m.countries.length?m.countries.join(' / '):'')+(m.genres&&m.genres.length?' ・ '+m.genres.slice(0,2).join(' / '):'')+(m.runtime?' ・ '+m.runtime+'分':'')+'</span>':'')+'</div>'+(m.overview?'<div class="small" style="margin-top:7px;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">'+m.overview+'</div>':'')+'</div></article>').join("");showModal();document.querySelectorAll(".dayMovie").forEach(x=>x.onclick=()=>openMovie(movies[+x.dataset.mi]))}
function related(m){let key=normTitle(m.title),alt=normTitle(m.original_title||"");return movies.filter(x=>(m.id&&x.id&&String(m.id)===String(x.id))||(!(m.id&&x.id)&&((key&&normTitle(x.title)===key)||(alt&&normTitle(x.title)===alt))))}
function normTitle(s){return (s||"").toLowerCase().normalize("NFKC").replace(/[\s　・･:：!！?？「」『』【】\[\]()（）\-―ー]/g,"")}
const PREFECTURES=["北海道","青森県","岩手県","宮城県","秋田県","山形県","福島県","茨城県","栃木県","群馬県","埼玉県","千葉県","東京都","神奈川県","新潟県","富山県","石川県","福井県","山梨県","長野県","岐阜県","静岡県","愛知県","三重県","滋賀県","京都府","大阪府","兵庫県","奈良県","和歌山県","鳥取県","島根県","岡山県","広島県","山口県","徳島県","香川県","愛媛県","高知県","福岡県","佐賀県","長崎県","熊本県","大分県","宮崎県","鹿児島県","沖縄県"];
let selectedTheaterPrefecture=localStorage.getItem("cinema-theater-prefecture")||"神奈川県";
let theaterExpanded=false,detailMovie=null;
function theaterPrefecture(x){
 if(x.prefecture&&PREFECTURES.includes(x.prefecture))return x.prefecture;
 let area=x.area||"",name=x.theater||x.name||"";
 for(let p of PREFECTURES)if(area.startsWith(p)||area.startsWith(p.replace(/[都府県]$/,"")))return p;
 if(area.startsWith("東京"))return "東京都";
 if(area.startsWith("神奈川"))return "神奈川県";
 if(area.startsWith("大阪"))return "大阪府";
 if(area.startsWith("京都"))return "京都府";
 if(area.startsWith("北海道"))return "北海道";
 return ""
}
function setTheaterPrefecture(p){
 if(!PREFECTURES.includes(p))return;
 selectedTheaterPrefecture=p;theaterExpanded=false;
 try{localStorage.setItem("cinema-theater-prefecture",p)}catch(e){}
 let el=document.getElementById("theaterResult");
 if(el&&detailMovie)el.innerHTML=theaterScheduleHtml(detailMovie)
}
function showMoreTheaters(){
 theaterExpanded=true;
 let el=document.getElementById("theaterResult");
 if(el&&detailMovie)el.innerHTML=theaterScheduleHtml(detailMovie)
}
function theaterScheduleHtml(m){
 // theater-official-links-v2: static, dependency-free renderer to avoid breaking detail view.
 return '<div class="theaterOfficialOnly"><p class="small">Cinelva内では一部劇場だけの上映時刻は表示していません。</p><strong>上映時間を公式サイトで確認</strong><div class="links"><a href="https://www.tohotheater.jp/" target="_blank" rel="noopener noreferrer">TOHOシネマズ</a><a href="https://www.aeoncinema.com/" target="_blank" rel="noopener noreferrer">イオンシネマ</a><a href="https://www.unitedcinemas.jp/" target="_blank" rel="noopener noreferrer">ユナイテッド・シネマ</a><a href="https://www.smt-cinema.com/" target="_blank" rel="noopener noreferrer">MOVIX／ピカデリー</a><a href="https://tjoy.jp/" target="_blank" rel="noopener noreferrer">T・ジョイ</a><a href="https://109cinemas.net/" target="_blank" rel="noopener noreferrer">109シネマズ</a></div></div>';
}

function movieTimelineHtml(m){
 const items=[],seen=new Set(),av=(availabilitySnapshot.movies||{})[String(globalThis.CinelvaMovieIdentity?.id(m)||m.tmdbId||m.tmdb_id||m.id)];
 const add=(date,type,label,detail,source,note,status)=>{
  if(!date)return;
  const k=[date,type,label,detail].join("|");if(seen.has(k))return;seen.add(k);
  items.push({date,type,label,detail:detail||"",source:source||"",note:note||"",status:status||""})
 };
 related(m).forEach(x=>{
  if(x.event==="theatrical"||x.service==="劇場公開")add(x.date,"theatrical","劇場公開",x.service==="劇場公開"?"国内劇場公開データ":x.service,x.source_url,"カレンダー掲載データ","listed");
  else if(x.event==="streaming")add(x.date,"streaming","配信開始",x.service,x.source_url,"カレンダー掲載データ","listed");
  else if(x.event==="tv")add(x.date,"tv","TV放映",[(x.program||x.service),x.time].filter(Boolean).join(" · "),x.source_url,"カレンダー掲載データ","listed");
 });
 const key=normTitle(m.title),alt=normTitle(m.original_title||"");
 (releaseHistory.records||[]).filter(x=>{
   if(m.id&&x.id&&String(m.id)===String(x.id))return true;
   let t=normTitle(x.title),o=normTitle(x.original_title||"");
   return t===key||(alt&&t===alt)||(o&&(o===key||o===alt))
 }).forEach(r=>{
   const confirmed=r.record_type==="放送局の公式過去番組ページ";
   const type=r.kind==="tv"?"tv":r.kind==="streaming"?"streaming":"theatrical";
   const label=type==="tv"?"TV放映":type==="streaming"?"配信開始":"劇場公開";
   add(r.date,type,label,[r.service,r.program,r.time].filter(Boolean).join(" · "),r.source_url,confirmed?"公式の過去記録":"当時掲載された予定・公開日",confirmed?"confirmed":"scheduled")
 });
 if(av&&av.checked_at){
   const d=String(av.checked_at).slice(0,10),services=[...(av.flatrate||av.services||[]),...(av.rent||[]),...(av.buy||[])];
   if(services.length)add(d,"availability","配信先の観測履歴",[...new Set(services)].join(" / "),av.source_url,"観測日であり配信開始日ではありません","observed");
 }
 items.sort((a,b)=>a.date.localeCompare(b.date)||a.type.localeCompare(b.type));
 const flat=CinelvaDataQuality.availabilityIsFresh(av)?(av.flatrate||av.services||[]):[],rent=CinelvaDataQuality.availabilityIsFresh(av)?(av.rent||[]):[],buy=CinelvaDataQuality.availabilityIsFresh(av)?(av.buy||[]):[];
 const nowRows=[flat.length?'<b>見放題</b> '+flat.join(" / "):"",rent.length?'<b>レンタル</b> '+rent.join(" / "):"",buy.length?'<b>購入</b> '+buy.join(" / "):""].filter(Boolean);
 const upcoming=related(m).filter(x=>x.event==="tv"&&x.date>=new Date().toLocaleDateString("sv-SE")).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,3);
 const nowHtml='<div class="timelineNow"><div><strong>配信先の観測情報</strong><span>'+(nowRows.length?nowRows.join('<br>'):'配信先を確認できていません')+'</span></div><div><strong>次のTV放映</strong><span>'+(upcoming.length?upcoming.map(x=>(x.program||x.service)+' '+x.date+(x.time?' '+x.time:'')).join('<br>'):'放映予定を確認できていません')+'</span></div></div>';
 if(!items.length)return '<section class="detailSection history timelineSection"><div class="timelineHead"><div><p class="eyebrow">NOW / HISTORY</p><h3>公開・配信・放送の履歴</h3></div></div>'+nowHtml+'<div class="small" style="margin-top:10px">出典または観測記録を確認できる履歴がまだありません。</div></section>';
 const typeName={theatrical:"THEATER",streaming:"STREAMING",tv:"TV",availability:"NOW"};
 return '<section class="detailSection history timelineSection"><div class="timelineHead"><div><p class="eyebrow">NOW / HISTORY</p><h3>公開・配信・放送の履歴</h3></div><span class="small">'+items.length+' records</span></div>'+nowHtml+'<div class="movieTimeline">'+items.map(x=>'<div class="timelineItem"><div class="timelineRail"><i></i></div><div class="timelineBody"><div class="timelineMeta"><time>'+x.date+'</time><span>'+typeName[x.type]+'</span></div><b>'+x.label+'</b>'+(x.detail?'<div class="small">'+x.detail+'</div>':'')+'<div class="timelineNote small">'+x.note+(x.source?' · <a target="_blank" rel="noopener noreferrer" href="'+x.source+'">出典</a>':'')+'</div></div></div>').join("")+'</div><p class="small timelineCaution">予定データ・過去の実施記録・現在の配信状況の観測を区別しています。観測日は配信開始日を意味しません。</p></section>'
}
function movieHistoryHtml(m){
 const rows=(releaseHistory.records||[]),key=normTitle(m.title),alt=normTitle(m.original_title||"");
 const matches=rows.filter(x=>{
  if(m.id&&x.id&&String(m.id)===String(x.id))return true;
  let t=normTitle(x.title),o=normTitle(x.original_title||"");
  return t===key||(alt&&t===alt)||(o&&(o===key||o===alt))
 }).sort((a,b)=>b.date.localeCompare(a.date));
 if(!matches.length)return '<div class="small">出典を確認できた過去の掲載記録はありません。</div>';
 const types={tv:"TV放映予定",streaming:"配信開始予定",theatrical:"国内劇場公開予定"};
 return '<div class="historyList">'+matches.slice(0,25).map(r=>{
  let label=r.record_type==="放送局の公式過去番組ページ"?"TV過去番組記録":(types[r.kind]||"公開予定");
  let src=r.source_url?'<a href="'+r.source_url+'" target="_blank" rel="noopener noreferrer">出典</a>':'';
  return '<div class="historyEntry"><b>'+r.date+'　'+label+'</b><div>'+(r.service||"")+(r.time?'　'+r.time:'')+(r.program?'　'+r.program:'')+'</div><small>'+(r.record_type==="放送局の公式過去番組ページ"?"放送局の公式過去番組ページ。":"当時掲載された予定・公開日。実施確認ではありません。")+' '+src+'</small></div>'
 }).join("")+'</div>'
}
function availabilityHtml(m){
 const info=(availabilitySnapshot.movies||{})[String(globalThis.CinelvaMovieIdentity?.id(m)||m.tmdbId||m.tmdb_id||m.id)];
 const announced=globalThis.CinelvaOfficialOffers?.verifiedEvent(m),announcement=announced?'<div class="small">'+announced.date+' · '+announced.service+' 配信開始（公式発表）。現在の配信状況とは別の予定情報です。</div>':'';
 if(!info||!info.checked_at)return announcement+'<div class="small">直近の配信状況は確認待ちです。</div>';
 if(!CinelvaDataQuality.availabilityIsFresh(info))return '<div class="small">配信情報は更新確認が必要です。最終観測：'+String(info.checked_at).slice(0,10)+' UTC。 <a target="_blank" rel="noopener noreferrer" href="https://www.themoviedb.org/movie/'+encodeURIComponent(String(m.id))+'/watch?locale=JP">配信元で確認</a></div>';
 let f=info.flatrate||info.services||[],r=info.rent||[],b=info.buy||[];
 let rows=(f.length?'<div><b>見放題：</b>'+f.join(" / ")+'</div>':'')+(r.length?'<div style="margin-top:5px"><b>レンタル：</b>'+r.join(" / ")+'</div>':'')+(b.length?'<div style="margin-top:5px"><b>購入：</b>'+b.join(" / ")+'</div>':'');
 if(!rows)rows=announcement+'<div>日本向けの現在の配信先は確認待ちです</div>';
 let changes=(info.changes||[]).slice(-5).reverse().map(x=>{
  let ff=x.flatrate||x.services||[],rr=x.rent||[],bb=x.buy||[];
  return '<div class="historyEntry"><small>'+x.observed_at.slice(0,10)+' UTCに観測</small><div>'+(ff.length?'見放題 '+ff.join(" / "):'見放題なし')+(rr.length?'<br>レンタル '+rr.join(" / "):'')+(bb.length?'<br>購入 '+bb.join(" / "):'')+'</div></div>'
 }).join("");
 return '<div style="margin-top:8px">'+rows+'<div class="small">最終観測：'+info.checked_at.slice(0,10)+' UTC。初観測日＝配信開始日ではありません。価格は提供元で確認してください。 <a href="'+info.source_url+'" target="_blank" rel="noopener noreferrer">提供元で確認</a></div></div>'+(changes?'<details style="margin-top:9px"><summary class="small">配信状況の観測履歴</summary><div class="historyList">'+changes+'</div></details>':'')
}
function filmingLocationHtml(m){
 let entry=m.id&&(filmingLocations.movies||{})[String(m.id)];
 if(!entry||!(entry.locations||[]).length)return "";
 return '<h3 style="margin-top:22px"> ロケ地</h3><div class="locationList">'+entry.locations.map(x=>{
  let map=x.map_query?'<a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(x.map_query)+'">地図で見る</a>':'';
  let src=x.source_url?'<a target="_blank" rel="noopener noreferrer" href="'+x.source_url+'">出典</a>':'';
  return '<div class="locationCard"><b>'+x.name+'</b><div class="small">'+(x.area||"")+(x.note?'<br>'+x.note:'')+'</div><div class="locationLinks">'+map+src+'</div></div>'
 }).join("")+'</div><div class="small">舞台設定ではなく、出典で撮影地として確認できた場所のみ掲載しています。</div>'
}
function movieIdentity(m){return m.id?"id:"+String(m.id):"title:"+normTitle(m.title)}
function uniqueByMovie(rows){let seen=new Set();return rows.filter(x=>{let k=movieIdentity(x);if(seen.has(k))return false;seen.add(k);return true})}
function movieYear(m){let d=(m.date||"").slice(0,4),y=Number(d);return y||0}
function contextHtml(m){
 const peers=uniqueByMovie(movies.filter(x=>x.event!=="festival"&&movieIdentity(x)!==movieIdentity(m)));
 const sameDirector=m.director?peers.filter(x=>x.director===m.director):[];
 const sameGenre=(m.genres||[]).length?peers.filter(x=>(x.genres||[]).some(g=>(m.genres||[]).includes(g))):[];
 const sameCountry=(m.countries||[]).length?peers.filter(x=>(x.countries||[]).some(g=>(m.countries||[]).includes(g))):[];
 const recurring=(m.cast||[]).map(name=>({name,n:peers.filter(x=>(x.cast||[]).includes(name)).length})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n).slice(0,4);
 let rows=[];
 if(m.director)rows.push('<div class="contextCard"><b>同じ監督</b><span>Cinelva内で他 '+sameDirector.length+'作品を確認</span></div>');
 if((m.genres||[]).length)rows.push('<div class="contextCard"><b>同じジャンル</b><span>'+m.genres.slice(0,3).join(" / ")+'を共有する作品 '+sameGenre.length+'本</span></div>');
 if((m.countries||[]).length)rows.push('<div class="contextCard"><b>同じ製作国</b><span>'+m.countries.slice(0,3).join(" / ")+'を含む作品 '+sameCountry.length+'本</span></div>');
 if(recurring.length)rows.push('<div class="contextCard"><b>同じ出演者</b><span>'+recurring.map(x=>x.name+'：他 '+x.n+'本').join(" · ")+'</span></div>');
 return '<section class="detailSection info"><h3>確認できるつながり</h3><div class="contextGrid">'+(rows.length?rows.join(""):'<div class="small">現在のデータでは、追加のつながりを確認できません。</div>')+'</div><p class="small" style="margin-top:10px">Cinelvaが現在保持している作品データ内で確認できる一致のみ表示しています。作品史上の位置づけや作風の解釈は表示していません。</p></section>'
}
function exploreHtml(m){
 const peers=uniqueByMovie(movies.filter(x=>x.event!=="festival"&&movieIdentity(x)!==movieIdentity(m)));
 const y=movieYear(m);
 let scored=peers.map(x=>{
  let score=0,reasons=[];
  if(m.director&&x.director===m.director){score+=12;reasons.push("同じ監督")}
  const cast=(m.cast||[]).filter(a=>(x.cast||[]).includes(a));if(cast.length){score+=Math.min(9,cast.length*4);reasons.push(cast[0]+"が出演")}
  const genres=(m.genres||[]).filter(g=>(x.genres||[]).includes(g));if(genres.length){score+=genres.length*2;reasons.push(genres.slice(0,2).join(" / "))}
  if((m.countries||[]).some(g=>(x.countries||[]).includes(g))){score+=1;reasons.push("同じ製作国")}
  return {x,score,reasons}
 }).filter(r=>r.score>1).sort((a,b)=>b.score-a.score||Number(b.x.score||0)-Number(a.x.score||0)).slice(0,12);
 let groups=[
  ["監督から辿る",scored.filter(r=>r.reasons.includes("同じ監督"))],
  ["出演者から辿る",scored.filter(r=>r.reasons.some(x=>x.endsWith("が出演")))],
  ["ジャンル・製作国から辿る",scored.filter(r=>!r.reasons.includes("同じ監督")&&!r.reasons.some(x=>x.endsWith("が出演")))]
 ].filter(g=>g[1].length);
 const cards=r=>r.slice(0,6).map(z=>'<button type="button" class="filmItem relatedMovie" data-related="'+movies.indexOf(z.x)+'" style="border:0;background:transparent;color:inherit;text-align:left;padding:0;cursor:pointer">'+(z.x.poster?'<img src="'+z.x.poster+'" loading="lazy">':'<div style="width:108px;aspect-ratio:2/3;background:#222;border-radius:8px"></div>')+'<b>'+z.x.title+'</b><span class="small">'+z.reasons.slice(0,3).join(" · ")+'</span></button>').join("");
 return '<section class="detailSection info"><h3>ここから辿る</h3><p class="small" style="margin:0 0 12px">同じ監督・出演者・ジャンル・製作国など、現在のデータで確認できる共通点から表示しています。</p>'+(groups.length?groups.map(g=>'<div class="traceGroup"><b class="traceTitle">'+g[0]+'</b><div class="filmography">'+cards(g[1])+'</div></div>').join(""):'<div class="small">関連作品を取得できていません。</div>')+'</section>'
}
let INDEX_SCREENING_EVIDENCE={default:{},films:{},title_fixtures:{}};
fetch("data/screening_format_evidence.json").then(r=>r.ok?r.json():null).then(d=>{if(!d)return;INDEX_SCREENING_EVIDENCE=d;if(detailMovie){const h=document.querySelector("[data-index-screening-v6]");if(h)h.outerHTML=experienceFitHtml(detailMovie)}}).catch(()=>{});
function indexClampScore(n){return Math.max(1,Math.min(5,Math.round(n)))}
function indexTraitText(m){return ((m.title||"")+" "+(m.original_title||"")+" "+(m.genres||[]).join(" ")+" "+(m.overview||"")).toLowerCase()}
function indexKeywordScore(text,patterns,base=1){let n=base;patterns.forEach(x=>{if(x.test(text))n++});return indexClampScore(n)}
function indexScreeningEvidenceRow(m){const id=String(m.tmdbId||m.id||""),year=String(m.year||String(m.date||"").slice(0,4)),key=(m.title||"")+"|"+year;return {...(INDEX_SCREENING_EVIDENCE.default||{}),...(INDEX_SCREENING_EVIDENCE.films?.[id]||{}),...(INDEX_SCREENING_EVIDENCE.title_fixtures?.[key]||{})}}
function indexFormatVerdict(x){if(x.key==="standard")return x.score>=4?"通常上映もおすすめ":"通常上映で十分楽しめる";return x.score>=5?"特におすすめ":x.score>=4?"おすすめ":x.score>=3?"相性あり":x.score>=2?"向く場面は限定的":"メリットは限定的"}
function indexFormatStars(n){return '★'.repeat(n)+'☆'.repeat(5-n)}
function applyIndexScreeningCapsV6(m,rows){const gs=(m.genres||[]).map(g=>typeof g==="string"?g:(g&&g.name)||"").join(" "),countries=(m.origin_country||m.production_countries||m.countries||[]).map(c=>typeof c==="string"?c:(c&&((c.iso_3166_1||c.name)))||"").join(" "),text=[m.title||"",m.original_title||"",m.overview||"",gs].join(" ").toLowerCase(),lang=String(m.original_language||"").toLowerCase(),isJapanese=lang==="ja"||/(^|\s)(jp|japan|日本)(\s|$)/i.test(countries),romance=/(romance|恋愛|ロマンス|ラブストーリー)/i.test(text),drama=/(drama|ドラマ|青春|家族)/i.test(text),spectacle=/(action|adventure|science fiction|sci-fi|sf|thriller|horror|fantasy|war|music|concert|sport|アクション|冒険|sf|サスペンス|スリラー|ホラー|ファンタジー|戦争|音楽|ライブ|スポーツ|レース|飛行|宇宙|海|爆発|戦闘|追跡|乗り物)/i.test(text),quietNarrative=(romance||drama)&&!spectacle,isJapaneseRomance=isJapanese&&romance&&!spectacle;return rows.map(x=>{const y={...x};if(y.key==="standard")y.score=Math.max(3,y.score);if(y.key==="imax"&&!y.expandedRatioVerified){y.score=Math.min(x.score,3);y.reason="拡張画角を確認できないため、IMAX固有の画面メリットは限定的と評価。"}if((quietNarrative||isJapaneseRomance)&&(y.key==="motion"||y.key==="screenx")){y.score=Math.min(x.score,2);y.reason=isJapaneseRomance?"会話や人物関係が中心の邦画恋愛として、体感演出・視野拡張の上乗せ効果は限定的と評価。":"静かな会話劇・ドラマとして、体感演出・視野拡張の上乗せ効果は限定的と評価。"}return y})}
function experienceFitHtml(m){
 const rows=window.ScreeningModelV7?window.ScreeningModelV7.scoreMovie(m,INDEX_SCREENING_EVIDENCE):[];
 const stars=n=>window.ScreeningModelV7.stars(n);const best=rows.length?rows.reduce((a,b)=>b.score>a.score?b:a,rows[0]):null;
 const cards=rows.map(x=>{const sub=x.subscores?'<div class="small" style="margin-top:5px">映像 '+stars(x.subscores.picture)+'　音響 '+stars(x.subscores.audio)+'</div>':'';const src=(x.sources||[]).length?'<div class="small" style="margin-top:6px">'+x.sources.map(a=>'<a target="_blank" rel="noopener noreferrer" href="'+a.url+'">'+a.label+' ↗</a>').join('　')+'</div>':'';return '<div class="experienceFitCard'+(Number(x.score)>=4?' best':'')+(x===best?' recommended':'')+'"><span><b>'+x.name+'</b>'+(x===best?'<small class="formatCompactRecommended">おすすめ</small>':'')+'<em class="experienceStars" aria-label="'+x.score+' / 5">'+stars(x.score)+'</em></span>'+sub+'<small>'+x.reason+'</small><div class="small" style="margin-top:6px">'+x.availability+'</div>'+src+'</div>'}).join('');
 return '<section class="detailSection experienceFit" data-index-screening-v7><h3>劇場で観るなら、どの上映方式？</h3><p class="small" style="margin:0 0 12px">★は作品と上映方式の相性を示す参考値です。公式対応の有無と、作品の映像・音響・身体性・空間性を分けて扱います。</p><div class="experienceFitGrid">'+cards+'</div><p class="small" style="margin-top:9px">「公式版未確認」は非対応を意味しません。確認できた作品固有情報がない場合も、情報不足を理由に★1へ下げません。</p><a class="experienceTheaterLink" href="experience.html">上映方式の違いを見る →</a></section>'
}
function festivalAwardOrg(title){let t=String(title||"");if(t.includes("アカデミー賞"))return "アカデミー賞";if(t.includes("ゴールデングローブ"))return "ゴールデングローブ賞";if(t.includes("BAFTA"))return "BAFTA";if(t.includes("カンヌ"))return "カンヌ国際映画祭";if(t.includes("ヴェネチア"))return "ヴェネチア国際映画祭";if(t.includes("ベルリン"))return "ベルリン国際映画祭";return ""}
function openMovie(m){
 detailMovie=m;theaterExpanded=false;
 if(m.special_screening==="asa10"&&!m.id&&!m.tmdbId){$("#detail").innerHTML='<p class="eyebrow">SPECIAL SCREENING</p><h2 style="font-size:24px;line-height:1.25">'+m.title+'</h2><section class="detailSection release"><h3>午前十時の映画祭16</h3><div class="small">'+m.date+' 〜 '+(m.end_date||m.date)+' · グループ '+(m.group||'')+'</div><div class="small" style="margin-top:8px">上映開始時間は劇場・作品により異なります。</div></section><section class="detailSection linksSec"><div class="links"><a href="search.html?search='+encodeURIComponent(m.title)+'">Cinelvaで作品を開く</a><a target="_blank" rel="noopener noreferrer" href="'+m.source_url+'">公式スケジュール</a></div></section>';showModal();return}
 if(m.event==="festival"){
  let source=m.source_url?'<a target="_blank" href="'+m.source_url+'">公式サイト</a>':'';
  let visual=m.visual_url?'<img src="'+m.visual_url+'" alt="" loading="lazy">':'';let awardOrg=festivalAwardOrg(m.title),awardLink=awardOrg?'<a href="rankings.html?axis=awards&year='+encodeURIComponent(String((m.date||"").slice(0,4)))+'&award='+encodeURIComponent(awardOrg)+'">受賞作品を見る</a>':'';$("#detail").innerHTML='<p class="eyebrow">FESTIVAL / EVENT</p><div class="festivalHero">'+visual+'<span class="festivalKind">'+(m.service||"映画祭")+'</span><h2 style="font-size:24px;line-height:1.25;margin:6px 0 0">'+m.title+'</h2>'+(m.venue?'<div class="festivalVenue">'+m.venue+'</div>':'')+'</div><section class="detailSection release"><h3>開催情報</h3><div><b>開催期間</b><br>'+(m.start_date||m.date)+(m.end_date&&m.end_date!==(m.start_date||m.date)?' 〜 '+m.end_date:'')+'</div>'+(m.venue?'<div style="margin-top:8px"><b>会場</b><br>'+m.venue+'</div>':'')+'</section>'+(m.overview?'<section class="detailSection story"><h3>概要</h3><div style="line-height:1.7">'+m.overview+'</div></section>':'')+(m.trailer_url?'<section class="detailSection"><h3>予告編・特報</h3><a target="_blank" rel="noopener noreferrer" href="'+m.trailer_url+'">予告編を見る ↗</a></section>':'')+'<section class="detailSection linksSec"><h3>関連リンク</h3><div class="links">'+awardLink+source+'</div></section>';
  showModal();return
 }
 let all=related(m),theatrical=all.find(x=>x.event==="theatrical"||x.service==="劇場公開");
 let streams=all.filter(x=>x.event==="streaming"&&x.service!=="劇場公開").sort((a,b)=>a.date.localeCompare(b.date));
 let tvs=all.filter(x=>x.event==="tv").sort((a,b)=>a.date.localeCompare(b.date));
 let todayIso=new Date().toLocaleDateString("sv-SE"),tvUpcoming=tvs.filter(x=>x.date>=todayIso),tvPast=tvs.filter(x=>x.date<todayIso);
 let av=(m.availability?{...m.availability}:null)||(m.catalog?null:((availabilitySnapshot.movies||{})[String(globalThis.CinelvaMovieIdentity?.id(m)||m.tmdbId||m.tmdb_id||m.id)]));
 const freshAvailability=av&&CinelvaDataQuality.availabilityIsFresh(av);let flat=freshAvailability?(av.flatrate||av.services||[]):[],rent=freshAvailability?(av.rent||[]):[],buy=freshAvailability?(av.buy||[]):[];
 let d=m.director_id&&directors[String(m.director_id)],works=d&&d.works?d.works:(m.director_works||[]);
 let peopleIntro='<section class="detailSection info"><h3>監督・出演者</h3><div class="small" style="line-height:1.8">'+(m.director?'監督：'+m.director+'<br>':'')+(m.cast&&m.cast.length?'主な出演：'+cinelvaCastLinks(m.cast.slice(0,8)):'')+'</div></section>';
 let filmHtml=works.length?'<section class="detailSection info"><h3>'+(m.director||"監督")+'の作品を辿る</h3><div class="small" style="margin-bottom:10px">監督のフィルモグラフィー</div><div class="filmography">'+works.slice(0,14).map(w=>{let local=movies.findIndex(x=>String(x.id||"")===String(w.id||"")||normTitle(x.title)===normTitle(w.title));let body=(w.poster?'<img src="'+w.poster+'" loading="lazy">':'<div style="width:108px;aspect-ratio:2/3;background:#222;border-radius:8px"></div>')+'<b>'+w.title+'</b><span class="small">'+(w.year||"")+' · ★ '+Number(w.score||0).toFixed(1)+'</span>';return local>=0?'<button type="button" class="filmItem relatedMovie" data-related="'+local+'" style="border:0;background:transparent;color:inherit;text-align:left;padding:0;cursor:pointer">'+body+'</button>':'<div class="filmItem"><a target="_blank" rel="noopener noreferrer" href="'+w.tmdb+'" style="color:inherit;text-decoration:none">'+body+'</a></div>'}).join("")+'</div></section>':"";
 let trailer=m.trailer_url||('https://www.youtube.com/results?search_query='+encodeURIComponent(m.title+' 予告 公式'));
 let teaser='https://www.youtube.com/results?search_query='+encodeURIComponent(m.title+' 特報 ティザー 公式');
 let rating='<div class="detailScore"><span class="scorePill">見た人の評価（TMDB） '+(Number(m.score)>0?(Number(m.score)/2).toFixed(1)+' / 5.0':'評価なし')+'</span>'+'<a class="small" target="_blank" rel="noopener noreferrer" href="https://filmarks.com/search/movies?q='+encodeURIComponent(m.title)+'">Filmarksで作品を探す </a>'+'</div>';
 let runtimeValue=Number(m.runtime??m.runtime_minutes??m.duration),runtimeLabel=Number.isFinite(runtimeValue)&&runtimeValue>0?runtimeValue+'分':'未確認';
 let info='<section class="detailSection info"><h3>作品情報</h3><div class="small">'+(m.director?'監督：'+m.director+'<br>':'')+(m.countries&&m.countries.length?'製作国：'+m.countries.join(" / ")+'<br>':'')+(m.genres&&m.genres.length?'ジャンル：'+m.genres.join(" / ")+'<br>':'')+'上映時間：'+runtimeLabel+'</div></section>';
 let streamStart=streams.length?streams.map(x=>'<b>'+x.service+'</b> '+x.date).join('<br>'):'確認できた配信開始情報なし';
 let nowStreaming=[flat.length?'見放題：'+flat.join(" / "):'',rent.length?'レンタル：'+rent.join(" / "):'',buy.length?'購入：'+buy.join(" / "):''].filter(Boolean).join('<br>')||'現在の配信先を確認できていません';
 let tvNext=tvUpcoming.length?tvUpcoming.slice(0,3).map(x=>(x.program||x.service)+' '+x.date+(x.time?' '+x.time:'')).join('<br>'):'放映予定を確認できていません';
 let timeline='<details class="detailSection history"><summary style="font-size:14px;font-weight:800;cursor:pointer">公開・配信・放送の履歴と出典を確認する</summary>'+movieTimelineHtml(m)+'</details>';
 let watch='<section class="detailSection streaming"><h3>配信・放送の確認先</h3><div class="watchSummaryGrid">'+
   '<div class="watchSummaryRow"><div class="watchSummaryLabel">配信先の観測情報</div><div class="watchSummaryValue">'+nowStreaming+(av&&av.source_url?'<br><a class="small" target="_blank" rel="noopener noreferrer" href="'+av.source_url+'">提供元で確認</a>':'')+'</div></div>'+
   '<div class="watchSummaryRow"><div class="watchSummaryLabel">TV予定</div><div class="watchSummaryValue">'+tvNext+'</div></div>'+
  '</div></section>';
 let locations=filmingLocationHtml(m);
 if(locations)locations='<section class="detailSection location">'+locations+'</section>';
 let history='';
 let context=contextHtml(m);
 let explore=exploreHtml(m);
 let experienceFit=experienceFitHtml(m);
 let story='<section class="detailSection story"><h3>あらすじ</h3><div style="line-height:1.7">'+(m.overview||"あらすじ情報はありません。")+'</div></section>';
 let fullDetailHref=CinemapCalendarContext.detailHref(m)||('search.html?'+new URLSearchParams({search:String(m.title||'')}));
 let deepDive='';
 let videos='<section class="detailSection"><h3>予告編・特報を見る</h3><div class="links"><a target="_blank" rel="noopener noreferrer" href="'+trailer+'">'+(m.trailer_url?'予告編を見る ↗':'予告編をYouTubeで検索 ↗')+'</a><a target="_blank" rel="noopener noreferrer" href="'+teaser+'">特報・ティザーをYouTubeで探す ↗</a></div></section>';
 let links='<section class="detailSection linksSec"><h3>関連リンク</h3><div class="links"><a href="'+fullDetailHref+'">作品詳細・鑑賞を記録</a>'+(m.tmdb?'<a target="_blank" rel="noopener noreferrer" href="'+m.tmdb+'">TMDB</a>':"")+(m.source_url?'<a target="_blank" rel="noopener noreferrer" href="'+m.source_url+'">情報源</a>':"")+'<a target="_blank" rel="noopener noreferrer" href="https://filmarks.com/search/movies?q='+encodeURIComponent(m.title)+'">Filmarksで作品を検索</a></div></section>';
 let theater=theatrical?'<section class="detailSection theater"><h3>劇場別上映スケジュール</h3><div id="theaterResult">'+theaterScheduleHtml(m)+'</div></section>':"";
 $("#detail").innerHTML='<p class="eyebrow">MOVIE</p><h2 style="font-size:24px;line-height:1.25;margin:8px 0 8px">'+m.title+'</h2>'+rating+info+timeline+story+experienceFit+peopleIntro+filmHtml+locations+watch+videos+links+theater;
 showModal();
 document.querySelectorAll(".relatedMovie").forEach(b=>b.onclick=()=>openMovie(movies[+b.dataset.related]))
}
function streamServiceColor(name){
 const colors={
  "Netflix":"#b51f1f","Prime Video":"#2385c7","Disney+":"#4b63d8","U-NEXT":"#8b59c5","Hulu":"#2c9a63",
  "Apple TV+":"#d7d7d7","ABEMA":"#52b6a6","Lemino":"#e0a52b","FOD":"#e0526d","WOWOWオンデマンド":"#4f72d8","DMM TV":"#d85ec5","Rakuten TV":"#d64545"
 };
 return colors[name]||"#7d8796"
}
function tvChannelColor(name){
 const colors={"日本テレビ":"#d8b62f","テレビ朝日":"#d85a4d","TBS":"#4b78d1","テレビ東京":"#53a06b","フジテレビ":"#7d68c4","NHK総合":"#8a8f98"};
 return colors[name]||"#7d8796"
}
function renderLegend(){if(mode==="events"){$("#legend").innerHTML="屋外上映・野外映画祭";return;}
 if(mode==="streaming"){
  $("#legend").innerHTML=streamingReleaseServices().map(s=>'<span><i style="background:'+streamServiceColor(s)+'"></i>'+s+'</span>').join("")
 }else if(mode==="theatrical"){
  $("#legend").innerHTML='<span class="l-theatrical"><i></i>通常公開</span><span class="l-revival"><i></i>リバイバル上映</span><span class="l-asa10"><i></i>午前十時の映画祭</span>'
 }else if(mode==="tv"){
  let stations=["日本テレビ","テレビ朝日","TBS","テレビ東京","フジテレビ","NHK総合"];
  $("#legend").innerHTML=stations.map(s=>'<span><i style="background:'+tvChannelColor(s)+'"></i>'+s+'</span>').join("")+'<span class="legendStatus"><b class="tvFirstBadge">初</b>地上波初</span>'
 }else{
  $("#legend").innerHTML='<span><i style="background:#7b61d1"></i>国内映画祭</span><span><i style="background:#c65a8a"></i>海外映画祭</span><span><i style="background:#b07a2d"></i>国内イベント</span>'
 }
}
function setMode(next){if(next==="events"&&!outdoorEvents.length)loadOutdoorEvents();streamRangeStart=null;theatricalRangeStart=null;mode=next;active="すべて";localStorage.setItem("cinemaNow.mode",mode);localStorage.setItem("cinemaNow.active",active);render()}
function render(){globalThis.CinelvaOfficialOffers?.setFilter({mode,service:active});renderLegend();document.querySelectorAll(".modeTab").forEach(b=>b.classList.toggle("active",b.dataset.mode===mode));renderChips();renderCal()}
let backendConfigPromise=null;
async function getBackendConfig(){
  if(!backendConfigPromise){
    backendConfigPromise=fetch("data/backend.json?"+Date.now(),{cache:"no-store"})
      .then(r=>r.ok?r.json():null)
      .catch(()=>null);
  }
  return backendConfigPromise;
}
async function fetchBackendOrFallback(apiPath,fallbackPath){
  try{
    const cfg=await getBackendConfig();
    if(cfg&&cfg.enabled&&cfg.base_url){
      const base=String(cfg.base_url).replace(/\/$/,"");
      const apiRes=await fetch(base+apiPath,{cache:"no-store"});
      if(apiRes.ok)return apiRes;
    }
  }catch(e){console.warn("API backend unavailable; using static JSON fallback",apiPath,e)}
  return fetch(fallbackPath+"?"+Date.now(),{cache:"no-store"});
}
function applyRuntimePreset(){
 const v=$("#runtimePreset").value;
 if(v==="90"){runtimeMin=0;runtimeMax=90}
 else if(v==="120"){runtimeMin=0;runtimeMax=120}
 else if(v==="150"){runtimeMin=0;runtimeMax=150}
 else if(v==="180plus"){runtimeMin=180;runtimeMax=0}
 else if(v==="all"){runtimeMin=0;runtimeMax=0}
 else{runtimeMin=Math.max(0,Number($("#runtimeMin").value)||0);runtimeMax=Math.max(0,Number($("#runtimeMax").value)||0)}
 $("#runtimeMin").value=runtimeMin||"";$("#runtimeMax").value=runtimeMax||"";
 renderSearchResults()
}
const runtimePresetEl=$("#runtimePreset"),runtimeMinEl=$("#runtimeMin"),runtimeMaxEl=$("#runtimeMax"),searchFilterBtnEl=$("#searchFilterBtn"),searchFilterPanelEl=$("#searchFilterPanel"),localSearchEl=$("#q");
if(runtimePresetEl)runtimePresetEl.onchange=()=>{applyRuntimePreset();if(searchFilterPanelEl)searchFilterPanelEl.classList.remove("show");if(searchFilterBtnEl)searchFilterBtnEl.setAttribute("aria-expanded","false");renderSearchResults()};
if(runtimeMinEl)runtimeMinEl.oninput=()=>{if(runtimePresetEl)runtimePresetEl.value="custom";runtimeMin=Math.max(0,Number(runtimeMinEl.value)||0);renderSearchResults()};
if(runtimeMaxEl)runtimeMaxEl.oninput=()=>{if(runtimePresetEl)runtimePresetEl.value="custom";runtimeMax=Math.max(0,Number(runtimeMaxEl.value)||0);renderSearchResults()};
if(searchFilterBtnEl)searchFilterBtnEl.onclick=e=>{e.stopPropagation();if(!searchFilterPanelEl)return;let show=!searchFilterPanelEl.classList.contains("show");searchFilterPanelEl.classList.toggle("show",show);searchFilterBtnEl.setAttribute("aria-expanded",show?"true":"false")};
if(localSearchEl){
 localSearchEl.oninput=renderSearchResults;
 localSearchEl.onkeydown=async e=>{if(e.key==="Enter"){e.preventDefault();let rows=searchMovieResults();if(rows.length){closeSearchFocus();requestAnimationFrame(()=>openMovie(rows[0]));return}let q=localSearchEl.value.trim();if(q.length>=2){await fetchRemoteMovieResults(q);let remote=remoteMovieResults[0];if(remote)openRemoteMovie(remote)}}};
}
document.addEventListener("click",e=>{if(!e.target.closest(".searchBox")){const sr=$("#searchResults");if(sr)sr.classList.remove("show");if(searchFilterPanelEl)searchFilterPanelEl.classList.remove("show");if(searchFilterBtnEl)searchFilterBtnEl.setAttribute("aria-expanded","false")}});
$("#prev").onclick=()=>{view=new Date(view.getFullYear(),view.getMonth()-1,1);if(mode==="streaming")streamRangeStart=monthPageStart(view);else if(mode==="theatrical")theatricalRangeStart=monthPageStart(view);renderCal()};
$("#next").onclick=()=>{view=new Date(view.getFullYear(),view.getMonth()+1,1);if(mode==="streaming")streamRangeStart=monthPageStart(view);else if(mode==="theatrical")theatricalRangeStart=monthPageStart(view);renderCal()};
$("#close").onclick=hideModal;
$("#modal").onclick=e=>{if(e.target.id==="modal")hideModal()};

function revivalNorm(s){return String(s||"").toLowerCase().normalize("NFKC").replace(/[\s　・･:：!！?？「」『』【】\[\]()（）\-―ー]/g,"")}
function applyRevivalClassification(){
 const hist=(releaseHistory.records||[]).filter(r=>r.kind==="theatrical"&&r.date),DAY=86400000;
 for(const m of movies){
  if(m.special_screening==="asa10"||m.event!=="theatrical"||!m.date)continue;
  const cur=new Date(m.date+"T00:00:00"),key=revivalNorm(m.title),id=String(m.id||m.tmdbId||"");
  const old=hist.some(r=>{if(!r.date)return false;const rd=new Date(r.date+"T00:00:00");if((cur-rd)<180*DAY)return false;return (id&&String(r.id||r.tmdbId||"")===id)||(key&&revivalNorm(r.title)===key)});
  if(old){m.service="リバイバル上映";m.revival=true}
 }
}
function morningTenQuery(title){return String(title||"").replace(/（\d{4}年版）/g,"").replace(/【[^】]+】/g,"").trim()}
function titleYearHint(title){const m=String(title||"").match(/（(\d{4})年版）/);return m?m[1]:""}
async function hydrateMorningTenPosters(){for(const m of movies.filter(m=>(m.special_screening==="asa10"||m.service==="リバイバル上映")&&!m.poster)){const shared=window.CinelvaMovieIdentity,hit=await shared?.fetchOne({...m,title:morningTenQuery(m.title),year:m.release_year||m.year||titleYearHint(m.title)});if(hit){m.poster=shared.posterFor(hit);m.tmdbId=hit.tmdbId;m.score=hit.score??m.score;m.votes=hit.votes??m.votes}}}

async function hydrateStreamingPosters(){const rows=movies.filter(m=>m.event==="streaming"&&!m.poster),unresolved=[];let recovered=0;for(const m of rows){const shared=window.CinelvaMovieIdentity,hit=await shared?.fetchOne(m);if(hit?.poster){m.poster=shared.posterFor(hit);m.tmdbId=hit.tmdbId;recovered++}else unresolved.push({title:m.title,tmdbId:shared?.id(m)||null,reason:shared?.id(m)||shared?.year(m)?'verified source unavailable':'missing TMDB ID and release year'})}window.CinelvaStreamingPosterAudit={total:movies.filter(m=>m.event==="streaming").length,initiallyMissing:rows.length,recovered,unresolved,remaining:unresolved.length};if(recovered)render()}

async function fastInitialCalendarPaint(){
 try{
  const r=await fetch("data/movies.json",{cache:"force-cache"});
  if(!r.ok)return;
  const d=await r.json();
  const firstMovies=d.movies||[];
  if(!firstMovies.length)return;
  movies=CinemapCalendarDedupe.dedupe(firstMovies);window.CinelvaMovieIdentity?.ingestMany(movies);
  applyRevivalClassification();
  render();
 }catch(e){console.warn("fast calendar paint unavailable",e)}
}
async function boot(){await fastInitialCalendarPaint();try{let [mr,tr,dr,fr,er,sr,hr,ar,lr,tdr,spr,rr]=await Promise.all([fetchBackendOrFallback("/api/calendar","data/movies.json"),fetchBackendOrFallback("/api/tv","data/tv.json").catch(()=>null),fetch("data/directors.json").catch(()=>null),fetch("data/rankings_extra.json").catch(()=>null),fetch("data/events.json").catch(()=>null),fetchBackendOrFallback("/api/theaters","data/theater_schedules.json").catch(()=>null),fetch("data/release_history.json").catch(()=>null),fetch("data/availability.json").catch(()=>null),fetch("data/locations.json").catch(()=>null),fetchBackendOrFallback("/api/theater-directory","data/theaters_master.json").catch(()=>null),fetch("data/special_screenings.json").catch(()=>null),fetch("data/revival_screenings.json").catch(()=>null)]);let md=await mr.json();if(!(md.movies||[]).length){let fallback=await fetch("data/movies.json");if(fallback.ok)md=await fallback.json()}movies=md.movies||[];if(spr&&spr.ok){let sp=await spr.json();for(const x of(sp.screenings||[]))movies.push({...x,revival:false})}if(rr&&rr.ok){let rv=await rr.json();for(const x of(rv.screenings||[]))movies.push({...x,revival:true,service:"リバイバル上映"})}
// Reset a stale streaming-service filter if it no longer exists in the loaded catalog.
if(mode==="streaming"&&active!=="すべて"&&!movies.some(m=>m.event==="streaming"&&m.service===active)){active="すべて";localStorage.setItem("cinemaNow.active",active)}
// If a remembered streaming filter has no titles in the currently visible six-week window,
// fall back to all services instead of rendering an apparently empty catalog.
if(mode==="streaming"&&active!=="すべて"){
  let mf=new Date(view.getFullYear(),view.getMonth(),1),wd=(mf.getDay()+6)%7,ws=new Date(mf),we=new Date(mf);
  ws.setHours(0,0,0,0);ws.setDate(mf.getDate()-wd);we=new Date(ws);we.setDate(ws.getDate()+41);
  const inWindow=m=>{if(m.event!=="streaming"||!m.date)return false;const d=new Date(m.date+"T00:00:00");return d>=ws&&d<=we};
  if(movies.some(inWindow)&&!movies.some(m=>inWindow(m)&&m.service===active)){active="すべて";localStorage.setItem("cinemaNow.active",active)}
}
if(tr&&tr.ok){let td=await tr.json();for(let t of(td.movies||[])){let base=movies.find(x=>x.title===t.title);movies.push({...base,...t})}}if(er&&er.ok){let ed=await er.json();festivalEvents=ed.events||[];festivalEvents.filter(ev=>ev.service!=="国内イベント").forEach(ev=>movies.push({...ev,start_date:ev.date,event:"festival"}))}if(sr&&sr.ok){theaterSchedules=await sr.json()}if(hr&&hr.ok){releaseHistory=await hr.json()}if(ar&&ar.ok){availabilitySnapshot=await ar.json()}if(lr&&lr.ok){filmingLocations=await lr.json()}if(tdr&&tdr.ok){let td=await tdr.json();theaterDirectory=td.theaters||[]}if(dr&&dr.ok){let dd=await dr.json();directors=dd.directors||{}}movies=CinemapCalendarDedupe.dedupe(movies);window.CinelvaMovieIdentity?.ingestMany(movies);applyRevivalClassification();await hydrateMorningTenPosters();render();hydrateStreamingPosters().catch(()=>{});const initialSearch=new URLSearchParams(location.search).get("search");if(initialSearch){$("#q").value=initialSearch;document.querySelectorAll(".gSearch").forEach(x=>x.value=initialSearch);renderSearchResults();await fetchRemoteMovieResults(initialSearch)}}catch(e){$("#dates").innerHTML='<div class="empty">データを読み込めませんでした</div>'} }
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("#modal").classList.contains("show"))hideModal();if(e.key==="Escape")closeDrawer()});function openDrawer(){$("#gDrawer").classList.add("show");$("#gDrawerMask").classList.add("show")}function closeDrawer(){$("#gDrawer").classList.remove("show");$("#gDrawerMask").classList.remove("show")}$("#gMenuBtn").onclick=openDrawer;$("#gDrawerClose").onclick=closeDrawer;$("#gDrawerMask").onclick=closeDrawer;
if(mode==="events")loadOutdoorEvents();boot();
</script><script>
(()=>{const b=document.getElementById("gMenuBtn"),d=document.getElementById("gDrawer"),m=document.getElementById("gDrawerMask"),x=document.getElementById("gDrawerClose");if(!b||!d||!m)return;const open=()=>{d.classList.add("show");m.classList.add("show")},close=()=>{d.classList.remove("show");m.classList.remove("show")};b.addEventListener("click",open);m.addEventListener("click",close);x&&x.addEventListener("click",close)})();
</script>
<script>
function applyHeaderSearchParam(){
 const term=new URLSearchParams(location.search).get("search");
 if(!term)return;
 document.querySelectorAll(".gSearch").forEach(x=>x.value=term);
 const local=document.getElementById("q");
 if(local){
  local.value=term;
  const fire=()=>local.dispatchEvent(new Event("input",{bubbles:true}));
  setTimeout(fire,300);setTimeout(fire,1000);
 }
}
window.addEventListener("load",applyHeaderSearchParam);
</script>
<!-- Cinelva deployment v0.4.74; rating UI #309 -->
<style>
@media(max-width:760px){
 html{width:100%;max-width:100%;overflow-x:hidden!important;overscroll-behavior-x:none;touch-action:pan-y pinch-zoom}
 body{width:100%;max-width:100%;overflow-x:hidden!important;overscroll-behavior-x:none;touch-action:pan-y pinch-zoom}
 main,.wrap{min-width:0;max-width:100%}
 /* Restrict accidental sideways gestures on the page, but preserve explicitly scrollable strips. */
 .modeTabs,.filmography,.works,.criticMatrix,.filmRow,[data-horizontal-scroll]{touch-action:pan-x pan-y!important}
 .cinelva-rating-controls,.cinelva-score-track{touch-action:none!important}
}
.cinelvaEventTab{text-decoration:none;text-align:center;display:inline-flex;align-items:center;justify-content:center}
</style>
<!-- frontend-deploy-trigger: discover-recommendations-v1 -->
<script src="js/movie-grid-sort.js?v=20261024-concrete-sort" defer></script><script src="js/cinelva-library-records.js?v=20261018-safe-film-edits"></script><script>window.CinelvaRatingResolve=(i)=>movies[Number(i)];</script><script src="js/cinelva-quick-rate.js?v=20261021-remove-tv-method"></script></body></html>
````

### `cinelva/search.html`

````text
<!doctype html><html lang="ja"><head><base href="../"><meta name="robots" content="noindex,nofollow"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>作品検索 | Cinelva</title><script src="js/theme.js?v=20261023-frame-2"></script>
<style>:root{--bg:#0a0a0a;--panel:#141414;--line:#292929;--text:#f5f5f5;--muted:#999}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Yu Gothic",sans-serif}.wrap{max-width:1050px;margin:auto;padding:0 18px}header{position:sticky;top:0;z-index:5;background:#0a0a0af2;border-bottom:1px solid var(--line)}.nav{height:72px;display:flex;align-items:center;gap:14px}.logo{width:166px;max-width:32vw}.form{display:flex;flex:1;gap:8px}.form input{min-width:0;flex:1;background:#111;border:1px solid #3a3a3a;border-radius:22px;padding:11px 16px;color:#fff;font-size:16px}.form button{border:0;border-radius:20px;padding:0 16px;font-weight:800}.hero{padding:28px 0 14px}.hero h1{font-size:25px;margin:0 0 7px}.hero p,.status,.small{color:var(--muted)}.status{padding:16px 0}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;padding-bottom:50px}.card{background:var(--panel);border:1px solid var(--line);border-radius:13px;overflow:hidden;cursor:pointer;color:inherit}.poster{aspect-ratio:2/3;background:#222}.poster img{width:100%;height:100%;object-fit:cover}.body{padding:10px}.title{font-weight:800;line-height:1.35}.meta,.score{font-size:12px;margin-top:6px}.meta{color:var(--muted)}.modal{display:none;position:fixed;inset:0;background:#000b;z-index:100;overflow:auto}.modal.show{display:block}.sheet{width:min(760px,100%);min-height:100%;margin-left:auto;background:#101010;padding:24px 20px 60px}.close{float:right;width:40px;height:40px;border-radius:50%;border:0;font-size:24px}.detailTop{display:grid;grid-template-columns:120px 1fr;gap:16px;clear:both}.detailTop img{width:120px;border-radius:9px}.detailTop h2{margin:4px 0 8px}.creatorTrail{margin-top:10px;border:1px solid #333;border-radius:9px;padding:9px 10px;background:#111}.creatorTrail strong{display:block;font-size:9px;color:#777;letter-spacing:.08em}.creatorTrail span{display:block;font-size:10px;color:#bbb;margin-top:3px}.creatorTrailActions{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px}.creatorTrailActions a{border:1px solid #383838;border-radius:999px;padding:5px 8px;color:#ccc;text-decoration:none;font-size:8px}.small{font-size:13px;line-height:1.7}.section{border-top:1px solid var(--line);margin-top:20px;padding-top:16px}.detailPhase{margin:26px 0 10px;padding-top:14px;border-top:1px solid #343434}.detailPhase:first-of-type{margin-top:20px}.detailPhaseNo{font-size:9px;color:#777;letter-spacing:.16em}.detailPhase h3{font-size:17px;margin:4px 0 3px}.detailPhase p{margin:0;color:#777;font-size:10px;line-height:1.5}.detailPhase.after h3{font-size:20px}.relatedGroups{display:grid;gap:14px}.relatedGroupTitle{font-size:10px;color:#777;letter-spacing:.08em}.works{display:flex;gap:11px;overflow:auto}.work{flex:0 0 100px}.work img{width:100px;aspect-ratio:2/3;object-fit:cover;border-radius:7px}.work b{font-size:11px;display:block}.links a{color:#fff;margin-right:14px}.dna{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.dnaCell{background:#171717;border:1px solid var(--line);border-radius:9px;padding:10px}.dnaCell strong{display:block;font-size:11px;color:#888;margin-bottom:5px}.dnaCell a{color:#fff;text-decoration:none;font-size:13px;font-weight:750}.dnaCard{display:block;padding:6px 0;border-top:1px solid #252525}.dnaCard:first-of-type{border-top:0}.dnaRoleNote{display:block;color:#777;font-size:9px;line-height:1.45;margin-top:3px}.watchNow{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.watchAction{display:block;background:#181818;border:1px solid var(--line);border-radius:10px;padding:12px;color:#fff;text-decoration:none}.watchAction strong{display:block;font-size:13px}.watchAction span{display:block;color:#888;font-size:11px;margin-top:4px}.viewGuide{background:linear-gradient(135deg,#1b1515,#121212);border:1px solid #553333;border-radius:11px;padding:14px}.viewBest{font-size:21px;font-weight:900;margin:5px 0 8px}.reason{font-size:12px;color:#bbb;margin:4px 0}.sourceLink{font-size:11px;color:#aaa}.criticIntro{background:#0d0d0d;border:1px solid var(--line);border-radius:14px;padding:14px}.criticGate{border:1px solid #343434;border-radius:12px;padding:16px;background:#111;margin-top:10px}.criticGate strong{display:block;font-size:14px}.criticGate p{font-size:10px;color:#888;line-height:1.6;margin:7px 0 10px}.criticGate button{border:0;border-radius:9px;padding:9px 12px;font-weight:800;cursor:pointer}.criticBody.locked{display:none}.criticLead{font-size:12px;color:#aaa;line-height:1.65}.criticPath{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin-top:12px}.criticPathStep{position:relative;border:1px solid #292929;border-radius:9px;padding:10px;background:#111;min-height:68px;color:inherit;text-align:left}.criticPathStep[data-path]{cursor:pointer}.criticPathStep[data-path]:hover{border-color:#555;background:#151515}.criticPathStep.active{border-color:#ddd;background:#1c1c1c}.criticPathStep.active strong{color:#eee}.criticPathStep.active span{color:#ddd}.criticPathStep:disabled{opacity:.38;cursor:default}.criticPathStep:disabled:hover{border-color:#292929;background:#111}.criticPathStep:not(:last-child):after{content:"→";position:absolute;right:-8px;top:24px;color:#555;font-size:12px;z-index:2}.criticPathStep strong{display:block;font-size:9px;color:#777;letter-spacing:.08em}.criticPathStep span{display:block;font-size:10px;color:#bbb;line-height:1.45;margin-top:5px}@media(max-width:600px){.criticPath{grid-template-columns:1fr 1fr}.criticPathStep:nth-child(2):after{display:none}.criticPathStep:not(:last-child):after{right:-7px}}.criticMap{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}.criticNode{position:relative;border:1px solid #303030;background:#151515;color:#eee;border-radius:11px;padding:12px 12px 12px 42px;text-align:left;cursor:pointer;min-height:92px;transition:.16s}.criticNode:hover{border-color:#555}.criticNode.active{border-color:#aaa;background:#1d1d1d}.criticNo{position:absolute;left:12px;top:12px;width:21px;height:21px;border:1px solid #444;border-radius:50%;display:grid!important;place-items:center;color:#aaa!important;font-size:9px!important;margin:0!important}.criticNode.active .criticNo{background:#eee;color:#111!important;border-color:#eee}.criticNode b{display:block;font-size:13px}.criticNode span{display:block;color:#858585;font-size:10px;line-height:1.45;margin-top:5px}.criticPanel{display:none;margin-top:10px;border:1px solid #303030;border-radius:11px;padding:14px;background:#121212}.criticPanel.show{display:block}.criticQuestion{font-size:16px;font-weight:850;line-height:1.45}.criticGuide{margin-top:12px;border-top:1px solid #292929;padding-top:10px}.criticGuide summary{cursor:pointer;color:#888;font-size:10px;font-weight:750}.criticGuide[open] summary{color:#bbb}.criticNextLabel{margin-top:14px;font-size:9px;color:#777;letter-spacing:.08em}.criticPanelGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}.criticLens{border-top:1px solid #292929;padding-top:9px}.criticLens strong{display:block;font-size:10px;color:#777;letter-spacing:.08em;margin-bottom:5px}.criticLens div{font-size:11px;color:#bbb;line-height:1.65}.criticBridge{margin-top:12px;padding:10px;border:1px dashed #343434;border-radius:8px;font-size:11px;color:#aaa;line-height:1.6}.criticActions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}.criticAction{border:1px solid #3a3a3a;background:#181818;color:#eee;border-radius:8px;padding:8px 10px;font-size:10px;font-weight:750;cursor:pointer}.criticAction:hover{border-color:#777}.criticHuman{margin-top:14px;border-top:1px solid #292929;padding-top:12px}.criticHumanHead{display:flex;align-items:end;justify-content:space-between;gap:10px}.criticHumanHead b{font-size:13px}.criticHumanHead span{font-size:9px;color:#777}.ytBrand{display:block;width:151px;height:32px;overflow:hidden;background-image:url("https://developers.google.com/static/youtube/images/youtube-logos-2x.png");background-size:205px 355px;background-position:-27px -36px;background-repeat:no-repeat}.ytBrandWrap{display:flex;align-items:center;gap:8px;text-decoration:none}.ytBrandNote{font-size:8px!important;color:#777!important;margin:0!important}.criticConsent{margin-top:10px;padding:11px;border:1px solid #343434;border-radius:9px;background:#101010;font-size:10px;color:#aaa;line-height:1.6}.criticConsent label{display:flex;gap:8px;align-items:flex-start}.criticConsent input{margin-top:3px}.criticConsent a{color:#ddd}.criticLoad{margin-top:8px;border:1px solid #444;background:#eee;color:#111;border-radius:8px;padding:8px 10px;font-weight:800;font-size:10px;cursor:pointer}.criticFilterLabel{font-size:8px;color:#666;letter-spacing:.08em;margin-top:10px}.criticOverview{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.criticOverview button{border:1px solid #343434;background:#111;color:#bbb;border-radius:999px;padding:6px 9px;font-size:9px;cursor:pointer}.criticOverview button.active{background:#eee;color:#111;border-color:#eee}.criticMatrix{margin-top:12px;border:1px solid #292929;border-radius:10px;overflow:auto;background:#101010}.criticMatrixTitle{font-size:9px;color:#777;padding:9px 10px;border-bottom:1px solid #252525}.criticMatrixGrid{display:grid;gap:0;min-width:520px}.criticMatrixCell{min-height:34px;padding:7px 8px;border-right:1px solid #252525;border-bottom:1px solid #252525;font-size:8px;color:#777;display:flex;align-items:center}.criticMatrixHead{color:#aaa;font-weight:800;background:#141414}.criticMatrixChannel{color:#bbb;font-weight:750;background:#131313;position:sticky;left:0;z-index:1}.criticMatrixHit{color:#eee;cursor:pointer;justify-content:center}.criticMatrixHit:hover{background:#1c1c1c}.criticMatrixEmpty{justify-content:center;color:#444}.criticVideos{display:grid;gap:8px;margin-top:10px}.criticVideo{display:grid;grid-template-columns:112px 1fr;gap:10px;color:inherit;text-decoration:none;border:1px solid #2d2d2d;border-radius:9px;padding:8px;background:#151515}.criticVideo img{width:112px;aspect-ratio:16/9;object-fit:cover;border-radius:6px;background:#222}.criticVideo b{font-size:11px;line-height:1.45}.youtubeSource{display:inline-flex!important;align-items:center;gap:5px;width:max-content;border:1px solid #444;border-radius:999px;padding:3px 7px;margin:0 0 6px!important;font-size:8px!important;font-weight:800;color:#eee!important;letter-spacing:.02em}.youtubeSource:before{content:"▶";font-size:7px}.cinemapLensLabel{display:block!important;color:#666!important;font-size:8px!important;margin-top:7px!important}.criticVideo span{display:block;color:#818181;font-size:9px;margin-top:5px}.criticTags{display:flex;gap:5px;flex-wrap:wrap;margin-top:7px}.criticTag{display:inline-block!important;border:1px solid #3a3a3a;border-radius:999px;padding:3px 6px;color:#b8b8b8!important;font-size:8px!important;margin:0!important;background:#101010}.criticHumanNote{font-size:9px;color:#666;line-height:1.55;margin-top:8px}@media(max-width:520px){.criticVideo{grid-template-columns:96px 1fr}.criticVideo img{width:96px}}.focusPulse{animation:focusPulse 1.1s ease}@keyframes focusPulse{0%{box-shadow:0 0 0 0 #ffffff00}35%{box-shadow:0 0 0 2px #ffffff55}100%{box-shadow:0 0 0 0 #ffffff00}}.criticNote{font-size:10px;color:#6f6f6f;margin-top:11px;line-height:1.55}@media(max-width:520px){.criticMap,.criticPanelGrid{grid-template-columns:1fr}}.deepTitle{display:flex;justify-content:space-between;align-items:end}.deepTitle span{font-size:10px;color:#888}@media(max-width:650px){.logo{width:150px}.dna{grid-template-columns:1fr 1fr}.grid{grid-template-columns:repeat(2,1fr);gap:11px}.detailTop{grid-template-columns:100px 1fr}.detailTop img{width:100px}}.gTop{position:sticky;top:0;z-index:90;background:rgba(9,9,9,.97);backdrop-filter:blur(14px);border-bottom:1px solid #262626}.gNav{height:62px;display:flex;align-items:center;gap:12px}.gLogo{display:block;height:31px;width:auto;max-width:180px}.gSearchForm{margin-left:auto;display:flex;align-items:center;width:min(360px,42vw);height:36px;border:1px solid #333;border-radius:18px;background:#111;overflow:hidden}.gSearch{min-width:0;flex:1;height:100%;border:0;outline:0;background:transparent;color:#f2f2f2;padding:0 4px 0 13px}.gSearchBtn{width:38px;height:100%;border:0;background:transparent;color:#aaa;font-size:19px}.gMenuBtn{width:40px;height:40px;border:0;background:transparent;color:#f2f2f2;display:grid;place-items:center}.gMenuLines,.gMenuLines:before,.gMenuLines:after{display:block;width:19px;height:1px;background:currentColor;content:""}.gMenuLines{position:relative}.gMenuLines:before{position:absolute;top:-6px}.gMenuLines:after{position:absolute;top:6px}.gDrawerMask{position:fixed;inset:0;background:#0009;z-index:98;display:none}.gDrawerMask.show{display:block}.gDrawer{position:fixed;top:0;right:0;height:100dvh;width:min(320px,84vw);background:#111318;border-left:1px solid #292929;z-index:99;transform:translateX(100%);transition:.22s ease;padding:20px}.gDrawer.show{transform:translateX(0)}.gDrawerHead{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}.gDrawerClose{width:38px;height:38px;border:0;border-radius:50%;background:#1b1d22;color:#f2f2f2;font-size:22px}.gDrawer a{display:block;color:#f2f2f2;text-decoration:none}.gDrawer>a{font-size:17px;font-weight:750;padding:14px 4px;border-bottom:1px solid #292929}@media(max-width:600px){.gNav{height:58px;gap:8px}.gLogo{height:28px;max-width:150px}.gSearchForm{width:auto;flex:1;min-width:0;height:34px}.gSearchBtn{width:32px}.gMenuBtn{width:36px}}
/* integrated viewing timeline + format recommendations */
.watchTimeline{display:grid;gap:0;border:1px solid var(--line);border-radius:10px;overflow:hidden;background:#111}.watchTimelineRow{display:grid;grid-template-columns:64px minmax(0,1fr);gap:10px;padding:10px 11px;border-top:1px solid #252525}.watchTimelineRow:first-child{border-top:0}.watchTimelineWhen{font-size:9px;color:#777;font-weight:850}.watchTimelineLabel{font-size:11px;font-weight:850}.watchTimelineDetail{font-size:10px;color:#999;margin-top:3px;line-height:1.45}.formatRatings{display:grid;gap:7px;margin-top:10px}.formatRating{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:10px 11px;border:1px solid #2d2d2d;border-radius:9px;background:#131313}.formatRating b{font-size:11px}.formatRating small{display:block;color:#888;font-size:9px;margin-top:4px;line-height:1.45}.formatStars{font-size:12px;letter-spacing:.05em;color:#f0c86a;white-space:nowrap;font-weight:900}.formatNote{font-size:9px;color:#666;line-height:1.5;margin-top:8px}.formatLink{display:inline-block;margin-top:9px;color:#ddd;font-size:10px}.formatRating.best{border-color:#665d39;background:#191710}.formatBadge{display:inline-block;margin-left:6px;padding:2px 6px;border:1px solid #665d39;border-radius:999px;color:#eadb96;font-size:8px;vertical-align:1px}.formatReasonTitle{font-size:9px;color:#777;letter-spacing:.08em;margin-top:6px}.formatConfidence{font-size:8px;color:#666;margin-top:5px}.formatSources{display:flex;gap:7px;flex-wrap:wrap;margin-top:6px}.formatSources a{font-size:8px;color:#aaa}.formatSub{margin-top:7px;padding-top:7px;border-top:1px solid #292929;color:#999;font-size:9px;line-height:1.5}

/* screening recommendation v3 */
.formatHero{margin-top:10px;padding:15px 16px;border:1px solid #514b33;border-radius:13px;background:linear-gradient(135deg,#1b1911,#121212)}
.formatHeroEyebrow{font-size:9px;color:#aaa;letter-spacing:.08em;font-weight:800}.screeningLegacyHeroTitle{font-size:21px;font-weight:900;margin-top:5px}.formatHeroStars{font-size:15px;color:#f0c86a;letter-spacing:.04em}.formatHeroReason{margin-top:7px;color:#c7c7c7;font-size:11px;line-height:1.55}
.formatCompactGrid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-top:9px}.formatCompact{border:1px solid #2c2c2c;border-radius:9px;background:#121212;overflow:hidden}.formatCompact[open]{border-color:#494949}.formatCompact summary{list-style:none;cursor:pointer;padding:9px 8px}.formatCompact summary::-webkit-details-marker{display:none}.formatCompactName{display:block;font-size:10px;font-weight:850;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.formatCompactStars{display:block;margin-top:3px;color:#f0c86a;font-size:10px;letter-spacing:-.03em}.formatCompactVerdict{display:block;margin-top:4px;color:#888;font-size:8px;line-height:1.35}.formatCompactBody{border-top:1px solid #282828;padding:9px 8px}.formatMetric{margin-top:7px}.formatMetric:first-child{margin-top:0}.formatMetric b{display:block;color:#777;font-size:8px;letter-spacing:.05em}.formatMetric span{display:block;color:#bbb;font-size:9px;line-height:1.5;margin-top:2px}.formatSources{margin-top:7px}.formatSources a{display:block;color:#aaa;font-size:8px;line-height:1.5;margin-top:3px}.formatLegend{color:#666;font-size:8px;line-height:1.5;margin-top:8px}
@media(max-width:650px){.formatCompactGrid{grid-template-columns:repeat(2,minmax(0,1fr))}.formatCompact:first-child{grid-column:1/-1}.screeningLegacyHeroTitle{font-size:19px}}


.inlineCriticGate{border:1px solid #444;border-radius:10px;padding:14px;margin-top:12px}.inlineCriticGate button{border:1px solid #777;border-radius:8px;background:#eee;color:#111;font-size:14px;font-weight:700;padding:9px 12px;cursor:pointer}.inlineCritic h4{font-size:16px;margin:16px 0 6px}.inlineCritic p,.inlineCritic li{font-size:14px;line-height:1.65}.inlineCritic ul{padding-left:20px}.inlineCritic li{margin-bottom:8px}.inlineCritic a{color:#d9e7ff}.inlineCritic .small{font-size:14px}.inlineCriticSources{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 12px}.inlineCriticSources a{border:1px solid #454545;border-radius:8px;padding:7px 9px;text-decoration:none;font-size:14px}
/* Detail reading hierarchy: quiet metadata, clear section landmarks, compact cards. */
#detail .works{min-width:0;max-width:100%}
.modal{overflow-x:hidden}
.modal .sheet{overflow-x:hidden}
#detail .detailPhase{margin:52px 0 14px;padding:22px 0 0 15px;border-top:0;border-left:2px solid #494641}
#detail .detailPhase.after{border-color:#53636b}
#detail .detailPhase.deeper{border-color:#685b4a}
#detail .detailPhaseNo{font-size:10px;line-height:1.3;font-weight:650;letter-spacing:.18em;color:#888}
#detail .detailPhase h3,#detail .detailPhase.after h3{font-size:clamp(25px,5vw,30px);line-height:1.28;font-weight:850;letter-spacing:-.025em;margin:8px 0 7px;color:#f6f4ef}
#detail .detailPhase p{font-size:13px;line-height:1.6;color:#aaa;margin:0}
#detail .section{margin-top:16px;padding-top:14px;border-color:#272727}
#detail .section h3{font-size:18px;line-height:1.4;font-weight:750;margin:0 0 9px}
#detail .section .small{font-size:13px;line-height:1.7;color:#b2b2b2}
#detail .deepTitle{align-items:start;gap:5px;flex-direction:column;margin-bottom:8px}
#detail .deepTitle h3{font-size:19px;margin:0}
#detail .deepTitle span{color:#898f92;font-size:11px;line-height:1.4}
#detail .criticSection{background:#151719;border:1px solid #293039;border-radius:14px;padding:16px;margin-top:14px}
#detail .criticSection .inlineCriticGate{background:#101214;border:0;border-radius:9px;padding:12px;margin-top:14px}
#detail .inlineCriticGate .small{margin:0 0 12px}
#detail .inlineCriticGate button{display:block;width:100%;min-height:46px;border:0;border-radius:9px;background:#e6e9e9;color:#101214;font-size:14px;font-weight:800}
#detail .criticPreviewCta{display:inline-block;margin-top:15px;color:#9aaeb8;text-decoration:underline;text-underline-offset:4px;font-size:12px;font-weight:550}
#detail .criticShortage{margin:4px 0 0;color:#a9afb3;font-size:13px;line-height:1.65}
#detail .inlineCritic h4{font-size:16px;line-height:1.4;margin:18px 0 6px;color:#eceff0}
#detail .inlineCritic p,#detail .inlineCritic li{color:#c6c9ca;font-size:14px;line-height:1.7}
#detail .inlineCriticSources a{color:#a9c0cb;font-size:12px}
#detail #movieDnaSection{background:#171614;border:1px solid #302b26;border-radius:14px;padding:16px;margin-top:14px}
#detail #movieDnaSection .deepTitle span{color:#a79c8c}
#detail #movieDnaSection .dnaCell{background:#1c1b19;border-color:#302d29}
#detail .detailPhase:first-of-type{margin-top:30px}
@media(max-width:600px){#detail .detailPhase{margin-top:48px}#detail .criticSection,#detail #movieDnaSection{padding:15px}}

/* Movie information: compact vertical rows on narrow screens. */
#detail .movieInfo{min-width:0}
#detail .movieInfo>h3{font-size:21px;margin-bottom:10px}
#detail .infoGroup{border-top:1px solid #282828;padding:16px 0 13px;min-width:0}
#detail .infoGroup h4{font-size:15px;line-height:1.4;font-weight:750;color:#e8e8e8;margin:0 0 10px}
#detail .infoGroup dl{margin:0}
#detail .infoRow{display:grid;grid-template-columns:82px minmax(0,1fr);gap:11px;margin:0;padding:7px 0;font-size:13px;line-height:1.65}
#detail .infoRow dt{color:#939393}
#detail .infoRow dd{margin:0;min-width:0;color:#dedede;overflow-wrap:anywhere}
#detail .infoPerson{color:#e6e6e6;text-decoration:underline;text-decoration-color:#555;text-underline-offset:3px}
#detail .infoCast,#detail .infoEmpty{margin:0;color:#c9c9c9;font-size:13px;line-height:1.75;overflow-wrap:anywhere}
#detail .infoEmpty{color:#888}
#detail .movieInfo .relatedGroups{min-width:0;max-width:100%;grid-template-columns:minmax(0,1fr)}
#detail .movieInfo .relatedGroups>div{min-width:0;max-width:100%}
#detail .movieInfo .works{width:100%;min-width:0;max-width:100%;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}
#detail .movieInfo .relatedWork{flex:0 0 124px;width:124px;max-width:124px}
#detail .movieInfo .relatedWork img{display:block;width:100%;aspect-ratio:2/3;object-fit:cover}
#detail .movieInfo .relatedWork b{font-size:12px;line-height:1.45;min-height:2.9em;overflow-wrap:anywhere}
#detail .movieInfo .relatedWork .small{font-size:11px;line-height:1.5}
@media(max-width:400px){#detail .infoRow{grid-template-columns:70px minmax(0,1fr);gap:8px}}
.recordAction{margin:12px 0 20px}.recordAction a,.recordAction button{display:inline-flex;align-items:center;min-height:42px;padding:10px 16px;border:1px solid #777;border-radius:9px;background:#1b1d22;color:var(--text);font-weight:800;text-decoration:none}.recordAction a:hover,.recordAction button:hover{background:#282b31}.recordAction a:focus-visible,.recordAction button:focus-visible{outline:3px solid #fff;outline-offset:3px}</style><script src="js/screening-model-v7.js"></script><script src="js/critic-evidence.js"></script>
<style>
/* movie-detail-mobile-overflow-v1 */
@media(max-width:760px){
  html,body{max-width:100%;overflow-x:hidden}
  .modal{max-width:100vw;overflow-x:hidden}
  .sheet{width:100%;max-width:100vw;min-width:0;overflow-x:hidden}
  #detail,#detail>*,.detailSection,.detailTop,.criticBody,.criticPanel,.relatedGroups,.traceGroup{min-width:0;max-width:100%}
  .filmography,.works,.criticMatrix{max-width:100%;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}
  .filmography,.works{touch-action:pan-x}
  .criticMatrixGrid{width:max-content}
}
</style>
<style>/* search-three-column-grid-v1 */@media(max-width:760px){html,body{max-width:100%;overflow-x:hidden}main,.wrap,.grid{min-width:0;max-width:100%}.grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:10px!important;width:100%;overflow:visible!important;padding:2px 0 38px}.grid>.card{min-width:0;width:100%;max-width:100%;align-self:start}.grid>.card .body{padding:8px}.grid>.card .title{font-size:11px;overflow-wrap:anywhere}.grid>.card .meta,.grid>.card .score{font-size:9px}.grid>.status,.grid>.empty{grid-column:1/-1}.modal .grid{display:grid!important;overflow:visible!important;width:auto;max-width:none}}</style>

<link rel="icon" href="../assets/cinelva_original_colors_transparent.png?v=20261023-clean" type="image/png">
<link rel="apple-touch-icon" href="../assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<link rel="manifest" href="../manifest.webmanifest">
<meta name="theme-color" content="#0a0c0f">

<style id="cinemap-brand-v1">
/* Cinemap brandTagline: premium editorial identity */
.brand{
  color:#f4efe5!important;
  font-family:Georgia,"Times New Roman","Yu Mincho","Hiragino Mincho ProN",serif!important;
  font-size:22px!important;
  font-weight:500!important;
  letter-spacing:-.035em!important;
  line-height:.92!important;
  display:inline-flex!important;
  flex-direction:column!important;
  align-items:flex-start!important;
  justify-content:center!important;
  text-decoration:none!important;
  white-space:nowrap!important;
  min-width:max-content;
}
.brand::after{
  content:"EXPLORE CINEMA";
  display:block;
  margin-top:6px;
  padding-left:1px;
  color:#cdbfa9;
  font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Yu Gothic",Meiryo,sans-serif;
  font-size:5.8px;
  font-weight:650;
  line-height:1;
  letter-spacing:.28em;
}
.brandA:after{display:none!important}
.brandTagline{font-family:inherit}
@media(max-width:430px){
  .brand{font-size:20px!important}
  .brand::after{font-size:5.2px;letter-spacing:.22em;margin-top:5px}
}
</style>

<style id="cinemap-brand-image-v3">
/* Approved B brand is a fixed artwork asset. CSS only controls placement/size. */
.gBrand{display:inline-flex!important;align-items:center!important;justify-content:flex-start!important;flex:0 0 auto;min-width:0;text-decoration:none!important;line-height:0}
.gBrandImage{display:block;width:132px;height:auto;max-width:none}
.gNav{height:58px!important;gap:8px!important}
@media(max-width:430px){
  .gNav{height:56px!important;gap:8px!important}
  .gBrandImage{width:132px}
  .gSearchForm{height:33px!important}
}
@media(max-width:370px){.gBrandImage{width:118px}}
</style>
<style>.calendarOrigin{margin:12px 0;padding:12px 14px;border:1px solid #536177;border-radius:10px;background:#19202b}.calendarOrigin strong{display:block;font-size:13px}.calendarOrigin p{font-size:12px;color:#c5ccd6;margin:6px 0 9px}.calendarOrigin a{display:inline-block;color:#ebd6b7;font-size:12px;min-height:40px;padding:9px 0}</style><style id="cinelva-wordmark">
.gBrand{gap:5px!important;line-height:1!important}
.gBrandImage{width:33px!important;height:33px!important;object-fit:contain!important;flex:none}
.gBrandWord{color:#f2dfbb;font:600 21px/1 Georgia,"Times New Roman",serif;letter-spacing:-.045em;white-space:nowrap}
@media(max-width:370px){.gBrandImage{width:29px!important;height:29px!important}.gBrandWord{font-size:18px}}
</style><link rel="stylesheet" href="assets/theme.css?v=20261108-movie-detail-contrast">
<meta property="og:image" content="https://cinelva.app/assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<style>/* Shared calendar review controls: keep movie posters and actions aligned */#grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:9px!important}#grid>.cinelva-rate-wrap{min-width:0;display:flex;flex-direction:column;gap:3px}#grid>.cinelva-rate-wrap>.card{flex:1 1 auto;min-width:0}#grid .poster{aspect-ratio:2/3}#grid .poster img{display:block;width:100%;height:100%;object-fit:cover}#grid .cinelva-rating-controls{width:100%!important;margin:0!important}@media(max-width:600px){#grid .body{padding:6px}#grid .title{font-size:11px}}</style><style id="cinelva-movie-row-alignment">
/* CINELVA shared movie-row alignment: equal columns, card heights and actions. */
.presetShelfGrid,#grid.grid,#grid.rankGrid,.rankGrid,.awardGrid{grid-template-columns:repeat(3,minmax(0,1fr))!important;align-items:stretch!important;grid-auto-flow:row!important;gap:9px!important}
.presetShelfGrid>.cinelva-discover-review-wrap,#grid>.cinelva-discover-review-wrap,#grid>.cinelva-rate-wrap,.rankGrid>.rankReviewWrap,.awardGrid>.awardCard{min-width:0!important;align-self:stretch!important;display:flex!important;flex-direction:column!important;height:100%!important}
.cinelva-discover-review-wrap>.presetCard,.cinelva-discover-review-wrap>.card,.cinelva-rate-wrap>.card,.rankReviewWrap>.rankCard{flex:1 1 auto!important;width:100%!important;min-width:0!important;max-width:none!important}
.presetShelfGrid .presetCardPoster,.cinelva-discover-review-wrap .poster,#grid .cinelva-rate-wrap .poster,.rankGrid .rankCard img,.awardGrid .awardPoster{width:100%!important;aspect-ratio:2/3!important;object-fit:cover!important;overflow:hidden!important}
.presetShelfGrid img,.cinelva-discover-review-wrap .poster img,#grid .cinelva-rate-wrap .poster img{display:block;width:100%;height:100%;object-fit:cover}
.cinelva-discover-review,.rankReviewWrap>[data-rank-review],.awardCard [data-rank-review]{margin-top:auto!important;width:100%!important;min-width:0!important;flex:0 0 auto!important}
.cinelva-rating-controls.cinelva-rating-controls-no-gauge{box-sizing:border-box!important;width:100%!important;min-width:0!important;margin:0!important}
</style><script src="js/cinelva-movie-identity.js?v=20261107-movie-metadata"></script>
<style id="cinelva-movie-award-history">.cinelva-award-history h4{font-size:14px;margin:16px 0 8px;color:var(--text)}.cinelva-award-history-list{padding:0;margin:0;list-style:none}.cinelva-award-history-list li{padding:9px 0;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap;font-size:13px}.cinelva-award-history-list li a{font-size:12px;color:#d8bd87;text-decoration:underline}.cinelva-award-history p.small{margin-top:12px}</style><style id="detail-related-common-cards">
#detail .works{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:9px!important;overflow:visible!important;touch-action:auto!important}
#detail .detailRelatedCard{display:flex;flex-direction:column;min-width:0;background:var(--panel);border:1px solid var(--line);border-radius:8px;overflow:hidden}
#detail .detailRelatedCard>.work{display:block;flex:1 1 auto;width:100%!important;max-width:none!important;min-width:0;color:inherit;text-decoration:none}
#detail .detailRelatedCard .work img,#detail .detailRelatedPlaceholder{display:block;width:100%!important;aspect-ratio:2/3;object-fit:cover;background:var(--panel2,#242424);border-radius:0}
#detail .detailRelatedCard .work b{padding:5px 6px 0;min-height:2.9em;font-size:12px;line-height:1.4;overflow-wrap:anywhere}
#detail .detailRelatedCard .small{display:block;margin:3px 6px;font-size:11px;line-height:1.4;overflow-wrap:anywhere}
#detail .detailRelatedCard>[data-detail-related-review]{margin-top:auto;min-width:0;width:100%}
#detail .detailRelatedCard .cinelva-rating-controls{box-sizing:border-box;width:100%!important;margin:0!important}
</style><script src="js/cinelva-now-playing.js?v=20261025-current-screening"></script><style id="watch-provider-links">.watchProviderColumns{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.watchProviderGroup{min-width:0;padding:0 6px;border-right:1px solid var(--line,#8885)}.watchProviderGroup:last-child{border-right:0}.watchProviderGroup h4{font-size:13px;margin:0 0 8px;text-align:center}.watchProviderButtons{display:flex;flex-wrap:wrap;justify-content:center;align-items:flex-start;gap:8px}.watchProviderLink,.watchProviderName{color:var(--text);display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:44px;min-width:44px;max-width:100%;padding:3px;box-sizing:border-box;text-decoration:none;text-align:center;border-radius:8px}.watchProviderLink img{width:40px;height:40px;object-fit:contain;border-radius:8px}.watchProviderCaption{font-size:10px;line-height:1.3;max-width:76px;overflow-wrap:anywhere;margin-top:3px}.watchProviderLink small{font-size:9px}.watchProviderLink:hover{background:var(--line,#8882)}.watchProviderLink:focus-visible,.watchProviderSource:focus-visible{outline:2px solid currentColor;outline-offset:3px}.watchProviderSource{color:var(--text);font-size:12px;display:inline-flex;align-items:center;min-height:44px}.watchProviders .small{margin:10px 0 0;font-size:11px;line-height:1.5}</style><style id="detail-poster-mobile-alignment">@media(max-width:600px){.detailTop{grid-template-columns:100px minmax(0,1fr)}.detailTop>div:last-child{min-width:0}.detailPoster{width:100px;min-width:0}.detailPoster img{width:100%;height:100%;object-fit:cover}}</style></head><body><header class="gTop"><div class="wrap gNav"><a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><form class="gSearchForm" action="search.html"><input class="gSearch" name="search" type="search" placeholder="作品を検索" aria-label="作品を検索"><button class="gSearchBtn" aria-label="検索">⌕</button></form><button class="gMenuBtn" id="gMenuBtn" aria-label="メニュー"><span class="gMenuLines"></span></button></div></header><div class="gDrawerMask" id="gDrawerMask"></div><aside class="gDrawer" id="gDrawer">
 <div class="gDrawerHead"><a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><button class="gDrawerClose" id="gDrawerClose" aria-label="閉じる">×</button></div>
 <a href="index.html">カレンダー</a>
 <a href="discover.html">映画を探す</a>
 <a href="rankings.html">ランキング</a>
 <a href="theaters.html">映画館を探す</a>
 <a href="experience.html">上映方式</a>
 <a href="my-cinelva/">My Cinelva</a> <a href="../feedback.html">ご意見・ご要望</a>
</aside><main class="wrap"><div class="hero"><h1>作品・監督・キャスト検索</h1><p>作品名・監督名・キャスト名から探せます。</p></div><div id="status" class="status"></div><div id="grid" class="grid"></div></main><div id="modal" class="modal"><div class="sheet"><button id="close" class="close">×</button><div id="detail"></div></div></div><script src="js/calendar-context.js"></script><script>const criticVideoCache=new Map(),API="https://cinelva-api.vongole-bianco-7.workers.dev",E=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])),q=document.querySelector(".gSearch"),grid=document.getElementById("grid"),status=document.getElementById("status"),modal=document.getElementById("modal"),detail=document.getElementById("detail");let results=[];
function movieReleaseYear(m){
 const date=m.release_date||(!m.event||m.event==="catalog"?m.date:"");
 return String(m.year||String(date||"").slice(0,4)||"");
}
function movieTmdbId(m){
 return m.tmdbId||m.tmdb_id||String(m.tmdb||"").match(/^https:\/\/(?:www\.)?themoviedb\.org\/movie\/(\d+)(?:[/?#-]|$)/)?.[1]||(m.catalog||m.source==="tmdb"?m.id:null);
}
function movieDateLabel(m){return ({streaming:"配信開始",tv:"TV放映",theatrical:"劇場上映日"})[m.event]||"公開年月日";}
let searchRequest=0;
async function search(){
 const term=q.value.trim();if(!term)return;
 const request=++searchRequest;
 const normalize=globalThis.CinelvaQuickRate?.normalize||((value)=>String(value||'').normalize('NFKC').toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'')),needle=normalize(term);
 history.replaceState(null,"","search.html?search="+encodeURIComponent(term));
 status.textContent="「"+term+"」を検索中…";grid.innerHTML="";
 let remote=[],local=[],errors=0;
 const paint=()=>{if(request!==searchRequest||globalThis.document?.body?.dataset.personSearch==='true')return;
 const seen=new Set();
 results=[...local,...remote].filter(m=>{
  const id=String(movieTmdbId(m)||m.id||''),year=movieReleaseYear(m);
  const key=id||year+':'+normalize(m.title);
  if(!key||seen.has(key))return false;seen.add(key);return true;
 }).slice(0,30);
 status.textContent="「"+term+"」 "+results.length+"件"+(errors===2?"（検索元を取得できませんでした）":"");
 grid.innerHTML=results.map((m,i)=>'<button class="card" data-i="'+i+'" style="padding:0;text-align:left"><div class="poster">'+(m.poster?'<img src="'+E(m.poster)+'" loading="lazy">':'')+'</div><div class="body"><div class="title">'+E(m.title)+'</div><div class="meta">'+E(movieReleaseYear(m)||"公開年未確認")+'</div><div class="score">見た人の評価（TMDB） '+(Number(m.score)>0?(Number(m.score)/2).toFixed(1)+' / 5.0':'評価なし')+'</div></div></button>').join("")||'<div class="status">該当作品なし</div>';
 grid.querySelectorAll(".card[data-i]").forEach(card=>{const movie=results[+card.dataset.i];window.CinelvaMovieIdentity?.ingest(movie);window.CinelvaMovieIdentity?.hydrateCard(card.querySelector(".poster"),movie);card.onclick=()=>openMovie(movie)});
 };
 const remoteTask=(async()=>{try{const r=await fetch(API+"/api/movies?q="+encodeURIComponent(term)+"&limit=20",{cache:"no-store",signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error("search unavailable");const d=await r.json();remote=[...(d.movies||[]),...(d.external||[])].map(m=>window.CinelvaMovieIdentity?.fromApi(m)||m);window.CinelvaMovieIdentity?.ingestMany(remote);}catch{errors++;}})();
 // Render the verified local catalog immediately, even if the remote API stalls.
 try{const r=await fetch("data/movies.json");if(!r.ok)throw Error("catalogue unavailable");const d=await r.json(),catalog=Array.isArray(d)?d:(d.movies||[]);local=catalog.filter(m=>[m.title,m.original_title,m.originalTitle,...(m.aliases||[])].some(x=>normalize(x).includes(needle))).slice(0,30);}catch{errors++;}
 paint();await remoteTask;paint();
}

function syncTrailUrl(m){const p=new URL(location.href);p.searchParams.set("id",movieTmdbId(m)||m.id||"");p.searchParams.set("search",m.title||"");history.replaceState(null,"",p)}
const FORMAT_ORDER=["standard","imax","dolby_cinema","motion","screenx"];
let screeningEvidencePromise=null;
function withTimeout(promise,ms=9000,message="読み込みがタイムアウトしました"){return Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(new Error(message)),ms))])}
async function screeningEvidenceRegistry(){if(!screeningEvidencePromise)screeningEvidencePromise=fetch("data/screening_format_evidence.json").then(r=>{if(!r.ok)throw new Error("screening evidence "+r.status);return r.json()}).catch(()=>({default:{},films:{},title_fixtures:{}}));return screeningEvidencePromise}
async function loadScreeningEvidence(m){const reg=await screeningEvidenceRegistry(),id=String(movieTmdbId(m)||m.id||""),year=String(m.year||String(m.date||"").slice(0,4)||""),titleKey=String(m.title||"")+"|"+year,base={...(reg.default||{})},byTitle=(reg.title_fixtures||{})[titleKey]||{},byId=(reg.films||{})[id]||{};return {...base,...byTitle,...byId,sources:[...(base.sources||[]),...(byTitle.sources||[]),...(byId.sources||[])]}}
async function openMovie(m){syncTrailUrl(m);modal.classList.add("show");detail.innerHTML='<div class="status">読み込み中…</div>';const id=movieTmdbId(m);if(!id){m.screening_format_evidence=await loadScreeningEvidence(m);renderDetail(m);return}try{let r=await withTimeout(fetch(API+"/api/movie-detail?id="+encodeURIComponent(id),{cache:"no-store"}),9000);if(!r.ok)throw new Error("detail "+r.status);let d=await r.json();let movie=d.movie||m;try{let vg=await withTimeout(fetch("data/viewing_guides.json"),5000).then(x=>x.json());movie.viewing_guide=(vg.guides||[]).find(x=>Number(x.tmdb_id)===Number(movie.tmdbId||movie.id))||null}catch{}movie.screening_format_evidence=await loadScreeningEvidence(movie);renderDetail(movie)}catch(e){m.screening_format_evidence=await loadScreeningEvidence(m);renderDetail(m)}}function dnaRoleNote(role){return {監督:"演出・作品全体の統括",脚本:"物語・台詞・構成",撮影:"画面・光・カメラ設計",音楽:"劇伴・音楽設計",編集:"時間・リズム・構成"}[role]||"作品づくりの主要スタッフ"}
function relatedGroups(m,dna,related){
 const genreMap=new Map((dna.genres||[]).map(g=>[Number(g.id),g.name]));
 const myYear=Number(m.year||String(m.date||"").slice(0,4)||0),groups={sameGenre:[],sameEra:[],other:[]};
 related.forEach((x,i)=>{
   const shared=(x.genre_ids||[]).map(id=>genreMap.get(Number(id))).filter(Boolean),otherYear=Number(x.year||0),entry={...x,_i:i};
   if(shared.length)groups.sameGenre.push({...entry,_reason:"共通ジャンル："+shared.slice(0,2).join(" × ")});
   else if(myYear&&otherYear&&Math.abs(myYear-otherYear)<=5)groups.sameEra.push({...entry,_reason:"近い時代："+otherYear+"年"});
   else groups.other.push({...entry,_reason:"TMDB関連作品"});
 });
 return [["同じジャンルから比べる",groups.sameGenre],["同じ時代から比べる",groups.sameEra],["別方向へ広げる",groups.other]].filter(x=>x[1].length);
}
function detailRelatedCard(movie,index,kind,reason=''){
 const id=movieTmdbId(movie)||movie.id||'',params=new URLSearchParams({search:movie.title||''});
 if(/^[1-9]\d*$/.test(String(id)))params.set('id',String(id));
 return '<article class="detailRelatedCard" data-detail-kind="'+kind+'" data-detail-index="'+index+'"><a class="work '+(kind==='related'?'relatedWork':'directorWork')+'" href="'+E('search.html?'+params.toString())+'">'+(movie.poster?'<img src="'+E(movie.poster)+'" alt="" loading="lazy">':'<span class="detailRelatedPlaceholder" aria-hidden="true"></span>')+'<b>'+E(movie.title)+'</b><span class="small">'+E(movie.year||'')+'</span>'+(reason?'<span class="small detailRelatedReason">'+E(reason)+'</span>':'')+'</a><div data-detail-related-review></div></article>';
}
function mountDetailRelatedReviews(related,works){
 const mounts=[...detail.querySelectorAll('.detailRelatedCard')].map(card=>({
  target:card.querySelector('[data-detail-related-review]'),
  movie:(card.dataset.detailKind==='related'?related:works)[Number(card.dataset.detailIndex)]
 }));
 if(!mounts.length)return;
 const mount=()=>{for(const {target,movie} of mounts){if(target?.isConnected&&movie)window.CinelvaQuickRate?.mountInline(target,movie);}};
 if(window.CinelvaQuickRate)mount();else document.addEventListener('DOMContentLoaded',mount,{once:true});
}
function relatedHtml(m,dna,related){
 return relatedGroups(m,dna,related).map(g=>'<div><div class="relatedGroupTitle">'+E(g[0])+'</div><div class="works">'+g[1].map(x=>detailRelatedCard(x,x._i,'related',x._reason)).join('')+'</div></div>').join('');
}

function starText(n){n=Math.max(1,Math.min(5,Math.round(Number(n)||1)));return "★".repeat(n)+"☆".repeat(5-n)}
function watchProvidersHtml(m,av={}){
 const title=String(m.title||m.original_title||'').trim(),query=encodeURIComponent(title);
 const providers={
  'Netflix':['https://www.netflix.com/search?q=',true],
  'Netflix basic with Ads':['https://www.netflix.com/search?q=',true],
  'Amazon Prime Video':['https://www.amazon.co.jp/gp/video/search?phrase=',true],
  'Amazon Prime Video with Ads':['https://www.amazon.co.jp/gp/video/search?phrase=',true],
  'Prime Video':['https://www.amazon.co.jp/gp/video/search?phrase=',true],
  'Amazon Video':['https://www.amazon.co.jp/gp/video/search?phrase=',true],
  'U-NEXT':['https://video.unext.jp/freeword?query=',true],
  'Hulu':['https://www.hulu.jp/search?q=',true],
  'Apple TV Store':['https://tv.apple.com/jp/search?term=',true],
  'Apple TV':['https://tv.apple.com/jp/search?term=',true],
  'Apple TV+':['https://tv.apple.com/jp/search?term=',true],
  'ABEMA':['https://abema.tv/search?q=',true],
  'Disney Plus':['https://www.disneyplus.com/',false],
  'Disney+':['https://www.disneyplus.com/',false],
  'FOD':['https://fod.fujitv.co.jp/',false],
  'DMM TV':['https://tv.dmm.com/vod/',false],
  'Lemino':['https://lemino.docomo.ne.jp/',false],
  'WOWOWオンデマンド':['https://wod.wowow.co.jp/',false],
  'YouTube':['https://www.youtube.com/results?search_query=',true],
  'Google Play Movies':['https://play.google.com/store/movies',false],
  'Rakuten TV':['https://tv.rakuten.co.jp/',false],
  'TELASA':['https://www.telasa.jp/',false],
  'dAnime Store':['https://animestore.docomo.ne.jp/',false]
 };
 let source='';
 try{const u=new URL(av.source_url),id=Number(m.tmdbId||m.id);if(u.protocol==='https:'&&u.hostname==='www.themoviedb.org'&&!u.username&&!u.password&&id>0&&new RegExp('^/movie/'+id+'(?:-[^/]+)?/watch/?$').test(u.pathname))source=u.href}catch{}
 const names=key=>[...new Set((Array.isArray(av[key])?av[key]:[]).filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim()))];
 const link=(name,badge='')=>{const entry=providers[name],href=entry?entry[0]+(entry[1]?query:''):source,label=entry?(entry[1]?name+'で検索':name+'公式サイトへ'):name+'の配信情報',path=av.logos?.[name],logo=typeof path==='string'&&/^\/[a-zA-Z0-9_-]+\.(png|jpg|webp)$/.test(path)?'https://image.tmdb.org/t/p/w92'+path:'';
 const body=(logo?'<img src="'+E(logo)+'" alt="" width="40" height="40" loading="lazy">':'')+'<span class="watchProviderCaption">'+E(name)+'</span>'+(badge?'<small>'+E(badge)+'</small>':'');
 return href?'<a class="watchProviderLink" href="'+E(href)+'" aria-label="'+E(label)+'" title="'+E(label)+'" target="_blank" rel="noopener noreferrer">'+body+'</a>':'<span class="watchProviderName">'+body+'</span>'};
 const groups=[['flatrate','見放題'],['rent','レンタル'],['buy','購入']].map(([key,label])=>{let body=names(key).map(n=>link(n)).join('');if(key==='flatrate')body+=names('ads').map(n=>link(n,'広告付き無料')).join('')+names('free').map(n=>link(n,'無料')).join('');return '<div class="watchProviderGroup"><h4>'+label+'</h4><div class="watchProviderButtons">'+(body||'<span class="small">—</span>')+'</div></div>'}).join('');
 const hasProviders=['flatrate','rent','buy','ads','free'].some(key=>names(key).length);
 return '<section class="section watchProviders" aria-label="視聴可能なサービス"><h3>視聴可能なサービス</h3>'+(hasProviders?'<div class="watchProviderColumns">'+groups+'</div>':'<p class="small">配信情報を確認できていません。</p>')+'<p class="small">日本の配信情報：JustWatch（TMDB経由）。視聴可否・料金は各サービスでご確認ください。</p>'+(source?'<a class="watchProviderSource" href="'+E(source)+'" target="_blank" rel="noopener noreferrer">配信情報の詳細 ↗</a>':'')+'</section>';
}
function viewingTimelineHtml(m,av){
 const rows=[];
 if(m.date)rows.push({when:String(m.date).slice(0,10),label:movieDateLabel(m),detail:m.service||"劇場公開・作品データ"});
 if(av.flatrate&&av.flatrate.length)rows.push({when:"取得時点",label:"見放題",detail:av.flatrate.join(" / ")});
 if(av.rent&&av.rent.length)rows.push({when:"取得時点",label:"レンタル",detail:av.rent.join(" / ")});
 if(av.buy&&av.buy.length)rows.push({when:"取得時点",label:"購入",detail:av.buy.join(" / ")});
 if(!rows.some(x=>x.when==="取得時点"))rows.push({when:"取得時点",label:"配信",detail:"配信情報を確認できていません。"});
 return '<div class="watchTimeline">'+rows.map(x=>'<div class="watchTimelineRow"><div class="watchTimelineWhen">'+E(x.when)+'</div><div><div class="watchTimelineLabel">'+E(x.label)+'</div><div class="watchTimelineDetail">'+E(x.detail)+'</div></div></div>').join("")+'</div><p class="small">配信先は取得時点の参考情報です（観測日の記録はありません）。配信開始日の記録ではありません。最新の視聴可否は各サービスでご確認ください。'+(av.source_url?'<a href="'+E(av.source_url)+'" target="_blank" rel="noopener noreferrer">提供元の情報を見る →</a>':'')+'</p>'
}
function screeningKnown(v){return v!==undefined&&v!==null&&v!=="unknown"}
function screeningConfidence(values){const known=values.filter(screeningKnown).length;if(known===values.length&&known>0)return "確認済み";if(known>0)return "一部確認";return "情報不足"}
function formatSources(sources,key){return (sources||[]).filter(s=>Array.isArray(s.formats)&&s.formats.includes(key))}
function formatReasonHtml(x){return '<div class="formatReasonTitle">上映方式おすすめの理由</div><small>'+E(x.reasons.join(" "))+'</small>'+(x.sub?'<div class="formatSub">'+E(x.sub)+'</div>':'')+'<div class="formatConfidence">根拠：'+E(x.confidence)+'</div>'+(x.sources?.length?'<div class="formatSources">'+x.sources.map(s=>'<a target="_blank" rel="noopener noreferrer" href="'+E(s.url)+'">'+E(s.label||"根拠")+' ↗</a>').join("")+'</div>':'')}
function scoreScreeningFormats(m,evidence){
 const e=evidence||{},allSources=e.sources||[],imaxExpanded=["1.43","1.90","mixed"].includes(e.imax_expanded_ratio),imaxCamera=["imax_film","imax_certified_digital"].includes(e.imax_camera);
 let imaxScore=1,imaxReasons=[];
 if(imaxCamera&&imaxExpanded){imaxScore=5;imaxReasons.push("IMAXカメラ撮影と拡張画角が確認でき、通常上映より多い映像情報を見られるためIMAXを最優先。")}
 else if(e.filmed_for_imax===true){imaxScore=4;imaxReasons.push("Filmed for IMAXとして作品側がIMAX上映を前提に設計していることが確認できるため。")}
 else if(e.imax_dmr_only===true){imaxScore=2;imaxReasons.push("IMAX専用画角の根拠がなくDMR中心のため、追加料金に対する作品固有のメリットは限定的。")}
 else if(screeningKnown(e.imax_camera)||screeningKnown(e.imax_expanded_ratio)){imaxScore=2;imaxReasons.push("IMAX関連情報は一部確認できるものの、拡張画角と撮影方式の両方が揃って確認できないため。")}
 else imaxReasons.push("IMAX専用画角・IMAX撮影など作品固有の優位性を確認できないため、通常上映を優先。")

 let dolbyScore=1,dolbyReasons=[];
 if(e.dolby_vision_master===true&&e.dolby_atmos_mix===true){dolbyScore=(e.cinematography_notes||e.director_or_dp_intent)?5:4;dolbyReasons.push(dolbyScore===5?"Dolby VisionとDolby Atmosの両方に加え、作品固有の映像・音響設計の根拠も確認できるため。":"Dolby VisionとDolby Atmosの両方が確認できるため。作品固有の演出意図までは確認できないので最高評価にはしない。")}
 else if(e.dolby_vision_master===true||e.dolby_atmos_mix===true){dolbyScore=3;dolbyReasons.push(e.dolby_vision_master===true?"Dolby Visionの映像メリットは確認できるが、Atmosまで揃う根拠がないため。":"Dolby Atmosミックスは確認できるが、Dolby Visionまで揃う根拠がなく、Dolby Cinemaとしては中評価。")}
 else dolbyReasons.push("Dolby Vision / Dolby Atmosの作品固有対応を確認できないため、Dolby Cinemaを積極推奨しない。")

 let motionScore=(e.official_4dx===true||e.official_mx4d===true)?4:1,motionReasons=[motionScore>=4?"作品の4DX / MX4D公式対応が確認でき、体感演出を前提にした上映を選べるため。":"4DX / MX4Dの公式対応を確認できないため、作品ジャンルだけでは推奨しない。"];
 let screenxScore=e.official_screenx===true?4:1,screenxReasons=[screenxScore>=4?"ScreenX公式版が確認でき、左右壁面まで使う拡張映像を体験できるため。":"ScreenX専用素材・公式対応を確認できないため、広がりそうな作品という理由だけでは推奨しない。"];
 const premiumMax=Math.max(imaxScore,dolbyScore,motionScore,screenxScore),standardScore=premiumMax<=2?5:premiumMax===3?4:premiumMax===5?2:3;
 const rows={
  standard:{key:"standard",name:"通常上映",score:standardScore,reasons:[premiumMax<=2?"追加料金に見合う特殊上映固有のメリットが確認できないため、通常上映が最も合理的。":"特殊上映に確認済みの利点があるため、通常上映はコスト重視の選択肢。"],confidence:"確認済み",sources:[]},
  imax:{key:"imax",name:"IMAX",score:imaxScore,reasons:imaxReasons,confidence:screeningConfidence([e.imax_camera,e.imax_expanded_ratio,e.filmed_for_imax,e.imax_dmr_only]),sources:formatSources(allSources,"imax")},
  dolby_cinema:{key:"dolby_cinema",name:"Dolby Cinema",score:dolbyScore,reasons:dolbyReasons,confidence:screeningConfidence([e.dolby_vision_master,e.dolby_atmos_mix]),sources:formatSources(allSources,"dolby_cinema"),sub:e.dolby_atmos_mix===true?"Dolby Atmos対応：立体音響は確認済み。AtmosはDolby Cinemaとは別の独立上映方式ではなく、Dolby Cinemaを構成する音響技術のひとつです。":"Dolby Atmosは音響技術であり、Dolby Cinemaと同列の上映方式としては扱いません。"},
  motion:{key:"motion",name:"4DX / MX4D",score:motionScore,reasons:motionReasons,confidence:screeningConfidence([e.official_4dx,e.official_mx4d]),sources:formatSources(allSources,"motion")},
  screenx:{key:"screenx",name:"ScreenX",score:screenxScore,reasons:screenxReasons,confidence:screeningConfidence([e.official_screenx]),sources:formatSources(allSources,"screenx")}
 };
 const winner=FORMAT_ORDER.map(k=>rows[k]).reduce((a,b)=>b.score>a.score?b:a,rows.standard);return {rows,winner}
}
function formatRecommendationsHtml(m){const scored=scoreScreeningFormats(m,m.screening_format_evidence||{});return '<div class="section"><h3>どの上映方式で見る？</h3><div class="small">プレミアムだから高評価にはせず、その作品が方式固有のメリットを実際に使っているかで判定します。</div><div class="formatRatings">'+FORMAT_ORDER.map(k=>{const x=scored.rows[k],best=x.key===scored.winner.key;return '<div class="formatRating '+(best?'best':'')+'"><div><b>'+E(x.name)+(best?'<span class="formatBadge">おすすめ</span>':'')+'</b>'+formatReasonHtml(x)+'</div><div class="formatStars" aria-label="'+x.score+' / 5">'+starText(x.score)+'</div></div>'}).join("")+'</div><div class="formatNote">表示順は「通常上映 → IMAX → Dolby Cinema → 4DX / MX4D → ScreenX」で固定。★は検証できた作品固有の根拠から算出します。情報不足時は特殊上映を高く評価しません。</div><div class="formatLegend">Cinelvaの相性評価は、作品情報と上映方式の特徴をもとにした参考評価です。劇場設備・座席・料金・好みにより体験は変わります。</div><a class="formatLink" href="experience.html">上映方式を比較する →</a></div>'}



// screening recommendation v3
let SCREENING_V3_EVIDENCE={default:{},films:{},title_fixtures:{}};
fetch("data/screening_format_evidence.json").then(r=>r.ok?r.json():null).then(d=>{if(!d)return;SCREENING_V3_EVIDENCE=d;if(window.__screeningCurrentMovie){const h=document.querySelector("[data-screening-v3-host]");if(h)h.outerHTML=screeningRecommendationV3Html(window.__screeningCurrentMovie)}}).catch(()=>{});
function clampScore(n){return Math.max(1,Math.min(5,Math.round(n)))}
function traitText(m){return ((m.title||"")+" "+(m.genres||[]).join(" ")+" "+(m.overview||"")+" "+(m.viewing_guide?.best||"")+" "+((m.viewing_guide?.reasons||[]).join(" "))).toLowerCase()}
function keywordScore(text,patterns,base=1){let n=base;patterns.forEach(p=>{if(p.test(text))n++});return clampScore(n)}
function darkVisualScore(m){const t=traitText(m);return keywordScore(t,[/ホラー|horror|スリラー|thriller|ノワール|noir/,/夜|闇|暗|地下|洞窟|宇宙|space/,/犯罪|crime|サスペンス|suspense/],1)}
function colorRichScore(m){const t=traitText(m);return keywordScore(t,[/アニメ|animation|fantasy|ファンタジー/,/色彩|カラフル|color|colour|ネオン|neon/,/自然|nature|海|ocean|花|舞台|美術/],1)}
function musicAudioScore(m){const t=traitText(m);return keywordScore(t,[/音楽|music|ミュージカル|musical|concert|コンサート|ライブ|live/,/劇伴|score|サウンド|sound|歌|song/,/戦争|war|アクション|action|宇宙|space/],1)}
function motionPhysicalityScore(m){const t=traitText(m);return keywordScore(t,[/アクション|action|adventure|アドベンチャー|戦争|war/,/車|自動車|car|race|レース|バイク|motor|列車|train|飛行機|fighter|戦闘機|船|ship|宇宙船|spacecraft/,/追跡|chase|高速|speed|飛行|flight|落下|fall|爆発|explosion|嵐|storm|水中|underwater/],1)}
function spatialImmersionScore(m){const t=traitText(m);return keywordScore(t,[/宇宙|space|海|ocean|水中|underwater|自然|nature|砂漠|desert|山|mountain/,/飛行|flight|空|sky|戦場|battle|都市|city|群衆|crowd/,/ライブ|concert|コンサート|舞台|stage|ダンス|dance|adventure|アドベンチャー/],1)}
function spectacleScore(m){const t=traitText(m);return keywordScore(t,[/アクション|action|adventure|アドベンチャー|war|戦争|science fiction|サイエンスフィクション/,/宇宙|space|大規模|壮大|epic|怪獣|monster/,/飛行|flight|戦闘|battle|爆発|explosion/],1)}
function screeningV3EvidenceRow(m){const id=String(movieTmdbId(m)||m.id||"");const year=String(m.year||String(m.date||"").slice(0,4));const key=(m.title||"")+"|"+year;return {...(SCREENING_V3_EVIDENCE.default||{}),...(SCREENING_V3_EVIDENCE.films?.[id]||{}),...(SCREENING_V3_EVIDENCE.title_fixtures?.[key]||{})}}
function optimizationScore(key,e){if(key==="imax"){if(e.filmed_for_imax===true&&e.imax_expanded_ratio&&e.imax_expanded_ratio!=="unknown")return 5;if(e.filmed_for_imax===true||String(e.imax_camera||"").includes("imax"))return 4;if(e.imax_dmr_only===true)return 2;if(e.filmed_for_imax===false)return 1;return 1}if(key==="dolby_cinema"){if(e.dolby_vision_master===true&&e.dolby_atmos_mix===true)return 5;if(e.dolby_vision_master===true||e.dolby_atmos_mix===true)return 4;if(e.dolby_vision_master===false&&e.dolby_atmos_mix===false)return 1;return 2}if(key==="motion"){if(e.official_4dx===true||e.official_mx4d===true)return 4;if(e.official_4dx===false&&e.official_mx4d===false)return 1;return 2}if(key==="screenx"){if(e.official_screenx===true)return 4;if(e.official_screenx===false)return 1;return 2}return 3}
function compatibilityScore(key,m){if(key==="imax")return spectacleScore(m);if(key==="dolby_cinema")return Math.max(darkVisualScore(m),colorRichScore(m),musicAudioScore(m));if(key==="motion")return motionPhysicalityScore(m);if(key==="screenx")return spatialImmersionScore(m);return 3}
function formatSourcesV3(key,e){return (e.sources||[]).filter(x=>(x.formats||[]).includes(key))}
function formatLabelV3(key){return {standard:"通常上映",imax:"IMAX",dolby_cinema:"Dolby Cinema",motion:"4DX / MX4D",screenx:"ScreenX"}[key]||key}
function compatibilityWhyV3(key,m,score){if(key==="imax")return score>=4?"大規模映像・宇宙・戦闘など、画面スケールの恩恵が大きい作品特性。":"画面スケール面の相性は標準的。";if(key==="dolby_cinema"){const bits=[];if(darkVisualScore(m)>=3)bits.push("暗部・明暗差");if(colorRichScore(m)>=3)bits.push("色彩・美術");if(musicAudioScore(m)>=3)bits.push("音楽・空間音響");return bits.length?bits.join("、")+"を活かしやすい。":"Dolby Vision / Atmosの強みと強く結びつく作品特性は少ない。"}if(key==="motion")return score>=4?"乗り物・高速移動・戦闘・爆発など、身体感覚に変換しやすい場面が多い。":"体感演出を継続的に活かせる場面は多くない。";if(key==="screenx")return score>=4?"広い景観・飛行・海・宇宙・群衆など、視野の広がりが没入感につながる。":"左右への視野拡張が決定的な価値になりにくい作品特性。";return "基準となる上映方式。"}
function optimizationWhyV3(key,e,opt){if(key==="imax"){if(opt>=5)return "IMAX撮影と拡張画角を確認済み。";if(opt>=4)return "IMAX向け撮影・制作を確認済み。";return "IMAX専用画角・撮影上の明確な追加価値は未確認。"}if(key==="dolby_cinema"){if(opt>=5)return "Dolby VisionとDolby Atmosの両方を確認済み。";if(opt>=4)return "Dolby VisionまたはAtmosの作品固有対応を確認済み。";return "Dolby専用最適化は未確認。作品特性との相性を主に評価。"}if(key==="motion")return opt>=4?"4DX / MX4D公式対応を確認済み。":"作品固有の4DX / MX4D対応は未確認。作品特性との相性を主に評価。";if(key==="screenx")return opt>=4?"ScreenX公式対応を確認済み。":"ScreenX専用拡張映像は未確認。作品特性との相性を主に評価。";return "追加の専用最適化を必要としない。"}
function formatVerdictLabelV5(x){if(x.key==="standard")return x.score>=4?"通常上映もおすすめ":"通常上映で十分楽しめる";return x.score>=5?"特におすすめ":x.score>=4?"おすすめ":x.score>=3?"相性あり":x.score>=2?"向く場面は限定的":"メリットは限定的"}
function scoreScreeningFormatsV3(m){const e=screeningV3EvidenceRow(m);const rows=["imax","dolby_cinema","motion","screenx"].map(key=>{const optimization=optimizationScore(key,e),compatibility=compatibilityScore(key,m);let score;if(key==="imax"&&e.filmed_for_imax===true&&e.imax_expanded_ratio&&e.imax_expanded_ratio!=="unknown")score=5;else if(key==="imax"){score=clampScore(optimization*.7+compatibility*.3);if(optimization<=1)score=Math.min(score,2)}else if(key==="dolby_cinema")score=clampScore(optimization*.35+compatibility*.65);else if(key==="motion")score=clampScore(optimization*.4+compatibility*.6);else score=clampScore(optimization*.5+compatibility*.5);return {key,name:formatLabelV3(key),score,optimization,compatibility,compatibilityWhy:compatibilityWhyV3(key,m,compatibility),optimizationWhy:optimizationWhyV3(key,e,optimization),sources:formatSourcesV3(key,e)}});const premiumMax=Math.max(...rows.map(x=>x.score));const standardScore=premiumMax>=4?2:premiumMax<=2?5:4;rows.unshift({key:"standard",name:"通常上映",score:standardScore,optimization:3,compatibility:3,compatibilityWhy:"特殊上映固有の恩恵が弱い場合の基準。",optimizationWhy:"追加料金なしで作品本来の画面・音を楽しめる。",sources:[]});return rows}
function applyScreeningCapsV5(m,rows){const gs=(m.genres||[]).map(g=>typeof g==="string"?g:(g&&g.name)||"").join(" "),countries=(m.origin_country||m.production_countries||[]).map(c=>typeof c==="string"?c:(c&&((c.iso_3166_1||c.name)))||"").join(" "),text=[m.title||"",m.original_title||"",m.overview||"",gs].join(" ").toLowerCase(),lang=String(m.original_language||"").toLowerCase(),isJapanese=lang==="ja"||/(^|\s)(jp|japan|日本)(\s|$)/i.test(countries),romance=/(romance|恋愛|ロマンス|ラブストーリー)/i.test(text),drama=/(drama|ドラマ|青春|家族)/i.test(text),spectacle=/(action|adventure|science fiction|sci-fi|sf|thriller|horror|fantasy|war|music|concert|sport|アクション|冒険|sf|サスペンス|スリラー|ホラー|ファンタジー|戦争|音楽|ライブ|スポーツ|レース|飛行|宇宙|海|爆発|戦闘|追跡|乗り物)/i.test(text),quietNarrative=(romance||drama)&&!spectacle,isJapaneseRomance=isJapanese&&romance&&!spectacle;return rows.map(x=>{const y={...x},expandedRatioVerified=x.key!=="imax"||x.optimization===5;if(y.key==="standard")y.score=Math.max(3,y.score);if(x.key==="imax"&&!expandedRatioVerified){y.score=Math.min(x.score,3);y.compatibilityWhy="拡張画角を確認できないため、IMAX固有の画面メリットは限定的と評価。大画面・音響の上乗せを考慮しても上限は3★。"}if((quietNarrative||isJapaneseRomance)&&(x.key==="motion"||x.key==="screenx")){y.score=Math.min(x.score,2);y.compatibility=Math.min(x.compatibility,2);y.compatibilityWhy=isJapaneseRomance?"会話や人物関係が中心の邦画恋愛として、体感演出・視野拡張の上乗せ効果は限定的と評価。":"静かな会話劇・ドラマとして、体感演出・視野拡張の上乗せ効果は限定的と評価。"}return y})}
function screeningRecommendationV3Html(m){
 window.__screeningCurrentMovie=m;
 if(m._currentlyPlaying!==true){
  if(m._currentlyPlaying===undefined){m._currentlyPlaying=false;window.CinelvaNowPlaying?.isCurrentlyPlaying(movieTmdbId(m)||m.id).then(active=>{if(window.__screeningCurrentMovie!==m)return;m._currentlyPlaying=active;const host=document.querySelector('[data-screening-v3-host]');if(host){if(active)host.outerHTML=screeningRecommendationV3Html(m);else host.remove();}}).catch(()=>{});}
  return '<div data-screening-v3-host hidden></div>';
 }
 const rows=window.ScreeningModelV7?window.ScreeningModelV7.scoreMovie(m,SCREENING_V3_EVIDENCE):[];const best=rows.length?rows.reduce((a,b)=>b.score>a.score?b:a,rows[0]):null;
 const stars=n=>window.ScreeningModelV7.stars(n);
 return '<div class="section" data-screening-v3-host data-screening-v7-host><h3>どの上映方式で見る？</h3><div class="small" style="margin-bottom:10px">★は作品と上映方式の相性を示す参考値です。公式対応の有無と作品特性は分けて表示します。</div><div class="formatCompactGrid">'+rows.map(x=>'<details class="formatCompact'+(x===best?' recommended':'')+'" data-format-detail data-format-key="'+x.key+'"><summary><span class="formatCompactName">'+E(x.name)+'</span>'+(x===best?'<span class="formatCompactRecommended">おすすめ</span>':'')+'<span class="formatCompactStars">'+stars(x.score)+'</span></summary><div class="formatCompactBody">'+(x.subscores?'<div class="formatMetric"><b>映像 / 音響</b><span>映像 '+stars(x.subscores.picture)+'　音響 '+stars(x.subscores.audio)+'</span></div>':'')+'<div class="formatMetric"><b>作品との相性</b><span>'+E(x.reason)+'</span></div><div class="formatMetric"><b>作品固有情報</b><span>'+E(x.availability)+'</span></div>'+((x.sources||[]).length?'<div class="formatSources">'+x.sources.map(a=>'<a target="_blank" rel="noopener noreferrer" href="'+E(a.url)+'">'+E(a.label||"公式情報")+' ↗</a>').join('')+'</div>':'')+'</div></details>').join('')+'</div><div class="formatLegend">「公式版未確認」は非対応を意味しません。情報不足だけで低評価にはせず、通常上映は3〜4、特殊上映は原則2以上としています。</div><a class="formatLink" href="experience.html">上映方式の違いを見る →</a></div>'
}

let criticEvidencePromise;
function criticRegistry(){if(!criticEvidencePromise)criticEvidencePromise=fetch('data/critic_evidence.json?v=20260926b',{cache:'default'}).then(r=>{if(!r.ok)throw Error('critic evidence unavailable');return r.json()}).catch(e=>{criticEvidencePromise=null;throw e});return criticEvidencePromise}
function renderInlineCriticism(m,data){
 const evidence=CinemapCriticEvidence.forMovie(data,movieTmdbId(m)||m.id),byId=new Map(evidence.sources.map(x=>[x.id,x]));
 const cite=ids=>ids.map(id=>byId.get(id)).filter(Boolean).map(x=>'<a href="'+E(x.url)+'" target="_blank" rel="noopener noreferrer">'+E(x.name)+'</a>').join(' / ');
 const points=rows=>'<ul>'+rows.map(row=>'<li>'+E(row.text)+'<div class="small">'+cite(row.sourceIds)+'</div></li>').join('')+'</ul>';
 return '<div class="inlineCritic"><h4>批評の傾向</h4>'+(evidence.overview?'<p>'+E(evidence.overview.text)+'</p><div class="small">'+cite(evidence.overview.sourceIds)+'</div>':'<p>批評情報がまだ十分に集まっていません。現時点では傾向を判断できるだけの情報がありません。</p>')+
 (evidence.positive.length?'<h4>評価されている点</h4>'+points(evidence.positive):'')+
 (evidence.divided.length?'<h4>意見が分かれる点</h4>'+points(evidence.divided):'')+
 (evidence.ratio?'<h4>賛否の傾向</h4><p>今回分析した'+evidence.ratio.total+'件のうち、肯定的な内容が'+evidence.ratio.percent+'%。</p><p class="small">今回確認した出典に限る集計です。</p>':'')+
 (evidence.sources.length?'<h4>出典を見る</h4><div class="inlineCriticSources">'+cite(evidence.sources.map(x=>x.id))+'</div>':'')+'</div>';
}
function movieRuntimeLabel(m){const raw=m.runtime??m.runtime_minutes??m.duration,n=Number(raw);return Number.isFinite(n)&&n>0?E(n)+'分':'未確認'}
function renderMovieInformation(m){
 const dna=m.dna||{}, related=m.related||[];
 const unique=items=>[...new Map((items||[]).filter(Boolean).map(x=>[String(x.id||'').trim()||String(x.name||'').trim().toLocaleLowerCase(),x])).values()];
 const people=(items,role)=>unique(items).map(x=>'<a class="infoPerson" href="discover.html?person='+encodeURIComponent(x.id||'')+'&role='+encodeURIComponent(role)+'&name='+encodeURIComponent(x.name||'')+'&fromId='+encodeURIComponent(movieTmdbId(m)||m.id||'')+'&from='+encodeURIComponent(m.title||'')+'">'+E(x.name||'')+'</a>').join('、');
 const row=(label,value)=>value?'<div class="infoRow"><dt>'+E(label)+'</dt><dd>'+value+'</dd></div>':'';
 const group=(title,rows)=>'<div class="infoGroup"><h4>'+title+'</h4>'+rows+'</div>';
 const join=items=>[...new Set((items||[]).filter(Boolean))].map(E).join(' / ');
 const creators=[['監督',dna.directors],['脚本',dna.writers],['撮影',dna.cinematography],['音楽',dna.music],['編集',dna.editing]].map(([role,items])=>row(role,people(items,role)||(role==='監督'&&m.director?E(m.director):''))).join('');
 return '<section class="section movieInfo" id="movieInformation"><h3>作品情報</h3>'+group('基本情報','<dl>'+row(movieDateLabel(m),m.date?E(String(m.date).slice(0,10)):'')+row('上映時間',movieRuntimeLabel(m))+row('ジャンル',join(m.genres))+'</dl>')+group('作り手',creators?'<dl>'+creators+'</dl>':'<p class="infoEmpty">作り手の情報はまだありません。</p>')+group('キャスト',m.cast?.length?'<p class="infoCast">'+[...new Set(m.cast.filter(Boolean).map(x=>typeof x==='string'?x:x.name))].map(name=>'<a class="infoPerson" target="_blank" rel="noopener noreferrer" href="https://www.themoviedb.org/search/person?query='+encodeURIComponent(name)+'">'+E(name)+'</a>').join('、')+'</p>':'<p class="infoEmpty">キャスト情報はまだありません。</p>')+group('製作情報','<dl>'+row('製作会社',join(unique(dna.production).map(x=>x.name)))+row('製作国',join(m.countries))+'</dl>')+'</section>';
}
function renderMovieRelated(m){const related=m.related||[],dna=m.dna||{},content=related.length?'<div class="relatedGroups">'+relatedHtml(m,dna,related)+'</div>':'<p class="infoEmpty">関連作品の情報はまだありません。</p>';return '<section class="section detailRelated" id="relatedWorks"><h3>関連作品</h3>'+content+'</section>'}
document.addEventListener('click',event=>{const button=event.target.closest('[data-detail-review]');if(!button)return;event.preventDefault();const id=button.dataset.movieId,title=button.dataset.movieTitle;if(/^[0-9]+$/.test(id||''))globalThis.CinelvaQuickRate?.open({id,title});else location.href=recordEntryUrl(id,title);});
function recordEntryUrl(id,title){const path=location.pathname.split("/").includes("cinelva")?"../my-cinelva/":"my-cinelva/";return path+"?"+new URLSearchParams({record:String(id||""),title:title||""}).toString()}
let cinelvaAwardHistoryPromise;
const isHighestMovieAward=(org,prize)=>{
 const o=String(org||''),c=String(prize||'').trim();
 if(/カンヌ/.test(o))return c==='パルム・ドール';
 if(/ヴェネチア|ベネチア/.test(o))return c==='金獅子賞';
 if(/ベルリン/.test(o))return c==='金熊賞';
 if(/ゴールデングローブ/.test(o))return /^作品賞（(?:ドラマ|ミュージカル[／/]コメディ)）$/.test(c);
 if(/日本アカデミー/.test(o))return c==='最優秀作品賞';

 return c==='作品賞';
};
async function showMovieAwardHistory(host,m){
 try{
  cinelvaAwardHistoryPromise??=fetch('data/awards.json').then(r=>r.ok?r.json():null).catch(()=>null);
  const data=await cinelvaAwardHistoryPromise;
  if(!host.isConnected)return;
  const id=Number(movieTmdbId(m)||m.tmdbId||m.tmdb_id||0);
  if(!id||!Array.isArray(data?.awards)){host.remove();return;}
  const unique=new Map();
  for(const entry of data.awards){
   if(Number(entry.tmdb_id)!==id)continue;
   const key=[entry.organization,entry.category,entry.year].join('|');
   if(!unique.has(key))unique.set(key,entry);
  }
  if(!unique.size){host.remove();return;}
  const all=[...unique.values()].sort((a,b)=>Number(b.year)-Number(a.year)||String(a.organization).localeCompare(String(b.organization),'ja'));
  const top=all.filter(e=>isHighestMovieAward(e.organization,e.category));
  const other=all.filter(e=>!isHighestMovieAward(e.organization,e.category));
  const renderRows=entries=>'<ul class="cinelva-award-history-list">'+entries.map(e=>'<li><span>'+E(e.year)+'年 · '+E(e.organization)+' · <strong>'+E(e.category)+'</strong></span>'+(String(e.source||'').startsWith('https://')?' <a href="'+E(e.source)+'" target="_blank" rel="noopener noreferrer">出典 ↗</a>':'')+'</li>').join('')+'</ul>';
  host.innerHTML='<h3>受賞歴（収録分）</h3>'+(top.length?'<h4>最高作品賞</h4>'+renderRows(top):'')+(other.length?'<h4>その他の受賞部門</h4>'+renderRows(other):'')+'<p class="small">収録済みの受賞情報です。全映画賞・全部門の網羅を保証するものではありません。</p>';
 }catch(error){if(host.isConnected)host.remove();}
}
function renderDetail(m){let av=m.availability||{},dna=m.dna||{},related=m.related||[],p=[av.flatrate&&av.flatrate.length?"見放題："+av.flatrate.join(" / "):"",av.rent&&av.rent.length?"レンタル："+av.rent.join(" / "):"",av.buy&&av.buy.length?"購入："+av.buy.join(" / "):""].filter(Boolean).join("<br>")||"配信情報を確認できていません。",w=(m.director_works||[]).slice().sort((a,b)=>Number(a.year||9999)-Number(b.year||9999)||String(a.title||"").localeCompare(String(b.title||""),"ja")).slice(0,30);const trailParams=new URLSearchParams(location.search),recordHref=recordEntryUrl(movieTmdbId(m)||m.id||"",m.title||""),trailCreator=trailParams.get("creator"),trailRole=trailParams.get("role"),trailPerson=trailParams.get("person"),calendarOrigin=CinemapCalendarContext.read(trailParams,m),calendarOriginHtml=calendarOrigin?'<section class="calendarOrigin"><strong>カレンダーで選んだ予定</strong><p>'+E(calendarOrigin.date)+' · '+E(({streaming:"配信開始",theatrical:"劇場公開",tv:"TV放映"})[calendarOrigin.event])+(calendarOrigin.service?' · '+E(calendarOrigin.service):'')+'</p><a href="'+E(calendarOrigin.backHref)+'">選んだ月のカレンダーへ戻る →</a></section>':'';detail.innerHTML='<div class="detailTop">'+(m.poster?'<img src="'+E(m.poster)+'">':'<div></div>')+'<div><div class="small">'+E(movieReleaseYear(m)||"公開年未確認")+'</div><h2>'+E(m.title)+'</h2><div>見た人の評価（TMDB） '+(Number(m.score)>0?(Number(m.score)/2).toFixed(1)+' / 5.0':'評価なし')+'</div><div class="small">'+''+'</div>'+(trailCreator?'<div class="creatorTrail"><strong>作り手からのつながり</strong><span>'+E(trailCreator)+(trailRole?' · '+E(trailRole):'')+'を辿ってこの作品へ</span><div class="creatorTrailActions">'+(trailPerson?'<a href="discover.html?person='+encodeURIComponent(trailPerson)+'&role='+encodeURIComponent(trailRole||'')+'&name='+encodeURIComponent(trailCreator)+'">この作り手の作品へ戻る</a>':'')+'</div></div>':'')+'</div></div>'+calendarOriginHtml+'<div class="recordAction"><button type="button" data-detail-review data-movie-id="'+E(movieTmdbId(m)||m.id||'')+'" data-movie-title="'+E(m.title||'')+'">鑑賞・レビューを記録</button></div><div class="detailPhase"><div class="detailPhaseNo">01 · BEFORE WATCHING</div><h3>観る前に</h3><p>作品情報と、どこで・どう観るかを確認する。</p></div>'+watchProvidersHtml(m,av)+screeningRecommendationV3Html(m)+(m.overview?'<div class="section"><h3>あらすじ</h3><div class="small">'+E(m.overview)+'</div></div>':'')+renderMovieInformation(m)+'<div class="section"><h3>公開・視聴タイムライン</h3>'+viewingTimelineHtml(m,av)+'</div>'+'<div class="detailPhase after" id="afterWatchingPhase" hidden><div class="detailPhaseNo">02 · AFTER WATCHING</div><h3>観た後に</h3><p>実在する批評の要約と出典を読む。</p></div>'+'<div class="section criticSection" id="criticSection" data-critic-id="'+E(movieTmdbId(m)||m.id||'')+'" hidden><div class="deepTitle"><h3>批評を読む</h3><span>実在する批評の要約と出典</span></div><p class="small">出典を確認できた意見だけを整理します。情報が少ない作品は、そのままお伝えします。</p><div class="inlineCriticGate"><p class="small">批評には結末などに触れる可能性があります。</p><button type="button" id="showInlineCritic">観たので批評を見る</button></div><div id="inlineCriticEvidence" data-critic-id="'+E(movieTmdbId(m)||m.id||'')+'"></div><a class="criticPreviewCta" href="critic.html?id='+encodeURIComponent(movieTmdbId(m)||m.id||'')+'&search='+encodeURIComponent(m.title||'')+'">批評の傾向と出典を見る →</a></div>'+(w.length?'<div class="detailPhase deeper"><div class="detailPhaseNo">03 · GO DEEPER</div><h3>作り手の別作品へ</h3><p>同じ作り手の作品をたどる。</p></div>':'')+(w.length?'<div class="section"><h3>'+E(m.director||"監督")+'の作品</h3><div class="works">'+w.map((x,i)=>detailRelatedCard(x,i,'director')).join("")+'</div></div>':'')+'<div class="section links">'+(m.trailer_url?'<a target="_blank" href="'+E(m.trailer_url)+'">予告編</a>':'')+(m.tmdb?'<a target="_blank" href="'+E(m.tmdb)+'">TMDB</a>':'')+'<a target="_blank" rel="noopener noreferrer" href="https://filmarks.com/search/movies?q='+encodeURIComponent(m.title||'')+'">Filmarksで作品を検索</a>'+'</div>'+renderMovieRelated(m);const criticSection=document.getElementById("criticSection"),afterPhase=document.getElementById("afterWatchingPhase"),criticId=String(movieTmdbId(m)||m.id||"");

 const movieAwardHost=document.createElement('section');movieAwardHost.className='section cinelva-award-history';
 movieAwardHost.innerHTML='<h3>受賞歴（収録分）</h3><p class="small">受賞情報を確認中…</p>';
 if(criticSection)criticSection.before(movieAwardHost);else detail.append(movieAwardHost);
 showMovieAwardHistory(movieAwardHost,m);
 criticRegistry().then(data=>{
  if(!criticSection?.isConnected||criticSection.dataset.criticId!==criticId)return;
  const evidence=CinemapCriticEvidence.forMovie(data,criticId),count=evidence.sources.length;
  if(!count)return;
  criticSection.hidden=false;afterPhase.hidden=false;
  if(count<3||!evidence.overview){
   criticSection.querySelector(".deepTitle span").textContent="出典が少ない作品";
   criticSection.querySelector(".deepTitle").insertAdjacentHTML("afterend",'<p class="criticShortage">確認できる出典が少ないため、批評の傾向はまだ表示できません。</p>');
   criticSection.querySelectorAll(".criticSection > .small,.inlineCriticGate,.criticPreviewCta").forEach(node=>node.remove());
  }
 }).catch(()=>{});
 const inlineCriticButton=document.getElementById("showInlineCritic");if(inlineCriticButton)inlineCriticButton.onclick=async()=>{const host=document.getElementById("inlineCriticEvidence"),id=String(movieTmdbId(m)||m.id||"");if(!host||host.dataset.criticId!==id)return;inlineCriticButton.disabled=true;host.textContent="批評情報を読み込み中…";try{const data=await criticRegistry();if(host.isConnected&&host.dataset.criticId===id){host.innerHTML=renderInlineCriticism(m,data);inlineCriticButton.closest(".inlineCriticGate")?.remove()}}catch{if(host.isConnected&&host.dataset.criticId===id){host.textContent="批評情報を読み込めませんでした。";inlineCriticButton.disabled=false}}};mountDetailRelatedReviews(related,w)}document.getElementById("close").onclick=()=>modal.classList.remove("show");modal.onclick=e=>{if(e.target===modal)modal.classList.remove("show")};const searchForm=document.querySelector(".gSearchForm");if(searchForm)searchForm.onsubmit=e=>{e.preventDefault();search()};const initialParams=new URLSearchParams(location.search);q.value=initialParams.get("search")||"";const initialId=initialParams.get("id");if(initialId){modal.classList.add("show");detail.innerHTML='<div class="status">読み込み中…</div>';withTimeout(fetch(API+"/api/movie-detail?id="+encodeURIComponent(initialId),{cache:"no-store"}),9000).then(r=>{if(!r.ok)throw new Error("detail "+r.status);return r.json()}).then(async d=>{d.movie.screening_format_evidence=await loadScreeningEvidence(d.movie);renderDetail(d.movie)}).catch(async()=>{const fallback=await window.CinelvaNowPlaying?.detailFallback(initialId);if(fallback){fallback.screening_format_evidence=await loadScreeningEvidence(fallback);renderDetail(fallback);return;}const title=initialParams.get("search")||"";detail.innerHTML='<div class="status">作品情報を取得できませんでした。<br><button type="button" data-retry-detail style="margin-top:10px;padding:8px 11px">再試行</button></div><div class="recordAction"><button type="button" data-detail-review data-movie-id="'+E(initialId||'')+'" data-movie-title="'+E(title||'')+'">鑑賞・レビューを記録</button></div>';const retry=detail.querySelector("[data-retry-detail]");if(retry)retry.onclick=()=>location.reload()})}else if(q.value&&!initialParams.get("person"))search();</script><div style="margin:28px auto 12px;text-align:center;color:#777;font-size:11px">Cinelva</div><script>(()=>{const b=document.getElementById("gMenuBtn"),d=document.getElementById("gDrawer"),m=document.getElementById("gDrawerMask"),x=document.getElementById("gDrawerClose");if(!b||!d||!m)return;const o=()=>{d.classList.add("show");m.classList.add("show")},c=()=>{d.classList.remove("show");m.classList.remove("show")};b.onclick=o;m.onclick=c;if(x)x.onclick=c})();</script><!-- deploy-v0.5.2 -->
<!-- deploy-v0.6.0 -->
<!-- deploy-v0.8.2 -->
<script src="js/movie-grid-sort.js?v=20261024-concrete-sort" defer></script><script src="js/cinelva-library-records.js?v=20261018-safe-film-edits"></script><script>window.CinelvaRatingResolve=(i)=>results[Number(i)];</script><script src="js/cinelva-quick-rate.js?v=20261021-remove-tv-method"></script></body></html>
````

### `cinelva/theaters.html`

````text
<!doctype html>
<html lang="ja"><head><base href="../"><meta name="robots" content="noindex,nofollow"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>映画館を探す | Cinelva</title>
<script src="js/theme.js"></script>
<style>
:root{--bg:#090909;--panel:#111;--panel2:#181818;--text:#f2f2f2;--muted:#929292;--line:#292929;--accent:#ef3f3f}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Yu Gothic",sans-serif}.wrap{max-width:1080px;margin:auto;padding:0 18px}a{color:inherit;text-decoration:none}
.top{height:58px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line);position:sticky;top:0;background:#090909f2;backdrop-filter:blur(12px);z-index:20}.brandLogo{display:block;width:auto;height:34px;object-fit:contain}.topnav{display:flex;gap:16px;font-size:12px;color:#bbb}.topnav a.active{color:#fff}
.hero{padding:30px 0 18px}.hero h1{font-size:30px;margin:0 0 8px}.hero p,.small{color:var(--muted);font-size:13px;line-height:1.65}.section{padding:14px 0 30px}.sectionHead{display:flex;justify-content:space-between;gap:12px;align-items:end;margin-bottom:12px}.sectionHead h2{margin:0;font-size:18px}.sectionHead span{font-size:11px;color:var(--muted)}
.pickerLabel{font-size:10px;color:#777;letter-spacing:.08em;margin-bottom:7px}.chips{display:flex;gap:7px;overflow:auto;scrollbar-width:none;padding:0 0 12px}.chip{white-space:nowrap;border:1px solid var(--line);background:transparent;color:#bbb;padding:8px 10px;border-radius:4px;font:inherit;font-size:11px}.chip.active{background:#eee;color:#111;border-color:#eee}
.theaterHero{border-top:1px solid var(--line);padding:18px 0 10px}.theaterHero h2{font-size:25px;margin:0 0 5px}.theaterHero .area{font-size:12px;color:#999}.dateBar{display:flex;gap:6px;overflow:auto;padding:13px 0 12px}.dateBtn{border:1px solid #333;background:transparent;color:#bbb;padding:7px 10px;border-radius:4px;font-size:11px}.dateBtn.active{background:#fff;color:#111;border-color:#fff}
.filmList{border-top:1px solid var(--line)}.film{padding:13px 0;border-bottom:1px solid #242424}.filmTitle{font-size:14px;font-weight:750;line-height:1.45}.showings{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px}.showing{font-size:11px;border:1px solid #343434;padding:6px 7px;min-width:72px}.showing b{display:block;font-size:12px;color:#eee}.showing span{display:block;color:#777;font-size:9px;margin-top:2px}.official{display:inline-block;margin-top:14px;font-size:11px;text-decoration:underline;color:#ccc}

.verifiedNote{border-left:2px solid #666;padding:1px 0 1px 10px;margin:8px 0 18px;color:#888;font-size:11px;line-height:1.6}
details.directory{border-top:1px solid var(--line);margin-top:8px;padding-top:16px}details.directory summary{cursor:pointer;font-size:13px;font-weight:700}.search{display:flex;gap:8px;margin:14px 0 10px}.search input{flex:1;background:#111;border:1px solid var(--line);color:#fff;border-radius:4px;padding:12px;font:inherit}.meta{color:var(--muted);font-size:11px;margin:4px 0 15px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.card{border-top:1px solid var(--line);padding:12px 3px}.card h3{font-size:13px;margin:0 0 5px}.place{font-size:10px;color:#999;line-height:1.5}.btns{display:flex;gap:10px;flex-wrap:wrap;margin-top:6px}.btn{font-size:10px;text-decoration:underline;color:#aaa}.note{margin:18px 0 38px;color:var(--muted);font-size:11px;line-height:1.7}.empty{padding:26px 4px;color:var(--muted)}
@media(max-width:720px){.grid{grid-template-columns:1fr 1fr}.hero h1{font-size:25px}}
@media(max-width:520px){.grid{grid-template-columns:1fr}.topnav{gap:10px}.theaterHero h2{font-size:22px}}

button.active,.chip.active,.dateBtn.active,.modeTab.active{background:#f4f4f4!important;color:#111!important;border-color:#f4f4f4!important}
button.active *,.chip.active *,.dateBtn.active *,.modeTab.active *{color:#111!important}
.top .brandLogo{height:32px}
@media(max-width:600px){.brandLogo{height:29px}.top .brandLogo{height:28px}}


/* unified Cinemap header v2 */
.gTop{position:sticky;top:0;z-index:90;background:rgba(9,9,9,.97);backdrop-filter:blur(14px);border-bottom:1px solid #262626}
.gTop .wrap{max-width:1180px;margin:auto;padding:0 18px}
.gNav{height:62px;display:flex;align-items:center;gap:12px}
.gBrand{display:flex;align-items:center;flex:0 0 auto;text-decoration:none}

.gSearchForm{margin-left:auto;display:flex;align-items:center;width:min(360px,42vw);height:36px;border:1px solid #333;border-radius:18px;background:#111;overflow:hidden}
.gSearch{min-width:0;flex:1;height:100%;border:0;outline:0;background:transparent;color:#f2f2f2;padding:0 4px 0 13px;font:inherit;font-size:13px}
.gSearch::placeholder{color:#777}
.gSearchBtn{width:38px;height:100%;border:0;background:transparent;color:#aaa;font-size:19px;display:grid;place-items:center}
.gMenuBtn{flex:0 0 auto;width:40px;height:40px;border:0;background:transparent;color:#f2f2f2;display:grid;place-items:center;padding:0}
.gMenuLines,.gMenuLines:before,.gMenuLines:after{display:block;width:19px;height:1px;background:currentColor;content:""}
.gMenuLines{position:relative}.gMenuLines:before{position:absolute;top:-6px}.gMenuLines:after{position:absolute;top:6px}
.gDrawerMask{position:fixed;inset:0;background:#0009;z-index:98;display:none}.gDrawerMask.show{display:block}
.gDrawer{position:fixed;top:0;right:0;height:100dvh;width:min(320px,84vw);background:#111318;border-left:1px solid #292929;z-index:99;transform:translateX(100%);transition:.22s ease;padding:20px}
.gDrawer.show{transform:translateX(0)}
.gDrawerHead{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}
.gDrawerClose{width:38px;height:38px;border:0;border-radius:50%;background:#1b1d22;color:#f2f2f2;font-size:22px}
.gDrawer>a{display:block;color:#f2f2f2;text-decoration:none;font-size:17px;font-weight:750;padding:14px 4px;border-bottom:1px solid #292929}
@media(max-width:600px){
 .gTop .wrap{padding:0 12px}.gNav{height:58px;gap:8px}
 .gSearchForm{width:auto;flex:1;min-width:0;height:34px}.gSearch{font-size:12px;padding-left:10px}.gSearchBtn{width:32px}
 .gMenuBtn{width:36px}
}




.gLogo{display:block;height:31px;width:auto;max-width:180px;object-fit:contain}@media(max-width:600px){.gLogo{height:28px;max-width:150px}}
</style>
<link rel="icon" href="../assets/cinelva_original_colors_transparent.png?v=20261023-clean" type="image/png">
<link rel="apple-touch-icon" href="../assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<link rel="manifest" href="../manifest.webmanifest">
<meta name="theme-color" content="#0a0c0f">

<style id="cinemap-brand-v1">
/* Cinemap brandTagline: premium editorial identity */
.brand{
  color:#f4efe5!important;
  font-family:Georgia,"Times New Roman","Yu Mincho","Hiragino Mincho ProN",serif!important;
  font-size:22px!important;
  font-weight:500!important;
  letter-spacing:-.035em!important;
  line-height:.92!important;
  display:inline-flex!important;
  flex-direction:column!important;
  align-items:flex-start!important;
  justify-content:center!important;
  text-decoration:none!important;
  white-space:nowrap!important;
  min-width:max-content;
}
.brand::after{
  content:"EXPLORE CINEMA";
  display:block;
  margin-top:6px;
  padding-left:1px;
  color:#cdbfa9;
  font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Yu Gothic",Meiryo,sans-serif;
  font-size:5.8px;
  font-weight:650;
  line-height:1;
  letter-spacing:.28em;
}
.brandA:after{display:none!important}
.brandTagline{font-family:inherit}
@media(max-width:430px){
  .brand{font-size:20px!important}
  .brand::after{font-size:5.2px;letter-spacing:.22em;margin-top:5px}
}
</style>

<style id="cinemap-brand-image-v3">
/* Approved B brand is a fixed artwork asset. CSS only controls placement/size. */
.gBrand{display:inline-flex!important;align-items:center!important;justify-content:flex-start!important;flex:0 0 auto;min-width:0;text-decoration:none!important;line-height:0}
.gBrandImage{display:block;width:132px;height:auto;max-width:none}
.gNav{height:58px!important;gap:8px!important}
@media(max-width:430px){
  .gNav{height:56px!important;gap:8px!important}
  .gBrandImage{width:132px}
  .gSearchForm{height:33px!important}
}
@media(max-width:370px){.gBrandImage{width:118px}}
</style>

<style id="cinemap-theater-equipment-v1">
.theaterTools{margin:14px 0 18px;border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:14px 0}
.theaterToolsTitle{font-size:11px;font-weight:800;color:#aaa;margin-bottom:8px}
.formatFilters{display:flex;gap:7px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px;-webkit-overflow-scrolling:touch}.formatFilters::-webkit-scrollbar{display:none}
.formatFilter{flex:0 0 auto;white-space:nowrap;border:1px solid #383838;background:#121212;color:#ccc;border-radius:999px;padding:8px 11px;font-size:11px}
.formatFilter.active{background:#eee;color:#111;border-color:#eee}
.theaterFormats{display:flex;gap:5px;flex-wrap:wrap;margin-top:9px}.formatTag{display:inline-flex;align-items:center;border:1px solid #4b4030;background:#1b1711;color:#ddc89b;border-radius:999px;padding:4px 7px;font-size:9px;font-weight:750}.formatTag.unknown{border-color:#333;background:#151515;color:#777}
.equipmentSummary{margin-top:9px;padding-top:8px;border-top:1px solid #232323;color:#a2a2a2;font-size:10px;line-height:1.55}.equipmentSummary b{display:block;color:#ddd;font-size:10px;margin-bottom:3px}.equipmentSummary a{color:#cdbb91;text-decoration:underline;text-underline-offset:2px}
.card{min-width:0}.card h3{line-height:1.45}.grid{align-items:start}
@media(max-width:520px){.grid{grid-template-columns:1fr!important}.card{padding:14px 3px}.formatFilters{margin-right:-18px;padding-right:18px}}
</style>



<style id="cinemap-theater-prefecture-v1">
.prefectureFilterRow{display:flex;align-items:center;gap:10px;margin-top:12px}.prefectureFilterRow label{flex:0 0 auto;color:#aaa;font-size:11px;font-weight:800}.prefectureFilterRow select{min-width:190px;max-width:100%;background:#121212;color:#eee;border:1px solid #383838;border-radius:6px;padding:9px 34px 9px 11px;font:inherit;font-size:12px}.prefectureFilterRow select:focus{outline:1px solid #777;outline-offset:1px}@media(max-width:520px){.prefectureFilterRow{display:block}.prefectureFilterRow label{display:block;margin-bottom:7px}.prefectureFilterRow select{width:100%;min-width:0;font-size:16px}}
</style>


<style id="cinemap-theater-table-v1">
html,body{overflow-x:hidden}
.theaterTableWrap{width:100%;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;border-top:1px solid var(--line);border-bottom:1px solid var(--line);scrollbar-width:thin}
.theaterTable{width:100%;min-width:860px;border-collapse:collapse;table-layout:auto;font-size:11px}
.theaterTable th,.theaterTable td{padding:11px 10px;border-bottom:1px solid #252525;text-align:left;vertical-align:top;white-space:nowrap}
.theaterTable th{position:sticky;top:0;background:#101010;color:#8f8f8f;font-size:9px;letter-spacing:.05em;font-weight:750;z-index:2}
.theaterTable th:first-child,.theaterTable td:first-child{position:sticky;left:0;z-index:1;background:#090909;min-width:190px;max-width:230px;white-space:normal}
.theaterTable th:first-child{z-index:3;background:#101010}
.theaterTable .theaterName{font-size:12px;font-weight:800;color:#eee;line-height:1.45}
.theaterTable .areaCell{color:#aaa;white-space:normal;min-width:110px;max-width:180px;line-height:1.45}
.theaterTable .verifiedCell{color:#ddc89b;font-weight:700}.theaterTable .unknownCell{color:#666}
.theaterTable .equipmentCell{min-width:190px;max-width:300px;white-space:normal;color:#aaa;line-height:1.5}
.theaterTable .tableLinks{display:flex;gap:9px;flex-wrap:wrap;min-width:130px}.theaterTable .tableLinks a{color:#bbb;text-decoration:underline;text-underline-offset:2px}
.theaterTable .equipmentSource{display:inline-block;margin-top:4px;color:#cdbb91;text-decoration:underline;text-underline-offset:2px}
.tableHint{display:none;color:#777;font-size:9px;margin:-7px 0 10px}
@media(max-width:600px){.tableHint{display:block}.theaterTable{min-width:780px}.theaterTable th,.theaterTable td{padding:10px 8px}.theaterTable th:first-child,.theaterTable td:first-child{min-width:168px;max-width:190px}}
</style>

<style id="cinelva-wordmark">
.gBrand{gap:5px!important;line-height:1!important}
.gBrandImage{width:33px!important;height:33px!important;object-fit:contain!important;flex:none}
.gBrandWord{color:#f2dfbb;font:600 21px/1 Georgia,"Times New Roman",serif;letter-spacing:-.045em;white-space:nowrap}
@media(max-width:370px){.gBrandImage{width:29px!important;height:29px!important}.gBrandWord{font-size:18px}}
</style><link rel="stylesheet" href="assets/theme.css">
<meta property="og:image" content="https://cinelva.app/assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<link rel="stylesheet" href="assets/cinema-discounts.css?v=20261027-prefecture">
</head>
<body>


<header class="gTop"><div class="wrap gNav">
 <a class="gBrand" href="cinelva/index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a>
 <form class="gSearchForm" action="cinelva/search.html" method="get">
  <input class="gSearch" name="search" type="search" placeholder="作品・映画館を検索" autocomplete="off" aria-label="作品・映画館を検索">
  <button class="gSearchBtn" type="submit" aria-label="検索">⌕</button>
 </form>
 <button class="gMenuBtn" id="gMenuBtn" aria-label="メニュー"><span class="gMenuLines" aria-hidden="true"></span></button>
</div></header>
<div class="gDrawerMask" id="gDrawerMask"></div>
<aside class="gDrawer" id="gDrawer">
 <div class="gDrawerHead"><a class="gBrand" href="cinelva/index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><button class="gDrawerClose" id="gDrawerClose" aria-label="閉じる">×</button></div>
 <a href="cinelva/index.html">カレンダー</a>
 <a href="cinelva/discover.html">映画を探す</a>
 <a href="cinelva/rankings.html">ランキング</a>
 <a href="cinelva/theaters.html">映画館を探す</a>
 <a href="cinelva/experience.html">上映方式</a>
 <a href="cinelva/my-cinemap.html">My Cinelva</a>
 <a href="../feedback.html">ご意見・ご要望</a>
</aside>
<main class="wrap">
<section class="hero"><h1>映画館を探す</h1><p>行きたい映画館を地域・名前から探し、場所や公式の上映スケジュールへ進むためのページです。上映方式にこだわる場合は設備比較から探せます。</p><a class="experienceCta" href="cinelva/experience.html"><span>IMAX・Dolby・4DX</span><b>上映方式の違いを見る</b><i>→</i></a></section>

<section id="discounts" aria-label="映画館の料金・割引比較"></section>
<section class="section">
 <div class="sectionHead"><h2 id="directory">映画館を検索</h2><span id="scheduleMeta">読み込み中…</span></div>
 <div class="search"><input id="q" placeholder="映画館名・住所・地域を入力"></div>

<div class="theaterTools" aria-label="上映方式で映画館を絞り込み">
 <div class="theaterToolsTitle">上映方式で絞り込む</div>
 <div class="formatFilters" id="formatFilters">
  <button class="formatFilter active" data-format-filter="">すべて</button>
  <button class="formatFilter" data-format-filter="IMAX">IMAX</button>
  <button class="formatFilter" data-format-filter="IMAXレーザー">IMAXレーザー</button>
  <button class="formatFilter" data-format-filter="Dolby Cinema">Dolby Cinema</button>
  <button class="formatFilter" data-format-filter="Dolby Atmos">Dolby Atmos</button>
  <button class="formatFilter" data-format-filter="4DX">4DX</button>
  <button class="formatFilter" data-format-filter="MX4D">MX4D</button>
  <button class="formatFilter" data-format-filter="ScreenX">ScreenX</button>
 </div>
 <div class="prefectureFilterRow"><label for="prefectureFilter">都道府県で絞り込む</label><select id="prefectureFilter" aria-label="都道府県で映画館を絞り込む"><option value="">すべての都道府県</option><option value="北海道">北海道</option><option value="青森県">青森県</option><option value="岩手県">岩手県</option><option value="宮城県">宮城県</option><option value="秋田県">秋田県</option><option value="山形県">山形県</option><option value="福島県">福島県</option><option value="茨城県">茨城県</option><option value="栃木県">栃木県</option><option value="群馬県">群馬県</option><option value="埼玉県">埼玉県</option><option value="千葉県">千葉県</option><option value="東京都">東京都</option><option value="神奈川県">神奈川県</option><option value="新潟県">新潟県</option><option value="富山県">富山県</option><option value="石川県">石川県</option><option value="福井県">福井県</option><option value="山梨県">山梨県</option><option value="長野県">長野県</option><option value="岐阜県">岐阜県</option><option value="静岡県">静岡県</option><option value="愛知県">愛知県</option><option value="三重県">三重県</option><option value="滋賀県">滋賀県</option><option value="京都府">京都府</option><option value="大阪府">大阪府</option><option value="兵庫県">兵庫県</option><option value="奈良県">奈良県</option><option value="和歌山県">和歌山県</option><option value="鳥取県">鳥取県</option><option value="島根県">島根県</option><option value="岡山県">岡山県</option><option value="広島県">広島県</option><option value="山口県">山口県</option><option value="徳島県">徳島県</option><option value="香川県">香川県</option><option value="愛媛県">愛媛県</option><option value="高知県">高知県</option><option value="福岡県">福岡県</option><option value="佐賀県">佐賀県</option><option value="長崎県">長崎県</option><option value="熊本県">熊本県</option><option value="大分県">大分県</option><option value="宮崎県">宮崎県</option><option value="鹿児島県">鹿児島県</option><option value="沖縄県">沖縄県</option></select></div>
</div>

 <div class="meta" id="meta"></div>
 <div class="grid" id="grid"></div>
 <details class="schedulePanel" style="margin-top:28px"><summary style="cursor:pointer;font-size:16px;font-weight:800;padding:14px 0">上映時間を確認する</summary><div class="pickerLabel">映画館名を指定</div><div class="search"><input id="scheduleQ" placeholder="映画館名・地域を入力"></div><div class="chips" id="theaterChips"></div><div id="theaterDetail"></div></details>
</section>



<div class="note">上映時刻は映画館公式サイト由来の取得データを表示しています。上映内容は変更される場合があるため、鑑賞前に公式スケジュールを確認してください。<br><a href="cinelva/credits.html">Credits / Data Sources</a></div>
</main>
<script src="js/cinelva-cinema-discounts.js?v=20261027-prefecture"></script>
<script>
const $=s=>document.querySelector(s);
let theaters=[],osmTheaters=[],directoryCache=[],formatData={screens:[]},scheduleData={theaters:[],schedules:[]},selectedTheater="",selectedDate="",selectedFormat=param("format");
function esc(v){return String(v??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[m]))}
function mapsUrl(t){const q=[t.name,t.address,t.prefecture,t.municipality].filter(Boolean).join(" ");return "https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(q)}
function scheduleUrl(t){if(t.website)return t.website;const q=[t.name,"上映スケジュール","公式"].filter(Boolean).join(" ");return "https://www.google.com/search?q="+encodeURIComponent(q)}
async function backend(){try{const r=await fetch("data/backend.json?"+Date.now(),{cache:"no-store"});if(!r.ok)return null;const c=await r.json();return c&&c.enabled&&c.base_url?String(c.base_url).replace(/\/$/,""):null}catch(e){return null}}
function param(name){return new URLSearchParams(location.search).get(name)||""}
function updateUrl(){const p=new URLSearchParams();if(selectedTheater)p.set("theater",selectedTheater);if(selectedDate)p.set("date",selectedDate);history.replaceState(null,"",location.pathname+(p.toString()?"?"+p.toString():""))}
function renderTheaterChips(){
 const q=($("#scheduleQ")?.value||"").trim().toLowerCase();
 if(!q){$("#theaterChips").innerHTML='<span class="empty">映画館名や地域を入力すると候補が表示されます。</span>';return}
 const scheduleNames=new Set((scheduleData.theaters||[]).map(x=>x.name)),list=directoryCache.filter(t=>[t.name,t.prefecture,t.municipality,t.address].filter(Boolean).join(" ").toLowerCase().includes(q)).slice(0,30);
 $("#theaterChips").innerHTML=list.length?list.map(t=>'<button class="chip '+(t.name===selectedTheater?'active':'')+'" data-theater="'+esc(t.name)+'">'+esc(t.name)+(scheduleNames.has(t.name)?' <span style="opacity:.65">取得済み上映時間あり</span>':'')+'</button>').join(""):'<span class="empty">該当する映画館がありません。</span>';
 document.querySelectorAll("[data-theater]").forEach(b=>b.onclick=()=>{selectedTheater=b.dataset.theater;selectedDate="";renderTheaterChips();renderTheaterDetail();updateUrl()})
}
function renderTheaterDetail(){
 const defs=scheduleData.theaters||[],def=defs.find(t=>t.name===selectedTheater),rows=(scheduleData.schedules||[]).filter(x=>x.theater===selectedTheater).sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start));
 if(!def){const t=directoryCache.find(x=>x.name===selectedTheater);$("#theaterDetail").innerHTML=t?'<div class="theaterHero"><h2>'+esc(t.name)+'</h2><div class="area">'+esc([t.prefecture,t.municipality,t.address].filter(Boolean).join(" "))+'</div></div><div class="verifiedNote">Cinelva内に取得済み上映時刻はありません。公式スケジュールで確認できます。</div><a class="official" target="_blank" rel="noopener noreferrer" href="'+scheduleUrl(t)+'">公式の上映スケジュールを確認</a>':'<div class="empty">映画館を選択してください。</div>';return}
 const dates=[...new Set(rows.map(x=>x.date))].sort(),today=new Date().toLocaleDateString("sv-SE");
 if(!selectedDate||!dates.includes(selectedDate)){
   const requested=param("date");
   selectedDate=requested&&dates.includes(requested)?requested:(dates.find(d=>d>=today)||dates[dates.length-1]||"")
 }
 const day=rows.filter(x=>x.date===selectedDate),byMovie=new Map();
 for(const x of day){if(!byMovie.has(x.title))byMovie.set(x.title,[]);byMovie.get(x.title).push(x)}
 const films=[...byMovie.entries()];
 const source=day.find(x=>x.source_url)?.source_url||rows.find(x=>x.source_url)?.source_url||"";
 $("#theaterDetail").innerHTML='<div class="theaterHero"><h2>'+esc(def.name)+'</h2><div class="area">'+esc(def.area||"")+'</div></div>'+
   '<div class="pickerLabel">DATE</div><div class="dateBar">'+dates.map(d=>'<button class="dateBtn '+(d===selectedDate?'active':'')+'" data-date="'+d+'">'+d.slice(5).replace("-","/")+'</button>').join("")+'</div>'+
   '<div class="verifiedNote">この欄は取得済みの公式上映スケジュールだけを表示しています。データにない上映を「上映なし」とは判断しません。</div>'+
   '<div class="filmList">'+(films.length?films.map(([title,shows])=>'<article class="film"><div class="filmTitle">'+esc(title)+'</div><div class="showings">'+shows.sort((a,b)=>a.start.localeCompare(b.start)).map(x=>'<div class="showing"><b>'+esc(x.start)+(x.end?'–'+esc(x.end):'')+'</b><span>'+esc(x.screen||"スクリーン未確認")+'</span></div>').join("")+'</div></article>').join(""):'<div class="empty">この日の取得済み上映データはありません。</div>')+'</div>'+
   (source?'<a class="official" target="_blank" rel="noopener noreferrer" href="'+esc(source)+'">公式スケジュールで確認</a>':'');
 document.querySelectorAll("[data-date]").forEach(b=>b.onclick=()=>{selectedDate=b.dataset.date;renderTheaterDetail();updateUrl()})
}
function formatMatches(actual,wanted){actual=String(actual||"").trim().toLowerCase();wanted=String(wanted||"").trim().toLowerCase();if(wanted==="imax")return actual.startsWith("imax");return actual===wanted}
function renderFormatDirectory(){
 if(!selectedFormat)return false;
 const rows=(formatData.screens||[]).filter(x=>formatMatches(x.format,selectedFormat));
 $("#q").value="";
 $("#meta").textContent=selectedFormat+" 対応スクリーン "+rows.length+"件";
 $("#grid").innerHTML=rows.length?rows.map(x=>'<article class="card"><h3>'+esc(x.theater)+'</h3><div class="place">'+esc([x.prefecture,x.screen].filter(Boolean).join(" · "))+'</div><div class="btns"><a class="btn" target="_blank" rel="noopener noreferrer" href="'+esc(x.source_url)+'">設備の公式情報</a><a class="btn" href="cinelva/theaters.html?search='+encodeURIComponent(x.theater)+'">映画館を開く</a></div></article>').join(""):'<div class="empty">確認済みの対応スクリーンがありません。</div>';
 return true
}
function renderDirectory(){
 if(renderFormatDirectory())return;
 const all=[...theaters,...osmTheaters],uniq=new Map();all.forEach(t=>{const k=String(t.name||"").replace(/[\\s　]/g,"").toLowerCase()+"|"+String(t.prefecture||"")+"|"+String(t.municipality||"");if(k&&!uniq.has(k))uniq.set(k,t)});const directory=[...uniq.values()];
 const q=$("#q").value.trim().toLowerCase();
 directoryCache=directory;
 if(!q){$("#meta").textContent=directory.length+"館収録 · 検索すると候補を表示します";$("#grid").innerHTML='<div class="empty">映画館名・住所・地域を入力してください。</div>';return}
 const list=directory.filter(t=>[t.name,t.prefecture,t.municipality,t.address].filter(Boolean).join(" ").toLowerCase().includes(q)).slice(0,80);
 $("#meta").textContent=list.length+"件表示 / "+directory.length+"館収録";
 $("#grid").innerHTML=list.length?list.map(t=>{const place=[t.prefecture,t.municipality,t.address].filter(Boolean).join(" ");return '<article class="card"><h3>'+esc(t.name||"名称未登録")+'</h3><div class="place">'+esc(place||"所在地未登録")+'</div><div class="btns">'+(t.website?'<a class="btn" target="_blank" rel="noopener noreferrer" href="'+esc(t.website)+'">公式</a>':'')+'<a class="btn" target="_blank" rel="noopener noreferrer" href="'+scheduleUrl(t)+'">上映スケジュール</a><a class="btn" target="_blank" rel="noopener noreferrer" href="'+mapsUrl(t)+'">地図</a></div></article>'}).join(""):'<div class="empty">該当する映画館がありません。</div>'
}
async function loadDirectory(base){
 let loaded=[];
 if(base){try{const r=await fetch(base+"/api/theater-directory",{cache:"no-store"});if(r.ok){const d=await r.json();loaded=d.theaters||[]}}catch(_){}}
 if(!loaded.length){try{const r=await fetch("data/theaters_master.json");if(r.ok){const d=await r.json();loaded=d.theaters||d||[]}}catch(_){}}
 theaters=Array.isArray(loaded)?loaded:[];
 try{const r=await fetch("data/theaters_osm.json");if(r.ok){const d=await r.json();osmTheaters=d.theaters||[]}}catch(_){}
 renderDirectory();
 const all=[...theaters,...osmTheaters],keys=new Set(all.map(t=>String(t.name||"").replace(/[\\s　]/g,"").toLowerCase()+"|"+String(t.prefecture||"")+"|"+String(t.municipality||"")));
 $("#scheduleMeta").textContent=keys.size+"館収録"
}
async function loadSchedules(){
 try{
  const r=await fetch("data/theater_schedules.json");if(!r.ok)throw new Error();
  scheduleData=await r.json();selectedTheater=param("theater")||"";selectedDate=param("date");if(selectedTheater&&$("#scheduleQ"))$("#scheduleQ").value=selectedTheater;renderTheaterChips();renderTheaterDetail()
 }catch(_){
  const sc=document.getElementById("scheduleCount");if(sc)sc.textContent="";
  $("#theaterChips").innerHTML="";$("#theaterDetail").innerHTML='<div class="empty">上映スケジュールを取得できませんでした。</div>'
 }
}
async function boot(){const base=await backend();try{const fr=await fetch("data/theater_formats.json");if(fr.ok)formatData=await fr.json()}catch(_){}await loadDirectory(base);await loadSchedules();if(selectedFormat)renderFormatDirectory()}
$("#q").addEventListener("input",()=>{selectedFormat="";renderDirectory()});$("#scheduleQ").addEventListener("input",()=>{selectedTheater="";selectedDate="";renderTheaterChips();$("#theaterDetail").innerHTML=""});
const initialSearch=new URLSearchParams(location.search).get("search")||"";
if(initialSearch){selectedFormat="";$("#q").value=initialSearch}
boot();
</script><script>
(()=>{const b=document.getElementById("gMenuBtn"),d=document.getElementById("gDrawer"),m=document.getElementById("gDrawerMask"),x=document.getElementById("gDrawerClose");if(!b||!d||!m)return;const open=()=>{d.classList.add("show");m.classList.add("show")},close=()=>{d.classList.remove("show");m.classList.remove("show")};b.addEventListener("click",open);m.addEventListener("click",close);x&&x.addEventListener("click",close)})();
</script>
<div style="margin:28px auto 12px;text-align:center;color:#777;font-size:11px">Cinelva</div>



<script id="cinemap-theater-table-js-v1">
(function(){
 const normName=s=>String(s||'').replace(/[\s　・･\.\-（）()]/g,'').toLowerCase();
 const genericNames=new Set(['tohoシネマ','tohoシネマズ','tジョイ','t・ジョイ','ティジョイ','イオンシネマ','movix','ユナイテッドシネマ','ユナイテッド・シネマ','109シネマズ']);
 window.isGenericChainOnly=function(t){
   const n=String(t&&t.name||'').trim().toLowerCase();
   return genericNames.has(n) && !(t&&t.address) && !(t&&t.municipality);
 };
 window.strictTheaterFormatRows=function(t){
   const tn=normName(t&&t.name);
   if(!tn||window.isGenericChainOnly(t))return [];
   return (formatData.screens||[]).filter(x=>normName(x.theater)===tn);
 };
 function familyRows(rows,kind){
   return rows.filter(x=>{
     const f=String(x.format||'');
     if(kind==='imax')return /^IMAX/i.test(f);
     if(kind==='dolby')return /Dolby Cinema|Dolby Atmos/i.test(f)||/Dolby Atmos/i.test(String(x.screen||''));
     if(kind==='motion')return /^(4DX|MX4D)$/i.test(f);
     if(kind==='screenx')return /SCREENX/i.test(f)||/SCREENX/i.test(String(x.screen||''));
     return false;
   });
 }
 function cellFormats(rows,kind){
   const vals=[...new Set(familyRows(rows,kind).map(x=>String(x.format||'').trim()).filter(Boolean))];
   return vals.length?'<span class="verifiedCell">'+vals.map(esc).join(' / ')+'</span>':'<span class="unknownCell">未確認</span>';
 }
 function bestDirectoryMatch(name,all){
   const n=normName(name);
   return all.find(t=>!window.isGenericChainOnly(t)&&normName(t.name)===n)||null;
 }
 window.equipmentTheaters=function(all,filter){
   // Build each theater's complete equipment state first. Filtering only decides visibility.
   const allRows=(formatData.screens||[]);
   const allByTheater=new Map();
   allRows.forEach(x=>{
     const k=normName(x.theater);
     if(!k)return;
     if(!allByTheater.has(k))allByTheater.set(k,[]);
     allByTheater.get(k).push(x);
   });
   const visibleRows=allRows.filter(x=>!filter||formatFamilyMatch(x.format,filter)||formatFamilyMatch(x.screen,filter));
   const map=new Map();
   visibleRows.forEach(x=>{
     const k=normName(x.theater);
     if(!k)return;
     const matched=bestDirectoryMatch(x.theater,all);
     const base=matched?{...matched}:{name:x.theater,prefecture:x.prefecture||'',municipality:'',address:'',website:'',_equipmentOnly:true};
     base._equipmentRows=allByTheater.get(k)||[];
     if(!map.has(k))map.set(k,base);
   });
   return [...map.values()];
 };
 function formatFamilyMatch(actual,wanted){
   actual=String(actual||'').trim(); wanted=String(wanted||'').trim();
   if(!wanted)return true;
   if(wanted==='IMAX')return /^IMAX/i.test(actual);
   if(wanted==='ScreenX')return /screenx/i.test(actual);
   if(wanted==='Dolby Atmos')return /dolby atmos/i.test(actual)||/atmos/i.test(actual);
   return actual.toLowerCase()===wanted.toLowerCase();
 }
 function rowHtml(t){
   const rows=Array.isArray(t._equipmentRows)?t._equipmentRows:window.strictTheaterFormatRows(t);
   const place=[t.prefecture,t.municipality,t.address].filter(Boolean).join(' ')||'所在地未確認';
   const screens=[...new Set(rows.map(x=>String(x.screen||'').trim()).filter(Boolean))];
   const source=rows.find(x=>x.source_url)?.source_url||'';
   const equipment=screens.length?screens.map(esc).join(' / '):'<span class="unknownCell">未確認</span>';
   const savingsChain=globalThis.CinelvaCinemaDiscounts?.chainForTheater(t.name)||'';
   const savingsLink=savingsChain?'<a href="theaters.html?discountChain='+encodeURIComponent(savingsChain)+'&amp;discountPrefecture='+encodeURIComponent(t.prefecture||'')+'&amp;discountTheater='+encodeURIComponent(t.name)+'#discounts">安く見る方法</a>':'';
   const links=savingsLink+(t.website?'<a target="_blank" rel="noopener noreferrer" href="'+esc(t.website)+'">公式</a>':'')+'<a target="_blank" rel="noopener noreferrer" href="'+scheduleUrl(t)+'">上映</a><a target="_blank" rel="noopener noreferrer" href="'+mapsUrl(t)+'">地図</a>';
   return '<tr><td><div class="theaterName">'+esc(t.name||'店舗未確認')+'</div></td><td class="areaCell">'+esc(place)+'</td><td>'+cellFormats(rows,'imax')+'</td><td>'+cellFormats(rows,'dolby')+'</td><td>'+cellFormats(rows,'motion')+'</td><td>'+cellFormats(rows,'screenx')+'</td><td class="equipmentCell">'+equipment+(source?'<br><a class="equipmentSource" target="_blank" rel="noopener noreferrer" href="'+esc(source)+'">公式設備情報</a>':'')+'</td><td><div class="tableLinks">'+links+'</div></td></tr>';
 }
 function renderTheaterTable(){
   const all=[...theaters,...osmTheaters],uniq=new Map();
   all.forEach(t=>{if(window.isGenericChainOnly(t))return;const k=normName(t.name)+'|'+String(t.prefecture||'')+'|'+String(t.municipality||'');if(k&&!uniq.has(k))uniq.set(k,t)});
   let directory=equipmentFilter?window.equipmentTheaters([...uniq.values()],equipmentFilter):[...uniq.values()];
   if(prefectureFilter)directory=directory.filter(t=>String(t.prefecture||'')===prefectureFilter);
   directoryCache=directory;
   const q=$("#q").value.trim().toLowerCase();
   if(q)directory=directory.filter(t=>[t.name,t.prefecture,t.municipality,t.address].filter(Boolean).join(' ').toLowerCase().includes(q));
   if(!q&&!equipmentFilter&&!prefectureFilter){$("#meta").textContent=directory.length+'館収録 · 名前・地域、または上映方式で探せます';$("#grid").innerHTML='<div class="empty">映画館名・住所・地域を入力するか、上映方式を選んでください。</div>';return}
   $("#meta").textContent=directory.length+'件表示'+(equipmentFilter?' · '+equipmentFilter:'')+(prefectureFilter?' · '+prefectureFilter:'');
   if(!directory.length){$("#grid").innerHTML='<div class="empty">条件に合う映画館がありません。</div>';return}
   $("#grid").innerHTML='<div class="tableHint">表は左右にスワイプできます</div><div class="theaterTableWrap"><table class="theaterTable"><thead><tr><th>映画館</th><th>エリア</th><th>IMAX</th><th>Dolby</th><th>4DX / MX4D</th><th>ScreenX</th><th>スクリーン設備</th><th>リンク</th></tr></thead><tbody>'+directory.slice(0,150).map(rowHtml).join('')+'</tbody></table></div>';
 }
 let equipmentFilter=selectedFormat||'';
 let prefectureFilter=new URLSearchParams(location.search).get('prefecture')||'';
 window.renderDirectory=renderTheaterTable;
 document.querySelectorAll('[data-format-filter]').forEach(b=>{
   b.replaceWith(b.cloneNode(true));
 });
 document.querySelectorAll('[data-format-filter]').forEach(b=>b.addEventListener('click',()=>{
   equipmentFilter=b.dataset.formatFilter||''; selectedFormat=equipmentFilter;
   document.querySelectorAll('[data-format-filter]').forEach(x=>x.classList.toggle('active',x===b));
   const p=new URLSearchParams(location.search);if(equipmentFilter)p.set('format',equipmentFilter);else p.delete('format');history.replaceState(null,'',location.pathname+(p.toString()?'?'+p:''));
   renderTheaterTable();
 }));
 const prefectureSelect=document.getElementById('prefectureFilter');
 if(prefectureSelect){
   prefectureSelect.value=prefectureFilter;
   prefectureSelect.addEventListener('change',()=>{
     prefectureFilter=prefectureSelect.value||'';
     const p=new URLSearchParams(location.search);if(prefectureFilter)p.set('prefecture',prefectureFilter);else p.delete('prefecture');history.replaceState(null,'',location.pathname+(p.toString()?'?'+p:''));
     renderTheaterTable();
   });
 }
 const input=$("#q"); if(input){const fresh=input.cloneNode(true);input.replaceWith(fresh);fresh.addEventListener('input',renderTheaterTable);}
 const timer=setInterval(()=>{if((theaters.length||osmTheaters.length)&&formatData&&Array.isArray(formatData.screens)){clearInterval(timer);renderTheaterTable();}},100);
 setTimeout(()=>clearInterval(timer),8000);
})();
</script>

<script src="js/cinelva-cinema-discounts-ui.js?v=20261027-prefecture"></script>
</body></html>
````

### `discover.html`

````text
<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>見る映画を探す | Cinelva</title><script src="js/cinelva-film-medium.js?v=20261029-films"></script><script src="js/theme.js?v=20261029-series-films"></script>
<style>
:root{--bg:#090909;--panel:#131313;--line:#292929;--text:#f4f2ed;--muted:#9398a1;--red:#e54848}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Yu Gothic",sans-serif}.wrap{width:100%;max-width:1080px;min-width:0;overflow-x:hidden;margin:auto;padding:0 16px}.top{position:sticky;top:0;z-index:20;background:#090909f2;border-bottom:1px solid var(--line);backdrop-filter:blur(14px)}.nav{height:62px;display:flex;align-items:center;gap:10px}.logo{height:30px}.search{margin-left:auto;display:flex;flex:1;max-width:370px;border:1px solid #333;border-radius:22px;overflow:hidden}.search input{min-width:0;flex:1;background:transparent;border:0;color:#fff;padding:10px 14px;outline:0}.search button{width:42px;border:0;background:transparent;color:#aaa}.back{color:#ddd;text-decoration:none;font-size:12px;font-weight:800}.hero{padding:27px 0 10px}.hero h1{font-size:29px;margin:0 0 7px}.hero p{margin:0;color:var(--muted);line-height:1.6;font-size:14px}.personMode{display:none;margin:16px 0 6px;border:1px solid #333;border-radius:13px;padding:14px;background:#101010}.personMode.show{display:block}.personModeKicker{font-size:9px;color:#777;letter-spacing:.14em}.personMode h2{margin:5px 0 3px;font-size:20px}.personMode p{margin:0;color:#999;font-size:11px;line-height:1.6}.personModeActions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}.personModeActions a{border:1px solid #383838;border-radius:999px;padding:7px 10px;color:#ddd;text-decoration:none;font-size:10px}.originCard{margin-top:10px;border-top:1px solid #292929;padding-top:10px}.originCard strong{display:block;font-size:9px;color:#777;letter-spacing:.08em}.originCard a{display:inline-block;margin-top:6px;color:#ddd;font-size:11px;text-decoration:none}.presets{display:flex;gap:8px;overflow:auto;scrollbar-width:none;padding:17px 0 5px}.presets::-webkit-scrollbar{display:none}.morePresets{padding-top:6px}.row{display:flex;gap:8px;flex-wrap:wrap;overflow:visible}.popularShelves{display:grid;gap:16px;margin:10px 0 20px}.presetShelf{margin:0}.presetShelfHead{display:flex;align-items:end;justify-content:space-between;gap:10px;margin:8px 0}.presetShelfHead h2{margin:0;font-size:17px}.presetShelfGrid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:9px;overflow:visible;scroll-snap-type:none;padding:2px 1px 9px}.presetShelfGrid::-webkit-scrollbar{display:none}.presetCard{width:100%;max-width:none;min-width:0;scroll-snap-align:start;padding:0;text-align:left;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:#111;color:inherit;cursor:pointer}.presetCardPoster{width:100%;aspect-ratio:2/3;background:#1c1c1c}.presetCardPoster img{display:block;width:100%;height:100%;object-fit:cover}.presetCardBody{padding:6px}.presetCardTitle{font-size:10px;font-weight:800;line-height:1.3}.presetCardMeta{font-size:8px;color:var(--muted);margin-top:4px;line-height:1.3}.providerChecks{display:flex;gap:7px;flex-wrap:wrap;margin-top:6px}.providerCheck{display:inline-flex;align-items:center;gap:6px;border:1px solid #333;border-radius:999px;padding:7px 9px;background:#161616;color:#ddd;font-size:10px;cursor:pointer}.providerCheck input{accent-color:#eee}.providerCheck:has(input:checked){background:#eee;color:#111;border-color:#eee}@media(max-width:650px){.presetCard{width:100%;max-width:none}}.preset,.chip{white-space:nowrap;word-break:keep-all;border:1px solid var(--line);background:#141414;color:#eee;border-radius:20px;padding:9px 13px;font-weight:750}.presetMore{border-style:dashed;color:#bbb}.specialLinks{display:flex;gap:8px;flex-wrap:wrap;padding:10px 0 2px}.specialLink{display:inline-flex;align-items:center;min-height:38px;border:1px solid #5a4a2d;background:#211b12;color:#ead9ad;border-radius:20px;padding:9px 13px;font-weight:800;font-size:13px;text-decoration:none;white-space:nowrap}.exploreTabs{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:16px 0}.exploreTab{border:1px solid #333;background:#111;color:#ddd;border-radius:8px;padding:11px 12px;font-weight:850;cursor:pointer}.exploreTab.active{background:#f1f1f1;color:#111;border-color:#f1f1f1}.explorePane[hidden]{display:none!important}.concierge{border:1px solid var(--line);border-radius:13px;background:#101010;padding:14px;margin-bottom:26px}.conciergeLead{color:#999;font-size:12px;line-height:1.6;margin-bottom:10px}.conciergeExamples{display:flex;gap:7px;overflow:auto;padding-bottom:8px}.conciergeExamples button{white-space:nowrap;border:1px solid #333;background:#151515;color:#ddd;border-radius:999px;padding:7px 10px;font-size:10px}.conciergeChat{display:grid;gap:8px;max-height:420px;overflow:auto;padding:10px;background:#141416;border:1px solid #24262a;border-radius:10px}.conciergeMsg{max-width:88%;padding:10px 11px;border-radius:10px;font-size:12px;line-height:1.55}.conciergeMsg.ai{background:#171717;border:1px solid #292929}.conciergeMsg.user{justify-self:end;background:#ececec;color:#111}.conciergeMovies{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.conciergeMovie{display:block;color:inherit;text-decoration:none;border:1px solid #292929;border-radius:8px;overflow:hidden}.conciergeMovie img{width:100%;aspect-ratio:2/3;object-fit:cover;background:#222}.conciergeMovie b{display:block;padding:7px;font-size:10px;line-height:1.35}.conciergeInput{display:flex;gap:7px;margin-top:9px}.conciergeInput input{min-width:0;flex:1;background:#171717;border:1px solid #333;border-radius:8px;color:#fff;padding:11px}.conciergeInput button{border:0;border-radius:8px;padding:0 15px;font-weight:850}@media(max-width:650px){.conciergeMovies{grid-template-columns:repeat(2,1fr)}}.conditionHint{font-size:10px;color:#777;margin:0 0 9px}.selects label{min-width:0}.selects select{white-space:normal}.preset.active,.chip.active{background:#eee;color:#111;border-color:#eee}.filters{border:1px solid var(--line);border-radius:13px;padding:14px;margin:14px 0 20px;background:#101010}.label{font-size:11px;color:var(--muted);font-weight:800;margin:13px 0 7px}.label:first-child{margin-top:0}.selects{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}label{font-size:11px;color:var(--muted)}.personBox{position:relative}.personInput{width:100%;margin-top:5px;background:#171717;color:#fff;border:1px solid #333;border-radius:8px;padding:10px}.suggest{position:absolute;z-index:10;left:0;right:0;background:#181818;border:1px solid #333;border-radius:8px;overflow:hidden}.suggest button{display:block;width:100%;padding:10px;border:0;border-bottom:1px solid #292929;background:#181818;color:#fff;text-align:left}.suggest small{display:block;color:#888;margin-top:3px}select{width:100%;margin-top:5px;background:#171717;color:#fff;border:1px solid #333;border-radius:8px;padding:10px}.apply{width:100%;margin-top:14px;border:0;border-radius:9px;padding:12px;background:var(--red);color:#fff;font-weight:900}.head{display:flex;align-items:end;justify-content:space-between;margin:20px 0 12px}.head h2{font-size:19px;margin:0}.status{font-size:12px;color:var(--muted)}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding-bottom:25px}.card{display:block;padding:0;text-align:left;border:1px solid var(--line);border-radius:9px;overflow:hidden;background:#111;color:inherit;cursor:pointer;min-width:0}.poster{width:100%;aspect-ratio:2/3;background:#1c1c1c;overflow:hidden}.poster img{width:100%;height:100%;object-fit:cover}.body{padding:8px;min-width:0}.title{font-size:13px;font-weight:800;line-height:1.35}.meta{font-size:11px;color:var(--muted);margin-top:5px}.more{display:block;margin:0 auto 40px;border:1px solid #444;background:#171717;color:#fff;border-radius:9px;padding:11px 28px;font-weight:800}.empty{grid-column:1/-1;color:var(--muted);padding:30px 0}.foot{text-align:center;color:#666;font-size:11px;padding:20px 0 40px}@media(max-width:650px){.nav{height:58px}.logo{height:27px}.back{display:none}.hero{padding-top:21px}.hero h1{font-size:25px}.selects{grid-template-columns:1fr 1fr}.grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.card .body{padding:6px}.card .title{font-size:10px}.card .meta{font-size:8px}}
.gTop{position:sticky;top:0;z-index:90;background:rgba(9,9,9,.97);backdrop-filter:blur(14px);border-bottom:1px solid #262626}.gNav{height:62px;display:flex;align-items:center;gap:12px}.gLogo{display:block;height:31px;width:auto;max-width:180px}.gSearchForm{margin-left:auto;display:flex;align-items:center;width:min(360px,42vw);height:36px;border:1px solid #333;border-radius:18px;background:#111;overflow:hidden}.gSearch{min-width:0;flex:1;height:100%;border:0;outline:0;background:transparent;color:#f2f2f2;padding:0 4px 0 13px}.gSearchBtn{width:38px;height:100%;border:0;background:transparent;color:#aaa;font-size:19px}.gMenuBtn{width:40px;height:40px;border:0;background:transparent;color:#f2f2f2;display:grid;place-items:center}.gMenuLines,.gMenuLines:before,.gMenuLines:after{display:block;width:19px;height:1px;background:currentColor;content:""}.gMenuLines{position:relative}.gMenuLines:before{position:absolute;top:-6px}.gMenuLines:after{position:absolute;top:6px}.gDrawerMask{position:fixed;inset:0;background:#0009;z-index:98;display:none}.gDrawerMask.show{display:block}.gDrawer{position:fixed;top:0;right:0;height:100dvh;width:min(320px,84vw);background:#111318;border-left:1px solid #292929;z-index:99;transform:translateX(100%);transition:.22s ease;padding:20px}.gDrawer.show{transform:translateX(0)}.gDrawerHead{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}.gDrawerClose{width:38px;height:38px;border:0;border-radius:50%;background:#1b1d22;color:#f2f2f2;font-size:22px}.gDrawer a{display:block;color:#f2f2f2;text-decoration:none}.gDrawer>a{font-size:17px;font-weight:750;padding:14px 4px;border-bottom:1px solid #292929}@media(max-width:600px){.gNav{height:58px;gap:8px}.gLogo{height:28px;max-width:150px}.gSearchForm{width:auto;flex:1;min-width:0;height:34px}.gSearchBtn{width:32px}.gMenuBtn{width:36px}}
/* split recommendation shelves + 3-column condition results */
#grid.grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:10px}
@media(max-width:650px){#grid.grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:6px}#grid .body{padding:6px}#grid .title{font-size:10px}#grid .meta{font-size:8px}}
.recommendShelfBlock{margin:10px 0 16px}.recommendShelfBlock .presetShelfHead{margin-bottom:7px}

/* recommendation rail hard lock */
.popularShelves,.popularShelves .presetShelf{min-width:0;max-width:100%;overflow:hidden}
.popularShelves .presetShelfGrid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:9px!important;overflow:visible!important;scroll-snap-type:none!important;touch-action:auto!important;padding:2px 1px 10px!important}
.popularShelves .presetCard{display:block!important;width:100%!important;min-width:0!important;max-width:none!important;flex:none!important}

 .cinelva-discover-review-wrap{min-width:0;display:flex;flex-direction:column;gap:3px}.cinelva-discover-review-wrap>.presetCard,.cinelva-discover-review-wrap>.card{width:100%;flex:1 1 auto}.cinelva-discover-review{min-width:0}.cinelva-discover-review .cinelva-rating-controls{width:100%!important;margin:0!important}\n</style>

<link rel="icon" href="assets/cinelva_original_colors_transparent.png?v=20261023-clean" type="image/png">
<link rel="apple-touch-icon" href="assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#0a0c0f">

<style id="cinemap-brand-v1">
/* Cinemap brandTagline: premium editorial identity */
.brand{
  color:#f4efe5!important;
  font-family:Georgia,"Times New Roman","Yu Mincho","Hiragino Mincho ProN",serif!important;
  font-size:22px!important;
  font-weight:500!important;
  letter-spacing:-.035em!important;
  line-height:.92!important;
  display:inline-flex!important;
  flex-direction:column!important;
  align-items:flex-start!important;
  justify-content:center!important;
  text-decoration:none!important;
  white-space:nowrap!important;
  min-width:max-content;
}
.brand::after{
  content:"EXPLORE CINEMA";
  display:block;
  margin-top:6px;
  padding-left:1px;
  color:#cdbfa9;
  font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Yu Gothic",Meiryo,sans-serif;
  font-size:5.8px;
  font-weight:650;
  line-height:1;
  letter-spacing:.28em;
}
.brandA:after{display:none!important}
.brandTagline{font-family:inherit}
@media(max-width:430px){
  .brand{font-size:20px!important}
  .brand::after{font-size:5.2px;letter-spacing:.22em;margin-top:5px}
}
</style>

<style id="cinemap-brand-image-v3">
/* Approved B brand is a fixed artwork asset. CSS only controls placement/size. */
.gBrand{display:inline-flex!important;align-items:center!important;justify-content:flex-start!important;flex:0 0 auto;min-width:0;text-decoration:none!important;line-height:0}
.gBrandImage{display:block;width:132px;height:auto;max-width:none}
.gNav{height:58px!important;gap:8px!important}
@media(max-width:430px){
  .gNav{height:56px!important;gap:8px!important}
  .gBrandImage{width:132px}
  .gSearchForm{height:33px!important}
}
@media(max-width:370px){.gBrandImage{width:118px}}
</style>
<style id="cinemap-person-profile-v2">
/* discover-three-column-results-v2 */
#grid.grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:10px!important;width:100%!important;max-width:100%!important;overflow:visible!important;padding-bottom:25px!important}
#grid .card{width:auto!important;min-width:0!important;max-width:none!important;flex:none!important}
.personProfile{display:none;margin:18px 0 10px;padding:16px;border:1px solid #343434;border-radius:14px;background:#101010}.personProfile.show{display:block}.personProfileHead{display:flex;align-items:flex-end;justify-content:space-between;gap:12px}.personProfileName{margin:0;font-size:25px;line-height:1.15}.personProfileRole{margin-top:5px;color:#8d929a;font-size:11px}.personRoleTabs,.personDecades{display:flex;gap:7px;overflow-x:auto;scrollbar-width:none}.personRoleTabs{margin-top:13px}.personDecades{margin-top:9px}.personRoleTabs::-webkit-scrollbar,.personDecades::-webkit-scrollbar{display:none}.personRoleTab,.personDecade{white-space:nowrap;border:1px solid #343434;background:#171717;color:#ddd;border-radius:999px;padding:7px 10px;font-size:10px;font-weight:800}.personRoleTab.active,.personDecade.active{background:#eee;color:#111;border-color:#eee}.personProfileSection{margin-top:18px}.personProfileSectionHead{display:flex;align-items:end;justify-content:space-between;gap:10px;margin-bottom:9px}.personProfileSectionHead h3{margin:0;font-size:16px}.personProfileSectionHead span{color:#777;font-size:9px}.personHighlightGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.personFeatureCard{display:block;border:1px solid #292929;border-radius:8px;background:#111;color:inherit;overflow:hidden;text-align:left;padding:0}.personFeatureCard .poster{aspect-ratio:2/3}.personFeatureCard .body{padding:6px}.personFeatureCard .title{font-size:10px}.personFeatureCard .meta{font-size:8px}.personProfileEmpty{color:#777;font-size:11px;padding:8px 0}
@media(max-width:650px){#grid.grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:6px!important}.personProfile{padding:13px}.personProfileName{font-size:22px}.personHighlightGrid{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}}
</style>
<style id="cinemap-person-explorer-v1">
.personExploreLink{appearance:none;font:inherit;cursor:pointer}
.personExploreIntro{margin:14px 0 12px;padding:15px;border:1px solid #343434;border-radius:13px;background:linear-gradient(180deg,#151515,#101010)}
.personExploreIntro h2{margin:0;font-size:18px}.personExploreIntro p{margin:6px 0 11px;color:#979797;font-size:11px;line-height:1.6}
.personExploreChoices{display:flex;flex-wrap:wrap;gap:8px}.personExploreChoice{display:inline-flex;align-items:center;min-height:44px;width:auto;border:1px solid #5a4a2d;border-radius:20px;background:#211b12;color:#ead9ad;padding:9px 13px;font-size:13px;font-weight:800;white-space:nowrap;cursor:pointer}.personExploreChoice small{display:none}
.resultTools{display:flex;justify-content:flex-end;margin:-4px 0 10px}.resultTools label{display:flex;align-items:center;gap:7px;color:#888;font-size:10px}.resultTools select{width:auto;min-width:154px;margin:0;padding:8px 28px 8px 9px}
.personBox.personFocus{outline:1px solid #777;outline-offset:6px;border-radius:8px}
@media(max-width:650px){.personExploreIntro{padding:13px}.resultTools{justify-content:stretch}.resultTools label{width:100%;justify-content:space-between}.resultTools select{min-width:0;flex:1}}
</style>
<style id="discover-special-links-equal-v1">
/* discover-special-links-equal-v1 */
.specialLinks{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important;align-items:stretch!important}
.specialLink{width:100%!important;min-height:44px!important;justify-content:center!important;text-align:center!important;padding:9px 10px!important;font-size:12px!important;line-height:1.25!important;white-space:nowrap!important}
@media(max-width:430px){.specialLinks{grid-template-columns:repeat(2,minmax(0,1fr))!important}.specialLink{min-height:44px!important;font-size:11.5px!important;padding:9px 7px!important}}
</style>
<style id="cinelva-wordmark">
.gBrand{gap:5px!important;line-height:1!important}
.gBrandImage{width:33px!important;height:33px!important;object-fit:contain!important;flex:none}
.gBrandWord{color:#f2dfbb;font:600 21px/1 Georgia,"Times New Roman",serif;letter-spacing:-.045em;white-space:nowrap}
@media(max-width:370px){.gBrandImage{width:29px!important;height:29px!important}.gBrandWord{font-size:18px}}
</style><link rel="stylesheet" href="assets/theme.css?v=20261031-mobile-feedback">
<style id="cinelva-discover-theme-fix">html[data-theme="light"] .top,body[data-theme="light"] .top{background:#ffffffed!important}html[data-theme="light"] .personFeatureCard,body[data-theme="light"] .personFeatureCard{background:#fff!important;color:#151515!important;border-color:#d6d6d6!important}html[data-theme="light"] .personTab.active,html[data-theme="light"] .personDecade.active{background:#222!important;color:#fff!important}html[data-theme="light"] .logo,body[data-theme="light"] .logo{background:transparent!important}html[data-theme="light"] .personProfile,body[data-theme="light"] .personProfile{color:#151515!important}</style><script src="js/cinelva-data-quality.js"></script>
<meta property="og:image" content="https://cinelva.app/assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<style id="discover-unified-shelf">.availabilityTabs{display:flex;gap:7px;margin:10px 0;flex-wrap:wrap}.availabilityTab{border:1px solid var(--line);border-radius:20px;padding:8px 15px;background:var(--panel);color:var(--text);font-weight:700}.availabilityTab.active{background:var(--text);color:var(--bg);border-color:var(--text)}.availabilityNote{font-size:12px;color:var(--muted);margin:0 0 12px}.presetShelfGrid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;overflow:visible!important;scroll-snap-type:none!important}.presetCard{flex-shrink:1!important;min-width:0!important;width:100%!important}html[data-theme="light"] .availabilityTab.active{background:#242521!important;color:#fff!important}</style><style id="cinelva-movie-row-alignment">
/* CINELVA shared movie-row alignment: equal columns, card heights and actions. */
.presetShelfGrid,#grid.grid,#grid.rankGrid,.rankGrid,.awardGrid{grid-template-columns:repeat(3,minmax(0,1fr))!important;align-items:stretch!important;grid-auto-flow:row!important;gap:9px!important}
.presetShelfGrid>.cinelva-discover-review-wrap,#grid>.cinelva-discover-review-wrap,#grid>.cinelva-rate-wrap,.rankGrid>.rankReviewWrap,.awardGrid>.awardCard{min-width:0!important;align-self:stretch!important;display:flex!important;flex-direction:column!important;height:100%!important}
.cinelva-discover-review-wrap>.presetCard,.cinelva-discover-review-wrap>.card,.cinelva-rate-wrap>.card,.rankReviewWrap>.rankCard{flex:1 1 auto!important;width:100%!important;min-width:0!important;max-width:none!important}
.presetShelfGrid .presetCardPoster,.cinelva-discover-review-wrap .poster,#grid .cinelva-rate-wrap .poster,.rankGrid .rankCard img,.awardGrid .awardPoster{width:100%!important;aspect-ratio:2/3!important;object-fit:cover!important;overflow:hidden!important}
.presetShelfGrid img,.cinelva-discover-review-wrap .poster img,#grid .cinelva-rate-wrap .poster img{display:block;width:100%;height:100%;object-fit:cover}
.cinelva-discover-review,.rankReviewWrap>[data-rank-review],.awardCard [data-rank-review]{margin-top:auto!important;width:100%!important;min-width:0!important;flex:0 0 auto!important}
.cinelva-rating-controls.cinelva-rating-controls-no-gauge{box-sizing:border-box!important;width:100%!important;min-width:0!important;margin:0!important}
.presetShelfGrid{display:grid!important;overflow:visible!important}.presetShelfGrid>.cinelva-discover-review-wrap>.presetCard{width:100%!important;max-width:none!important;flex:none!important}
</style><style id="discover-shelf-expand-controls">#theatricalShelfMore,#catalogShelfMore{display:block;margin:12px auto 3px;cursor:pointer}#theatricalShelfMore[hidden],#catalogShelfMore[hidden]{display:none!important}</style><style id="cinelva-keyword-shelves-horizontal">
/* Only keyword/preset recommendation results scroll horizontally; all other movie grids stay 3-column. */
#theatricalPopularGrid.presetShelfGrid,
#catalogPopularGrid.presetShelfGrid,
.popularShelves #theatricalPopularGrid.presetShelfGrid,
.popularShelves #catalogPopularGrid.presetShelfGrid{
 display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;
 overflow-x:auto!important;overflow-y:hidden!important;
 overscroll-behavior-x:contain;scroll-snap-type:x proximity!important;
 -webkit-overflow-scrolling:touch;touch-action:pan-x!important;
 gap:9px!important;max-width:100%;padding:2px 1px 12px!important;
}
#theatricalPopularGrid.presetShelfGrid>.cinelva-discover-review-wrap,
#catalogPopularGrid.presetShelfGrid>.cinelva-discover-review-wrap,
#theatricalPopularGrid.presetShelfGrid>.presetCard,
#catalogPopularGrid.presetShelfGrid>.presetCard{
 flex:0 0 clamp(118px,28vw,170px)!important;width:clamp(118px,28vw,170px)!important;
 min-width:0!important;max-width:none!important;scroll-snap-align:start;
}
#theatricalPopularGrid .cinelva-discover-review-wrap>.presetCard,
#catalogPopularGrid .cinelva-discover-review-wrap>.presetCard{width:100%!important}
</style><style id="cinelva-discover-more-inline">#theatricalShelfMore,#catalogShelfMore{flex:0 0 126px!important;align-self:stretch!important;min-height:185px;margin:0!important;display:flex!important;align-items:center;justify-content:center;white-space:nowrap;border:1px solid var(--line);border-radius:9px;background:#191919;color:#f5f5f5;font-size:13px;font-weight:700}#theatricalShelfMore[hidden],#catalogShelfMore[hidden]{display:none!important}</style><style id="cinelva-discover-equal-height-shelf-20261020">
/* The shelf is one horizontal row; each review sits on a common baseline. */
#theatricalPopularGrid.presetShelfGrid,#catalogPopularGrid.presetShelfGrid{align-items:stretch!important}
#theatricalPopularGrid>.cinelva-discover-review-wrap,#catalogPopularGrid>.cinelva-discover-review-wrap{align-self:stretch!important;height:auto!important;display:flex!important;flex-direction:column!important;gap:0!important}
#theatricalPopularGrid .presetCard,#catalogPopularGrid .presetCard{display:flex!important;flex-direction:column!important;flex:1 1 auto!important;min-height:0!important}
#theatricalPopularGrid .presetCardBody,#catalogPopularGrid .presetCardBody{display:flex!important;flex-direction:column!important;flex:1 1 auto!important}
#theatricalPopularGrid .presetCardTitle,#catalogPopularGrid .presetCardTitle{line-height:1.35!important;min-height:2.7em!important;display:-webkit-box!important;-webkit-box-orient:vertical!important;-webkit-line-clamp:2!important;line-clamp:2!important;overflow:hidden!important}
#theatricalPopularGrid .presetCardMeta,#catalogPopularGrid .presetCardMeta{margin-top:auto!important}
#theatricalPopularGrid .cinelva-discover-review,#catalogPopularGrid .cinelva-discover-review{flex:0 0 auto!important;min-height:48px!important}
#theatricalPopularGrid>#theatricalShelfMore,#catalogPopularGrid>#catalogShelfMore{display:flex!important;flex:0 0 126px!important;align-self:stretch!important;height:auto!important;min-height:0!important;margin:0!important;order:999!important;scroll-snap-align:end!important;white-space:normal!important;text-align:center!important;padding:12px!important}
#theatricalPopularGrid>#theatricalShelfMore[hidden],#catalogPopularGrid>#catalogShelfMore[hidden]{display:none!important}
#theatricalPopularGrid>#theatricalShelfMore:disabled,#catalogPopularGrid>#catalogShelfMore:disabled{opacity:.6!important;cursor:default!important}
#grid.grid{align-items:stretch!important}
#grid.grid>.cinelva-discover-review-wrap{display:flex!important;flex-direction:column!important;height:100%!important;min-width:0!important}
#grid.grid>.cinelva-discover-review-wrap>.card{flex:1 1 auto!important;display:flex!important;flex-direction:column!important}
#grid.grid .card .body{flex:1 1 auto!important;display:flex!important;flex-direction:column!important}
#grid.grid .card .title{line-height:1.35!important;min-height:2.7em!important;display:-webkit-box!important;-webkit-box-orient:vertical!important;-webkit-line-clamp:2!important;line-clamp:2!important;overflow:hidden!important}
#grid.grid .card .meta{margin-top:auto!important}
#grid.grid .cinelva-discover-review{min-height:48px!important;flex:0 0 auto!important}
</style><script src="js/cinelva-movie-identity.js?v=20261130-movie-info"></script>
<style id="cinelva-now-playing-style">
#nowPlaying{margin:20px 0 24px;padding:16px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line);min-width:0}
#nowPlaying .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
#nowPlaying h2{font-size:20px;margin:0 0 10px}#nowPlaying p,#nowPlaying time{font-size:12px;line-height:1.65;color:var(--text)}#nowPlaying a{color:inherit}#nowPlaying [data-now-controls]{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;margin:12px 0}#nowPlaying [hidden]{display:none!important}
#nowPlaying label{display:grid;gap:6px;font-size:12px;min-width:0}#nowPlaying input,#nowPlaying select{min-width:0;max-width:100%;width:100%;font:inherit;font-size:16px;padding:9px;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--text)}
#nowPlayingGrid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important}#nowPlayingGrid>.cinelva-discover-review-wrap{min-width:0;display:flex;flex-direction:column;gap:3px}#nowPlaying .presetCard{width:100%;max-width:none;display:block;text-decoration:none;flex:1;min-width:0;background:var(--panel)!important;color:var(--text)!important;border-color:var(--line)}#nowPlaying .presetCardTitle{overflow-wrap:anywhere}#nowPlaying .empty{grid-column:1/-1}
</style><style id="cinelva-discovery-mobile-containment">.wrap,.hero,.popularShelves,.presetShelf,.presetShelfGrid,.grid{width:100%;min-width:0;max-width:100%}.popularShelves{grid-template-columns:minmax(0,1fr)}.presets{width:100%;min-width:0;max-width:100%}</style></head><body><header class="gTop"><div class="wrap gNav"><a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><form class="gSearchForm" action="search.html"><input class="gSearch" name="search" type="search" placeholder="作品を検索" aria-label="作品を検索"><button class="gSearchBtn" aria-label="検索">⌕</button></form><button class="gMenuBtn" id="gMenuBtn" aria-label="メニュー"><span class="gMenuLines"></span></button></div></header><div class="gDrawerMask" id="gDrawerMask"></div><aside class="gDrawer" id="gDrawer">
 <div class="gDrawerHead"><a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><button class="gDrawerClose" id="gDrawerClose" aria-label="閉じる">×</button></div>
 <a href="index.html">カレンダー</a>
 <a href="discover.html">映画を探す</a>
 <a href="rankings.html">ランキング</a>
 <a href="theaters.html">映画館を探す</a>
 <a href="experience.html">上映方式</a>
 <a href="my-cinelva/">My Cinelva</a> <a href="my-best10.html">My Best 10</a>
 <a href="feedback.html">ご意見・ご要望</a>
</aside><main class="wrap"><section class="hero"><h1>見る映画を探す</h1><section id="nowPlaying" aria-labelledby="nowPlayingTitle">
<h2 id="nowPlayingTitle">上映中（全国）</h2>
<p class="sr-only" data-now-status role="status" aria-live="polite"></p>
<div data-now-controls hidden><label>作品名で絞り込む<input data-now-search type="search" placeholder="作品名" autocomplete="off"></label><label>並び順<select data-now-sort><option value="popular">人気順</option><option value="title">作品名順</option></select></label></div>
<div data-now-grid class="presetShelfGrid" id="nowPlayingGrid"></div><button data-now-more type="button" class="chip" hidden aria-expanded="false">すべて表示</button>
</section><div class="presets" aria-label="おすすめの切り口"><button class="preset active" data-p="rated">時代を超えた傑作</button><button class="preset" data-p="classic">映画史をたどる</button><button class="preset" data-p="history">史実をもとにした作品</button><button class="preset" data-p="recentbest">近年の傑作</button><button class="preset" data-p="short">90分の濃密な映画体験</button><button class="preset" data-p="nineties">90年代の傑作</button><button class="preset" data-p="twoThousands">2000年代の傑作</button></div><div class="specialLinks"><button class="specialLink personExploreLink" id="openPersonExplorer" type="button">監督・キャストから探す</button><a class="specialLink" href="rankings.html?axis=awards">受賞作から探す</a><a class="specialLink" href="rankings.html">ランキングから探す</a></div></section><section class="popularShelves"><section class="presetShelf"><div class="presetShelfHead"><h2 id="theatricalShelfTitle">劇場公開作品 · 高評価</h2><div class="status" id="theatricalPopularStatus"></div></div><div class="presetShelfGrid" id="theatricalPopularGrid"></div><button type="button" class="more" id="theatricalShelfMore" hidden>さらに開く ＋</button></section><section class="presetShelf"><div class="presetShelfHead"><h2 id="catalogShelfTitle">高評価の映画を探す</h2><div class="status" id="catalogPopularStatus">読み込み中…</div></div><div class="availabilityTabs" role="group" aria-label="配信状況"><button type="button" class="availabilityTab active" data-availability="all" aria-pressed="true">すべて</button><button type="button" class="availabilityTab" data-availability="available" aria-pressed="false">配信あり</button></div><p class="availabilityNote">配信ありは直近7日以内に配信先を確認した作品です。最新の提供状況は配信元でご確認ください。</p><div class="presetShelfGrid" id="catalogPopularGrid"></div><button type="button" class="more" id="catalogShelfMore" hidden>さらに開く ＋</button></section></section><section class="personExploreIntro" id="personExploreIntro"><h2>監督・キャストから探す</h2><p>好きな作り手や俳優を起点に、その人が関わった作品をまとめて辿れます。</p><div class="personExploreChoices"><button class="personExploreChoice" type="button" data-person-focus="director">監督から探す<small>監督名を検索してフィルモグラフィーを見る</small></button><button class="personExploreChoice" type="button" data-person-focus="cast">キャストから探す<small>俳優名を検索して出演作品を見る</small></button></div></section><div class="exploreTabs"><button class="exploreTab active" data-explore-mode="filter">条件から探す</button><button class="exploreTab" data-explore-mode="concierge">AIで探す</button></div><div id="filterMode" class="explorePane"><section class="personProfile" id="personProfile"><div class="personProfileHead"><div><h2 class="personProfileName" id="personProfileName"></h2><div class="personProfileRole" id="personProfileRole"></div></div></div><div class="personRoleTabs" id="personRoleTabs"><button class="personRoleTab" type="button" data-person-role="director">監督作品</button><button class="personRoleTab" type="button" data-person-role="cast">出演作品</button></div><div class="personDecades" id="personDecades"><button class="personDecade active" type="button" data-person-decade="">すべて</button><button class="personDecade" type="button" data-person-decade="2020">2020年代</button><button class="personDecade" type="button" data-person-decade="2010">2010年代</button><button class="personDecade" type="button" data-person-decade="2000">2000年代</button><button class="personDecade" type="button" data-person-decade="older">1999年以前</button></div></section><section class="personMode" id="personMode"><div class="personModeKicker">作り手の作品をたどる</div><h2 id="personModeTitle"></h2><p id="personModeText"></p><div class="personModeActions" id="personModeActions"></div></section><section class="filters"><div class="label">ジャンル</div><div class="row" id="genres"></div><div class="label">条件</div><div class="conditionHint">年代・評価・上映時間・製作国・サブスクなど、複数の条件を組み合わせて検索できます。</div><div class="selects"><label>年代<select id="era"><option value="">すべて</option><option value="2020">2020年代</option><option value="2010">2010年代</option><option value="2000">2000年代</option><option value="1990">1990年代</option><option value="1980">1980年代</option><option value="1970">1970年代</option><option value="1960">1960年代</option><option value="1950">1950年代</option><option value="1940">1940年代</option><option value="1930">1930年代</option><option value="1920">1920年代</option></select></label><label>最低評価<select id="rating"><option value="">指定なし</option><option value="7">7.0+</option><option value="7.5">7.5+</option><option value="8">8.0+</option></select></label><label>上映時間<select id="runtime"><option value="">指定なし</option><option value="100">100分以内</option><option value="130">130分以内</option><option value="160">160分以内</option></select></label><label>製作国<select id="country"><option value="">すべて</option><option value="JP">日本</option><option value="US">アメリカ</option><option value="GB">イギリス</option><option value="FR">フランス</option><option value="KR">韓国</option><option value="IT">イタリア</option><option value="ES">スペイン</option><option value="DE">ドイツ</option><option value="IN">インド</option></select></label><label style="grid-column:1/-1">サブスク <span style="color:#777">複数選択可</span><div class="providerChecks" id="providerChecks"><label class="providerCheck"><input type="checkbox" value="8">Netflix</label><label class="providerCheck"><input type="checkbox" value="9">Prime Video</label><label class="providerCheck"><input type="checkbox" value="337">Disney+</label><label class="providerCheck"><input type="checkbox" value="84">U-NEXT</label><label class="providerCheck"><input type="checkbox" value="15">Hulu</label><label class="providerCheck"><input type="checkbox" value="350">Apple TV+</label></div></label><label class="personBox" id="directorPersonBox">監督から探す<input class="personInput" id="director" placeholder="例：ノーラン"><div class="suggest" id="directorSuggest" hidden></div></label><label class="personBox" id="castPersonBox">キャストから探す<input class="personInput" id="cast" placeholder="例：ブラッド・ピット"><div class="suggest" id="castSuggest" hidden></div></label></div><button class="apply" id="apply">この条件で探す</button></section><section id="conditionResults" hidden><div class="head"><h2 id="heading">条件検索の結果</h2><div class="status" id="status"></div></div><div class="resultTools" id="personResultTools" hidden><label>並び替え<select id="personSort"><option value="popularity.desc">人気順</option><option value="vote_average.desc">評価が高い順</option><option value="primary_release_date.desc">制作年 新しい順</option><option value="primary_release_date.asc">制作年 古い順</option><option value="title.asc">タイトル順</option></select></label></div><div class="grid" id="grid"></div><button class="more" id="more" style="display:none">もっと見る</button></section></div><section id="conciergeMode" class="explorePane concierge" hidden><div class="conciergeLead">観たい条件を言葉で入力すると、AIが作品カタログ・評価・スタッフ・日本の配信情報を横断して候補をすぐ出します。</div><div class="conciergeExamples"><button>インターステラーが好き。似た映画を5本</button><button>130分以内で評価の高いSF</button><button>U-NEXTで見られる重厚な映画</button><button>90分前後で後味がいい映画</button><button>雨の日に観たい静かな映画</button><button>映像美が圧倒的なSF</button><button>実話ベースで重い作品</button><button>家族と観られる高評価作品</button><button>2000年代の隠れた名作</button><button>Prime Videoで観られる犯罪映画</button><button>2時間超でも退屈しない大作</button><button>映画史的に重要な作品</button></div><div id="conciergeChat" class="conciergeChat"><div class="conciergeMsg ai">観たい条件を入力してください。すぐに候補を探します。</div></div><div class="conciergeInput"><input id="conciergeQ" maxlength="500" placeholder="例：映像が綺麗なSFを5本"><button id="conciergeSend">送信</button></div><div class="conditionHint" style="margin-top:8px">Cinelva/TMDBの作品データに基づく無料検索です。</div></section></main><div class="foot">Cinelva</div><script src="js/cinelva-discovery-shelves.js"></script>
<script>
let discoveryAvailability={movies:{}};
const API="https://cinelva-api.vongole-bianco-7.workers.dev",genres=[["すべて",""],["ドラマ","18"],["コメディ","35"],["アクション","28"],["SF","878"],["スリラー","53"],["ホラー","27"],["恋愛","10749"],["アニメ","16"],["犯罪","80"],["ドキュメンタリー","99"],["ファンタジー","14"]];let genre=(()=>{const value=new URLSearchParams(location.search).get("genre")||"";return genres.some(([,id])=>id&&id===value)?value:""})(),preset="rated",page=1,totalPages=1,items=[],presetItems=[],theatricalPopular=[],streamingPopular=[],theatricalSource=[],streamingSource=[],catalogSource=[],catalogPopular=[],popularShelfExpanded={theatrical:false,streaming:false,catalog:false},availabilityFilter="all",directorId="",castId="",currentPersonId="",currentPersonName="",currentPersonKind="",personDecade="";const $=s=>document.querySelector(s),E=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function genreUI(){$("#genres").innerHTML=genres.map(x=>'<button class="chip '+(x[1]===genre?"active":"")+'" data-g="'+x[1]+'">'+x[0]+'</button>').join("");document.querySelectorAll("[data-g]").forEach(b=>b.onclick=()=>{genre=b.dataset.g;genreUI()})}
function build(){let p=new URLSearchParams({page:String(page)}),era=$("#era").value,r=$("#rating").value,rt=$("#runtime").value,sort=$("#personSort")?.value||"popularity.desc";if(genre)p.set("genre",genre);if(era){p.set("from",era);p.set("to",String(+era+9))}if(r)p.set("rating",r);if(rt)p.set("runtime",rt);let country=$("#country").value,providers=[...document.querySelectorAll("#providerChecks input:checked")].map(x=>x.value);if(country)p.set("country",country);if(providers.length)p.set("provider",providers.join("|"));if(directorId)p.set("crew",directorId);if(castId)p.set("cast",castId);if((directorId||castId)&&personDecade){if(personDecade==="older")p.set("to","1999");else{p.set("from",personDecade);p.set("to",String(+personDecade+9))}}p.set("sort",sort);return p}
function buildPreset(which){let p=new URLSearchParams({page:"1",sort:"popularity.desc"});if(which==="rated"){p.set("rating","7.5");p.set("votes","500");p.set("sort","vote_average.desc")}if(which==="short"){p.set("runtime","100");p.set("votes","100")}if(which==="classic"){p.set("to","1999");p.set("rating","7.5");p.set("votes","500");p.set("sort","vote_average.desc")}if(which==="new"){p.set("from","2024");p.set("sort","primary_release_date.desc")}return p}
function discoverDate(m){return String(CinelvaDiscoveryShelves.displayDate(m)||'')}
function discoverYear(m){const match=discoverDate(m).match(/^(\d{4})/);return match?match[1]:''}
function discoverTitle(m){const title=String(m.title||'');const year=discoverYear(m);return year?title.replace(new RegExp('\\s*[（(]'+year+'[）)]$'),''):title}
function discoverMeta(m){const date=discoverDate(m),dateLabel=date?(/^\d{4}-\d{2}-\d{2}$/.test(date)?'日本公開日 '+date.replaceAll('-','/'):'日本公開年 '+date+'年'):'日本公開日未確認',runtime=Number(m.runtime||m.runtime_minutes||m.duration||0),runtimeLabel=Number.isFinite(runtime)&&runtime>0?runtime+'分':'上映時間未確認';return [dateLabel,runtimeLabel].filter(Boolean).join(' · ')}
function popularCardHtml(m,kind){const id=m.tmdbId||m.id||"",title=discoverTitle(m),year=discoverMeta(m),score=Number(m.score||0),poster=m.poster||"";return '<button class="presetCard" data-popular-kind="'+kind+'" data-popular-id="'+E(id)+'" data-i="'+E(id)+'"><div class="presetCardPoster">'+(poster?'<img loading="lazy" src="'+E(poster)+'">':'')+'</div><div class="presetCardBody"><div class="presetCardTitle">'+E(title)+'</div><div class="presetCardMeta">'+E(year)+'</div></div></button>'}
function hasFreshStreaming(m){const info=discoveryAvailability.movies?.[String(m.tmdbId||m.id)];return !!(CinelvaDataQuality.availabilityIsFresh(info)&&[...(info.flatrate||info.services||[]),...(info.rent||[]),...(info.buy||[])].length)}
const discoverShelfExpanded={theatrical:false,catalog:false};
function shelfVisibleMovies(key,movies){return discoverShelfExpanded[key]?movies:movies.slice(0,10)}
function currentCatalogList(){return catalogPopular.filter(m=>availabilityFilter!=="available"||hasFreshStreaming(m))}
function bindPopularClicks(){document.querySelectorAll("[data-popular-id]").forEach(b=>b.onclick=()=>{const list=b.dataset.popularKind==="theatrical"?theatricalPopular:currentCatalogList(),m=list.find(x=>String(x.tmdbId||x.id)===b.dataset.popularId);location.href="search.html?"+new URLSearchParams({id:b.dataset.popularId,search:m?.title||""}).toString()})}
function renderPopularShelves(){
 const list=currentCatalogList();
 for(const [key,movies,kind,empty] of [["theatrical",theatricalPopular,"theatrical","公開時期の条件を満たす作品はありません。"],["catalog",list,"catalog","該当する作品がありません。"]]){
  const grid=$("#"+key+"PopularGrid");if(!grid)continue;
  const button=document.getElementById(key+'ShelfMore');
  grid.innerHTML=shelfVisibleMovies(key,movies).map(m=>popularCardHtml(m,kind)).join("")||'<div class="empty">'+empty+'</div>';
  const shown=shelfVisibleMovies(key,movies);
  grid.querySelectorAll(".presetCard[data-popular-id]").forEach(card=>{const movie=shown.find(m=>String(m.tmdbId||m.id)===card.dataset.popularId);window.CinelvaMovieIdentity?.hydrateCard(card.querySelector(".presetCardPoster"),movie)});
  if(button){
   const hasMore=movies.length>10;
   button.hidden=movies.length===0;
   button.disabled=!hasMore;
   button.textContent=!hasMore?'すべて表示中':discoverShelfExpanded[key]?'閉じる −':'さらに見る ＋';
   button.setAttribute('aria-expanded',String(discoverShelfExpanded[key]));
   button.onclick=()=>{
    const opening=!discoverShelfExpanded[key];
    discoverShelfExpanded[key]=opening;renderPopularShelves();
    if(opening){const next=document.getElementById(key+'PopularGrid');next?.querySelectorAll('.presetCard')[10]?.scrollIntoView({block:'nearest',inline:'start',behavior:'smooth'})}
    else grid.scrollTo({left:0,behavior:'smooth'});
   };
   grid.appendChild(button);
  }
 }
 $("#catalogPopularStatus").textContent=list.length+"作品";
 document.querySelectorAll("[data-availability]").forEach(b=>{const active=b.dataset.availability===availabilityFilter;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));b.onclick=()=>{availabilityFilter=b.dataset.availability;renderPopularShelves()}});
 bindPopularClicks();
}

function mountDiscoverReviews(){if(!window.CinelvaQuickRate)return;document.querySelectorAll('.presetCard[data-popular-id],#grid .card[data-id],.personFeatureCard[data-person-movie]').forEach(card=>{if(card.parentElement?.classList.contains('cinelva-discover-review-wrap'))return;const id=card.dataset.popularId||card.dataset.id||card.dataset.personMovie;const movie=[...theatricalPopular,...catalogPopular,...items].find(m=>String(m.tmdbId||m.id)===String(id));if(!movie)return;const wrap=document.createElement('div');wrap.className='cinelva-discover-review-wrap';card.before(wrap);wrap.append(card);const review=document.createElement('div');review.className='cinelva-discover-review';wrap.append(review);window.CinelvaQuickRate.mountInline(review,{...movie,id:movie.tmdbId||movie.id});});}
const discoverReviewObserver=new MutationObserver(()=>mountDiscoverReviews());window.addEventListener('DOMContentLoaded',()=>{const targets=['theatricalPopularGrid','catalogPopularGrid','grid'];targets.forEach(id=>{const el=document.getElementById(id);if(el)discoverReviewObserver.observe(el,{childList:true});});mountDiscoverReviews();});
function popularityValue(m){return Number(m.popularity||0)*1000+Number(m.votes||0)*10+Number(m.score||0)}
function dedupePopular(list){return CinelvaDataQuality.uniqueMovies(list)}
function isCurrentTheatrical(m){const raw=m.date||"";if(!raw)return false;const d=new Date(raw+"T00:00:00");if(Number.isNaN(d.getTime()))return false;const now=new Date(),start=new Date(now),end=new Date(now);start.setDate(start.getDate()-60);end.setDate(end.getDate()+21);return d>=start&&d<=end}
function hasAny(text,words){return words.some(x=>text.includes(x))}
function recMatch(m,axis){
 const score=Number(m.score||0),votes=Number(m.votes||0),runtime=Number(m.runtime||0),year=Number(m.year||0),now=new Date().getFullYear();
 const text=[m.title,m.originalTitle,m.overview,...(m.genres||[])].join(" ").toLowerCase();
 const genres=(m.genres||[]).join(" ").toLowerCase();
 if(!["short"].includes(axis)&&votes<50)return false;
 if(axis==="rated")return score>=7.2&&votes>=500;
 if(axis==="classic")return year>0&&year<=now-20&&score>=7.3&&votes>=500&&CinelvaDiscoveryShelves.confidenceScore(m)>=7;
 if(axis==="hidden")return score>=7.1&&votes>=200&&votes<=10000&&CinelvaDiscoveryShelves.confidenceScore(m)>=6.9;
 if(axis==="recentbest")return year>=now-7&&year<=now&&score>=7.3&&votes>=500&&CinelvaDiscoveryShelves.confidenceScore(m)>=7;
 if(axis==="history")return CinelvaDiscoveryShelves.isTrueStoryCandidate(m);
 if(axis==="short")return runtime>0&&runtime<=90&&score>=7&&votes>=200;
 if(axis==="long")return runtime>120&&score>=6.5;
 if(axis==="think")return score>=6.5&&(hasAny(genres,["謎","ミステリー","サイエンスフィクション","science fiction","スリラー","thriller"])||hasAny(text,["記憶","時間","タイム","意識","夢","真相","謎","ループ","世界","現実","正体"]));
 if(axis==="tension")return score>=6.3&&hasAny(genres,["スリラー","thriller","犯罪","crime","ホラー","horror","アクション","action"]);
 if(axis==="visual")return score>=6.7&&(hasAny(genres,["サイエンスフィクション","science fiction","ファンタジー","fantasy","アニメーション","animation","アドベンチャー","adventure"])||hasAny(text,["映像","宇宙","自然","海","美しい","壮大","世界"]));
 if(axis==="social")return score>=6.5&&(hasAny(genres,["ドラマ","documentary","ドキュメンタリー","履歴","history"])&&hasAny(text,["社会","政治","差別","戦争","事件","家族","格差","労働","権力","国家","報道","裁判"]));
 if(axis==="new")return year>=now-1;
 if(axis==="nineties")return year>=1990&&year<=1999&&score>=7&&votes>=100;
 if(axis==="twoThousands")return year>=2000&&year<=2009&&score>=7&&votes>=100;
 if(axis==="cry")return score>=6.7&&(hasAny(genres,["ドラマ","ロマンス","romance"])&&hasAny(text,["家族","愛","別れ","死","病","人生","友情","母","父","娘","息子","再会"]));
 if(axis==="laugh")return score>=6.5&&hasAny(genres,["コメディ","comedy"]);
 if(axis==="music")return score>=6.5&&(hasAny(genres,["音楽","music"])||hasAny(text,["音楽","バンド","歌","ライブ","ミュージシャン","ピアノ","ジャズ","ロック"]));
 if(axis==="crime")return score>=6.6&&hasAny(genres,["犯罪","crime","スリラー","thriller","謎","mystery"]);
 if(axis==="sf")return score>=7&&hasAny(genres,["サイエンスフィクション","science fiction","sf"]);
 if(axis==="horror")return score>=6.5&&hasAny(genres,["ホラー","horror"]);
 if(axis==="animation")return score>=7&&hasAny(genres,["アニメーション","animation","アニメ"]);
 if(axis==="easy")return runtime>0&&runtime<=110&&score>=6.5&&!hasAny(genres,["ホラー","horror","戦争","war"]);
 if(axis==="popular")return Number(m.popularity||0)>0||votes>=100;
 return true
}
function recSort(axis){return (a,b)=>{if(axis==="new")return String(b.date||"").localeCompare(String(a.date||""))||popularityValue(b)-popularityValue(a);if(["hidden","recentbest","classic"].includes(axis))return CinelvaDiscoveryShelves.discoveryRank(b,axis)-CinelvaDiscoveryShelves.discoveryRank(a,axis);if(axis==="popular"||axis==="short"||axis==="easy"||axis==="visual")return popularityValue(b)-popularityValue(a);return Number(b.score||0)-Number(a.score||0)||Number(b.votes||0)-Number(a.votes||0)||popularityValue(b)-popularityValue(a)}}
const CINELVA_RELIABLE_PRESETS=new Set(["rated","classic","history","recentbest","short","nineties","twoThousands"]);
function applyRecommendationAxis(axis){if(!CINELVA_RELIABLE_PRESETS.has(axis))axis="rated";const names={rated:"時代を超えた傑作",classic:"映画史をたどる",history:"史実をもとにした作品",recentbest:"近年の傑作",short:"90分の濃密な映画体験",nineties:"90年代の傑作",twoThousands:"2000年代の傑作"},label=names[axis]||"おすすめ";theatricalPopular=dedupePopular(theatricalSource.filter(isCurrentTheatrical).filter(m=>recMatch(m,axis))).sort(recSort(axis));streamingPopular=dedupePopular(streamingSource.concat(catalogSource).filter(m=>{const info=discoveryAvailability.movies?.[String(m.tmdbId||m.id)];return CinelvaDataQuality.availabilityIsFresh(info)&&[...(info.flatrate||info.services||[]),...(info.rent||[]),...(info.buy||[])].length>0;}).filter(m=>recMatch(m,axis))).sort(recSort(axis));catalogPopular=dedupePopular(catalogSource.concat(streamingSource).filter(m=>recMatch(m,axis))).sort(recSort(axis));$("#catalogShelfTitle").textContent="高評価の映画を探す · "+label;$("#catalogPopularStatus").textContent=catalogPopular.length?catalogPopular.length+"作品":"該当0件";$("#theatricalShelfTitle").textContent="劇場公開作品 · "+label;$("#theatricalPopularStatus").textContent=theatricalPopular.length?theatricalPopular.length+"作品":"該当0件（公開時期による絞り込み）";renderPopularShelves()}
async function localPopularFallback(){const [t,s]=await Promise.all([fetch("data/theatrical.json").then(r=>r.json()),fetch("data/streaming.json").then(r=>r.json())]);theatricalSource=dedupePopular((t.movies||[]).map(normalizeLocalMovie));streamingSource=dedupePopular((s.movies||[]).map(normalizeLocalMovie));await enrichDiscoverySources();applyRecommendationAxis(preset)}
async function loadHistoricalCatalog(){
 const searches=[
  {to:"1999",rating:"7.5",votes:"500",sort:"vote_average.desc"},
  {from:"2000",to:"2015",rating:"7.3",votes:"400",sort:"vote_average.desc"},
  {from:"2016",rating:"7.2",votes:"300",sort:"vote_average.desc"},
  {to:"2015",rating:"7",votes:"50",sort:"vote_average.desc"}
 ];
 const results=await Promise.allSettled(searches.map(async filters=>{
  const pages=await Promise.allSettled([1,2,3,4].map(async page=>{
   const params=new URLSearchParams({...filters,page:String(page)});
   const response=await fetch(API+"/api/discover?"+params,{cache:"no-store"});
   if(!response.ok)throw Error("catalog "+response.status);
   const data=await response.json();return (data.movies||data.results||[]).map(normalizeLocalMovie);
  }));
  return pages.flatMap(r=>r.status==="fulfilled"?r.value:[]);
 }));
 catalogSource=dedupePopular([...catalogSource,...results.flatMap(r=>r.status==="fulfilled"?r.value:[])]);
 applyRecommendationAxis(preset);
}
async function loadPopularShelves(){const catalogReady=loadHistoricalCatalog().catch(()=>{$("#catalogPopularStatus").textContent="作品データを取得できませんでした"});$("#theatricalPopularStatus").textContent="読み込み中…";try{const r=await fetch(API+"/api/calendar",{cache:"no-store"});if(!r.ok)throw 0;const d=await r.json(),all=d.movies||[];theatricalSource=dedupePopular(all.filter(m=>m.event==="theatrical"||m.service==="劇場公開").map(normalizeLocalMovie));streamingSource=dedupePopular(all.filter(m=>m.event==="streaming").map(normalizeLocalMovie));if(!theatricalSource.length&&!streamingSource.length)throw 0;await enrichDiscoverySources();applyRecommendationAxis(preset)}catch{try{await localPopularFallback()}catch{if($("#theatricalPopularStatus"))$("#theatricalPopularStatus").textContent="取得できませんでした";if($("#streamingPopularStatus"))$("#streamingPopularStatus").textContent="取得できませんでした"}};await catalogReady;}
async function enrichDiscoverySources(){try{discoveryAvailability=await fetch("data/availability.json").then(r=>r.ok?r.json():{movies:{}}).catch(()=>({movies:{}}));const r=await fetch("data/movies.json");if(!r.ok)return;const d=await r.json(),catalog=Array.isArray(d)?d:(d.movies||[]);const byId=new Map(catalog.map(m=>[String(m.tmdbId||m.tmdb_id||m.id||""),m]));const enrich=m=>{const c=byId.get(String(m.tmdbId||""));return c?{...m,overview:m.overview||c.overview||"",genres:m.genres?.length?m.genres:c.genres||[],score:m.score||c.score||0,votes:m.votes||c.votes||0,poster:m.poster||c.poster||null,date:m.date||c.date||"",release_date:m.release_date||c.release_date||"",year:m.year||c.year||0,runtime:m.runtime||c.runtime||0}:m};theatricalSource=theatricalSource.map(enrich);streamingSource=streamingSource.map(enrich);catalogSource=dedupePopular(catalogSource.concat(catalog.map(normalizeLocalMovie),theatricalSource,streamingSource).map(enrich));}catch{}}
function normalizeLocalMovie(m){const shared=window.CinelvaMovieIdentity;const canonical=shared?.ingest(m)||{};return {...m,...canonical,tmdbId:m.tmdbId||m.tmdb_id||m.id,title:m.title||m.name||m.original_title||"",originalTitle:m.original_title||"",overview:m.overview||"",genres:Array.isArray(m.genres)?m.genres:[],date:m.date||m.release_date||"",year:m.release_year||m.year||String(m.release_date||m.releaseDate||"").slice(0,4),score:m.score??m.vote_average??0,poster:shared?.posterFor(m)||m.poster||m.poster_url||(m.poster_path?"https://image.tmdb.org/t/p/w342"+m.poster_path:null),popularity:Number(m.popularity||0),votes:Number(m.votes||m.vote_count||0),runtime:Number(m.runtime||0)}}
const directorCreditsCache=new Map();
let discoveryLoadToken=0,discoveryLoading=false,currentCrewRole="director";
async function loadDirectorCredits(id){
 const key=String(id);
 if(!directorCreditsCache.has(key))directorCreditsCache.set(key,(async()=>{
  try{
   const response=await fetch(API+"/api/people?"+new URLSearchParams({id:key,role:"director"}),{cache:"no-store"});if(!response.ok)throw Error("director credits "+response.status);
   const data=await response.json();if(!Array.isArray(data.ids))throw Error("invalid director credits");return {ids:new Set(data.ids.map(String)),asOf:""};
  }catch(error){
   // A verified, same-origin snapshot also works while the backend release is delayed.
   const response=await fetch("data/directors-mobile.json");if(!response.ok)throw error;
   const data=await response.json(),director=data.directors?.[key];
   if(String(director?.id)!==key||director.source_url!=="https://www.themoviedb.org/person/"+key||director.coverage?.source!=="tmdb_director_movie_credits"||!Array.isArray(director.works))throw error;
   const ids=director.works.filter(work=>globalThis.CinelvaFilmMedium?.isFilmMedium(work)&&work.job==="Director"&&String(work.director_id)===key&&work.source==="tmdb"&&Number.isInteger(Number(work.id))&&Number(work.id)>0).map(work=>String(Number(work.id)));
   return {ids:new Set(ids),asOf:String(data.generated_at||"").slice(0,10)||"収録時点"};
  }
 })().catch(error=>{directorCreditsCache.delete(key);throw error}));
 return directorCreditsCache.get(key);
}
async function load(reset=true){
 if(!reset&&discoveryLoading)return;
 discoveryLoading=true;$("#more").disabled=true;$("#more").style.display="none";
 const token=++discoveryLoadToken,selectedDirector=currentCrewRole==="director"?directorId:"";
 if(reset){page=1;items=[];$("#grid").innerHTML='<div class="empty" role="status">作品を読み込み中…</div>'}
 const query=build();
 $("#status").textContent="読み込み中…";
 try{
  const credits=selectedDirector?await loadDirectorCredits(selectedDirector):null;
  const response=await fetch(API+"/api/discover?"+query,{cache:"no-store"});if(!response.ok)throw Error(response.status);
  const data=await response.json();if(token!==discoveryLoadToken)return;
  totalPages=data.total_pages||1;
  const movies=(data.movies||[]).filter(movie=>!credits||credits.ids.has(String(movie.tmdbId||movie.tmdb_id||movie.id)));
  items=items.concat(movies.map(normalizeLocalMovie));render();renderPersonProfile();
  $("#status").textContent=credits?items.length.toLocaleString()+"作品（監督作品"+(credits.asOf?"・"+credits.asOf+"収録":"")+"）":(data.total_results||items.length).toLocaleString()+"作品";
  $("#more").style.display=page<Math.min(totalPages,500)?"block":"none";
 }catch(error){if(token!==discoveryLoadToken)return;$("#status").textContent="取得できませんでした";$("#grid").innerHTML='<div class="empty">作品データを取得できませんでした。</div>';$("#more").style.display="none"}
 finally{if(token===discoveryLoadToken){discoveryLoading=false;$("#more").disabled=false;}}
}
function render(){$("#grid").innerHTML=items.map(m=>'<button class="card" data-id="'+m.tmdbId+'"><div class="poster">'+(m.poster?'<img loading="lazy" src="'+E(m.poster)+'">':'')+'</div><div class="body"><div class="title">'+E(discoverTitle(m))+'</div><div class="meta">'+E(discoverMeta(m))+'</div></div></button>').join("")||'<div class="empty">条件に合う作品がありません。</div>';document.querySelectorAll("#grid .card").forEach(b=>{const movie=items.find(x=>String(x.tmdbId)===b.dataset.id);window.CinelvaMovieIdentity?.hydrateCard(b.querySelector(".poster"),movie)});document.querySelectorAll("#grid .card").forEach(b=>b.onclick=()=>{const movie=items.find(x=>String(x.tmdbId)===b.dataset.id),p=new URLSearchParams({id:b.dataset.id,search:movie?.title||""});if(person){p.set("creator",personName||"");p.set("role",role||"");p.set("person",person||"")}location.href="search.html?"+p.toString()})}
function saveDiscoveryState(){
 try{history.replaceState({...history.state,cinelvaDiscovery:{url:location.href,items,page,totalPages,genre,preset,directorId,castId,currentPersonId,currentPersonName,currentPersonKind,personDecade,currentCrewRole,availabilityFilter,shelfExpanded:{...discoverShelfExpanded},providers:[...document.querySelectorAll('#providerChecks input:checked')].map(node=>({id:node.value,name:node.closest('label')?.textContent.trim()||node.value})),scrollY:window.scrollY,heading:$("#heading").textContent,status:$("#status").textContent,resultsVisible:!$("#conditionResults").hidden,controls:[...document.querySelectorAll('#filterMode input[id],#filterMode select[id]')].map(node=>({id:node.id,value:node.value,checked:node.checked}))}},'',location.href)}catch(_){}
}
let discoveryRestoreScroll=null;
function restoreDiscoveryScroll(){
 if(discoveryRestoreScroll===null)return;
 requestAnimationFrame(()=>requestAnimationFrame(()=>{if(discoveryRestoreScroll!==null){window.scrollTo(0,discoveryRestoreScroll);discoveryRestoreScroll=null}}));
}
function restoreDiscoveryProviders(providers){
 const container=document.getElementById('providerChecks');if(!container||!Array.isArray(providers))return;
 const selected=new Map(providers.filter(row=>/^[1-9]\d*$/.test(String(row.id))).map(row=>[String(row.id),row.name]));
 for(const input of container.querySelectorAll('input')){input.checked=selected.has(input.value);if(input.checked)selected.delete(input.value)}
 for(const [id,name] of selected){const label=document.createElement('label'),input=document.createElement('input'),text=document.createElement('span');label.className='providerCheck';input.type='checkbox';input.value=id;input.checked=true;text.textContent=String(name||id);label.append(input,text);container.append(label)}
}
function restoreDiscoveryState(){
 const saved=history.state?.cinelvaDiscovery;
 if(!saved||saved.url!==location.href||!Array.isArray(saved.items))return false;
 items=saved.items;page=Number(saved.page)||1;totalPages=Number(saved.totalPages)||1;
 genre=String(saved.genre||'');preset=String(saved.preset||'rated');directorId=String(saved.directorId||'');castId=String(saved.castId||'');currentPersonId=String(saved.currentPersonId||'');currentPersonName=String(saved.currentPersonName||'');currentPersonKind=String(saved.currentPersonKind||'');personDecade=String(saved.personDecade||'');currentCrewRole=String(saved.currentCrewRole||'director');
 availabilityFilter=saved.availabilityFilter==='available'?'available':'all';
 if(saved.shelfExpanded&&typeof discoverShelfExpanded!=='undefined')Object.assign(discoverShelfExpanded,{catalog:Boolean(saved.shelfExpanded.catalog),theatrical:Boolean(saved.shelfExpanded.theatrical)});
 restoreDiscoveryProviders(saved.providers);
 for(const field of saved.controls||[]){const node=document.getElementById(field.id);if(node){node.value=field.value;if(node.type==='checkbox'||node.type==='radio')node.checked=Boolean(field.checked)}}
 $("#conditionResults").hidden=!saved.resultsVisible;$("#personResultTools").hidden=!(directorId||castId);$("#heading").textContent=String(saved.heading||'条件検索の結果');$("#status").textContent=String(saved.status||'');
 genreUI();document.querySelectorAll('[data-p]').forEach(button=>button.classList.toggle('active',button.dataset.p===preset));render();renderPersonProfile();
 const more=document.getElementById('more');if(more)more.style.display=page<Math.min(totalPages,500)?'block':'none';
 discoveryRestoreScroll=Math.max(0,Number(saved.scrollY)||0);return true;
}
function focusPersonField(kind){const id=kind==="director"?"director":"cast",box=$("#"+(kind==="director"?"directorPersonBox":"castPersonBox")),input=$("#"+id);document.querySelectorAll(".personBox.personFocus").forEach(x=>x.classList.remove("personFocus"));box?.classList.add("personFocus");input?.focus();input?.scrollIntoView({behavior:"smooth",block:"center"});setTimeout(()=>box?.classList.remove("personFocus"),1400)}
function personCardHtml(m){return '<button class="personFeatureCard" data-person-movie="'+E(m.tmdbId||m.id||"")+'"><div class="poster">'+(m.poster?'<img loading="lazy" src="'+E(m.poster)+'">':'')+'</div><div class="body"><div class="title">'+E(discoverTitle(m))+'</div><div class="meta">'+E(discoverMeta(m))+' · ★ '+Number(m.score||0).toFixed(1)+'</div></div></button>'}
function renderPersonProfile(){const profile=$("#personProfile");if(!profile)return;const active=!!(currentPersonId&&(directorId||castId));profile.classList.toggle("show",active);if(!active)return;$("#personProfileName").textContent=currentPersonName||"人物";$("#personProfileRole").textContent=currentPersonKind==="director"?"監督作品を探索中":"出演作品を探索中";document.querySelectorAll("[data-person-role]").forEach(b=>b.classList.toggle("active",b.dataset.personRole===currentPersonKind));document.querySelectorAll("[data-person-decade]").forEach(b=>b.classList.toggle("active",b.dataset.personDecade===personDecade));}
function setPersonRole(kind){if(!currentPersonId)return;currentCrewRole=kind;currentPersonKind=kind;if(kind==="director"){directorId=currentPersonId;castId=""}else{castId=currentPersonId;directorId=""}$("#heading").textContent=currentPersonName+(kind==="director"?"の監督作品":"の出演作品");load(true)}
function runPersonExplore(kind,id,name){currentCrewRole=kind;currentPersonId=id;currentPersonName=name;currentPersonKind=kind;personDecade="";if(kind==="director"){directorId=id;castId="";$("#cast").value=""}else{castId=id;directorId="";$("#director").value=""}$("#conditionResults").hidden=false;$("#personResultTools").hidden=false;$("#heading").textContent=name+(kind==="director"?"の監督作品":"の出演作品");renderPersonProfile();load(true);$("#conditionResults").scrollIntoView({behavior:"smooth",block:"start"})}
async function people(inputId,boxId,kind){const el=$("#"+inputId),box=$("#"+boxId);let timer;el.oninput=()=>{if(kind==="director")directorId="";else castId="";clearTimeout(timer);const q=el.value.trim();if(q.length<2){box.hidden=true;return}timer=setTimeout(async()=>{try{const d=await (await fetch(API+"/api/people?q="+encodeURIComponent(q))).json();box.innerHTML=(d.people||[]).map(x=>'<button data-id="'+x.id+'" data-name="'+E(x.name)+'">'+E(x.name)+'<small>'+E(x.department||"")+(x.known_for?.length?" · "+E(x.known_for.join(" / ")):"")+'</small></button>').join("");box.hidden=!box.innerHTML;box.querySelectorAll("button").forEach(b=>b.onclick=()=>{el.value=b.dataset.name;box.hidden=true;runPersonExplore(kind,b.dataset.id,b.dataset.name)})}catch{box.hidden=true}},250)}}people("director","directorSuggest","director");people("cast","castSuggest","cast");const qp=new URLSearchParams(location.search),person=qp.get("person"),role=qp.get("role"),personName=qp.get("name"),fromId=qp.get("fromId"),fromTitle=qp.get("from");if(person){currentCrewRole=role==="監督"?"director":["脚本","撮影","音楽","編集"].includes(role)?"crew":"cast";currentPersonId=person;currentPersonName=personName||"人物";currentPersonKind=(role==="監督"||role==="脚本"||role==="撮影"||role==="音楽"||role==="編集")?"director":"cast";if(role==="監督"||role==="脚本"||role==="撮影"||role==="音楽"||role==="編集"){directorId=person;$("#director").value=personName||""}else{castId=person;$("#cast").value=personName||""}const pm=$("#personMode"),label=role||"作り手",roleText={監督:"演出と作品全体の統括",脚本:"物語・台詞・構成",撮影:"画面・光・カメラ設計",音楽:"劇伴・音楽設計",編集:"時間・リズム・構成",出演:"演技・人物表現"}[label]||"この人物が関わった作品";pm.classList.add("show");$("#personModeTitle").textContent=(personName||"人物")+" · "+label;$("#personModeText").textContent=roleText+"という視点で、この人物のフィルモグラフィーを辿ります。";$("#personModeActions").innerHTML='<a href="discover.html">通常の映画探索へ戻る</a>'+(fromId?'<a href="critic.html?id='+encodeURIComponent(fromId)+'&search='+encodeURIComponent(fromTitle||'')+'">元の作品の批評へ戻る</a>':'');if(fromId||fromTitle){const origin=document.createElement("div");origin.className="originCard";origin.innerHTML='<strong>この作り手を辿った元の作品</strong>'+(fromId?'<a href="search.html?id='+encodeURIComponent(fromId)+'">'+E(fromTitle||"作品詳細へ戻る")+'</a>':E(fromTitle||""));pm.appendChild(origin)};$("#heading").textContent=(personName||"人物")+"の作品";$("#conditionResults").hidden=false;$("#personResultTools").hidden=false;}genreUI();document.querySelectorAll("[data-p]").forEach(b=>b.onclick=()=>{if(!CINELVA_RELIABLE_PRESETS.has(b.dataset.p))return;preset=b.dataset.p;document.querySelectorAll("[data-p]").forEach(x=>x.classList.toggle("active",x===b));applyRecommendationAxis(preset)});const moreToggle=$("#presetMoreToggle"),morePresets=$("#morePresets");if(moreToggle&&morePresets)moreToggle.onclick=()=>{const opening=morePresets.hidden;morePresets.hidden=!opening;moreToggle.textContent=opening?"閉じる −":"もっと見る ＋"};$("#apply").onclick=()=>{$("#conditionResults").hidden=false;$("#personResultTools").hidden=!(directorId||castId);$("#heading").textContent=directorId?($("#director").value+"の監督作品"):castId?($("#cast").value+"の出演作品"):"条件検索の結果";load(true)};$("#more").onclick=()=>{if(discoveryLoading)return;page++;load(false)};
function setExploreMode(mode){const concierge=mode==="concierge";$("#filterMode").hidden=concierge;$("#conciergeMode").hidden=!concierge;document.querySelectorAll("[data-explore-mode]").forEach(b=>b.classList.toggle("active",b.dataset.exploreMode===mode));const u=new URL(location.href);if(concierge)u.searchParams.set("mode","concierge");else u.searchParams.delete("mode");history.replaceState(history.state,"",u)}
document.querySelectorAll("[data-explore-mode]").forEach(b=>b.onclick=()=>setExploreMode(b.dataset.exploreMode));document.querySelectorAll("[data-person-focus]").forEach(b=>b.onclick=()=>{setExploreMode("filter");focusPersonField(b.dataset.personFocus)});const openPersonExplorer=$("#openPersonExplorer");if(openPersonExplorer)openPersonExplorer.onclick=()=>{setExploreMode("filter");$("#personExploreIntro")?.scrollIntoView({behavior:"smooth",block:"center"})};const personSort=$("#personSort");if(personSort)personSort.onchange=()=>{if(!$("#conditionResults").hidden&&items.length)load(true)};document.querySelectorAll("[data-person-role]").forEach(b=>b.onclick=()=>setPersonRole(b.dataset.personRole));document.querySelectorAll("[data-person-decade]").forEach(b=>b.onclick=()=>{if(!currentPersonId)return;personDecade=b.dataset.personDecade;load(true)});
const cq=$("#conciergeQ"),cs=$("#conciergeSend"),cc=$("#conciergeChat");function cmsg(text,kind){const d=document.createElement("div");d.className="conciergeMsg "+kind;d.textContent=text;cc.appendChild(d);cc.scrollTop=cc.scrollHeight;return d}
async function askConcierge(v){v=v.trim();if(!v||cs.disabled)return;cq.value="";cmsg(v,"user");cs.disabled=true;const wait=cmsg("作品データを調べています…","ai");try{
 const directorIntent=/ノーラン(?:監督|の|映画|作品)?|クリストファー[・･\s]*ノーラン|christopher\s*nolan/i.test(v)?{id:"525",name:"クリストファー・ノーラン"}:(()=>{const match=v.match(/([^\s、。]{2,28})監督(?:の|作品|映画)?/);return match?{query:match[1].replace(/^(映画|作品|おすすめ|好きな)/,'')}:null})();
 if(directorIntent){
  let person=directorIntent;
  if(!person.id){
   const response=await fetch(API+"/api/people?q="+encodeURIComponent(person.query),{cache:"no-store"});
   if(!response.ok)throw Error("監督の照合に失敗しました");
   const matches=(await response.json()).people||[];
   const query=String(person.query).normalize('NFKC').toLowerCase();
   const exact=matches.filter(x=>String(x.name||'').normalize('NFKC').toLowerCase().includes(query));
   if(exact.length!==1){wait.textContent="監督名を一意に確認できません。条件検索の「監督から探す」で候補を指定してください。";return}
   person={id:String(exact[0].id),name:exact[0].name};
  }
  wait.textContent=person.name+"の監督クレジットを照合し、監督作品だけを表示します。";
  setExploreMode("filter");$("#director").value=person.name;runPersonExplore("director",person.id,person.name);
  return;
 }
 const r=await fetch(API+"/api/agent",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:v})}),d=await r.json();wait.textContent=r.ok?d.answer:(r.status===503?"映画データAPIが現在利用できません。":"現在回答できません。");if(r.ok&&d.movies?.length){const box=document.createElement("div");box.className="conciergeMovies";d.movies.forEach(m=>{const a=document.createElement("a");a.className="conciergeMovie";a.href="search.html?"+new URLSearchParams({id:String(m.tmdbId||m.id||""),search:m.title||""}).toString();if(m.poster){const im=document.createElement("img");im.src=m.poster;im.loading="lazy";a.appendChild(im)}const b=document.createElement("b");b.textContent=m.title+(m.year?" ("+m.year+")":"");a.appendChild(b);box.appendChild(a)});cc.appendChild(box);box.querySelectorAll('.conciergeMovie').forEach((a,i)=>{const m=d.movies[i];window.CinelvaMovieIdentity?.hydrateCard(a,m);const wrap=document.createElement('div');wrap.className='cinelva-discover-review-wrap';a.before(wrap);wrap.append(a);const review=document.createElement('div');wrap.append(review);window.CinelvaQuickRate?.mountInline(review,{...m,tmdbId:m.tmdbId||m.id});});cc.scrollTop=cc.scrollHeight}}catch{wait.textContent="通信に失敗しました。"}finally{cs.disabled=false;cq.focus()}}
cs.onclick=()=>askConcierge(cq.value);cq.addEventListener("keydown",e=>{if(e.key==="Enter")askConcierge(cq.value)});document.querySelectorAll(".conciergeExamples button").forEach(b=>b.onclick=()=>askConcierge(b.textContent));
setExploreMode(new URLSearchParams(location.search).get("mode")==="concierge"?"concierge":"filter");const discoveryShelvesReady=loadPopularShelves();const linkedGenre=genre;if(linkedGenre){$("#conditionResults").hidden=false;load(true)}else if(!restoreDiscoveryState()&&person){$("#conditionResults").hidden=false;load(true)}
document.addEventListener("click",event=>{if(event.target.closest('a[href*="search.html"],#grid .card,.presetCard[data-popular-id],[data-person-movie]'))saveDiscoveryState();},true);
discoveryShelvesReady.then(restoreDiscoveryScroll,restoreDiscoveryScroll);
for(const type of ['pointerdown','touchstart','wheel','keydown'])window.addEventListener(type,()=>{discoveryRestoreScroll=null},{passive:true});
</script><script>(()=>{const b=document.getElementById("gMenuBtn"),d=document.getElementById("gDrawer"),m=document.getElementById("gDrawerMask"),x=document.getElementById("gDrawerClose");if(!b||!d||!m)return;const o=()=>{d.classList.add("show");m.classList.add("show")},c=()=>{d.classList.remove("show");m.classList.remove("show")};b.onclick=o;m.onclick=c;if(x)x.onclick=c})();</script><script src="js/movie-grid-sort.js?v=20261024-concrete-sort" defer></script><script src="js/cinelva-official-offers.js?v=20261018-123"></script><script src="js/cinelva-library-records.js"></script><script src="js/cinelva-quick-rate.js?v=20261031-mobile-feedback"></script><script src="js/cinelva-now-playing.js?v=20261024-now-playing" defer></script><script src="js/cinelva-watch-providers.js?v=20261026-japan-providers"></script><script>CinelvaWatchProviders.mount({container:document.getElementById("providerChecks"),api:API});</script></body></html>
````

### `events.html`

````text
<!doctype html>
<html lang="ja"><head><link rel="stylesheet" href="assets/theme.css"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>イベント | Cinelva</title><meta name="description" content="東京・神奈川の野外映画祭・屋外上映をカレンダーで探す"><link rel="icon" href="assets/cinelva_original_colors_transparent.png?v=20261023-clean" type="image/png"><script src="js/theme.js"></script>
<style>
:root{color-scheme:dark;--bg:#0a0a0a;--panel:#121212;--line:#292929;--fg:#f2f2f2;--muted:#aaa;--red:#ef3f3f}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.55 -apple-system,BlinkMacSystemFont,"Hiragino Sans","Yu Gothic",sans-serif}a{color:inherit}button,select{font:inherit}.wrap{max-width:1180px;margin:auto;padding:0 18px}header{border-bottom:1px solid var(--line)}.nav{min-height:56px;display:flex;align-items:center;justify-content:space-between}.brand{display:flex;align-items:center;gap:7px;font-size:21px;font-weight:850;text-decoration:none;letter-spacing:-.04em}.nav a:last-child{color:var(--muted);text-decoration:none}h1{font-size:28px;margin:23px 0 2px}p.lead{color:var(--muted);margin:0 0 18px}.tabs{display:flex;gap:22px;border-bottom:1px solid var(--line);overflow-x:auto;white-space:nowrap}.tabs a{padding:12px 0;color:var(--muted);text-decoration:none;font-weight:650}.tabs a.active{color:#fff;border-bottom:2px solid var(--red)}.filters{display:flex;gap:8px;margin:20px 0 12px;flex-wrap:wrap}.filters button{border:1px solid #383838;background:#171717;color:#ddd;border-radius:7px;padding:8px 13px;cursor:pointer}.filters button.active{border-color:var(--red);color:#fff;background:#302022}.layout{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(270px,1fr);gap:20px}.panel{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:15px}.calhead{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}.calhead button{background:#242424;border:0;color:#fff;border-radius:6px;padding:7px 13px;cursor:pointer}.week,.days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.week span{text-align:center;color:#999;font-size:11px}.days{margin-top:6px}.day{min-height:90px;background:#191919;border:1px solid #303030;border-radius:6px;padding:5px;overflow:hidden}.day.other{opacity:.3}.day.today{border-color:var(--red)}.num{font-size:11px;color:#ccc}.pill{display:block;width:100%;margin-top:4px;padding:4px;border:0;border-radius:4px;background:#554126;color:#fff;font-size:10px;text-align:left;line-height:1.3;cursor:pointer;overflow-wrap:anywhere}.list h2{font-size:17px;margin:0 0 10px}.item{padding:13px 0;border-top:1px solid #303030}.item:first-of-type{border-top:0}.date{font-size:11px;color:#d7b17a}.item h3{font-size:14px;margin:4px 0}.detail{color:var(--muted);font-size:12px;margin:3px 0}.item a{display:inline-block;margin-top:6px;font-size:12px;color:#d6b47e}.notice{font-size:12px;color:#999;margin:16px 0 30px}.empty{color:#aaa;font-size:13px;padding:15px 0}@media(max-width:720px){.wrap{padding:0 13px}h1{font-size:22px}.tabs{gap:17px}.layout{grid-template-columns:1fr}.panel{padding:9px}.day{min-height:65px;padding:3px}.pill{font-size:9px;padding:3px}.filters{margin-top:14px}}
.calendarRange{display:grid;grid-auto-rows:minmax(26px,auto);min-width:0;overflow:hidden;grid-template-columns:repeat(7,minmax(0,1fr));position:relative;gap:4px;margin-bottom:5px}.rangeDay{grid-row:1;min-width:0;min-height:32px;background:#1b1b1b;border:1px solid #333;border-radius:4px;font-size:11px;padding:3px;color:#aaa}.rangeBar{z-index:1;min-width:0;min-height:26px;border:1px solid #9c7540;background:#493720;border-radius:5px;padding:4px 7px;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-decoration:none;color:#fff}.rangeBar:hover{background:#634729}.filmCards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:10px}.filmCard{display:block;text-decoration:none;background:#1a1a1a;border:1px solid #333;border-radius:9px;overflow:hidden}.filmPoster{width:100%;aspect-ratio:2/3;object-fit:cover;background:#282828;display:block}.filmPlaceholder{aspect-ratio:2/3;display:grid;place-items:center;color:#ddd;font-size:12px}html[data-theme="light"] .filmPlaceholder{color:#333}.filmCardBody{padding:8px}.filmTitle{font-size:12px;font-weight:700;line-height:1.4}.filmMeta{font-size:10px;color:#aaa;margin-top:4px}.eventGroup{border-top:1px solid #333;padding:14px 0}.eventGroup:first-child{border-top:0}.eventGroup h3{font-size:15px;margin:3px 0}.eventGroup .date{font-size:12px}.eventGroup a.source{color:#d6b47e;font-size:12px}.filmCards .filmCard:hover{border-color:#b7834e}@media(max-width:720px){.filmCards{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.rangeBar{font-size:10px;padding:3px}.rangeDay{min-height:27px}}
</style><style id="cinelva-movie-row-alignment">
/* Cinelva shared movie-row alignment: equal columns, card heights and actions. */
.presetShelfGrid,#grid.grid,#grid.rankGrid,.rankGrid,.awardGrid{grid-template-columns:repeat(3,minmax(0,1fr))!important;align-items:stretch!important;grid-auto-flow:row!important;gap:9px!important}
.presetShelfGrid>.cinelva-discover-review-wrap,#grid>.cinelva-discover-review-wrap,#grid>.cinelva-rate-wrap,.rankGrid>.rankReviewWrap,.awardGrid>.awardCard{min-width:0!important;align-self:stretch!important;display:flex!important;flex-direction:column!important;height:100%!important}
.cinelva-discover-review-wrap>.presetCard,.cinelva-discover-review-wrap>.card,.cinelva-rate-wrap>.card,.rankReviewWrap>.rankCard{flex:1 1 auto!important;width:100%!important;min-width:0!important;max-width:none!important}
.presetShelfGrid .presetCardPoster,.cinelva-discover-review-wrap .poster,#grid .cinelva-rate-wrap .poster,.rankGrid .rankCard img,.awardGrid .awardPoster{width:100%!important;aspect-ratio:2/3!important;object-fit:cover!important;overflow:hidden!important}
.presetShelfGrid img,.cinelva-discover-review-wrap .poster img,#grid .cinelva-rate-wrap .poster img{display:block;width:100%;height:100%;object-fit:cover}
.cinelva-discover-review,.rankReviewWrap>[data-rank-review],.awardCard [data-rank-review]{margin-top:auto!important;width:100%!important;min-width:0!important;flex:0 0 auto!important}
.cinelva-rating-controls.cinelva-rating-controls-no-gauge{box-sizing:border-box!important;width:100%!important;min-width:0!important;margin:0!important}
</style><style id="outdoor-review-alignment">.filmCards>.outdoorFilmWrap{display:flex;flex-direction:column;min-width:0;height:100%}.outdoorFilmWrap>.filmCard{flex:1 1 auto;min-width:0}.outdoorFilmReview{margin-top:auto;min-height:42px;min-width:0}.outdoorFilmReview:empty{min-height:0}.outdoorFilmWrap .filmPoster,.outdoorFilmWrap .filmPlaceholder{width:100%;aspect-ratio:2/3;object-fit:cover}.outdoorFilmWrap .filmMeta{font-weight:600;line-height:1.5}</style><script src="js/cinelva-movie-identity.js?v=20261130-movie-info"></script><link rel="apple-touch-icon" href="assets/cinelva_original_colors_transparent.png?v=20261023-clean"><link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="#0a0c0f"><meta property="og:image" content="https://cinelva.app/assets/cinelva_original_colors_transparent.png?v=20261023-clean"></head><body><header><div class="wrap nav"><a class="brand" href="index.html" aria-label="Cinelva"><img src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt="" style="width:32px;height:32px;object-fit:contain"><span>Cinelva</span></a><a href="index.html">映画カレンダーに戻る ↗</a></div></header><main class="wrap"><h1>映画カレンダー</h1><p class="lead">東京・神奈川の野外映画祭・屋外上映イベント</p><nav class="tabs" aria-label="カレンダーの種類"><a href="index.html" >劇場公開</a><a href="index.html">配信公開</a><a href="index.html">テレビ放映</a><a href="index.html">映画祭</a><a class="active" href="events.html" aria-current="page">イベント</a></nav><div class="filters" id="filters"><button class="active" data-area="all">すべて</button><button data-area="東京">東京</button><button data-area="神奈川">神奈川</button></div><div class="layout"><section class="panel"><div class="calhead"><button id="prev" aria-label="前の月">‹</button><strong id="month"></strong><button id="next" aria-label="次の月">›</button></div><div class="week"><span>月</span><span>火</span><span>水</span><span>木</span><span>金</span><span>土</span><span>日</span></div><div class="days" id="days"></div></section><section class="panel list"><h2>上映イベント</h2><div id="events"></div></section></div><p class="notice">掲載情報は公式発表をもとにした一部のイベントです。開催変更・中止、上映時間、予約の要否は必ず主催者の公式ページでご確認ください。未確認のイベントや上映作品は掲載しません。</p></main><script>
let events=[];const outdoorMovieByTitle=new Map();const TMDB_POSTER_CACHE_KEY="cinelva.events.posters.v1";let posterCache={};try{posterCache=JSON.parse(localStorage.getItem(TMDB_POSTER_CACHE_KEY)||"{}")}catch(e){}
const fallbackEvents=[
{id:"green-carpet-20261031",date:"2026-10-31",name:"Green Carpet Theater",area:"神奈川",place:"川崎競馬場",url:"https://yomiuriland-kawasakikeiba.com/2026/07/1739/",fee:"無料",movie:"",time:""},
{id:"sumida-20261010",date:"2026-10-10",name:"すみだパークシネマフェスティバル",area:"東京",place:"墨田区",movie:"ルックバック",url:"https://sumidapark-cinema.com/"},
{id:"sumida-20261011",date:"2026-10-11",name:"すみだパークシネマフェスティバル",area:"東京",place:"墨田区",movie:"ロボット・ドリームズ",tmdbId:838240,release_year:2023,poster_url:"https://image.tmdb.org/t/p/w500/43ZVm39EmBxru66yWzfQSnTf3Hc.jpg",url:"https://sumidapark-cinema.com/"},
{id:"sumida-20261012",date:"2026-10-12",name:"すみだパークシネマフェスティバル",area:"東京",place:"墨田区",movie:"ラ・ラ・ランド",tmdbId:313369,release_year:2016,poster_url:"https://image.tmdb.org/t/p/w500/z3sNuGYZdms8rjlV08LYjLkvzoA.jpg",url:"https://sumidapark-cinema.com/"}
];;
async function loadEvents(){try{const response=await fetch("data/outdoor-events.json");if(!response.ok)throw Error("unavailable");const data=await response.json();if(!Array.isArray(data.events))throw Error("invalid");const domestic=await fetch("data/events.json").then(r=>r.ok?r.json():{events:[]}).catch(()=>({events:[]}));const extras=(domestic.events||[]).filter(ev=>ev.service==="国内イベント").map(ev=>({id:"domestic-event:"+ev.title,date:ev.date,start_date:ev.date,end_date:ev.end_date||ev.date,name:ev.title,area:/神奈川|横浜|川崎/.test(ev.venue||"")?"神奈川":/千葉|幕張/.test(ev.venue||"")?"千葉":/東京/.test(ev.venue||"")?"東京":"その他",place:ev.venue||"",url:ev.source_url||"",movie:""}));events=[...data.events,...extras,...fallbackEvents.filter(f=>!data.events.some(e=>e.id===f.id))]}catch(error){events=fallbackEvents;console.warn("Event feed unavailable",error)}render();hydratePosters()}

const $=s=>document.querySelector(s);let view=new Date();view.setDate(1);let area="all";
function esc(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function filtered(){return events.filter(e=>area==="all"||e.area===area)}
function eventKey(e){return e.event_id||e.name+"|"+e.area+"|"+e.place}
function groups(){let map=new Map();for(let e of filtered()){let key=eventKey(e);if(!map.has(key))map.set(key,{...e,screenings:[],start_date:e.start_date||e.date,end_date:e.end_date||e.date});let g=map.get(key);if((e.start_date||e.date)<g.start_date)g.start_date=e.start_date||e.date;if((e.end_date||e.date)>g.end_date)g.end_date=e.end_date||e.date;if(e.movie)g.screenings.push(e)}return [...map.values()].sort((a,b)=>a.start_date.localeCompare(b.start_date))}
async function hydratePosters(){let changed=false;for(const e of events){if(!e.movie)continue;const identity=window.CinelvaMovieIdentity,query={title:e.movie,tmdbId:e.tmdb_id||e.tmdbId,year:e.release_year,poster:e.poster_url};const known=identity?.id(query)&&identity?.normalizePoster(e.poster_url)?identity.ingest(query):null;const hit=known||await identity?.fetchOne(query);if(!hit)continue;e.tmdbId=hit.tmdbId;e.poster_url=hit.poster;outdoorMovieByTitle.set(e.movie,hit);changed=true}if(changed)render();else mountOutdoorReviews()}

function filmCard(e){const name=esc(e.movie),movie=outdoorMovieByTitle.get(e.movie)||window.CinelvaMovieIdentity?.resolve({title:e.movie,year:e.release_year||e.year})||null;const id=Number(e.tmdb_id||e.tmdbId||movie?.tmdbId||movie?.id||0);const url="search.html?"+new URLSearchParams({...id?{id:String(id)}:{},search:e.movie});const posterUrl=window.CinelvaMovieIdentity?.posterFor(movie)||e.poster_url||movie?.poster||"";const poster=posterUrl?'<img class="filmPoster" loading="lazy" src="'+esc(posterUrl)+'" alt="'+name+'のポスター">':'<div class="filmPlaceholder">ポスター未確認</div>';const date=e.date?new Date(e.date+"T12:00:00"):null;const when=date&&!isNaN(date)?(date.getMonth()+1)+"月"+date.getDate()+"日":(e.date||"日付未発表");const time=e.time||e.start_time||"開始時刻未発表";return '<div class="outdoorFilmWrap"><a class="filmCard" href="'+esc(url)+'">'+poster+'<div class="filmCardBody"><div class="filmTitle">'+name+'</div><div class="filmMeta">'+esc(when)+' · '+esc(time)+'</div></div></a><div class="outdoorFilmReview" data-outdoor-film="'+name+'" data-outdoor-id="'+(id||"")+'"></div></div>'}
function mountOutdoorReviews(){document.querySelectorAll('[data-outdoor-film]').forEach(el=>{if(el.dataset.gaugeMounted)return;const title=el.dataset.outdoorFilm;const m=outdoorMovieByTitle.get(title)||window.CinelvaMovieIdentity?.resolve({title})||{};const id=Number(el.dataset.outdoorId||m.tmdbId||m.id||0);if(id>0)window.CinelvaQuickRate?.mountInline(el,{...m,id,tmdbId:id,title:m.title||title})})}
function render(){let y=view.getFullYear(),m=view.getMonth(),first=new Date(y,m,1),offset=(first.getDay()+6)%7,monthEnd=new Date(y,m+1,0),total=Math.ceil((offset+monthEnd.getDate())/7),today=new Date(),gs=groups();$("#month").textContent=y+"年"+(m+1)+"月";let calendar="";for(let w=0;w<total;w++){let ws=new Date(y,m,1-offset+w*7),we=new Date(ws);we.setDate(ws.getDate()+6);let week=gs.filter(g=>new Date(g.start_date+"T12:00:00")<=we&&new Date(g.end_date+"T12:00:00")>=ws);calendar+='<div class="calendarRange">';for(let k=0;k<7;k++){let d=new Date(ws);d.setDate(ws.getDate()+k);calendar+='<div class="rangeDay" style="grid-column:'+(k+1)+';grid-row:1">'+d.getDate()+'</div>'}for(let i=0;i<week.length;i++){let g=week[i],a=new Date(g.start_date+"T12:00:00"),z=new Date(g.end_date+"T12:00:00"),left=a>ws?a:ws,right=z<we?z:we,from=((left.getDay()+6)%7)+1,to=((right.getDay()+6)%7)+2;calendar+='<a class="rangeBar" href="#event-'+encodeURIComponent(eventKey(g))+'" style="grid-column:'+from+'/'+to+';grid-row:'+(i+2)+'" title="'+esc(g.name)+'">'+(a<ws?'← ':'')+esc(g.name)+(z>we?' →':'')+'</a>'}calendar+='</div>'}$("#days").outerHTML='<div id="days">'+calendar+'</div>';let visible=gs.filter(g=>g.start_date<=y+"-"+String(m+1).padStart(2,"0")+"-"+String(monthEnd.getDate()).padStart(2,"0")&&g.end_date>=y+"-"+String(m+1).padStart(2,"0")+"-01");$("#events").innerHTML=visible.length?visible.map(g=>'<section class="eventGroup" id="event-'+encodeURIComponent(eventKey(g))+'"><div class="date">'+esc(g.start_date)+' 〜 '+esc(g.end_date)+' · '+esc(g.area)+'</div><h3>'+esc(g.name)+'</h3><p class="detail">'+esc(g.place)+(g.fee?' · '+esc(g.fee):'')+'</p><a class="source" href="'+esc(g.url)+'" target="_blank" rel="noopener noreferrer">公式情報 ↗</a>'+(g.screenings.length?'<div class="filmCards">'+g.screenings.sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.time||'').localeCompare(String(b.time||''))).map(filmCard).join("")+'</div>':'<p class="empty">上映作品は確認中です</p>')+'</section>').join("") :'<p class="empty">この月に掲載できる確認済みイベントはありません。</p>';mountOutdoorReviews()}
$("#prev").onclick=()=>{view.setMonth(view.getMonth()-1);render()};$("#next").onclick=()=>{view.setMonth(view.getMonth()+1);render()};document.querySelectorAll("[data-area]").forEach(b=>b.onclick=()=>{area=b.dataset.area;document.querySelectorAll("[data-area]").forEach(x=>x.classList.toggle("active",x===b));render()});loadEvents();
</script><script src="js/cinelva-library-records.js"></script><script src="js/cinelva-quick-rate.js"></script><script>mountOutdoorReviews();</script></body></html>
````

### `index.html`

````text
<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Cinelva</title>
<meta name="description" content="Cinelva｜映画の劇場公開、配信開始、テレビ放映、映画祭をまとめて確認できるカレンダー。">
<meta property="og:title" content="Cinelva｜映画の公開・配信カレンダー">
<meta property="og:description" content="映画の劇場公開、配信開始、テレビ放映、映画祭をまとめて確認できるカレンダー。">
<meta property="og:image" content="https://cinelva.app/assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<link rel="icon" href="assets/cinelva_original_colors_transparent.png?v=20261023-clean" type="image/png">
<link rel="apple-touch-icon" href="assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#0a0c0f">
<script src="js/cinelva-film-medium.js?v=20261029-films"></script><script src="js/theme.js?v=20261029-series-films"></script>
<style>
:root{--bg:#0a0a0a;--panel:#111;--panel2:#171717;--text:#f2f2f2;--muted:#888;--accent:#ef3f3f;--line:#262626}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic",Meiryo,sans-serif;font-size:14px;letter-spacing:0}
button,input{font:inherit}.modeTab,.chip,.heroAction,.gDrawer>a,.searchFilterBtn,.revivalEditorialLink{word-break:keep-all;white-space:nowrap}.wrap{max-width:1180px;margin:auto;padding:0 18px}.top{position:sticky;top:0;z-index:20;background:rgba(10,10,10,.97);border-bottom:1px solid var(--line)}
.nav{height:56px;display:flex;align-items:center;gap:12px}.menuBtn{margin-left:auto;width:38px;height:38px;border:0;background:transparent;color:var(--text);display:grid;place-items:center;padding:0}.menuLines,.menuLines:before,.menuLines:after{display:block;width:18px;height:1px;background:currentColor;content:""}.menuLines{position:relative}.menuLines:before{position:absolute;top:-6px}.menuLines:after{position:absolute;top:6px}.drawerMask{position:fixed;inset:0;background:#0008;z-index:80;display:none}.drawerMask.show{display:block}.drawer{position:fixed;top:0;right:0;height:100dvh;width:min(320px,84vw);background:#111318;border-left:1px solid var(--line);z-index:81;transform:translateX(100%);transition:.22s ease;padding:20px}.drawer.show{transform:translateX(0)}.drawerHead{display:flex;align-items:center;justify-content:space-between;margin-bottom:24px}.drawerClose{width:38px;height:38px;border:0;border-radius:50%;background:var(--panel2);color:var(--text);font-size:22px}.drawer a{display:block;color:var(--text);text-decoration:none;font-size:17px;font-weight:750;padding:14px 4px;border-bottom:1px solid var(--line)}.brand{font-weight:850;letter-spacing:-.035em;font-size:20px;color:var(--text);text-decoration:none}.brandA{position:relative;display:inline-block}
.search{margin-left:auto;background:var(--panel);border:1px solid var(--line);border-radius:6px;color:white;padding:9px 12px;width:min(280px,44vw);font-size:16px}.searchBox{position:relative;margin-left:auto;width:min(390px,56vw)}.searchRow{display:flex;gap:7px;align-items:center}.searchBox .search{margin-left:0;width:100%}.searchFilterBtn{height:36px;border:1px solid #d8d8d8;background:#fff;color:#333;border-radius:7px;padding:0 10px;font-size:11px;font-weight:700;white-space:nowrap}.searchFilterPanel{display:none;position:absolute;z-index:65;top:calc(100% + 7px);right:0;width:min(360px,88vw);background:#fff;border:1px solid #ddd;border-radius:9px;padding:12px;box-shadow:0 14px 32px #0002}.searchFilterPanel.show{display:block}.searchFilterGrid{display:grid;grid-template-columns:1.2fr .8fr .8fr;gap:8px}.searchFilterGrid label{display:grid;gap:5px;font-size:10px;color:#666}.searchFilterGrid select,.searchFilterGrid input{width:100%;height:34px;border:1px solid #d9d9d9;background:#fff;color:#171717;border-radius:6px;padding:0 8px}.searchResults{position:absolute;z-index:60;top:calc(100% + 7px);left:0;right:0;display:none;background:#17191e;border:1px solid var(--line);border-radius:7px;box-shadow:0 14px 32px #0009;max-height:60vh;overflow:auto}.searchResults.show{display:block}.searchResult{display:grid;grid-template-columns:38px 1fr;gap:9px;padding:8px;border-top:1px solid var(--line);cursor:pointer}.searchResult:first-child{border-top:0}.searchResult img,.searchResult .searchThumb{width:38px;aspect-ratio:2/3;object-fit:cover;border-radius:5px;background:#25272d}.searchResult b{display:block;font-size:12px;line-height:1.3}.searchResult span{display:block;font-size:10px;color:var(--muted);margin-top:3px}.searchEmpty{padding:12px;color:var(--muted);font-size:11px}
.hero{padding:24px 0 12px}.eyebrow{color:var(--muted);font-size:10px;font-weight:700;letter-spacing:.12em}.hero h1{font-size:clamp(26px,6vw,44px);line-height:1.08;font-weight:800;margin:6px 0 8px;max-width:760px}.hero p{color:var(--muted);max-width:620px;line-height:1.55;font-size:13px}
.modeTabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:8px 0 14px}.modeTab{border:1px solid var(--line);background:var(--panel);color:var(--text);padding:12px 5px;border-radius:7px;font-weight:700;font-size:13px;touch-action:manipulation}.modeTab.active{background:#2b1d20;color:#fff;border-color:var(--accent);box-shadow:inset 0 -3px 0 var(--accent),0 0 0 1px #ef3f3f55;font-weight:850}.chips{display:flex;gap:8px;overflow:auto;padding:8px 0 18px;scrollbar-width:none}.chip{white-space:nowrap;border:1px solid var(--line);background:var(--panel);color:var(--text);border-radius:6px;padding:9px 13px}.chip.active{background:var(--text);color:#111}
.section{padding:18px 0 34px}.sectionHead{display:flex;align-items:end;justify-content:space-between;gap:12px;margin-bottom:14px}.revivalEditorialLink{font-size:11px;color:#999;text-decoration:none;white-space:nowrap}.revivalEditorialLink:hover{color:#ddd}.section h2{font-size:20px;font-weight:800;margin:0;letter-spacing:-.01em}.small{color:var(--muted);font-size:13px}
.grid{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}.card{background:var(--panel);border:1px solid var(--line);border-radius:13px;overflow:hidden;cursor:pointer;transition:.18s}.card:hover{transform:translateY(-3px)}
.poster{aspect-ratio:2/3;background:linear-gradient(145deg,#30343d,#17191f);display:grid;place-items:center;color:#777;font:700 18px/1.35 inherit;text-align:center;overflow:hidden}.poster img{width:100%;height:100%;object-fit:cover;display:block}
.body{padding:8px}.title{font-weight:700;line-height:1.3;font-size:12px}.meta{display:flex;gap:7px;flex-wrap:wrap;margin-top:9px}.tag{font-size:10px;background:var(--panel2);padding:4px 6px;border-radius:6px;color:#d5d7dc}.score{color:var(--accent);font-weight:800}
.calendar{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:14px}.calHead{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}.calHead button{background:var(--panel2);color:white;border:0;border-radius:9px;padding:8px 12px}
.days,.dates{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.calendar.theatricalCompact .days,.calendar.theatricalCompact .dates{grid-template-columns:repeat(4,minmax(0,1fr))}.calendar.theatricalCompact .weekdayRange{display:flex;justify-content:space-between;gap:4px;font-size:9px;color:var(--muted);margin-bottom:4px}.calendar.theatricalCompact .weekdayRange b{font-size:10px;color:var(--text)}.days div{text-align:center;color:var(--muted);font-size:11px;padding:6px}.days div:nth-last-child(2){color:#6baeff;font-weight:800}.days div:last-child{color:#ff6577;font-weight:800}.day.saturday > b,.festivalDate.saturday{color:#6baeff!important}.day.sunday > b,.day.holiday > b,.festivalDate.sunday,.festivalDate.holiday{color:#ff6577!important}.calendar .weekdayRange b.holiday{color:#ff6577!important}.day.today.saturday > b{background:var(--accent);color:#6baeff!important}.day.today.sunday > b,.day.today.holiday > b{background:var(--accent);color:#e33e55!important}.day{min-height:184px;border:1px solid var(--line);border-radius:9px;padding:7px;font-size:12px}.day.dim{opacity:.25}.day.today{border:2px solid var(--accent);background:rgba(232,180,79,.10);box-shadow:0 0 0 1px rgba(232,180,79,.2) inset}.day.today b{background:var(--accent);color:#111;border-radius:6px;padding:2px 6px}.dot{display:block;margin-top:4px;padding:4px 5px;border-radius:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;cursor:pointer}.dot.theatrical{background:#6b3a3a}.dot.netflix{background:#7a1717}.dot.prime-video{background:#18527a}.dot.disney{background:#263f82}.dot.u-next{background:#563477}.dot.hulu{background:#23623d}.legend{display:flex;gap:7px;flex-wrap:wrap;margin:8px 0 12px}.legend span{font-size:11px;padding:5px 8px;border-radius:6px;display:inline-flex;align-items:center;gap:6px;width:auto!important;height:auto!important;line-height:1.2;white-space:nowrap;background:#1b1d22;border:1px solid var(--line)}.legend i{width:10px;height:10px;border-radius:50%;display:inline-block;flex:0 0 10px;box-shadow:0 0 0 1px #ffffff22}.legend .l-theatrical i{background:#6b3a3a}.legend .l-revival i{background:#7d5aa8}.legend .l-asa10 i{background:#c69232}.legend .l-netflix i{background:#7a1717}.legend .l-prime-video i{background:#18527a}.legend .l-disney i{background:#263f82}.legend .l-u-next i{background:#563477}.legend .l-hulu i{background:#23623d}.legend i.netflix{background:#7a1717!important}.legend i.prime-video{background:#18527a!important}.legend i.disney{background:#263f82!important}.legend i.u-next{background:#563477!important}.legend i.hulu{background:#23623d!important}.legend i.tv{background:#5a6472!important}.streamMovieService.tv{background:#4b5563}.calGroups{display:flex;flex-direction:column;gap:4px;margin-top:5px}.calGroup{position:relative;display:grid;grid-template-columns:1fr;gap:2px;padding:18px 2px 14px;border:2px solid transparent;border-radius:6px;overflow:hidden;cursor:pointer}.calGroupHead{display:flex;align-items:center;justify-content:flex-end;min-height:12px}.calPosters{display:flex;gap:2px;flex-wrap:wrap}.calGroup.theatrical{border-color:#6b3a3a}.calGroup.revival{border-color:#7d5aa8}.calGroup.asa10{border-color:#c69232}.calGroup.netflix{border-color:#7a1717}.calGroup.prime-video{border-color:#18527a}.calGroup.disney{border-color:#263f82}.calGroup.u-next{border-color:#563477}.calGroup.hulu{border-color:#23623d}.calGroup.tv{border-color:#765116}.calGroup.festival-domestic{border-color:#7b61d1}.calGroup.festival-overseas{border-color:#c65a8a}.calGroup.event-domestic{border-color:#b07a2d}.tag.revival{background:#5a4077}.tag.asa10{background:#6f521f}.tag.festival-domestic{background:#4a3b86}.tag.festival-overseas{background:#7f3557}.tag.event-domestic{background:#6e4b1e}.calMissing{display:flex;align-items:center;justify-content:center;width:28px;height:42px;aspect-ratio:2/3;min-width:0;min-height:0;padding:0;overflow:hidden;flex:0 0 auto;border-radius:4px;background:#24272e;color:#888e9b}.calMissing svg{width:70%;height:70%;max-height:100%;opacity:.6}.calendar.festivalMode .dates{display:block}.festivalCover{width:100%;aspect-ratio:2/3;display:flex;flex-direction:column;justify-content:flex-end;padding:12px;background:linear-gradient(145deg,#29213c,#15161b 58%,#40253b);color:#fff;overflow:hidden}.festivalCover b{font-size:15px;line-height:1.25}.festivalCover span{margin-top:7px;font-size:10px;color:#d8d2df}.calendar{background:#0b0b0c}.calendar .dates{padding:0;background:transparent;border:0;border-radius:0}.streamingWeeks{grid-column:1/-1;width:100%;display:flex;flex-direction:column;gap:14px}.streamingWeekBlock.isCurrentWeek{scroll-margin-top:8px}.weekGroups{display:flex;flex-direction:column;gap:12px}.weekGroup{border-top:1px solid #2d3036;padding-top:9px}.weekGroup:first-child{border-top:0;padding-top:0}.weekGroupHead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 7px}.weekGroupTitle{font-size:10px;font-weight:900;letter-spacing:.02em}.weekGroupCount{font-size:9px;color:var(--muted)}.streamingWeekBlock{width:100%}.streamingWeekLabel{font-size:12px;font-weight:850;color:var(--muted);margin:0 0 6px 2px}.streamingWeekFrame{width:100%;border:1px solid var(--line);border-radius:7px;padding:10px;background:var(--panel)}.streamingWeekMovies{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:7px}.streamMovie{cursor:pointer;min-width:0}.streamMoviePoster{position:relative;aspect-ratio:2/3;border-radius:7px;overflow:hidden;background:#222}.streamMoviePoster img{width:100%;height:100%;object-fit:cover;display:block}.streamMovieDate{position:absolute;left:4px;top:4px;background:rgba(0,0,0,.82);color:#fff;border-radius:6px;padding:3px 6px;font-size:9px;font-weight:900}.streamMovieService{display:inline-flex;align-items:center;max-width:100%;font-size:9px;font-weight:900;color:#fff;margin-top:5px;padding:3px 6px;border-radius:6px;background:#444;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.streamMovieService.netflix{background:#7a1717}.streamMovieService.prime-video{background:#18527a}.streamMovieService.disney{background:#263f82}.streamMovieService.u-next{background:#563477}.streamMovieService.hulu{background:#23623d}.streamMovieService.theatrical{background:#6b3a3a}.streamMovieService.revival{background:#5a4077}.streamMovieService.asa10{background:#6f521f}.theatricalPosterFallback{width:100%;height:100%;display:flex;align-items:flex-end;padding:8px;background:linear-gradient(145deg,#292929,#151515);font-size:10px;font-weight:800;line-height:1.3;color:#ddd}.streamMovieAvail{display:flex;flex-wrap:wrap;gap:3px;margin-top:4px}.streamMovieAvail span{font-size:8px;border:1px solid var(--line);border-radius:6px;padding:2px 5px;color:#c9ccd3;background:#1a1c21}.streamMovieTitle{font-size:10px;line-height:1.3;margin-top:4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.tvWeekMovies{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.tvMovie{cursor:pointer;min-width:0;border:1px solid var(--line);border-radius:9px;padding:8px;background:#1b1d22;display:grid;grid-template-columns:72px 1fr;gap:8px}.tvMoviePoster{width:72px;aspect-ratio:2/3;border-radius:7px;overflow:hidden;background:#24272e}.tvMoviePoster img{width:100%;height:100%;object-fit:cover;display:block}.tvMovieBody{min-width:0}.tvMovieTop{display:flex;justify-content:space-between;gap:8px;align-items:center}.tvMovieDate{font-size:10px;font-weight:900;color:#fff}.tvMovieTime{font-size:10px;color:#e2c66b;font-weight:800}.tvMovieChannel{display:inline-block;margin-top:7px;font-size:10px;font-weight:850;padding:3px 6px;border-radius:6px;background:#493814;color:#f6dda0}.tvMovieProgram{font-size:11px;font-weight:800;line-height:1.35;margin-top:6px;color:#f0f1f4}.tvMovieTitle{font-size:10px;line-height:1.35;margin-top:4px;color:#cfd2d8}.tvMovieStatus{margin-top:5px;font-size:9px;color:var(--muted);display:flex;align-items:center;gap:5px;flex-wrap:wrap}.tvFirstBadge{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:18px;padding:0 6px;border-radius:6px;border:1px solid #d3a72c;color:#f0d58f;background:#2c2618;font-size:9px;font-weight:900;line-height:1}.tvStatusMuted{color:var(--muted)}@media(max-width:760px){.tvWeekMovies{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}.tvMovie{display:block;padding:5px}.tvMoviePoster{width:100%;aspect-ratio:2/3}.tvMovieTop{margin-top:5px;display:block}.tvMovieDate,.tvMovieTime{display:block;font-size:8px}.tvMovieChannel{font-size:8px;margin-top:4px;padding:2px 4px}.tvMovieProgram{font-size:9px;margin-top:4px}.tvMovieTitle{font-size:8px}.tvMovieStatus{font-size:7px}.tvFirstBadge{min-width:18px;height:15px;font-size:7px;padding:0 4px}}.legendStatus{gap:5px!important}.legendStatus .tvFirstBadge{margin:0}
.festivalWeek{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;margin-bottom:5px;align-items:stretch}.festivalDate{min-height:48px;border:1px solid var(--line);border-radius:8px;padding:5px;font-size:10px;color:var(--muted);background:var(--panel)}.festivalDate.dim{opacity:.28}.festivalDate.today{border-color:var(--accent);color:var(--text)}.festivalSpan{min-height:26px;height:26px;align-self:start;z-index:2;border:2px solid;border-radius:6px;padding:4px 6px;font-size:10px;line-height:15px;font-weight:800;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;cursor:pointer;background:#171920;min-width:0}.festivalSpan.domestic{border-color:#7b61d1}.festivalSpan.overseas{border-color:#c65a8a}.festivalSpan.event{border-color:#b07a2d}.festivalSpan.cont{color:#d9dce2;background:#15171c}.detailScore{display:flex;gap:10px;flex-wrap:wrap;margin:0 0 14px}.detailScore .scorePill{border:1px solid #6e5a2f;background:#2c2618;border-radius:6px;padding:7px 10px;font-size:14px;font-weight:850;color:#f0d58f}.detailSection{margin:12px 0;padding:13px 14px;border:1px solid var(--line);border-radius:7px;background:var(--panel2)}.detailSection h3{font-size:14px;margin:0 0 9px}.watchSummaryGrid{display:flex;flex-direction:column;gap:0}.watchSummaryRow{display:grid;grid-template-columns:74px 1fr;gap:10px;padding:9px 0;border-top:1px solid var(--line);align-items:start}.watchSummaryRow:first-child{border-top:0;padding-top:0}.watchSummaryLabel{font-size:11px;font-weight:850;color:var(--muted)}.watchSummaryValue{font-size:12px;line-height:1.55}.watchSummaryValue b{font-size:12px}.watchSummaryValue .small{font-size:10px}.compactDetails{margin-top:8px}.compactDetails summary{font-size:11px;color:var(--muted);cursor:pointer}.compactDetails[open] summary{margin-bottom:8px}.detailSection.info{border-left:4px solid #6c7480}.detailSection.release{border-left:4px solid #4d78a8;background:#18202a}.detailSection.streaming{border-left:4px solid #4c8b68;background:#17231c}.detailSection.tv{border-left:4px solid #9b7630;background:#241f16}.detailSection.location{border-left:4px solid #8a5d98;background:#221a25}.detailSection.history{border-left:4px solid #676d78}.detailSection.story{border-left:4px solid #547082;background:#182026}.detailSection.theater{border-left:4px solid #a14f4f;background:#261a1a}.detailSection.linksSec{border-left:4px solid #777;background:#1b1d22}.detailSection.deepDive{border-left:4px solid #8d6bb3;background:#1b1721}.deepDiveActions{display:flex;gap:8px;flex-wrap:wrap}.deepDiveActions a{display:inline-flex;align-items:center;border:1px solid #4a3f55;border-radius:7px;padding:9px 11px;color:#eee;text-decoration:none;font-size:11px;font-weight:800}.detailSection .links{margin-top:4px}.locationList{display:flex;flex-direction:column;gap:8px;margin:10px 0 18px}.locationCard{border:1px solid var(--line);background:var(--panel2);border-radius:6px;padding:10px 11px}.locationCard b{display:block;font-size:13px}.locationCard .small{line-height:1.5}.locationLinks{display:flex;gap:8px;flex-wrap:wrap;margin-top:7px}.locationLinks a{font-size:11px;color:var(--accent);text-decoration:none}.historyList{display:flex;flex-direction:column;gap:6px;margin:10px 0 20px}.historyEntry{padding:9px 10px;border:1px solid var(--line);background:var(--panel2);border-radius:9px;font-size:12px;line-height:1.5}.historyEntry small{color:var(--muted);font-size:11px}.historyEntry a{color:var(--accent)}.theaterRegion{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:10px 0}.theaterRegion label{font-size:12px;color:var(--muted)}.theaterRegion select{min-width:140px;max-width:100%;padding:9px 10px;border:1px solid var(--line);background:var(--panel2);border-radius:9px;color:var(--text);font-size:14px}.theaterMore{margin:9px 0;padding:9px 13px;border:1px solid var(--line);background:var(--panel2);color:var(--text);border-radius:9px;font-weight:700}.theaterSchedules{display:flex;flex-direction:column;gap:6px;margin-top:8px}.theaterBox{border-top:1px solid var(--line);padding:9px 2px}.theaterHead{display:flex;justify-content:space-between;gap:8px;align-items:baseline}.theaterName{font-weight:850;font-size:13px}.showDate{font-size:11px;font-weight:800;color:#d8dbe3;margin-top:8px}.screenGroup{display:grid;grid-template-columns:minmax(76px,auto) 1fr;gap:7px;align-items:start;margin-top:5px}.screenName{font-size:10px;color:var(--muted);padding-top:5px}.showTimes{display:flex;flex-wrap:wrap;gap:4px}.showTime{font-size:11px;font-weight:800;background:#0f1115;border:1px solid var(--line);border-radius:7px;padding:4px 6px}.tag.tv-first{background:#2c2618;color:#f0d58f;border:1px solid #d3a72c}.tag.tv-repeat,.tag.tv-unknown{background:#252525;color:#999;border:1px solid #444}.calGroup img{width:28px;height:42px;object-fit:cover;border-radius:4px;flex:0 0 auto}.calCount{font-size:9px;font-weight:800;color:var(--text);padding:0 2px;white-space:nowrap}
.empty{text-align:center;padding:50px 20px;color:var(--muted);grid-column:1/-1}.notice{border:1px dashed #575d69;border-radius:7px;padding:12px 14px;color:var(--muted);font-size:12px;line-height:1.5;margin:4px 0 22px}
.detailHero{margin:0 -4px 14px;padding:14px 14px 13px;border-radius:8px;background:linear-gradient(145deg,#20242d,#17191f);border:1px solid #343944}.detailHero h2{margin:6px 0 8px;font-size:25px;line-height:1.2}.detailRatings{display:flex;gap:8px;flex-wrap:wrap}.detailRating{padding:6px 9px;border-radius:6px;background:#121419;border:1px solid #3a3f49;font-size:14px;font-weight:850}.detailSection{margin:12px 0;padding:13px 14px;border:1px solid var(--line);border-radius:13px;background:#1d2026}.detailSection h3{margin:0 0 9px;font-size:15px}.detailSection p{margin:7px 0;line-height:1.6}.detailSection.release{background:#201f19;border-color:#54472c}.detailSection.streaming{background:#182126;border-color:#284a59}.detailSection.tv{background:#221d18;border-color:#5a4326}.detailSection.location{background:#201b27;border-color:#4a365d}.detailSection.history{background:#1b2026;border-color:#35424f}.detailSection.story{background:#1c1e22}.detailSection.actions{background:transparent;padding:4px 0 0;border:0}.detailSection.theaters{background:#191d22;border-color:#3b4652;margin-top:18px}.detailMeta{font-size:12px;color:var(--muted);line-height:1.65}.detailKicker{font-size:10px;letter-spacing:.13em;color:var(--muted);font-weight:800}.detailLabel{font-size:11px;color:var(--muted);margin-bottom:3px}.modal{position:fixed;inset:0;background:#000b;z-index:50;display:none;align-items:flex-end;justify-content:center;overscroll-behavior:contain}.modal.show{display:flex}.sheet{position:relative;width:min(650px,100%);max-height:88dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;background:#181a20;border-radius:22px 22px 0 0;padding:22px}.modalOpen{overflow:hidden;position:fixed;width:100%;left:0;right:0}.close{position:sticky;top:0;z-index:10;float:right;background:#292d35;border:1px solid #444a55;color:white;border-radius:50%;width:42px;height:42px;box-shadow:0 4px 14px #0009}.links{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px}.links a{color:#111;background:var(--text);text-decoration:none;border-radius:6px;padding:10px 13px;font-weight:750}.filmography{display:flex;gap:10px;overflow:auto;padding:6px 0 4px;scrollbar-width:none}.filmItem{min-width:108px;width:108px}.filmItem img{width:108px;aspect-ratio:2/3;object-fit:cover;border-radius:8px;background:#222;display:block}.filmItem b{display:block;font-size:12px;line-height:1.35;margin-top:5px}.rankGrid{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}.rankCard{background:var(--panel);border:1px solid var(--line);border-radius:7px;overflow:hidden}.rankCard img{width:100%;aspect-ratio:2/3;object-fit:cover;display:block;background:#222}.rankBody{padding:8px}.rankNo{color:var(--accent);font-weight:900;font-size:12px}.countBadge.tv{background:#765116}.legend .l-tv i{background:#765116}
@media(max-width:760px){.tvWeekMovies{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}.tvMovie{padding:7px}.streamingWeeks{gap:12px}.streamingWeekFrame{padding:8px}.streamingWeekMovies{grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.streamMovieDate{font-size:8px;padding:2px 5px}.streamMovieService{font-size:8px}.streamMovieTitle{font-size:9px}.streamingWeekLabel{font-size:11px}.festivalCover{aspect-ratio:3/2;min-height:120px}.wrap{padding:0 12px}.grid{grid-template-columns:repeat(3,1fr);gap:5px}.card{border-radius:6px}.body{padding:6px}.title{font-size:11px}.tag{font-size:9px;padding:3px 5px}.section{padding:14px 0 24px}.hero{padding:18px 0 8px}.modeTabs{gap:6px}.modeTab{font-size:13px;padding:10px 5px}.chips{padding:5px 0 12px}.chip{padding:7px 10px;font-size:12px}.calendar{padding:10px;border-radius:8px}.rankGrid{grid-template-columns:repeat(3,1fr)}.hero{padding-top:28px}.day{min-height:164px;padding:4px}.calGroups{gap:3px}.calGroup{gap:2px;padding:14px 2px 12px;border-width:1.5px;border-radius:4px}.calGroupHead{display:none}.calPosters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px}.calGroup img{width:100%;height:auto;aspect-ratio:2/3;object-fit:cover}.calPosters .calMissing{width:100%;height:auto;aspect-ratio:2/3;min-height:0;flex:initial}.calTotal{position:absolute;top:2px;right:2px;min-width:17px;height:17px;padding:0 4px;border-radius:6px;background:rgba(0,0,0,.72);color:#fff;font-size:9px;font-weight:800;display:flex;align-items:center;justify-content:center;line-height:1}.calHidden{position:absolute;right:3px;bottom:2px;font-size:9px;font-weight:800;color:var(--muted);line-height:1}.dot{font-size:0;width:6px;height:6px;border-radius:50%;padding:0;background:var(--accent)}}

/* Cinemap visual pass: flatter, quieter, editorial rather than dashboard-like */
body{background:#090909}
.wrap{max-width:1240px}
.top{background:#fff;border-bottom:1px solid #e9e9e9}
.nav{height:54px}
.hero{padding:22px 0 8px;border-bottom:0}
.hero h1{font-size:20px;line-height:1.2;font-weight:700;letter-spacing:-.02em;margin:0 0 14px}
.modeTabs{display:flex;gap:22px;margin:0 0 8px;border-bottom:1px solid var(--line)}
.modeTab{flex:0 0 auto;border:0;background:transparent;padding:11px 0 10px;border-radius:0;color:var(--muted);font-weight:600}
.modeTab.active{background:transparent;color:var(--text);border:0;box-shadow:inset 0 -1px 0 var(--text);font-weight:700}
.chips{gap:6px;padding:8px 0 16px}
.chip{background:transparent;border:1px solid #2b2b2b;padding:7px 10px;color:#aaa}
.chip.active{background:#f0f0f0;color:#111;border-color:#f0f0f0}
.section{padding:14px 0 30px}
.sectionHead{margin-bottom:10px}
.section h2{font-size:15px;font-weight:700;letter-spacing:0}
.grid{gap:14px 10px}
.card{background:transparent;border:0;border-radius:0;transition:none}
.card:hover{transform:none}
.poster{background:#161616;border-radius:2px}
.body{padding:7px 0 0}
.title{font-size:12px;font-weight:600}
.meta{margin-top:5px;gap:5px}
.tag{background:transparent;border:1px solid #292929;color:#8f8f8f;padding:2px 5px;border-radius:3px}
.score{color:#aaa;font-weight:600}
.calendar{background:transparent;border:0;border-radius:0;padding:0}
.calHead{padding:2px 0 10px;border-bottom:1px solid var(--line);margin-bottom:8px}
.calHead button{background:transparent;border:1px solid var(--line);border-radius:4px;padding:7px 10px}
.day{border:1px solid #222;border-radius:3px;background:#0d0d0d}
.day.today{border:1px solid #666;background:#101010;box-shadow:none}
.day.today b{background:transparent;color:var(--text);padding:0}
.dot{border-radius:2px}
.detailSection{background:transparent!important;border:0!important;border-top:1px solid var(--line)!important;border-radius:0!important;padding:14px 0!important;margin:0!important}
.detailSection:first-of-type{border-top:0!important}
.detailSection.info,.detailSection.release,.detailSection.streaming,.detailSection.tv,.detailSection.location,.detailSection.history,.detailSection.story,.detailSection.theater,.detailSection.linksSec{border-left:0!important}
.detailSection h3{font-size:13px;font-weight:700;margin-bottom:10px}
.contextGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.contextCard{border:1px solid #292929;border-radius:5px;padding:10px;display:grid;gap:5px}
.contextCard b{font-size:11px}.contextCard span{font-size:11px;color:#aaa;line-height:1.55}
.traceGroup{margin-top:16px}.traceTitle{display:block;font-size:12px;margin-bottom:9px;color:#ddd}
.timelineHead{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:6px}.timelineHead h3{font-size:17px;margin:2px 0 0}.movieTimeline{margin-top:8px}.timelineItem{display:grid;grid-template-columns:18px 1fr;gap:10px;min-height:72px}.timelineRail{position:relative}.timelineRail:before{content:"";position:absolute;left:7px;top:0;bottom:0;width:1px;background:#333}.timelineRail i{position:absolute;left:3px;top:7px;width:9px;height:9px;border-radius:50%;background:#ddd;border:2px solid #101010;z-index:1}.timelineBody{padding:0 0 19px}.timelineMeta{display:flex;align-items:center;gap:8px;margin-bottom:4px}.timelineMeta time{font-size:11px;color:#ddd;font-variant-numeric:tabular-nums}.timelineMeta span{font-size:9px;letter-spacing:.08em;color:#888}.timelineBody>b{font-size:13px}.timelineNote{margin-top:5px;color:#777}.timelineCaution{margin:5px 0 0;color:#777;line-height:1.6}
@media(max-width:600px){.contextGrid{grid-template-columns:1fr}}
.sheet{background:#101010;border-radius:10px 10px 0 0;padding:20px 18px}
.close{background:transparent;border:1px solid var(--line);box-shadow:none;border-radius:50%;width:36px;height:36px}
.links{margin-top:10px}
.links a{background:transparent;color:var(--text);border:1px solid #343434;border-radius:4px;padding:8px 10px;font-weight:600}
.historyEntry,.locationCard,.theaterBox{background:transparent!important;border:1px solid #272727!important;border-radius:4px!important}
.watchSummaryRow{padding:10px 0}
.watchSummaryLabel{font-weight:600}
.search{background:transparent;border-color:#292929;border-radius:4px}
.searchResults{background:#111;border-color:#292929;border-radius:4px}
.drawer{background:#0d0d0d}
.drawerClose{background:transparent;border:1px solid var(--line)}
@media(max-width:760px){
  .heroActions{grid-template-columns:repeat(2,minmax(0,1fr))}.heroAction{min-height:42px;height:auto;padding:9px 10px;font-size:10.5px}.heroAction:last-child:nth-child(odd){grid-column:auto}
  .wrap{padding:0 14px}
  .hero{padding-top:16px}
  .hero h1{font-size:18px}
  .modeTabs{gap:16px;overflow-x:auto;scrollbar-width:none}
  .modeTab{font-size:12px;white-space:nowrap}
  .grid{gap:12px 8px}
  .sheet{border-radius:8px 8px 0 0}
}

.brand{display:flex;align-items:center;text-decoration:none;min-width:104px}
.brandLogo{display:block;width:auto;height:34px;object-fit:contain}
.top .brandLogo{height:32px}
.heroActions{margin-top:16px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.heroAction{display:flex;align-items:center;justify-content:space-between;gap:8px;text-decoration:none;font-weight:750;border-radius:9px;padding:10px 12px;border:1px solid #343434;color:#f5f5f5;background:#151515;min-width:0;min-height:46px;height:auto;font-size:11px;line-height:1.35;overflow:hidden}.heroAction:after{content:"›";font-size:18px;color:#aaa}
.heroAction.alt{background:#e8edf0}
.heroAction.ghost{background:#171717}.festivalHero{min-height:150px;border-radius:12px;padding:18px;display:flex;flex-direction:column;justify-content:flex-end;background:radial-gradient(circle at 80% 15%,#7b61d155,transparent 36%),linear-gradient(145deg,#18131f,#111);border:1px solid #342b43;margin:10px 0 16px;overflow:hidden}.festivalHero img{width:100%;max-height:260px;object-fit:cover;border-radius:8px;margin-bottom:12px}.festivalHero .festivalKind{font-size:11px;color:#cdbef5;font-weight:800;letter-spacing:.08em}.festivalHero .festivalVenue{font-size:12px;color:#aaa;margin-top:7px}

@media(max-width:600px){.brandLogo{display:block;width:auto;height:34px;object-fit:contain}.top .brandLogo{height:32px}}

/* Cinemap light header */
.top{background:#fff!important;border-bottom-color:#e7e7e7!important}
.top .search{color:#171717;background:#fff;border-color:#d8d8d8}
.top .search::placeholder{color:#777}
.top .menuBtn{color:#1b1b1b}
.top .brand{color:#111}

button.active,.chip.active,.dateBtn.active{background:#f4f4f4!important;color:#111!important;border-color:#f4f4f4!important}.modeTab.active{background:#2b1d20!important;color:#fff!important;border-color:var(--accent)!important;box-shadow:inset 0 -3px 0 var(--accent),0 0 0 1px #ef3f3f55!important}
button.active *,.chip.active *,.dateBtn.active *{color:#111!important}.modeTab.active *{color:#fff!important}
@media(max-width:600px){.brandLogo{height:29px}.top .brandLogo{height:28px}}
.heroSearchWrap{margin-top:14px}.heroSearchWrap .searchBox{margin-left:0;width:min(560px,100%)}


/* unified Cinemap header v2 */
.gTop{position:sticky;top:0;z-index:90;background:rgba(9,9,9,.97);backdrop-filter:blur(14px);border-bottom:1px solid #262626}
.gTop .wrap{max-width:1180px;margin:auto;padding:0 18px}
.gNav{height:62px;display:flex;align-items:center;gap:12px}
.gBrand{display:flex;align-items:center;flex:0 0 auto;text-decoration:none}
.gLogo{display:block;height:31px;width:auto;max-width:170px;object-fit:contain}
.gSearchForm{margin-left:auto;display:flex;align-items:center;width:min(360px,42vw);height:36px;border:1px solid #333;border-radius:18px;background:#111;overflow:hidden}
.gSearch{min-width:0;flex:1;height:100%;border:0;outline:0;background:transparent;color:#f2f2f2;padding:0 4px 0 13px;font:inherit;font-size:13px}
.gSearch::placeholder{color:#777}
.gSearchBtn{width:38px;height:100%;border:0;background:transparent;color:#aaa;font-size:19px;display:grid;place-items:center}
.gMenuBtn{flex:0 0 auto;width:40px;height:40px;border:0;background:transparent;color:#f2f2f2;display:grid;place-items:center;padding:0}
.gMenuLines,.gMenuLines:before,.gMenuLines:after{display:block;width:19px;height:1px;background:currentColor;content:""}
.gMenuLines{position:relative}.gMenuLines:before{position:absolute;top:-6px}.gMenuLines:after{position:absolute;top:6px}
.gDrawerMask{position:fixed;inset:0;background:#0009;z-index:98;display:none}.gDrawerMask.show{display:block}
.gDrawer{position:fixed;top:0;right:0;height:100dvh;width:min(320px,84vw);background:#111318;border-left:1px solid #292929;z-index:99;transform:translateX(100%);transition:.22s ease;padding:20px}
.gDrawer.show{transform:translateX(0)}
.gDrawerHead{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}
.gDrawerClose{width:38px;height:38px;border:0;border-radius:50%;background:#1b1d22;color:#f2f2f2;font-size:22px}
.gDrawer>a{display:block;color:#f2f2f2;text-decoration:none;font-size:17px;font-weight:750;padding:14px 4px;border-bottom:1px solid #292929}
@media(max-width:600px){
 .gTop .wrap{padding:0 12px}.gNav{height:58px;gap:8px}.gLogo{height:27px;max-width:124px}
 .gSearchForm{width:auto;flex:1;min-width:0;height:34px}.gSearch{font-size:12px;padding-left:10px}.gSearchBtn{width:32px}
 .gMenuBtn{width:36px}
}


/* 2026-09-26 calendar UX fixes */
.tvWeekMovies{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:7px!important}
.tvMovie{min-width:0!important}
@media(max-width:760px){.tvWeekMovies{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:5px!important}.tvMovie{display:block!important;padding:5px!important}.tvMoviePoster{width:100%!important}.tvMovieProgram{font-size:9px!important;line-height:1.25}.tvMovieTitle{font-size:8px!important;line-height:1.25}}
.festivalSpan.cont{font-weight:850;opacity:.96}
.outdoorEventList{display:grid;gap:14px;margin-top:18px}.outdoorEventItem{border:1px solid #333;border-radius:10px;padding:14px;background:#171717}.outdoorEventItem h3{margin:7px 0}.outdoorFilmGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(105px,1fr));gap:9px;margin-top:12px}.outdoorFilmItem{display:block;text-decoration:none;color:inherit;border:1px solid #333;border-radius:7px;overflow:hidden}.outdoorFilmItem img,.outdoorFilmPlaceholder{width:100%;aspect-ratio:2/3;object-fit:cover;display:grid;place-items:center;background:#292929;color:#888}.outdoorFilmItem span{display:block;font-size:12px;padding:6px}
</style>
<style id="outdoor-film-light-contrast">html[data-theme="light"] .outdoorFilmGrid .outdoorFilmItem span,html[data-theme="light"] .outdoorFilmGrid .outdoorFilmPlaceholder{color:#292a27!important}.outdoorFilmPlaceholder{color:#f1f1f1}</style>
<style id="experience-fit-v1">
.experienceFitGrid{display:grid;gap:9px}.experienceFitCard{display:block;padding:13px 14px;border:1px solid #ffffff18;border-radius:14px;background:linear-gradient(135deg,#11161d,#0b0d11);color:inherit;text-decoration:none}.experienceFitCard span{display:flex;align-items:center;justify-content:space-between;gap:10px}.experienceFitCard b{font-size:15px}.experienceFitCard em{font-style:normal;font-size:11px;color:#aeb8c8;border:1px solid #ffffff18;border-radius:999px;padding:3px 8px}.experienceFitCard small{display:block;color:#b8c0cc;line-height:1.55;margin-top:7px}.experienceFitCard i{display:block;font-style:normal;font-size:12px;font-weight:800;margin-top:8px;color:#8dcfff}.experienceTheaterLink{display:block;margin-top:11px;padding:12px 14px;border-radius:12px;background:#ffffff0c;border:1px solid #ffffff16;color:#fff;text-decoration:none;font-weight:800;font-size:13px}

/* timeline integrated + format stars */
.timelineNow{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0 15px}.timelineNow>div{border:1px solid #2d3036;border-radius:7px;padding:9px 10px;background:#111}.timelineNow strong{display:block;font-size:10px;color:#ddd;margin-bottom:5px}.timelineNow span{display:block;font-size:10px;line-height:1.55;color:#aaa}.experienceFitCard.best{border-color:#75652f;background:linear-gradient(135deg,#191710,#0b0d11)}.experienceStars{font-style:normal!important;color:#f0c86a!important;border:0!important;padding:0!important;font-size:12px!important;letter-spacing:.03em!important}.experienceFitCard.best b:after{content:"  おすすめ";font-size:8px;color:#f0c86a;font-weight:700}
@media(max-width:600px){.timelineNow{grid-template-columns:1fr}}
</style><style id="cinelva-mobile-grid-patch">
@media(max-width:760px){
 .grid,.movieGrid,.filmGrid,.posterGrid,.cardsGrid,.theatricalGrid,.streamingGrid,.streamingWeekMovies{grid-template-columns:repeat(3,minmax(0,1fr))!important}
 .calendar.theatricalCompact .days,.calendar.theatricalCompact .dates{grid-template-columns:repeat(3,minmax(0,1fr))!important}
 .heroActions{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important}
 .heroAction{min-width:0!important;display:flex!important;align-items:center!important;justify-content:center!important;gap:5px!important;text-align:center!important;padding:10px 6px!important;font-size:11px!important;white-space:normal!important;overflow:visible!important}
 .heroAction:after{position:static!important;flex:0 0 auto;font-size:14px!important;line-height:1}
}
</style><script src="js/screening-model-v7.js"></script>
<style>
.posterMissing:after{content:"NO POSTER";font-size:11px;letter-spacing:.08em;color:#bbb;display:grid;place-items:center;min-height:110px}
/* movie-detail-mobile-overflow-v1 */
@media(max-width:760px){
  html,body{max-width:100%;overflow-x:hidden}
  .modal{max-width:100vw;overflow-x:hidden}
  .sheet{width:100%;max-width:100vw;min-width:0;overflow-x:hidden}
  #detail,#detail>*,.detailSection,.detailTop,.criticBody,.criticPanel,.relatedGroups,.traceGroup{min-width:0;max-width:100%}
  .filmography,.works,.criticMatrix{max-width:100%;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}
  .filmography,.works{touch-action:pan-x}
  .criticMatrixGrid{width:max-content}
}
</style>

<style id="cinemap-brand-v1">
/* Cinemap brandTagline: premium editorial identity */
.brand{
  color:#f4efe5!important;
  font-family:Georgia,"Times New Roman","Yu Mincho","Hiragino Mincho ProN",serif!important;
  font-size:22px!important;
  font-weight:500!important;
  letter-spacing:-.035em!important;
  line-height:.92!important;
  display:inline-flex!important;
  flex-direction:column!important;
  align-items:flex-start!important;
  justify-content:center!important;
  text-decoration:none!important;
  white-space:nowrap!important;
  min-width:max-content;
}
.brand::after{
  content:"EXPLORE CINEMA";
  display:block;
  margin-top:6px;
  padding-left:1px;
  color:#cdbfa9;
  font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Yu Gothic",Meiryo,sans-serif;
  font-size:5.8px;
  font-weight:650;
  line-height:1;
  letter-spacing:.28em;
}
.brandA:after{display:none!important}
.brandTagline{font-family:inherit}
@media(max-width:430px){
  .brand{font-size:20px!important}
  .brand::after{font-size:5.2px;letter-spacing:.22em;margin-top:5px}
}
</style>

<style id="cinemap-brand-image-v3">
/* Approved B brand is a fixed artwork asset. CSS only controls placement/size. */
.gBrand{display:inline-flex!important;align-items:center!important;justify-content:flex-start!important;flex:0 0 auto;min-width:0;text-decoration:none!important;line-height:0}
.gBrandImage{display:block;width:132px;height:auto;max-width:none}
.gNav{height:58px!important;gap:8px!important}
@media(max-width:430px){
  .gNav{height:56px!important;gap:8px!important}
  .gBrandImage{width:132px}
  .gSearchForm{height:33px!important}
}
@media(max-width:370px){.gBrandImage{width:118px}}
</style>
<style id="cinelva-wordmark">
.gBrand{gap:5px!important;line-height:1!important}
.gBrandImage{width:33px!important;height:33px!important;object-fit:contain!important;flex:none}
.gBrandWord{color:#f2dfbb;font:600 21px/1 Georgia,"Times New Roman",serif;letter-spacing:-.045em;white-space:nowrap}
@media(max-width:370px){.gBrandImage{width:29px!important;height:29px!important}.gBrandWord{font-size:18px}}
</style><link rel="stylesheet" href="assets/theme.css?v=20261108-movie-detail-contrast">
<link rel="canonical" href="https://cinelva.app/">
<style id="cinelva-modal-compact-20261017">
@media(max-width:760px){#detail .experienceFitGrid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important}#detail .experienceFitCard{min-width:0!important;padding:10px!important}#detail .experienceFitCard span{flex-wrap:wrap;gap:2px!important}#detail .experienceFitCard small{font-size:10px!important;line-height:1.5!important}#detail .experienceFitCard .small{font-size:10px!important}#detail .experienceFitCard .experienceStars{font-size:11px!important}}
#detail .experienceFitGrid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}#detail .history>summary{list-style:revert;min-height:44px;display:list-item;padding:12px}#detail .history .timelineSection{border:0;padding:10px 0}
</style><style id="cinelva-display-fixes">.experienceFitCard:has(.experienceStars[aria-label^="4"]),.experienceFitCard:has(.experienceStars[aria-label^="5"]){outline:2px solid #d6ae56;outline-offset:-2px;border-radius:12px}html[data-theme="light"] body,body[data-theme="light"]{color:#171717}html[data-theme="light"] .gBrand,body[data-theme="light"] .gBrand{background:transparent!important}html[data-theme="light"] .gBrand img,body[data-theme="light"] .gBrand img{background:transparent!important}</style><style id="cinelva-compact-formats">@media(min-width:400px){.experienceFitGrid{grid-template-columns:repeat(2,minmax(0,1fr))}.experienceFitCard{min-width:0;padding:10px}.experienceFitCard b{font-size:13px}.experienceFitCard small{font-size:11px}}.experienceFitCard.best{outline:2px solid #d6ae56;outline-offset:-2px}body:not(.dark) .gBrand{background:transparent!important}</style><script src="js/cinelva-data-quality.js"></script>
<style id="cinelva-calendar-card-frame-restore">
/* Restore the separation between individual movie tiles without adding tall gaps. */
.calendar .cinelva-rate-wrap{display:flex!important;flex-direction:column!important;gap:4px!important;min-width:0!important;height:100%!important}
.calendar .cinelva-rate-wrap>.card{border:1px solid #38383d!important;border-radius:9px!important;overflow:hidden!important;box-sizing:border-box!important;flex:1 1 auto!important;margin:0!important}
.calendar .cinelva-rate-wrap>.cinelva-rating-controls{margin:0!important;border:1px solid #38383d!important;border-radius:8px!important;flex:0 0 auto!important}
.calendar .cinelva-rate-wrap>.card .body{box-sizing:border-box!important}
</style>
<style id="cinelva-movie-row-alignment">
/* CINELVA shared movie-row alignment: equal columns, card heights and actions. */
.presetShelfGrid,#grid.grid,#grid.rankGrid,.rankGrid,.awardGrid{grid-template-columns:repeat(3,minmax(0,1fr))!important;align-items:stretch!important;grid-auto-flow:row!important;gap:9px!important}
.presetShelfGrid>.cinelva-discover-review-wrap,#grid>.cinelva-discover-review-wrap,#grid>.cinelva-rate-wrap,.rankGrid>.rankReviewWrap,.awardGrid>.awardCard{min-width:0!important;align-self:stretch!important;display:flex!important;flex-direction:column!important;height:100%!important}
.cinelva-discover-review-wrap>.presetCard,.cinelva-discover-review-wrap>.card,.cinelva-rate-wrap>.card,.rankReviewWrap>.rankCard{flex:1 1 auto!important;width:100%!important;min-width:0!important;max-width:none!important}
.presetShelfGrid .presetCardPoster,.cinelva-discover-review-wrap .poster,#grid .cinelva-rate-wrap .poster,.rankGrid .rankCard img,.awardGrid .awardPoster{width:100%!important;aspect-ratio:2/3!important;object-fit:cover!important;overflow:hidden!important}
.presetShelfGrid img,.cinelva-discover-review-wrap .poster img,#grid .cinelva-rate-wrap .poster img{display:block;width:100%;height:100%;object-fit:cover}
.cinelva-discover-review,.rankReviewWrap>[data-rank-review],.awardCard [data-rank-review]{margin-top:auto!important;width:100%!important;min-width:0!important;flex:0 0 auto!important}
.cinelva-rating-controls.cinelva-rating-controls-no-gauge{box-sizing:border-box!important;width:100%!important;min-width:0!important;margin:0!important}
</style><style id="outdoor-film-common-review">.outdoorFilmGrid>.outdoorFilmEntry{min-width:0;display:flex;flex-direction:column}.outdoorFilmEntry>.outdoorFilmItem{flex:1}.outdoorFilmReview{margin-top:auto;min-width:0}.outdoorScreeningTime{font-weight:700;color:#b9cde4}</style><style id="festival-details-list">.cinelvaFestivalDetails{display:grid;gap:12px;margin:20px 0}.cinelvaFestivalDetail{border:1px solid #34373c;background:#14171b;border-radius:10px;padding:14px}.cinelvaFestivalDetail h3{margin:7px 0}.cinelvaFestivalDetail p{margin:7px 0;line-height:1.6;color:#c5c9d0}.cinelvaFestivalDetail a{color:#8bc7ff}</style><script src="js/cinelva-movie-identity.js?v=20261130-movie-info"></script><link rel="stylesheet" href="assets/calendar-now-playing.css"><script src="js/cinelva-now-playing.js?v=20261024-now-playing"></script><script src="js/cinelva-calendar-now-playing.js?v=20261024-label"></script><script src="js/cinelva-official-offers.js?v=20261024-evidence"></script><style id="cinelva-experience-light-readable">
html[data-theme="light"] .experienceFitCard{background:#fffefa!important;color:#242521!important;border:1px solid #d2cbc1!important;box-shadow:0 2px 8px #00000008}
html[data-theme="light"] .experienceFitCard span,html[data-theme="light"] .experienceFitCard b{color:#242521!important}
html[data-theme="light"] .experienceFitCard em{color:#665126!important;background:#f2ece1!important;border:1px solid #c5b18d!important}
html[data-theme="light"] .experienceFitCard small{color:#53564f!important}
html[data-theme="light"] .experienceFitCard i{color:#24628c!important}
html[data-theme="light"] .experienceTheaterLink{background:#f0eae0!important;color:#2f302d!important;border:1px solid #d6cdbf!important}
</style><style id="calendar-movie-card-runtime-and-poster-fallback">.streamMovieRuntime{margin-top:3px;color:var(--muted);font-size:9px;line-height:1.35}.streamMoviePoster.posterMissing::after{content:"ポスター未確認";position:absolute;inset:0;display:grid;place-items:center;padding:8px;color:#a2a2a2;text-align:center;font-size:10px;line-height:1.4;background:#222}</style><style id="calendar-single-poster-size">.calPosters>.cinelva-now-thumb:only-child{width:64px;max-width:100%;align-self:start;margin:0 auto}.calPosters>.cinelva-now-thumb:only-child img{width:100%;height:auto;aspect-ratio:2/3;object-fit:cover}@media(max-width:760px){.calPosters>.cinelva-now-thumb:only-child{grid-column:1/-1;width:min(80%,72px);justify-self:center}.calPosters>.cinelva-now-thumb:only-child img{width:100%;height:auto;aspect-ratio:2/3;object-fit:cover}}</style></head>
<body>


<header class="gTop"><div class="wrap gNav">
 <a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a>
 <form class="gSearchForm" action="search.html" method="get">
  <input class="gSearch" name="search" type="search" placeholder="作品・映画館を検索" autocomplete="off" aria-label="作品・映画館を検索">
  <button class="gSearchBtn" type="submit" aria-label="検索">⌕</button>
 </form>
 <button class="gMenuBtn" id="gMenuBtn" aria-label="メニュー"><span class="gMenuLines" aria-hidden="true"></span></button>
</div></header>
<div class="gDrawerMask" id="gDrawerMask"></div>
<aside class="gDrawer" id="gDrawer">
 <div class="gDrawerHead"><a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><button class="gDrawerClose" id="gDrawerClose" aria-label="閉じる">×</button></div>
 <a href="index.html">カレンダー</a>
 <a href="discover.html">映画を探す</a>
 <a href="streaming.html">配信作品</a>
 <a href="rankings.html">ランキング</a>
 <a href="theaters.html">映画館を探す</a>
 <a href="experience.html">上映方式</a>
 <a href="specials.html">特集・診断</a>
 <a href="my-cinelva/">My Cinelva</a>
 <a href="my-best10.html">My Best 10</a>
 <a href="feedback.html">ご意見・ご要望</a>
</aside>
<main class="wrap">
<section class="hero"><h1>映画カレンダー</h1><div class="heroActions"><a href="discover.html" class="heroAction ghost">映画を探す</a><a href="streaming.html" class="heroAction ghost">劇場公開中・配信中</a><a href="theaters.html#discounts" class="heroAction ghost">映画館の割引比較</a><a href="experience.html" class="heroAction ghost">上映方式</a><a href="rankings.html" class="heroAction ghost">ランキング</a><a href="my-cinelva/" class="heroAction ghost">My Cinelva</a></div></section>
<div class="modeTabs"><button type="button" class="modeTab" data-mode="theatrical" onclick="setMode('theatrical')"> 劇場公開</button><button type="button" class="modeTab active" data-mode="streaming" onclick="setMode('streaming')"> 配信公開</button><button type="button" class="modeTab" data-mode="tv" onclick="setMode('tv')">テレビ放映</button><button type="button" class="modeTab" data-mode="festival" onclick="setMode('festival')">映画祭・イベント</button></div><div class="chips" id="chips"></div>
<section class="section"><div class="sectionHead"><h2>カレンダー</h2><a class="revivalEditorialLink" href="revivals.html">劇場公開の特集：再上映情報 →</a></div><div class="legend" id="legend"></div><div class="calendar"><div class="calHead"><button id="prev">‹</button><strong id="month"></strong><button id="next">›</button></div><div class="days" id="weekdays"><div>月</div><div>火</div><div>水</div><div>木</div><div>金</div><div>土</div><div>日</div></div><div class="dates" id="dates"></div></div></section>
<footer class="wrap small" style="padding:24px 18px 50px;line-height:1.7">This product uses the TMDB API but is not endorsed or certified by TMDB.<br>Streaming availability data is provided via TMDB watch providers and JustWatch.<br><a href="credits.html">Credits / Data Sources</a><br><span id="publicVersion" style="display:inline-block;margin-top:8px;color:#888;font-size:11px">Cinelva</span></footer></main>
<div class="modal" id="modal"><div class="sheet"><button class="close" id="close">×</button><div id="detail"></div></div></div>
<script src="js/calendar-context.js"></script><script src="js/calendar-dedupe.js"></script><script>
const STREAMING_SERVICES=["Netflix","Prime Video","Disney+","U-NEXT","Hulu","Apple TV+","ABEMA","Lemino","WOWOWオンデマンド"];
const services=["すべて","劇場公開",...STREAMING_SERVICES];
let outdoorEvents=[],movies=[],directors={},festivalEvents=[],theaterSchedules={},releaseHistory={records:[]},availabilitySnapshot={movies:{}},filmingLocations={movies:{}};
const savedMode=localStorage.getItem("cinemaNow.mode");
const savedActive=localStorage.getItem("cinemaNow.active");
let active=savedActive||"すべて", mode=["streaming","theatrical","tv","festival","events"].includes(savedMode)?savedMode:"theatrical", view=new Date(),streamRangeStart=null,theatricalRangeStart=null;
if(mode==="events")mode="festival";
const calendarReturn=CinemapCalendarContext.initialCalendar(new URLSearchParams(location.search));if(calendarReturn){mode=calendarReturn.mode;view=new Date(calendarReturn.date+"T12:00:00")}
// Saved filters must never make the calendar appear empty after navigation/UI changes.
if(mode!=="streaming"&&active!=="すべて")active="すべて";
let runtimeMin=0,runtimeMax=0;
const $=s=>document.querySelector(s);
let modalScrollY=0;
function showModal(){modalScrollY=window.scrollY||document.documentElement.scrollTop||0;document.body.style.top="-"+modalScrollY+"px";document.body.classList.add("modalOpen");$("#modal").classList.add("show")}
function hideModal(){document.body.classList.remove("modalOpen");document.body.style.top="";$("#modal").classList.remove("show");window.scrollTo(0,modalScrollY)}
function runtimeOk(m){if(!runtimeMin&&!runtimeMax)return true;let r=Number(m.runtime||0);if(!r)return false;return (!runtimeMin||r>=runtimeMin)&&(!runtimeMax||r<=runtimeMax)}
function onlineOnlyTvChannel(value){const channel=String(value||"").replace(/\s+/g,"").toLowerCase();return /youtube|abema|アニメlive|tver|ネット配信/.test(channel)}
function theatricalCategory(m){return m.special_screening==="asa10"?"午前十時":m.service==="リバイバル上映"?"リバイバル":"通常"}
function filtered(){return movies.filter(m=>{let ok=mode==="streaming"?m.event==="streaming":mode==="theatrical"?(m.event==="theatrical"||m.service==="劇場公開"):mode==="tv"?m.event==="tv":m.event==="festival";let serviceOk=mode==="theatrical"?(active==="すべて"||theatricalCategory(m)===active):(active==="すべて"||m.service===active||(active==="WOWOWオンデマンド"&&m.service==="WOWOW"));return ok&&serviceOk})}
function esc(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function safeCalendarUrl(value){try{const url=new URL(String(value||""));return url.protocol==="https:"&&!url.username&&!url.password?url.href:""}catch{return ""}}
function streamingReleaseServices(){
 const found=[...new Set(movies.filter(m=>m.event==="streaming"&&m.service).map(m=>m.service))];
 const extras=found.filter(s=>!STREAMING_SERVICES.includes(s)&&s!=="WOWOW").sort((a,b)=>a.localeCompare(b,"ja"));
 return [...STREAMING_SERVICES,...extras]
}
function renderChips(){
 let tvPreferred=["日本テレビ","テレビ朝日","TBS","テレビ東京","フジテレビ","NHK総合"];
 let tvFound=[...new Set(movies.filter(m=>m.event==="tv"&&m.service).map(m=>m.service))];
 let tvExtras=tvFound.filter(x=>!tvPreferred.includes(x));
 let ss=mode==="events"?["すべて","東京","神奈川","千葉","その他"]:mode==="streaming"?["すべて",...streamingReleaseServices()]:mode==="theatrical"?["すべて","通常","リバイバル","午前十時"]:mode==="tv"?["すべて",...tvPreferred,...tvExtras]:mode==="festival"?["すべて","国内映画祭","海外映画祭","映画賞","国内イベント","屋外上映"]:["すべて"];
 if(!ss.includes(active))active="すべて";
 $("#chips").innerHTML=ss.map(s=>'<button class="chip '+(s===active?'active':'')+'" data-s="'+esc(s)+'">'+esc(s)+'</button>').join("");
 document.querySelectorAll(".chip").forEach(b=>b.onclick=()=>{active=b.dataset.s;localStorage.setItem("cinemaNow.active",active);render()})
}
function cinelvaCastLinks(names){return (names||[]).filter(Boolean).map(person=>{const name=typeof person==='string'?person:String(person.name||'');const safe=name.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));return '<a href="https://www.themoviedb.org/search/person?query='+encodeURIComponent(name)+'" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" style="color:#cdbef5;text-decoration:underline">'+safe+'</a>';}).join('、')}

function searchMovieResults(){
 let q=normTitle($("#q").value),hasRuntime=!!(runtimeMin||runtimeMax);
 if(!q&&!hasRuntime){$("#searchResults").classList.remove("show");$("#searchResults").innerHTML="";return []}
 let seen=new Set(),rows=[];
 for(let m of movies){
  if(m.event==="festival"||!runtimeOk(m))continue;
  let keys=[m.title,m.original_title,m.director,...(m.cast||[]),...(m.genres||[]),...(m.countries||[])].map(normTitle).filter(Boolean);
  if(q&&!keys.some(k=>k.includes(q)||q.includes(k)))continue;
  let k=m.id?"id:"+m.id:"title:"+normTitle(m.title);
  if(seen.has(k))continue;seen.add(k);rows.push(m)
 }
 rows.sort((a,b)=>q?((normTitle(a.title)===q?0:1)-(normTitle(b.title)===q?0:1)||Number(b.votes||0)-Number(a.votes||0)||a.title.localeCompare(b.title,"ja")):(Number(b.score||0)-Number(a.score||0)||Number(b.votes||0)-Number(a.votes||0)));
 return rows.slice(0,q?16:24)
}
function searchTheaterResults(){
 let q=normTitle($("#q").value);if(!q)return [];
 return theaterDirectory.filter(t=>[t.name,t.prefecture,t.municipality,t.address].map(normTitle).some(k=>k&&k.includes(q))).slice(0,8)
}
function closeSearchFocus(){
 const q=$("#q");
 if(q&&document.activeElement===q)q.blur();
 $("#searchResults").classList.remove("show");
}
let remoteMovieResults=[],remoteSearchTimer=0,remoteSearchSeq=0;
async function fetchRemoteMovieResults(q){
 const seq=++remoteSearchSeq;
 if(!q||q.length<2){remoteMovieResults=[];return}
 try{
  const cfg=await getBackendConfig();if(!cfg||!cfg.enabled||!cfg.base_url)return;
  const base=String(cfg.base_url).replace(/\/$/,"");
  const r=await fetch(base+"/api/movies?q="+encodeURIComponent(q)+"&limit=100",{cache:"no-store"});
  if(!r.ok)return;const d=await r.json();if(seq!==remoteSearchSeq)return;
  remoteMovieResults=[...(d.movies||[]),...(d.external||[])].filter(x=>x&&x.title)
 }catch(e){console.warn("catalog search unavailable",e)}
 if(seq===remoteSearchSeq)renderSearchResults(true)
}
async function openRemoteMovie(m){
 let full=m;
 try{const cfg=await getBackendConfig();if(cfg&&cfg.enabled&&cfg.base_url&&m.tmdbId){const base=String(cfg.base_url).replace(/\/$/,"");const r=await fetch(base+"/api/movie-detail?id="+encodeURIComponent(m.tmdbId),{cache:"no-store"});if(r.ok){const d=await r.json();if(d.movie)full=d.movie}else{console.warn("catalog detail HTTP",r.status)}}}catch(e){console.warn("catalog detail unavailable",e)}
 closeSearchFocus();requestAnimationFrame(()=>openMovie(full))
}
function renderSearchResults(fromRemote=false){
 let rows=searchMovieResults(),theaters=searchTheaterResults(),box=$("#searchResults"),q=$("#q").value.trim(),hasRuntime=!!(runtimeMin||runtimeMax);
 if(!q&&!hasRuntime){box.classList.remove("show");return}
 if(!fromRemote){clearTimeout(remoteSearchTimer);if(q.length>=2)remoteSearchTimer=setTimeout(()=>fetchRemoteMovieResults(q),280);else remoteMovieResults=[]}
 const keys=new Set(rows.map(m=>String(m.tmdbId||m.tmdb_id||m.id||normTitle(m.title))));
 const remote=remoteMovieResults.filter(m=>!keys.has(String(m.tmdbId||m.tmdb_id||m.id||normTitle(m.title)))).slice(0,100);
 let movieHtml=rows.map(m=>'<div class="searchResult" data-mi="'+movies.indexOf(m)+'">'+(m.poster?'<img src="'+m.poster+'" alt="" loading="lazy">':'<div class="searchThumb"></div>')+'<div><b>'+esc(m.title)+'</b><span>'+(m.director?"監督 "+esc(m.director)+" · ":"")+(m.event==="theatrical"?"劇場公開":m.event==="tv"?"TV":m.service||"配信")+(m.date?" · "+m.date:"")+'</span></div></div>').join("");
 let remoteHtml=remote.map((m,i)=>'<div class="searchResult" data-ri="'+i+'">'+(m.poster?'<img src="'+m.poster+'" alt="" loading="lazy">':'<div class="searchThumb"></div>')+'<div><b>'+esc(m.title)+'</b><span>作品カタログ'+((m.year||m.date)?' · '+esc(m.year||String(m.date).slice(0,4)):'')+'</span></div></div>').join("");
 let theaterHtml=theaters.length?'<div class="searchEmpty" style="padding-bottom:5px;color:#bbb;font-weight:800">映画館</div>'+theaters.map(t=>'<a class="searchResult" href="theaters.html?search='+encodeURIComponent(t.name)+'" style="text-decoration:none;color:inherit"><div class="searchThumb" style="aspect-ratio:1;display:grid;place-items:center">▣</div><div><b>'+esc(t.name)+'</b><span>'+esc([t.prefecture,t.municipality].filter(Boolean).join(" "))+'</span></div></a>').join(""):"";
 box.innerHTML=(movieHtml||remoteHtml||theaterHtml)?movieHtml+remoteHtml+theaterHtml:'<div class="searchEmpty">該当する作品・映画館がありません</div>';
 box.classList.add("show");
 document.querySelectorAll(".searchResult[data-mi]").forEach(x=>x.onclick=()=>{closeSearchFocus();requestAnimationFrame(()=>openMovie(movies[+x.dataset.mi]))});
 document.querySelectorAll(".searchResult[data-ri]").forEach(x=>x.onclick=()=>{closeSearchFocus();openRemoteMovie(remote[+x.dataset.ri])})
}
function svcClass(s){return s==="午前十時の映画祭"?"asa10":s==="リバイバル上映"?"revival":s==="劇場公開"?"theatrical":s==="Netflix"?"netflix":s==="Prime Video"?"prime-video":s==="Disney+"?"disney":s==="U-NEXT"?"u-next":s==="Hulu"?"hulu":s==="国内映画祭"?"festival-domestic":s==="海外映画祭"?"festival-overseas":s==="国内イベント"?"event-domestic":s==="映画賞"?"film-award":"tv"}
function popularitySort(a,b){return Number(b.votes||0)-Number(a.votes||0)||Number(b.score||0)-Number(a.score||0)||String(a.title||"").localeCompare(String(b.title||""),"ja")}
function dayMovies(iso){return filtered().filter(m=>m.date===iso).sort(popularitySort)}
function missingPoster(){return '<div class="calMissing" aria-label="画像なし"><svg viewBox="0 0 64 64" role="img" aria-hidden="true"><rect x="8" y="12" width="48" height="40" rx="5" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="23" cy="27" r="5" fill="none" stroke="currentColor" stroke-width="4"/><path d="M12 47l13-13 9 9 7-7 11 11M10 10l44 44" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg></div>'}
const holidayCache=new Map();
function japaneseHolidays(year){
 if(holidayCache.has(year))return holidayCache.get(year);
 let holidays=new Map();
 if(year<2000||year>2099)return holidays;
 const put=(month,day,name)=>{holidays.set(new Date(year,month-1,day).toLocaleDateString("sv-SE"),name)};
 // Legal national holidays (modern calendar); equinox dates are calculated for 2000–2099.
 const nthMonday=(month,n)=>{let first=new Date(year,month-1,1).getDay();return 1+((8-first)%7)+(n-1)*7};
 const equinox=(spring)=>Math.floor((spring?20.8431:23.2488)+0.242194*(year-1980)-Math.floor((year-1980)/4));
 put(1,1,"元日");put(1,nthMonday(1,2),"成人の日");put(2,11,"建国記念の日");
 if(year>=2020)put(2,23,"天皇誕生日");
 put(3,equinox(true),"春分の日");put(4,29,"昭和の日");put(5,3,"憲法記念日");put(5,4,"みどりの日");put(5,5,"こどもの日");
 if(year===2020){put(7,23,"海の日");put(7,24,"スポーツの日");put(8,10,"山の日")}
 else if(year===2021){put(7,22,"海の日");put(7,23,"スポーツの日");put(8,8,"山の日")}
 else{put(7,nthMonday(7,3),"海の日");put(8,11,"山の日");put(10,nthMonday(10,2),"スポーツの日")}
 put(9,nthMonday(9,3),"敬老の日");put(9,equinox(false),"秋分の日");
 put(11,3,"文化の日");put(11,23,"勤労感謝の日");
 // 国民の休日: weekdays sandwiched between two national holidays.
 const original=new Set(holidays.keys());
 for(let d=new Date(year,0,2);d.getFullYear()===year;d.setDate(d.getDate()+1)){
  let key=d.toLocaleDateString("sv-SE");if(holidays.has(key)||d.getDay()===0)continue;
  let prev=new Date(d),next=new Date(d);prev.setDate(prev.getDate()-1);next.setDate(next.getDate()+1);
  if(original.has(prev.toLocaleDateString("sv-SE"))&&original.has(next.toLocaleDateString("sv-SE")))holidays.set(key,"国民の休日");
 }
 // 振替休日: after a Sunday national holiday, the next non-holiday becomes a holiday.
 [...original].sort().forEach(key=>{
  let d=new Date(key+"T00:00:00");if(d.getDay()!==0)return;
  d.setDate(d.getDate()+1);
  while(holidays.has(d.toLocaleDateString("sv-SE")))d.setDate(d.getDate()+1);
  if(d.getFullYear()===year)holidays.set(d.toLocaleDateString("sv-SE"),"振替休日")
 });
 holidayCache.set(year,holidays);
 return holidays
}
function holidayName(d){
 const y=d.getFullYear();
 return japaneseHolidays(y).get([y,String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-"))||""
}
function dayColorClass(d){return holidayName(d)?" holiday":d.getDay()===0?" sunday":d.getDay()===6?" saturday":""}
function monthPageStart(d){
 const first=new Date(d.getFullYear(),d.getMonth(),1),wd=(first.getDay()+6)%7;
 first.setHours(0,0,0,0);first.setDate(first.getDate()-wd);return first
}
function monthPageEnd(d){
 const last=new Date(d.getFullYear(),d.getMonth()+1,0),wd=(last.getDay()+6)%7;
 last.setHours(0,0,0,0);last.setDate(last.getDate()+(6-wd));return last
}
function monthPageWeekCount(d){
 const a=monthPageStart(d),z=monthPageEnd(d);return Math.floor((z-a)/86400000/7)+1
}
function monthVisibleBounds(d){
 return {start:new Date(d.getFullYear(),d.getMonth(),1),end:new Date(d.getFullYear(),d.getMonth()+1,0)}
}
function theatricalMoviesOverlappingWeek(rows,weekStart,weekEnd,monthStart,monthEnd){
 const start=weekStart<monthStart?monthStart:weekStart,end=weekEnd>monthEnd?monthEnd:weekEnd;
 const toISO=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
 return rows.filter(m=>m.date&&m.date<=toISO(end)&&(m.end_date||m.date)>=toISO(start))
}
function currentWeekStart(){
 const d=new Date(),wd=(d.getDay()+6)%7;d.setHours(0,0,0,0);d.setDate(d.getDate()-wd);return d
}
function sameDay(a,b){return a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth()&&a.getDate()===b.getDate()}
function scrollCalendarToCurrentWeek(){}
function streamingGroupOrder(){
 const preferred=streamingReleaseServices();return new Map(preferred.map((x,i)=>[x,i]))
}
function dedupeMorningTenWeek(rows){
 const seen=new Set();
 return rows.filter(m=>{
  if(m.special_screening!=="asa10")return true;
  const key=revivalNorm(morningTenQuery(m.title));
  if(!key)return true;
  if(seen.has(key))return false;
  seen.add(key);
  return true
 })
}
function groupedMovieCards(weekMovies,modeName){
 const groups=new Map();
 for(const m of weekMovies){const key=String(m.date||'');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(m);}
 const entries=[...groups.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
 const rank=modeName==='streaming'?streamingGroupOrder():new Map();
 const service=m=>modeName==='theatrical'?(m.special_screening==='asa10'?'午前十時の映画祭':m.service==='リバイバル上映'?'リバイバル上映':'通常公開'):(m.service||'その他');
 const colorTag=(label,color)=>{
  const rgb=color.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4),light=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2],ink=light>.179?'#111':'#fff';
  return '<div class="streamMovieService" style="background:'+color+';color:'+ink+'">'+label+'</div>';
 };
 return entries.map(([group,rows])=>{
  const sorted=rows.slice().sort((a,b)=>(rank.get(service(a))??999)-(rank.get(service(b))??999)||service(a).localeCompare(service(b),"ja")||popularitySort(a,b));
  const cardGroups=modeName==='streaming'?CinemapCalendarDedupe.groupStreamingWorks(sorted):sorted.map(primary=>({primary,rows:[primary],services:[service(primary)]}));
  let cards=cardGroups.map(cardGroup=>{
   const m=cardGroup.primary;
   let idx=movies.indexOf(m),date=m.date.slice(5).replace("-","/"),hasPeriod=m.end_date&&m.end_date!==m.date;
   const runtimeValue=Number(m.runtime??m.runtime_minutes??m.duration),runtimeLabel=Number.isFinite(runtimeValue)&&runtimeValue>0?runtimeValue+'分':'上映時間未確認';
   if(hasPeriod)date+="〜"+m.end_date.slice(5).replace("-","/");
   if(modeName==="streaming"){
    let avId=globalThis.CinelvaMovieIdentity?.id(m)||m.tmdbId||m.tmdb_id||m.id,av=(availabilitySnapshot.movies||{})[String(avId)],flat=CinelvaDataQuality.availabilityIsFresh(av)?(av.flatrate||av.services||[]):[],rent=CinelvaDataQuality.availabilityIsFresh(av)?(av.rent||[]):[],badges=[...flat.map(s=>"見放題 "+s),...rent.map(s=>"レンタル "+s)].slice(0,3).map(s=>'<span>'+s+'</span>').join("");
    if(!badges){const announced=globalThis.CinelvaOfficialOffers?.verifiedEvent(m);badges=announced?'<span title="公式発表による配信開始日">'+announced.service+' · 配信開始</span>':'<span class="availabilityUnknown">配信先未確認</span>';}
    const serviceTags=cardGroup.services.map(name=>colorTag(name,streamServiceColor(name))).join('');
    return '<article class="streamMovie" data-mi="'+idx+'"><div class="streamMoviePoster" data-now-film-id="'+(globalThis.CinelvaCalendarNowPlaying?.id(m)||'')+'">'+(m.poster?'<img src="'+m.poster+'" alt="'+esc(m.title)+'のポスター" loading="lazy">':missingPoster())+'<span class="streamMovieDate '+(hasPeriod?'isPeriod':'')+'">'+date+'</span></div><div class="streamMovieServices" aria-label="配信サービス">'+serviceTags+'</div>'+(badges?'<div class="streamMovieAvail">'+badges+'</div>':'')+'<div class="streamMovieTitle">'+m.title+'</div><div class="streamMovieRuntime">'+runtimeLabel+'</div></article>'
   }
   let groupName=service(m),kind=groupName==="午前十時の映画祭"?"asa10":groupName==="リバイバル上映"?"revival":"theatrical";
   return '<article class="streamMovie" data-mi="'+idx+'"><div class="streamMoviePoster" data-now-film-id="'+(globalThis.CinelvaCalendarNowPlaying?.id(m)||'')+'">'+(m.poster?'<img src="'+m.poster+'" alt="'+esc(m.title)+'のポスター" loading="lazy">':'<div class="theatricalPosterFallback">'+m.title+'</div>')+'<span class="streamMovieDate '+(hasPeriod?'isPeriod':'')+'">'+date+'</span></div>'+colorTag(groupName,kind==='asa10'?'#c69232':kind==='revival'?'#7d5aa8':'#6b3a3a')+'<div class="streamMovieTitle">'+m.title+'</div><div class="streamMovieRuntime">'+runtimeLabel+'</div></article>'
  }).join("");
  return '<div class="weekGroup'+(cardGroups.length===1?' singleMovieDate':'')+'"><div class="weekGroupHead"><div class="weekGroupTitle">'+group.slice(5).replace('-','/')+'</div><div class="weekGroupCount">'+cardGroups.length+'作品</div></div><div class="streamingWeekMovies">'+cards+'</div></div>'
 }).join("")
}

let outdoorPosterCache={};let outdoorMovieCache={};
async function loadOutdoorEvents(){try{const r=await fetch("data/outdoor-events.json");if(!r.ok)throw Error("outdoor feed");const d=await r.json();outdoorEvents=Array.isArray(d.events)?d.events:[]}catch(e){console.warn("Outdoor event feed failed",e);outdoorEvents=[]}if(mode==="festival")render();hydrateOutdoorPosters().catch(console.warn)}
async function hydrateOutdoorPosters(){let changed=false;for(const e of outdoorEvents){if(!e.movie)continue;const hit=await window.CinelvaMovieIdentity?.fetchOne({title:e.movie,tmdbId:e.tmdb_id||e.tmdbId,year:e.release_year});if(!hit)continue;e.tmdbId=hit.tmdbId;e.poster_url=hit.poster;outdoorMovieCache[e.movie]=hit;changed=true}if(mode==="festival"&&changed)renderOutdoorCalendar()}


function mountCalendarOutdoorReviews(){document.querySelectorAll('[data-outdoor-title]').forEach(el=>{if(el.dataset.gaugeMounted)return;const title=el.dataset.outdoorTitle,id=Number(el.dataset.outdoorId||0),movie=window.CinelvaMovieIdentity?.resolve({title})||{};const found=outdoorMovieCache[title]||movie;const resolved=id||Number(found.tmdbId||found.id||0);if(resolved)window.CinelvaQuickRate?.mountInline(el,{...found,id:resolved,tmdbId:resolved,title:found.title||title})})}
function renderOutdoorCalendar(){
 const cal=document.querySelector(".calendar");
 cal.classList.remove("streamingWeekMode","theatricalCompact");cal.classList.add("festivalMode");
 $("#weekdays").innerHTML="<div>月</div><div>火</div><div>水</div><div>木</div><div>金</div><div>土</div><div>日</div>";
 const groups=new Map();
 for(const e of [...outdoorEvents.map(ev=>({...ev,kind:"屋外上映"})),...festivalEvents.map(ev=>({id:"festival-event:"+ev.title,service:ev.service,scope:ev.scope,visual_url:ev.visual_url,trailer_url:ev.trailer_url,date:ev.date,start_date:ev.date,end_date:ev.end_date||ev.date,name:ev.title,area:/神奈川|横浜|川崎/.test(ev.venue||"")?"神奈川":/千葉|幕張/.test(ev.venue||"")?"千葉":/東京/.test(ev.venue||"")?"東京":"その他",place:ev.venue||"開催地未確認",url:ev.source_url||"",fee:"",movie:"",kind:ev.service||"国内イベント",overview:ev.overview||"",source:ev.source||""}))]){
  if(active!=="すべて"&&active!==e.kind)continue;
  const key=e.event_id||[e.name,e.area,e.place].join("|");
  if(!groups.has(key))groups.set(key,{...e,first:e.start_date||e.date,last:e.end_date||e.date,films:[]});
  const g=groups.get(key);
  if((e.start_date||e.date)<g.first)g.first=e.start_date||e.date;
  if((e.end_date||e.date)>g.last)g.last=e.end_date||e.date;
  if(e.movie)g.films.push(e)
 }
 const all=[...groups.values()].sort((a,b)=>a.first.localeCompare(b.first)||a.name.localeCompare(b.name,"ja"));
 const start=monthPageStart(view),weeks=monthPageWeekCount(view),mo=view.getMonth();
 $("#month").textContent=view.getFullYear()+"年 "+(mo+1)+"月";
 let html="";
 for(let w=0;w<weeks;w++){
  const ws=new Date(start);ws.setDate(start.getDate()+w*7);
  const we=new Date(ws);we.setDate(ws.getDate()+6);
  const shown=all.filter(g=>new Date(g.first+"T00:00:00")<=we&&new Date(g.last+"T00:00:00")>=ws).sort((a,b)=>a.first.localeCompare(b.first));
  const height=40+shown.length*32;
  let cells="";
  for(let k=0;k<7;k++){
   const d=new Date(ws);d.setDate(ws.getDate()+k);
   cells+='<div class="festivalDate '+(d.getMonth()!==mo?'dim':'')+dayColorClass(d)+'" style="grid-column:'+(k+1)+';grid-row:1;min-height:'+height+'px">'+d.getDate()+'</div>'
  }
  const spans=shown.map((g,lane)=>{
   const a=new Date(g.first+"T00:00:00"),z=new Date(g.last+"T00:00:00"),left=a>ws?a:ws,right=z<we?z:we;
   const from=((left.getDay()+6)%7)+1,to=((right.getDay()+6)%7)+2;
   return '<div class="festivalSpan '+(g.kind==="映画賞"?"award":g.kind==="海外映画祭"?"overseas":g.kind==="国内映画祭"?"domestic":"event")+'" data-outdoor="'+esc(encodeURIComponent(g.event_id||g.name))+'" style="grid-column:'+from+' / '+to+';grid-row:1;margin-top:'+(29+lane*32)+'px" title="'+esc(g.name)+'">'+(a<ws?'← ':'')+esc(g.name)+(z>we?' →':'')+'</div>'
  }).join("");
  html+='<div class="festivalWeek '+(sameDay(ws,currentWeekStart())?'isCurrentWeek':'')+'">'+cells+spans+'</div>'
 }
 const y=view.getFullYear(),m=view.getMonth(),min=y+"-"+String(m+1).padStart(2,"0")+"-01",max=y+"-"+String(m+1).padStart(2,"0")+"-"+String(new Date(y,m+1,0).getDate()).padStart(2,"0");
 html+='<div class="outdoorEventList">';
 for(const g of all.filter(g=>g.first<=max&&g.last>=min)){
  const sourceUrl=safeCalendarUrl(g.url),visualUrl=safeCalendarUrl(g.visual_url),trailerUrl=safeCalendarUrl(g.trailer_url);
  html+='<section class="outdoorEventItem"><div class="small">'+esc(g.first)+' 〜 '+esc(g.last)+' · '+esc(g.kind)+(g.area?' · '+esc(g.area):'')+'</div><h3>'+esc(g.name)+'</h3><div class="small">'+esc(g.place)+'</div>'+(g.overview?'<p class="small">'+esc(g.overview)+'</p>':'')+(sourceUrl?'<a href="'+esc(sourceUrl)+'" target="_blank" rel="noopener noreferrer">公式情報 ↗</a>':'');
  if(visualUrl)html+='<img src="'+esc(visualUrl)+'" alt="" loading="lazy" style="max-width:100%;max-height:180px;object-fit:contain">';
  if(trailerUrl)html+='<a href="'+esc(trailerUrl)+'" target="_blank" rel="noopener noreferrer">予告編を見る ↗</a>';
  const awardOrg=festivalAwardOrg(g.name);if(awardOrg)html+='<a href="rankings.html?axis=awards&year='+encodeURIComponent(g.first.slice(0,4))+'&award='+encodeURIComponent(awardOrg)+'">受賞作品を見る</a>';
  if(g.films.length){
   html+='<div class="outdoorFilmGrid">';
   for(const film of g.films){
    const name=String(film.movie||''),date=film.date||'日付未発表',time=film.time||film.start_time||'開始時刻未発表',id=Number(film.tmdb_id||film.tmdbId||0),poster=safeCalendarUrl(window.CinelvaMovieIdentity?.normalizePoster(film.poster_url)||'');
    html+='<div class="outdoorFilmEntry"><a class="outdoorFilmItem" data-now-film-id="'+esc(globalThis.CinelvaCalendarNowPlaying?.id({id})||'')+'" href="search.html?'+(id?'id='+encodeURIComponent(id)+'&':'')+'search='+encodeURIComponent(name)+'">'+(poster?'<img loading="lazy" src="'+esc(poster)+'" alt="">':'<div class="outdoorFilmPlaceholder">POSTER</div>')+'<span>'+esc(name)+'</span><span class="outdoorScreeningTime">'+esc(date)+' · '+esc(time)+'</span></a><div class="outdoorFilmReview" data-outdoor-title="'+esc(name)+'" data-outdoor-id="'+(id||'')+'"></div></div>'
   }
   html+='</div>'
  }
  html+='</section>'
 }
 html+='</div>';
 $("#dates").innerHTML=html;
 mountCalendarOutdoorReviews();
 document.querySelectorAll("[data-outdoor]").forEach(el=>el.onclick=()=>{const key=decodeURIComponent(el.dataset.outdoor);const group=all.find(g=>(g.event_id||g.name)===key);const target=[...document.querySelectorAll(".outdoorEventItem")].find(x=>x.querySelector("h3")?.textContent===group?.name);if(target)target.scrollIntoView({behavior:"smooth",block:"center"});else if(group?.service){const ev=festivalEvents.find(ev=>ev.title===group.name&&ev.date===group.first);if(ev)openMovie({...ev,start_date:ev.date,event:"festival"})}})
}

function renderCal(){if(mode==="festival"||mode==="events"){renderOutdoorCalendar();return;}
 let calendarPriorityBudget=12;
 function calendarThumbUrl(url){return String(url||"").replace(/\/(?:original|w780|w500|w342)\//,"/w185/")}
 function calendarImg(url){let priority=calendarPriorityBudget>0;calendarPriorityBudget--;return '<img src="'+calendarThumbUrl(url)+'" alt="" loading="'+(priority?'eager':'lazy')+'" decoding="async"'+(priority?' fetchpriority="high"':'')+'>'}

 let y=view.getFullYear(),mo=view.getMonth();
 $("#month").textContent=y+"年 "+(mo+1)+"月";
 let cal=document.querySelector(".calendar");
 cal.classList.remove("theatricalWeekMode");
 let first=new Date(y,mo,1),offset=(first.getDay()+6)%7,start=new Date(y,mo,1-offset);
 function isoOf(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
 function groupHtml(ms,dateKey,maxThumbs){
  let grouped={};ms.forEach(m=>{let k=m.service||"劇場公開";(grouped[k]||(grouped[k]=[])).push(m)});
  return Object.entries(grouped).map(([svc,arr])=>{
   arr.sort(popularitySort);let shown=arr.slice(0,maxThumbs);let thumbs=shown.map(m=>'<span class="cinelva-now-thumb" data-now-film-id="'+(globalThis.CinelvaCalendarNowPlaying?.id(m)||'')+'">'+(m.poster?calendarImg(m.poster):missingPoster())+'</span>').join("");
   let hidden=Math.max(0,arr.length-maxThumbs);
   return '<div class="calGroup '+svcClass(svc)+'" data-date="'+dateKey+'" title="'+svc+' '+arr.length+'作品"><span class="calTotal">'+arr.length+'</span><div class="calPosters">'+thumbs+'</div>'+(hidden?'<span class="calHidden">+'+hidden+'</span>':'')+'</div>'
  }).join("")
 }
 if(mode==="streaming"){
  cal.classList.remove("theatricalCompact");cal.classList.remove("festivalMode");cal.classList.remove("streamingWeekMode");cal.classList.add("streamingWeekMode");
  $("#weekdays").innerHTML="";
  if(!streamRangeStart)streamRangeStart=monthPageStart(view);let firstWeek=new Date(streamRangeStart),lastDay=monthPageEnd(view),weekCount=monthPageWeekCount(view);
  $("#month").textContent=view.getFullYear()+"年 "+(view.getMonth()+1)+"月 · "+(firstWeek.getMonth()+1)+"/"+firstWeek.getDate()+" 〜 "+(lastDay.getMonth()+1)+"/"+lastDay.getDate();
  let out='<div class="streamingWeeks">';
  for(let w=0;w<weekCount;w++){
   let ws=new Date(firstWeek);ws.setDate(firstWeek.getDate()+w*7);
   let we=new Date(ws);we.setDate(ws.getDate()+6);
   let weekMovies=filtered().filter(m=>{
    let d=new Date(m.date+"T00:00:00");
    return m.event==="streaming"&&d>=ws&&d<=we
   }).sort((a,b)=>a.date.localeCompare(b.date)||popularitySort(a,b));
   let groups=groupedMovieCards(weekMovies,"streaming"),isCurrent=sameDay(ws,currentWeekStart()),workCount=CinemapCalendarDedupe.groupStreamingWorks(weekMovies).length;
   out+='<section class="streamingWeekBlock '+(isCurrent?'isCurrentWeek':'')+'"><div class="streamingWeekLabel">'+(ws.getMonth()+1)+'/'+ws.getDate()+' 〜 '+(we.getMonth()+1)+'/'+we.getDate()+' · '+workCount+'作品</div><div class="streamingWeekFrame">'+(groups?'<div class="weekGroups">'+groups+'</div>':'<div class="small">この週の配信開始作品はありません</div>')+'</div></section>'
  }
  out+='</div>';
  $("#dates").innerHTML=out;
  document.querySelectorAll(".streamMovie").forEach(x=>x.onclick=()=>openMovie(movies[+x.dataset.mi]))
  return;
 }
 if(mode==="tv"){
  cal.classList.remove("theatricalCompact");cal.classList.remove("festivalMode");cal.classList.remove("streamingWeekMode");cal.classList.add("streamingWeekMode");
  $("#weekdays").innerHTML="";
  let firstWeek=monthPageStart(view),lastDay=monthPageEnd(view),weekCount=monthPageWeekCount(view);
  $("#month").textContent=view.getFullYear()+"年 "+(view.getMonth()+1)+"月 · "+(firstWeek.getMonth()+1)+"/"+firstWeek.getDate()+" 〜 "+(lastDay.getMonth()+1)+"/"+lastDay.getDate();
  let out='<div class="streamingWeeks">';
  for(let w=0;w<weekCount;w++){
   let ws=new Date(firstWeek);ws.setDate(firstWeek.getDate()+w*7);
   let we=new Date(ws);we.setDate(ws.getDate()+6);
   let weekMovies=filtered().filter(m=>{
    let d=new Date(m.date+"T00:00:00");
    return m.event==="tv"&&d>=ws&&d<=we
   }).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||"").localeCompare(b.time||"")||a.title.localeCompare(b.title,"ja"));
   let cards=weekMovies.map(m=>{
    let idx=movies.indexOf(m),date=m.date.slice(5).replace("-","/");
    let status=m.terrestrial_first===true?'<span class="tvFirstBadge">初</span><span>地上波初</span>':m.terrestrial_first===false?'<span class="tvStatusMuted">以前にも放映あり</span>':'<span class="tvStatusMuted">初放送未確認</span>';
    return '<article class="tvMovie" data-mi="'+idx+'"><div class="tvMoviePoster" data-now-film-id="'+(globalThis.CinelvaCalendarNowPlaying?.id(m)||'')+'">'+(m.poster?calendarImg(m.poster):missingPoster())+'</div><div class="tvMovieBody"><div class="tvMovieTop"><span class="tvMovieDate">'+date+'</span><span class="tvMovieTime">'+(m.time||"時間未確認")+'</span></div><div class="tvMovieChannel" style="background:'+tvChannelColor(m.service)+';color:#fff">'+(m.service||"放送局未確認")+'</div><div class="tvMovieProgram">'+(m.program||"番組名未確認")+'</div><div class="tvMovieTitle">'+m.title+'</div><div class="tvMovieStatus">'+status+'</div></div></article>'
   }).join("");
   out+='<section class="streamingWeekBlock '+(sameDay(ws,currentWeekStart())?'isCurrentWeek':'')+'"><div class="streamingWeekLabel">'+(ws.getMonth()+1)+'/'+ws.getDate()+' 〜 '+(we.getMonth()+1)+'/'+we.getDate()+' · '+weekMovies.length+'作品</div><div class="streamingWeekFrame">'+(cards?'<div class="tvWeekMovies">'+cards+'</div>':'<div class="small">この週の映画放映予定はありません</div>')+'</div></section>'
  }
  out+='</div>';
  $("#dates").innerHTML=out;
  document.querySelectorAll(".tvMovie").forEach(x=>x.onclick=()=>openMovie(movies[+x.dataset.mi]))
  return;
 }
 if(mode==="festival"){
  cal.classList.remove("theatricalCompact");cal.classList.remove("streamingWeekMode");cal.classList.add("festivalMode");
  $("#weekdays").innerHTML="<div>月</div><div>火</div><div>水</div><div>木</div><div>金</div><div>土</div><div>日</div>";
  let out="",now=new Date();
  for(let w=0,weekCount=monthPageWeekCount(view);w<weekCount;w++){
   let ws=new Date(start);ws.setDate(start.getDate()+w*7);
   let we=new Date(ws);we.setDate(ws.getDate()+6);
   let activeEvents=festivalEvents.filter(ev=>ev.service!=="国内イベント"&&(active==="すべて"||ev.service===active)).filter(ev=>{
    let a=new Date(ev.date+"T00:00:00"),z=new Date((ev.end_date||ev.date)+"T00:00:00");
    return a<=we&&z>=ws
   }).sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title));
   let height=40+activeEvents.length*32;
   let cells="";
   for(let k=0;k<7;k++){
    let d=new Date(ws);d.setDate(ws.getDate()+k);
    cells+='<div class="festivalDate '+(d.getMonth()!==mo?'dim':'')+(d.toDateString()===now.toDateString()?' today':'')+dayColorClass(d)+'" style="grid-column:'+(k+1)+';grid-row:1;min-height:'+height+'px">'+d.getDate()+'</div>'
   }
   let spans=activeEvents.map((ev,lane)=>{
    let a=new Date(ev.date+"T00:00:00"),z=new Date((ev.end_date||ev.date)+"T00:00:00"),continued=a<ws;
    let segStart=a>ws?a:ws,segEnd=z<we?z:we;
    let colStart=((segStart.getDay()+6)%7)+1,colEnd=((segEnd.getDay()+6)%7)+2;
    let klass=ev.service==="映画賞"?"award":ev.scope==="overseas"?"overseas":ev.service==="国内イベント"?"event":"domestic";
    let firstSeg=a>=ws&&a<=we;
    return '<div class="festivalSpan '+klass+(firstSeg?'':' cont')+'" data-event-title="'+encodeURIComponent(ev.title)+'" style="grid-column:'+colStart+' / '+colEnd+';grid-row:1;margin-top:'+(29+lane*32)+'px" title="'+ev.title+'">'+(firstSeg?ev.title:ev.title+'（継続）')+'</div>'
   }).join("");
   out+='<div class="festivalWeek '+(sameDay(ws,currentWeekStart())?'isCurrentWeek':'')+'">'+cells+spans+'</div>'
  }
  const visible=festivalEvents.filter(ev=>ev.service!=="国内イベント"&&(active==="すべて"||ev.service===active)&&ev.date<=view.getFullYear()+"-"+String(view.getMonth()+1).padStart(2,"0")+"-"+String(new Date(view.getFullYear(),view.getMonth()+1,0).getDate()).padStart(2,"0")&&(ev.end_date||ev.date)>=view.getFullYear()+"-"+String(view.getMonth()+1).padStart(2,"0")+"-01");
  const escapeEvent=x=>String(x||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  out+='<div class="cinelvaFestivalDetails">'+visible.map(ev=>'<article class="cinelvaFestivalDetail"><div class="small">'+escapeEvent(ev.date)+(ev.end_date&&ev.end_date!==ev.date?' 〜 '+escapeEvent(ev.end_date):'')+' · '+escapeEvent(ev.service)+'</div><h3>'+escapeEvent(ev.title)+'</h3><p>'+escapeEvent(ev.venue||"会場未発表")+'</p>'+(ev.overview?'<p>'+escapeEvent(ev.overview)+'</p>':'')+(ev.source_url?'<a href="'+escapeEvent(ev.source_url)+'" target="_blank" rel="noopener noreferrer">公式情報 ↗</a>':'')+'</article>').join("")+'</div>';
  $("#dates").innerHTML=out;
  document.querySelectorAll(".festivalSpan").forEach(x=>x.onclick=()=>{
   let title=decodeURIComponent(x.dataset.eventTitle),m=festivalEvents.find(e=>e.title===title);
   if(m)openMovie({...m,start_date:m.date,event:"festival"})
  });
  return;
 }
 if(mode==="theatrical"){
  cal.classList.remove("theatricalCompact");cal.classList.remove("festivalMode");cal.classList.add("streamingWeekMode","theatricalWeekMode");
  $("#weekdays").innerHTML="";
  if(!theatricalRangeStart)theatricalRangeStart=monthPageStart(view)
  let firstWeek=new Date(theatricalRangeStart),lastDay=monthPageEnd(view),weekCount=monthPageWeekCount(view),monthBounds=monthVisibleBounds(view);
  $("#month").textContent=view.getFullYear()+"年 "+(view.getMonth()+1)+"月 · "+(monthBounds.start.getMonth()+1)+"/"+monthBounds.start.getDate()+" 〜 "+(monthBounds.end.getMonth()+1)+"/"+monthBounds.end.getDate();
  let out='<div class="streamingWeeks">';
  for(let w=0;w<weekCount;w++){
   let ws=new Date(firstWeek);ws.setDate(firstWeek.getDate()+w*7);
   let we=new Date(ws);we.setDate(ws.getDate()+6);
   const visibleStart=ws<monthBounds.start?monthBounds.start:ws,visibleEnd=we>monthBounds.end?monthBounds.end:we;
   let weekMovies=theatricalMoviesOverlappingWeek(filtered(),ws,we,monthBounds.start,monthBounds.end).filter(m=>{
    return CinemapCalendarDedupe.inFirstVisibleWeek(m,isoOf(ws),isoOf(we),isoOf(monthBounds.start))
   });
   weekMovies=dedupeMorningTenWeek(weekMovies).sort((a,b)=>a.date.localeCompare(b.date)||popularitySort(a,b));
   let groups=groupedMovieCards(weekMovies,"theatrical"),isCurrent=sameDay(ws,currentWeekStart());
   out+='<section class="streamingWeekBlock '+(isCurrent?'isCurrentWeek':'')+'"><div class="streamingWeekLabel">'+(visibleStart.getMonth()+1)+'/'+visibleStart.getDate()+' 〜 '+(visibleEnd.getMonth()+1)+'/'+visibleEnd.getDate()+' · '+weekMovies.length+'作品</div><div class="streamingWeekFrame">'+(groups?'<div class="weekGroups">'+groups+'</div>':'<div class="small">この週の劇場公開作品はありません</div>')+'</div></section>'
  }
  out+='</div>';
  $("#dates").innerHTML=out;
  document.querySelectorAll(".streamMovie").forEach(x=>x.onclick=()=>openMovie(movies[+x.dataset.mi]))
  return;
 }
 cal.classList.remove("theatricalCompact");cal.classList.remove("festivalMode");
 $("#weekdays").innerHTML="<div>月</div><div>火</div><div>水</div><div>木</div><div>金</div><div>土</div><div>日</div>";
 let out="",gridDays=monthPageWeekCount(view)*7;
 for(let i=0;i<gridDays;i++){
  let d=new Date(start);d.setDate(start.getDate()+i);
  let iso=isoOf(d),ms=dayMovies(iso),now=new Date(),today=d.toDateString()===now.toDateString();
  let groupsHtml=groupHtml(ms,iso,9);
  out+='<div class="day '+(d.getMonth()!==mo?'dim':'')+(today?' today':'')+dayColorClass(d)+'" data-date="'+iso+'"><b>'+d.getDate()+'</b>'+(groupsHtml?'<div class="calGroups">'+groupsHtml+'</div>':'')+'</div>'
 }
 $("#dates").innerHTML=out;
 document.querySelectorAll(".calGroup[data-date]").forEach(x=>x.onclick=e=>{e.stopPropagation();openDay(x.dataset.date)});
 document.querySelectorAll(".day[data-date]").forEach(x=>x.onclick=()=>openDay(x.dataset.date))
}
function openDateRange(csv){
 let dates=csv.split(","),ms=dates.flatMap(d=>dayMovies(d));
 if(!ms.length)return;
 $("#detail").innerHTML='<p class="eyebrow">'+dates[0]+' 〜 '+dates[dates.length-1]+'</p><h2 style="font-size:26px;line-height:1.2;font-weight:800">月〜木の劇場公開</h2>'+ms.map(m=>'<article class="dayMovie" data-mi="'+movies.indexOf(m)+'" style="padding:14px 0;border-top:1px solid var(--line);cursor:pointer;display:grid;grid-template-columns:64px 1fr;gap:11px">'+(m.poster?'<img src="'+m.poster+'" style="width:64px;aspect-ratio:2/3;object-fit:cover;border-radius:7px;background:#222">':'<div style="width:64px;aspect-ratio:2/3;background:#222;border-radius:7px"></div>')+'<div><b style="font-size:17px;line-height:1.3">'+m.title+'</b><div class="meta"><span class="tag theatrical">劇場公開</span><span class="tag">'+m.date+'</span><span class="tag score">見た人の評価（TMDB） '+(Number(m.score)>0?(Number(m.score)/2).toFixed(1)+' / 5.0':'評価なし')+'</span></div></div></article>').join("");
 showModal();
 document.querySelectorAll(".dayMovie").forEach(x=>x.onclick=()=>openMovie(movies[+x.dataset.mi]))
}
function openDay(iso){let ms=dayMovies(iso);if(!ms.length)return;$("#detail").innerHTML='<p class="eyebrow">'+iso+' の新着</p><h2 style="font-size:26px;line-height:1.2;font-weight:800">作品一覧</h2>'+ms.map(m=>'<article class="dayMovie" data-mi="'+movies.indexOf(m)+'" style="padding:14px 0;border-top:1px solid var(--line);cursor:pointer;display:grid;grid-template-columns:64px 1fr;gap:11px">'+(m.poster?'<img src="'+m.poster+'" style="width:64px;aspect-ratio:2/3;object-fit:cover;border-radius:7px;background:#222">':'<div style="width:64px;aspect-ratio:2/3;background:#222;border-radius:7px"></div>')+'<div><b style="font-size:17px;line-height:1.3">'+m.title+'</b>'+(m.event==="tv"&&m.program?'<div class="small" style="margin-top:5px;font-weight:700;color:#d7d9df">'+m.program+'</div>':'')+(m.event==="festival"&&m.venue?'<div class="small" style="margin-top:5px;color:#d7d9df">'+m.venue+'</div>':'')+'<div class="meta"><span class="tag '+svcClass(m.service)+'">'+m.service+'</span><span class="tag">'+m.date+(m.event==="tv"&&m.time?' '+m.time:'')+'</span>'+(m.event==="tv"?'<span class="tag '+(m.terrestrial_first===true?'tv-first':m.terrestrial_first===false?'tv-repeat':'tv-unknown')+'">'+(m.terrestrial_first===true?'地上波初':m.terrestrial_first===false?'再放送':'初放送未確認')+'</span>':'')+'<span class="tag score">見た人の評価（TMDB） '+(Number(m.score)>0?(Number(m.score)/2).toFixed(1)+' / 5.0':'評価なし')+'</span>'+'<a class="tag" target="_blank" rel="noopener noreferrer" href="https://filmarks.com/search/movies?q='+encodeURIComponent(m.title)+'" onclick="event.stopPropagation()">Filmarksでこの作品を検索</a>'+'</div><div class="small" style="margin-top:7px;line-height:1.55">'+(m.director?'監督：'+m.director+'<br>':'')+(m.cast&&m.cast.length?'出演：'+cinelvaCastLinks(m.cast.slice(0,3))+'<br>':'')+((m.countries&&m.countries.length)||(m.genres&&m.genres.length)||m.runtime?'<span>'+(m.countries&&m.countries.length?m.countries.join(' / '):'')+(m.genres&&m.genres.length?' ・ '+m.genres.slice(0,2).join(' / '):'')+(m.runtime?' ・ '+m.runtime+'分':'')+'</span>':'')+'</div>'+(m.overview?'<div class="small" style="margin-top:7px;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">'+m.overview+'</div>':'')+'</div></article>').join("");showModal();document.querySelectorAll(".dayMovie").forEach(x=>x.onclick=()=>openMovie(movies[+x.dataset.mi]))}
function related(m){let key=normTitle(m.title),alt=normTitle(m.original_title||"");return movies.filter(x=>(m.id&&x.id&&String(m.id)===String(x.id))||(!(m.id&&x.id)&&((key&&normTitle(x.title)===key)||(alt&&normTitle(x.title)===alt))))}
function normTitle(s){return (s||"").toLowerCase().normalize("NFKC").replace(/[\s　・･:：!！?？「」『』【】\[\]()（）\-―ー]/g,"")}
const PREFECTURES=["北海道","青森県","岩手県","宮城県","秋田県","山形県","福島県","茨城県","栃木県","群馬県","埼玉県","千葉県","東京都","神奈川県","新潟県","富山県","石川県","福井県","山梨県","長野県","岐阜県","静岡県","愛知県","三重県","滋賀県","京都府","大阪府","兵庫県","奈良県","和歌山県","鳥取県","島根県","岡山県","広島県","山口県","徳島県","香川県","愛媛県","高知県","福岡県","佐賀県","長崎県","熊本県","大分県","宮崎県","鹿児島県","沖縄県"];
let selectedTheaterPrefecture=localStorage.getItem("cinema-theater-prefecture")||"神奈川県";
let theaterExpanded=false,detailMovie=null;
function theaterPrefecture(x){
 if(x.prefecture&&PREFECTURES.includes(x.prefecture))return x.prefecture;
 let area=x.area||"",name=x.theater||x.name||"";
 for(let p of PREFECTURES)if(area.startsWith(p)||area.startsWith(p.replace(/[都府県]$/,"")))return p;
 if(area.startsWith("東京"))return "東京都";
 if(area.startsWith("神奈川"))return "神奈川県";
 if(area.startsWith("大阪"))return "大阪府";
 if(area.startsWith("京都"))return "京都府";
 if(area.startsWith("北海道"))return "北海道";
 return ""
}
function setTheaterPrefecture(p){
 if(!PREFECTURES.includes(p))return;
 selectedTheaterPrefecture=p;theaterExpanded=false;
 try{localStorage.setItem("cinema-theater-prefecture",p)}catch(e){}
 let el=document.getElementById("theaterResult");
 if(el&&detailMovie)el.innerHTML=theaterScheduleHtml(detailMovie)
}
function showMoreTheaters(){
 theaterExpanded=true;
 let el=document.getElementById("theaterResult");
 if(el&&detailMovie)el.innerHTML=theaterScheduleHtml(detailMovie)
}
function theaterScheduleHtml(m){
 // theater-official-links-v2: static, dependency-free renderer to avoid breaking detail view.
 return '<div class="theaterOfficialOnly"><p class="small">Cinelva内では一部劇場だけの上映時刻は表示していません。</p><strong>上映時間を公式サイトで確認</strong><div class="links"><a href="https://www.tohotheater.jp/" target="_blank" rel="noopener noreferrer">TOHOシネマズ</a><a href="https://www.aeoncinema.com/" target="_blank" rel="noopener noreferrer">イオンシネマ</a><a href="https://www.unitedcinemas.jp/" target="_blank" rel="noopener noreferrer">ユナイテッド・シネマ</a><a href="https://www.smt-cinema.com/" target="_blank" rel="noopener noreferrer">MOVIX／ピカデリー</a><a href="https://tjoy.jp/" target="_blank" rel="noopener noreferrer">T・ジョイ</a><a href="https://109cinemas.net/" target="_blank" rel="noopener noreferrer">109シネマズ</a></div></div>';
}

function movieTimelineHtml(m){
 const items=[],seen=new Set(),av=(availabilitySnapshot.movies||{})[String(globalThis.CinelvaMovieIdentity?.id(m)||m.tmdbId||m.tmdb_id||m.id)];
 const add=(date,type,label,detail,source,note,status)=>{
  if(!date)return;
  const k=[date,type,label,detail].join("|");if(seen.has(k))return;seen.add(k);
  items.push({date,type,label,detail:detail||"",source:source||"",note:note||"",status:status||""})
 };
 related(m).forEach(x=>{
  if(x.event==="theatrical"||x.service==="劇場公開")add(x.date,"theatrical","劇場公開",x.service==="劇場公開"?"国内劇場公開データ":x.service,x.source_url,"カレンダー掲載データ","listed");
  else if(x.event==="streaming")add(x.date,"streaming","配信開始",x.service,x.source_url,"カレンダー掲載データ","listed");
  else if(x.event==="tv")add(x.date,"tv","TV放映",[(x.program||x.service),x.time].filter(Boolean).join(" · "),x.source_url,"カレンダー掲載データ","listed");
 });
 const key=normTitle(m.title),alt=normTitle(m.original_title||"");
 (releaseHistory.records||[]).filter(x=>{
   if(m.id&&x.id&&String(m.id)===String(x.id))return true;
   let t=normTitle(x.title),o=normTitle(x.original_title||"");
   return t===key||(alt&&t===alt)||(o&&(o===key||o===alt))
 }).forEach(r=>{
   const confirmed=r.record_type==="放送局の公式過去番組ページ";
   const type=r.kind==="tv"?"tv":r.kind==="streaming"?"streaming":"theatrical";
   const label=type==="tv"?"TV放映":type==="streaming"?"配信開始":"劇場公開";
   add(r.date,type,label,[r.service,r.program,r.time].filter(Boolean).join(" · "),r.source_url,confirmed?"公式の過去記録":"当時掲載された予定・公開日",confirmed?"confirmed":"scheduled")
 });
 if(av&&av.checked_at){
   const d=String(av.checked_at).slice(0,10),services=[...(av.flatrate||av.services||[]),...(av.rent||[]),...(av.buy||[])];
   if(services.length)add(d,"availability","配信先の観測履歴",[...new Set(services)].join(" / "),av.source_url,"観測日であり配信開始日ではありません","observed");
 }
 items.sort((a,b)=>a.date.localeCompare(b.date)||a.type.localeCompare(b.type));
 const flat=CinelvaDataQuality.availabilityIsFresh(av)?(av.flatrate||av.services||[]):[],rent=CinelvaDataQuality.availabilityIsFresh(av)?(av.rent||[]):[],buy=CinelvaDataQuality.availabilityIsFresh(av)?(av.buy||[]):[];
 const nowRows=[flat.length?'<b>見放題</b> '+flat.join(" / "):"",rent.length?'<b>レンタル</b> '+rent.join(" / "):"",buy.length?'<b>購入</b> '+buy.join(" / "):""].filter(Boolean);
 const upcoming=related(m).filter(x=>x.event==="tv"&&x.date>=new Date().toLocaleDateString("sv-SE")).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,3);
 const nowHtml='<div class="timelineNow"><div><strong>配信先の観測情報</strong><span>'+(nowRows.length?nowRows.join('<br>'):'配信先を確認できていません')+'</span></div><div><strong>次のTV放映</strong><span>'+(upcoming.length?upcoming.map(x=>(x.program||x.service)+' '+x.date+(x.time?' '+x.time:'')).join('<br>'):'放映予定を確認できていません')+'</span></div></div>';
 if(!items.length)return '<section class="detailSection history timelineSection"><div class="timelineHead"><div><p class="eyebrow">NOW / HISTORY</p><h3>公開・配信・放送の履歴</h3></div></div>'+nowHtml+'<div class="small" style="margin-top:10px">出典または観測記録を確認できる履歴がまだありません。</div></section>';
 const typeName={theatrical:"THEATER",streaming:"STREAMING",tv:"TV",availability:"NOW"};
 return '<section class="detailSection history timelineSection"><div class="timelineHead"><div><p class="eyebrow">NOW / HISTORY</p><h3>公開・配信・放送の履歴</h3></div><span class="small">'+items.length+' records</span></div>'+nowHtml+'<div class="movieTimeline">'+items.map(x=>'<div class="timelineItem"><div class="timelineRail"><i></i></div><div class="timelineBody"><div class="timelineMeta"><time>'+x.date+'</time><span>'+typeName[x.type]+'</span></div><b>'+x.label+'</b>'+(x.detail?'<div class="small">'+x.detail+'</div>':'')+'<div class="timelineNote small">'+x.note+(x.source?' · <a target="_blank" rel="noopener noreferrer" href="'+x.source+'">出典</a>':'')+'</div></div></div>').join("")+'</div><p class="small timelineCaution">予定データ・過去の実施記録・現在の配信状況の観測を区別しています。観測日は配信開始日を意味しません。</p></section>'
}
function movieHistoryHtml(m){
 const rows=(releaseHistory.records||[]),key=normTitle(m.title),alt=normTitle(m.original_title||"");
 const matches=rows.filter(x=>{
  if(m.id&&x.id&&String(m.id)===String(x.id))return true;
  let t=normTitle(x.title),o=normTitle(x.original_title||"");
  return t===key||(alt&&t===alt)||(o&&(o===key||o===alt))
 }).sort((a,b)=>b.date.localeCompare(a.date));
 if(!matches.length)return '<div class="small">出典を確認できた過去の掲載記録はありません。</div>';
 const types={tv:"TV放映予定",streaming:"配信開始予定",theatrical:"国内劇場公開予定"};
 return '<div class="historyList">'+matches.slice(0,25).map(r=>{
  let label=r.record_type==="放送局の公式過去番組ページ"?"TV過去番組記録":(types[r.kind]||"公開予定");
  let src=r.source_url?'<a href="'+r.source_url+'" target="_blank" rel="noopener noreferrer">出典</a>':'';
  return '<div class="historyEntry"><b>'+r.date+'　'+label+'</b><div>'+(r.service||"")+(r.time?'　'+r.time:'')+(r.program?'　'+r.program:'')+'</div><small>'+(r.record_type==="放送局の公式過去番組ページ"?"放送局の公式過去番組ページ。":"当時掲載された予定・公開日。実施確認ではありません。")+' '+src+'</small></div>'
 }).join("")+'</div>'
}
function availabilityHtml(m){
 const info=(availabilitySnapshot.movies||{})[String(globalThis.CinelvaMovieIdentity?.id(m)||m.tmdbId||m.tmdb_id||m.id)];
 const announced=globalThis.CinelvaOfficialOffers?.verifiedEvent(m),announcement=announced?'<div class="small">'+announced.date+' · '+announced.service+' 配信開始（公式発表）。現在の配信状況とは別の予定情報です。</div>':'';
 if(!info||!info.checked_at)return announcement+'<div class="small">直近の配信状況は確認待ちです。</div>';
 if(!CinelvaDataQuality.availabilityIsFresh(info))return '<div class="small">配信情報は更新確認が必要です。最終観測：'+String(info.checked_at).slice(0,10)+' UTC。 <a target="_blank" rel="noopener noreferrer" href="https://www.themoviedb.org/movie/'+encodeURIComponent(String(m.id))+'/watch?locale=JP">配信元で確認</a></div>';
 let f=info.flatrate||info.services||[],r=info.rent||[],b=info.buy||[];
 let rows=(f.length?'<div><b>見放題：</b>'+f.join(" / ")+'</div>':'')+(r.length?'<div style="margin-top:5px"><b>レンタル：</b>'+r.join(" / ")+'</div>':'')+(b.length?'<div style="margin-top:5px"><b>購入：</b>'+b.join(" / ")+'</div>':'');
 if(!rows)rows=announcement+'<div>日本向けの現在の配信先は確認待ちです</div>';
 let changes=(info.changes||[]).slice(-5).reverse().map(x=>{
  let ff=x.flatrate||x.services||[],rr=x.rent||[],bb=x.buy||[];
  return '<div class="historyEntry"><small>'+x.observed_at.slice(0,10)+' UTCに観測</small><div>'+(ff.length?'見放題 '+ff.join(" / "):'見放題なし')+(rr.length?'<br>レンタル '+rr.join(" / "):'')+(bb.length?'<br>購入 '+bb.join(" / "):'')+'</div></div>'
 }).join("");
 return '<div style="margin-top:8px">'+rows+'<div class="small">最終観測：'+info.checked_at.slice(0,10)+' UTC。初観測日＝配信開始日ではありません。価格は提供元で確認してください。 <a href="'+info.source_url+'" target="_blank" rel="noopener noreferrer">提供元で確認</a></div></div>'+(changes?'<details style="margin-top:9px"><summary class="small">配信状況の観測履歴</summary><div class="historyList">'+changes+'</div></details>':'')
}
function filmingLocationHtml(m){
 let entry=m.id&&(filmingLocations.movies||{})[String(m.id)];
 if(!entry||!(entry.locations||[]).length)return "";
 return '<h3 style="margin-top:22px"> ロケ地</h3><div class="locationList">'+entry.locations.map(x=>{
  let map=x.map_query?'<a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(x.map_query)+'">地図で見る</a>':'';
  let src=x.source_url?'<a target="_blank" rel="noopener noreferrer" href="'+x.source_url+'">出典</a>':'';
  return '<div class="locationCard"><b>'+x.name+'</b><div class="small">'+(x.area||"")+(x.note?'<br>'+x.note:'')+'</div><div class="locationLinks">'+map+src+'</div></div>'
 }).join("")+'</div><div class="small">舞台設定ではなく、出典で撮影地として確認できた場所のみ掲載しています。</div>'
}
function movieIdentity(m){return m.id?"id:"+String(m.id):"title:"+normTitle(m.title)}
function uniqueByMovie(rows){let seen=new Set();return rows.filter(x=>{let k=movieIdentity(x);if(seen.has(k))return false;seen.add(k);return true})}
function movieYear(m){let d=(m.date||"").slice(0,4),y=Number(d);return y||0}
function contextHtml(m){
 const peers=uniqueByMovie(movies.filter(x=>x.event!=="festival"&&movieIdentity(x)!==movieIdentity(m)));
 const sameDirector=m.director?peers.filter(x=>x.director===m.director):[];
 const sameGenre=(m.genres||[]).length?peers.filter(x=>(x.genres||[]).some(g=>(m.genres||[]).includes(g))):[];
 const sameCountry=(m.countries||[]).length?peers.filter(x=>(x.countries||[]).some(g=>(m.countries||[]).includes(g))):[];
 const recurring=(m.cast||[]).map(name=>({name,n:peers.filter(x=>(x.cast||[]).includes(name)).length})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n).slice(0,4);
 let rows=[];
 if(m.director)rows.push('<div class="contextCard"><b>同じ監督</b><span>Cinelva内で他 '+sameDirector.length+'作品を確認</span></div>');
 if((m.genres||[]).length)rows.push('<div class="contextCard"><b>同じジャンル</b><span>'+m.genres.slice(0,3).join(" / ")+'を共有する作品 '+sameGenre.length+'本</span></div>');
 if((m.countries||[]).length)rows.push('<div class="contextCard"><b>同じ製作国</b><span>'+m.countries.slice(0,3).join(" / ")+'を含む作品 '+sameCountry.length+'本</span></div>');
 if(recurring.length)rows.push('<div class="contextCard"><b>同じ出演者</b><span>'+recurring.map(x=>x.name+'：他 '+x.n+'本').join(" · ")+'</span></div>');
 return '<section class="detailSection info"><h3>確認できるつながり</h3><div class="contextGrid">'+(rows.length?rows.join(""):'<div class="small">現在のデータでは、追加のつながりを確認できません。</div>')+'</div><p class="small" style="margin-top:10px">Cinelvaが現在保持している作品データ内で確認できる一致のみ表示しています。作品史上の位置づけや作風の解釈は表示していません。</p></section>'
}
function exploreHtml(m){
 const peers=uniqueByMovie(movies.filter(x=>x.event!=="festival"&&movieIdentity(x)!==movieIdentity(m)));
 const y=movieYear(m);
 let scored=peers.map(x=>{
  let score=0,reasons=[];
  if(m.director&&x.director===m.director){score+=12;reasons.push("同じ監督")}
  const cast=(m.cast||[]).filter(a=>(x.cast||[]).includes(a));if(cast.length){score+=Math.min(9,cast.length*4);reasons.push(cast[0]+"が出演")}
  const genres=(m.genres||[]).filter(g=>(x.genres||[]).includes(g));if(genres.length){score+=genres.length*2;reasons.push(genres.slice(0,2).join(" / "))}
  if((m.countries||[]).some(g=>(x.countries||[]).includes(g))){score+=1;reasons.push("同じ製作国")}
  return {x,score,reasons}
 }).filter(r=>r.score>1).sort((a,b)=>b.score-a.score||Number(b.x.score||0)-Number(a.x.score||0)).slice(0,12);
 let groups=[
  ["監督から辿る",scored.filter(r=>r.reasons.includes("同じ監督"))],
  ["出演者から辿る",scored.filter(r=>r.reasons.some(x=>x.endsWith("が出演")))],
  ["ジャンル・製作国から辿る",scored.filter(r=>!r.reasons.includes("同じ監督")&&!r.reasons.some(x=>x.endsWith("が出演")))]
 ].filter(g=>g[1].length);
 const cards=r=>r.slice(0,6).map(z=>'<button type="button" class="filmItem relatedMovie" data-related="'+movies.indexOf(z.x)+'" style="border:0;background:transparent;color:inherit;text-align:left;padding:0;cursor:pointer">'+(z.x.poster?'<img src="'+z.x.poster+'" loading="lazy">':'<div style="width:108px;aspect-ratio:2/3;background:#222;border-radius:8px"></div>')+'<b>'+z.x.title+'</b><span class="small">'+z.reasons.slice(0,3).join(" · ")+'</span></button>').join("");
 return '<section class="detailSection info"><h3>ここから辿る</h3><p class="small" style="margin:0 0 12px">同じ監督・出演者・ジャンル・製作国など、現在のデータで確認できる共通点から表示しています。</p>'+(groups.length?groups.map(g=>'<div class="traceGroup"><b class="traceTitle">'+g[0]+'</b><div class="filmography">'+cards(g[1])+'</div></div>').join(""):'<div class="small">関連作品を取得できていません。</div>')+'</section>'
}
let INDEX_SCREENING_EVIDENCE={default:{},films:{},title_fixtures:{}};
fetch("data/screening_format_evidence.json").then(r=>r.ok?r.json():null).then(d=>{if(!d)return;INDEX_SCREENING_EVIDENCE=d;if(detailMovie){const h=document.querySelector("[data-index-screening-v6]");if(h)h.outerHTML=experienceFitHtml(detailMovie)}}).catch(()=>{});
function indexClampScore(n){return Math.max(1,Math.min(5,Math.round(n)))}
function indexTraitText(m){return ((m.title||"")+" "+(m.original_title||"")+" "+(m.genres||[]).join(" ")+" "+(m.overview||"")).toLowerCase()}
function indexKeywordScore(text,patterns,base=1){let n=base;patterns.forEach(x=>{if(x.test(text))n++});return indexClampScore(n)}
function indexScreeningEvidenceRow(m){const id=String(m.tmdbId||m.id||""),year=String(m.year||String(m.date||"").slice(0,4)),key=(m.title||"")+"|"+year;return {...(INDEX_SCREENING_EVIDENCE.default||{}),...(INDEX_SCREENING_EVIDENCE.films?.[id]||{}),...(INDEX_SCREENING_EVIDENCE.title_fixtures?.[key]||{})}}
function indexFormatVerdict(x){if(x.key==="standard")return x.score>=4?"通常上映もおすすめ":"通常上映で十分楽しめる";return x.score>=5?"特におすすめ":x.score>=4?"おすすめ":x.score>=3?"相性あり":x.score>=2?"向く場面は限定的":"メリットは限定的"}
function indexFormatStars(n){return '★'.repeat(n)+'☆'.repeat(5-n)}
function applyIndexScreeningCapsV6(m,rows){const gs=(m.genres||[]).map(g=>typeof g==="string"?g:(g&&g.name)||"").join(" "),countries=(m.origin_country||m.production_countries||m.countries||[]).map(c=>typeof c==="string"?c:(c&&((c.iso_3166_1||c.name)))||"").join(" "),text=[m.title||"",m.original_title||"",m.overview||"",gs].join(" ").toLowerCase(),lang=String(m.original_language||"").toLowerCase(),isJapanese=lang==="ja"||/(^|\s)(jp|japan|日本)(\s|$)/i.test(countries),romance=/(romance|恋愛|ロマンス|ラブストーリー)/i.test(text),drama=/(drama|ドラマ|青春|家族)/i.test(text),spectacle=/(action|adventure|science fiction|sci-fi|sf|thriller|horror|fantasy|war|music|concert|sport|アクション|冒険|sf|サスペンス|スリラー|ホラー|ファンタジー|戦争|音楽|ライブ|スポーツ|レース|飛行|宇宙|海|爆発|戦闘|追跡|乗り物)/i.test(text),quietNarrative=(romance||drama)&&!spectacle,isJapaneseRomance=isJapanese&&romance&&!spectacle;return rows.map(x=>{const y={...x};if(y.key==="standard")y.score=Math.max(3,y.score);if(y.key==="imax"&&!y.expandedRatioVerified){y.score=Math.min(x.score,3);y.reason="拡張画角を確認できないため、IMAX固有の画面メリットは限定的と評価。"}if((quietNarrative||isJapaneseRomance)&&(y.key==="motion"||y.key==="screenx")){y.score=Math.min(x.score,2);y.reason=isJapaneseRomance?"会話や人物関係が中心の邦画恋愛として、体感演出・視野拡張の上乗せ効果は限定的と評価。":"静かな会話劇・ドラマとして、体感演出・視野拡張の上乗せ効果は限定的と評価。"}return y})}
function experienceFitHtml(m){
 const rows=window.ScreeningModelV7?window.ScreeningModelV7.scoreMovie(m,INDEX_SCREENING_EVIDENCE):[];
 const stars=n=>window.ScreeningModelV7.stars(n);const best=rows.length?rows.reduce((a,b)=>b.score>a.score?b:a,rows[0]):null;
 const cards=rows.map(x=>{const sub=x.subscores?'<div class="small" style="margin-top:5px">映像 '+stars(x.subscores.picture)+'　音響 '+stars(x.subscores.audio)+'</div>':'';const src=(x.sources||[]).length?'<div class="small" style="margin-top:6px">'+x.sources.map(a=>'<a target="_blank" rel="noopener noreferrer" href="'+a.url+'">'+a.label+' ↗</a>').join('　')+'</div>':'';return '<div class="experienceFitCard'+(Number(x.score)>=4?' best':'')+(x===best?' recommended':'')+'"><span><b>'+x.name+'</b>'+(x===best?'<small class="formatCompactRecommended">おすすめ</small>':'')+'<em class="experienceStars" aria-label="'+x.score+' / 5">'+stars(x.score)+'</em></span>'+sub+'<small>'+x.reason+'</small><div class="small" style="margin-top:6px">'+x.availability+'</div>'+src+'</div>'}).join('');
 return '<section class="detailSection experienceFit" data-index-screening-v7><h3>劇場で観るなら、どの上映方式？</h3><p class="small" style="margin:0 0 12px">★は作品と上映方式の相性を示す参考値です。公式対応の有無と、作品の映像・音響・身体性・空間性を分けて扱います。</p><div class="experienceFitGrid">'+cards+'</div><p class="small" style="margin-top:9px">実際の上映方式・設備・上映時刻は劇場の公式案内をご確認ください。「公式版未確認」は非対応を意味しません。確認できた作品固有情報がない場合も、情報不足を理由に★1へ下げません。</p><a class="experienceTheaterLink" href="experience.html">上映方式の違いを見る →</a></section>'
}
function festivalAwardOrg(title){let t=String(title||"");if(t.includes("アカデミー賞"))return "アカデミー賞";if(t.includes("ゴールデングローブ"))return "ゴールデングローブ賞";if(t.includes("BAFTA"))return "BAFTA";if(t.includes("カンヌ"))return "カンヌ国際映画祭";if(t.includes("ヴェネチア"))return "ヴェネチア国際映画祭";if(t.includes("ベルリン"))return "ベルリン国際映画祭";return ""}
function openMovie(m){
 detailMovie=m;theaterExpanded=false;
 if(m.special_screening==="asa10"&&!m.id&&!m.tmdbId){const sourceUrl=safeCalendarUrl(m.source_url);$("#detail").innerHTML='<p class="eyebrow">SPECIAL SCREENING</p><h2 style="font-size:24px;line-height:1.25">'+esc(m.title)+'</h2><section class="detailSection release"><h3>午前十時の映画祭16</h3><div class="small">'+esc(m.date)+' 〜 '+esc(m.end_date||m.date)+' · グループ '+esc(m.group||'')+'</div><div class="small" style="margin-top:8px">上映開始時間は劇場・作品により異なります。</div></section><section class="detailSection linksSec"><div class="links"><a href="search.html?search='+encodeURIComponent(m.title)+'">Cinelvaで作品を開く</a>'+(sourceUrl?'<a target="_blank" rel="noopener noreferrer" href="'+esc(sourceUrl)+'">公式スケジュール</a>':'')+'</div></section>';showModal();return}
 if(m.event==="festival"){
  const sourceUrl=safeCalendarUrl(m.source_url),visualUrl=safeCalendarUrl(m.visual_url),trailerUrl=safeCalendarUrl(m.trailer_url);
  let source=sourceUrl?'<a target="_blank" rel="noopener noreferrer" href="'+esc(sourceUrl)+'">公式サイト</a>':'';
  let visual=visualUrl?'<img src="'+esc(visualUrl)+'" alt="" loading="lazy">':'';let awardOrg=festivalAwardOrg(m.title),awardLink=awardOrg?'<a href="rankings.html?axis=awards&year='+encodeURIComponent(String((m.date||"").slice(0,4)))+'&award='+encodeURIComponent(awardOrg)+'">受賞作品を見る</a>':'';$("#detail").innerHTML='<p class="eyebrow">FESTIVAL / EVENT</p><div class="festivalHero">'+visual+'<span class="festivalKind">'+esc(m.service||"映画祭")+'</span><h2 style="font-size:24px;line-height:1.25;margin:6px 0 0">'+esc(m.title)+'</h2>'+(m.venue?'<div class="festivalVenue">'+esc(m.venue)+'</div>':'')+'</div><section class="detailSection release"><h3>開催情報</h3><div><b>開催期間</b><br>'+esc(m.start_date||m.date)+(m.end_date&&m.end_date!==(m.start_date||m.date)?' 〜 '+esc(m.end_date):'')+'</div>'+(m.venue?'<div style="margin-top:8px"><b>会場</b><br>'+esc(m.venue)+'</div>':'')+'</section>'+(m.overview?'<section class="detailSection story"><h3>概要</h3><div style="line-height:1.7">'+esc(m.overview)+'</div></section>':'')+(trailerUrl?'<section class="detailSection"><h3>予告編・特報</h3><a target="_blank" rel="noopener noreferrer" href="'+esc(trailerUrl)+'">予告編を見る ↗</a></section>':'')+'<section class="detailSection linksSec"><h3>関連リンク</h3><div class="links">'+awardLink+source+'</div></section>';
  showModal();return
 }
 let all=related(m),theatrical=all.find(x=>x.event==="theatrical"||x.service==="劇場公開");
 let streams=all.filter(x=>x.event==="streaming"&&x.service!=="劇場公開").sort((a,b)=>a.date.localeCompare(b.date));
 let tvs=all.filter(x=>x.event==="tv").sort((a,b)=>a.date.localeCompare(b.date));
 let todayIso=new Date().toLocaleDateString("sv-SE"),tvUpcoming=tvs.filter(x=>x.date>=todayIso),tvPast=tvs.filter(x=>x.date<todayIso);
 let av=(m.availability?{...m.availability}:null)||(m.catalog?null:((availabilitySnapshot.movies||{})[String(globalThis.CinelvaMovieIdentity?.id(m)||m.tmdbId||m.tmdb_id||m.id)]));
 const freshAvailability=av&&CinelvaDataQuality.availabilityIsFresh(av);let flat=freshAvailability?(av.flatrate||av.services||[]):[],rent=freshAvailability?(av.rent||[]):[],buy=freshAvailability?(av.buy||[]):[];
 let d=m.director_id&&directors[String(m.director_id)],works=(d&&d.works?d.works:(m.director_works||[])).filter(work=>globalThis.CinelvaFilmMedium?.isFilmMedium(work));
 let peopleIntro='<section class="detailSection info"><h3>監督・出演者</h3><div class="small" style="line-height:1.8">'+(m.director?'監督：'+m.director+'<br>':'')+(m.cast&&m.cast.length?'主な出演：'+cinelvaCastLinks(m.cast.slice(0,8)):'')+'</div></section>';
 let filmHtml=works.length?'<section class="detailSection info"><h3>'+(m.director||"監督")+'の作品を辿る</h3><div class="small" style="margin-bottom:10px">監督のフィルモグラフィー</div><div class="filmography">'+works.slice(0,14).map(w=>{let local=movies.findIndex(x=>String(x.id||"")===String(w.id||"")||normTitle(x.title)===normTitle(w.title));let body=(w.poster?'<img src="'+w.poster+'" loading="lazy">':'<div style="width:108px;aspect-ratio:2/3;background:#222;border-radius:8px"></div>')+'<b>'+w.title+'</b><span class="small">'+(w.year||"")+' · ★ '+Number(w.score||0).toFixed(1)+'</span>';return local>=0?'<button type="button" class="filmItem relatedMovie" data-related="'+local+'" style="border:0;background:transparent;color:inherit;text-align:left;padding:0;cursor:pointer">'+body+'</button>':'<div class="filmItem"><a target="_blank" rel="noopener noreferrer" href="'+w.tmdb+'" style="color:inherit;text-decoration:none">'+body+'</a></div>'}).join("")+'</div></section>':"";
 let trailer=m.trailer_url||('https://www.youtube.com/results?search_query='+encodeURIComponent(m.title+' 予告 公式'));
 let teaser='https://www.youtube.com/results?search_query='+encodeURIComponent(m.title+' 特報 ティザー 公式');
 let rating='<div class="detailScore"><span class="scorePill">見た人の評価（TMDB） '+(Number(m.score)>0?(Number(m.score)/2).toFixed(1)+' / 5.0':'評価なし')+'</span>'+'<a class="small" target="_blank" rel="noopener noreferrer" href="https://filmarks.com/search/movies?q='+encodeURIComponent(m.title)+'">Filmarksで作品を探す </a>'+'</div>';
 let runtimeValue=Number(m.runtime??m.runtime_minutes??m.duration),runtimeLabel=Number.isFinite(runtimeValue)&&runtimeValue>0?runtimeValue+'分':'未確認';
 let releaseText=window.CinelvaMovieIdentity?.formatMovieDate(window.CinelvaMovieIdentity?.movieReleaseDate(m)||'')||'未確認';
 let info='<section class="detailSection info"><h3>作品情報</h3><div class="small">日本公開日：'+esc(releaseText)+'<br>'+(m.director?'監督：'+esc(m.director)+'<br>':'')+(m.countries&&m.countries.length?'製作国：'+m.countries.map(esc).join(" / ")+'<br>':'')+(m.genres&&m.genres.length?'ジャンル：'+m.genres.map(esc).join(" / ")+'<br>':'')+'上映時間：'+esc(runtimeLabel)+'</div></section>';
 let streamStart=streams.length?streams.map(x=>'<b>'+x.service+'</b> '+x.date).join('<br>'):'確認できた配信開始情報なし';
 let nowStreaming=[flat.length?'見放題：'+flat.join(" / "):'',rent.length?'レンタル：'+rent.join(" / "):'',buy.length?'購入：'+buy.join(" / "):''].filter(Boolean).join('<br>')||'現在の配信先を確認できていません';
 let tvNext=tvUpcoming.length?tvUpcoming.slice(0,3).map(x=>(x.program||x.service)+' '+x.date+(x.time?' '+x.time:'')).join('<br>'):'放映予定を確認できていません';
 let timeline='<details class="detailSection history"><summary style="font-size:14px;font-weight:800;cursor:pointer">公開・配信・放送の履歴と出典を確認する</summary>'+movieTimelineHtml(m)+'</details>';
 let watch='<section class="detailSection streaming"><h3>配信・放送の確認先</h3><div class="watchSummaryGrid">'+
   '<div class="watchSummaryRow"><div class="watchSummaryLabel">配信先の観測情報</div><div class="watchSummaryValue">'+nowStreaming+(av&&av.source_url?'<br><a class="small" target="_blank" rel="noopener noreferrer" href="'+av.source_url+'">提供元で確認</a>':'')+'</div></div>'+
   '<div class="watchSummaryRow"><div class="watchSummaryLabel">TV予定</div><div class="watchSummaryValue">'+tvNext+'</div></div>'+
  '</div></section>';
 let locations=filmingLocationHtml(m);
 if(locations)locations='<section class="detailSection location">'+locations+'</section>';
 let history='';
 let context=contextHtml(m);
 let explore=exploreHtml(m);
 let experienceFit=experienceFitHtml(m);
 let story='<section class="detailSection story"><h3>あらすじ</h3><div style="line-height:1.7">'+(m.overview||"あらすじ情報はありません。")+'</div></section>';
 let fullDetailHref=CinemapCalendarContext.detailHref(m)||('search.html?'+new URLSearchParams({search:String(m.title||'')}));
 let deepDive='';
 let videos='<section class="detailSection"><h3>予告編・特報を見る</h3><div class="links"><a target="_blank" rel="noopener noreferrer" href="'+trailer+'">'+(m.trailer_url?'予告編を見る ↗':'予告編をYouTubeで検索 ↗')+'</a><a target="_blank" rel="noopener noreferrer" href="'+teaser+'">特報・ティザーをYouTubeで探す ↗</a></div></section>';
 let links='<section class="detailSection linksSec"><h3>関連リンク</h3><div class="links"><a href="'+fullDetailHref+'">作品詳細・鑑賞を記録</a>'+(m.tmdb?'<a target="_blank" rel="noopener noreferrer" href="'+m.tmdb+'">TMDB</a>':"")+(m.source_url?'<a target="_blank" rel="noopener noreferrer" href="'+m.source_url+'">情報源</a>':"")+'<a target="_blank" rel="noopener noreferrer" href="https://filmarks.com/search/movies?q='+encodeURIComponent(m.title)+'">Filmarksで作品を検索</a></div></section>';
 let theater=theatrical?'<section class="detailSection theater"><h3>劇場別上映スケジュール</h3><div id="theaterResult">'+theaterScheduleHtml(m)+'</div></section>':"";
 $("#detail").innerHTML='<p class="eyebrow">MOVIE</p><div class="movieDetailHeader" style="display:grid;grid-template-columns:82px 1fr;gap:12px;align-items:start"><div class="movieDetailPoster" style="width:82px;aspect-ratio:2/3;overflow:hidden;border-radius:8px;background:#222;display:flex;align-items:center;justify-content:center;text-align:center;color:#aaa;font-size:11px"><span data-poster-fallback>ポスター未確認</span></div><h2 style="font-size:24px;line-height:1.25;margin:8px 0 8px">'+esc(m.title)+'</h2></div>'+rating+info+timeline+story+experienceFit+peopleIntro+filmHtml+locations+watch+videos+links+theater;
 window.CinelvaMovieIdentity?.hydrateCard($("#detail .movieDetailPoster"),m);
 showModal();
 document.querySelectorAll(".relatedMovie").forEach(b=>b.onclick=()=>openMovie(movies[+b.dataset.related]))
}
function streamServiceColor(name){
 const colors={
  "Netflix":"#b51f1f","Prime Video":"#2385c7","Disney+":"#4b63d8","U-NEXT":"#8b59c5","Hulu":"#2c9a63",
  "Apple TV+":"#d7d7d7","ABEMA":"#52b6a6","Lemino":"#e0a52b","FOD":"#e0526d","WOWOWオンデマンド":"#4f72d8","DMM TV":"#d85ec5","Rakuten TV":"#d64545"
 };
 return colors[name]||"#7d8796"
}
function tvChannelColor(name){
 const colors={"日本テレビ":"#d8b62f","テレビ朝日":"#d85a4d","TBS":"#4b78d1","テレビ東京":"#53a06b","フジテレビ":"#7d68c4","NHK総合":"#8a8f98"};
 return colors[name]||"#7d8796"
}
function renderLegend(){if(mode==="festival"){$("#legend").innerHTML="国内映画祭・海外映画祭・映画賞・国内イベント・屋外上映";return;}
 if(mode==="streaming"){
  $("#legend").innerHTML=streamingReleaseServices().map(s=>'<span><i style="background:'+streamServiceColor(s)+'"></i>'+s+'</span>').join("")
 }else if(mode==="theatrical"){
  $("#legend").innerHTML='<span class="l-theatrical"><i></i>通常公開</span><span class="l-revival"><i></i>リバイバル上映</span><span class="l-asa10"><i></i>午前十時の映画祭</span>'
 }else if(mode==="tv"){
  let stations=["日本テレビ","テレビ朝日","TBS","テレビ東京","フジテレビ","NHK総合"];
  $("#legend").innerHTML=stations.map(s=>'<span><i style="background:'+tvChannelColor(s)+'"></i>'+s+'</span>').join("")+'<span class="legendStatus"><b class="tvFirstBadge">初</b>地上波初</span>'
 }else{
  $("#legend").innerHTML='<span><i style="background:#7b61d1"></i>国内映画祭</span><span><i style="background:#c65a8a"></i>海外映画祭</span><span><i style="background:#b07a2d"></i>国内イベント</span>'
 }
}
function setMode(next){if(next==="events")next="festival";if(next==="festival"&&!outdoorEvents.length)loadOutdoorEvents();streamRangeStart=null;theatricalRangeStart=null;mode=next;active="すべて";localStorage.setItem("cinemaNow.mode",mode);localStorage.setItem("cinemaNow.active",active);render()}
function render(){globalThis.CinelvaOfficialOffers?.setFilter({mode,service:active});renderLegend();document.querySelectorAll(".modeTab").forEach(b=>b.classList.toggle("active",b.dataset.mode===mode));renderChips();renderCal();document.querySelectorAll('.streamMovie[data-mi] .streamMoviePoster img').forEach(image=>{const movie=movies[Number(image.closest('.streamMovie')?.dataset.mi)];if(movie)globalThis.CinelvaMovieIdentity?.hydratePoster(image,movie)});hydrateMissingCalendarPosters().catch(console.warn)}
async function hydrateMissingCalendarPosters(){if(location.hostname!=='cinelva.app')return;const identity=globalThis.CinelvaMovieIdentity;if(!identity?.fetchOne)return;const cards=[...document.querySelectorAll('.streamMovie[data-mi],.tvMovie[data-mi]')].filter(card=>{const movie=movies[Number(card.dataset.mi)],poster=card.querySelector('.streamMoviePoster,.tvMoviePoster');return movie&&poster&&(!poster.querySelector('img')||!(Number(movie.runtime??movie.runtime_minutes??movie.duration)>0))&&!movie.__calendarMetadataAttempted}).slice(0,8);for(const card of cards){const movie=movies[Number(card.dataset.mi)],poster=card.querySelector('.streamMoviePoster,.tvMoviePoster');if(!movie||!poster)continue;movie.__calendarMetadataAttempted=true;try{let hit=null;const movieId=identity.id(movie);if(movieId){const cfg=await getBackendConfig();if(cfg?.enabled&&cfg.base_url){const response=await fetch(String(cfg.base_url).replace(/\/$/,'')+'/api/movie-detail?'+new URLSearchParams({id:String(movieId),view:'poster'}),{cache:'no-store'});if(response.ok){const payload=await response.json();hit=payload.movie||null}}}if(!hit&&!movie.poster)hit=await identity.fetchOne({title:movie.title,original_title:movie.original_title,year:movie.release_year||movie.original_release_year||movie.year});if(!card.isConnected)continue;const url=hit?.poster||hit?.poster_path;if(url&&!poster.querySelector('img')){movie.poster=url;poster.innerHTML='<img src="'+esc(url)+'" alt="'+esc(movie.title)+'のポスター" loading="lazy">';const image=poster.querySelector('img');if(image&&card.matches('.streamMovie'))identity.hydratePoster(image,movie)}const runtime=Number(hit?.runtime??movie.runtime??movie.runtime_minutes??movie.duration);if(Number.isFinite(runtime)&&runtime>0){movie.runtime=runtime;let runtimeEl=card.querySelector('.streamMovieRuntime,.tvMovieRuntime');if(!runtimeEl&&card.matches('.tvMovie')){runtimeEl=document.createElement('div');runtimeEl.className='tvMovieRuntime';card.querySelector('.tvMovieBody')?.append(runtimeEl)}if(runtimeEl)runtimeEl.textContent=runtime+'分'}}catch(error){console.warn('Calendar metadata enrichment failed',movie.title,error)}}}
let backendConfigPromise=null;
async function getBackendConfig(){
  if(!backendConfigPromise){
    backendConfigPromise=fetch("data/backend.json?"+Date.now(),{cache:"no-store"})
      .then(r=>r.ok?r.json():null)
      .catch(()=>null);
  }
  return backendConfigPromise;
}
async function fetchBackendOrFallback(apiPath,fallbackPath){
  try{
    const cfg=await getBackendConfig();
    if(cfg&&cfg.enabled&&cfg.base_url){
      const base=String(cfg.base_url).replace(/\/$/,"");
      const apiRes=await fetch(base+apiPath,{cache:"no-store"});
      if(apiRes.ok)return apiRes;
    }
  }catch(e){console.warn("API backend unavailable; using static JSON fallback",apiPath,e)}
  return fetch(fallbackPath+"?"+Date.now(),{cache:"no-store"});
}
function applyRuntimePreset(){
 const v=$("#runtimePreset").value;
 if(v==="90"){runtimeMin=0;runtimeMax=90}
 else if(v==="120"){runtimeMin=0;runtimeMax=120}
 else if(v==="150"){runtimeMin=0;runtimeMax=150}
 else if(v==="180plus"){runtimeMin=180;runtimeMax=0}
 else if(v==="all"){runtimeMin=0;runtimeMax=0}
 else{runtimeMin=Math.max(0,Number($("#runtimeMin").value)||0);runtimeMax=Math.max(0,Number($("#runtimeMax").value)||0)}
 $("#runtimeMin").value=runtimeMin||"";$("#runtimeMax").value=runtimeMax||"";
 renderSearchResults()
}
const runtimePresetEl=$("#runtimePreset"),runtimeMinEl=$("#runtimeMin"),runtimeMaxEl=$("#runtimeMax"),searchFilterBtnEl=$("#searchFilterBtn"),searchFilterPanelEl=$("#searchFilterPanel"),localSearchEl=$("#q");
if(runtimePresetEl)runtimePresetEl.onchange=()=>{applyRuntimePreset();if(searchFilterPanelEl)searchFilterPanelEl.classList.remove("show");if(searchFilterBtnEl)searchFilterBtnEl.setAttribute("aria-expanded","false");renderSearchResults()};
if(runtimeMinEl)runtimeMinEl.oninput=()=>{if(runtimePresetEl)runtimePresetEl.value="custom";runtimeMin=Math.max(0,Number(runtimeMinEl.value)||0);renderSearchResults()};
if(runtimeMaxEl)runtimeMaxEl.oninput=()=>{if(runtimePresetEl)runtimePresetEl.value="custom";runtimeMax=Math.max(0,Number(runtimeMaxEl.value)||0);renderSearchResults()};
if(searchFilterBtnEl)searchFilterBtnEl.onclick=e=>{e.stopPropagation();if(!searchFilterPanelEl)return;let show=!searchFilterPanelEl.classList.contains("show");searchFilterPanelEl.classList.toggle("show",show);searchFilterBtnEl.setAttribute("aria-expanded",show?"true":"false")};
if(localSearchEl){
 localSearchEl.oninput=renderSearchResults;
 localSearchEl.onkeydown=async e=>{if(e.key==="Enter"){e.preventDefault();let rows=searchMovieResults();if(rows.length){closeSearchFocus();requestAnimationFrame(()=>openMovie(rows[0]));return}let q=localSearchEl.value.trim();if(q.length>=2){await fetchRemoteMovieResults(q);let remote=remoteMovieResults[0];if(remote)openRemoteMovie(remote)}}};
}
document.addEventListener("click",e=>{if(!e.target.closest(".searchBox")){const sr=$("#searchResults");if(sr)sr.classList.remove("show");if(searchFilterPanelEl)searchFilterPanelEl.classList.remove("show");if(searchFilterBtnEl)searchFilterBtnEl.setAttribute("aria-expanded","false")}});
$("#prev").onclick=()=>{view=new Date(view.getFullYear(),view.getMonth()-1,1);if(mode==="streaming")streamRangeStart=monthPageStart(view);else if(mode==="theatrical")theatricalRangeStart=monthPageStart(view);renderCal()};
$("#next").onclick=()=>{view=new Date(view.getFullYear(),view.getMonth()+1,1);if(mode==="streaming")streamRangeStart=monthPageStart(view);else if(mode==="theatrical")theatricalRangeStart=monthPageStart(view);renderCal()};
$("#close").onclick=hideModal;
$("#modal").onclick=e=>{if(e.target.id==="modal")hideModal()};

function revivalNorm(s){return String(s||"").toLowerCase().normalize("NFKC").replace(/[\s　・･:：!！?？「」『』【】\[\]()（）\-―ー]/g,"")}
function applyRevivalClassification(){
 const hist=(releaseHistory.records||[]).filter(r=>r.kind==="theatrical"&&r.date),DAY=86400000;
 for(const m of movies){
  if(m.special_screening==="asa10"||m.event!=="theatrical"||!m.date)continue;
  const cur=new Date(m.date+"T00:00:00"),key=revivalNorm(m.title),id=String(m.id||m.tmdbId||"");
  const old=hist.some(r=>{if(!r.date)return false;const rd=new Date(r.date+"T00:00:00");if((cur-rd)<180*DAY)return false;return (id&&String(r.id||r.tmdbId||"")===id)||(key&&revivalNorm(r.title)===key)});
  if(old){m.service="リバイバル上映";m.revival=true}
 }
}
function morningTenQuery(title){return String(title||"").replace(/（\d{4}年版）/g,"").replace(/【[^】]+】/g,"").trim()}
function titleYearHint(title){const m=String(title||"").match(/（(\d{4})年版）/);return m?m[1]:""}
async function hydrateMorningTenPosters(){for(const m of movies.filter(m=>(m.special_screening==="asa10"||m.service==="リバイバル上映")&&!m.poster)){try{const shared=window.CinelvaMovieIdentity,hit=await shared?.fetchOne({...m,title:morningTenQuery(m.title),year:m.release_year||m.year||titleYearHint(m.title)});if(hit){m.poster=shared.posterFor(hit);m.tmdbId=hit.tmdbId;m.score=hit.score??m.score;m.votes=hit.votes??m.votes}}catch(e){console.warn("Calendar poster enrichment skipped",e)}}}

async function hydrateStreamingPosters(){const rows=movies.filter(m=>m.event==="streaming"&&!m.poster),unresolved=[];let recovered=0;for(const m of rows){const shared=window.CinelvaMovieIdentity,hit=await shared?.fetchOne(m);if(hit?.poster){m.poster=shared.posterFor(hit);m.tmdbId=hit.tmdbId;recovered++}else unresolved.push({title:m.title,tmdbId:shared?.id(m)||null,reason:shared?.id(m)||shared?.year(m)?'verified source unavailable':'missing TMDB ID and release year'})}window.CinelvaStreamingPosterAudit={total:movies.filter(m=>m.event==="streaming").length,initiallyMissing:rows.length,recovered,unresolved,remaining:unresolved.length};if(recovered)render()}

async function fastInitialCalendarPaint(){
 try{
  const r=await fetch("data/movies.json",{cache:"force-cache"});
  if(!r.ok)return;
  const d=await r.json();
  const firstMovies=d.movies||[];
  if(!firstMovies.length)return;
  movies=CinemapCalendarDedupe.dedupe(firstMovies);window.CinelvaMovieIdentity?.ingestMany(movies);
  applyRevivalClassification();
  render();
 }catch(e){console.warn("fast calendar paint unavailable",e)}
}
async function boot(){await fastInitialCalendarPaint();try{let [mr,tr,dr,fr,er,sr,hr,ar,lr,tdr,spr,rr]=await Promise.all([fetchBackendOrFallback("/api/calendar","data/movies.json"),fetchBackendOrFallback("/api/tv","data/tv.json").catch(()=>null),fetch("data/directors.json").catch(()=>null),fetch("data/rankings_extra.json").catch(()=>null),fetch("data/events.json").catch(()=>null),fetchBackendOrFallback("/api/theaters","data/theater_schedules.json").catch(()=>null),fetch("data/release_history.json").catch(()=>null),fetch("data/availability.json").catch(()=>null),fetch("data/locations.json").catch(()=>null),fetchBackendOrFallback("/api/theater-directory","data/theaters_master.json").catch(()=>null),fetch("data/special_screenings.json").catch(()=>null),fetch("data/revival_screenings.json").catch(()=>null)]);let md=await mr.json();if(!(md.movies||[]).length){let fallback=await fetch("data/movies.json");if(fallback.ok)md=await fallback.json()}movies=md.movies||[];
// Load the independently validated daily streaming supplement; never replace existing catalog.
try{
 const dailyResponse=await fetch("data/streaming-official-current.json");
 if(dailyResponse.ok){
  const daily=await dailyResponse.json();
  if(Array.isArray(daily.movies)){
   const keyOf=m=>[m.date,m.service,String(m.title||"").normalize("NFKC").replace(/[\s　・･:：\/／\-－—]/g,"").toLowerCase()].join("|");
   const known=new Set(movies.filter(m=>m.event==="streaming").map(keyOf));
   for(const m of daily.movies){
    if(!m||m.event!=="streaming"||!/^20\d{2}-\d{2}-\d{2}$/.test(m.date||"")||!m.service||!m.title||!/^https:\/\//.test(m.source_url||""))continue;
    const key=keyOf(m);
    if(!known.has(key)){movies.push(m);known.add(key)}
   }
  }
 }
}catch(error){console.warn("Daily official streaming supplement unavailable",error)}

if(spr&&spr.ok){let sp=await spr.json();for(const x of(sp.screenings||[]))movies.push({...x,revival:false})}if(rr&&rr.ok){let rv=await rr.json();for(const x of(rv.screenings||[]))movies.push({...x,revival:true,service:"リバイバル上映"})}
// Reset a stale streaming-service filter if it no longer exists in the loaded catalog.
if(mode==="streaming"&&active!=="すべて"&&!movies.some(m=>m.event==="streaming"&&m.service===active)){active="すべて";localStorage.setItem("cinemaNow.active",active)}
// If a remembered streaming filter has no titles in the currently visible six-week window,
// fall back to all services instead of rendering an apparently empty catalog.
if(mode==="streaming"&&active!=="すべて"){
  let mf=new Date(view.getFullYear(),view.getMonth(),1),wd=(mf.getDay()+6)%7,ws=new Date(mf),we=new Date(mf);
  ws.setHours(0,0,0,0);ws.setDate(mf.getDate()-wd);we=new Date(ws);we.setDate(ws.getDate()+41);
  const inWindow=m=>{if(m.event!=="streaming"||!m.date)return false;const d=new Date(m.date+"T00:00:00");return d>=ws&&d<=we};
  if(movies.some(inWindow)&&!movies.some(m=>inWindow(m)&&m.service===active)){active="すべて";localStorage.setItem("cinemaNow.active",active)}
}
if(tr&&tr.ok){let td=await tr.json();for(let t of(td.movies||[])){if(onlineOnlyTvChannel(t.service))continue;let base=movies.find(x=>x.title===t.title);movies.push({...base,...t})}}if(er&&er.ok){let ed=await er.json();festivalEvents=ed.events||[];festivalEvents.filter(ev=>ev.service!=="国内イベント").forEach(ev=>movies.push({...ev,start_date:ev.date,event:"festival"}))}if(sr&&sr.ok){theaterSchedules=await sr.json()}if(hr&&hr.ok){releaseHistory=await hr.json()}if(ar&&ar.ok){availabilitySnapshot=await ar.json()}if(lr&&lr.ok){filmingLocations=await lr.json()}if(tdr&&tdr.ok){let td=await tdr.json();theaterDirectory=td.theaters||[]}if(dr&&dr.ok){let dd=await dr.json();directors=dd.directors||{}}movies=CinemapCalendarDedupe.dedupe(movies);window.CinelvaMovieIdentity?.ingestMany(movies);applyRevivalClassification();await hydrateMorningTenPosters();render();hydrateStreamingPosters().catch(()=>{});const initialSearch=new URLSearchParams(location.search).get("search");if(initialSearch){$("#q").value=initialSearch;document.querySelectorAll(".gSearch").forEach(x=>x.value=initialSearch);renderSearchResults();await fetchRemoteMovieResults(initialSearch)}}catch(e){console.warn("Calendar refresh failed; retaining last good movie snapshot",e);if(!movies.length)$("#dates").innerHTML='<div class="empty">データを読み込めませんでした</div>'} }
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("#modal").classList.contains("show"))hideModal();if(e.key==="Escape")closeDrawer()});function openDrawer(){$("#gDrawer").classList.add("show");$("#gDrawerMask").classList.add("show")}function closeDrawer(){$("#gDrawer").classList.remove("show");$("#gDrawerMask").classList.remove("show")}$("#gMenuBtn").onclick=openDrawer;$("#gDrawerClose").onclick=closeDrawer;$("#gDrawerMask").onclick=closeDrawer;
if(mode==="festival")loadOutdoorEvents();boot();
</script><script>
(()=>{const b=document.getElementById("gMenuBtn"),d=document.getElementById("gDrawer"),m=document.getElementById("gDrawerMask"),x=document.getElementById("gDrawerClose");if(!b||!d||!m)return;const open=()=>{d.classList.add("show");m.classList.add("show")},close=()=>{d.classList.remove("show");m.classList.remove("show")};b.addEventListener("click",open);m.addEventListener("click",close);x&&x.addEventListener("click",close)})();
</script>
<script>
function applyHeaderSearchParam(){
 const term=new URLSearchParams(location.search).get("search");
 if(!term)return;
 document.querySelectorAll(".gSearch").forEach(x=>x.value=term);
 const local=document.getElementById("q");
 if(local){
  local.value=term;
  const fire=()=>local.dispatchEvent(new Event("input",{bubbles:true}));
  setTimeout(fire,300);setTimeout(fire,1000);
 }
}
window.addEventListener("load",applyHeaderSearchParam);
</script>
<!-- Cinelva deployment v0.4.74; rating UI #309 -->
<style>
@media(max-width:760px){
 html{width:100%;max-width:100%;overflow-x:hidden!important;overscroll-behavior-x:none;touch-action:pan-y pinch-zoom}
 body{width:100%;max-width:100%;overflow-x:hidden!important;overscroll-behavior-x:none;touch-action:pan-y pinch-zoom}
 main,.wrap{min-width:0;max-width:100%}
 /* Restrict accidental sideways gestures on the page, but preserve explicitly scrollable strips. */
 .modeTabs,.filmography,.works,.criticMatrix,.filmRow,[data-horizontal-scroll]{touch-action:pan-x pan-y!important}
 .cinelva-rating-controls,.cinelva-score-track{touch-action:none!important}
}
.cinelvaEventTab{text-decoration:none;text-align:center;display:inline-flex;align-items:center;justify-content:center}
@media(max-width:760px){
 .calendar.theatricalWeekMode .streamingWeeks{gap:8px}
 .calendar.theatricalWeekMode .streamingWeekFrame{padding:6px}
 .calendar.theatricalWeekMode .weekGroups{gap:6px}
 .calendar.theatricalWeekMode .weekGroup{padding-top:6px}
 .calendar.theatricalWeekMode .streamingWeekMovies{gap:5px}
 .calendar.theatricalWeekMode .streamingWeekMovies{grid-template-columns:repeat(3,minmax(0,1fr))!important}
}
</style>
<!-- frontend-deploy-trigger: discover-recommendations-v1 -->
<script src="js/movie-grid-sort.js?v=20261024-concrete-sort" defer></script><script src="js/cinelva-library-records.js?v=20261018-safe-film-edits"></script><script>window.CinelvaRatingResolve=(i)=>movies[Number(i)];</script><script src="js/cinelva-quick-rate.js?v=20261031-mobile-feedback"></script></body></html>
````

### `rankings.html`

````text
<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>ランキング | Cinelva</title>
<script src="js/theme.js?v=20261023-frame-2"></script>
<style>
:root{--bg:#0b0c10;--panel:#15171d;--panel2:#1d2028;--text:#f5f1e8;--muted:#9ca3af;--accent:#ef3f3f;--line:#2a2e37}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic",Meiryo,sans-serif;font-size:14px}button,input{font:inherit}h1,h2,h3,.brand{font-family:inherit}
.wrap{max-width:1180px;margin:auto;padding:0 18px}.hero{padding:28px 0 14px}.hero h1{font-size:clamp(28px,6vw,46px);line-height:1.05;margin:0 0 8px;font-weight:850}.hero p{color:var(--muted);max-width:720px;line-height:1.6}
.chips{display:flex;gap:8px;overflow:auto;padding:8px 0 16px;scrollbar-width:none}.chip{white-space:nowrap;word-break:keep-all;border:1px solid var(--line);background:var(--panel);color:var(--text);border-radius:6px;padding:8px 11px;font-size:12px}.chip.active{background:var(--text);color:#111}
.rankGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.rankCard{background:var(--panel);border:1px solid var(--line);border-radius:8px;overflow:hidden;color:inherit;text-decoration:none;min-width:0}.rankCard img,.rankPosterPlaceholder{width:100%;aspect-ratio:2/3;object-fit:cover;display:block;background:#171717}.body{padding:9px}.no{color:var(--accent);font-weight:900;font-size:12px}.title{font-weight:750;font-size:13px;line-height:1.3;margin-top:3px}.meta{color:var(--muted);font-size:11px;margin-top:5px}.note{color:var(--muted);font-size:11px;line-height:1.5;margin:14px 0 24px}.moreWrap{text-align:center;margin:18px 0}.moreBtn{border:1px solid var(--line);background:var(--panel2);color:var(--text);border-radius:6px;padding:10px 20px;font-weight:800;display:none}.awardGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.awardCard{display:grid;grid-template-columns:76px 1fr;gap:10px;border:1px solid var(--line);border-radius:8px;padding:8px;background:var(--panel);min-width:0}.awardPoster{width:76px;aspect-ratio:2/3;object-fit:cover;background:#171717;border-radius:5px}.awardBody{min-width:0}.awardTitle{font-weight:800;line-height:1.35}.awardYear{display:inline-block;margin-top:5px;font-size:10px;font-weight:850;color:var(--accent)}.awardMeta{color:var(--muted);font-size:10px;line-height:1.45;margin-top:5px}.awardLinks{display:flex;gap:8px;flex-wrap:wrap;margin-top:7px}.awardLinks a{font-size:10px;color:#bbb}.olderEras{margin-top:8px;border:1px solid var(--line);border-radius:8px;background:#101010}.olderEras summary{cursor:pointer;padding:9px 11px;font-size:11px;font-weight:800;color:#aaa}.olderEras .chips{padding:0 9px 9px}.coverageWarn{border-left:3px solid #b68a3b;background:#201b12;padding:9px 10px;border-radius:6px;color:#d9c79e;font-size:10px;line-height:1.55;margin:8px 0 12px}.empty{grid-column:1/-1;color:var(--muted);padding:28px 0}
.rankPosterPlaceholder{display:grid;place-items:center;color:#aaa;font-size:11px;letter-spacing:.04em;text-align:center;padding:8px}.rankPosterPlaceholder::after{content:"画像なし"}
@media(max-width:760px){.wrap{padding:0 12px}.rankGrid{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.body{padding:7px}.title{font-size:11px}.hero{padding:20px 0 10px}}
body{background:#090909}.rankCard{background:transparent!important;box-shadow:none!important;border-color:#272727!important;border-radius:6px!important}.hero{padding-top:22px}.hero h1{font-weight:750;letter-spacing:-.025em}button,.chip{border-radius:4px!important;box-shadow:none!important}.chip{background:transparent!important}button.active,.chip.active{background:#f4f4f4!important;color:#111!important;border-color:#f4f4f4!important}
.gTop{position:sticky;top:0;z-index:90;background:rgba(9,9,9,.97);backdrop-filter:blur(14px);border-bottom:1px solid #262626}.gTop .wrap{max-width:1180px;margin:auto;padding:0 18px}.gNav{height:62px;display:flex;align-items:center;gap:12px}.gBrand{display:flex;align-items:center;flex:0 0 auto;text-decoration:none}.gLogo{display:block;height:31px;width:auto;max-width:180px;object-fit:contain}.gSearchForm{margin-left:auto;display:flex;align-items:center;width:min(360px,42vw);height:36px;border:1px solid #333;border-radius:18px;background:#111;overflow:hidden}.gSearch{min-width:0;flex:1;height:100%;border:0;outline:0;background:transparent;color:#f2f2f2;padding:0 4px 0 13px;font:inherit;font-size:13px}.gSearchBtn{width:38px;height:100%;border:0;background:transparent;color:#aaa;font-size:19px}.gMenuBtn{flex:0 0 auto;width:40px;height:40px;border:0;background:transparent;color:#f2f2f2;display:grid;place-items:center}.gMenuLines,.gMenuLines:before,.gMenuLines:after{display:block;width:19px;height:1px;background:currentColor;content:""}.gMenuLines{position:relative}.gMenuLines:before{position:absolute;top:-6px}.gMenuLines:after{position:absolute;top:6px}.gDrawerMask{position:fixed;inset:0;background:#0009;z-index:98;display:none}.gDrawerMask.show{display:block}.gDrawer{position:fixed;top:0;right:0;height:100dvh;width:min(320px,84vw);background:#111318;border-left:1px solid #292929;z-index:99;transform:translateX(100%);transition:.22s ease;padding:20px}.gDrawer.show{transform:translateX(0)}.gDrawerHead{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}.gDrawerClose{width:38px;height:38px;border:0;border-radius:50%;background:#1b1d22;color:#f2f2f2;font-size:22px}.gDrawer>a{display:block;color:#f2f2f2;text-decoration:none;font-size:17px;font-weight:750;padding:14px 4px;border-bottom:1px solid #292929}@media(max-width:600px){.gTop .wrap{padding:0 12px}.gNav{height:58px;gap:8px}.gLogo{height:28px;max-width:150px}.gSearchForm{width:auto;flex:1;min-width:0;height:34px}.gSearch{font-size:12px;padding-left:10px}.gSearchBtn{width:32px}.gMenuBtn{width:36px}}
.filterLabel,.chip,.title,.meta,.no{font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Yu Gothic",Meiryo,sans-serif;font-synthesis:none}.filterLabel{font-size:11px;font-weight:700;letter-spacing:.06em;color:#9ca3af;margin:5px 0 2px}.chip{font-weight:650;line-height:1.2}

/* ranking density fixes */
.rankGrid{align-items:start}.rankCard{align-self:start;height:auto}.rankCard [hidden],.rankCard img[hidden],.rankPosterPlaceholder[hidden]{display:none!important}.rankCard>div[data-box-film]{display:flex;flex-direction:column}.rankCard .body{min-height:0!important}
  .rankReviewWrap{min-width:0}.rankReviewWrap .rankCard{height:auto}.rankReviewButton{display:none!important}.rankReviewWrap>[data-rank-review]{display:block;min-height:0;margin:0;padding:0;border:0;background:transparent}\n
/* Uniform card columns: the review controls sit on the same baseline in each row. */
.rankGrid,.awardGrid{align-items:stretch!important}
.rankGrid>.cinelva-rate-wrap,.rankGrid>.rankReviewWrap,.awardGrid>.awardCard{
 display:flex!important;flex-direction:column!important;min-width:0!important;height:100%!important
}
.rankReviewWrap>.rankCard,.cinelva-rate-wrap>.rankCard{flex:1 1 auto!important;display:flex!important;flex-direction:column!important}
.rankReviewWrap>.rankCard>.body,.cinelva-rate-wrap>.rankCard>.body{flex:1 1 auto!important}
.rankReviewWrap>[data-rank-review],.awardCard [data-rank-review]{margin-top:auto!important}
.awardCard .awardBody{display:flex!important;flex-direction:column!important;flex:1 1 auto!important}
.awardCard .awardLinks{margin-top:auto!important}
.awardCard [data-rank-review]{width:100%!important;box-sizing:border-box!important}
</style>
<style>/* rankings-three-column-grid-v1 */
.rankGrid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:12px!important;overflow:visible!important;padding:0!important}
.rankCard{width:auto!important;min-width:0!important;max-width:none!important}
.rankGrid .empty{grid-column:1/-1;width:auto!important}
.awardGrid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:10px!important}
@media(max-width:760px){
  html,body{max-width:100%;overflow-x:hidden}
  .wrap,.rankGrid,.awardGrid{min-width:0;max-width:100%}
  .rankGrid,.awardGrid{gap:6px!important}
  .rankCard .body{padding:7px}
  .rankCard .title{font-size:11px}
  .rankCard .meta{font-size:9px}
  .awardCard{display:flex;flex-direction:column;gap:6px;padding:6px;min-width:0;overflow:hidden}
  .awardPoster{width:100%;height:auto;aspect-ratio:2/3;object-fit:cover}
  .awardTitle{font-size:10px;line-height:1.35;overflow-wrap:anywhere}
  .awardYear,.awardMeta,.awardLinks a{font-size:9px}
  .awardMeta{overflow-wrap:anywhere}
}
</style>

<style id="cinelva-ranking-card-spacing-v3">
/* Three-column cards share one row height; review panels are adjacent but distinct. */
.rankGrid>.rankReviewWrap{display:flex!important;flex-direction:column!important;gap:3px!important;height:100%!important;min-width:0}
.rankGrid>.rankReviewWrap>.rankCard{flex:1 1 auto!important;margin:0!important}
.rankGrid>.rankReviewWrap>[data-rank-review]{display:block!important;flex:0 0 auto!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;min-height:0!important}
.rankGrid>.rankReviewWrap>[data-rank-review]:empty{display:none!important}
.rankGrid>.rankReviewWrap .cinelva-rating-controls{margin:0!important}
.rankGrid>.rankReviewWrap .rankCard .body{flex:1 1 auto!important}
@media(max-width:760px){.rankGrid>.rankReviewWrap{gap:3px!important}}
</style>
<link rel="icon" href="assets/cinelva_original_colors_transparent.png?v=20261023-clean" type="image/png">
<link rel="apple-touch-icon" href="assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#0a0c0f">

<style id="cinemap-brand-v1">
/* Cinemap brandTagline: premium editorial identity */
.brand{
  color:#f4efe5!important;
  font-family:Georgia,"Times New Roman","Yu Mincho","Hiragino Mincho ProN",serif!important;
  font-size:22px!important;
  font-weight:500!important;
  letter-spacing:-.035em!important;
  line-height:.92!important;
  display:inline-flex!important;
  flex-direction:column!important;
  align-items:flex-start!important;
  justify-content:center!important;
  text-decoration:none!important;
  white-space:nowrap!important;
  min-width:max-content;
}
.brand::after{
  content:"EXPLORE CINEMA";
  display:block;
  margin-top:6px;
  padding-left:1px;
  color:#cdbfa9;
  font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Yu Gothic",Meiryo,sans-serif;
  font-size:5.8px;
  font-weight:650;
  line-height:1;
  letter-spacing:.28em;
}
.brandA:after{display:none!important}
.brandTagline{font-family:inherit}
@media(max-width:430px){
  .brand{font-size:20px!important}
  .brand::after{font-size:5.2px;letter-spacing:.22em;margin-top:5px}
}
</style>

<style id="cinemap-brand-image-v3">
/* Approved B brand is a fixed artwork asset. CSS only controls placement/size. */
.gBrand{display:inline-flex!important;align-items:center!important;justify-content:flex-start!important;flex:0 0 auto;min-width:0;text-decoration:none!important;line-height:0}
.gBrandImage{display:block;width:132px;height:auto;max-width:none}
.gNav{height:58px!important;gap:8px!important}
@media(max-width:430px){
  .gNav{height:56px!important;gap:8px!important}
  .gBrandImage{width:132px}
  .gSearchForm{height:33px!important}
}
@media(max-width:370px){.gBrandImage{width:118px}}
</style>
<style id="cinelva-wordmark">
.gBrand{gap:5px!important;line-height:1!important}
.gBrandImage{width:33px!important;height:33px!important;object-fit:contain!important;flex:none}
.gBrandWord{color:#f2dfbb;font:600 21px/1 Georgia,"Times New Roman",serif;letter-spacing:-.045em;white-space:nowrap}
@media(max-width:370px){.gBrandImage{width:29px!important;height:29px!important}.gBrandWord{font-size:18px}}
</style><link rel="stylesheet" href="assets/theme.css?v=20261031-mobile-feedback">
<meta property="og:image" content="https://cinelva.app/assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<style>
.rankReviewWrap [data-rank-review],.awardCard [data-rank-review]{display:block;width:100%;margin:6px 0 0;padding:0;background:transparent;border:0}
.rankReviewWrap [data-rank-review] .cinelva-rating-controls,.awardCard [data-rank-review] .cinelva-rating-controls{width:100%}
.rankReviewWrap [data-rank-review] .cinelva-inline-score,.awardCard [data-rank-review] .cinelva-inline-score{margin:4px 0 0}
</style><style id="cinelva-ranking-integrated-card-v1">
/* One frame for poster, film information and shared review actions. */
.rankGrid>.rankReviewWrap{
 display:flex!important;flex-direction:column!important;gap:0!important;
 border:1px solid #303036!important;border-radius:9px!important;
 overflow:hidden!important;background:#101011!important;height:100%!important;
 box-sizing:border-box!important
}
.rankGrid>.rankReviewWrap>.rankCard{
 border:0!important;border-radius:0!important;background:transparent!important;
 flex:1 1 auto!important;margin:0!important;min-width:0!important
}
.rankGrid>.rankReviewWrap>[data-rank-review]{
 margin:0!important;padding:0!important;background:transparent!important;
 border:0!important;border-radius:0!important;flex:0 0 auto!important
}
.rankGrid>.rankReviewWrap>[data-rank-review] .cinelva-rating-controls,
.rankGrid>.rankReviewWrap>[data-rank-review] .cinelva-inline-controls,
.rankGrid>.rankReviewWrap>[data-rank-review] .cinelva-rate-controls{
 border:0!important;border-top:1px solid #303036!important;border-radius:0!important;
 margin:0!important;box-shadow:none!important
}
.rankGrid>.rankReviewWrap>[data-rank-review] .cinelva-rating-pair{min-width:0!important}
</style>
<style>/* Common movie grid across ranking categories */.rankGrid,.awardGrid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:9px!important}.awardCard{display:flex!important;flex-direction:column!important;min-width:0!important;padding:0!important;overflow:hidden}.awardPoster{width:100%!important;aspect-ratio:2/3!important;height:auto!important;object-fit:cover!important}.awardBody{padding:7px!important;min-width:0}.rankGrid .rankCard img{width:100%;aspect-ratio:2/3;object-fit:cover}.rankGrid .rankReviewWrap,.awardGrid .awardCard{min-width:0}.awardCard [data-rank-review]{width:100%!important;margin-top:auto!important}.rankGrid .cinelva-rating-controls,.awardGrid .cinelva-rating-controls{width:100%!important}</style><style id="cinelva-movie-row-alignment">
/* CINELVA shared movie-row alignment: equal columns, card heights and actions. */
.presetShelfGrid,#grid.grid,#grid.rankGrid,.rankGrid,.awardGrid{grid-template-columns:repeat(3,minmax(0,1fr))!important;align-items:stretch!important;grid-auto-flow:row!important;gap:9px!important}
.presetShelfGrid>.cinelva-discover-review-wrap,#grid>.cinelva-discover-review-wrap,#grid>.cinelva-rate-wrap,.rankGrid>.rankReviewWrap,.awardGrid>.awardCard{min-width:0!important;align-self:stretch!important;display:flex!important;flex-direction:column!important;height:100%!important}
.cinelva-discover-review-wrap>.presetCard,.cinelva-discover-review-wrap>.card,.cinelva-rate-wrap>.card,.rankReviewWrap>.rankCard{flex:1 1 auto!important;width:100%!important;min-width:0!important;max-width:none!important}
.presetShelfGrid .presetCardPoster,.cinelva-discover-review-wrap .poster,#grid .cinelva-rate-wrap .poster,.rankGrid .rankCard img,.awardGrid .awardPoster{width:100%!important;aspect-ratio:2/3!important;object-fit:cover!important;overflow:hidden!important}
.presetShelfGrid img,.cinelva-discover-review-wrap .poster img,#grid .cinelva-rate-wrap .poster img{display:block;width:100%;height:100%;object-fit:cover}
.cinelva-discover-review,.rankReviewWrap>[data-rank-review],.awardCard [data-rank-review]{margin-top:auto!important;width:100%!important;min-width:0!important;flex:0 0 auto!important}
.cinelva-rating-controls.cinelva-rating-controls-no-gauge{box-sizing:border-box!important;width:100%!important;min-width:0!important;margin:0!important}
.awardCard{display:flex!important;flex-direction:column!important}.awardCard [data-rank-review]{margin-top:auto!important}
</style><style id="award-shared-card-fix">.awardGrid .awardCard{display:flex!important;flex-direction:column!important;gap:0!important}.awardMovieLink{display:block!important;flex:1 1 auto!important;color:inherit!important;text-decoration:none!important;min-width:0!important}.awardMovieLink:focus-visible{outline:2px solid #78a8ff;outline-offset:-2px}.awardMovieLink .awardPoster{display:block;width:100%!important;aspect-ratio:2/3!important;object-fit:cover!important}.awardMovieLink .awardPoster[hidden]{display:none!important}.awardSourceLink{display:block;align-self:flex-start;margin:5px 7px 7px;color:var(--muted);font-size:10px;text-decoration:underline}.awardCard>[data-rank-review]{margin-top:auto!important;width:100%!important;min-height:43px}.awardCard>[data-rank-review]:empty{visibility:hidden}.rankGrid .rankReviewWrap>.cinelva-rate-wrap{display:contents!important}</style><style id="award-deduped-works">.awardGrid .awardCard{min-width:0;display:flex!important;flex-direction:column!important}.awardPosterFrame{width:100%;aspect-ratio:2/3;background:#17191f;position:relative;overflow:hidden}.awardPosterFrame>.awardPoster{display:block;width:100%;height:100%!important;aspect-ratio:2/3;object-fit:cover}.awardPosterFrame>.awardPoster[hidden],.awardPosterPlaceholder[hidden]{display:none!important}.awardPosterPlaceholder{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:7px;color:var(--muted);font-size:10px}.awardSourceLinks{display:flex;flex-wrap:wrap;gap:2px 8px;padding:0 7px 6px}.awardSourceLinks .awardSourceLink{margin:0;font-size:10px}.awardCard .awardMeta{overflow-wrap:anywhere}.awardCard [data-rank-review]{margin-top:auto!important}.awardCard [data-rank-review]:empty{display:none!important}</style><style id="cinelva-award-common-grid">
#grid.awardGrid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;align-items:stretch!important;gap:8px!important}
#grid.awardGrid>.awardCard{display:flex!important;flex-direction:column!important;min-width:0!important;height:100%!important;gap:0!important}
#grid.awardGrid .awardMovieLink{display:flex!important;flex-direction:column!important;min-width:0!important;flex:1!important}
#grid.awardGrid .awardPosterFrame{width:100%!important;aspect-ratio:2/3!important;min-height:0!important}
#grid.awardGrid .awardPoster,#grid.awardGrid .awardPosterPlaceholder{width:100%!important;height:100%!important;object-fit:cover!important}
#grid.awardGrid .awardSourceLinks{margin-top:auto!important}
#grid.awardGrid [data-rank-review]{width:100%!important;min-width:0!important;margin-top:6px!important}
@media(max-width:600px){#grid.awardGrid>.awardCard{padding:4px!important}#grid.awardGrid .awardTitle{font-size:11px!important}}
</style><script src="js/cinelva-movie-identity.js?v=20261130-movie-info"></script>
<style id="p593-compound-posters">
.boxPosterSet{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px;width:100%;background:#0b0c10}
.boxPosterTile{position:relative;display:block;min-width:0;aspect-ratio:2/3;background:#17191f;overflow:hidden}
.rankGrid .rankCard .boxPosterSet img{display:block;width:100%!important;height:100%!important;aspect-ratio:2/3!important;object-fit:cover!important}
.boxPosterTileFallback{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:10px}
.boxPosterTileFallback[hidden]{display:none!important}
.boxGroupNote{margin-top:4px;color:var(--muted);font-size:10px;line-height:1.35}
</style>
</head>
<body>
<header class="gTop"><div class="wrap gNav"><a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><form class="gSearchForm" action="search.html" method="get"><input class="gSearch" name="search" type="search" placeholder="作品を検索" autocomplete="off" aria-label="作品を検索"><button class="gSearchBtn" type="submit" aria-label="検索">⌕</button></form><button class="gMenuBtn" id="gMenuBtn" aria-label="メニュー"><span class="gMenuLines" aria-hidden="true"></span></button></div></header>
<div class="gDrawerMask" id="gDrawerMask"></div><aside class="gDrawer" id="gDrawer"><div class="gDrawerHead"><a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><button class="gDrawerClose" id="gDrawerClose" aria-label="閉じる">×</button></div><a href="index.html">カレンダー</a><a href="discover.html">映画を探す</a><a href="rankings.html">ランキング</a><a href="theaters.html">映画館を探す</a><a href="experience.html">上映方式</a><a href="my-cinelva/">My Cinelva</a> <a href="my-best10.html">My Best 10</a>
 <a href="feedback.html">ご意見・ご要望</a>
</aside>
<main class="wrap"><section class="hero"><h1>ランキング</h1></section>
<div class="chartAxes"><div class="filterLabel">ランキング</div><div class="chips" id="axisChips"><button class="chip active" data-axis="rating">TMDB評価</button><button class="chip" data-axis="boxoffice">興行収入</button><button class="chip" data-axis="awards">受賞作品</button></div></div>
<div id="ratingFilters"><div class="filterLabel">地域</div><div class="chips" id="regionChips"></div><div class="filterLabel">ジャンル</div><div class="chips" id="genreChips"></div><div class="filterLabel">年代</div><div class="chips" id="eraChips"></div></div>
<div id="awardsIntro" style="display:none;margin:0 0 18px"><div class="note" style="margin-bottom:12px">アカデミー賞・主要映画賞・主要国際映画祭の受賞結果。年代・授賞年・賞・受賞部門で絞り込めます。</div><div class="filterLabel">年代</div><div class="chips" id="awardEraChips"></div><details class="olderEras" id="awardOlderEras"><summary>＋ 1980年以前を表示</summary><div class="chips" id="awardOldEraChips"></div></details><div class="filterLabel">授賞年</div><div class="chips" id="awardYearChips"></div><div class="note" id="awardCoverage" style="margin:8px 0 12px"></div><div class="filterLabel">賞・映画祭</div><div class="chips" id="awardOrgChips"></div><div class="filterLabel">受賞部門</div><div class="chips" id="awardCategoryChips"></div></div>
<div id="boxFilters" style="display:none"><div class="filterLabel">集計市場</div><div class="chips" id="boxMarketChips"></div><p class="note" id="boxMarketNote"></p><div class="filterLabel">作品区分（邦画・洋画）</div><div class="chips" id="boxRegionChips"></div><div class="filterLabel">期間</div><div class="chips" id="boxEraChips"></div></div>
<div class="rankGrid" id="grid"></div><div class="moreWrap"><button class="moreBtn" id="moreBtn">もっと見る</button></div><div class="note" id="sourceNote"></div><div style="margin:28px 0 12px;text-align:center;color:#777;font-size:11px">Cinelva</div></main>
<script>
let currentBox={},boxMarket="Japan",worldBoxPage=1,worldBoxRequest=0;
let rankings={},manifest={},yearRankings={},yearValue="",legacyGenres={},boxoffice={},awards=[],axis=new URLSearchParams(location.search).get("axis")||"rating";
let qs=new URLSearchParams(location.search),regionActive="すべて",genreActive="すべて",eraActive="すべて",boxRegion="すべて",boxEra=qs.get("boxYear")||"歴代",awardEra=qs.get("era")||"すべて",awardYear=qs.get("year")||"",awardOrg=qs.get("award")||"すべて",awardCategory=qs.get("category")||"すべて",movieLookupCache=new Map();
const rankingStateKey='cinelva-ranking-state-v2';
function restoreRankingState(){try{const saved=JSON.parse(sessionStorage.getItem(rankingStateKey)||'{}');const q=new URLSearchParams(location.search);axis=q.get('axis')||saved.axis||axis;for(const [key,value] of Object.entries({regionActive:'regionActive',genreActive:'genreActive',eraActive:'eraActive',boxRegion:'boxRegion',boxEra:'boxEra',awardEra:'awardEra',awardYear:'awardYear',awardOrg:'awardOrg',awardCategory:'awardCategory'})){if(typeof saved[key]==='string'&&saved[key]){switch(key){case 'regionActive':regionActive=saved[key];break;case 'genreActive':genreActive=saved[key];break;case 'eraActive':eraActive=saved[key];break;case 'boxRegion':boxRegion=saved[key];break;case 'boxEra':boxEra=q.get('boxYear')||saved[key];break;case 'awardEra':awardEra=q.get('era')||saved[key];break;case 'awardYear':awardYear=q.get('year')||saved[key];break;case 'awardOrg':awardOrg=q.get('award')||saved[key];break;case 'awardCategory':awardCategory=q.get('category')||saved[key];break;}}}if(saved.scrollY>0)window.addEventListener('load',()=>requestAnimationFrame(()=>window.scrollTo(0,saved.scrollY)),{once:true});}catch{}}
function saveRankingState(){try{sessionStorage.setItem(rankingStateKey,JSON.stringify({axis,regionActive,genreActive,eraActive,boxRegion,boxEra,awardEra,awardYear,awardOrg,awardCategory,scrollY:window.scrollY}));}catch{}}
restoreRankingState();window.addEventListener('pagehide',saveRankingState);
const $=s=>document.querySelector(s);const uniqById=list=>{const m=new Map();list.forEach(x=>{const k=x.id||x.title,p=m.get(k);if(!p||(x.score||0)>(p.score||0))m.set(k,x)});return [...m.values()]};
function allRegions(){return ["すべて",...Object.keys(rankings||{}),"アジア"]}function baseRegions(){return regionActive==="アジア"?[]:regionActive==="すべて"?Object.keys(rankings||{}):[regionActive]}function allGenres(regions){const s=new Set();regions.forEach(r=>Object.keys(rankings[r]||{}).forEach(g=>s.add(g)));return [...s]}function availableEras(regions,genres){const s=new Set();regions.forEach(r=>genres.forEach(g=>Object.keys(((rankings[r]||{})[g]||{})).forEach(e=>s.add(e))));return [...s]}
function yearList(regions,genre){let list=[];regions.forEach(r=>{const gs=Object.keys(yearRankings[r]||{});(genre==="すべて"?gs:[genre]).forEach(g=>list.push(...((yearRankings[r]||{})[g]||[])))});return uniqById(list).sort((a,b)=>(b.score||0)-(a.score||0)||(b.votes||0)-(a.votes||0))}
function ratingList(regions,genre,era){if(era==="今年")return yearList(regions,genre);let list=[];regions.forEach(r=>{const gs=Object.keys(rankings[r]||{});(genre==="すべて"?gs:[genre]).forEach(g=>{const byEra=((rankings[r]||{})[g]||{});if(era==="すべて")Object.values(byEra).forEach(rows=>list.push(...(rows||[])));else list.push(...((byEra[era])||[]))})});return uniqById(list).sort((a,b)=>(b.score||0)-(a.score||0)||(b.votes||0)-(a.votes||0))}
function card(m,i){const id=m.id||m.tmdbId||"",href=id?"search.html?id="+encodeURIComponent(id)+"&search="+encodeURIComponent(m.title||""):(m.tmdb||"#");return '<a class="rankCard" href="'+href+'">'+(m.poster?'<img src="'+m.poster+'" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><div class="rankPosterPlaceholder" hidden></div>':'<div class="rankPosterPlaceholder"></div>')+'<div class="body"><div class="no">#'+(i+1)+'</div><div class="title">'+m.title+'</div><div class="meta">'+((m.date||m.year)?'日本公開 '+(m.date||m.year):'日本公開日未確認')+' · '+(m.votes||0)+'票</div><div class="meta">Cinelvaで深掘る →</div></div></a>'}

function ratingCard(m,i){const id=String(m.tmdbId||m.id||'');const title=String(m.title||'');return '<div class="rankReviewWrap" data-rating-film="'+awardEscape(title)+'" data-rating-id="'+awardEscape(id)+'" data-rating-score="'+awardEscape(String(m.score??m.vote_average??''))+'" data-rating-votes="'+awardEscape(String(m.votes??m.vote_count??''))+'">'+card(m,i)+'<div data-rank-review></div></div>'}
const ASIA_GENRES={"すべて":"","ドラマ":"18","コメディ":"35","アクション":"28","SF":"878","スリラー":"53","ホラー":"27","恋愛":"10749","アニメ":"16","犯罪":"80","ドキュメンタリー":"99","ファンタジー":"14"};
async function renderAsiaRating(){
 const regionOpts=allRegions();$("#regionChips").innerHTML=regionOpts.map(x=>'<button class="chip '+(x===regionActive?'active':'')+'" data-region="'+x+'">'+x+'</button>').join("");const genreOpts=Object.keys(ASIA_GENRES);if(!genreOpts.includes(genreActive))genreActive="すべて";$("#genreChips").innerHTML=genreOpts.map(x=>'<button class="chip '+(x===genreActive?'active':'')+'" data-genre="'+x+'">'+x+'</button>').join("");const eraOpts=["すべて","今年","2020年代","2010年代","2000年代","1990年代","1980年代"];if(!eraOpts.includes(eraActive))eraActive="すべて";$("#eraChips").innerHTML=eraOpts.map(x=>'<button class="chip '+(x===eraActive?'active':'')+'" data-era="'+x+'">'+x+'</button>').join("");document.querySelectorAll('[data-region]').forEach(b=>b.onclick=()=>{regionActive=b.dataset.region;genreActive="すべて";eraActive="すべて";render()});document.querySelectorAll('[data-genre]').forEach(b=>b.onclick=()=>{genreActive=b.dataset.genre;render()});document.querySelectorAll('[data-era]').forEach(b=>b.onclick=()=>{eraActive=b.dataset.era;render()});let p=new URLSearchParams({country:"KR|CN|HK|TW|IN|TH|PH|ID|MY|SG",sort:"vote_average.desc",rating:"6.5",votes:"150"});if(genreActive!=="すべて")p.set("genre",ASIA_GENRES[genreActive]);if(eraActive==="今年"){const y=String(new Date().getFullYear());p.set("from",y);p.set("to",y)}else if(/年代$/.test(eraActive)){const y=eraActive.slice(0,4);p.set("from",y);p.set("to",String(Number(y)+9))}$("#grid").className="rankGrid";$("#grid").innerHTML='<div class="empty">読み込み中…</div>';try{const r=await fetch("https://cinelva-api.vongole-bianco-7.workers.dev/api/discover?"+p.toString(),{cache:"no-store"}),d=await r.json(),list=d.movies||[];$("#grid").innerHTML=list.length?list.map(ratingCard).join(""):'<div class="empty">該当作品がありません</div>';$("#sourceNote").textContent="アジア制作映画 · TMDB評価順";mountRankingGauges()}catch{$("#grid").innerHTML='<div class="empty">ランキングを取得できませんでした</div>'}
}
function renderRating(){if(regionActive==="アジア"){renderAsiaRating();return}const regions=baseRegions(),genres=allGenres(regions),genreOpts=["すべて",...genres];if(!genreOpts.includes(genreActive))genreActive="すべて";const useGenres=genreActive==="すべて"?genres:[genreActive];let eras=availableEras(regions,useGenres);const eraNum=e=>{const m=String(e).match(/(\d{4})/);return m?Number(m[1]):-1};eras.sort((a,b)=>eraNum(b)-eraNum(a)||String(b).localeCompare(String(a),"ja"));const eraOpts=["すべて","今年",...eras];if(!eraOpts.includes(eraActive))eraActive="すべて";$("#regionChips").innerHTML=allRegions().map(x=>'<button class="chip '+(x===regionActive?'active':'')+'" data-region="'+x+'">'+x+'</button>').join("");$("#genreChips").innerHTML=genreOpts.map(x=>'<button class="chip '+(x===genreActive?'active':'')+'" data-genre="'+x+'">'+x+'</button>').join("");$("#eraChips").innerHTML=eraOpts.map(x=>'<button class="chip '+(x===eraActive?'active':'')+'" data-era="'+x+'">'+x+'</button>').join("");document.querySelectorAll("[data-region]").forEach(b=>b.onclick=()=>{regionActive=b.dataset.region;genreActive="すべて";eraActive="すべて";render()});document.querySelectorAll("[data-genre]").forEach(b=>b.onclick=()=>{genreActive=b.dataset.genre;eraActive="すべて";render()});document.querySelectorAll("[data-era]").forEach(b=>b.onclick=()=>{eraActive=b.dataset.era;render()});const list=ratingList(regions,genreActive,eraActive).slice(0,80);$("#grid").className="rankGrid";$("#grid").innerHTML=list.length?list.map(ratingCard).join(""):'<div class="empty">該当作品がありません</div>';$("#sourceNote").textContent=(eraActive==="今年"?(yearValue||new Date().getFullYear())+"年公開作品 · ":"")+"TMDB評価順";mountRankingGauges()}
const normalizeBoxTitle=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
function isGroupedBoxTitle(title){
 const value=String(title||'');
 const unseparatedPairs=[
  ['仮面ライダーオーズ WONDERFUL 将軍と21のコアメダル','海賊戦隊ゴーカイジャー THE MOVIE'],
  ['仮面ライダーオーズ THE MOVIE みんなで宇宙キターッ!','特命戦隊ゴーバスターズ THE MOVIE'],
  ['仮面ライダージオウ Over Quartzer','騎士竜戦隊リュウソウジャー THE MOVIE'],
  ['ポケモン・ザ・ムービーXY 光輪(リング)の超魔神フーパ','ピカチュウとポケモンおんがくたい']
 ];
 if(unseparatedPairs.some(([first,second])=>value.includes(first)&&value.includes(second)))return true;
 if(/\s\/\s/.test(value)||/「[^」]+」\s*「[^」]+」|『[^』]+』\s*『[^』]+』/.test(value))return true;
 const parts=value.split(/[\/／]/);
 if(parts.length!==2)return false;
 const [left,right]=parts;
 const franchisePairs=[['男はつらいよ','釣りバカ日誌'],['ドラえもん','チンプイ'],['リング','らせん']];
 if(franchisePairs.some(([first,second])=>(left.includes(first)&&right.includes(second))||(right.includes(first)&&left.includes(second))))return true;
 if((left.includes('仮面ライダー')&&right.includes('戦隊'))||(right.includes('仮面ライダー')&&left.includes('戦隊')))return true;
 if(/[」』]\s*$/.test(left)&&/^\s*ピカチュウ[、と]/.test(right))return true;
 return left.includes('劇場版')&&right.includes('劇場版');
}
let boxMovieIndexPromise=null;
function collectPosterMovies(value,rows){if(Array.isArray(value)){for(const item of value){if(item&&typeof item==='object'&&item.poster&&(item.title||item.original_title))rows.push(item);else collectPosterMovies(item,rows)}return}if(value&&typeof value==='object')Object.values(value).forEach(item=>collectPosterMovies(item,rows))}
async function localBoxMovies(){if(!boxMovieIndexPromise)boxMovieIndexPromise=Promise.allSettled([fetch('data/movies.json').then(r=>{if(!r.ok)throw Error('movies');return r.json()}),fetch('data/rankings.json').then(r=>{if(!r.ok)throw Error('rankings');return r.json()})]).then(parts=>{let rows=[];for(const p of parts){if(p.status!=='fulfilled')continue;const v=p.value;collectPosterMovies(Array.isArray(v)?v:(v.movies||[]),rows);collectPosterMovies(v.rankings||{},rows)}return rows});return boxMovieIndexPromise;}
function boxMovieId(row){return row.tmdbId||row.tmdb_id||row.movieId||null}
function boxPosterUrl(value){const raw=String(value||'').trim();if(!raw)return '';if(/^https?:\/\//i.test(raw))return raw;if(raw.startsWith('//'))return 'https:'+raw;if(raw.startsWith('/'))return raw.startsWith('/images/')?raw:'https://image.tmdb.org/t/p/w342'+raw;if(/^(?:w\d+|original)\//.test(raw))return 'https://image.tmdb.org/t/p/'+raw;return ''}
function boxPosterItems(row){
 if(!row||!isGroupedBoxTitle(row.title))return [];
 const parts=String(row.title).split(/\s\/\s/).map(normalizeBoxTitle),items=Array.isArray(row.posters)?row.posters:[];
 if(parts.length<2||items.length!==parts.length)return [];
 const ids=new Set(),resolved=[];
 for(const item of items){
  const id=Number(item?.tmdbId||item?.tmdb_id||item?.id||0),title=normalizeBoxTitle(item?.title),year=Number(item?.year),poster=boxPosterUrl(item?.poster),tmdb=String(item?.tmdb||item?.tmdb_url||'');
  if(!id||ids.has(id)||!parts.includes(title)||year!==Number(row.year)||tmdb!==`https://www.themoviedb.org/movie/${id}`||!/^https:\/\/image\.tmdb\.org\/t\/p\/(?:w\d+|original)\/[^?#]+$/i.test(poster))return [];
  ids.add(id);resolved.push({...item,tmdbId:id,poster});
 }
 return new Set(resolved.map(item=>normalizeBoxTitle(item.title))).size===parts.length?resolved:[];
}

async function resolveMovie(name,id,year){
 if(/\s\/\s/.test(String(name||'')))return null;
 const key=String(id||'')+'|'+name+'|'+String(year||'');
 if(movieLookupCache.has(key))return movieLookupCache.get(key);
 const norm=normalizeBoxTitle(name);
 const identity=window.CinelvaMovieIdentity;
 let hit=identity?.resolve({title:name,tmdbId:id,year})||null;
 try{
  const local=await localBoxMovies();
  const matches=local.filter(m=>(normalizeBoxTitle(m.title)===norm||normalizeBoxTitle(m.original_title)===norm)&&(!year||Number(m.year||String(m.date||m.release_date||'').slice(0,4))===Number(year)));
  const ids=new Set(matches.map(m=>String(m.tmdbId||m.tmdb_id||m.id)));
  hit=(id?local.find(m=>String(m.tmdbId||m.tmdb_id||m.id)===String(id)):ids.size===1?matches[0]:null)||hit;
 }catch{}
 const posterOf=m=>boxPosterUrl(m?.poster||m?.posterUrl||m?.poster_url||m?.poster_path||m?.posterPath||m?.image);
 if(!hit||!posterOf(hit)){
  try{
   const p=new URLSearchParams({q:name,limit:'30'});
   const r=await fetch('https://cinelva-api.vongole-bianco-7.workers.dev/api/movies?'+p,{cache:'no-store'});
   if(r.ok){
    const d=await r.json();
    const rows=[...(d.movies||[]),...(d.external||[]),...(d.results||[])];
    const names=m=>[m.title,m.original_title,m.originalTitle,m.name,m.japanese_title].map(normalizeBoxTitle);
    const matches=rows.filter(m=>names(m).includes(norm));
    const eligible=matches.filter(m=>!year||Number(m.year||String(m.release_date||m.releaseDate||'').slice(0,4))===Number(year));
    const ids=new Set(eligible.map(m=>String(m.tmdbId||m.tmdb_id||m.id)));
    const match=id?rows.find(m=>String(m.tmdbId||m.tmdb_id||m.id)===String(id)):ids.size===1?eligible[0]:null;
    if(match)hit=posterOf(match)?match:hit||match;
   }
  }catch{}
 }
 // When the catalog title differs from the international title, retry known verified aliases.
 if(!posterOf(hit)&&/^(?:アナと雪の女王|アナと雪の女王2)$/.test(name)){
  const alias=name==='アナと雪の女王'?'Frozen':'Frozen II';
  try{const response=await fetch('https://cinelva-api.vongole-bianco-7.workers.dev/api/movies?'+new URLSearchParams({q:alias,limit:'30'}),{cache:'no-store'});if(response.ok){const data=await response.json();const id=name==='アナと雪の女王'?109445:330457;const rows=[...(data.movies||[]),...(data.external||[]),...(data.results||[])];const found=rows.find(m=>Number(m.tmdbId||m.tmdb_id||m.id)===id&&posterOf(m));if(found)hit=found;}}catch{}
 }
 if(hit)hit=identity?.ingest(hit)||hit;
 movieLookupCache.set(key,hit);
 return hit;
}
async function hydrateOneBoxCard(card){
 const name=card.dataset.boxFilm;if(!name)return;
 // Pre-2000 Eiren rows can represent two co-billed films in one official row.
 // Resolving that combined label as one TMDB movie can attach the wrong artwork.
 if(isGroupedBoxTitle(name))return;
 const id=card.dataset.boxId||null,year=card.dataset.boxYear||null;
 const current=card.querySelector('[data-box-poster]');if(current?.complete&&current.naturalWidth>0)return;
 const movie=await window.CinelvaMovieIdentity?.fetchOne({title:name,tmdbId:id,year})||await resolveMovie(name,id,year);if(!movie)return;
 const img=card.querySelector('[data-box-poster]'),ph=card.querySelector('[data-box-placeholder]');
 const poster=boxPosterUrl(movie.poster||movie.posterUrl||movie.poster_url||movie.poster_path||movie.posterPath||movie.image);
 if(img&&poster){img.onerror=()=>{img.hidden=true;if(ph)ph.hidden=false};img.onload=()=>{img.hidden=false;if(ph)ph.hidden=true};img.src=poster}
 const resolvedId=movie.tmdbId||movie.tmdb_id||movie.id||id;
 if(resolvedId){card.dataset.boxId=String(resolvedId);const link=card.querySelector('a.rankCard');if(link)link.href='search.html?id='+encodeURIComponent(resolvedId)+'&search='+encodeURIComponent(movie.title||name);}
}
function hydrateBoxCardsLazy(){const cards=[...document.querySelectorAll("[data-box-film]")];if(!("IntersectionObserver" in window)){cards.forEach(c=>hydrateOneBoxCard(c));return}const io=new IntersectionObserver(entries=>entries.forEach(e=>{if(!e.isIntersecting)return;io.unobserve(e.target);hydrateOneBoxCard(e.target)}),{rootMargin:"500px 0px"});cards.forEach(c=>io.observe(c))}
function productionBucket(movie,row){if(row.region==="邦画")return "国内";if(row.region==="洋画")return "国外";const raw=[...(movie?.countries||[]),...(movie?.origin_country||[]),...(movie?.production_countries||[]),...(row.country?[row.country]:[]),...(row.production_country?[row.production_country]:[])];const cs=raw.map(x=>typeof x==="string"?x:String(x?.name||x?.iso_3166_1||x?.code||"")).filter(Boolean);const isJapan=cs.some(c=>{const v=c.toLowerCase();return v==="jp"||v.includes("japan")});return isJapan?"国内":"国外"}
async function renderJapanBox(){const regions=["すべて","国内","国外"];$("#boxRegionChips").innerHTML=regions.map(x=>'<button class="chip '+(x===boxRegion?'active':'')+'" data-box-region="'+x+'">'+({国内:"日本映画（邦画）",国外:"海外映画（洋画）"}[x]||x)+'</button>').join("");const thisYear=String(new Date().getFullYear()),years=[...new Set([thisYear,...Object.keys(boxoffice.by_year||{})])].sort((a,b)=>Number(b)-Number(a)),periods=["歴代",...years];if(!periods.includes(boxEra))boxEra="歴代";$("#boxEraChips").innerHTML=periods.map(x=>'<button class="chip '+(x===boxEra?'active':'')+'" data-box-era="'+x+'">'+(x===thisYear?x+'年（今年）':x)+'</button>').join("");document.querySelectorAll('[data-box-region]').forEach(b=>b.onclick=()=>{boxRegion=b.dataset.boxRegion;render()});document.querySelectorAll('[data-box-era]').forEach(b=>b.onclick=()=>{boxEra=b.dataset.boxEra;render()});let raw=boxEra==="歴代"?(boxoffice.all_time||[]):(boxEra===String(currentBox.year)?(currentBox.movies||[]):((boxoffice.by_year||{})[boxEra]||[]));const bucket=m=>productionBucket(null,m);let list=boxRegion==="すべて"?raw:raw.filter(x=>bucket(x)===boxRegion);list=[...list].sort((a,b)=>(b.gross||0)-(a.gross||0));const seenBox=new Set(),seenBoxIds=new Set();list=list.filter(m=>{const id=m.tmdbId||m.tmdb_id||m.movieId;const title=String(m.original_title||m.title||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');const key='title:'+title+'|'+String(m.year|| (boxEra==='歴代'?'':boxEra));if(seenBox.has(key)||(id&&seenBoxIds.has(String(id))))return false;seenBox.add(key);if(id)seenBoxIds.add(String(id));return true;});let priorGross=null,displayRank=0;list=list.map((movie,index)=>{const gross=Number(movie.gross||0);if(index===0||gross!==priorGross)displayRank=index+1;priorGross=gross;return {...movie,displayRank};});$("#grid").className="rankGrid";$("#grid").innerHTML=list.length?list.map((m,i)=>{
 const posters=boxPosterItems(m),poster=boxPosterUrl(m.poster),isVerifiedGroup=posters.length>0;
 const artwork=isVerifiedGroup
  ? '<div class="boxPosterSet" data-box-poster-set>'+posters.map(item=>'<span class="boxPosterTile"><img data-box-group-poster loading="lazy" alt="'+awardEscape(item.title)+'" src="'+awardEscape(item.poster)+'" onload="this.hidden=false;this.nextElementSibling.hidden=true" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="boxPosterTileFallback" hidden>画像なし</span></span>').join('')+'</div>'
  : '<img data-box-poster loading="lazy" alt="" '+(poster?'src="'+poster+'" ':'')+'onload="this.hidden=false;this.nextElementSibling.hidden=true" onerror="this.hidden=true;this.nextElementSibling.hidden=false" '+(poster?'':'hidden')+'><div class="rankPosterPlaceholder" data-box-placeholder '+(poster?'hidden':'')+'></div>';
 const title=awardEscape(m.title),grouped=isGroupedBoxTitle(m.title);
 const groupNote=isVerifiedGroup?'<div class="boxGroupNote">同一行の作品ポスター（収入は合算）</div>':'';
 return '<div class="rankReviewWrap" data-box-film="'+title+'" data-box-grouped="'+(grouped?'true':'false')+'" data-box-id="'+String(boxMovieId(m)||'')+'" data-box-year="'+String(m.year||(boxEra==='歴代'?'':boxEra))+'"><a class="rankCard" data-box-grouped="'+(grouped?'true':'false')+'" href="search.html?search='+encodeURIComponent(m.title)+'">'+artwork+'<div class="body"><div class="no">#'+m.displayRank+'</div><div class="title">'+title+'</div>'+groupNote+'<div class="meta">'+(m.year||boxEra||'')+' · '+bucket(m)+'</div><div class="meta" style="font-weight:800;color:var(--ink)">'+(m.metric||"興行収入")+' '+Number(m.gross||0).toFixed(1)+'億円</div></div></a><div data-rank-review></div></div>'
}).join(''):'<div class="empty">'+(boxEra===thisYear&&!boxoffice.by_year?.[thisYear]?thisYear+'年の日本興行収入は未収録です。映連の年次統計は翌年1月に発表されます。':'該当作品がありません')+'</div>';const pre2000=boxEra!=="歴代"&&Number(boxEra)<2000;$("#sourceNote").textContent=pre2000?"日本映画製作者連盟 · 1999年以前は配給収入（興行収入とは指標が異なります） · 日本市場の邦画/洋画区分":"日本市場のみ（海外映画も日本での収入） · 邦画/洋画は公式資料の区分 · "+(boxEra==="歴代"?"歴代ベスト100":""+boxEra+"年");if(boxEra===String(currentBox.year))$("#sourceNote").innerHTML=awardEscape(currentBox.coverage||"")+" · "+awardEscape(currentBox.as_of||"")+'時点 · <a href="'+awardEscape(currentBox.source_url||"")+'" target="_blank" rel="noopener">東宝公式資料</a>';hydrateBoxCardsLazy();mountRankingGauges()}

async function renderBox(){
 const request=++worldBoxRequest;
 $("#boxMarketChips").innerHTML=[['Japan','日本'],['worldwide','世界累計']].map(([key,label])=>'<button class="chip '+(boxMarket===key?'active':'')+'" data-box-market="'+key+'">'+label+'</button>').join('');
 document.querySelectorAll('[data-box-market]').forEach(b=>b.onclick=()=>{boxMarket=b.dataset.boxMarket;worldBoxPage=1;render()});
 $("#boxMarketNote").textContent=boxMarket==='Japan'?'邦画・洋画とも日本の映画館での収入。今年は公式発表済み作品の途中経過です。':'世界の映画館での累計収入（米ドル）。年は世界での初公開年です。その年だけの売上ではありません。';
 if(boxMarket==='Japan'){await renderJapanBox();return}
 $("#boxRegionChips").innerHTML='<span class="note">全製作国</span>';
 const years=['歴代',String(new Date().getFullYear()),'2025','2024','2023','2022'];if(!years.includes(boxEra))boxEra='歴代';
 $("#boxEraChips").innerHTML=years.map(x=>'<button class="chip '+(boxEra===x?'active':'')+'" data-world-era="'+x+'">'+(x==='歴代'?x:x+'年公開')+'</button>').join('');
 document.querySelectorAll('[data-world-era]').forEach(b=>b.onclick=()=>{boxEra=b.dataset.worldEra;worldBoxPage=1;render()});
 $("#grid").className='rankGrid';$("#grid").innerHTML='<div class="empty">世界興収を読み込み中…</div>';$("#sourceNote").textContent='';
 try{
  const p=new URLSearchParams({page:String(worldBoxPage)});if(boxEra!=='歴代')p.set('year',boxEra);
  const r=await fetch('https://cinelva-api.vongole-bianco-7.workers.dev/api/boxoffice-world?'+p);if(!r.ok)throw new Error('unavailable');const d=await r.json();if(request!==worldBoxRequest||axis!=='boxoffice'||boxMarket!=='worldwide')return;
  const rows=(d.movies||[]).filter(m=>m.currency==='USD'&&Number(m.revenue)>0);
  $("#grid").innerHTML=rows.length?rows.map(m=>'<div class="rankReviewWrap" data-box-film="'+awardEscape(m.title)+'" data-box-id="'+Number(m.id)+'" data-gross="'+Number(m.revenue)+'" data-box-year="'+awardEscape(m.year||'')+'"><a class="rankCard" href="search.html?id='+Number(m.id)+'"><img loading="lazy" alt="" src="'+awardEscape(m.poster||'')+'" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><div class="rankPosterPlaceholder" hidden></div><div class="body"><div class="no">#'+Number(m.displayRank)+'</div><div class="title">'+awardEscape(m.title)+'</div><div class="meta">'+awardEscape(m.release_date?'日本公開日 '+m.release_date.slice(0,10):'日本公開日未確認')+'</div><div class="meta">世界累計 $'+Number(m.revenue).toLocaleString('en-US')+'</div></div></a><div data-rank-review></div></div>').join(''):'<div class="empty">確認できる世界興収がありません</div>';
  $("#sourceNote").textContent='TMDB · 世界累計（USD） · インフレ調整なし · '+String(d.checked_at||'').slice(0,10)+'取得'+(d.partial?' · 未取得・金額不明の作品を除外':'');
  const more=$("#moreBtn");more.style.display=d.has_more?'inline-block':'none';more.textContent='次の10作品';more.onclick=()=>{worldBoxPage++;renderBox()};mountRankingGauges();
 }catch{if(request===worldBoxRequest&&axis==='boxoffice')$("#grid").innerHTML='<div class="empty">世界興収を取得できませんでした。時間をおいて再度お試しください。</div>'}
}

function awardFilmName(m){return String(m.film_title||m.title||"").split(" — ")[0].trim()}
function awardEscape(v){return String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}
function groupAwardWorks(rows){
 const grouped=new Map(),idByTitle=new Map();
 for(const m of rows){const title=normalizeBoxTitle(awardFilmName(m)),id=Number(m.tmdb_id||0);if(id>0&&title)idByTitle.set(title,id);}
 for(const m of rows){
  const title=awardFilmName(m),name=normalizeBoxTitle(title),id=Number(m.tmdb_id||0)||idByTitle.get(name)||0;
  const key=id>0?'tmdb:'+id:name?'title:'+name:'unresolved:'+String(m.work_id||m.year);
  if(!grouped.has(key))grouped.set(key,{key,id,title,rows:[],year:m.year,workId:m.work_id||'',source:m.source});
  grouped.get(key).rows.push(m);
 }
 return [...grouped.values()];
}
function awardCatalogMovie(group){
 return group.id?window.CinelvaMovieIdentity?.resolve({tmdbId:group.id})||null:null;
}
async function resolveUnmatchedAwardFilm(group){
 const name=normalizeBoxTitle(group.title),year=Number(group.year||0);
 if(!name||!year)return null;
 try{
  const response=await fetch("https://cinelva-api.vongole-bianco-7.workers.dev/api/movies?"+new URLSearchParams({q:group.title,limit:"30"}),{cache:"force-cache"});
  if(!response.ok)return null;
  const data=await response.json(),rows=[...(data.movies||[]),...(data.external||[]),...(data.results||[])];
  const matches=rows.filter(m=>{
   const titles=[m.title,m.original_title,m.originalTitle,m.name,m.japanese_title];
   const released=Number(String(m.release_date||m.releaseDate||m.year||"").slice(0,4));
   return titles.some(t=>normalizeBoxTitle(t)===name)&&released>=year-2&&released<=year&&Number(m.tmdbId||m.tmdb_id||m.id)>0&&boxPosterUrl(m.poster||m.posterUrl||m.poster_path||m.posterPath);
  });
  const ids=new Set(matches.map(m=>Number(m.tmdbId||m.tmdb_id||m.id)));
  return ids.size===1?matches[0]:null;
 }catch{return null}
}
async function hydrateAwardCards(groups){
 const cards=[...document.querySelectorAll('#grid .awardCard[data-award-key]')];
 let cursor=0;
 async function worker(){
  while(cursor<cards.length){
   const card=cards[cursor++],key=card.dataset.awardKey;
   const group=groups.find(g=>g.key===key);
   if(!group||!card.isConnected)continue;
   const existing=awardCatalogMovie(group);
   // Unresolved identity must not be assigned a poster from an unrelated title match.
   let movie=existing;
   if(group.id&&!boxPosterUrl(existing?.poster)){
    const found=await window.CinelvaMovieIdentity?.fetchOne({title:group.title,tmdbId:group.id})||await resolveMovie(group.title,String(group.id));
    if(Number(found?.tmdbId||found?.tmdb_id||found?.id)===group.id)movie=found;
   }
   if(!boxPosterUrl(movie?.poster||movie?.posterUrl||movie?.poster_path||movie?.posterPath)){
    const fallback=await resolveUnmatchedAwardFilm(group);
    if(fallback&&(!group.id||Number(fallback.tmdbId||fallback.tmdb_id||fallback.id)===group.id))movie=fallback;
   }
   if(!card.isConnected||card.dataset.awardKey!==key)continue;
   const poster=window.CinelvaMovieIdentity?.posterFor(movie)||boxPosterUrl(movie?.poster||movie?.posterUrl||movie?.poster_path||movie?.posterPath||movie?.poster_url||movie?.image);
   const img=card.querySelector('[data-award-poster]'),ph=card.querySelector('[data-award-placeholder]');
   if(img&&poster){
    img.onload=()=>{img.hidden=false;if(ph)ph.hidden=true};
    img.onerror=()=>{img.hidden=true;if(ph)ph.hidden=false};
    img.src=poster;
   }
   const t=card.querySelector('[data-award-title]');
   if(t&&movie?.title)t.textContent=movie.title;
   const resolvedId=group.id||Number(movie?.tmdbId||movie?.tmdb_id||movie?.id||0);
   if(resolvedId){const detail=card.querySelector("[data-award-detail]");if(detail)detail.href="search.html?"+new URLSearchParams({id:String(resolvedId),search:movie?.title||group.title});}
   const target=card.querySelector('[data-rank-review]');
   if(resolvedId&&target&&!target.dataset.gaugeMounted){
    globalThis.CinelvaQuickRate?.mountInline?.(target,{...(movie||{}),id:resolvedId,tmdbId:resolvedId,title:movie?.title||group.title});
   }
  }
 }
 await Promise.all([worker(),worker(),worker(),worker()]);
}
let awardCatalog=[];
const AWARD_CATEGORY_ORDER=["作品賞","最優秀作品賞","Best Picture","パルム・ドール","金獅子賞","金熊賞","監督賞","脚本賞","主演男優賞","主演女優賞","助演男優賞","助演女優賞","撮影賞","編集賞","音楽賞","国際長編映画賞"];function orderedAwardCategories(list){const rank=x=>{const n=String(x);let i=AWARD_CATEGORY_ORDER.findIndex(k=>n===k||n.includes(k));return i<0?999:i};return [...new Set(list)].sort((a,b)=>rank(a)-rank(b)||String(a).localeCompare(String(b),"ja"))}
const AWARD_ORG_ORDER=["アカデミー賞","カンヌ国際映画祭","ヴェネチア国際映画祭","ベルリン国際映画祭","ゴールデングローブ賞","BAFTA"];function orderedAwardOrgs(list){const found=[...new Set(list)],rank=x=>{const i=AWARD_ORG_ORDER.indexOf(x);return i<0?999:i};return found.sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b,"ja"))}function coverageNote(year,rows){if(year==="すべて")return "";const y=Number(year),orgs=new Set(rows.map(x=>x.organization)),cats=new Set(rows.map(x=>x.category));if(y<2010)return "この授賞年は現在、アカデミー賞の作品賞を中心に収録しています。他の賞・映画祭や受賞部門は未収録です。";if(y<=2022)return "この授賞年は主要賞・映画祭の最高賞を中心に収録しています。全受賞部門を網羅する一覧ではありません。";if(orgs.size<3||cats.size<8)return "この授賞年は、賞・映画祭または受賞部門の収録範囲が他の年より少なめです。表示件数は実際の全受賞結果を意味しません。";return ""}
function renderAwards(){const decadeOf=y=>Math.floor(Number(y)/10)*10+"年代",allEras=[...new Set(awards.map(x=>decadeOf(x.year)))].sort((a,b)=>Number(b.slice(0,4))-Number(a.slice(0,4))),recentEras=allEras.filter(x=>Number(x.slice(0,4))>=1980),oldEras=allEras.filter(x=>Number(x.slice(0,4))<1980);if(!["すべて",...allEras].includes(awardEra))awardEra="すべて";const inEra=awardEra==="すべて"?awards:awards.filter(x=>decadeOf(x.year)===awardEra),years=["すべて",...[...new Set(inEra.map(x=>String(x.year)))].sort((a,b)=>Number(b)-Number(a))];if(!awardYear||!years.includes(awardYear))awardYear=years[0]||"すべて";const inYear=awardYear==="すべて"?inEra:inEra.filter(x=>String(x.year)===awardYear),orgs=["すべて",...orderedAwardOrgs(inYear.map(x=>x.organization))];if(!orgs.includes(awardOrg))awardOrg="すべて";const inOrg=awardOrg==="すべて"?inYear:inYear.filter(x=>x.organization===awardOrg),cats=["すべて",...orderedAwardCategories(inOrg.map(x=>x.category))];if(!cats.includes(awardCategory))awardCategory="すべて";$("#awardEraChips").innerHTML=["すべて",...recentEras].map(x=>'<button class="chip '+(x===awardEra?'active':'')+'" data-award-era="'+x+'">'+x+'</button>').join("");$("#awardOldEraChips").innerHTML=oldEras.map(x=>'<button class="chip '+(x===awardEra?'active':'')+'" data-award-era="'+x+'">'+x+'</button>').join("");const oldDetails=$("#awardOlderEras");if(oldDetails)oldDetails.open=oldEras.includes(awardEra);$("#awardYearChips").innerHTML=years.map(x=>'<button class="chip '+(x===awardYear?'active':'')+'" data-award-year="'+x+'">'+x+'</button>').join("");$("#awardOrgChips").innerHTML=orgs.map(x=>'<button class="chip '+(x===awardOrg?'active':'')+'" data-award-org="'+x+'">'+x+'</button>').join("");$("#awardCategoryChips").innerHTML=cats.map(x=>'<button class="chip '+(x===awardCategory?'active':'')+'" data-award-category="'+x+'">'+x+'</button>').join("");document.querySelectorAll("[data-award-era]").forEach(x=>x.onclick=()=>{awardEra=x.dataset.awardEra;awardYear="すべて";awardOrg="すべて";awardCategory="すべて";render()});document.querySelectorAll("[data-award-year]").forEach(x=>x.onclick=()=>{awardYear=x.dataset.awardYear;awardOrg="すべて";awardCategory="すべて";render()});document.querySelectorAll("[data-award-org]").forEach(x=>x.onclick=()=>{awardOrg=x.dataset.awardOrg;awardCategory="すべて";render()});document.querySelectorAll("[data-award-category]").forEach(x=>x.onclick=()=>{awardCategory=x.dataset.awardCategory;render()});let list=inOrg.filter(x=>awardCategory==="すべて"||x.category===awardCategory);
const works=groupAwardWorks(list);
const coverageRows=awardYear==="すべて"?inEra:awards.filter(x=>String(x.year)===awardYear),note=coverageNote(awardYear,coverageRows);
$("#awardCoverage").innerHTML="収録 "+awards.length+"受賞結果 / "+groupAwardWorks(awards).length+"作品 · "+new Set(awards.map(x=>x.year)).size+"授賞年 · 表示 "+works.length+"作品（全受賞結果の網羅性は未確認）。"+(note?'<div class="coverageWarn">'+note+'</div>':'');
$("#grid").className="awardGrid";
$("#grid").innerHTML=works.length?works.map(g=>{
 const movie=awardCatalogMovie(g),title=movie?.title||g.title,poster=boxPosterUrl(movie?.poster);
 const groups=[...new Map(g.rows.map(r=>[r.organization+'|'+r.category+'|'+r.year,r])).values()];
 const awardsText=groups.map(r=>r.organization+' · '+r.category+(g.rows.some(x=>x.year!==r.year)?' ('+r.year+'年)':'')).join(' / ');
 const sourceLinks=[...new Map(g.rows.filter(r=>r.source).map(r=>[r.source,r])).values()].map(r=>'<a href="'+awardEscape(r.source)+'" target="_blank" rel="noopener noreferrer" class="awardSourceLink" aria-label="'+awardEscape(r.organization)+'の受賞結果の公式発表">'+awardEscape(r.organization)+'公式</a>').join('');
 const detail='search.html?'+(g.id?'id='+encodeURIComponent(g.id)+'&':'')+'search='+encodeURIComponent(title);
 return '<article class="awardCard" data-award-key="'+awardEscape(g.key)+'" data-award-id="'+(g.id||'')+'" data-award-film="'+awardEscape(g.title)+'"><a class="awardMovieLink" data-award-detail href="'+awardEscape(detail)+'" aria-label="'+awardEscape(title)+' の作品詳細へ"><div class="awardPosterFrame"><img class="awardPoster" data-award-poster '+(poster?'src="'+awardEscape(poster)+'"':'hidden')+' alt=""><div class="awardPosterPlaceholder" data-award-placeholder '+(poster?'hidden':'')+'>画像なし</div></div><div class="awardBody"><div class="awardTitle" data-award-title>'+awardEscape(title)+'</div><span class="awardYear">'+g.year+'年受賞'+(groups.length>1?' · '+groups.length+'部門':'')+'</span><div class="awardMeta">'+awardEscape(awardsText)+'</div></div></a><div class="awardSourceLinks">'+sourceLinks+'</div><div data-rank-review></div></article>';
}).join(""):'<div class="empty">該当する受賞作品がありません</div>';
hydrateAwardCards(works);
mountRankingGauges();
$("#sourceNote").textContent=(awardEra==="すべて"?"全年代":awardEra)+" · "+(awardYear==="すべて"?"全授賞年":awardYear+"年")+" · 主催者公式発表で確認した受賞結果";}
async function mountRankingGauges(){
 const api=globalThis.CinelvaQuickRate;
 if(!api?.mountInline)return;
 const cards=[...document.querySelectorAll('[data-box-film],[data-rating-film]')]; // Award cards are mounted by hydrateAwardCards using verified TMDB identity.
 let cursor=0;
 async function worker(){
  while(cursor<cards.length){
   const card=cards[cursor++];let target=card.querySelector('[data-rank-review]');
   if(!target||target.dataset.gaugeMounted)continue;
   const title=card.dataset.boxFilm||card.dataset.ratingFilm||card.dataset.awardFilm||'';
   const rawId=card.dataset.boxId||card.dataset.ratingId||card.dataset.awardId||'';
   let movie=/^[1-9]\d*$/.test(String(rawId))?{id:rawId,title}:await resolveMovie(title,rawId,card.dataset.boxYear);
   if(!movie||!/^[1-9]\d*$/.test(String(movie.tmdbId||movie.id||''))){target.remove();continue;}
   if(card.hasAttribute('data-rating-score')){movie={...movie,score:Number(card.dataset.ratingScore),votes:card.dataset.ratingVotes===''?undefined:Number(card.dataset.ratingVotes)};}
   if(target.tagName==='BUTTON'){const container=document.createElement('div');container.dataset.rankReview='';target.replaceWith(container);target=container;}api.mountInline(target,{...movie,id:String(movie.tmdbId||movie.id),title:movie.title||title});
  }
 }
 await Promise.all([worker(),worker(),worker()]);
}
function render(){saveRankingState();$("#moreBtn").style.display="none";document.querySelectorAll("[data-axis]").forEach(b=>b.classList.toggle("active",b.dataset.axis===axis));$("#ratingFilters").style.display=axis==="rating"?"block":"none";$("#boxFilters").style.display=axis==="boxoffice"?"block":"none";$("#awardsIntro").style.display=axis==="awards"?"block":"none";axis==="boxoffice"?renderBox():axis==="awards"?renderAwards():renderRating()}
async function boot(){try{const [r,m,y,b,a]=await Promise.all([fetch("data/rankings.json"),fetch("data/rankings_manifest.json").catch(()=>null),fetch("data/rankings_year.json").catch(()=>null),fetch("data/boxoffice.json?v=20261024-exact-local-artwork"),fetch("data/awards.json")]);const d=await r.json();rankings=d.rankings||{};legacyGenres=d.genres||{};manifest=m&&m.ok?await m.json():{};const yd=y&&y.ok?await y.json():{};yearRankings=yd.rankings||{};yearValue=yd.year||new Date().getFullYear();boxoffice=await b.json();try{const c=await fetch("data/boxoffice-current.json?v=20261025");if(c.ok)currentBox=await c.json()}catch{}const ad=await a.json();awards=ad.awards||[];awardCatalog=ad.catalog||[];window.CinelvaMovieIdentity?.ingestMany(awardCatalog);window.CinelvaMovieIdentity?.ingestMany(currentBox.movies||[]);window.CinelvaMovieIdentity?.ingestMany(boxoffice.all_time||[]);for(const rows of Object.values(boxoffice.by_year||{}))window.CinelvaMovieIdentity?.ingestMany(rows);document.querySelectorAll("[data-axis]").forEach(btn=>btn.onclick=()=>{axis=btn.dataset.axis;render()});render()}catch(err){$("#grid").innerHTML='<p>チャートデータを読み込めませんでした。</p>'}}boot();
</script><script>(()=>{const b=document.getElementById("gMenuBtn"),d=document.getElementById("gDrawer"),m=document.getElementById("gDrawerMask"),x=document.getElementById("gDrawerClose");if(!b||!d||!m)return;const open=()=>{d.classList.add("show");m.classList.add("show")},close=()=>{d.classList.remove("show");m.classList.remove("show")};b.addEventListener("click",open);m.addEventListener("click",close);x&&x.addEventListener("click",close)})();</script>
<script src="js/movie-grid-sort.js?v=20261024-concrete-sort" defer></script><script src="js/cinelva-library-records.js?v=20261018-safe-film-edits"></script><script src="js/cinelva-quick-rate.js?v=20261031-mobile-feedback"></script><script>mountRankingGauges();</script></body></html>
````

### `search.html`

````text
<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>作品検索 | Cinelva</title><script src="js/cinelva-film-medium.js?v=20261029-films"></script><script src="js/theme.js?v=20261029-series-films"></script>
<style>:root{--bg:#0a0a0a;--panel:#141414;--line:#292929;--text:#f5f5f5;--muted:#999}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Yu Gothic",sans-serif}.wrap{max-width:1050px;margin:auto;padding:0 18px}header{position:sticky;top:0;z-index:5;background:#0a0a0af2;border-bottom:1px solid var(--line)}.nav{height:72px;display:flex;align-items:center;gap:14px}.logo{width:166px;max-width:32vw}.form{display:flex;flex:1;gap:8px}.form input{min-width:0;flex:1;background:#111;border:1px solid #3a3a3a;border-radius:22px;padding:11px 16px;color:#fff;font-size:16px}.form button{border:0;border-radius:20px;padding:0 16px;font-weight:800}.hero{padding:28px 0 14px}.hero h1{font-size:25px;margin:0 0 7px}.hero p,.status,.small{color:var(--muted)}.status{padding:16px 0}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;padding-bottom:50px}.card{background:var(--panel);border:1px solid var(--line);border-radius:13px;overflow:hidden;cursor:pointer;color:inherit}.poster{aspect-ratio:2/3;background:#222}.poster img{width:100%;height:100%;object-fit:cover}.body{padding:10px}.title{font-weight:800;line-height:1.35}.meta,.score{font-size:12px;margin-top:6px}.meta{color:var(--muted)}.modal{display:none;position:fixed;inset:0;background:#000b;z-index:100;overflow:auto}.modal.show{display:block}.sheet{width:min(760px,100%);min-height:100%;margin-left:auto;background:#101010;padding:24px 20px 60px}.close{float:right;width:40px;height:40px;border-radius:50%;border:0;font-size:24px}.detailTop{display:grid;grid-template-columns:120px 1fr;gap:16px;clear:both}.detailTop img{width:120px;border-radius:9px}.detailPoster{width:120px;aspect-ratio:2/3;overflow:hidden;border-radius:9px;background:#222;display:flex;align-items:center;justify-content:center;text-align:center;color:#aaa}.detailPoster img{height:100%;object-fit:cover}.detailTop h2{margin:4px 0 8px}.creatorTrail{margin-top:10px;border:1px solid #333;border-radius:9px;padding:9px 10px;background:#111}.creatorTrail strong{display:block;font-size:9px;color:#777;letter-spacing:.08em}.creatorTrail span{display:block;font-size:10px;color:#bbb;margin-top:3px}.creatorTrailActions{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px}.creatorTrailActions a{border:1px solid #383838;border-radius:999px;padding:5px 8px;color:#ccc;text-decoration:none;font-size:8px}.small{font-size:13px;line-height:1.7}.section{border-top:1px solid var(--line);margin-top:20px;padding-top:16px}.detailPhase{margin:26px 0 10px;padding-top:14px;border-top:1px solid #343434}.detailPhase:first-of-type{margin-top:20px}.detailPhaseNo{font-size:9px;color:#777;letter-spacing:.16em}.detailPhase h3{font-size:17px;margin:4px 0 3px}.detailPhase p{margin:0;color:#777;font-size:10px;line-height:1.5}.detailPhase.after h3{font-size:20px}.relatedGroups{display:grid;gap:14px}.relatedGroupTitle{font-size:10px;color:#777;letter-spacing:.08em}.works{display:flex;gap:11px;overflow:auto}.work{flex:0 0 100px}.work img{width:100px;aspect-ratio:2/3;object-fit:cover;border-radius:7px}.work b{font-size:11px;display:block}.links a{color:#fff;margin-right:14px}.dna{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.dnaCell{background:#171717;border:1px solid var(--line);border-radius:9px;padding:10px}.dnaCell strong{display:block;font-size:11px;color:#888;margin-bottom:5px}.dnaCell a{color:#fff;text-decoration:none;font-size:13px;font-weight:750}.dnaCard{display:block;padding:6px 0;border-top:1px solid #252525}.dnaCard:first-of-type{border-top:0}.dnaRoleNote{display:block;color:#777;font-size:9px;line-height:1.45;margin-top:3px}.watchNow{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.watchAction{display:block;background:#181818;border:1px solid var(--line);border-radius:10px;padding:12px;color:#fff;text-decoration:none}.watchAction strong{display:block;font-size:13px}.watchAction span{display:block;color:#888;font-size:11px;margin-top:4px}.viewGuide{background:linear-gradient(135deg,#1b1515,#121212);border:1px solid #553333;border-radius:11px;padding:14px}.viewBest{font-size:21px;font-weight:900;margin:5px 0 8px}.reason{font-size:12px;color:#bbb;margin:4px 0}.sourceLink{font-size:11px;color:#aaa}.criticIntro{background:#0d0d0d;border:1px solid var(--line);border-radius:14px;padding:14px}.criticGate{border:1px solid #343434;border-radius:12px;padding:16px;background:#111;margin-top:10px}.criticGate strong{display:block;font-size:14px}.criticGate p{font-size:10px;color:#888;line-height:1.6;margin:7px 0 10px}.criticGate button{border:0;border-radius:9px;padding:9px 12px;font-weight:800;cursor:pointer}.criticBody.locked{display:none}.criticLead{font-size:12px;color:#aaa;line-height:1.65}.criticPath{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin-top:12px}.criticPathStep{position:relative;border:1px solid #292929;border-radius:9px;padding:10px;background:#111;min-height:68px;color:inherit;text-align:left}.criticPathStep[data-path]{cursor:pointer}.criticPathStep[data-path]:hover{border-color:#555;background:#151515}.criticPathStep.active{border-color:#ddd;background:#1c1c1c}.criticPathStep.active strong{color:#eee}.criticPathStep.active span{color:#ddd}.criticPathStep:disabled{opacity:.38;cursor:default}.criticPathStep:disabled:hover{border-color:#292929;background:#111}.criticPathStep:not(:last-child):after{content:"→";position:absolute;right:-8px;top:24px;color:#555;font-size:12px;z-index:2}.criticPathStep strong{display:block;font-size:9px;color:#777;letter-spacing:.08em}.criticPathStep span{display:block;font-size:10px;color:#bbb;line-height:1.45;margin-top:5px}@media(max-width:600px){.criticPath{grid-template-columns:1fr 1fr}.criticPathStep:nth-child(2):after{display:none}.criticPathStep:not(:last-child):after{right:-7px}}.criticMap{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}.criticNode{position:relative;border:1px solid #303030;background:#151515;color:#eee;border-radius:11px;padding:12px 12px 12px 42px;text-align:left;cursor:pointer;min-height:92px;transition:.16s}.criticNode:hover{border-color:#555}.criticNode.active{border-color:#aaa;background:#1d1d1d}.criticNo{position:absolute;left:12px;top:12px;width:21px;height:21px;border:1px solid #444;border-radius:50%;display:grid!important;place-items:center;color:#aaa!important;font-size:9px!important;margin:0!important}.criticNode.active .criticNo{background:#eee;color:#111!important;border-color:#eee}.criticNode b{display:block;font-size:13px}.criticNode span{display:block;color:#858585;font-size:10px;line-height:1.45;margin-top:5px}.criticPanel{display:none;margin-top:10px;border:1px solid #303030;border-radius:11px;padding:14px;background:#121212}.criticPanel.show{display:block}.criticQuestion{font-size:16px;font-weight:850;line-height:1.45}.criticGuide{margin-top:12px;border-top:1px solid #292929;padding-top:10px}.criticGuide summary{cursor:pointer;color:#888;font-size:10px;font-weight:750}.criticGuide[open] summary{color:#bbb}.criticNextLabel{margin-top:14px;font-size:9px;color:#777;letter-spacing:.08em}.criticPanelGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}.criticLens{border-top:1px solid #292929;padding-top:9px}.criticLens strong{display:block;font-size:10px;color:#777;letter-spacing:.08em;margin-bottom:5px}.criticLens div{font-size:11px;color:#bbb;line-height:1.65}.criticBridge{margin-top:12px;padding:10px;border:1px dashed #343434;border-radius:8px;font-size:11px;color:#aaa;line-height:1.6}.criticActions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}.criticAction{border:1px solid #3a3a3a;background:#181818;color:#eee;border-radius:8px;padding:8px 10px;font-size:10px;font-weight:750;cursor:pointer}.criticAction:hover{border-color:#777}.criticHuman{margin-top:14px;border-top:1px solid #292929;padding-top:12px}.criticHumanHead{display:flex;align-items:end;justify-content:space-between;gap:10px}.criticHumanHead b{font-size:13px}.criticHumanHead span{font-size:9px;color:#777}.ytBrand{display:block;width:151px;height:32px;overflow:hidden;background-image:url("https://developers.google.com/static/youtube/images/youtube-logos-2x.png");background-size:205px 355px;background-position:-27px -36px;background-repeat:no-repeat}.ytBrandWrap{display:flex;align-items:center;gap:8px;text-decoration:none}.ytBrandNote{font-size:8px!important;color:#777!important;margin:0!important}.criticConsent{margin-top:10px;padding:11px;border:1px solid #343434;border-radius:9px;background:#101010;font-size:10px;color:#aaa;line-height:1.6}.criticConsent label{display:flex;gap:8px;align-items:flex-start}.criticConsent input{margin-top:3px}.criticConsent a{color:#ddd}.criticLoad{margin-top:8px;border:1px solid #444;background:#eee;color:#111;border-radius:8px;padding:8px 10px;font-weight:800;font-size:10px;cursor:pointer}.criticFilterLabel{font-size:8px;color:#666;letter-spacing:.08em;margin-top:10px}.criticOverview{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.criticOverview button{border:1px solid #343434;background:#111;color:#bbb;border-radius:999px;padding:6px 9px;font-size:9px;cursor:pointer}.criticOverview button.active{background:#eee;color:#111;border-color:#eee}.criticMatrix{margin-top:12px;border:1px solid #292929;border-radius:10px;overflow:auto;background:#101010}.criticMatrixTitle{font-size:9px;color:#777;padding:9px 10px;border-bottom:1px solid #252525}.criticMatrixGrid{display:grid;gap:0;min-width:520px}.criticMatrixCell{min-height:34px;padding:7px 8px;border-right:1px solid #252525;border-bottom:1px solid #252525;font-size:8px;color:#777;display:flex;align-items:center}.criticMatrixHead{color:#aaa;font-weight:800;background:#141414}.criticMatrixChannel{color:#bbb;font-weight:750;background:#131313;position:sticky;left:0;z-index:1}.criticMatrixHit{color:#eee;cursor:pointer;justify-content:center}.criticMatrixHit:hover{background:#1c1c1c}.criticMatrixEmpty{justify-content:center;color:#444}.criticVideos{display:grid;gap:8px;margin-top:10px}.criticVideo{display:grid;grid-template-columns:112px 1fr;gap:10px;color:inherit;text-decoration:none;border:1px solid #2d2d2d;border-radius:9px;padding:8px;background:#151515}.criticVideo img{width:112px;aspect-ratio:16/9;object-fit:cover;border-radius:6px;background:#222}.criticVideo b{font-size:11px;line-height:1.45}.youtubeSource{display:inline-flex!important;align-items:center;gap:5px;width:max-content;border:1px solid #444;border-radius:999px;padding:3px 7px;margin:0 0 6px!important;font-size:8px!important;font-weight:800;color:#eee!important;letter-spacing:.02em}.youtubeSource:before{content:"▶";font-size:7px}.cinemapLensLabel{display:block!important;color:#666!important;font-size:8px!important;margin-top:7px!important}.criticVideo span{display:block;color:#818181;font-size:9px;margin-top:5px}.criticTags{display:flex;gap:5px;flex-wrap:wrap;margin-top:7px}.criticTag{display:inline-block!important;border:1px solid #3a3a3a;border-radius:999px;padding:3px 6px;color:#b8b8b8!important;font-size:8px!important;margin:0!important;background:#101010}.criticHumanNote{font-size:9px;color:#666;line-height:1.55;margin-top:8px}@media(max-width:520px){.criticVideo{grid-template-columns:96px 1fr}.criticVideo img{width:96px}}.focusPulse{animation:focusPulse 1.1s ease}@keyframes focusPulse{0%{box-shadow:0 0 0 0 #ffffff00}35%{box-shadow:0 0 0 2px #ffffff55}100%{box-shadow:0 0 0 0 #ffffff00}}.criticNote{font-size:10px;color:#6f6f6f;margin-top:11px;line-height:1.55}@media(max-width:520px){.criticMap,.criticPanelGrid{grid-template-columns:1fr}}.deepTitle{display:flex;justify-content:space-between;align-items:end}.deepTitle span{font-size:10px;color:#888}@media(max-width:650px){.logo{width:150px}.dna{grid-template-columns:1fr 1fr}.grid{grid-template-columns:repeat(2,1fr);gap:11px}.detailTop{grid-template-columns:100px 1fr}.detailTop img{width:100px}}.gTop{position:sticky;top:0;z-index:90;background:rgba(9,9,9,.97);backdrop-filter:blur(14px);border-bottom:1px solid #262626}.gNav{height:62px;display:flex;align-items:center;gap:12px}.gLogo{display:block;height:31px;width:auto;max-width:180px}.gSearchForm{margin-left:auto;display:flex;align-items:center;width:min(360px,42vw);height:36px;border:1px solid #333;border-radius:18px;background:#111;overflow:hidden}.gSearch{min-width:0;flex:1;height:100%;border:0;outline:0;background:transparent;color:#f2f2f2;padding:0 4px 0 13px}.gSearchBtn{width:38px;height:100%;border:0;background:transparent;color:#aaa;font-size:19px}.gMenuBtn{width:40px;height:40px;border:0;background:transparent;color:#f2f2f2;display:grid;place-items:center}.gMenuLines,.gMenuLines:before,.gMenuLines:after{display:block;width:19px;height:1px;background:currentColor;content:""}.gMenuLines{position:relative}.gMenuLines:before{position:absolute;top:-6px}.gMenuLines:after{position:absolute;top:6px}.gDrawerMask{position:fixed;inset:0;background:#0009;z-index:98;display:none}.gDrawerMask.show{display:block}.gDrawer{position:fixed;top:0;right:0;height:100dvh;width:min(320px,84vw);background:#111318;border-left:1px solid #292929;z-index:99;transform:translateX(100%);transition:.22s ease;padding:20px}.gDrawer.show{transform:translateX(0)}.gDrawerHead{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}.gDrawerClose{width:38px;height:38px;border:0;border-radius:50%;background:#1b1d22;color:#f2f2f2;font-size:22px}.gDrawer a{display:block;color:#f2f2f2;text-decoration:none}.gDrawer>a{font-size:17px;font-weight:750;padding:14px 4px;border-bottom:1px solid #292929}@media(max-width:600px){.gNav{height:58px;gap:8px}.gLogo{height:28px;max-width:150px}.gSearchForm{width:auto;flex:1;min-width:0;height:34px}.gSearchBtn{width:32px}.gMenuBtn{width:36px}}
/* integrated viewing timeline + format recommendations */
.watchTimeline{display:grid;gap:0;border:1px solid var(--line);border-radius:10px;overflow:hidden;background:#111}.watchTimelineRow{display:grid;grid-template-columns:64px minmax(0,1fr);gap:10px;padding:10px 11px;border-top:1px solid #252525}.watchTimelineRow:first-child{border-top:0}.watchTimelineWhen{font-size:9px;color:#777;font-weight:850}.watchTimelineLabel{font-size:11px;font-weight:850}.watchTimelineDetail{font-size:10px;color:#999;margin-top:3px;line-height:1.45}.formatRatings{display:grid;gap:7px;margin-top:10px}.formatRating{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:10px 11px;border:1px solid #2d2d2d;border-radius:9px;background:#131313}.formatRating b{font-size:11px}.formatRating small{display:block;color:#888;font-size:9px;margin-top:4px;line-height:1.45}.formatStars{font-size:12px;letter-spacing:.05em;color:#f0c86a;white-space:nowrap;font-weight:900}.formatNote{font-size:9px;color:#666;line-height:1.5;margin-top:8px}.formatLink{display:inline-block;margin-top:9px;color:#ddd;font-size:10px}.formatRating.best{border-color:#665d39;background:#191710}.formatBadge{display:inline-block;margin-left:6px;padding:2px 6px;border:1px solid #665d39;border-radius:999px;color:#eadb96;font-size:8px;vertical-align:1px}.formatReasonTitle{font-size:9px;color:#777;letter-spacing:.08em;margin-top:6px}.formatConfidence{font-size:8px;color:#666;margin-top:5px}.formatSources{display:flex;gap:7px;flex-wrap:wrap;margin-top:6px}.formatSources a{font-size:8px;color:#aaa}.formatSub{margin-top:7px;padding-top:7px;border-top:1px solid #292929;color:#999;font-size:9px;line-height:1.5}

/* screening recommendation v3 */
.formatHero{margin-top:10px;padding:15px 16px;border:1px solid #514b33;border-radius:13px;background:linear-gradient(135deg,#1b1911,#121212)}
.formatHeroEyebrow{font-size:9px;color:#aaa;letter-spacing:.08em;font-weight:800}.screeningLegacyHeroTitle{font-size:21px;font-weight:900;margin-top:5px}.formatHeroStars{font-size:15px;color:#f0c86a;letter-spacing:.04em}.formatHeroReason{margin-top:7px;color:#c7c7c7;font-size:11px;line-height:1.55}
.formatCompactGrid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-top:9px}.formatCompact{border:1px solid #2c2c2c;border-radius:9px;background:#121212;overflow:hidden}.formatCompact[open]{border-color:#494949}.formatCompact summary{list-style:none;cursor:pointer;padding:9px 8px}.formatCompact summary::-webkit-details-marker{display:none}.formatCompactName{display:block;font-size:10px;font-weight:850;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.formatCompactStars{display:block;margin-top:3px;color:#f0c86a;font-size:10px;letter-spacing:-.03em}.formatCompactVerdict{display:block;margin-top:4px;color:#888;font-size:8px;line-height:1.35}.formatCompactBody{border-top:1px solid #282828;padding:9px 8px}.formatMetric{margin-top:7px}.formatMetric:first-child{margin-top:0}.formatMetric b{display:block;color:#777;font-size:8px;letter-spacing:.05em}.formatMetric span{display:block;color:#bbb;font-size:9px;line-height:1.5;margin-top:2px}.formatSources{margin-top:7px}.formatSources a{display:block;color:#aaa;font-size:8px;line-height:1.5;margin-top:3px}.formatLegend{color:#666;font-size:8px;line-height:1.5;margin-top:8px}
@media(max-width:650px){.formatCompactGrid{grid-template-columns:repeat(2,minmax(0,1fr))}.formatCompact:first-child{grid-column:1/-1}.screeningLegacyHeroTitle{font-size:19px}}


.inlineCriticGate{border:1px solid #444;border-radius:10px;padding:14px;margin-top:12px}.inlineCriticGate button{border:1px solid #777;border-radius:8px;background:#eee;color:#111;font-size:14px;font-weight:700;padding:9px 12px;cursor:pointer}.inlineCritic h4{font-size:16px;margin:16px 0 6px}.inlineCritic p,.inlineCritic li{font-size:14px;line-height:1.65}.inlineCritic ul{padding-left:20px}.inlineCritic li{margin-bottom:8px}.inlineCritic a{color:#d9e7ff}.inlineCritic .small{font-size:14px}.inlineCriticSources{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 12px}.inlineCriticSources a{border:1px solid #454545;border-radius:8px;padding:7px 9px;text-decoration:none;font-size:14px}
/* Detail reading hierarchy: quiet metadata, clear section landmarks, compact cards. */
#detail .works{min-width:0;max-width:100%}
.modal{overflow-x:hidden}
.modal .sheet{overflow-x:hidden}
#detail .detailPhase{margin:52px 0 14px;padding:22px 0 0 15px;border-top:0;border-left:2px solid #494641}
#detail .detailPhase.after{border-color:#53636b}
#detail .detailPhase.deeper{border-color:#685b4a}
#detail .detailPhaseNo{font-size:10px;line-height:1.3;font-weight:650;letter-spacing:.18em;color:#888}
#detail .detailPhase h3,#detail .detailPhase.after h3{font-size:clamp(25px,5vw,30px);line-height:1.28;font-weight:850;letter-spacing:-.025em;margin:8px 0 7px;color:#f6f4ef}
#detail .detailPhase p{font-size:13px;line-height:1.6;color:#aaa;margin:0}
#detail .section{margin-top:16px;padding-top:14px;border-color:#272727}
#detail .section h3{font-size:18px;line-height:1.4;font-weight:750;margin:0 0 9px}
#detail .section .small{font-size:13px;line-height:1.7;color:#b2b2b2}
#detail .deepTitle{align-items:start;gap:5px;flex-direction:column;margin-bottom:8px}
#detail .deepTitle h3{font-size:19px;margin:0}
#detail .deepTitle span{color:#898f92;font-size:11px;line-height:1.4}
#detail .criticSection{background:#151719;border:1px solid #293039;border-radius:14px;padding:16px;margin-top:14px}
#detail .criticSection .inlineCriticGate{background:#101214;border:0;border-radius:9px;padding:12px;margin-top:14px}
#detail .inlineCriticGate .small{margin:0 0 12px}
#detail .inlineCriticGate button{display:block;width:100%;min-height:46px;border:0;border-radius:9px;background:#e6e9e9;color:#101214;font-size:14px;font-weight:800}
#detail .criticPreviewCta{display:inline-block;margin-top:15px;color:#9aaeb8;text-decoration:underline;text-underline-offset:4px;font-size:12px;font-weight:550}
#detail .criticShortage{margin:4px 0 0;color:#a9afb3;font-size:13px;line-height:1.65}
#detail .inlineCritic h4{font-size:16px;line-height:1.4;margin:18px 0 6px;color:#eceff0}
#detail .inlineCritic p,#detail .inlineCritic li{color:#c6c9ca;font-size:14px;line-height:1.7}
#detail .inlineCriticSources a{color:#a9c0cb;font-size:12px}
#detail #movieDnaSection{background:#171614;border:1px solid #302b26;border-radius:14px;padding:16px;margin-top:14px}
#detail #movieDnaSection .deepTitle span{color:#a79c8c}
#detail #movieDnaSection .dnaCell{background:#1c1b19;border-color:#302d29}
#detail .detailPhase:first-of-type{margin-top:30px}
@media(max-width:600px){#detail .detailPhase{margin-top:48px}#detail .criticSection,#detail #movieDnaSection{padding:15px}}

/* Movie information: compact vertical rows on narrow screens. */
#detail .movieInfo{min-width:0}
#detail .movieInfo>h3{font-size:21px;margin-bottom:10px}
#detail .infoGroup{border-top:1px solid #282828;padding:16px 0 13px;min-width:0}
#detail .infoGroup h4{font-size:15px;line-height:1.4;font-weight:750;color:#e8e8e8;margin:0 0 10px}
#detail .infoGroup dl{margin:0}
#detail .infoRow{display:grid;grid-template-columns:82px minmax(0,1fr);gap:11px;margin:0;padding:7px 0;font-size:13px;line-height:1.65}
#detail .infoRow dt{color:#939393}
#detail .infoRow dd{margin:0;min-width:0;color:#dedede;overflow-wrap:anywhere}
#detail .infoPerson{color:#e6e6e6;text-decoration:underline;text-decoration-color:#555;text-underline-offset:3px}
#detail .infoCast,#detail .infoEmpty{margin:0;color:#c9c9c9;font-size:13px;line-height:1.75;overflow-wrap:anywhere}
#detail .infoEmpty{color:#888}
#detail .movieInfo .relatedGroups{min-width:0;max-width:100%;grid-template-columns:minmax(0,1fr)}
#detail .movieInfo .relatedGroups>div{min-width:0;max-width:100%}
#detail .movieInfo .works{width:100%;min-width:0;max-width:100%;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}
#detail .movieInfo .relatedWork{flex:0 0 124px;width:124px;max-width:124px}
#detail .movieInfo .relatedWork img{display:block;width:100%;aspect-ratio:2/3;object-fit:cover}
#detail .movieInfo .relatedWork b{font-size:12px;line-height:1.45;min-height:2.9em;overflow-wrap:anywhere}
#detail .movieInfo .relatedWork .small{font-size:11px;line-height:1.5}
@media(max-width:400px){#detail .infoRow{grid-template-columns:70px minmax(0,1fr);gap:8px}}
.recordAction{margin:12px 0 20px}.recordAction a,.recordAction button{display:inline-flex;align-items:center;min-height:42px;padding:10px 16px;border:1px solid #777;border-radius:9px;background:#1b1d22;color:var(--text);font-weight:800;text-decoration:none}.recordAction a:hover,.recordAction button:hover{background:#282b31}.recordAction a:focus-visible,.recordAction button:focus-visible{outline:3px solid #fff;outline-offset:3px}</style><script src="js/screening-model-v7.js"></script><script src="js/critic-evidence.js"></script>
<style>
/* movie-detail-mobile-overflow-v1 */
@media(max-width:760px){
  html,body{max-width:100%;overflow-x:hidden}
  .modal{max-width:100vw;overflow-x:hidden}
  .sheet{width:100%;max-width:100vw;min-width:0;overflow-x:hidden}
  #detail,#detail>*,.detailSection,.detailTop,.criticBody,.criticPanel,.relatedGroups,.traceGroup{min-width:0;max-width:100%}
  .filmography,.works,.criticMatrix{max-width:100%;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}
  .filmography,.works{touch-action:pan-x}
  .criticMatrixGrid{width:max-content}
}
</style>
<style>/* search-three-column-grid-v1 */@media(max-width:760px){html,body{max-width:100%;overflow-x:hidden}main,.wrap,.grid{min-width:0;max-width:100%}.grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:10px!important;width:100%;overflow:visible!important;padding:2px 0 38px}.grid>.card{min-width:0;width:100%;max-width:100%;align-self:start}.grid>.card .body{padding:8px}.grid>.card .title{font-size:11px;overflow-wrap:anywhere}.grid>.card .meta,.grid>.card .score{font-size:9px}.grid>.status,.grid>.empty{grid-column:1/-1}.modal .grid{display:grid!important;overflow:visible!important;width:auto;max-width:none}}</style>

<link rel="icon" href="assets/cinelva_original_colors_transparent.png?v=20261023-clean" type="image/png">
<link rel="apple-touch-icon" href="assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#0a0c0f">

<style id="cinemap-brand-v1">
/* Cinemap brandTagline: premium editorial identity */
.brand{
  color:#f4efe5!important;
  font-family:Georgia,"Times New Roman","Yu Mincho","Hiragino Mincho ProN",serif!important;
  font-size:22px!important;
  font-weight:500!important;
  letter-spacing:-.035em!important;
  line-height:.92!important;
  display:inline-flex!important;
  flex-direction:column!important;
  align-items:flex-start!important;
  justify-content:center!important;
  text-decoration:none!important;
  white-space:nowrap!important;
  min-width:max-content;
}
.brand::after{
  content:"EXPLORE CINEMA";
  display:block;
  margin-top:6px;
  padding-left:1px;
  color:#cdbfa9;
  font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Yu Gothic",Meiryo,sans-serif;
  font-size:5.8px;
  font-weight:650;
  line-height:1;
  letter-spacing:.28em;
}
.brandA:after{display:none!important}
.brandTagline{font-family:inherit}
@media(max-width:430px){
  .brand{font-size:20px!important}
  .brand::after{font-size:5.2px;letter-spacing:.22em;margin-top:5px}
}
</style>

<style id="cinemap-brand-image-v3">
/* Approved B brand is a fixed artwork asset. CSS only controls placement/size. */
.gBrand{display:inline-flex!important;align-items:center!important;justify-content:flex-start!important;flex:0 0 auto;min-width:0;text-decoration:none!important;line-height:0}
.gBrandImage{display:block;width:132px;height:auto;max-width:none}
.gNav{height:58px!important;gap:8px!important}
@media(max-width:430px){
  .gNav{height:56px!important;gap:8px!important}
  .gBrandImage{width:132px}
  .gSearchForm{height:33px!important}
}
@media(max-width:370px){.gBrandImage{width:118px}}
</style>
<style>.calendarOrigin{margin:12px 0;padding:12px 14px;border:1px solid #536177;border-radius:10px;background:#19202b}.calendarOrigin strong{display:block;font-size:13px}.calendarOrigin p{font-size:12px;color:#c5ccd6;margin:6px 0 9px}.calendarOrigin a{display:inline-block;color:#ebd6b7;font-size:12px;min-height:40px;padding:9px 0}</style><style id="cinelva-wordmark">
.gBrand{gap:5px!important;line-height:1!important}
.gBrandImage{width:33px!important;height:33px!important;object-fit:contain!important;flex:none}
.gBrandWord{color:#f2dfbb;font:600 21px/1 Georgia,"Times New Roman",serif;letter-spacing:-.045em;white-space:nowrap}
@media(max-width:370px){.gBrandImage{width:29px!important;height:29px!important}.gBrandWord{font-size:18px}}
</style><link rel="stylesheet" href="assets/theme.css?v=20261108-movie-detail-contrast">
<meta property="og:image" content="https://cinelva.app/assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<style>/* Shared calendar review controls: keep movie posters and actions aligned */#grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:9px!important}#grid>.cinelva-rate-wrap{min-width:0;display:flex;flex-direction:column;gap:3px}#grid>.cinelva-rate-wrap>.card{flex:1 1 auto;min-width:0}#grid .poster{aspect-ratio:2/3}#grid .poster img{display:block;width:100%;height:100%;object-fit:cover}#grid .cinelva-rating-controls{width:100%!important;margin:0!important}@media(max-width:600px){#grid .body{padding:6px}#grid .title{font-size:11px}}</style><style id="cinelva-movie-row-alignment">
/* CINELVA shared movie-row alignment: equal columns, card heights and actions. */
.presetShelfGrid,#grid.grid,#grid.rankGrid,.rankGrid,.awardGrid{grid-template-columns:repeat(3,minmax(0,1fr))!important;align-items:stretch!important;grid-auto-flow:row!important;gap:9px!important}
.presetShelfGrid>.cinelva-discover-review-wrap,#grid>.cinelva-discover-review-wrap,#grid>.cinelva-rate-wrap,.rankGrid>.rankReviewWrap,.awardGrid>.awardCard{min-width:0!important;align-self:stretch!important;display:flex!important;flex-direction:column!important;height:100%!important}
.cinelva-discover-review-wrap>.presetCard,.cinelva-discover-review-wrap>.card,.cinelva-rate-wrap>.card,.rankReviewWrap>.rankCard{flex:1 1 auto!important;width:100%!important;min-width:0!important;max-width:none!important}
.presetShelfGrid .presetCardPoster,.cinelva-discover-review-wrap .poster,#grid .cinelva-rate-wrap .poster,.rankGrid .rankCard img,.awardGrid .awardPoster{width:100%!important;aspect-ratio:2/3!important;object-fit:cover!important;overflow:hidden!important}
.presetShelfGrid img,.cinelva-discover-review-wrap .poster img,#grid .cinelva-rate-wrap .poster img{display:block;width:100%;height:100%;object-fit:cover}
.cinelva-discover-review,.rankReviewWrap>[data-rank-review],.awardCard [data-rank-review]{margin-top:auto!important;width:100%!important;min-width:0!important;flex:0 0 auto!important}
.cinelva-rating-controls.cinelva-rating-controls-no-gauge{box-sizing:border-box!important;width:100%!important;min-width:0!important;margin:0!important}
</style><script src="js/cinelva-movie-identity.js?v=20261130-movie-info"></script>
<style id="cinelva-movie-award-history">.cinelva-award-history h4{font-size:14px;margin:16px 0 8px;color:var(--text)}.cinelva-award-history-list{padding:0;margin:0;list-style:none}.cinelva-award-history-list li{padding:9px 0;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap;font-size:13px}.cinelva-award-history-list li a{font-size:12px;color:#d8bd87;text-decoration:underline}.cinelva-award-history p.small{margin-top:12px}</style><style id="detail-related-common-cards">
#detail .works{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:9px!important;overflow:visible!important;touch-action:auto!important}
#detail .detailRelatedCard{display:flex;flex-direction:column;min-width:0;background:var(--panel);border:1px solid var(--line);border-radius:8px;overflow:hidden}
#detail .detailRelatedCard>.work{display:block;flex:1 1 auto;width:100%!important;max-width:none!important;min-width:0;color:inherit;text-decoration:none}
#detail .detailRelatedCard .work img,#detail .detailRelatedPlaceholder{display:block;width:100%!important;aspect-ratio:2/3;object-fit:cover;background:var(--panel2,#242424);border-radius:0}
#detail .detailRelatedCard .work b{padding:5px 6px 0;min-height:2.9em;font-size:12px;line-height:1.4;overflow-wrap:anywhere}
#detail .detailRelatedCard .small{display:block;margin:3px 6px;font-size:11px;line-height:1.4;overflow-wrap:anywhere}
#detail .detailRelatedCard>[data-detail-related-review]{margin-top:auto;min-width:0;width:100%}
#detail .detailRelatedCard .cinelva-rating-controls{box-sizing:border-box;width:100%!important;margin:0!important}
</style><script src="js/cinelva-now-playing.js?v=20261025-current-screening"></script><style id="watch-provider-links">.watchProviderColumns{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.watchProviderGroup{min-width:0;padding:0 6px;border-right:1px solid var(--line,#8885)}.watchProviderGroup:last-child{border-right:0}.watchProviderGroup h4{font-size:13px;margin:0 0 8px;text-align:center}.watchProviderButtons{display:flex;flex-wrap:wrap;justify-content:center;align-items:flex-start;gap:8px}.watchProviderLink,.watchProviderName{color:var(--text);display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:44px;min-width:44px;max-width:100%;padding:3px;box-sizing:border-box;text-decoration:none;text-align:center;border-radius:8px}.watchProviderLink img{width:40px;height:40px;object-fit:contain;border-radius:8px}.watchProviderCaption{font-size:10px;line-height:1.3;max-width:76px;overflow-wrap:anywhere;margin-top:3px}.watchProviderLink small{font-size:9px}.watchProviderLink:hover{background:var(--line,#8882)}.watchProviderLink:focus-visible,.watchProviderSource:focus-visible{outline:2px solid currentColor;outline-offset:3px}.watchProviderSource{color:var(--text);font-size:12px;display:inline-flex;align-items:center;min-height:44px}.watchProviders .small{margin:10px 0 0;font-size:11px;line-height:1.5}</style><style id="detail-poster-mobile-alignment">@media(max-width:600px){.detailTop{grid-template-columns:100px minmax(0,1fr)}.detailTop>div:last-child{min-width:0}.detailPoster{width:100px;min-width:0}.detailPoster img{width:100%;height:100%;object-fit:cover}}</style></head><body><header class="gTop"><div class="wrap gNav"><a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><form class="gSearchForm" action="search.html"><input class="gSearch" name="search" type="search" placeholder="作品を検索" aria-label="作品を検索"><button class="gSearchBtn" aria-label="検索">⌕</button></form><button class="gMenuBtn" id="gMenuBtn" aria-label="メニュー"><span class="gMenuLines"></span></button></div></header><div class="gDrawerMask" id="gDrawerMask"></div><aside class="gDrawer" id="gDrawer">
 <div class="gDrawerHead"><a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><button class="gDrawerClose" id="gDrawerClose" aria-label="閉じる">×</button></div>
 <a href="index.html">カレンダー</a>
 <a href="discover.html">映画を探す</a>
 <a href="rankings.html">ランキング</a>
 <a href="theaters.html">映画館を探す</a>
 <a href="experience.html">上映方式</a>
 <a href="my-cinelva/">My Cinelva</a> <a href="my-best10.html">My Best 10</a>
 <a href="feedback.html">ご意見・ご要望</a>
</aside><main class="wrap"><div class="hero"><h1>作品・監督・キャスト検索</h1><p>作品名・監督名・キャスト名から探せます。</p></div><div id="status" class="status"></div><div id="grid" class="grid"></div></main><div id="modal" class="modal"><div class="sheet"><button id="close" class="close">×</button><div id="detail"></div></div></div><script src="js/calendar-context.js"></script><script>const criticVideoCache=new Map(),API="https://cinelva-api.vongole-bianco-7.workers.dev",E=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])),q=document.querySelector(".gSearch"),grid=document.getElementById("grid"),status=document.getElementById("status"),modal=document.getElementById("modal"),detail=document.getElementById("detail");let results=[];
function movieReleaseYear(m){
 const sourceYear=m.release_year||m.original_release_year||m.production_year;
 const date=m.release_date||(!m.event||m.event==="catalog"?m.date:"");
 if(m.event==="theatrical"||m.event==="revival")return String(sourceYear||String(m.release_date||"").slice(0,4)||"");
 return String(sourceYear||m.year||String(date||"").slice(0,4)||"");
}
function movieTmdbId(m){
 return m.tmdbId||m.tmdb_id||String(m.tmdb||"").match(/^https:\/\/(?:www\.)?themoviedb\.org\/movie\/(\d+)(?:[/?#-]|$)/)?.[1]||(m.catalog||m.source==="tmdb"?m.id:null);
}
function movieDateLabel(m){return globalThis.CinelvaMovieIdentity?.eventDateLabel(m)||({streaming:"配信開始日",tv:"TV放映日",theatrical:"劇場公開日",revival:"再上映日"})[m.event]||"日本公開日";}
function movieDateValue(m){return globalThis.CinelvaMovieIdentity?.eventDateText(m)||"未確認";}
let searchRequest=0;
async function search(){
try { if(window.CinelvaAnalytics)window.CinelvaAnalytics.count('search');else(window.CinelvaAnalyticsQueue=window.CinelvaAnalyticsQueue||[]).push('search'); } catch (_) {}
 const term=q.value.trim();if(!term)return;
 const request=++searchRequest;
 const normalize=globalThis.CinelvaQuickRate?.normalize||((value)=>String(value||'').normalize('NFKC').toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'')),needle=normalize(term);
 history.replaceState(null,"","search.html?search="+encodeURIComponent(term));
 status.textContent="「"+term+"」を検索中…";grid.innerHTML="";
 let remote=[],local=[],errors=0,searchIncomplete=false;
 const paint=()=>{if(request!==searchRequest||globalThis.document?.body?.dataset.personSearch==='true')return;
 const seen=new Set();
 results=[...local,...remote].filter(m=>{
  const id=String(movieTmdbId(m)||m.id||''),year=movieReleaseYear(m);
  const key=id||year+':'+normalize(m.title);
  if(!key||seen.has(key))return false;seen.add(key);return true;
 }).slice(0,100);
 status.textContent="「"+term+"」 "+results.length+"件"+(errors===2?"（検索元を取得できませんでした）":searchIncomplete?"（一部の検索結果です）":results.length>=100?"（先頭100件・検索語を追加して絞り込めます）":"");
 grid.innerHTML=results.map((m,i)=>'<button class="card" data-i="'+i+'" style="padding:0;text-align:left"><div class="poster">'+(m.poster?'<img src="'+E(m.poster)+'" loading="lazy">':'')+'</div><div class="body"><div class="title">'+E(m.title)+'</div><div class="meta">'+E(movieReleaseYear(m)||"公開年未確認")+'</div><div class="score">見た人の評価（TMDB） '+(Number(m.score)>0?(Number(m.score)/2).toFixed(1)+' / 5.0':'評価なし')+'</div></div></button>').join("")||'<div class="status">該当作品なし</div>';
 grid.querySelectorAll(".card[data-i]").forEach(card=>{const movie=results[+card.dataset.i];window.CinelvaMovieIdentity?.ingest(movie);window.CinelvaMovieIdentity?.hydrateCard(card.querySelector(".poster"),movie);card.onclick=()=>openMovie(movie)});
 };
 const remoteTask=(async()=>{try{const r=await fetch(API+"/api/movies?q="+encodeURIComponent(term)+"&limit=100",{cache:"no-store",signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error("search unavailable");const d=await r.json();searchIncomplete=!!(d.external_search?.truncated||d.external_search?.incomplete);remote=[...(d.movies||[]),...(d.external||[])].map(m=>window.CinelvaMovieIdentity?.fromApi(m)||m);window.CinelvaMovieIdentity?.ingestMany(remote);}catch{errors++;}})();
 // Render the verified local catalog immediately, even if the remote API stalls.
 try{const r=await fetch("data/movies.json");if(!r.ok)throw Error("catalogue unavailable");const d=await r.json(),catalog=Array.isArray(d)?d:(d.movies||[]);local=catalog.filter(m=>[m.title,m.original_title,m.originalTitle,...(m.aliases||[])].some(x=>normalize(x).includes(needle))).slice(0,100);}catch{errors++;}
 paint();await remoteTask;paint();
}

function syncTrailUrl(m){const p=new URL(location.href);p.searchParams.set("id",movieTmdbId(m)||m.id||"");p.searchParams.set("search",m.title||"");history.replaceState(null,"",p)}
const FORMAT_ORDER=["standard","imax","dolby_cinema","motion","screenx"];
let screeningEvidencePromise=null;
function withTimeout(promise,ms=9000,message="読み込みがタイムアウトしました"){return Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(new Error(message)),ms))])}
async function screeningEvidenceRegistry(){if(!screeningEvidencePromise)screeningEvidencePromise=fetch("data/screening_format_evidence.json").then(r=>{if(!r.ok)throw new Error("screening evidence "+r.status);return r.json()}).catch(()=>({default:{},films:{},title_fixtures:{}}));return screeningEvidencePromise}
async function loadScreeningEvidence(m){const reg=await screeningEvidenceRegistry(),id=String(movieTmdbId(m)||m.id||""),year=String(m.year||String(m.date||"").slice(0,4)||""),titleKey=String(m.title||"")+"|"+year,base={...(reg.default||{})},byTitle=(reg.title_fixtures||{})[titleKey]||{},byId=(reg.films||{})[id]||{};return {...base,...byTitle,...byId,sources:[...(base.sources||[]),...(byTitle.sources||[]),...(byId.sources||[])]}}
async function openMovie(m){syncTrailUrl(m);modal.classList.add("show");detail.innerHTML='<div class="status">読み込み中…</div>';const id=movieTmdbId(m);if(!id){m.screening_format_evidence=await loadScreeningEvidence(m);renderDetail(m);return}try{let r=await withTimeout(fetch(API+"/api/movie-detail?id="+encodeURIComponent(id),{cache:"no-store"}),9000);if(!r.ok)throw new Error("detail "+r.status);let d=await r.json();let movie=d.movie||m;try{let vg=await withTimeout(fetch("data/viewing_guides.json"),5000).then(x=>x.json());movie.viewing_guide=(vg.guides||[]).find(x=>Number(x.tmdb_id)===Number(movie.tmdbId||movie.id))||null}catch{}movie.screening_format_evidence=await loadScreeningEvidence(movie);renderDetail(movie)}catch(e){m.screening_format_evidence=await loadScreeningEvidence(m);renderDetail(m)}}function dnaRoleNote(role){return {監督:"演出・作品全体の統括",脚本:"物語・台詞・構成",撮影:"画面・光・カメラ設計",音楽:"劇伴・音楽設計",編集:"時間・リズム・構成"}[role]||"作品づくりの主要スタッフ"}
function relatedGroups(m,dna,related){
 const genreMap=new Map((dna.genres||[]).map(g=>[Number(g.id),g.name]));
 const myYear=Number(m.year||String(m.date||"").slice(0,4)||0),groups={sameGenre:[],sameEra:[],other:[]};
 related.forEach((x,i)=>{
   const shared=(x.genre_ids||[]).map(id=>genreMap.get(Number(id))).filter(Boolean),otherYear=Number(x.year||0),entry={...x,_i:i};
   if(shared.length)groups.sameGenre.push({...entry,_reason:"共通ジャンル："+shared.slice(0,2).join(" × ")});
   else if(myYear&&otherYear&&Math.abs(myYear-otherYear)<=5)groups.sameEra.push({...entry,_reason:"近い時代："+otherYear+"年"});
   else groups.other.push({...entry,_reason:"TMDB関連作品"});
 });
 return [["同じジャンルから比べる",groups.sameGenre],["同じ時代から比べる",groups.sameEra],["別方向へ広げる",groups.other]].filter(x=>x[1].length);
}
function detailRelatedCard(movie,index,kind,reason=''){
 const id=movieTmdbId(movie)||movie.id||'',params=new URLSearchParams({search:movie.title||''});
 if(/^[1-9]\d*$/.test(String(id)))params.set('id',String(id));
 return '<article class="detailRelatedCard" data-detail-kind="'+kind+'" data-detail-index="'+index+'"><a class="work '+(kind==='related'?'relatedWork':'directorWork')+'" href="'+E('search.html?'+params.toString())+'">'+(movie.poster?'<img src="'+E(movie.poster)+'" alt="" loading="lazy">':'<span class="detailRelatedPlaceholder" aria-hidden="true"></span>')+'<b>'+E(movie.title)+'</b><span class="small">'+E(movie.year||'')+'</span>'+(reason?'<span class="small detailRelatedReason">'+E(reason)+'</span>':'')+'</a><div data-detail-related-review></div></article>';
}
function mountDetailRelatedReviews(related,works){
 const mounts=[...detail.querySelectorAll('.detailRelatedCard')].map(card=>({
  target:card.querySelector('[data-detail-related-review]'),
  movie:(card.dataset.detailKind==='related'?related:works)[Number(card.dataset.detailIndex)]
 }));
 if(!mounts.length)return;
 const mount=()=>{for(const {target,movie} of mounts){if(target?.isConnected&&movie)window.CinelvaQuickRate?.mountInline(target,movie);}};
 if(window.CinelvaQuickRate)mount();else document.addEventListener('DOMContentLoaded',mount,{once:true});
}
function relatedHtml(m,dna,related){
 return relatedGroups(m,dna,related).map(g=>'<div><div class="relatedGroupTitle">'+E(g[0])+'</div><div class="works">'+g[1].map(x=>detailRelatedCard(x,x._i,'related',x._reason)).join('')+'</div></div>').join('');
}

function starText(n){n=Math.max(1,Math.min(5,Math.round(Number(n)||1)));return "★".repeat(n)+"☆".repeat(5-n)}
function watchProvidersHtml(m,av={}){
 const title=String(m.title||m.original_title||'').trim(),query=encodeURIComponent(title);
 const providers={
  'Netflix':['https://www.netflix.com/search?q=',true],
  'Netflix basic with Ads':['https://www.netflix.com/search?q=',true],
  'Amazon Prime Video':['https://www.amazon.co.jp/gp/video/search?phrase=',true],
  'Amazon Prime Video with Ads':['https://www.amazon.co.jp/gp/video/search?phrase=',true],
  'Prime Video':['https://www.amazon.co.jp/gp/video/search?phrase=',true],
  'Amazon Video':['https://www.amazon.co.jp/gp/video/search?phrase=',true],
  'U-NEXT':['https://video.unext.jp/freeword?query=',true],
  'Hulu':['https://www.hulu.jp/search?q=',true],
  'Apple TV Store':['https://tv.apple.com/jp/search?term=',true],
  'Apple TV':['https://tv.apple.com/jp/search?term=',true],
  'Apple TV+':['https://tv.apple.com/jp/search?term=',true],
  'ABEMA':['https://abema.tv/search?q=',true],
  'Disney Plus':['https://www.disneyplus.com/',false],
  'Disney+':['https://www.disneyplus.com/',false],
  'FOD':['https://fod.fujitv.co.jp/',false],
  'DMM TV':['https://tv.dmm.com/vod/',false],
  'Lemino':['https://lemino.docomo.ne.jp/',false],
  'WOWOWオンデマンド':['https://wod.wowow.co.jp/',false],
  'YouTube':['https://www.youtube.com/results?search_query=',true],
  'Google Play Movies':['https://play.google.com/store/movies',false],
  'Rakuten TV':['https://tv.rakuten.co.jp/',false],
  'TELASA':['https://www.telasa.jp/',false],
  'dAnime Store':['https://animestore.docomo.ne.jp/',false]
 };
 let source='';
 try{const u=new URL(av.source_url),id=Number(m.tmdbId||m.id);if(u.protocol==='https:'&&u.hostname==='www.themoviedb.org'&&!u.username&&!u.password&&id>0&&new RegExp('^/movie/'+id+'(?:-[^/]+)?/watch/?$').test(u.pathname))source=u.href}catch{}
 const names=key=>[...new Set((Array.isArray(av[key])?av[key]:[]).filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim()))];
 const link=(name,badge='')=>{const entry=providers[name],href=entry?entry[0]+(entry[1]?query:''):source,label=entry?(entry[1]?name+'で検索':name+'公式サイトへ'):name+'の配信情報',path=av.logos?.[name],logo=typeof path==='string'&&/^\/[a-zA-Z0-9_-]+\.(png|jpg|webp)$/.test(path)?'https://image.tmdb.org/t/p/w92'+path:'';
 const body=(logo?'<img src="'+E(logo)+'" alt="" width="40" height="40" loading="lazy">':'')+'<span class="watchProviderCaption">'+E(name)+'</span>'+(badge?'<small>'+E(badge)+'</small>':'');
 return href?'<a class="watchProviderLink" href="'+E(href)+'" aria-label="'+E(label)+'" title="'+E(label)+'" target="_blank" rel="noopener noreferrer">'+body+'</a>':'<span class="watchProviderName">'+body+'</span>'};
 const groups=[['flatrate','見放題'],['rent','レンタル'],['buy','購入']].map(([key,label])=>{let body=names(key).map(n=>link(n)).join('');if(key==='flatrate')body+=names('ads').map(n=>link(n,'広告付き無料')).join('')+names('free').map(n=>link(n,'無料')).join('');return '<div class="watchProviderGroup"><h4>'+label+'</h4><div class="watchProviderButtons">'+(body||'<span class="small">—</span>')+'</div></div>'}).join('');
 const hasProviders=['flatrate','rent','buy','ads','free'].some(key=>names(key).length);
 return '<section class="section watchProviders" aria-label="視聴可能なサービス"><h3>視聴可能なサービス</h3>'+(hasProviders?'<div class="watchProviderColumns">'+groups+'</div>':'<p class="small">配信情報を確認できていません。</p>')+'<p class="small">日本の配信情報：JustWatch（TMDB経由）。視聴可否・料金は各サービスでご確認ください。</p>'+(source?'<a class="watchProviderSource" href="'+E(source)+'" target="_blank" rel="noopener noreferrer">配信情報の詳細 ↗</a>':'')+'</section>';
}
function viewingTimelineHtml(m,av){
 const rows=[];
 if(m.date)rows.push({when:String(m.date).slice(0,10),label:movieDateLabel(m),detail:m.service||"劇場公開・作品データ"});
 if(av.flatrate&&av.flatrate.length)rows.push({when:"取得時点",label:"見放題",detail:av.flatrate.join(" / ")});
 if(av.rent&&av.rent.length)rows.push({when:"取得時点",label:"レンタル",detail:av.rent.join(" / ")});
 if(av.buy&&av.buy.length)rows.push({when:"取得時点",label:"購入",detail:av.buy.join(" / ")});
 if(!rows.some(x=>x.when==="取得時点"))rows.push({when:"取得時点",label:"配信",detail:"配信情報を確認できていません。"});
 return '<div class="watchTimeline">'+rows.map(x=>'<div class="watchTimelineRow"><div class="watchTimelineWhen">'+E(x.when)+'</div><div><div class="watchTimelineLabel">'+E(x.label)+'</div><div class="watchTimelineDetail">'+E(x.detail)+'</div></div></div>').join("")+'</div><p class="small">配信先は取得時点の参考情報です（観測日の記録はありません）。配信開始日の記録ではありません。最新の視聴可否は各サービスでご確認ください。'+(av.source_url?'<a href="'+E(av.source_url)+'" target="_blank" rel="noopener noreferrer">提供元の情報を見る →</a>':'')+'</p>'
}
function screeningKnown(v){return v!==undefined&&v!==null&&v!=="unknown"}
function screeningConfidence(values){const known=values.filter(screeningKnown).length;if(known===values.length&&known>0)return "確認済み";if(known>0)return "一部確認";return "情報不足"}
function formatSources(sources,key){return (sources||[]).filter(s=>Array.isArray(s.formats)&&s.formats.includes(key))}
function formatReasonHtml(x){return '<div class="formatReasonTitle">上映方式おすすめの理由</div><small>'+E(x.reasons.join(" "))+'</small>'+(x.sub?'<div class="formatSub">'+E(x.sub)+'</div>':'')+'<div class="formatConfidence">根拠：'+E(x.confidence)+'</div>'+(x.sources?.length?'<div class="formatSources">'+x.sources.map(s=>'<a target="_blank" rel="noopener noreferrer" href="'+E(s.url)+'">'+E(s.label||"根拠")+' ↗</a>').join("")+'</div>':'')}
function scoreScreeningFormats(m,evidence){
 const e=evidence||{},allSources=e.sources||[],imaxExpanded=["1.43","1.90","mixed"].includes(e.imax_expanded_ratio),imaxCamera=["imax_film","imax_certified_digital"].includes(e.imax_camera);
 let imaxScore=1,imaxReasons=[];
 if(imaxCamera&&imaxExpanded){imaxScore=5;imaxReasons.push("IMAXカメラ撮影と拡張画角が確認でき、通常上映より多い映像情報を見られるためIMAXを最優先。")}
 else if(e.filmed_for_imax===true){imaxScore=4;imaxReasons.push("Filmed for IMAXとして作品側がIMAX上映を前提に設計していることが確認できるため。")}
 else if(e.imax_dmr_only===true){imaxScore=2;imaxReasons.push("IMAX専用画角の根拠がなくDMR中心のため、追加料金に対する作品固有のメリットは限定的。")}
 else if(screeningKnown(e.imax_camera)||screeningKnown(e.imax_expanded_ratio)){imaxScore=2;imaxReasons.push("IMAX関連情報は一部確認できるものの、拡張画角と撮影方式の両方が揃って確認できないため。")}
 else imaxReasons.push("IMAX専用画角・IMAX撮影など作品固有の優位性を確認できないため、通常上映を優先。")

 let dolbyScore=1,dolbyReasons=[];
 if(e.dolby_vision_master===true&&e.dolby_atmos_mix===true){dolbyScore=(e.cinematography_notes||e.director_or_dp_intent)?5:4;dolbyReasons.push(dolbyScore===5?"Dolby VisionとDolby Atmosの両方に加え、作品固有の映像・音響設計の根拠も確認できるため。":"Dolby VisionとDolby Atmosの両方が確認できるため。作品固有の演出意図までは確認できないので最高評価にはしない。")}
 else if(e.dolby_vision_master===true||e.dolby_atmos_mix===true){dolbyScore=3;dolbyReasons.push(e.dolby_vision_master===true?"Dolby Visionの映像メリットは確認できるが、Atmosまで揃う根拠がないため。":"Dolby Atmosミックスは確認できるが、Dolby Visionまで揃う根拠がなく、Dolby Cinemaとしては中評価。")}
 else dolbyReasons.push("Dolby Vision / Dolby Atmosの作品固有対応を確認できないため、Dolby Cinemaを積極推奨しない。")

 let motionScore=(e.official_4dx===true||e.official_mx4d===true)?4:1,motionReasons=[motionScore>=4?"作品の4DX / MX4D公式対応が確認でき、体感演出を前提にした上映を選べるため。":"4DX / MX4Dの公式対応を確認できないため、作品ジャンルだけでは推奨しない。"];
 let screenxScore=e.official_screenx===true?4:1,screenxReasons=[screenxScore>=4?"ScreenX公式版が確認でき、左右壁面まで使う拡張映像を体験できるため。":"ScreenX専用素材・公式対応を確認できないため、広がりそうな作品という理由だけでは推奨しない。"];
 const premiumMax=Math.max(imaxScore,dolbyScore,motionScore,screenxScore),standardScore=premiumMax<=2?5:premiumMax===3?4:premiumMax===5?2:3;
 const rows={
  standard:{key:"standard",name:"通常上映",score:standardScore,reasons:[premiumMax<=2?"追加料金に見合う特殊上映固有のメリットが確認できないため、通常上映が最も合理的。":"特殊上映に確認済みの利点があるため、通常上映はコスト重視の選択肢。"],confidence:"確認済み",sources:[]},
  imax:{key:"imax",name:"IMAX",score:imaxScore,reasons:imaxReasons,confidence:screeningConfidence([e.imax_camera,e.imax_expanded_ratio,e.filmed_for_imax,e.imax_dmr_only]),sources:formatSources(allSources,"imax")},
  dolby_cinema:{key:"dolby_cinema",name:"Dolby Cinema",score:dolbyScore,reasons:dolbyReasons,confidence:screeningConfidence([e.dolby_vision_master,e.dolby_atmos_mix]),sources:formatSources(allSources,"dolby_cinema"),sub:e.dolby_atmos_mix===true?"Dolby Atmos対応：立体音響は確認済み。AtmosはDolby Cinemaとは別の独立上映方式ではなく、Dolby Cinemaを構成する音響技術のひとつです。":"Dolby Atmosは音響技術であり、Dolby Cinemaと同列の上映方式としては扱いません。"},
  motion:{key:"motion",name:"4DX / MX4D",score:motionScore,reasons:motionReasons,confidence:screeningConfidence([e.official_4dx,e.official_mx4d]),sources:formatSources(allSources,"motion")},
  screenx:{key:"screenx",name:"ScreenX",score:screenxScore,reasons:screenxReasons,confidence:screeningConfidence([e.official_screenx]),sources:formatSources(allSources,"screenx")}
 };
 const winner=FORMAT_ORDER.map(k=>rows[k]).reduce((a,b)=>b.score>a.score?b:a,rows.standard);return {rows,winner}
}
function formatRecommendationsHtml(m){const scored=scoreScreeningFormats(m,m.screening_format_evidence||{});return '<div class="section"><h3>どの上映方式で見る？</h3><div class="small">プレミアムだから高評価にはせず、その作品が方式固有のメリットを実際に使っているかで判定します。</div><div class="formatRatings">'+FORMAT_ORDER.map(k=>{const x=scored.rows[k],best=x.key===scored.winner.key;return '<div class="formatRating '+(best?'best':'')+'"><div><b>'+E(x.name)+(best?'<span class="formatBadge">おすすめ</span>':'')+'</b>'+formatReasonHtml(x)+'</div><div class="formatStars" aria-label="'+x.score+' / 5">'+starText(x.score)+'</div></div>'}).join("")+'</div><div class="formatNote">表示順は「通常上映 → IMAX → Dolby Cinema → 4DX / MX4D → ScreenX」で固定。★は検証できた作品固有の根拠から算出します。情報不足時は特殊上映を高く評価しません。</div><div class="formatLegend">Cinelvaの相性評価は参考情報です。上映方式・上映時刻・料金は作品や劇場で異なるため、購入前に劇場の公式案内をご確認ください。</div><a class="formatLink" href="experience.html">上映方式を比較する →</a></div>'}



// screening recommendation v3
let SCREENING_V3_EVIDENCE={default:{},films:{},title_fixtures:{}};
fetch("data/screening_format_evidence.json").then(r=>r.ok?r.json():null).then(d=>{if(!d)return;SCREENING_V3_EVIDENCE=d;if(window.__screeningCurrentMovie){const h=document.querySelector("[data-screening-v3-host]");if(h)h.outerHTML=screeningRecommendationV3Html(window.__screeningCurrentMovie)}}).catch(()=>{});
function clampScore(n){return Math.max(1,Math.min(5,Math.round(n)))}
function traitText(m){return ((m.title||"")+" "+(m.genres||[]).join(" ")+" "+(m.overview||"")+" "+(m.viewing_guide?.best||"")+" "+((m.viewing_guide?.reasons||[]).join(" "))).toLowerCase()}
function keywordScore(text,patterns,base=1){let n=base;patterns.forEach(p=>{if(p.test(text))n++});return clampScore(n)}
function darkVisualScore(m){const t=traitText(m);return keywordScore(t,[/ホラー|horror|スリラー|thriller|ノワール|noir/,/夜|闇|暗|地下|洞窟|宇宙|space/,/犯罪|crime|サスペンス|suspense/],1)}
function colorRichScore(m){const t=traitText(m);return keywordScore(t,[/アニメ|animation|fantasy|ファンタジー/,/色彩|カラフル|color|colour|ネオン|neon/,/自然|nature|海|ocean|花|舞台|美術/],1)}
function musicAudioScore(m){const t=traitText(m);return keywordScore(t,[/音楽|music|ミュージカル|musical|concert|コンサート|ライブ|live/,/劇伴|score|サウンド|sound|歌|song/,/戦争|war|アクション|action|宇宙|space/],1)}
function motionPhysicalityScore(m){const t=traitText(m);return keywordScore(t,[/アクション|action|adventure|アドベンチャー|戦争|war/,/車|自動車|car|race|レース|バイク|motor|列車|train|飛行機|fighter|戦闘機|船|ship|宇宙船|spacecraft/,/追跡|chase|高速|speed|飛行|flight|落下|fall|爆発|explosion|嵐|storm|水中|underwater/],1)}
function spatialImmersionScore(m){const t=traitText(m);return keywordScore(t,[/宇宙|space|海|ocean|水中|underwater|自然|nature|砂漠|desert|山|mountain/,/飛行|flight|空|sky|戦場|battle|都市|city|群衆|crowd/,/ライブ|concert|コンサート|舞台|stage|ダンス|dance|adventure|アドベンチャー/],1)}
function spectacleScore(m){const t=traitText(m);return keywordScore(t,[/アクション|action|adventure|アドベンチャー|war|戦争|science fiction|サイエンスフィクション/,/宇宙|space|大規模|壮大|epic|怪獣|monster/,/飛行|flight|戦闘|battle|爆発|explosion/],1)}
function screeningV3EvidenceRow(m){const id=String(movieTmdbId(m)||m.id||"");const year=String(m.year||String(m.date||"").slice(0,4));const key=(m.title||"")+"|"+year;return {...(SCREENING_V3_EVIDENCE.default||{}),...(SCREENING_V3_EVIDENCE.films?.[id]||{}),...(SCREENING_V3_EVIDENCE.title_fixtures?.[key]||{})}}
function optimizationScore(key,e){if(key==="imax"){if(e.filmed_for_imax===true&&e.imax_expanded_ratio&&e.imax_expanded_ratio!=="unknown")return 5;if(e.filmed_for_imax===true||String(e.imax_camera||"").includes("imax"))return 4;if(e.imax_dmr_only===true)return 2;if(e.filmed_for_imax===false)return 1;return 1}if(key==="dolby_cinema"){if(e.dolby_vision_master===true&&e.dolby_atmos_mix===true)return 5;if(e.dolby_vision_master===true||e.dolby_atmos_mix===true)return 4;if(e.dolby_vision_master===false&&e.dolby_atmos_mix===false)return 1;return 2}if(key==="motion"){if(e.official_4dx===true||e.official_mx4d===true)return 4;if(e.official_4dx===false&&e.official_mx4d===false)return 1;return 2}if(key==="screenx"){if(e.official_screenx===true)return 4;if(e.official_screenx===false)return 1;return 2}return 3}
function compatibilityScore(key,m){if(key==="imax")return spectacleScore(m);if(key==="dolby_cinema")return Math.max(darkVisualScore(m),colorRichScore(m),musicAudioScore(m));if(key==="motion")return motionPhysicalityScore(m);if(key==="screenx")return spatialImmersionScore(m);return 3}
function formatSourcesV3(key,e){return (e.sources||[]).filter(x=>(x.formats||[]).includes(key))}
function formatLabelV3(key){return {standard:"通常上映",imax:"IMAX",dolby_cinema:"Dolby Cinema",motion:"4DX / MX4D",screenx:"ScreenX"}[key]||key}
function compatibilityWhyV3(key,m,score){if(key==="imax")return score>=4?"大規模映像・宇宙・戦闘など、画面スケールの恩恵が大きい作品特性。":"画面スケール面の相性は標準的。";if(key==="dolby_cinema"){const bits=[];if(darkVisualScore(m)>=3)bits.push("暗部・明暗差");if(colorRichScore(m)>=3)bits.push("色彩・美術");if(musicAudioScore(m)>=3)bits.push("音楽・空間音響");return bits.length?bits.join("、")+"を活かしやすい。":"Dolby Vision / Atmosの強みと強く結びつく作品特性は少ない。"}if(key==="motion")return score>=4?"乗り物・高速移動・戦闘・爆発など、身体感覚に変換しやすい場面が多い。":"体感演出を継続的に活かせる場面は多くない。";if(key==="screenx")return score>=4?"広い景観・飛行・海・宇宙・群衆など、視野の広がりが没入感につながる。":"左右への視野拡張が決定的な価値になりにくい作品特性。";return "基準となる上映方式。"}
function optimizationWhyV3(key,e,opt){if(key==="imax"){if(opt>=5)return "IMAX撮影と拡張画角を確認済み。";if(opt>=4)return "IMAX向け撮影・制作を確認済み。";return "IMAX専用画角・撮影上の明確な追加価値は未確認。"}if(key==="dolby_cinema"){if(opt>=5)return "Dolby VisionとDolby Atmosの両方を確認済み。";if(opt>=4)return "Dolby VisionまたはAtmosの作品固有対応を確認済み。";return "Dolby専用最適化は未確認。作品特性との相性を主に評価。"}if(key==="motion")return opt>=4?"4DX / MX4D公式対応を確認済み。":"作品固有の4DX / MX4D対応は未確認。作品特性との相性を主に評価。";if(key==="screenx")return opt>=4?"ScreenX公式対応を確認済み。":"ScreenX専用拡張映像は未確認。作品特性との相性を主に評価。";return "追加の専用最適化を必要としない。"}
function formatVerdictLabelV5(x){if(x.key==="standard")return x.score>=4?"通常上映もおすすめ":"通常上映で十分楽しめる";return x.score>=5?"特におすすめ":x.score>=4?"おすすめ":x.score>=3?"相性あり":x.score>=2?"向く場面は限定的":"メリットは限定的"}
function scoreScreeningFormatsV3(m){const e=screeningV3EvidenceRow(m);const rows=["imax","dolby_cinema","motion","screenx"].map(key=>{const optimization=optimizationScore(key,e),compatibility=compatibilityScore(key,m);let score;if(key==="imax"&&e.filmed_for_imax===true&&e.imax_expanded_ratio&&e.imax_expanded_ratio!=="unknown")score=5;else if(key==="imax"){score=clampScore(optimization*.7+compatibility*.3);if(optimization<=1)score=Math.min(score,2)}else if(key==="dolby_cinema")score=clampScore(optimization*.35+compatibility*.65);else if(key==="motion")score=clampScore(optimization*.4+compatibility*.6);else score=clampScore(optimization*.5+compatibility*.5);return {key,name:formatLabelV3(key),score,optimization,compatibility,compatibilityWhy:compatibilityWhyV3(key,m,compatibility),optimizationWhy:optimizationWhyV3(key,e,optimization),sources:formatSourcesV3(key,e)}});const premiumMax=Math.max(...rows.map(x=>x.score));const standardScore=premiumMax>=4?2:premiumMax<=2?5:4;rows.unshift({key:"standard",name:"通常上映",score:standardScore,optimization:3,compatibility:3,compatibilityWhy:"特殊上映固有の恩恵が弱い場合の基準。",optimizationWhy:"追加料金なしで作品本来の画面・音を楽しめる。",sources:[]});return rows}
function applyScreeningCapsV5(m,rows){const gs=(m.genres||[]).map(g=>typeof g==="string"?g:(g&&g.name)||"").join(" "),countries=(m.origin_country||m.production_countries||[]).map(c=>typeof c==="string"?c:(c&&((c.iso_3166_1||c.name)))||"").join(" "),text=[m.title||"",m.original_title||"",m.overview||"",gs].join(" ").toLowerCase(),lang=String(m.original_language||"").toLowerCase(),isJapanese=lang==="ja"||/(^|\s)(jp|japan|日本)(\s|$)/i.test(countries),romance=/(romance|恋愛|ロマンス|ラブストーリー)/i.test(text),drama=/(drama|ドラマ|青春|家族)/i.test(text),spectacle=/(action|adventure|science fiction|sci-fi|sf|thriller|horror|fantasy|war|music|concert|sport|アクション|冒険|sf|サスペンス|スリラー|ホラー|ファンタジー|戦争|音楽|ライブ|スポーツ|レース|飛行|宇宙|海|爆発|戦闘|追跡|乗り物)/i.test(text),quietNarrative=(romance||drama)&&!spectacle,isJapaneseRomance=isJapanese&&romance&&!spectacle;return rows.map(x=>{const y={...x},expandedRatioVerified=x.key!=="imax"||x.optimization===5;if(y.key==="standard")y.score=Math.max(3,y.score);if(x.key==="imax"&&!expandedRatioVerified){y.score=Math.min(x.score,3);y.compatibilityWhy="拡張画角を確認できないため、IMAX固有の画面メリットは限定的と評価。大画面・音響の上乗せを考慮しても上限は3★。"}if((quietNarrative||isJapaneseRomance)&&(x.key==="motion"||x.key==="screenx")){y.score=Math.min(x.score,2);y.compatibility=Math.min(x.compatibility,2);y.compatibilityWhy=isJapaneseRomance?"会話や人物関係が中心の邦画恋愛として、体感演出・視野拡張の上乗せ効果は限定的と評価。":"静かな会話劇・ドラマとして、体感演出・視野拡張の上乗せ効果は限定的と評価。"}return y})}
function screeningRecommendationV3Html(m){
 window.__screeningCurrentMovie=m;
 if(m._currentlyPlaying!==true){
  if(m._currentlyPlaying===undefined){m._currentlyPlaying=false;window.CinelvaNowPlaying?.isCurrentlyPlaying(movieTmdbId(m)||m.id).then(active=>{if(window.__screeningCurrentMovie!==m)return;m._currentlyPlaying=active;const host=document.querySelector('[data-screening-v3-host]');if(host){if(active)host.outerHTML=screeningRecommendationV3Html(m);else host.remove();}}).catch(()=>{});}
  return '<div data-screening-v3-host hidden></div>';
 }
 const rows=window.ScreeningModelV7?window.ScreeningModelV7.scoreMovie(m,SCREENING_V3_EVIDENCE):[];const best=rows.length?rows.reduce((a,b)=>b.score>a.score?b:a,rows[0]):null;
 const stars=n=>window.ScreeningModelV7.stars(n);
 return '<div class="section" data-screening-v3-host data-screening-v7-host><h3>どの上映方式で見る？</h3><div class="small" style="margin-bottom:10px">★は作品と上映方式の相性を示す参考値です。公式対応の有無と作品特性は分けて表示します。</div><div class="formatCompactGrid">'+rows.map(x=>'<details class="formatCompact'+(x===best?' recommended':'')+'" data-format-detail data-format-key="'+x.key+'"><summary><span class="formatCompactName">'+E(x.name)+'</span>'+(x===best?'<span class="formatCompactRecommended">おすすめ</span>':'')+'<span class="formatCompactStars">'+stars(x.score)+'</span></summary><div class="formatCompactBody">'+(x.subscores?'<div class="formatMetric"><b>映像 / 音響</b><span>映像 '+stars(x.subscores.picture)+'　音響 '+stars(x.subscores.audio)+'</span></div>':'')+'<div class="formatMetric"><b>作品との相性</b><span>'+E(x.reason)+'</span></div><div class="formatMetric"><b>作品固有情報</b><span>'+E(x.availability)+'</span></div>'+((x.sources||[]).length?'<div class="formatSources">'+x.sources.map(a=>'<a target="_blank" rel="noopener noreferrer" href="'+E(a.url)+'">'+E(a.label||"公式情報")+' ↗</a>').join('')+'</div>':'')+'</div></details>').join('')+'</div><div class="formatLegend">「公式版未確認」は非対応を意味しません。情報不足だけで低評価にはせず、通常上映は3〜4、特殊上映は原則2以上としています。</div><a class="formatLink" href="experience.html">上映方式の違いを見る →</a></div>'
}

let criticEvidencePromise;
function criticRegistry(){if(!criticEvidencePromise)criticEvidencePromise=fetch('data/critic_evidence.json?v=20260926b',{cache:'default'}).then(r=>{if(!r.ok)throw Error('critic evidence unavailable');return r.json()}).catch(e=>{criticEvidencePromise=null;throw e});return criticEvidencePromise}
function renderInlineCriticism(m,data){
 const evidence=CinemapCriticEvidence.forMovie(data,movieTmdbId(m)||m.id),byId=new Map(evidence.sources.map(x=>[x.id,x]));
 const cite=ids=>ids.map(id=>byId.get(id)).filter(Boolean).map(x=>'<a href="'+E(x.url)+'" target="_blank" rel="noopener noreferrer">'+E(x.name)+'</a>').join(' / ');
 const points=rows=>'<ul>'+rows.map(row=>'<li>'+E(row.text)+'<div class="small">'+cite(row.sourceIds)+'</div></li>').join('')+'</ul>';
 return '<div class="inlineCritic"><h4>批評の傾向</h4>'+(evidence.overview?'<p>'+E(evidence.overview.text)+'</p><div class="small">'+cite(evidence.overview.sourceIds)+'</div>':'<p>批評情報がまだ十分に集まっていません。現時点では傾向を判断できるだけの情報がありません。</p>')+
 (evidence.positive.length?'<h4>評価されている点</h4>'+points(evidence.positive):'')+
 (evidence.divided.length?'<h4>意見が分かれる点</h4>'+points(evidence.divided):'')+
 (evidence.ratio?'<h4>賛否の傾向</h4><p>今回分析した'+evidence.ratio.total+'件のうち、肯定的な内容が'+evidence.ratio.percent+'%。</p><p class="small">今回確認した出典に限る集計です。</p>':'')+
 (evidence.sources.length?'<h4>出典を見る</h4><div class="inlineCriticSources">'+cite(evidence.sources.map(x=>x.id))+'</div>':'')+'</div>';
}
function movieRuntimeLabel(m){const raw=m.runtime??m.runtime_minutes??m.duration,n=Number(raw);return Number.isFinite(n)&&n>0?E(n)+'分':'未確認'}
function renderMovieInformation(m){
 const dna=m.dna||{}, related=m.related||[];
 const unique=items=>[...new Map((items||[]).filter(Boolean).map(x=>[String(x.id||'').trim()||String(x.name||'').trim().toLocaleLowerCase(),x])).values()];
 const people=(items,role)=>unique(items).map(x=>{const id=x.id||x.person_id||x.tmdb_id||'',personRole=role==="監督"?"director":"cast",params=new URLSearchParams(/^\d+$/.test(String(id))?{person:String(id),role:personRole,search:x.name||""}:{search:x.name||"",type:"person"});return '<a class="infoPerson" href="search.html?'+params.toString()+'">'+E(x.name||'')+'</a>'}).join('、');
 const row=(label,value)=>value?'<div class="infoRow"><dt>'+E(label)+'</dt><dd>'+value+'</dd></div>':'';
 const group=(title,rows)=>'<div class="infoGroup"><h4>'+title+'</h4>'+rows+'</div>';
 const join=items=>[...new Set((items||[]).filter(Boolean))].map(E).join(' / ');
 const creators=[['監督',dna.directors],['脚本',dna.writers],['撮影',dna.cinematography],['音楽',dna.music],['編集',dna.editing]].map(([role,items])=>row(role,people(items,role)||(role==='監督'&&m.director?E(m.director):''))).join('');
 return '<section class="section movieInfo" id="movieInformation"><h3>作品情報</h3>'+group('基本情報','<dl>'+row(movieDateLabel(m),E(movieDateValue(m)))+row('上映時間',movieRuntimeLabel(m))+row('ジャンル',join(m.genres))+'</dl>')+group('作り手',creators?'<dl>'+creators+'</dl>':'<p class="infoEmpty">作り手の情報はまだありません。</p>')+group('キャスト',(m.cast_people?.length?m.cast_people:m.cast)?.length?'<p class="infoCast">'+[...new Map((m.cast_people?.length?m.cast_people:m.cast).filter(Boolean).map(x=>{const p=typeof x==='string'?{name:x}:x;return [String(p.id||p.person_id||p.tmdb_id||p.name||''),p]})).values()].map(p=>{const name=typeof p==='string'?p:p.name||'',id=typeof p==='string'?'':p.id||p.person_id||p.tmdb_id||'',params=new URLSearchParams(id?{person:String(id),role:'cast',search:name}:{search:name,type:'person'});return '<a class="infoPerson" href="search.html?'+params.toString()+'">'+E(name)+'</a>'}).join('、')+'</p>':'<p class="infoEmpty">キャスト情報はまだありません。</p>')+group('製作情報','<dl>'+row('製作会社',join(unique(dna.production).map(x=>x.name)))+row('製作国',join(m.countries))+'</dl>')+'</section>';
}
function renderMovieRelated(m){const related=m.related||[],dna=m.dna||{},content=related.length?'<div class="relatedGroups">'+relatedHtml(m,dna,related)+'</div>':'<p class="infoEmpty">関連作品の情報はまだありません。</p>';return '<section class="section detailRelated" id="relatedWorks"><h3>関連作品</h3>'+content+'</section>'}
document.addEventListener('click',event=>{const button=event.target.closest('[data-detail-review]');if(!button)return;event.preventDefault();const id=button.dataset.movieId,title=button.dataset.movieTitle;if(/^[0-9]+$/.test(id||''))globalThis.CinelvaQuickRate?.open({id,title});else location.href=recordEntryUrl(id,title);});
function recordEntryUrl(id,title){const path=location.pathname.split("/").includes("cinelva")?"../my-cinelva/":"my-cinelva/";return path+"?"+new URLSearchParams({record:String(id||""),title:title||""}).toString()}
let cinelvaAwardHistoryPromise;
const isHighestMovieAward=(org,prize)=>{
 const o=String(org||''),c=String(prize||'').trim();
 if(/カンヌ/.test(o))return c==='パルム・ドール';
 if(/ヴェネチア|ベネチア/.test(o))return c==='金獅子賞';
 if(/ベルリン/.test(o))return c==='金熊賞';
 if(/ゴールデングローブ/.test(o))return /^作品賞（(?:ドラマ|ミュージカル[／/]コメディ)）$/.test(c);
 if(/日本アカデミー/.test(o))return c==='最優秀作品賞';

 return c==='作品賞';
};
async function showMovieAwardHistory(host,m){
 try{
  cinelvaAwardHistoryPromise??=fetch('data/awards.json').then(r=>r.ok?r.json():null).catch(()=>null);
  const data=await cinelvaAwardHistoryPromise;
  if(!host.isConnected)return;
  const id=Number(movieTmdbId(m)||m.tmdbId||m.tmdb_id||0);
  if(!id||!Array.isArray(data?.awards)){host.remove();return;}
  const unique=new Map();
  for(const entry of data.awards){
   if(Number(entry.tmdb_id)!==id)continue;
   const key=[entry.organization,entry.category,entry.year].join('|');
   if(!unique.has(key))unique.set(key,entry);
  }
  if(!unique.size){host.remove();return;}
  const all=[...unique.values()].sort((a,b)=>Number(b.year)-Number(a.year)||String(a.organization).localeCompare(String(b.organization),'ja'));
  const top=all.filter(e=>isHighestMovieAward(e.organization,e.category));
  const other=all.filter(e=>!isHighestMovieAward(e.organization,e.category));
  const renderRows=entries=>'<ul class="cinelva-award-history-list">'+entries.map(e=>'<li><span>'+E(e.year)+'年 · '+E(e.organization)+' · <strong>'+E(e.category)+'</strong></span>'+(String(e.source||'').startsWith('https://')?' <a href="'+E(e.source)+'" target="_blank" rel="noopener noreferrer">出典 ↗</a>':'')+'</li>').join('')+'</ul>';
  host.innerHTML='<h3>受賞歴（収録分）</h3>'+(top.length?'<h4>最高作品賞</h4>'+renderRows(top):'')+(other.length?'<h4>その他の受賞部門</h4>'+renderRows(other):'')+'<p class="small">収録済みの受賞情報です。全映画賞・全部門の網羅を保証するものではありません。</p>';
 }catch(error){if(host.isConnected)host.remove();}
}
function renderDetail(m){let av=m.availability||{},dna=m.dna||{},related=m.related||[],p=[av.flatrate&&av.flatrate.length?"見放題："+av.flatrate.join(" / "):"",av.rent&&av.rent.length?"レンタル："+av.rent.join(" / "):"",av.buy&&av.buy.length?"購入："+av.buy.join(" / "):""].filter(Boolean).join("<br>")||"配信情報を確認できていません。",w=(m.director_works||[]).filter(work=>globalThis.CinelvaFilmMedium?.isFilmMedium(work)).slice().sort((a,b)=>Number(a.year||9999)-Number(b.year||9999)||String(a.title||"").localeCompare(String(b.title||""),"ja")).slice(0,30);const trailParams=new URLSearchParams(location.search),recordHref=recordEntryUrl(movieTmdbId(m)||m.id||"",m.title||""),trailCreator=trailParams.get("creator"),trailRole=trailParams.get("role"),trailPerson=trailParams.get("person"),calendarOrigin=CinemapCalendarContext.read(trailParams,m),calendarOriginHtml=calendarOrigin?'<section class="calendarOrigin"><strong>カレンダーで選んだ予定</strong><p>'+E(calendarOrigin.date)+' · '+E(({streaming:"配信開始",theatrical:"劇場公開",tv:"TV放映"})[calendarOrigin.event])+(calendarOrigin.service?' · '+E(calendarOrigin.service):'')+'</p><a href="'+E(calendarOrigin.backHref)+'">選んだ月のカレンダーへ戻る →</a></section>':'';detail.innerHTML='<div class="detailTop"><div class="detailPoster" data-poster-movie>'+((window.CinelvaMovieIdentity?.posterFor(m)||m.poster)?'<img src="'+E(window.CinelvaMovieIdentity?.posterFor(m)||m.poster)+'" alt="'+E(m.title)+'のポスター">':'<span data-poster-fallback>ポスター未確認</span>')+'</div><div><div class="small">'+E(movieReleaseYear(m)||"公開年未確認")+'</div><h2>'+E(m.title)+'</h2><div>見た人の評価（TMDB） '+(Number(m.score)>0?(Number(m.score)/2).toFixed(1)+' / 5.0':'評価なし')+'</div><div class="small">'+''+'</div>'+(trailCreator?'<div class="creatorTrail"><strong>作り手からのつながり</strong><span>'+E(trailCreator)+(trailRole?' · '+E(trailRole):'')+'を辿ってこの作品へ</span><div class="creatorTrailActions">'+(trailPerson?'<a href="discover.html?person='+encodeURIComponent(trailPerson)+'&role='+encodeURIComponent(trailRole||'')+'&name='+encodeURIComponent(trailCreator)+'">この作り手の作品へ戻る</a>':'')+'</div></div>':'')+'</div></div>'+calendarOriginHtml+'<div class="recordAction"><button type="button" data-detail-review data-movie-id="'+E(movieTmdbId(m)||m.id||'')+'" data-movie-title="'+E(m.title||'')+'">鑑賞・レビューを記録</button></div><div class="detailPhase"><div class="detailPhaseNo">01 · BEFORE WATCHING</div><h3>観る前に</h3><p>作品情報と、どこで・どう観るかを確認する。</p></div>'+watchProvidersHtml(m,av)+screeningRecommendationV3Html(m)+(m.overview?'<div class="section"><h3>あらすじ</h3><div class="small">'+E(m.overview)+'</div></div>':'')+renderMovieInformation(m)+'<div class="section"><h3>公開・視聴タイムライン</h3>'+viewingTimelineHtml(m,av)+'</div>'+'<div class="detailPhase after" id="afterWatchingPhase" hidden><div class="detailPhaseNo">02 · AFTER WATCHING</div><h3>観た後に</h3><p>実在する批評の要約と出典を読む。</p></div>'+'<div class="section criticSection" id="criticSection" data-critic-id="'+E(movieTmdbId(m)||m.id||'')+'" hidden><div class="deepTitle"><h3>批評を読む</h3><span>実在する批評の要約と出典</span></div><p class="small">出典を確認できた意見だけを整理します。情報が少ない作品は、そのままお伝えします。</p><div class="inlineCriticGate"><p class="small">批評には結末などに触れる可能性があります。</p><button type="button" id="showInlineCritic">観たので批評を見る</button></div><div id="inlineCriticEvidence" data-critic-id="'+E(movieTmdbId(m)||m.id||'')+'"></div><a class="criticPreviewCta" href="critic.html?id='+encodeURIComponent(movieTmdbId(m)||m.id||'')+'&search='+encodeURIComponent(m.title||'')+'">批評の傾向と出典を見る →</a></div>'+(w.length?'<div class="detailPhase deeper"><div class="detailPhaseNo">03 · GO DEEPER</div><h3>作り手の別作品へ</h3><p>同じ作り手の作品をたどる。</p></div>':'')+(w.length?'<div class="section"><h3>'+E(m.director||"監督")+'の作品</h3><div class="works">'+w.map((x,i)=>detailRelatedCard(x,i,'director')).join("")+'</div></div>':'')+'<div class="section links">'+(m.trailer_url?'<a target="_blank" href="'+E(m.trailer_url)+'">予告編</a>':'')+(m.tmdb?'<a target="_blank" href="'+E(m.tmdb)+'">TMDB</a>':'')+'<a target="_blank" rel="noopener noreferrer" href="https://filmarks.com/search/movies?q='+encodeURIComponent(m.title||'')+'">Filmarksで作品を検索</a>'+'</div>'+renderMovieRelated(m);window.CinelvaMovieIdentity?.hydrateCard(detail.querySelector(".detailPoster"),m);const criticSection=document.getElementById("criticSection"),afterPhase=document.getElementById("afterWatchingPhase"),criticId=String(movieTmdbId(m)||m.id||"");

 const movieAwardHost=document.createElement('section');movieAwardHost.className='section cinelva-award-history';
 movieAwardHost.innerHTML='<h3>受賞歴（収録分）</h3><p class="small">受賞情報を確認中…</p>';
 if(criticSection)criticSection.before(movieAwardHost);else detail.append(movieAwardHost);
 showMovieAwardHistory(movieAwardHost,m);
 criticRegistry().then(data=>{
  if(!criticSection?.isConnected||criticSection.dataset.criticId!==criticId)return;
  const evidence=CinemapCriticEvidence.forMovie(data,criticId),count=evidence.sources.length;
  if(!count)return;
  criticSection.hidden=false;afterPhase.hidden=false;
  if(count<3||!evidence.overview){
   criticSection.querySelector(".deepTitle span").textContent="出典が少ない作品";
   criticSection.querySelector(".deepTitle").insertAdjacentHTML("afterend",'<p class="criticShortage">確認できる出典が少ないため、批評の傾向はまだ表示できません。</p>');
   criticSection.querySelectorAll(".criticSection > .small,.inlineCriticGate,.criticPreviewCta").forEach(node=>node.remove());
  }
 }).catch(()=>{});
 const inlineCriticButton=document.getElementById("showInlineCritic");if(inlineCriticButton)inlineCriticButton.onclick=async()=>{const host=document.getElementById("inlineCriticEvidence"),id=String(movieTmdbId(m)||m.id||"");if(!host||host.dataset.criticId!==id)return;inlineCriticButton.disabled=true;host.textContent="批評情報を読み込み中…";try{const data=await criticRegistry();if(host.isConnected&&host.dataset.criticId===id){host.innerHTML=renderInlineCriticism(m,data);inlineCriticButton.closest(".inlineCriticGate")?.remove()}}catch{if(host.isConnected&&host.dataset.criticId===id){host.textContent="批評情報を読み込めませんでした。";inlineCriticButton.disabled=false}}};mountDetailRelatedReviews(related,w)}function exitDetail(){const params=new URLSearchParams(location.search),deepLink=!!params.get("id")&&results.length===0;if(deepLink){let canReturn=false;try{const ref=new URL(document.referrer);canReturn=ref.origin===location.origin&&/\/(discover|rankings|theaters|index|search|my-best10)\.html$|\/my-cinelva\/?$/.test(ref.pathname)}catch(_){}if(canReturn&&history.length>1){history.back();return}location.assign("discover.html");return}modal.classList.remove("show");}
document.getElementById("close").onclick=exitDetail;modal.onclick=e=>{if(e.target===modal)exitDetail()};const searchForm=document.querySelector(".gSearchForm");if(searchForm)searchForm.onsubmit=e=>{e.preventDefault();search()};const initialParams=new URLSearchParams(location.search);q.value=initialParams.get("search")||"";const initialId=initialParams.get("id");if(initialId){modal.classList.add("show");detail.innerHTML='<div class="status">読み込み中…</div>';withTimeout(fetch(API+"/api/movie-detail?id="+encodeURIComponent(initialId),{cache:"no-store"}),9000).then(r=>{if(!r.ok)throw new Error("detail "+r.status);return r.json()}).then(async d=>{d.movie.screening_format_evidence=await loadScreeningEvidence(d.movie);renderDetail(d.movie)}).catch(async()=>{const fallback=await window.CinelvaNowPlaying?.detailFallback(initialId);if(fallback){fallback.screening_format_evidence=await loadScreeningEvidence(fallback);renderDetail(fallback);return;}const title=initialParams.get("search")||"";detail.innerHTML='<div class="status">作品情報を取得できませんでした。<br><button type="button" data-retry-detail style="margin-top:10px;padding:8px 11px">再試行</button></div><div class="recordAction"><button type="button" data-detail-review data-movie-id="'+E(initialId||'')+'" data-movie-title="'+E(title||'')+'">鑑賞・レビューを記録</button></div>';const retry=detail.querySelector("[data-retry-detail]");if(retry)retry.onclick=()=>location.reload()})}else if(q.value&&!initialParams.get("person")&&!initialParams.get("type"))search();</script><div style="margin:28px auto 12px;text-align:center;color:#777;font-size:11px">Cinelva</div><script>(()=>{const b=document.getElementById("gMenuBtn"),d=document.getElementById("gDrawer"),m=document.getElementById("gDrawerMask"),x=document.getElementById("gDrawerClose");if(!b||!d||!m)return;const o=()=>{d.classList.add("show");m.classList.add("show")},c=()=>{d.classList.remove("show");m.classList.remove("show")};b.onclick=o;m.onclick=c;if(x)x.onclick=c})();</script><!-- deploy-v0.5.2 -->
<!-- deploy-v0.6.0 -->
<!-- deploy-v0.8.2 -->
<script src="js/movie-grid-sort.js?v=20261024-concrete-sort" defer></script><script src="js/cinelva-library-records.js?v=20261018-safe-film-edits"></script><script>window.CinelvaRatingResolve=(i)=>results[Number(i)];</script><script src="js/cinelva-quick-rate.js?v=20261031-mobile-feedback"></script><script src="js/cinelva-global-search.js?v=20261115-person-detail-search" defer></script></body></html>
````

### `streaming.html`

````text
<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>劇場公開中・配信公開中の映画 | Cinelva</title>
<meta name="description" content="日本で現在配信先を確認できた映画を、動画配信サービス別に探せます。">
<meta name="theme-color" content="#0a0c0f">
<meta property="og:title" content="Cinelva｜劇場公開中・配信公開中の映画">
<meta property="og:description" content="劇場公開中と配信先を確認できた映画を共通カードで探せます。">
<meta property="og:image" content="https://cinelva.app/assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<link rel="manifest" href="manifest.webmanifest">
<link rel="stylesheet" href="assets/theme.css?v=20261029-series-films">
<link rel="icon" href="assets/cinelva_original_colors_transparent.png?v=20261023-clean" type="image/png">
<link rel="apple-touch-icon" href="assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<script src="js/theme.js?v=20261029-series-films"></script>
<script src="js/cinelva-movie-identity.js?v=20261130-movie-info"></script>
<style>
:root{--bg:#0a0a0a;--panel:#111;--panel2:#171717;--text:#f2f2f2;--muted:#888;--accent:#ef3f3f;--line:#262626}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic",Meiryo,sans-serif;font-size:14px}button,input,select{font:inherit}
.gTop{position:sticky;top:0;z-index:90;background:rgba(9,9,9,.97);backdrop-filter:blur(14px);border-bottom:1px solid #262626}.gTop .wrap{max-width:1180px;margin:auto;padding:0 18px}.gNav{height:62px;display:flex;align-items:center;gap:12px}.gBrand{display:flex;align-items:center;flex:0 0 auto;text-decoration:none;gap:5px;line-height:1}.gBrandImage{display:block;width:33px;height:33px;object-fit:contain;flex:none}.gBrandWord{color:#f2dfbb;font:600 21px/1 Georgia,"Times New Roman",serif;letter-spacing:-.045em;white-space:nowrap}.gSearchForm{margin-left:auto;display:flex;align-items:center;width:min(360px,42vw);height:36px;border:1px solid #333;border-radius:18px;background:#111;overflow:hidden}.gSearch{min-width:0;flex:1;height:100%;border:0;outline:0;background:transparent;color:#f2f2f2;padding:0 4px 0 13px;font:inherit;font-size:13px}.gSearchBtn{width:38px;height:100%;border:0;background:transparent;color:#aaa;font-size:19px}.gMenuBtn{flex:0 0 auto;width:40px;height:40px;border:0;background:transparent;color:#f2f2f2;display:grid;place-items:center}.gMenuLines,.gMenuLines:before,.gMenuLines:after{display:block;width:19px;height:1px;background:currentColor;content:""}.gMenuLines{position:relative}.gMenuLines:before{position:absolute;top:-6px}.gMenuLines:after{position:absolute;top:6px}.gDrawerMask{position:fixed;inset:0;background:#0009;z-index:98;display:none}.gDrawerMask.show{display:block}.gDrawer{position:fixed;top:0;right:0;height:100dvh;width:min(320px,84vw);background:#111318;border-left:1px solid #292929;z-index:99;transform:translateX(100%);transition:.22s ease;padding:20px}.gDrawer.show{transform:translateX(0)}.gDrawerHead{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}.gDrawerClose{width:38px;height:38px;border:0;border-radius:50%;background:#1b1d22;color:#f2f2f2;font-size:22px}.gDrawer>a{display:block;color:#f2f2f2;text-decoration:none;font-size:17px;font-weight:750;padding:14px 4px;border-bottom:1px solid #292929}
.wrap{max-width:1180px;margin:auto;padding:0 18px}.hero{padding:24px 0 12px}.eyebrow{color:var(--muted);font-size:10px;font-weight:700;letter-spacing:.12em}.hero h1{font-size:clamp(26px,6vw,40px);line-height:1.12;margin:6px 0 8px}.hero p{color:var(--muted);max-width:760px;line-height:1.55;font-size:13px}.notice{border:0;border-left:2px solid #555;border-radius:0;padding:4px 10px;color:var(--muted);font-size:11px;line-height:1.45;margin:4px 0 12px}.viewTabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:4px 0 12px}.viewTab{min-height:44px;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--muted);font-weight:800}.viewTab[aria-pressed="true"]{color:var(--text);border-color:var(--accent);box-shadow:inset 0 -2px var(--accent)}.controls{display:grid;grid-template-columns:minmax(150px,1fr) minmax(150px,auto) auto;gap:8px;align-items:center}.search,.select{height:42px;border:1px solid var(--line);border-radius:9px;background:var(--panel);color:var(--text);padding:0 12px;min-width:0}.tabs{display:flex;gap:6px;overflow-x:auto}.tab,.more{border:1px solid var(--line);border-radius:9px;background:var(--panel);color:var(--text);padding:10px 12px;font-weight:700;white-space:nowrap}.tab[aria-pressed="true"]{border-color:var(--accent);box-shadow:inset 0 -2px var(--accent)}.status{color:var(--muted);font-size:11px;margin:8px 0}.section{padding:14px 0 24px}.section[hidden],.streamingFilters[hidden]{display:none!important}.sectionHead{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:10px}.section h2{font-size:20px;font-weight:800;margin:0}.sectionCount{font-size:12px;color:var(--muted)}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:stretch;gap:9px;padding-bottom:10px}.card{display:flex;flex-direction:column;min-width:0;overflow:hidden;border:1px solid var(--line);border-radius:13px;background:var(--panel);color:inherit;text-decoration:none}.poster{aspect-ratio:2/3;background:linear-gradient(145deg,#30343d,#17191f);display:grid;place-items:center;overflow:hidden;color:#777;text-align:center;padding:8px}.poster img{width:100%;height:100%;object-fit:cover;display:block}.body{padding:8px;flex:1}.title{font-weight:750;line-height:1.35;font-size:12px;min-height:2.7em;overflow-wrap:anywhere}.meta{display:flex;gap:4px 7px;flex-wrap:wrap;margin-top:7px;color:var(--muted);font-size:10px;line-height:1.35}.services{color:var(--muted);font-size:10px;line-height:1.35;margin-top:6px}.checked{color:var(--muted);font-size:10px;margin-top:5px}.cardMain{display:block;min-width:0;color:inherit;text-decoration:none}.sourceLink{display:block;padding:0 8px 8px;color:var(--muted);font-size:10px;line-height:1.4;text-decoration:underline;text-underline-offset:2px}.cinelva-review-slot{margin-top:auto;min-width:0}.empty{grid-column:1/-1;background:var(--panel);padding:28px;text-align:center;border-radius:12px;color:var(--muted)}.footer{padding:18px 0 42px;color:var(--muted);font-size:11px;line-height:1.6}
@media(max-width:760px){.gTop .wrap{padding:0 12px}.gNav{height:58px;gap:8px}.gBrandImage{width:29px;height:29px}.gBrandWord{font-size:18px}.gSearchForm{width:auto;flex:1;min-width:0;height:34px}.gSearch{font-size:12px;padding-left:10px}.gSearchBtn{width:32px}.gMenuBtn{width:36px}.wrap{padding:0 12px}.hero{padding-top:20px}.controls{grid-template-columns:1fr}.tabs{padding-bottom:2px}.tab{flex:1}.section h2{font-size:18px}.grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.body{padding:6px}.title{font-size:11px}.notice{font-size:10px}}
@media(max-width:370px){.gBrandImage{width:26px;height:26px}.gBrandWord{font-size:16px}.grid{gap:6px}.services,.checked{font-size:9px}}
</style>
</head>
<body>
<header class="gTop"><div class="wrap gNav"><a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><form class="gSearchForm" action="search.html" method="get"><input class="gSearch" name="search" type="search" placeholder="作品を検索" autocomplete="off" aria-label="作品を検索"><button class="gSearchBtn" type="submit" aria-label="検索">⌕</button></form><button class="gMenuBtn" id="gMenuBtn" aria-label="メニュー"><span class="gMenuLines" aria-hidden="true"></span></button></div></header><div class="gDrawerMask" id="gDrawerMask"></div><aside class="gDrawer" id="gDrawer"><div class="gDrawerHead"><a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><button class="gDrawerClose" id="gDrawerClose" aria-label="閉じる">×</button></div><a href="index.html">カレンダー</a><a href="discover.html">映画を探す</a><a href="streaming.html" aria-current="page">配信作品</a><a href="rankings.html">ランキング</a><a href="theaters.html">映画館を探す</a><a href="experience.html">上映方式</a><a href="my-cinelva/">My Cinelva</a><a href="my-best10.html">My Best 10</a><a href="feedback.html">ご意見・ご要望</a></aside>
<main class="wrap">
<section class="hero"><div class="eyebrow">NOW SHOWING · NOW STREAMING</div><h1>劇場公開中・配信中</h1></section>
<p class="notice" id="dataNote" role="note">作品情報を読み込み中です。</p>
<section aria-label="作品の検索と絞り込み"><div class="viewTabs" role="tablist" aria-label="作品の種類"><button class="viewTab" id="theatricalTab" role="tab" aria-controls="theatricalPanel" aria-selected="false" aria-pressed="false">劇場</button><button class="viewTab" id="streamingTab" role="tab" aria-controls="streamingPanel" aria-selected="true" aria-pressed="true">配信</button></div><div class="controls"><input id="query" class="search" type="search" placeholder="作品名で検索" aria-label="作品名で検索"><select id="service" class="select streamingFilters" aria-label="配信サービス"><option value="">すべてのサービス</option></select><div class="tabs streamingFilters" role="group" aria-label="配信形態"><button class="tab" data-kind="flatrate" aria-pressed="true">見放題</button><button class="tab" data-kind="free_ads" aria-pressed="false">無料・広告つき</button><button class="tab" data-kind="rent" aria-pressed="false">レンタル</button><button class="tab" data-kind="buy" aria-pressed="false">購入</button></div></div>
<section class="section" id="theatricalPanel" role="tabpanel" aria-labelledby="theatricalTab" hidden><div class="sectionHead"><h2 id="theatricalHeading">劇場公開中</h2><span class="sectionCount" id="theatricalCount"></span></div><div id="theatricalStatus" class="status" role="status" aria-live="polite">読み込み中…</div><div id="theatricalGrid" class="grid" aria-label="劇場公開中の映画"></div><button id="theatricalMore" class="more" type="button" hidden>さらに表示</button></section>
<section class="section" id="streamingPanel" role="tabpanel" aria-labelledby="streamingTab"><div class="sectionHead"><h2 id="streamingHeading">配信中</h2><span class="sectionCount" id="streamingCount"></span></div><div id="streamingStatus" class="status" role="status" aria-live="polite">読み込み中…</div><div id="streamingGrid" class="grid" aria-label="配信中の映画"></div><button id="streamingMore" class="more" type="button" hidden>さらに表示</button></section></section>
<footer class="footer">配信状況は直近の確認結果です。<a href="credits.html#data-status">情報源と更新状況</a></footer></main>
<script src="js/cinelva-library-records.js?v=20261018-safe-film-edits"></script>
<script src="js/cinelva-quick-rate.js?v=20261031-mobile-feedback"></script>
<script>
(()=>{
"use strict";
const TARGETS=["Netflix","Prime Video","U-NEXT","Disney+","ABEMA","WOWOW","Hulu","FOD","Apple TV+","Lemino","DMM TV","TELASA"];
const aliases={
 "Netflix":n=>/^Netflix/i.test(n),
 "Prime Video":n=>/^(Prime Video|Amazon Prime Video with Ads|Amazon Video)$/i.test(n),
 "U-NEXT":n=>/U-Next/i.test(n),
 "Disney+":n=>/Disney\+/i.test(n),
 "ABEMA":n=>/^ABEMA$/i.test(n),
 "WOWOW":n=>/WOWOW/i.test(n),
 "Hulu":n=>/^Hulu$/i.test(n),
 "FOD":n=>/^FOD$/i.test(n),
 "Apple TV+":n=>/^Apple TV\+$/i.test(n),
 "Lemino":n=>/^Lemino$/i.test(n),
 "DMM TV":n=>/^DMM TV$/i.test(n),
 "TELASA":n=>/^TELASA$/i.test(n)
};
const $=id=>document.getElementById(id);
let all=[],theatrical=[],kind="flatrate",shown={theatrical:0,streaming:0};const PAGE=60;
const clean=s=>String(s||"").normalize("NFKC").toLocaleLowerCase("ja").trim();
const providerNames=m=>kind==="free_ads"?[...(m?.free||[]),...(m?.ads||[])]:Array.isArray(m?.[kind])?m[kind]:kind==="flatrate"?(m?.services||[]):[];
const matchesTarget=(name,target)=>aliases[target](name);
const findTarget=name=>TARGETS.find(target=>matchesTarget(name,target));
function posterFor(m,entry){
 const helper=window.CinelvaMovieIdentity;
 let url=helper?.posterFor?.(m)||m.poster||m.poster_url||entry?.poster||null;
 if(!url&&m.poster_path)url="https://image.tmdb.org/t/p/w342"+m.poster_path;
 if(!url&&entry?.poster_path)url="https://image.tmdb.org/t/p/w342"+entry.poster_path;
 return typeof url==="string"&&url.trim()?url:null;
}
function metaDate(movie, theatricalEntry){
 const raw=movie.jp_release_date||movie.release_date||theatricalEntry?.date||"";
 if(/^\d{4}-\d{2}-\d{2}$/.test(raw)){const d=new Date(raw+"T00:00:00Z");return "日本公開日 "+d.getUTCFullYear()+"年"+(d.getUTCMonth()+1)+"月"+d.getUTCDate()+"日"}
 return "日本公開日未確認";
}
function verifiedAvailabilitySource(row,section){
 if(section!=="streaming"||!row?.entry?.source_url)return "";
 try{
  const url=new URL(row.entry.source_url),match=url.pathname.match(new RegExp("^/movie/(\\d+)(?:-[^/]*)?/watch/?$","i"));
  if(url.protocol!=="https:"||url.hostname!=="www.themoviedb.org"||!match||match[1]!==String(row.id))return "";
  const title=row.entry.title||row.movie?.title||"作品";
  return '<a class="sourceLink" href="'+escapeHtml(url.href)+'" target="_blank" rel="noopener noreferrer" aria-label="'+escapeHtml(title+'の配信情報の確認元（TMDB）')+'">確認元: TMDB</a>';
 }catch{return ""}
}
function cardHtml(row,section){
 const m=row.movie||{},title=row.entry?.title||m.title||m.name||"タイトル未確認",id=row.id;
 const providers=section==="streaming"?[...new Set(providerNames(row.entry).map(findTarget).filter(Boolean))]:[];
 const img=posterFor(m,row.entry);
 const runtime=Number(m.runtime)>0?Number(m.runtime)+"分":"上映時間未確認";
 const date=metaDate(m,section==="theatrical"?row.entry:null);
 const extra=section==="streaming"?'<div class="services">'+escapeHtml(providers.join("・")||providerNames(row.entry).join("・"))+'</div><div class="checked">'+(row.entry.checked_at?new Date(row.entry.checked_at).toLocaleDateString("ja-JP",{month:"numeric",day:"numeric"})+"確認":"確認日不明")+'</div>':'';
 const movie={...m,id:Number(id),tmdbId:String(id),title};
 return '<article class="card" data-movie-id="'+escapeHtml(id)+'"><a class="cardMain" href="search.html?'+new URLSearchParams({id,search:title}).toString()+'" aria-label="'+escapeHtml(title)+'の作品詳細"><div class="poster" data-popular-id="'+escapeHtml(id)+'" data-fallback="ポスター未確認">'+(img?'<img loading="lazy" decoding="async" src="'+img.replaceAll('"',"&quot;")+'" alt="'+escapeHtml(title)+'のポスター">':'ポスター未確認')+'</div><div class="body"><div class="title">'+escapeHtml(title)+'</div><div class="meta"><span>'+escapeHtml(runtime)+'</span><span>'+escapeHtml(date)+'</span></div>'+extra+'</div></a>'+verifiedAvailabilitySource(row,section)+'<div class="cinelva-review-slot" data-review-id="'+escapeHtml(id)+'"></div></article>';
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function filtered(section){
 const q=clean($("query").value),service=$("service").value;
 if(section==="theatrical")return theatrical.filter(row=>!q||clean(row.movie.title).includes(q)).sort((a,b)=>(Number(b.movie.popularity||0)-Number(a.movie.popularity||0))||a.movie.title.localeCompare(b.movie.title,"ja"));
 return all.filter(row=>{const names=providerNames(row.entry),targets=names.map(findTarget).filter(Boolean);return names.length>0&&(!q||clean(row.entry.title||row.movie?.title).includes(q))&&(!service||targets.includes(service));}).sort((a,b)=>(Number(b.movie?.popularity||0)-Number(a.movie?.popularity||0))||(a.entry.title||"").localeCompare(b.entry.title||"","ja"));
}
function mountCards(grid,rows,section){for(const slot of grid.querySelectorAll("[data-review-id]")){const row=rows.find(item=>String(item.id)===slot.dataset.reviewId);if(row)window.CinelvaQuickRate?.mountInline(slot,{...row.movie,id:Number(row.id),tmdbId:String(row.id),title:row.movie.title||row.entry?.title});}for(const card of grid.querySelectorAll(".card[data-movie-id]")){const row=rows.find(item=>String(item.id)===card.dataset.movieId);const image=card.querySelector(".poster img");if(row&&image)window.CinelvaMovieIdentity?.hydratePoster(image,{...row.movie,id:Number(row.id),tmdbId:String(row.id),title:row.movie.title||row.entry?.title,poster:image.getAttribute("src")});}}
function render(section,reset=true){
 const isTheatrical=section==="theatrical",list=filtered(section),grid=$(isTheatrical?"theatricalGrid":"streamingGrid"),count=$(isTheatrical?"theatricalCount":"streamingCount"),status=$(isTheatrical?"theatricalStatus":"streamingStatus"),more=$(isTheatrical?"theatricalMore":"streamingMore");
 if(reset)shown[section]=0;const visible=list.slice(0,shown[section]+PAGE);shown[section]=visible.length;
 grid.innerHTML=visible.map(row=>cardHtml(row,section)).join("")||'<div class="empty">'+(isTheatrical?"現在表示できる劇場公開作品はありません。":"条件に合う作品はありません。")+'</div>';
 mountCards(grid,visible,section);count.textContent=list.length.toLocaleString("ja-JP")+"作品";
 if(isTheatrical)status.textContent=theatricalGenerated?"更新 "+new Date(theatricalGenerated).toLocaleDateString("ja-JP"):"";
 else{const coverage=TARGETS.map(target=>{const n=list.filter(row=>providerNames(row.entry).some(name=>findTarget(name)===target)).length;return n?target+" "+n:null;}).filter(Boolean).join("・");status.textContent=list.length.toLocaleString("ja-JP")+"作品 · "+({flatrate:"見放題",free_ads:"無料・広告つき",rent:"レンタル",buy:"購入"}[kind])+" · "+(coverage||"該当なし");}
 more.hidden=shown[section]>=list.length;more.textContent="さらに表示 ("+shown[section].toLocaleString("ja-JP")+" / "+list.length.toLocaleString("ja-JP")+")";
}
let theatricalGenerated="";
async function load(){
 const note=$("dataNote");
 try{
  const [avRes,movieRes,playingRes,theatricalRes]=await Promise.all([fetch("data/availability.json"),fetch("data/movies.json"),fetch("data/now_playing.json"),fetch("data/theatrical.json")]);
  if(!avRes.ok||!movieRes.ok||!playingRes.ok||!theatricalRes.ok)throw Error("data");
  const [av,moviesJson,playing,theatricalJson]=await Promise.all([avRes.json(),movieRes.json(),playingRes.json(),theatricalRes.json()]);
  const movies=Array.isArray(moviesJson)?moviesJson:(moviesJson.movies||[]),byId=new Map(movies.map(m=>[String(m.tmdbId||m.tmdb_id||m.id||""),m]));
  const jpRelease=new Map((theatricalJson.movies||[]).filter(item=>item.event==="theatrical"&&/^\d{4}-\d{2}-\d{2}$/.test(item.date||"")).map(item=>[String(item.tmdbId||item.tmdb_id||item.id||""),item.date]));
  theatricalGenerated=playing.generated_at||"";const playingAge=Date.now()-Date.parse(theatricalGenerated);
  theatrical=playing.complete===true&&playing.region==="JP"&&Number.isFinite(playingAge)&&playingAge>=0&&playingAge<=3*86400000?(playing.movies||[]).map(item=>{const id=String(item.tmdbId||item.id||"");const source=byId.get(id)||{};return{id,movie:{...source,...item,id:Number(id),tmdbId:id,title:item.title||source.title||"タイトル未確認",jp_release_date:jpRelease.get(id)||""}}}).filter(row=>/^\d+$/.test(row.id)):[];
  for(const [id,movie] of byId){if(jpRelease.has(id))movie.jp_release_date=jpRelease.get(id);}
  all=Object.entries(av.movies||{}).map(([id,entry])=>({id,entry,movie:byId.get(id)||{id:Number(id),tmdbId:id,title:entry.title}})).filter(row=>{const checked=Date.parse(row.entry.checked_at||"");const age=Date.now()-checked;const providers=[...(row.entry.flatrate||row.entry.services||[]),...(row.entry.free||[]),...(row.entry.ads||[]),...(row.entry.rent||[]),...(row.entry.buy||[])];return Number.isFinite(checked)&&age>=0&&age<=7*86400000&&providers.length>0;});
  const services=new Set(all.flatMap(row=>[...(row.entry.flatrate||row.entry.services||[]),...(row.entry.free||[]),...(row.entry.ads||[]),...(row.entry.rent||[]),...(row.entry.buy||[])].map(findTarget).filter(Boolean)));
  $("service").innerHTML='<option value="">すべてのサービス</option>'+TARGETS.map(s=>'<option value="'+s+'">'+s+(services.has(s)?"":"（直近データなし）")+'</option>').join("");
  note.textContent="劇場 "+theatrical.length+"作品 · 配信 "+all.length+"作品 · 更新 "+new Date(av.generated_at).toLocaleDateString("ja-JP");
  render("theatrical");render("streaming");
 }catch{
  note.textContent="作品情報を読み込めませんでした。時間をおいて再度お試しください。";
  $("theatricalStatus").textContent="データ取得に失敗しました。";$("streamingStatus").textContent="データ取得に失敗しました。";$("theatricalGrid").innerHTML="";$("streamingGrid").innerHTML="";
 }
}
$("query").addEventListener("input",()=>{render("theatrical");render("streaming");});
$("service").addEventListener("change",()=>render("streaming"));
function setView(view){const theater=view==="theatrical";$("theatricalPanel").hidden=!theater;$("streamingPanel").hidden=theater;document.querySelectorAll(".streamingFilters").forEach(el=>el.hidden=theater);[["theatricalTab",theater],["streamingTab",!theater]].forEach(([id,active])=>{const b=$(id);b.setAttribute("aria-selected",String(active));b.setAttribute("aria-pressed",String(active));});}
$("theatricalTab").addEventListener("click",()=>setView("theatrical"));$("streamingTab").addEventListener("click",()=>setView("streaming"));
document.querySelectorAll("[data-kind]").forEach(button=>button.addEventListener("click",()=>{
 kind=button.dataset.kind;document.querySelectorAll("[data-kind]").forEach(b=>b.setAttribute("aria-pressed",String(b===button)));render("streaming");
}));
$("theatricalMore").addEventListener("click",()=>render("theatrical",false));
$("streamingMore").addEventListener("click",()=>render("streaming",false));
load();
})();
</script>
<script>(()=>{const b=document.getElementById("gMenuBtn"),d=document.getElementById("gDrawer"),m=document.getElementById("gDrawerMask"),x=document.getElementById("gDrawerClose");if(!b||!d||!m)return;const open=()=>{d.classList.add("show");m.classList.add("show")},close=()=>{d.classList.remove("show");m.classList.remove("show")};b.addEventListener("click",open);m.addEventListener("click",close);x&&x.addEventListener("click",close)})();</script>
</body>
</html>
````

### `tests/cinelva-performance.test.cjs`

````text
const test=require('node:test'),assert=require('node:assert/strict');
const helper=import('./product/helpers/performance-budget.mjs');
test('rAF cadence diagnostic cannot populate the requested rendered scroll FPS',()=>{
 const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'cinelva-requested-performance-browser.cjs'),'utf8');
 assert.doesNotMatch(source,/row\.values\.scroll_fps\s*=/,'rAF callbacks alone do not prove rendered scroll FPS');
});
test('requested targets assess each operation at its exact boundary',async()=>{
 const {assessRequestedPerformance}=await helper;
 const values={initial_ms:2000,tab_ms:300,cached_ms:200,review_ms:200,search_ms:1000,scroll_fps:60};
 assert.equal(typeof assessRequestedPerformance,'function');
 const result=assessRequestedPerformance(values);
 assert.ok(Object.values(result).every(row=>row.status==='pass'));
 for(const key of Object.keys(values)){
  const slow={...values,[key]:values[key]+(key==='scroll_fps'?-0.01:0.01)};
  assert.equal(assessRequestedPerformance(slow)[key].status,'fail',key);
 }
});
test('requested targets never pass absent or invalid measurements',async()=>{
 const {assessRequestedPerformance}=await helper;
 assert.equal(typeof assessRequestedPerformance,'function');
 for(const key of ['initial_ms','tab_ms','cached_ms','review_ms','search_ms','scroll_fps']){
  assert.equal(assessRequestedPerformance({})[key].status,'unmeasured');
  for(const value of [null,undefined,NaN,Infinity,-1,'0']){
   assert.notEqual(assessRequestedPerformance({[key]:value})[key].status,'pass',key+' '+value);
  }
 }
});
test('large static JSON uses conditional browser revalidation instead of bypassing its cache',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const routes=['index.html','discover.html','streaming.html','rankings.html','theaters.html'];
 const source=routes.map(file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')).join('\n');
 for(const asset of ['availability.json','movies.json','tv.json','theater_schedules.json']){
  assert.doesNotMatch(source,new RegExp(`fetch\\([\\"']data/${asset}\\?[^)]*Date\\.now`),`${asset} must not use a unique cache-busting URL`);
  assert.doesNotMatch(source,new RegExp(`fetch\\([\\"']data/${asset}[\\"'],\\s*\\{\\s*cache:\\s*[\\"']no-store`),`${asset} must allow HTTP ETag revalidation`);
 }
 // Backend routing can be changed independently and therefore stays uncached.
 assert.match(source,/data\/backend\.json\?/);
 assert.match(source,/cache:\s*["']no-store["']/);
});
test('CLS measures the largest session rather than summing separate bursts',async()=>{
 const {layoutShiftScore}=await helper;
 assert.equal(layoutShiftScore([{startTime:0,value:.06},{startTime:500,value:.07},{startTime:2000,value:.1}]),.13);
});
test('CLS ignores recent input and resets a continuous session at five seconds',async()=>{
 const {layoutShiftScore}=await helper;
 const rows=Array.from({length:7},(_,i)=>({startTime:i*900,value:.01}));rows.push({startTime:6000,value:1,hadRecentInput:true});
 assert.ok(Math.abs(layoutShiftScore(rows)-.06)<1e-9);
});
test('unavailable measurements and slow active interactions cannot pass the performance gate',async()=>{
 const {performanceBudgetPass}=await helper;
 const good={supported:true,cls:.1,ready_ms:4999,interaction_ms:999};
 assert.equal(performanceBudgetPass(good),true);
 for(const change of [{supported:false},{cls:.1001},{ready_ms:5001},{interaction_ms:1001}])assert.equal(performanceBudgetPass({...good,...change}),false);
});
````

### `theaters.html`

````text
<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>映画館を探す | Cinelva</title>
<script src="js/theme.js?v=20261023-frame-2"></script>
<style>
:root{--bg:#090909;--panel:#111;--panel2:#181818;--text:#f2f2f2;--muted:#929292;--line:#292929;--accent:#ef3f3f}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Yu Gothic",sans-serif}.wrap{max-width:1080px;margin:auto;padding:0 18px}a{color:inherit;text-decoration:none}
.top{height:58px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line);position:sticky;top:0;background:#090909f2;backdrop-filter:blur(12px);z-index:20}.brandLogo{display:block;width:auto;height:34px;object-fit:contain}.topnav{display:flex;gap:16px;font-size:12px;color:#bbb}.topnav a.active{color:#fff}
.hero{padding:30px 0 18px}.hero h1{font-size:30px;margin:0 0 8px}.hero p,.small{color:var(--muted);font-size:13px;line-height:1.65}.section{padding:14px 0 30px}.sectionHead{display:flex;justify-content:space-between;gap:12px;align-items:end;margin-bottom:12px}.sectionHead h2{margin:0;font-size:18px}.sectionHead span{font-size:11px;color:var(--muted)}
.pickerLabel{font-size:10px;color:#777;letter-spacing:.08em;margin-bottom:7px}.chips{display:flex;gap:7px;overflow:auto;scrollbar-width:none;padding:0 0 12px}.chip{white-space:nowrap;border:1px solid var(--line);background:transparent;color:#bbb;padding:8px 10px;border-radius:4px;font:inherit;font-size:11px}.chip.active{background:#eee;color:#111;border-color:#eee}
.theaterHero{border-top:1px solid var(--line);padding:18px 0 10px}.theaterHero h2{font-size:25px;margin:0 0 5px}.theaterHero .area{font-size:12px;color:#999}.dateBar{display:flex;gap:6px;overflow:auto;padding:13px 0 12px}.dateBtn{border:1px solid #333;background:transparent;color:#bbb;padding:7px 10px;border-radius:4px;font-size:11px}.dateBtn.active{background:#fff;color:#111;border-color:#fff}
.filmList{border-top:1px solid var(--line)}.film{padding:13px 0;border-bottom:1px solid #242424}.filmTitle{font-size:14px;font-weight:750;line-height:1.45}.showings{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px}.showing{font-size:11px;border:1px solid #343434;padding:6px 7px;min-width:72px}.showing b{display:block;font-size:12px;color:#eee}.showing span{display:block;color:#777;font-size:9px;margin-top:2px}.official{display:inline-block;margin-top:14px;font-size:11px;text-decoration:underline;color:#ccc}

.verifiedNote{border-left:2px solid #666;padding:1px 0 1px 10px;margin:8px 0 18px;color:#888;font-size:11px;line-height:1.6}
details.directory{border-top:1px solid var(--line);margin-top:8px;padding-top:16px}details.directory summary{cursor:pointer;font-size:13px;font-weight:700}.search{display:flex;gap:8px;margin:14px 0 10px}.search input{flex:1;background:#111;border:1px solid var(--line);color:#fff;border-radius:4px;padding:12px;font:inherit}.meta{color:var(--muted);font-size:11px;margin:4px 0 15px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.card{border-top:1px solid var(--line);padding:12px 3px}.card h3{font-size:13px;margin:0 0 5px}.place{font-size:10px;color:#999;line-height:1.5}.btns{display:flex;gap:10px;flex-wrap:wrap;margin-top:6px}.btn{font-size:10px;text-decoration:underline;color:#aaa}.note{margin:18px 0 38px;color:var(--muted);font-size:11px;line-height:1.7}.empty{padding:26px 4px;color:var(--muted)}
@media(max-width:720px){.grid{grid-template-columns:1fr 1fr}.hero h1{font-size:25px}}
@media(max-width:520px){.grid{grid-template-columns:1fr}.topnav{gap:10px}.theaterHero h2{font-size:22px}}

button.active,.chip.active,.dateBtn.active,.modeTab.active{background:#f4f4f4!important;color:#111!important;border-color:#f4f4f4!important}
button.active *,.chip.active *,.dateBtn.active *,.modeTab.active *{color:#111!important}
.top .brandLogo{height:32px}
@media(max-width:600px){.brandLogo{height:29px}.top .brandLogo{height:28px}}


/* unified Cinemap header v2 */
.gTop{position:sticky;top:0;z-index:90;background:rgba(9,9,9,.97);backdrop-filter:blur(14px);border-bottom:1px solid #262626}
.gTop .wrap{max-width:1180px;margin:auto;padding:0 18px}
.gNav{height:62px;display:flex;align-items:center;gap:12px}
.gBrand{display:flex;align-items:center;flex:0 0 auto;text-decoration:none}

.gSearchForm{margin-left:auto;display:flex;align-items:center;width:min(360px,42vw);height:36px;border:1px solid #333;border-radius:18px;background:#111;overflow:hidden}
.gSearch{min-width:0;flex:1;height:100%;border:0;outline:0;background:transparent;color:#f2f2f2;padding:0 4px 0 13px;font:inherit;font-size:13px}
.gSearch::placeholder{color:#777}
.gSearchBtn{width:38px;height:100%;border:0;background:transparent;color:#aaa;font-size:19px;display:grid;place-items:center}
.gMenuBtn{flex:0 0 auto;width:40px;height:40px;border:0;background:transparent;color:#f2f2f2;display:grid;place-items:center;padding:0}
.gMenuLines,.gMenuLines:before,.gMenuLines:after{display:block;width:19px;height:1px;background:currentColor;content:""}
.gMenuLines{position:relative}.gMenuLines:before{position:absolute;top:-6px}.gMenuLines:after{position:absolute;top:6px}
.gDrawerMask{position:fixed;inset:0;background:#0009;z-index:98;display:none}.gDrawerMask.show{display:block}
.gDrawer{position:fixed;top:0;right:0;height:100dvh;width:min(320px,84vw);background:#111318;border-left:1px solid #292929;z-index:99;transform:translateX(100%);transition:.22s ease;padding:20px}
.gDrawer.show{transform:translateX(0)}
.gDrawerHead{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}
.gDrawerClose{width:38px;height:38px;border:0;border-radius:50%;background:#1b1d22;color:#f2f2f2;font-size:22px}
.gDrawer>a{display:block;color:#f2f2f2;text-decoration:none;font-size:17px;font-weight:750;padding:14px 4px;border-bottom:1px solid #292929}
@media(max-width:600px){
 .gTop .wrap{padding:0 12px}.gNav{height:58px;gap:8px}
 .gSearchForm{width:auto;flex:1;min-width:0;height:34px}.gSearch{font-size:12px;padding-left:10px}.gSearchBtn{width:32px}
 .gMenuBtn{width:36px}
}




.gLogo{display:block;height:31px;width:auto;max-width:180px;object-fit:contain}@media(max-width:600px){.gLogo{height:28px;max-width:150px}}
</style>
<link rel="icon" href="assets/cinelva_original_colors_transparent.png?v=20261023-clean" type="image/png">
<link rel="apple-touch-icon" href="assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#0a0c0f">

<style id="cinemap-brand-v1">
/* Cinemap brandTagline: premium editorial identity */
.brand{
  color:#f4efe5!important;
  font-family:Georgia,"Times New Roman","Yu Mincho","Hiragino Mincho ProN",serif!important;
  font-size:22px!important;
  font-weight:500!important;
  letter-spacing:-.035em!important;
  line-height:.92!important;
  display:inline-flex!important;
  flex-direction:column!important;
  align-items:flex-start!important;
  justify-content:center!important;
  text-decoration:none!important;
  white-space:nowrap!important;
  min-width:max-content;
}
.brand::after{
  content:"EXPLORE CINEMA";
  display:block;
  margin-top:6px;
  padding-left:1px;
  color:#cdbfa9;
  font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Yu Gothic",Meiryo,sans-serif;
  font-size:5.8px;
  font-weight:650;
  line-height:1;
  letter-spacing:.28em;
}
.brandA:after{display:none!important}
.brandTagline{font-family:inherit}
@media(max-width:430px){
  .brand{font-size:20px!important}
  .brand::after{font-size:5.2px;letter-spacing:.22em;margin-top:5px}
}
</style>

<style id="cinemap-brand-image-v3">
/* Approved B brand is a fixed artwork asset. CSS only controls placement/size. */
.gBrand{display:inline-flex!important;align-items:center!important;justify-content:flex-start!important;flex:0 0 auto;min-width:0;text-decoration:none!important;line-height:0}
.gBrandImage{display:block;width:132px;height:auto;max-width:none}
.gNav{height:58px!important;gap:8px!important}
@media(max-width:430px){
  .gNav{height:56px!important;gap:8px!important}
  .gBrandImage{width:132px}
  .gSearchForm{height:33px!important}
}
@media(max-width:370px){.gBrandImage{width:118px}}
</style>

<style id="cinemap-theater-equipment-v1">
.theaterTools{margin:14px 0 18px;border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:14px 0}
.theaterToolsTitle{font-size:11px;font-weight:800;color:#aaa;margin-bottom:8px}
.formatFilters{display:flex;gap:7px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px;-webkit-overflow-scrolling:touch}.formatFilters::-webkit-scrollbar{display:none}
.formatFilter{flex:0 0 auto;white-space:nowrap;border:1px solid #383838;background:#121212;color:#ccc;border-radius:999px;padding:8px 11px;font-size:11px}
.formatFilter.active{background:#eee;color:#111;border-color:#eee}
.theaterFormats{display:flex;gap:5px;flex-wrap:wrap;margin-top:9px}.formatTag{display:inline-flex;align-items:center;border:1px solid #4b4030;background:#1b1711;color:#ddc89b;border-radius:999px;padding:4px 7px;font-size:9px;font-weight:750}.formatTag.unknown{border-color:#333;background:#151515;color:#777}
.equipmentSummary{margin-top:9px;padding-top:8px;border-top:1px solid #232323;color:#a2a2a2;font-size:10px;line-height:1.55}.equipmentSummary b{display:block;color:#ddd;font-size:10px;margin-bottom:3px}.equipmentSummary a{color:#cdbb91;text-decoration:underline;text-underline-offset:2px}
.card{min-width:0}.card h3{line-height:1.45}.grid{align-items:start}
@media(max-width:520px){.grid{grid-template-columns:1fr!important}.card{padding:14px 3px}.formatFilters{margin-right:-18px;padding-right:18px}}
</style>



<style id="cinemap-theater-prefecture-v1">
.prefectureFilterRow{display:flex;align-items:center;gap:10px;margin-top:12px}.prefectureFilterRow label{flex:0 0 auto;color:#aaa;font-size:11px;font-weight:800}.prefectureFilterRow select{min-width:190px;max-width:100%;background:#121212;color:#eee;border:1px solid #383838;border-radius:6px;padding:9px 34px 9px 11px;font:inherit;font-size:12px}.prefectureFilterRow select:focus{outline:1px solid #777;outline-offset:1px}@media(max-width:520px){.prefectureFilterRow{display:block}.prefectureFilterRow label{display:block;margin-bottom:7px}.prefectureFilterRow select{width:100%;min-width:0;font-size:16px}}
</style>


<style id="cinelva-theater-light-contrast-fix">
html[data-theme="light"] .theaterTable{color:#242521!important}
html[data-theme="light"] .theaterTable th{background:#e8e3d9!important;color:#31312e!important}
html[data-theme="light"] .theaterTable td{background:#fffefa!important;color:#31312e!important}
html[data-theme="light"] .theaterTable .theaterName{color:#22231f!important}
html[data-theme="light"] .theaterTable .areaCell,html[data-theme="light"] .theaterTable .equipmentCell{color:#4a4c46!important}
html[data-theme="light"] .theaterTable .unknownCell{color:#555a54!important}
html[data-theme="light"] .theaterTable .verifiedCell{color:#79561e!important}
html[data-theme="light"] .theaterTable .tableLinks a,html[data-theme="light"] .theaterTable .equipmentSource{color:#4e3a1b!important}
.theaterTable .tableLinks .showtimeLink{cursor:pointer;min-height:40px;padding:7px 10px;border:1px solid #948061;border-radius:7px;background:#2d2418;color:#f8e7c2;font:700 12px system-ui}
html[data-theme="light"] .theaterTable .tableLinks .showtimeLink{background:#f0e8d9!important;color:#382e1b!important;border-color:#998560!important}
</style>
<style id="cinelva-theater-light-contrast-late">
html[data-theme="light"] .theaterTable{color:#242521!important}
html[data-theme="light"] .theaterTable th,html[data-theme="light"] .theaterTable th:first-child{background:#e8e3d9!important;color:#31312e!important}
html[data-theme="light"] .theaterTable td,html[data-theme="light"] .theaterTable td:first-child{background:#fffefa!important;color:#31312e!important}
html[data-theme="light"] .theaterTable .theaterName{color:#22231f!important}
html[data-theme="light"] .theaterTable .areaCell,html[data-theme="light"] .theaterTable .equipmentCell{color:#4a4c46!important}
html[data-theme="light"] .theaterTable .unknownCell{color:#555a54!important}
html[data-theme="light"] .theaterTable .verifiedCell{color:#79561e!important}
html[data-theme="light"] .theaterTable .tableLinks a,html[data-theme="light"] .theaterTable .equipmentSource{color:#4e3a1b!important}
</style>
<style id="cinemap-theater-table-v1">
html,body{overflow-x:hidden}
.theaterTableWrap{width:100%;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;border-top:1px solid var(--line);border-bottom:1px solid var(--line);scrollbar-width:thin}
.theaterTable{width:100%;min-width:860px;border-collapse:collapse;table-layout:auto;font-size:11px}
.theaterTable th,.theaterTable td{padding:11px 10px;border-bottom:1px solid #252525;text-align:left;vertical-align:top;white-space:nowrap}
.theaterTable th{position:sticky;top:0;background:#101010;color:#8f8f8f;font-size:9px;letter-spacing:.05em;font-weight:750;z-index:2}
.theaterTable th:first-child,.theaterTable td:first-child{position:sticky;left:0;z-index:1;background:#090909;min-width:190px;max-width:230px;white-space:normal}
.theaterTable th:first-child{z-index:3;background:#101010}
.theaterTable .theaterName{font-size:12px;font-weight:800;color:#eee;line-height:1.45}
.theaterTable .areaCell{color:#aaa;white-space:normal;min-width:110px;max-width:180px;line-height:1.45}
.theaterTable .verifiedCell{color:#ddc89b;font-weight:700}.theaterTable .unknownCell{color:#666}
.theaterTable .equipmentCell{min-width:190px;max-width:300px;white-space:normal;color:#aaa;line-height:1.5}
.theaterTable .tableLinks{display:flex;gap:9px;flex-wrap:wrap;min-width:130px}.theaterTable .tableLinks a{color:#bbb;text-decoration:underline;text-underline-offset:2px}
.theaterTable .equipmentSource{display:inline-block;margin-top:4px;color:#cdbb91;text-decoration:underline;text-underline-offset:2px}
.tableHint{display:none;color:#777;font-size:9px;margin:-7px 0 10px}
@media(max-width:600px){.tableHint{display:block}.theaterTable{min-width:780px}.theaterTable th,.theaterTable td{padding:10px 8px}.theaterTable th:first-child,.theaterTable td:first-child{min-width:168px;max-width:190px}}
</style>

<style id="cinelva-wordmark">
.gBrand{gap:5px!important;line-height:1!important}
.gBrandImage{width:33px!important;height:33px!important;object-fit:contain!important;flex:none}
.gBrandWord{color:#f2dfbb;font:600 21px/1 Georgia,"Times New Roman",serif;letter-spacing:-.045em;white-space:nowrap}
@media(max-width:370px){.gBrandImage{width:29px!important;height:29px!important}.gBrandWord{font-size:18px}}
</style><link rel="stylesheet" href="assets/theme.css?v=20261031-mobile-feedback">
<meta property="og:image" content="https://cinelva.app/assets/cinelva_original_colors_transparent.png?v=20261023-clean">
<style id="cinelva-movie-row-alignment">
/* CINELVA shared movie-row alignment: equal columns, card heights and actions. */
.presetShelfGrid,#grid.grid,#grid.rankGrid,.rankGrid,.awardGrid{grid-template-columns:repeat(3,minmax(0,1fr))!important;align-items:stretch!important;grid-auto-flow:row!important;gap:9px!important}
.presetShelfGrid>.cinelva-discover-review-wrap,#grid>.cinelva-discover-review-wrap,#grid>.cinelva-rate-wrap,.rankGrid>.rankReviewWrap,.awardGrid>.awardCard{min-width:0!important;align-self:stretch!important;display:flex!important;flex-direction:column!important;height:100%!important}
.cinelva-discover-review-wrap>.presetCard,.cinelva-discover-review-wrap>.card,.cinelva-rate-wrap>.card,.rankReviewWrap>.rankCard{flex:1 1 auto!important;width:100%!important;min-width:0!important;max-width:none!important}
.presetShelfGrid .presetCardPoster,.cinelva-discover-review-wrap .poster,#grid .cinelva-rate-wrap .poster,.rankGrid .rankCard img,.awardGrid .awardPoster{width:100%!important;aspect-ratio:2/3!important;object-fit:cover!important;overflow:hidden!important}
.presetShelfGrid img,.cinelva-discover-review-wrap .poster img,#grid .cinelva-rate-wrap .poster img{display:block;width:100%;height:100%;object-fit:cover}
.cinelva-discover-review,.rankReviewWrap>[data-rank-review],.awardCard [data-rank-review]{margin-top:auto!important;width:100%!important;min-width:0!important;flex:0 0 auto!important}
.cinelva-rating-controls.cinelva-rating-controls-no-gauge{box-sizing:border-box!important;width:100%!important;min-width:0!important;margin:0!important}
</style><link rel="stylesheet" href="assets/cinema-discounts.css?v=20261030-calendar-top3">
</head>
<body>


<header class="gTop"><div class="wrap gNav">
 <a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a>
 <form class="gSearchForm" action="search.html" method="get">
  <input class="gSearch" name="search" type="search" placeholder="作品・映画館を検索" autocomplete="off" aria-label="作品・映画館を検索">
  <button class="gSearchBtn" type="submit" aria-label="検索">⌕</button>
 </form>
 <button class="gMenuBtn" id="gMenuBtn" aria-label="メニュー"><span class="gMenuLines" aria-hidden="true"></span></button>
</div></header>
<div class="gDrawerMask" id="gDrawerMask"></div>
<aside class="gDrawer" id="gDrawer">
 <div class="gDrawerHead"><a class="gBrand" href="index.html" aria-label="Cinelva"><img class="gBrandImage" src="assets/cinelva_original_colors_transparent.png?v=20261023-clean" alt=""><span class="gBrandWord">Cinelva</span></a><button class="gDrawerClose" id="gDrawerClose" aria-label="閉じる">×</button></div>
 <a href="index.html">カレンダー</a>
 <a href="discover.html">映画を探す</a>
 <a href="rankings.html">ランキング</a>
 <a href="theaters.html">映画館を探す</a>
 <a href="experience.html">上映方式</a>
 <a href="my-cinelva/">My Cinelva</a> <a href="my-best10.html">My Best 10</a>
 <a href="feedback.html">ご意見・ご要望</a>
</aside>
<main class="wrap">
<section class="hero"><h1>映画館を探す</h1><a class="experienceCta" href="experience.html"><span>IMAX・Dolby・4DX</span><b>上映方式を比較</b><i>→</i></a></section>

<section id="discounts" aria-label="映画館の料金・割引比較"></section>
<section class="section">
 <div class="sectionHead"><h2 id="directory">映画館を検索</h2><span id="scheduleMeta">読み込み中…</span></div>
 <div class="search"><input id="q" placeholder="映画館名・住所・地域を入力"></div>

<div class="theaterTools" aria-label="上映方式で映画館を絞り込み">
 <div class="theaterToolsTitle">上映方式で絞り込む</div>
 <div class="formatFilters" id="formatFilters">
  <button class="formatFilter active" data-format-filter="">すべて</button>
  <button class="formatFilter" data-format-filter="IMAX">IMAX</button>
  <button class="formatFilter" data-format-filter="IMAXレーザー">IMAXレーザー</button>
  <button class="formatFilter" data-format-filter="Dolby Cinema">Dolby Cinema</button>
  <button class="formatFilter" data-format-filter="Dolby Atmos">Dolby Atmos</button>
  <button class="formatFilter" data-format-filter="4DX">4DX</button>
  <button class="formatFilter" data-format-filter="MX4D">MX4D</button>
  <button class="formatFilter" data-format-filter="ScreenX">ScreenX</button>
 </div>
 <div class="prefectureFilterRow"><label for="prefectureFilter">都道府県で絞り込む</label><select id="prefectureFilter" aria-label="都道府県で映画館を絞り込む"><option value="">すべての都道府県</option><option value="北海道">北海道</option><option value="青森県">青森県</option><option value="岩手県">岩手県</option><option value="宮城県">宮城県</option><option value="秋田県">秋田県</option><option value="山形県">山形県</option><option value="福島県">福島県</option><option value="茨城県">茨城県</option><option value="栃木県">栃木県</option><option value="群馬県">群馬県</option><option value="埼玉県">埼玉県</option><option value="千葉県">千葉県</option><option value="東京都">東京都</option><option value="神奈川県">神奈川県</option><option value="新潟県">新潟県</option><option value="富山県">富山県</option><option value="石川県">石川県</option><option value="福井県">福井県</option><option value="山梨県">山梨県</option><option value="長野県">長野県</option><option value="岐阜県">岐阜県</option><option value="静岡県">静岡県</option><option value="愛知県">愛知県</option><option value="三重県">三重県</option><option value="滋賀県">滋賀県</option><option value="京都府">京都府</option><option value="大阪府">大阪府</option><option value="兵庫県">兵庫県</option><option value="奈良県">奈良県</option><option value="和歌山県">和歌山県</option><option value="鳥取県">鳥取県</option><option value="島根県">島根県</option><option value="岡山県">岡山県</option><option value="広島県">広島県</option><option value="山口県">山口県</option><option value="徳島県">徳島県</option><option value="香川県">香川県</option><option value="愛媛県">愛媛県</option><option value="高知県">高知県</option><option value="福岡県">福岡県</option><option value="佐賀県">佐賀県</option><option value="長崎県">長崎県</option><option value="熊本県">熊本県</option><option value="大分県">大分県</option><option value="宮崎県">宮崎県</option><option value="鹿児島県">鹿児島県</option><option value="沖縄県">沖縄県</option></select></div>
</div>

 <div class="meta" id="meta"></div>
 <div class="grid" id="grid"></div>
 <details class="schedulePanel" style="margin-top:28px"><summary style="cursor:pointer;font-size:16px;font-weight:800;padding:14px 0">上映時間を確認する</summary><div class="pickerLabel">映画館名を指定</div><div class="search"><input id="scheduleQ" placeholder="映画館名・地域を入力"></div><div class="chips" id="theaterChips"></div><div id="theaterDetail"></div></details>
</section>



<div class="note" id="theaterOperationNote">所在地データには過去の施設が含まれる場合があります。営業状況は未確認です。来館前に映画館の公式情報をご確認ください。</div>
<div class="note">上映時刻は24時間以内に確認できた映画館公式データのみ表示します。データが古い場合は時刻を隠して公式スケジュールへ案内します。鑑賞前にも公式情報を確認してください。<br><a href="credits.html">Credits / Data Sources</a></div>
</main>
<script src="js/cinelva-cinema-discounts.js?v=20261030-calendar-top3"></script>
<script src="js/cinelva-theater-quality.js?v=20261021"></script>
<script src="js/cinelva-theater-schedule.js?v=20261017"></script>
<script>
const $=s=>document.querySelector(s);
function normName(s){return String(s||'').normalize('NFKC').replace(/[\s　・･\.\-（）()]/g,'').toLowerCase()}
function matchesTheaterSearch(t,q){const n=normName(t.name),v=normName(q);return [n,n.replace(/シネマズ|シネマ/g,''),normName([t.name,t.prefecture,t.municipality,t.address].filter(Boolean).join(''))].some(x=>x.includes(v))}

let theaters=[],osmTheaters=[],officialCinemaTheaters=[],directoryCache=[],formatData={screens:[]},scheduleData={theaters:[],schedules:[]},selectedTheater="",selectedDate="",selectedFormat=param("format");
function esc(v){return String(v??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[m]))}
function mapsUrl(t){const q=[t.name,t.address,t.prefecture,t.municipality].filter(Boolean).join(" ");return "https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(q)}
function scheduleUrl(t){if(t.scheduleUrl)return t.scheduleUrl;if(t.website)return t.website;const q=[t.name,"上映スケジュール","公式"].filter(Boolean).join(" ");return "https://www.google.com/search?q="+encodeURIComponent(q)}
async function backend(){try{const r=await fetch("data/backend.json?"+Date.now(),{cache:"no-store"});if(!r.ok)return null;const c=await r.json();return c&&c.enabled&&c.base_url?String(c.base_url).replace(/\/$/,""):null}catch(e){return null}}
function param(name){return new URLSearchParams(location.search).get(name)||""}
function updateUrl(){const p=new URLSearchParams(location.search);if(selectedTheater)p.set("theater",selectedTheater);else p.delete("theater");if(selectedDate)p.set("date",selectedDate);else p.delete("date");history.replaceState(null,"",location.pathname+(p.toString()?"?"+p.toString():"")+location.hash)}
function renderTheaterChips(){
 const q=($("#scheduleQ")?.value||"").trim().toLowerCase();
 if(!q){$("#theaterChips").innerHTML='<span class="empty">映画館名や地域を入力すると候補が表示されます。</span>';return}
 const available=CinelvaTheaterSchedule.snapshot(scheduleData).rows;
 const all=CinelvaTheaterQuality.mergeOfficialDirectory(officialCinemaTheaters,[...theaters,...osmTheaters]);
 const scheduleNames=new Set(available.map(x=>normName(x.theater))),list=all.filter(t=>!window.isGenericChainOnly(t)&&matchesTheaterSearch(t,q)).slice(0,30);
 $("#theaterChips").innerHTML=list.length?list.map(t=>'<button class="chip '+(normName(t.name)===normName(selectedTheater)?'active':'')+'" data-theater="'+esc(t.name)+'">'+esc(t.name)+(scheduleNames.has(normName(t.name))?' <span style="opacity:.65">取得済み上映時間あり</span>':'')+'</button>').join(""):'<span class="empty">該当する映画館がありません。</span>';
 document.querySelectorAll("[data-theater]").forEach(b=>b.onclick=()=>{selectedTheater=b.dataset.theater;selectedDate="";renderTheaterChips();renderTheaterDetail();updateUrl()})
}
function renderTheaterDetail(){
 const snapshot=CinelvaTheaterSchedule.snapshot(scheduleData),defs=scheduleData.theaters||[],def=defs.find(t=>normName(t.name)===normName(selectedTheater)),rows=snapshot.rows.filter(x=>normName(x.theater)===normName(selectedTheater)).sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start));
 if(!snapshot.fresh||!rows.length){
  const t=CinelvaTheaterQuality.mergeOfficialDirectory(officialCinemaTheaters,[...theaters,...osmTheaters]).find(x=>normName(x.name)===normName(selectedTheater))||def;
  const reason=!snapshot.fresh
   ? '上映時刻の更新が24時間以内に確認できないため、取得済み時刻は表示していません。'
   : '本日以降の取得済み上映時刻はありません。上映状況は公式スケジュールで確認してください。';
  $("#theaterDetail").innerHTML=t
   ? '<div class="theaterHero"><h2>'+esc(t.name)+'</h2><div class="area">'+esc(t.area||[t.prefecture,t.municipality,t.address].filter(Boolean).join(" ")||"")+'</div></div><div class="verifiedNote">'+reason+'</div><a class="official" target="_blank" rel="noopener noreferrer" href="'+scheduleUrl(t)+'">公式の上映スケジュールを確認</a>'
   : '<div class="empty">映画館を選択してください。</div>';
  return;
 }
 if(!def){const t=CinelvaTheaterQuality.mergeOfficialDirectory(officialCinemaTheaters,[...theaters,...osmTheaters]).find(x=>x.name===selectedTheater);$("#theaterDetail").innerHTML=t?'<div class="theaterHero"><h2>'+esc(t.name)+'</h2><div class="area">'+esc([t.prefecture,t.municipality,t.address].filter(Boolean).join(" "))+'</div></div><div class="verifiedNote">Cinelva内に取得済み上映時刻はありません。公式スケジュールで確認できます。</div><a class="official" target="_blank" rel="noopener noreferrer" href="'+scheduleUrl(t)+'">公式の上映スケジュールを確認</a>':'<div class="empty">映画館を選択してください。</div>';return}
 const dates=[...new Set(rows.map(x=>x.date))].sort(),today=snapshot.today;
 if(!selectedDate||!dates.includes(selectedDate)){
   const requested=param("date");
   selectedDate=requested&&dates.includes(requested)?requested:(dates.find(d=>d>=today)||"")
 }
 const day=rows.filter(x=>x.date===selectedDate),byMovie=new Map();
 for(const x of day){if(!byMovie.has(x.title))byMovie.set(x.title,[]);byMovie.get(x.title).push(x)}
 const films=[...byMovie.entries()];
 const source=day.find(x=>x.source_url)?.source_url||rows.find(x=>x.source_url)?.source_url||"";
 $("#theaterDetail").innerHTML='<div class="theaterHero"><h2>'+esc(def.name)+'</h2><div class="area">'+esc(def.area||"")+'</div></div>'+
   '<div class="pickerLabel">DATE</div><div class="dateBar">'+dates.map(d=>'<button class="dateBtn '+(d===selectedDate?'active':'')+'" data-date="'+d+'">'+d.slice(5).replace("-","/")+'</button>').join("")+'</div>'+
   '<div class="verifiedNote">この欄は取得済みの公式上映スケジュールだけを表示しています。データにない上映を「上映なし」とは判断しません。</div>'+
   '<div class="filmList">'+(films.length?films.map(([title,shows])=>'<article class="film"><div class="filmTitle">'+esc(title)+'</div><div class="showings">'+shows.sort((a,b)=>a.start.localeCompare(b.start)).map(x=>'<div class="showing"><b>'+esc(x.start)+(x.end?'–'+esc(x.end):'')+'</b><span>'+esc(x.screen||"スクリーン未確認")+'</span></div>').join("")+'</div></article>').join(""):'<div class="empty">この日の取得済み上映データはありません。</div>')+'</div>'+
   (source?'<a class="official" target="_blank" rel="noopener noreferrer" href="'+esc(source)+'">公式スケジュールで確認</a>':'');
 document.querySelectorAll("[data-date]").forEach(b=>b.onclick=()=>{selectedDate=b.dataset.date;renderTheaterDetail();updateUrl()})
}
function formatMatches(actual,wanted){actual=String(actual||"").trim().toLowerCase();wanted=String(wanted||"").trim().toLowerCase();if(wanted==="imax")return actual.startsWith("imax");return actual===wanted}
function renderFormatDirectory(){
 if(!selectedFormat)return false;
 const rows=(formatData.screens||[]).filter(x=>formatMatches(x.format,selectedFormat));
 $("#q").value="";
 $("#meta").textContent=selectedFormat+" 対応スクリーン "+rows.length+"件";
 $("#grid").innerHTML=rows.length?rows.map(x=>'<article class="card"><h3>'+esc(x.theater)+'</h3><div class="place">'+esc([x.prefecture,x.screen].filter(Boolean).join(" · "))+'</div><div class="btns"><a class="btn" target="_blank" rel="noopener noreferrer" href="'+esc(x.source_url)+'">設備の公式情報</a><a class="btn" href="theaters.html?search='+encodeURIComponent(x.theater)+'">映画館を開く</a></div></article>').join(""):'<div class="empty">確認済みの対応スクリーンがありません。</div>';
 return true
}
function renderDirectory(){
 if(renderFormatDirectory())return;
 const directory=CinelvaTheaterQuality.mergeOfficialDirectory(officialCinemaTheaters,[...theaters,...osmTheaters]);
 const q=$("#q").value.trim().toLowerCase();
 directoryCache=directory;
 if(!q){$("#meta").textContent=directory.length+"館収録 · 検索すると候補を表示します";$("#grid").innerHTML='<div class="empty">映画館名・住所・地域を入力してください。</div>';return}
 const list=directory.filter(t=>[t.name,t.prefecture,t.municipality,t.address].filter(Boolean).join(" ").toLowerCase().includes(q)).slice(0,80);
 $("#meta").textContent=list.length+"件表示 / "+directory.length+"館収録";
 $("#grid").innerHTML=list.length?list.map(t=>{const place=[t.prefecture,t.municipality,t.address].filter(Boolean).join(" ");return '<article class="card"><h3>'+esc(t.name||"名称未登録")+'</h3><div class="place">'+esc(place||"所在地未登録")+'</div><div class="btns">'+(t.website?'<a class="btn" target="_blank" rel="noopener noreferrer" href="'+esc(t.website)+'">公式</a>':'')+'<a class="btn" target="_blank" rel="noopener noreferrer" href="'+scheduleUrl(t)+'">上映スケジュール</a><a class="btn" target="_blank" rel="noopener noreferrer" href="'+mapsUrl(t)+'">地図</a></div></article>'}).join(""):'<div class="empty">該当する映画館がありません。</div>'
}
async function loadDirectory(base){
 try{const r=await fetch('data/cinema_discounts.json');if(r.ok){const d=await r.json();const venues=d.venues||[];officialCinemaTheaters=(d.regionalCoverage||[]).flatMap(region=>(region.theaters||[]).map(name=>({name,prefecture:region.prefecture,municipality:'',address:'',source:'cinema-discounts-official',source_id:region.prefecture+'-'+name,website:'',scheduleUrl:venues.find(v=>String(v.name).replace(/\s+/g,'')===String(name).replace(/\s+/g,''))?.scheduleUrl||'',source_url:region.sourceUrl})));}}catch(_){}

 let loaded=[];
 if(base){try{const r=await fetch(base+"/api/theater-directory",{cache:"no-store"});if(r.ok){const d=await r.json();loaded=d.theaters||[]}}catch(_){}}
 if(!loaded.length){try{const r=await fetch("data/theaters_master.json");if(r.ok){const d=await r.json();loaded=d.theaters||d||[]}}catch(_){}}
 theaters=Array.isArray(loaded)?loaded:[];
 try{const r=await fetch("data/theaters_osm.json");if(r.ok){const d=await r.json();osmTheaters=d.theaters||[]}}catch(_){}
 renderDirectory();
 $("#scheduleMeta").textContent=CinelvaTheaterQuality.mergeOfficialDirectory(officialCinemaTheaters,[...theaters,...osmTheaters]).length+"館収録"
}
async function loadSchedules(){
 try{
  const r=await fetch("data/theater_schedules.json");if(!r.ok)throw new Error();
  scheduleData=await r.json();selectedTheater=param("theater")||"";selectedDate=param("date");if(selectedTheater&&$("#scheduleQ"))$("#scheduleQ").value=selectedTheater;renderTheaterChips();renderTheaterDetail()
 }catch(_){
  const sc=document.getElementById("scheduleCount");if(sc)sc.textContent="";
  $("#theaterChips").innerHTML="";$("#theaterDetail").innerHTML='<div class="empty">上映スケジュールを取得できませんでした。</div>'
 }
}
async function boot(){const base=await backend();try{const fr=await fetch("data/theater_formats.json");if(fr.ok)formatData=await fr.json()}catch(_){}await loadDirectory(base);await loadSchedules();renderDirectory()}
$("#q").addEventListener("input",()=>{selectedFormat="";renderDirectory()});$("#scheduleQ").addEventListener("input",()=>{selectedTheater="";selectedDate="";renderTheaterChips();$("#theaterDetail").innerHTML=""});
const initialSearch=new URLSearchParams(location.search).get("search")||"";
if(initialSearch){selectedFormat="";$("#q").value=initialSearch}
boot();
</script><script>
(()=>{const b=document.getElementById("gMenuBtn"),d=document.getElementById("gDrawer"),m=document.getElementById("gDrawerMask"),x=document.getElementById("gDrawerClose");if(!b||!d||!m)return;const open=()=>{d.classList.add("show");m.classList.add("show")},close=()=>{d.classList.remove("show");m.classList.remove("show")};b.addEventListener("click",open);m.addEventListener("click",close);x&&x.addEventListener("click",close)})();
</script>
<div style="margin:28px auto 12px;text-align:center;color:#777;font-size:11px">Cinelva</div>



<script id="cinemap-theater-table-js-v1">
(function(){
 const normName=s=>String(s||'').normalize('NFKC').replace(/[\s　・･\.\-（）()]/g,'').toLowerCase();
 const matchesTheaterSearch=(t,q)=>{const n=normName(t.name),wanted=normName(q);return [n,n.replace(/シネマズ|シネマ/g,''),normName([t.name,t.prefecture,t.municipality,t.address].filter(Boolean).join(''))].some(x=>x.includes(wanted));};
 const genericNames=new Set(['tohoシネマ','tohoシネマズ','tジョイ','t・ジョイ','ティジョイ','イオンシネマ','movix','ユナイテッドシネマ','ユナイテッド・シネマ','109シネマズ']);
 window.isGenericChainOnly=function(t){
   const n=String(t&&t.name||'').trim().toLowerCase();
   return genericNames.has(n);
 };
 window.strictTheaterFormatRows=function(t){
   const tn=normName(t&&t.name);
   if(!tn||window.isGenericChainOnly(t))return [];
   return (formatData.screens||[]).filter(x=>normName(x.theater)===tn);
 };
 function familyRows(rows,kind){
   return rows.filter(x=>{
     const f=String(x.format||'');
     if(kind==='imax')return /^IMAX/i.test(f);
     if(kind==='dolby')return /Dolby Cinema|Dolby Atmos/i.test(f)||/Dolby Atmos/i.test(String(x.screen||''));
     if(kind==='motion')return /^(4DX|MX4D)$/i.test(f);
     if(kind==='screenx')return /SCREENX/i.test(f)||/SCREENX/i.test(String(x.screen||''));
     return false;
   });
 }
 function cellFormats(rows,kind){
   const vals=[...new Set(familyRows(rows,kind).map(x=>String(x.format||'').trim()).filter(Boolean))];
   return vals.length?'<span class="verifiedCell">'+vals.map(esc).join(' / ')+'</span>':'<span class="unknownCell">未確認</span>';
 }
 function bestDirectoryMatch(name,all){
   const n=normName(name);
   return all.find(t=>!window.isGenericChainOnly(t)&&normName(t.name)===n)||null;
 }
 window.equipmentTheaters=function(all,filter){
   // Build each theater's complete equipment state first. Filtering only decides visibility.
   const allRows=(formatData.screens||[]);
   const allByTheater=new Map();
   allRows.forEach(x=>{
     const k=normName(x.theater);
     if(!k)return;
     if(!allByTheater.has(k))allByTheater.set(k,[]);
     allByTheater.get(k).push(x);
   });
   const visibleRows=allRows.filter(x=>!filter||formatFamilyMatch(x.format,filter)||formatFamilyMatch(x.screen,filter));
   const map=new Map();
   visibleRows.forEach(x=>{
     const k=normName(x.theater);
     if(!k)return;
     const matched=bestDirectoryMatch(x.theater,all);
     const base=matched?{...matched}:{name:x.theater,prefecture:x.prefecture||'',municipality:'',address:'',website:'',_equipmentOnly:true};
     // Official equipment geography takes precedence over incomplete directory admin labels.
     if(x.prefecture)base.prefecture=x.prefecture;
     base._equipmentRows=allByTheater.get(k)||[];
     if(!map.has(k))map.set(k,base);
   });
   return [...map.values()];
 };
 function formatFamilyMatch(actual,wanted){
   actual=String(actual||'').trim(); wanted=String(wanted||'').trim();
   if(!wanted)return true;
   if(wanted==='IMAX')return /^IMAX/i.test(actual);
   if(wanted==='ScreenX')return /screenx/i.test(actual);
   if(wanted==='Dolby Atmos')return /dolby atmos/i.test(actual)||/atmos/i.test(actual);
   return actual.toLowerCase()===wanted.toLowerCase();
 }
 function rowHtml(t){
   const rows=Array.isArray(t._equipmentRows)?t._equipmentRows:window.strictTheaterFormatRows(t);
   const place=[t.prefecture,t.municipality,t.address].filter(Boolean).join(' ')||'所在地未確認';
   const screens=[...new Set(rows.map(x=>String(x.screen||'').trim()).filter(Boolean))];
   const source=(rows.find(x=>x.status_note&&x.source_url)||rows.find(x=>x.source_url))?.source_url||'';
   const notes=[...new Set(rows.map(x=>String(x.status_note||'').trim()).filter(Boolean))];
   const equipment=(screens.length?screens.map(esc).join(' / '):'<span class="unknownCell">未確認</span>')+(notes.length?'<br>'+notes.map(esc).join('<br>'):'');
   const savingsChain=globalThis.CinelvaCinemaDiscounts?.chainForTheater(t.name)||'';
   const savingsLink=savingsChain?'<a href="theaters.html?discountChain='+encodeURIComponent(savingsChain)+'&amp;discountPrefecture='+encodeURIComponent(t.prefecture||'')+'&amp;discountTheater='+encodeURIComponent(t.name)+'#discounts">安く見る方法</a>':'';
   const showtimeButton='<button type="button" class="showtimeLink" data-showtime-theater="'+esc(t.name)+'">上映時間</button>';
   const links=showtimeButton+savingsLink+(t.website?'<a target="_blank" rel="noopener noreferrer" href="'+esc(t.website)+'">公式</a>':'')+'<a target="_blank" rel="noopener noreferrer" href="'+scheduleUrl(t)+'">上映</a><a target="_blank" rel="noopener noreferrer" href="'+mapsUrl(t)+'">地図</a>';
   return '<tr><td><div class="theaterName">'+esc(t.name||'店舗未確認')+'</div></td><td class="areaCell">'+esc(place)+'</td><td>'+cellFormats(rows,'imax')+'</td><td>'+cellFormats(rows,'dolby')+'</td><td>'+cellFormats(rows,'motion')+'</td><td>'+cellFormats(rows,'screenx')+'</td><td class="equipmentCell">'+equipment+(source?'<br><a class="equipmentSource" target="_blank" rel="noopener noreferrer" href="'+esc(source)+'">公式設備情報</a>':'')+'</td><td><div class="tableLinks">'+links+'</div></td></tr>';
 }
 function renderTheaterTable(){
   const candidates=CinelvaTheaterQuality.mergeOfficialDirectory(officialCinemaTheaters,[...theaters,...osmTheaters]).filter(t=>!window.isGenericChainOnly(t));
   let directory=equipmentFilter?window.equipmentTheaters(candidates,equipmentFilter):candidates;
   if(prefectureFilter)directory=directory.filter(t=>String(t.prefecture||'')===prefectureFilter);
   directoryCache=directory;
   const q=$("#q").value.trim().toLowerCase();
   if(q)directory=directory.filter(t=>matchesTheaterSearch(t,q));
   if(!q&&!equipmentFilter&&!prefectureFilter){$("#meta").textContent=directory.length+'館収録 · 名前・地域、または上映方式で探せます';$("#grid").innerHTML='<div class="empty">映画館名・住所・地域を入力するか、上映方式を選んでください。</div>';return}
   $("#meta").textContent=directory.length+'件表示'+(equipmentFilter?' · '+equipmentFilter+'（設備登録・休止中を含む）':'')+(prefectureFilter?' · '+prefectureFilter:'');
   if(!directory.length){$("#grid").innerHTML='<div class="empty">条件に合う映画館がありません。</div>';return}
   $("#grid").innerHTML='<div class="tableHint">表は左右にスワイプできます</div><div class="theaterTableWrap"><table class="theaterTable"><thead><tr><th>映画館</th><th>エリア</th><th>IMAX</th><th>Dolby</th><th>4DX / MX4D</th><th>ScreenX</th><th>スクリーン設備</th><th>リンク</th></tr></thead><tbody>'+directory.slice(0,150).map(rowHtml).join('')+'</tbody></table></div>';
 }
 let equipmentFilter=selectedFormat||'';
 let prefectureFilter=new URLSearchParams(location.search).get('prefecture')||'';
 window.renderDirectory=renderTheaterTable;
 document.querySelectorAll('[data-format-filter]').forEach(b=>{
   b.replaceWith(b.cloneNode(true));
 });
 document.querySelectorAll('[data-format-filter]').forEach(b=>b.addEventListener('click',()=>{
   equipmentFilter=b.dataset.formatFilter||''; selectedFormat=equipmentFilter;
   document.querySelectorAll('[data-format-filter]').forEach(x=>x.classList.toggle('active',x===b));
   const p=new URLSearchParams(location.search);if(equipmentFilter)p.set('format',equipmentFilter);else p.delete('format');history.replaceState(null,'',location.pathname+(p.toString()?'?'+p:''));
   renderTheaterTable();
 }));
 const prefectureSelect=document.getElementById('prefectureFilter');
 if(prefectureSelect){
   prefectureSelect.value=prefectureFilter;
   prefectureSelect.addEventListener('change',()=>{
     prefectureFilter=prefectureSelect.value||'';
     const p=new URLSearchParams(location.search);if(prefectureFilter)p.set('prefecture',prefectureFilter);else p.delete('prefecture');history.replaceState(null,'',location.pathname+(p.toString()?'?'+p:''));
     renderTheaterTable();
   });
 }
 const input=$("#q"); if(input){const fresh=input.cloneNode(true);input.replaceWith(fresh);fresh.addEventListener('input',renderTheaterTable);}
 document.getElementById('grid').addEventListener('click',event=>{
   const button=event.target.closest('[data-showtime-theater]');if(!button)return;
   const name=button.dataset.showtimeTheater;
   const panel=document.querySelector('.schedulePanel');if(panel)panel.open=true;
   const field=document.getElementById('scheduleQ');if(field)field.value=name;
   selectedTheater=name;selectedDate='';renderTheaterChips();renderTheaterDetail();updateUrl();
   panel?.scrollIntoView({behavior:'smooth',block:'start'});
 });
 const timer=setInterval(()=>{if((theaters.length||osmTheaters.length||officialCinemaTheaters.length)&&formatData&&Array.isArray(formatData.screens)){clearInterval(timer);renderTheaterTable();}},100);
 setTimeout(()=>clearInterval(timer),8000);
})();
</script>

<script src="js/cinelva-cinema-discounts-ui.js?v=20261030-calendar-top3"></script>
</body></html>
````

### `tests/cinelva-calendar-ranking-rating-browser.cjs`

````text
const {chromium,webkit}=require('playwright');
const {spawn}=require('node:child_process');
const net=require('node:net');
const path=require('node:path');
const assert=require('node:assert/strict');

async function getPort(){
 const server=net.createServer();
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const port=server.address().port;
 await new Promise(resolve=>server.close(resolve));
 return port;
}
(async()=>{
 const port=await getPort(),root=path.resolve(__dirname,'..');
 const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});
 let browser;
 try{
  const base='http://127.0.0.1:'+port;
  for(let i=0;i<80;i++){
   // A short TCP probe avoids Node's undici fetch/Socket parser race when
   // the temporary local HTTP server is terminated after the browser test.
   const ready=await new Promise(resolve=>{
    const socket=net.connect(port,'127.0.0.1');
    socket.once('connect',()=>{socket.destroy();resolve(true);});
    socket.once('error',()=>resolve(false));
   });
   if(ready)break;
   if(i===79)throw Error('server unavailable');
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  browser=await (process.env.CINELVA_BROWSER==='webkit'?webkit:chromium).launch({headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage();
  await page.route('**/data/rankings.json*',route=>route.fulfill({json:{rankings:{'邦画':{'ドラマ':{'2020年代':[
   {id:991101,title:'Ranking score fixture',year:'2024',score:8.4,votes:200}
  ]}}}}}));
  // Test the real existing ranking DOM and calendar DOM, while keeping
  // external movie feeds offline and deterministic.
  await page.goto(base+'/rankings.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>Boolean(window.CinelvaQuickRate));
  // Wait for the application's asynchronous initial ranking render before
  // inserting deterministic fixtures; otherwise it overwrites test cards.
  await page.waitForFunction(()=>Boolean(document.querySelector('#sourceNote')?.textContent?.trim()) && document.querySelectorAll('#grid a.rankCard').length>0);
  await page.locator('#grid .cinelva-rating-audience').first().waitFor();
  assert.match(await page.locator('#grid .cinelva-rating-audience').first().innerText(),/4\.2/,
   'real ranking renderer must pass its source score to the shared rating badge');
  for(const theme of ['light','dark']){
   await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);
   const contrast=await page.locator('#grid .rankReviewWrap').first().evaluate(el=>{
    const luminance=color=>{
     const rgb=color.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>{
      const s=n/255;return s<=0.04045?s/12.92:((s+0.055)/1.055)**2.4;
     });
     return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
    };
    const bg=luminance(getComputedStyle(el).backgroundColor);
    return ['.title','.meta'].map(selector=>{
     const fg=luminance(getComputedStyle(el.querySelector(selector)).color);
     return {selector,ratio:(Math.max(fg,bg)+0.05)/(Math.min(fg,bg)+0.05)};
    });
   });
   for(const text of contrast)assert.ok(text.ratio>=4.5,
    `${theme} ranking ${text.selector} contrast must be at least 4.5, got ${text.ratio}`);
  }
  await page.evaluate(()=>document.documentElement.dataset.theme='light');
  await page.evaluate(()=>{
   document.querySelector('#grid').innerHTML=
    '<a class="rankCard" href="search.html?id=101&search=Film%20One"><span class="title">Film One</span></a>'+
    '<a class="rankCard" href="search.html?id=102&search=Film%20Two"><span class="title">Film Two</span></a>';
  });
  await page.evaluate(()=>{for(const card of document.querySelectorAll('#grid a.rankCard')){const u=new URL(card.href),slot=document.createElement('div');card.after(slot);CinelvaQuickRate.mountInline(slot,{id:Number(u.searchParams.get('id')),title:u.searchParams.get('search')});}});
  await page.locator('#grid .cinelva-rate-button').first().waitFor({timeout:10000});
  await page.locator('#grid .cinelva-rate-button').first().click();
  await page.locator('#cinelvaRateScore').evaluate(el=>{el.value='4.5';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.locator('#cinelvaRateComment').fill('ランキングから記録');
  await page.locator('#cinelvaRateSave').click();
  await page.waitForFunction(()=>document.querySelector('#grid .cinelva-rating-personal')?.textContent.includes('4.5'));
  assert.equal(await page.locator('.cinelva-rate-dialog').evaluate(dialog=>dialog.open),false,'saving closes the rating panel');
  await page.locator('#grid .cinelva-rate-button').nth(1).click();
  assert.match(await page.locator('#cinelvaRateTitle').innerText(),/Film Two/);
  await page.locator('#cinelvaRateScore').fill('3.2');
  await page.locator('#cinelvaRatePlace').selectOption('配信・サブスク');
  await page.locator('#cinelvaRateSave').click();
  assert.equal(await page.locator('.cinelva-rate-dialog').evaluate(dialog=>dialog.open),false);
  assert.match(await page.locator('#grid .cinelva-rating-personal').nth(1).innerText(),/3.2/);

  await page.goto(base+'/index.html',{waitUntil:'domcontentloaded'});
  try{await page.waitForFunction(()=>Boolean(window.CinelvaQuickRate),null,{timeout:15000});}
  catch(error){const diagnostics=await page.evaluate(()=>({url:location.href,readyState:document.readyState,quickRateScript:!!document.querySelector('script[src*="cinelva-quick-rate"]'),records:!!window.CinelvaLibraryRecords,dates:!!document.querySelector('#dates'),scriptTags:[...document.scripts].slice(-8).map(s=>s.src)}));throw new Error('Calendar quick-rate initialization failed: '+JSON.stringify(diagnostics),{cause:error});}
  // Let asynchronous calendar data initialization finish before replacing its
  // visible fixture cards, and lock the resolver to the supplied test records.
  await page.waitForFunction(()=>document.querySelector('#dates')?.children.length>0,{timeout:15000});
  await page.waitForFunction(()=>Boolean(window.CinelvaStreamingPosterAudit));
  await page.evaluate(()=>{
   const fixtures=[{id:101,title:'Film One',event:'streaming',date:'2026-10-18'},
                   {id:102,title:'Film Two',event:'tv',date:'2026-10-18'}];
   window.CinelvaRatingResolve=index=>fixtures[Number(index)];
   document.querySelector('#dates').innerHTML=
     '<section class="streamingWeekBlock"><article class="streamMovie" data-mi="0">Film One</article>'+
     '<article class="tvMovie" data-mi="1">Film Two</article></section>';
  });
  await page.locator('#dates .cinelva-rate-button').first().waitFor({timeout:10000});
  assert.match(await page.locator('#dates .cinelva-rating-personal').first().innerText(),/4.5/);
  assert.match(await page.locator('#dates .cinelva-rating-personal').nth(1).innerText(),/3.2/);
  await page.locator('#dates .cinelva-rate-button').first().click();
  assert.match(await page.locator('#cinelvaRateTitle').innerText(),/Film One/);
  assert.equal(await page.locator('#cinelvaRateComment').inputValue(),'ランキングから記録');
  await page.locator('#cinelvaRateClose').click();
  await page.waitForFunction(()=>!document.querySelector('.cinelva-rate-dialog')?.open);
  await page.locator('#dates .cinelva-rate-button').nth(1).click();
  assert.match(await page.locator('#cinelvaRateTitle').innerText(),/Film Two/);
  assert.equal(await page.locator('#cinelvaRatePlace').inputValue(),'配信・サブスク');
  const records=await page.evaluate(()=>window.CinelvaLibraryRecords.all());
  assert.equal(records.length,2);
  console.log((process.env.CINELVA_BROWSER||'chromium')+' existing ranking/calendar score badges and close-to-list rating actions passed');
 }finally{if(browser)await browser.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
````

### `tests/cinelva-detail-requirements.test.cjs`

````text
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const search = fs.readFileSync('search.html', 'utf8');
const calendar = fs.readFileSync('index.html', 'utf8');
const theme = fs.readFileSync('assets/theme.css', 'utf8');
const model = require('../js/screening-model-v7.js');
const evidence = JSON.parse(fs.readFileSync('data/screening_format_evidence.json', 'utf8'));

test('movie details always show runtime and provide a Filmarks search link', () => {
  assert.match(search, /row\('上映時間',movieRuntimeLabel\(m\)\)/);
  const start = search.indexOf('function movieRuntimeLabel(');
  const end = search.indexOf('function renderMovieInformation(', start);
  const context = { E: String };
  vm.createContext(context);
  vm.runInContext(search.slice(start, end), context);
  assert.equal(context.movieRuntimeLabel({ runtime: 135 }), '135分');
  assert.equal(context.movieRuntimeLabel({}), '未確認');
  assert.match(search, /filmarks\.com\/search\/movies\?q=/);
  assert.match(calendar, /filmarks\.com\/search\/movies\?q=/);
  for (const file of ['index.html', 'search.html', 'cinelva/index.html', 'cinelva/search.html']) {
    const html = fs.readFileSync(file, 'utf8');
    assert.match(html, /filmarks\.com\/search\/movies\?q=/, `${file} must use Filmarks' supported q parameter`);
    assert.doesNotMatch(html, /filmarks\.com\/search\/movies\?term=/, `${file} must not use the ignored term parameter`);
  }
});

test('detail timeline follows production information and related films are last', () => {
  assert.ok(search.indexOf("group('製作情報'") < search.indexOf("公開・視聴タイムライン"));
  assert.ok(search.indexOf("公開・視聴タイムライン") < search.indexOf("作り手の別作品へ"));
  // Check the call in the rendered detail template, not the helper's earlier
  // function declaration; declaration order does not determine section order.
  assert.ok(search.indexOf("作り手の別作品へ") < search.indexOf("+renderMovieRelated(m)"));
  assert.match(calendar, /\+rating\+info\+timeline\+story/);
});

test('light mode renders format cards legibly and marks one recommendation', () => {
  assert.match(search, /formatCompactRecommended/);
  assert.match(theme, /html\[data-theme="light"\] #detail \.formatCompact/);
  assert.match(theme, /\.experienceFitCard\.recommended/);
});

test('Godzilla Minus Zero recommends IMAX from its official format evidence', () => {
  const movie = { id: 'no-tmdb-id', title: 'ゴジラ-0.0', original_title: 'Godzilla Minus Zero', year: 2026, genres: ['アクション', 'SF'], overview: '大規模な怪獣映画' };
  const rows = model.scoreMovie(movie, evidence);
  const imax = rows.find(row => row.key === 'imax');
  assert.equal(imax.score, 5);
  assert.equal(imax.sources[0].url, 'https://godzilla-minuszero.toho-movie.jp/format.html');
  const recommended = rows.reduce((a, b) => b.score > a.score ? b : a, rows[0]);
  assert.equal(recommended.key, 'imax');
});

test('mobile movie detail poster and text columns stay aligned', () => {
  for (const file of ['search.html', 'cinelva/search.html']) {
    const html = fs.readFileSync(file, 'utf8');
    assert.match(html, /detail-poster-mobile-alignment/);
    assert.match(html, /@media\(max-width:600px\)\{\.detailTop\{grid-template-columns:100px minmax\(0,1fr\)\}/);
    assert.match(html, /\.detailPoster\{width:100px;min-width:0\}/);
    assert.match(html, /\.detailPoster img\{width:100%;height:100%;object-fit:cover\}/);
  }
});
````

### `tests/cinelva-theater-quality-browser.cjs`

````text
const {waitForLocalServer}=require('./helpers/local-server.cjs');
const {chromium,webkit}=require('playwright'),{spawn}=require('child_process'),net=require('net'),assert=require('assert/strict');
(async()=>{
 const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r)); 
 const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});let browser;
 try{
  await waitForLocalServer(port);browser=await(process.env.CINELVA_BROWSER==='webkit'?webkit:chromium).launch();
  const context=await browser.newContext({viewport:{width:390,height:844}});
  await context.route('https://cinelva-api.vongole-bianco-7.workers.dev/**',r=>r.abort());
  await context.route('https://cinelva-api.vongole-bianco-7.workers.dev/**',r=>r.abort());
  const theaters=[{name:'Cinema',source:'Wikidata',source_id:'Q1',lat:35,lon:139},{name:'Cinema',source:'Wikidata',source_id:'Q2',lat:36,lon:140},{name:'Cinema closed',status:'closed',source:'Wikidata',source_id:'Q3'}];
  await context.route('**/data/theaters_master.json*',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({theaters})}));
  await context.route('**/data/theaters_osm.json*',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({theaters:[{name:'Cinema',lat:35,lon:139,source:'OpenStreetMap',osm_type:'node',osm_id:1}]})}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.stack||e.message));
  await page.goto(`http://127.0.0.1:${port}/theaters.html?search=Cinema`);
  await page.waitForFunction(() => [...document.querySelectorAll('#grid .theaterName')].filter(el => el.textContent.trim() === 'Cinema').length === 2, null, { timeout: 10000 });
  await page.locator('#grid .theaterTable').waitFor();
  assert.equal((await page.locator('#grid .theaterName').allTextContents()).filter(name=>name==='Cinema').length,2);
  assert.equal(await page.locator('#grid .theaterName').allTextContents().then(xs=>xs.some(s=>s.includes('closed'))),false);
  assert.match(await page.locator('#theaterOperationNote').innerText(),/営業状況は未確認/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  for(const width of [390,768,1280]) {
   await page.setViewportSize({width,height:844});
   const layout=await page.locator('#grid').evaluate(grid=>({
    grid:grid.getBoundingClientRect().width,
    table:grid.querySelector('.theaterTableWrap').getBoundingClientRect().width,
    hintWidth:grid.querySelector('.tableHint').getBoundingClientRect().width,
    hintHeight:grid.querySelector('.tableHint').getBoundingClientRect().height
   }));
   assert.ok(layout.table>=layout.grid-2,`cinema search table must span full directory at${width}px: ${JSON.stringify(layout)}`);
   if(layout.hintHeight)assert.ok(layout.hintWidth>=layout.grid-2,`table scroll hint must span full directory at${width}px`);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  // Source-verified cinema branches must be discoverable by common abbreviated names.
  await page.goto(`http://127.0.0.1:${port}/theaters.html?prefecture=神奈川県&search=TOHO川崎`);
  await page.locator('#grid .theaterTable').waitFor();
  assert.match(await page.locator('#grid .theaterName').allTextContents().then(xs=>xs.join(' ')),/TOHOシネマズ 川崎/);
  await page.evaluate(()=>document.documentElement.dataset.theme='light');
  const color=await page.locator('#grid .theaterName').first().evaluate(el=>getComputedStyle(el).color);
  assert.notEqual(color,'rgb(238, 238, 238)','light theater names must not be near-white');
  await page.locator('#q').fill('109シネマズ川崎');
  await page.locator('#grid .theaterTable').waitFor();
  assert.match(await page.locator('#grid .theaterTable').innerText(),/IMAXレーザー/);
  await page.locator('#q').fill('TOHO川崎');
  await page.locator('#grid [data-showtime-theater]').first().click();
  assert.equal(await page.locator('.schedulePanel').evaluate(el=>el.open),true);
  assert.match(await page.locator('#scheduleQ').inputValue(),/TOHOシネマズ 川崎/);
  assert.match(await page.locator('#theaterDetail').innerText(),/TOHOシネマズ 川崎/);
  assert.ok(await page.locator('#theaterDetail a.official').count()>0);
  assert.deepEqual(errors,[]);
  console.log('Theater directory excludes known closure and duplicate source while retaining different same-name locations at390px');
 }finally{await browser?.close();server.kill('SIGTERM');}
})().catch(error=>{console.error(error);process.exitCode=1;});
````

