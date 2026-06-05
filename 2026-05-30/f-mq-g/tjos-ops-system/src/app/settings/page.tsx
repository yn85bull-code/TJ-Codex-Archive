export default function SettingsPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">設定</h1>
          <p className="muted">
            権限、店舗、営業部、CSV取込ルール、通知設定を管理する画面を追加していきます。
          </p>
        </div>
      </div>

      <section className="panel">
        <h2 style={{ marginTop: 0 }}>準備中</h2>
        <p className="muted">
          まずは表示用の入口だけ作成しています。権限設定とマスタ管理は次の段階で実装します。
        </p>
      </section>
    </>
  );
}
