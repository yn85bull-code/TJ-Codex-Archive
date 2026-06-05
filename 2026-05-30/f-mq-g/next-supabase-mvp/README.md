# 中古車業務Webアプリ MVP

既存のGoogleスプレッドシート/GAS運用を、Next.js + Supabaseへ移行するためのMVP雛形です。

## MVP範囲

- ログイン
- 在庫管理一覧/詳細
- 車台番号検索
- ステータス更新
- 編集ログ
- 営業部別集計ダッシュボード
- 商品販売在庫一覧/詳細
- 納車申請の下書き

## 技術構成

- Next.js App Router
- TypeScript
- Supabase Auth
- Supabase PostgreSQL
- Supabase RLS
- Server Actions

## 重要な設計方針

- `chassis_number` を重要キーとして扱います。
- CSV移行期間を想定し、主要テーブルに `source_sheet` / `source_row_number` / `raw_data` を持たせます。
- 全編集は `audit_logs` に保存します。
- 納車申請は `delivery_requests` と `delivery_approval_logs` に履歴を残します。
- スプレッドシートとの併用期間は、CSVインポートで `import_batches` / `raw_import_rows` に取り込み、業務テーブルへ反映します。

## ファイル構成

- `supabase/schema.sql`：CREATE TABLE、RLS、トリガー、ポリシー
- `docs/architecture.md`：画面、API、権限、移行方針
- `src/`：Next.js MVPコード

## セットアップ

```bash
cp .env.example .env.local
npm install
npm run dev
```

`.env.local` に Supabase URL と anon key を設定してください。

