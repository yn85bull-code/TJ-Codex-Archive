# 営業部ダッシュボードWEB

前回の重いTauros OSダッシュボードと違い、Web表示時に巨大な元シートを読みません。

## 追加ファイル

- `Code_SalesDeptDashboard.gs`
- `SalesDeptDashboard.html`

## 作成される軽量DBシート

- `営業部DASH_DB`
- `営業部DASH_日別`
- `営業部DASH_個人`
- `営業部DASH_目標`

## 主な関数

- `createSalesDeptDashboardSheets()`
- `buildSalesDeptDashboardDb()`
- `buildSalesDeptDailyDb()`
- `buildSalesDeptPersonalDb()`
- `buildSalesDeptDashboardAllDbs()`
- `getSalesDeptOptions()`
- `getSalesDeptDashboard(deptName)`
- `getSalesDeptDaily(deptName)`
- `getSalesDeptMembers(deptName)`
- `getTargetSettings(deptName)`
- `createSalesDeptDashboardRefreshTrigger()`

## 導入手順

1. Apps Scriptに `Code_SalesDeptDashboard.gs` を追加
2. HTMLファイル `SalesDeptDashboard` を追加
3. 既存 `doGet(e)` に `page=salesDeptDashboard` の分岐を統合
4. `createSalesDeptDashboardSheets()` を実行
5. `営業部DASH_目標` に目標値を入力
6. `buildSalesDeptDashboardAllDbs()` を実行
7. Webアプリを新バージョンでデプロイ
8. `/exec?page=salesDeptDashboard` で開く

## 速度設計

- Web表示時は `営業部DASH_*` だけ読む
- 元シート集計は手動更新ボタンまたは時間トリガーで実行
- カレンダーは `営業部DASH_日別` の当月分のみ
- 個人実績は `営業部DASH_個人` の選択営業部のみ
- 画面側は営業部1件分だけ描画

## 時間トリガー案

`createSalesDeptDashboardRefreshTrigger()` を1回実行すると、1時間ごとにDASH DBを更新します。

CSV貼り付け直後に確実に更新したい場合は、既存同期メニューの最後に `buildSalesDeptDashboardAllDbs()` を呼ぶのが理想です。

## 今後の拡張

- 店舗別DASH_DB
- 個人別DASH_DB
- 全社TOP_DASH_DB
- アラートDASH_DB
- 管理者用目標入力画面
- Next.js + Supabase移行時はDASH系シートをそのままAPIレスポンス設計に転用できます。

