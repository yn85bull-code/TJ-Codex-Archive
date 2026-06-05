# 実データ取り込みマッピング案

この設計は、実ファイル3種をTJOSの既存DB設計へ取り込むための初期案です。
既存スプレッドシート運用と併用しながら、CSV/XLSXを貼り付け・アップロードして更新できる構成を前提にしています。

## 1. 査定CSV

読み込み条件:

- 文字コード: `cp932`
- 先頭1行: 日付範囲のためスキップ
- ヘッダー行: 2行目
- 重要キー: `車台番号`
- 補助キー: `査定ID`

| CSV列 | TJOSテーブル | TJOSカラム | 用途 |
|---|---|---|---|
| 車台番号 | vehicles | chassis_number | 車両キー |
| 査定ID | vehicles | raw_data | 元査定キーとして保存 |
| 受付日時 | vehicles | raw_data | 受付日時 |
| 査定日 | vehicles | purchase_date | 査定日。日付正規化が必要 |
| メーカー | vehicles | raw_data | メーカー |
| 車種 | vehicles | car_name | 車種名 |
| グレード | vehicles | grade | グレード |
| 年式 | vehicles | model_year | 年式 |
| 登録番号1-4 | vehicles | registration_number | 結合して登録番号にする |
| 商談担当 | vehicles | purchase_staff_name | 買取/商談担当 |
| 店舗名 | vehicles | raw_data | 店舗または営業部名として正規化 |
| 顧客名 | vehicles | customer_name | 顧客名 |
| 結果 | vehicle_progress | transaction_status | 成約なら進行、他社契約なら除外/参考 |
| 入庫金額 | vehicles | contract_amount | 査定ベースの入庫金額 |
| 実際の入庫日 | vehicle_progress | received_date | 入庫実績 |
| 加修金額 | vehicles | raw_data | 将来の原価・利益計算用 |
| 利益 | vehicles | raw_data | 将来の収益管理用 |

## 2. 買取契約XLSX

読み込み条件:

- ヘッダー行: 1行目
- 重要キー: `車台番号`
- 補助キー: `契約番号`

| XLSX列 | TJOSテーブル | TJOSカラム | 用途 |
|---|---|---|---|
| 車台番号 | vehicles | chassis_number | 車両キー |
| 契約番号 | vehicles | raw_data | 契約元キー |
| 契約日 | vehicles | purchase_contract_date | 買取契約日 |
| 顧客名 | vehicles | customer_name | 顧客名 |
| メーカー + 車名 | vehicles | car_name | 表示用車名 |
| グレード | vehicles | grade | グレード |
| 初度登録 | vehicles | model_year | 初度登録/年式 |
| 登録番号 | vehicles | registration_number | 登録番号 |
| 契約金額 | vehicles | contract_amount | 買取契約金額 |
| 店舗 | vehicles | store_id / sales_department_id | `株式会社Tauros Japan` を除去して店舗/営業部に紐付け |
| 担当者 | vehicles | purchase_staff_name | 買取担当 |
| ステータス | vehicle_progress | transaction_status | 契約済/完了/キャンセル |
| 車両受領予定日 | vehicle_progress | expected_receiving_date | 入庫予定 |
| 車両受領日 | vehicle_progress | received_date | 入庫完了 |
| 受領場所 | vehicle_progress | storage_location | 受領/保管場所 |
| 書類受領予定日 | vehicle_progress | document_expected_arrival_date | 書類予定 |
| 書類受領日 | vehicle_progress | document_received_date | 書類完了 |
| 支払予定日 | vehicle_progress | payment_due_date | 振込/支払予定 |
| 支払日 | vehicle_progress | payment_date | 振込/支払完了 |
| キャンセル日 | vehicle_progress | transaction_status | キャンセル判定 |
| 未対応アラート | vehicle_alerts | raw条件 | 既存アラート参考 |

## 3. 販売契約XLSX

読み込み条件:

- ヘッダー行: 1行目
- 重要キー: `車台番号`
- 補助キー: `契約番号`, `JOCAR車両No`

| XLSX列 | TJOSテーブル | TJOSカラム | 用途 |
|---|---|---|---|
| 車台番号 | vehicles | chassis_number | 車両キー |
| JOCAR車両No | vehicles | vehicle_code | 販売側車両番号 |
| 契約番号 | delivery_applications | note/raw_data | 販売契約キー |
| 契約日時 | delivery_applications | created_at相当/raw_data | 契約日時 |
| 顧客名 | delivery_applications | customer_name | 納車申請の顧客 |
| メーカー + 車名 | delivery_applications | car_name | 納車申請の車名 |
| 販売価格合計 | delivery_applications | sale_price | 販売価格 |
| 入金期限日 | delivery_applications | raw_data | 入金期限 |
| 入金日 | delivery_applications | payment_completed | 入金完了判定 |
| 書類受領予定日 | delivery_applications | raw_data | 書類予定 |
| 書類受領日 | delivery_applications | document_completed | 書類完了判定 |
| 整備完了予定日 | delivery_applications | raw_data | 整備予定 |
| 整備完了完了日 | delivery_applications | maintenance_completed | 整備完了判定 |
| 名義変更完了日 | delivery_applications | name_change_completed | 名変完了判定 |
| 納車予定日 | delivery_applications | desired_delivery_date | 希望/予定納車日 |
| 納車日 | delivery_applications | completed_at相当 | 納車済判定 |
| ステータス | delivery_applications | status | 契約済/納車済/キャンセル |
| 店舗 | delivery_applications | store_id / sales_department_id | 店舗・営業部 |
| 担当者 | delivery_applications | applicant_id候補/raw_data | 販売担当 |

## 4. ステータス変換

### 買取契約ステータス

| 元ステータス | vehicle_progress.transaction_status |
|---|---|
| 契約済 | in_progress |
| 完了 | completed |
| キャンセル | cancelled |

### 査定結果

| 元結果 | 扱い |
|---|---|
| 成約 | vehicles / vehicle_progress に反映 |
| 他社契約 | raw_dataには保存。進捗対象からは原則除外 |
| 検討中 | raw_dataには保存。必要なら見込み管理へ |
| 下取り | purchase_type に保存候補 |

### 販売契約ステータス

| 元ステータス | delivery_applications.status |
|---|---|
| 契約済 | draft |
| 納車済 | completed |
| キャンセル | cancelled |

## 5. アラート抽出に使える条件

| アラート | ソース | 条件 |
|---|---|---|
| 入庫予定日超過 | 買取契約 | 車両受領予定日 < 今日、かつ車両受領日が空 |
| 書類予定日超過 | 買取契約/販売契約 | 書類受領予定日 < 今日、かつ書類受領日が空 |
| 支払予定日超過 | 買取契約 | 支払予定日 < 今日、かつ支払日が空 |
| 入金未完了 | 販売契約 | 入金期限日 < 今日、かつ入金日が空 |
| 整備未完了 | 販売契約 | 整備完了予定日 < 今日、かつ整備完了完了日が空 |
| 名変未完了 | 販売契約 | 納車予定日が近い、かつ名義変更完了日が空 |
| 納車予定日超過 | 販売契約 | 納車予定日 < 今日、かつ納車日が空 |
| 納車申請可能 | 販売契約 | 入金日、書類受領日、整備完了完了日、名義変更完了日がすべてあり、納車日が空 |

## 6. 取り込み処理の順番

1. ファイルアップロード。
2. `vehicle_imports` に取り込み単位を作成。
3. 文字コード・ヘッダー行を判定。
4. 全行を `vehicle_import_rows.raw_data` に保存。
5. `車台番号` を正規化。
6. `vehicles.normalized_chassis_number` で既存車両を検索。
7. 既存ありなら更新、なしなら追加。
8. `vehicle_progress` を作成または更新。
9. 販売契約は `delivery_applications` の下書きを作成または更新。
10. 差分を `audit_logs` に保存。
11. 取り込み結果件数を `vehicle_imports.summary` に保存。

## 7. 実装時の重要ルール

- 統合キーは全ソース共通で `車台番号`。
- 査定CSVは車両基本情報の入口として扱う。
- 買取契約は、お客様から買い取った契約情報、入庫予定、書類予定、支払予定を `vehicle_progress` に統合する。
- 販売契約は、その車両が売れた後の販売・入金・整備・名義変更・納車予定を統合する。
- 販売契約の `顧客名` は購入者なので、買取元顧客である `vehicles.customer_name` には上書きしない。
- 販売契約の販売価格は `vehicles.contract_amount` には上書きせず、`delivery_applications.sale_price` に保存する。
- 元データは `vehicles.raw_data.satei_csv`、`vehicles.raw_data.purchase_contract_xlsx`、`vehicles.raw_data.sales_contract_xlsx` のようにソース別で保持する。
