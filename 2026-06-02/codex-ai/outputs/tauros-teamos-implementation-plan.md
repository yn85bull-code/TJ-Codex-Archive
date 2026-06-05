# Tauros TeamOS 実装計画

## 1. 全体アーキテクチャ

Tauros TeamOSは、チーム・部門・担当者単位で課題、タスク、進捗、承認、コメント、履歴を管理するWebアプリ。

- Frontend: Next.js App Router
- UI: Tailwind CSS + shadcn/ui
- DB: Supabase PostgreSQL
- Auth: Supabase Auth / Google Login
- Storage: Supabase Storage
- Tables: TanStack Table
- Forms: React Hook Form + Zod
- Charts: Recharts
- Deploy: Vercel
- Future AI: OpenAI API
- Future integrations: Gmail, LINE, kintone, Garoon, Cybozu Office

AI Secretaryは別モジュールとして後から接続する。TeamOS側には `external_sources`, `external_messages`, `ai_suggestions`, `ai_action_logs` を先に用意し、AI提案は人間承認後に正式な課題・タスクへ変換する。

## 2. DB設計

主要領域:

- 組織・ユーザー: `profiles`, `departments`, `teams`, `team_members`, `roles`, `permissions`
- 課題・タスク: `issues`, `tasks`, `subtasks`, `checklists`, `comments`, `attachments`
- 承認: `approvals`, `approval_steps`, `approval_histories`
- 通知: `notifications`
- 外部連携/AI準備: `external_sources`, `external_messages`, `ai_suggestions`, `ai_action_logs`
- 監査ログ: `audit_logs`

## 3. RLS方針

- `admin`: 全件閲覧・編集可能
- `executive`: 全件閲覧可能、重要承認が可能
- `department_manager`: 自部門の課題・タスクを閲覧/管理
- `team_manager`: 自チームの課題・タスクを閲覧/管理
- `member`: 自分が作成者、担当者、承認者、または所属チーム共有のものを閲覧
- `viewer`: 許可された範囲のみ閲覧

すべての重要操作は `audit_logs` に記録する。

## 4. 画面一覧

- Dashboard: 自分の未完了、期限超過、承認待ち、チーム進捗、高優先度、今日/今週のタスク
- Issues: 課題一覧、検索、フィルター、作成、詳細、編集、コメント、タスク化、承認申請
- Tasks: 一覧、カンバン、担当者別、期限別、Status別、作成、編集、完了報告
- Approvals: 承認待ち、申請中、差戻し、承認済み、却下
- Inbox: 将来AI Secretary連携用の受け皿
- Teams: チーム、部門、メンバー、役職、権限、承認者
- Settings: ユーザー、権限、通知、外部連携、AI連携、承認ルール

## 5. ルーティング設計

- `/login`
- `/app`
- `/app/issues`
- `/app/issues/new`
- `/app/issues/[id]`
- `/app/tasks`
- `/app/tasks/new`
- `/app/tasks/[id]`
- `/app/approvals`
- `/app/inbox`
- `/app/teams`
- `/app/settings`

## 6. コンポーネント設計

- `AppShell`
- `Sidebar`
- `Topbar`
- `KpiCard`
- `StatusBadge`
- `PriorityBadge`
- `IssueTable`
- `IssueForm`
- `IssueDetail`
- `TaskTable`
- `TaskKanban`
- `TaskForm`
- `ApprovalList`
- `ApprovalActions`
- `CommentThread`
- `AttachmentList`
- `AuditLogList`
- `NotificationList`
- `MemberTable`
- `PermissionMatrix`

## 7. MVP実装順序

1. Next.jsプロジェクト作成
2. Tailwind CSS / shadcn/ui導入
3. Supabase接続
4. DB SQL適用
5. Supabase Auth / Google Login
6. AppShell / Sidebar / Dashboard
7. Profiles / Departments / Teams / Members
8. Issues CRUD
9. Tasks CRUD
10. Comments / Attachments
11. Approvals
12. Audit logs
13. In-app notifications
14. Inbox画面とAI連携用DB
15. RLS調整
16. Vercel公開準備

## 8. 必要な環境変数

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_APP_URL=
```

将来追加:

```env
OPENAI_API_KEY=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
LINE_CHANNEL_ACCESS_TOKEN=
LINE_CHANNEL_SECRET=
KINTONE_BASE_URL=
KINTONE_API_TOKEN=
GAROON_BASE_URL=
CYBOZU_OFFICE_BASE_URL=
```

## 9. Next.jsプロジェクト構成

```text
app/
  login/
  app/
    page.tsx
    issues/
    tasks/
    approvals/
    inbox/
    teams/
    settings/
components/
  app-shell/
  dashboard/
  issues/
  tasks/
  approvals/
  comments/
  teams/
  ui/
lib/
  supabase/
  auth/
  rls/
  audit/
  constants/
types/
  database.ts
supabase/
  migrations/
```

## 10. 将来AI Secretary連携ポイント

- `ai_suggestions` にAI提案を保存
- `external_sources` にGmail/LINE/Cybozuなどの接続元を保存
- `external_messages` に外部メッセージ/通知を保存
- AI提案は `pending` で作成し、人間が承認してから `issues` または `tasks` に変換
- 変換時は `audit_logs` にAI提案由来であることを記録
- 個人情報はInbox/AI Secretary側に閉じ、TeamOS共有範囲へ出す時は承認を必須にする

## 今日中の到達目標

2026-06-03中に現実的にできる範囲:

- 設計資料
- Supabase SQL初版
- 画面構成/ルーティング設計
- 静的またはローカル保存の動くMVP画面
- Next.jsプロジェクトの雛形

今日中に本番運用レベルまで完成するには難しいもの:

- Googleログインの実接続
- Supabase本番DB/RLSの完全検証
- Vercel公開
- 複数ユーザー権限の実運用テスト
- ファイル添付の本番Storage接続
- Gmail/LINE/サイボウズ実連携
