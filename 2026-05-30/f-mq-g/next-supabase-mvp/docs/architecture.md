# 設計メモ

## 画面一覧

| 画面 | パス | MVP |
|---|---|---|
| ログイン | `/login` | 対象 |
| ホーム | `/` | 対象 |
| 在庫管理一覧 | `/inventory` | 対象 |
| 在庫詳細 | `/inventory/[id]` | 対象 |
| 商品販売在庫一覧 | `/sales-stock` | 対象 |
| 商品販売在庫詳細 | `/sales-stock/[id]` | 対象 |
| 営業部別KPI | `/kpi/departments` | 対象 |
| 個人別KPI | `/kpi/people` | 後続 |
| 日報入力 | `/daily-reports/new` | 後続MVP拡張 |
| 日報一覧 | `/daily-reports` | 後続 |
| CSVインポート | `/imports` | 後続 |
| 権限管理 | `/admin/users` | 後続 |

## API設計

MVPではNext.js Server Actionsを使います。

| 処理 | 実装 | ログ |
|---|---|---|
| 在庫検索 | `inventory/page.tsx` のSupabase query | なし |
| 在庫ステータス更新 | `updateInventoryStatus()` | `audit_logs` |
| 商品販売在庫検索 | `sales-stock/page.tsx` | なし |
| 商品販売在庫更新 | `updateSalesStockStatus()` | `audit_logs` |
| 納車下書き作成 | `createDeliveryDraft()` | `audit_logs`, `delivery_approval_logs` |
| 営業部KPI取得 | `kpi/departments/page.tsx` | なし |

将来API routeへ切り替える場合:

- `GET /api/inventory`
- `GET /api/inventory/:id`
- `PATCH /api/inventory/:id/status`
- `GET /api/sales-stock`
- `GET /api/sales-stock/:id`
- `POST /api/sales-stock/:id/delivery-requests`
- `PATCH /api/delivery-requests/:id/approve`
- `PATCH /api/delivery-requests/:id/reject`
- `GET /api/kpi/departments`
- `POST /api/imports/:sheet`

## 権限設計

| Role | 閲覧 | 編集 |
|---|---|---|
| `admin` | 全部 | 全部 |
| `headquarters` | 全部 | 一部編集、承認 |
| `manager` | 自営業部 | 自営業部の業務項目 |
| `store_manager` | 自店舗 | 自店舗の業務項目 |
| `staff` | 自分の案件、自分のKPI | 日報、限定メモ |
| `office` | 書類/入金/納車関連 | 書類、入金、納車関連 |

DB側はRLSで最低限のスコープを守り、アプリ側で「編集可能項目」をさらに絞ります。

## CSV初期移行

対象シート:

- 在庫管理
- 商品販売在庫一覧
- AA出品一覧
- 買取契約
- 販売契約
- スクラップ
- 代車
- 個人別集計
- 店舗別集計
- 営業部別集計
- 社員名簿
- 設定

移行方針:

1. 各シートをCSV化
2. `import_batches` に取込単位を保存
3. `raw_import_rows` にCSV各行をJSONで保存
4. 車台番号を正規化して `inventory_items` / `sales_stock_items` にupsert
5. KPI系は月次の集計値として `department_kpis` / `personal_kpis` にupsert

## 納車申請条件

`sales_stock_items` の以下がすべてtrueの場合のみ申請可能:

- `payment_completed`
- `documents_completed`
- `maintenance_completed`
- `registration_completed`
- `required_fields_completed`

不足がある場合は `missing_requirements` に保存し、画面で表示します。

