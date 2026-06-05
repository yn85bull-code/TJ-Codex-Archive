# TJOS source sheets and GAS map

Last checked: 2026-06-01

This memo records the current Spreadsheet / GAS / HTML operation that should be treated as the source business specification for TJOS.

## Source workbooks

1. Source CSV operation workbook
   - URL: https://docs.google.com/spreadsheets/d/1uW78_MjTA4r8PEbnUgMN8E1N3PRPDal0TcI2GuWodno/edit
   - Role: CSV files from external systems are pasted/imported here.
   - Main source sheets: 査定, 買取契約, 販売契約, 出品票, 落札.
   - Main derived sheets: 在庫管理, AA出品一覧, 商品販売在庫一覧, スクラップ, 代車, LABO, BASE.

2. Performance dashboard workbook
   - URL: https://docs.google.com/spreadsheets/d/1uzzA7hHHPS1WaEACwKK82XL8cuEy4LQmAP_jiz7ycoE/edit
   - Role: Reads/aggregates source data and displays operational performance.
   - Main concepts: 営業部別, 日別, 個人別, 拠点別, 目標, 速報, 日報アーカイブ, 月締めレポート.

3. Employee / store / F cost workbook
   - URL: https://docs.google.com/spreadsheets/d/15QeVvu764RKjFKCWA2675ZajmzPM229ZV-oM0-m7Se8/edit
   - Role: Employee master, store master, department/store structure, F item and cost data.

## Attached source files

1. `655d37e8.../pasted-text.txt`
   - GAS backend for the performance dashboard workbook.
   - Important functions:
     - `getSalesDeptOptions`
     - `getSalesDeptDashboard`
     - `getSalesDeptDaily`
     - `getSalesDeptMembers`
     - `getSalesDeptStores`
     - `getSalesEmployeeDirectory`
     - `getTargetSettings`
     - `getPurchaseHqDashboard`
     - `getSalesHqDashboardData`
     - `saveSalesFlashReport`
     - `saveDailyPerformanceReport`
     - `saveMonthlyPerformanceReport`
     - `installDailyPerformanceReportTrigger`
   - Pattern: reads sheet rows by role, normalizes headers via aliases, filters by sales department, and returns JSON-like objects to HTML.

2. `9f27b84c.../pasted-text.txt`
   - HTML/JS for the current Sales OS dashboard.
   - Important UI areas:
     - Home
     - 実績管理
     - 速報
     - 社員管理
     - 設定
     - 分析
     - レポート
     - 買取詳細
     - 販売詳細
     - 整備詳細 / 陸送詳細 / 鈑金詳細
   - Important UI behavior:
     - Fixed left menu
     - Department selector
     - White / red / black theme
     - G is a primary KPI
     - MQ and F are next priority
     - 買取Q / 販売Q are primary operational counts
     - AA@ and 販売@ are important average metrics
     - Count-up numeric animation
     - Animated bars/graphs
     - Individual rankings and department/store tables

3. `a75f6b11.../pasted-text.txt`
   - GAS in the source CSV operation workbook.
   - Important sync functions:
     - `syncToAAList`: 査定 + 買取契約 -> AA出品一覧
     - `syncToZaikoList`: 査定 -> 在庫管理
     - `syncToShohinList`: 査定 + 買取契約 + 販売契約 -> 商品販売在庫一覧
     - `syncFromRakusatsuToAA`: 落札 -> AA出品一覧
     - `syncFromShuppinToAA`: 出品票 -> AA出品一覧
     - `syncToScrapList`: 査定 -> スクラップ
     - `syncToDaishaList`: 査定 -> 代車
     - `syncLaboSheets`: LABO同期 -> LABO
     - `syncBaseSheets`: BASE同期 -> BASE
   - Legacy web functions also exist:
     - `searchInventory`
     - `getLatestInventory`
     - `getSalesDeptDailyData`
     - `getAllSalesDeptDailyData`

## Business data flow

The core key across all vehicle data is 車台番号.

Recommended TJOS handling:

- Store the original displayed 車台番号 exactly as received, including hyphens.
- Also store a hidden normalized chassis key for matching only.
- Matching key can remove spaces and normalize case, but should not replace the display value.
- Do not use the normalized value for screen display.

### Import / integration order

1. 査定CSV
   - Creates/updates the base vehicle record.
   - Provides assessment result, route/category, car name, customer, purchase staff, approver, amount, gross profit, store/department hints.

2. 買取契約
   - Adds customer/contract detail and purchase operation dates.
   - Important progress fields:
     - 入庫予定日
     - 入庫日
     - 書類予定日
     - 書類受領日
     - 支払予定日 / 振込予定日
     - 支払日 / 振込日
     - contract status

3. 販売契約
   - Adds sale status and post-sale operation fields.
   - Important progress fields:
     - 販売日 / 契約日
     - 販売価格 / 売上
     - 入金期限 / 入金日
     - 書類
     - 整備
     - 登録
     - 名変
     - 納車予定
     - 納車申請 status

4. 出品票 / 落札
   - Adds AA listing/result fields.
   - Used for AA出品一覧 and AA-related MQ/Q metrics.

## Spreadsheet formula logic to port

The source GAS rebuilds formulas in 商品販売在庫一覧, especially:

- `ステータス`
- `進捗ステータス`

TJOS should not depend on spreadsheet formulas long term. Port these into a TypeScript status engine that calculates:

- 未入庫 / 未受入 / 入庫済 / 展示中 / 再掲載 / 長在処理 / 販売済
- 書類待
- 入金待
- 登録待
- 整備待
- 登録・整備待
- 納車確定待
- 納車待
- 納車済

## Dashboard logic to port

The current dashboard GAS works by reading precomputed dashboard sheets and normalizing rows. TJOS should move this into DB queries/views:

- department metrics
- store metrics
- personal metrics
- daily metrics
- target metrics
- F cost metrics

Priority display order:

1. G
2. MQ
3. F
4. 買取Q
5. 販売Q
6. AA@
7. 販売@
8. 売上

Use black for normal positive numbers and red for negative numbers.

## Next.js implementation direction

TJOS should implement the existing GAS operation as:

- CSV/XLSX import into raw import rows.
- Normalized upsert by chassis key.
- Preserve raw data per source in `vehicles.raw_data`.
- Split progress fields into `vehicle_progress`.
- Keep manual fields separate from imported fields so imports do not overwrite manual edits unintentionally.
- Store import logs and row-level errors.
- Calculate dashboards from database rows or materialized summary tables.
- Keep the GAS/Spreadsheet operation available only as a reference and transition source.

## Current near-term priority

1. Finish 査定CSV import perfectly.
2. Preserve visible chassis number with hyphen.
3. Use normalized chassis key only for matching.
4. Add row-level import error detail screen.
5. Import 買取契約 XLSX.
6. Import 販売契約 XLSX.
7. Fill 買取詳細 / 販売詳細 from integrated data.
8. Build 実績管理 using DB-calculated summary.
