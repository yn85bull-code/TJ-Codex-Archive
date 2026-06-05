# TJOS 設計書

## 1. 全体方針

TJOSは閲覧用ダッシュボードではなく、申請、承認、タスク、通知、履歴、書類、在庫、車両貸出、社員管理を動かすための業務システムです。

経営管理ダッシュボードとはDB連携できる余地を残しますが、TJOS本体は日々の実務処理を中心に設計します。

## 2. 業務モジュール構成

| 優先 | モジュール | 目的 |
|---|---|---|
| 1 | 車両進捗管理 | 買取車両の入庫、書類、振込、名変、所有権解除、アラートを一体管理 |
| 1 | 納車申請稟議承認 | 納車前チェック、申請、承認、差戻し、履歴管理 |
| 2 | 代車・営業車管理 | 貸出、返却、カレンダー、期限通知、修理履歴管理 |
| 2 | コールセンター予約 | 出張査定予約、Google Calendar、Google Maps、担当者通知 |
| 3 | 社員管理 | 応募、面接、入社、契約、備品、アカウント、退職返却 |
| 共通 | 通知基盤 | メール、Google Chat、LINE WORKS |
| 共通 | 監査ログ | 全編集、承認、CSV取込の履歴保存 |
| 共通 | ファイル管理 | 書類画像、車両写真、履歴書、契約書、事故写真をSupabase Storageへ保存 |

## 3. 画面一覧

### 車両進捗管理

- `/vehicles` 車両進捗一覧
- `/vehicles/[id]` 車両詳細
- `/vehicles/alerts` 期限アラート一覧
- `/vehicles/tasks/by-user` 担当者別未対応
- `/vehicles/tasks/by-store` 拠点別未対応
- `/vehicles/tasks/by-department` 営業部別未対応
- `/imports/vehicles` CSVアップロード
- `/imports/vehicles/[id]` CSV取込履歴詳細

### 納車申請稟議承認

- `/delivery-applications` 納車申請一覧
- `/delivery-applications/new` 納車申請作成
- `/delivery-applications/[id]` 納車申請詳細
- `/delivery-applications/approvals` 本部承認画面
- `/delivery-applications/returns` 差戻し一覧

### 代車・営業車管理

- `/fleet` 代車・営業車一覧
- `/fleet/[id]` 車両詳細
- `/fleet/reservations/new` 貸出登録
- `/fleet/returns` 返却登録
- `/fleet/calendar` 貸出カレンダー
- `/fleet/overdue` 返却超過一覧

### 予約・査定カレンダー

- `/reservations` 予約一覧
- `/reservations/new` 予約作成
- `/reservations/[id]` 予約詳細
- `/reservations/today` 本日予約

### 社員管理

- `/employees` 社員一覧
- `/employees/[id]` 社員詳細
- `/hr/applicants` 応募者一覧
- `/hr/onboarding` 入社手続き
- `/hr/assets` 備品管理

## 4. API設計

Next.js App Routerでは、まずServer Actionsを中心に実装します。外部連携やCSV取込など長い処理はRoute Handlerに切り出します。

| 処理 | パス/実装 | 内容 |
|---|---|---|
| 車両検索 | `GET /vehicles` | URL検索条件をSupabase queryへ変換 |
| 車両詳細 | `GET /vehicles/[id]` | 車両、進捗、書類、アラート、ログを取得 |
| 車両更新 | `updateVehicleProgress()` | 進捗更新、ステータスログ、監査ログ |
| CSV取込 | `POST /api/imports/vehicles` | CSV保存、行解析、upsert、取込履歴 |
| 納車申請作成 | `createDeliveryApplication()` | 必須条件チェック、下書き/申請 |
| 納車承認 | `approveDeliveryApplication()` | 本部承認、承認ログ、監査ログ |
| 納車差戻し | `returnDeliveryApplication()` | 理由保存、承認ログ、通知 |
| 貸出登録 | `createLoanerReservation()` | 重複チェック、カレンダー登録、通知 |
| 返却登録 | `returnLoanerVehicle()` | 返却ログ、車両ステータス更新 |

## 5. 権限設計

| 権限 | 閲覧 | 編集 |
|---|---|---|
| 管理者 | 全件 | 全編集、全承認、マスタ管理 |
| 本部 | 全件 | 納車承認、車両進捗一部、書類/アラート |
| 営業部長 | 自営業部 | 自営業部案件の確認、限定更新 |
| 店舗責任者 | 自店舗 | 自店舗案件の確認、限定更新 |
| 一般営業 | 自分の担当案件 | 自分の申請、メモ、予約確認 |
| 事務 | 書類/入庫/振込中心 | 書類、入庫、振込の一部編集 |
| 経理 | 振込/支払/経費中心 | 振込、支払、経費確認 |
| 人事 | 社員管理 | 社員、応募者、備品、アカウント |

DBのRLSで閲覧範囲を守り、アプリ側で編集可能フィールドをさらに制御します。

## 6. 車両進捗管理設計

中心テーブルは `vehicles` と `vehicle_progress` です。

- `vehicles`: 車両の基本情報、営業部、店舗、担当、顧客、車種、車台番号、契約金額
- `vehicle_progress`: 入庫、書類、振込、名変、所有権解除、取引ステータス
- `vehicle_required_documents`: 必要書類と受領状況
- `vehicle_alerts`: 条件を満たす間だけ表示するアラート
- `vehicle_status_logs`: ステータス変更履歴
- `vehicle_document_logs`: 書類対応履歴
- `vehicle_imports`: CSV取込単位
- `vehicle_import_rows`: CSV取込の各行結果
- `vehicle_csv_mappings`: CSVヘッダーとDB項目の対応

## 7. アラート設計

アラートは永続化テーブル `vehicle_alerts` に保存できますが、画面表示時に最新条件で再計算する設計も可能です。

基本方針:

- 条件を満たすと `is_active = true`
- 条件が解消されたら `is_active = false`, `resolved_at` を保存
- 手動消込ではなく、入庫日、書類受領日、振込日などの入力で自動解消

主な条件:

- 入庫予定日5日前、前日、当日、超過
- 書類予定日3日前、当日、超過、未回収、不足書類あり
- 振込予定日3日前、当日、超過
- APPフィールド入力漏れ
- 査定相違即確認
- 名義変更期限超過
- 所有権解除未完了、期限超過

## 8. CSVアップロード設計

1. CSVをSupabase Storageへ保存
2. `vehicle_imports` を作成
3. ヘッダーを `vehicle_csv_mappings` に照合
4. 各行を `vehicle_import_rows` へ保存
5. 車台番号を正規化
6. `vehicles.normalized_chassis_number` で既存照合
7. 既存なら更新、新規なら追加
8. 差分を `before_data` / `after_data` に保存
9. `audit_logs` にCSV取込ログを保存
10. 件数サマリーを画面表示

## 9. 納車申請設計

中心テーブル:

- `delivery_applications`
- `delivery_application_checks`
- `delivery_approval_logs`
- `delivery_application_comments`
- `delivery_required_items`

申請時チェック:

- 入金完了
- 経費確認
- 名義変更確認
- 整備完了
- 書類完了
- 所有権解除確認
- 保証/付帯確認
- 納車日入力

不足項目は `missing_requirements` に保存します。

## 10. 代車・営業車設計

中心テーブル:

- `fleet_vehicles`
- `loaner_reservations`
- `loaner_return_logs`
- `fleet_calendar_events`
- `fleet_notifications`
- `fleet_maintenance_logs`
- `fleet_accident_logs`
- `fleet_cards`

貸出登録では同一車両の予約期間重複をチェックします。

## 11. Google Calendar / Maps連携

Google Calendar:

- 予約作成時にイベント作成
- 変更時にイベント更新
- キャンセル時に削除またはキャンセル状態へ更新
- event_idをDBに保存

Google Maps:

- 住所からGoogle Maps検索URLを生成
- 将来はGeocoding APIで緯度経度保存も可能

## 12. 経営管理DBとの将来連携

TJOSは業務イベントを正として保存します。

将来の経営管理DBは以下から集計します。

- `vehicles`
- `vehicle_progress`
- `delivery_applications`
- `fleet_vehicles`
- `loaner_reservations`
- `audit_logs`

連携方法:

- Supabase View
- scheduled aggregation
- BI用readonly schema
- CSV export

