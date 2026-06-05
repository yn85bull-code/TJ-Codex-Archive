# Tauros OS GAS Dashboard

既存GoogleスプレッドシートをDBとして扱う、閲覧専用GAS Webアプリです。

## 追加するGASファイル

- `Code_TaurosOS.gs`

## 追加するHTMLファイル

- `CommonSidebar.html`
- `DashboardTop.html`
- `DashboardAlerts.html`
- `DashboardDept.html`
- `DashboardStore.html`
- `DashboardPersonal.html`
- `DashboardTarget.html`
- `DashboardProfit.html`
- `DashboardExpense.html`
- `DashboardNoAccess.html`

## URL

- `/exec?page=top`
- `/exec?page=alerts`
- `/exec?page=dept`
- `/exec?page=store`
- `/exec?page=personal`
- `/exec?page=target`
- `/exec?page=profit`
- `/exec?page=expense`

## 前提シート

- `個人別集計`
- `店舗別集計`
- `営業部別集計`
- `在庫管理`
- `商品販売在庫一覧`
- `ユーザー権限`
- `通知ログ` はメール送信時に自動作成

## ユーザー権限シート

1行目:

```text
メール	氏名	権限	営業部	店舗
```

権限:

- `管理者`
- `本部`
- `営業部長`
- `店舗責任者`
- `一般`

## 導入手順

1. Apps Scriptに `Code_TaurosOS.gs` の中身を追加
2. 上記HTMLファイルを同名で作成して貼り付け
3. 既存 `doGet(e)` を `Code_TaurosOS.gs` の統合版に寄せる
4. `ユーザー権限` シートを作成
5. 自分のメールを `管理者` で登録
6. `getTaurosBootstrap` を実行して承認
7. Webアプリを新バージョンでデプロイ

## 通知

毎朝9時トリガーを作る場合:

```js
createTaurosDailyAlertTrigger()
```

手動送信テスト:

```js
sendTaurosDailyAlertEmails()
```

## 拡張方針

- 編集機能はこのモジュールには入れない
- 将来Next.js/Supabaseへ移行する時は、`getTauros*Dashboard` の戻り値をAPIレスポンス設計として流用する
- アラートは手動消込ではなく、シート上の条件解消で非表示になる

