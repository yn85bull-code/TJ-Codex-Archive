# Cybozu LINE Bot

個人用のサイボウズ Office / LINE / Gmail 連携プロジェクトです。

## 接続テスト

`.env.example` をコピーして `.env` を作り、APIトークンを設定します。

```powershell
node scripts/test-cybozu-user-api.mjs
```

成功すると、User APIから取得できたユーザー情報の一部を表示します。

## 予定取得テスト

サイボウズ Officeの個人設定からiCalendar URLを発行し、`.env` の `CYBOZU_ICAL_URL` に設定します。

```powershell
node scripts/test-cybozu-ical.mjs
```

成功すると、取得できた予定件数と今日の予定を表示します。

## ワークフロー精査

申請本文、コメント、添付ファイルのテキストを集めたJSONを作り、数値の一致/相違をレポート化します。

未処理一覧から最大5件を精査します。`.env` に `CYBOZU_LOGIN_NAME` と `CYBOZU_PASSWORD` を設定すると、ログイン画面が出た場合に自動ログインします。

```powershell
node scripts/audit-cybozu-workflows.mjs
```

特定のワークフローIDだけを精査する場合:

```powershell
node scripts/audit-cybozu-workflows.mjs --wid 230586
```

```powershell
node scripts/audit-workflow-json.mjs path\to\workflow.json
```

PDF添付の文字抽出には次を使います。

```powershell
python scripts/extract-pdf-text.py input.pdf output.txt
```

## LINEコマンド判定

LINEからの自然な返答を、承認・差し戻し・確認に分類します。

```powershell
node scripts/test-line-command-intent.mjs
```

承認系: `OK`, `OK!`, `いいよ`, `承認`, `決裁`, `通して`

差し戻し系: `NG`, `だめ`, `ダメ`, `却下`, `差し戻し`

未承認確認: `未承認チェック`, `確認`, `精査`

申請レポートにリプライすると、そのNoを対象にします。直接指定する場合は `OK 5775` や `だめ 5776` のように送ります。

一括承認:

- `全部承認` / `全件承認`: 最新レポート内の全件を承認します。OK/NG/CHECKすべて対象です。
- `OKのみ承認` / `OKだけ承認`: 最新レポート内のOK判定だけ承認します。NG/CHECKはスキップします。
- `全部強制承認`: `全部承認` と同じく、最新レポート内の全件を承認します。
- `これ以外承認`: リプライ元の申請だけ除外して、最新レポート内の残りを承認します。
- `5785と5789以外は承認`: 指定No以外を承認します。
- `5785と5789は承認`: 指定Noだけ承認します。

## ワークフロー処理

LINE Botから使う実処理スクリプトです。まずは `--dry-run` でボタン検出だけ確認します。

```powershell
node scripts/act-cybozu-workflow.mjs --action approve --no 5775 --dry-run
node scripts/act-cybozu-workflow.mjs --action sendback --no 5776 --dry-run
```

`--dry-run` を外すと、サイボウズ上で実際に承認/決裁または差し戻しを実行します。

## LINE Botサーバー

`.env` に `LINE_CHANNEL_SECRET` と `LINE_CHANNEL_ACCESS_TOKEN` を設定してから起動します。

```powershell
node scripts/line-bot-server.mjs
```

ローカル確認:

```powershell
curl http://localhost:8787/health
```

新規申請通知は標準で30秒ごとに未処理一覧を確認します。初回は現在の未処理を基準として記録し、その後に増えた申請だけLINEへ通知します。通知先は、Botに最後に話しかけたLINEユーザーです。

通知コマンド:

- `通知状況`: 通知先と基準作成状態を確認します。
- `通知リセット`: 現在の未処理一覧を通知済み扱いにして、ここから新規分だけ通知します。
- `通知チェック`: 5分待たずに新規申請を今すぐ確認します。

通知を止める場合は `.env` に `LINE_WORKFLOW_NOTIFY_INTERVAL_MS=0` を設定します。
