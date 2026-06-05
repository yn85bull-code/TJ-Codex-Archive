# TJOS MVP 実装順序

## フェーズ1: 基盤

1. Supabaseプロジェクト作成
2. `supabase/schema.sql` 適用
3. Supabase Auth Googleログイン設定
4. `users`, `sales_departments`, `stores` の初期投入
5. RLS確認
6. Next.js App Router基本レイアウト作成

## フェーズ2: 車両進捗管理

1. 車両一覧 `/vehicles`
2. 検索条件
3. 車両詳細 `/vehicles/[id]`
4. 入庫/書類/振込ステータス編集
5. `vehicle_status_logs`
6. `audit_logs`
7. アラート抽出
8. 担当者別/拠点別/営業部別未対応

## フェーズ3: CSV取込

1. CSVアップロード画面
2. ヘッダー確認
3. `vehicle_csv_mappings`
4. 車台番号正規化
5. upsert処理
6. エラー行表示
7. 件数サマリー
8. 監査ログ

## フェーズ4: 納車申請

1. 申請一覧
2. 申請作成
3. 必須条件チェック
4. 申請詳細
5. 本部承認
6. 差戻し
7. 承認ログ
8. 通知

## フェーズ5: 代車・営業車

1. 代車/営業車一覧
2. 車両詳細
3. 貸出登録
4. 返却登録
5. 期間重複チェック
6. Google Calendar連携
7. 返却日通知

## 最初に実装する画面

1. `/vehicles`
2. `/vehicles/[id]`
3. `/imports/vehicles`
4. `/delivery-applications`
5. `/delivery-applications/[id]`
6. `/fleet`
7. `/fleet/[id]`

## パフォーマンス方針

- 一覧はページネーション
- 検索はindexに乗る項目を優先
- 車台番号は正規化列で検索
- CSV取込は画面を固めず、取込履歴で進捗確認
- 詳細画面のみ関連ログを取得

