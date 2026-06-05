export default function CcReservationsPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">CC予約管理</h1>
          <p className="muted">
            コールセンターが取得した出張査定予約を、担当者・カレンダー・通知へつなぐ管理画面です。
          </p>
        </div>
      </div>

      <div className="grid grid-3">
        <section className="panel">
          <h2>予約管理</h2>
          <p className="muted">
            顧客名、電話番号、住所、車種、予約日時、注意事項を管理します。
          </p>
        </section>
        <section className="panel">
          <h2>担当者管理</h2>
          <p className="muted">
            予約担当者と査定担当者を分けて管理し、担当者ごとの予定を確認します。
          </p>
        </section>
        <section className="panel">
          <h2>連携予定</h2>
          <p className="muted">
            Googleカレンダー登録、GoogleマップURL生成、担当者通知、変更・キャンセル管理を追加します。
          </p>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 14 }}>
        <h2 style={{ marginTop: 0 }}>予約一覧</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>予約日時</th>
                <th>顧客名</th>
                <th>電話番号</th>
                <th>住所</th>
                <th>車種</th>
                <th>予約担当者</th>
                <th>査定担当者</th>
                <th>ステータス</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={8} className="muted">
                  次の実装で予約データ登録・カレンダー連携を追加します。
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
