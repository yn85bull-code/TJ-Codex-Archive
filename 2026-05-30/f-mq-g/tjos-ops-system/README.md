# TJOS 業務オペレーションシステム

TJOSは、経営ダッシュボードではなく、現場業務を実際に動かすためのNext.js + Supabase業務システムです。

## 今回の対象

- 車両進捗管理
- 納車申請稟議承認
- 代車・営業車管理
- コールセンター予約・査定カレンダー連携
- 社員管理
- 通知基盤
- 監査ログ
- ファイル管理
- CSV取込

営業部別集計、店舗別集計、個人別集計などの経営管理DBとは切り離しています。

## 優先順位

1. 車両進捗管理
2. 納車申請稟議承認
3. 代車・営業車管理
4. コールセンター予約・査定カレンダー連携
5. 社員管理

## 成果物

- `supabase/schema.sql`
  - Supabase PostgreSQLのCREATE TABLE、enum、index、RLS、基本関数
- `docs/architecture.md`
  - 全体モジュール、画面、API、権限、通知、連携方針
- `docs/mvp-plan.md`
  - MVP実装順序
- `src/`
  - Next.js App Router用のサンプルコード

## セットアップ想定

```bash
npm install
npm run dev
```

`.env.local` に以下を設定します。

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

CSV取込や通知送信など、強い権限が必要な処理はServer ActionsまたはRoute HandlersからService Roleで実行します。

## 実データ取り込み

`/imports/vehicles` から以下を取り込めます。

- 査定CSV: `satei_csv`
- 買取契約XLSX: `purchase_contract_xlsx`
- 販売契約XLSX: `sales_contract_xlsx`

統合キーは全データ共通で `車台番号` です。

- 査定CSVは車両基本情報の入口として `vehicles` と `vehicle_progress` に反映します。
- 買取契約は顧客情報、入庫予定日、書類予定日、支払予定日を `vehicle_progress` に統合します。
- 販売契約は販売後の入金、書類、整備、名義変更、納車予定を統合し、`delivery_applications` に納車申請下書きを作成または更新します。
- 元データは `vehicle_import_rows.raw_data` と `vehicles.raw_data` にソース別で残します。
- 取り込み履歴は `vehicle_imports`、行ごとの結果は `vehicle_import_rows`、監査ログは `audit_logs` に保存します。
