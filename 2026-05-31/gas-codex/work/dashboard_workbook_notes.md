# 営業部ダッシュボード.xlsx 調査メモ

確認日: 2026-05-31
元ファイル: C:\Users\user\Downloads\営業部ダッシュボード.xlsx

## シート構成

- 営業部別集計: A1:ED50
- 買取本部DASH_DB: A1:AY8
- 販売本部DASH_DB: A1:M5
- 営業部DASH_DB: A1:CV8
- 営業部DASH_日別: A1:M1
- 営業部DASH_個人: A1:W1
- 営業部DASH_目標: A1:P1

## 買取本部DASH_DB

範囲: A1:AY8
行数: ヘッダー + 7営業部/区分

ヘッダー:

対象月, 更新日時, 営業部名, 買取情報数, 開示数, 査定Q, 買取Q, 成約CVR, 査定CVR, 買取情報成約率, AAQ, 商品Q, スクラップQ, 代車Q, AA比率, 商品比率, スクラップ比率, 代車比率, AA処理Q, AA未処理Q, AAMQ, AA純MQ, AA@, AA落札Q, AA流札Q, AA取消Q, AA翌月Q, スクラップ粗利, 買取キャンセルQ, キャンセル比率, ナビクル予約, ナビクル契約, ナビクル率, モータ予約, モータ契約, モータ率, 媒体C予約, 媒体C契約, 媒体C率, 媒体D予約, 媒体D契約, 媒体D率, 媒体E予約, 媒体E契約, 媒体E率, 媒体F予約, 媒体F契約, 媒体F率, 総予約, 総契約, 総成約

営業部名:

本部, サービス, 千葉営業部, 埼玉営業部, 神奈川営業部, 北関東営業部, 大阪営業部

## 営業部DASH_DB

範囲: A1:CV8
ヘッダー数: 100
買取本部DASH_DBの元になっている主要項目:

- 営業部名
- 買取情報数
- 開示数
- 査定台数実績
- 買取台数実績
- 査定CVR
- 買取成約CVR
- 買取情報成約率
- AA処理Q
- AA未処理Q
- AAMQ
- AA純MQ
- AA平均粗利
- AA@
- AA台数
- 展示台数
- スクラップ台数
- 代車台数
- 落札台数
- 流札台数
- 取消台数
- 翌月台数

## HTML/GAS改修時の注意

- HTML表示項目は買取本部DASH_DBの日本語ヘッダーと完全一致させる。
- 買取本部画面は getPurchaseHqDashboard(deptName) の戻り値 summary を表示する。
- 更新ボタンは buildPurchaseHqDashboardDb() を呼ぶ。
- 買取本部の部署プルダウンは getPurchaseHqDashboard の options/selectedDept を優先する。
- 営業部DASH_DBの旧項目名を直接HTMLで参照しない。

## 追加観察

- 営業部別集計シートはローカルExcel変換上、先頭プレビューに #NAME? が出ている。Google Sheets専用関数または未対応関数が含まれる可能性があるため、ロジック修正時はGAS側/Google Sheets側での確認が必要。
