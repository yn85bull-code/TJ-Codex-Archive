export default function EmployeesPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">社員名簿</h1>
          <p className="muted">
            採用面接から入社手続き、備品・アカウント・営業車管理まで一元管理する画面です。
          </p>
        </div>
      </div>

      <div className="grid grid-3">
        <section className="panel">
          <h2>採用・面接</h2>
          <p className="muted">
            応募者、履歴書、面接チェックシート、面接評価を管理します。
          </p>
        </section>
        <section className="panel">
          <h2>入社手続き</h2>
          <p className="muted">
            雇用契約書、必要書類案内、顔写真、Googleアカウント、LINE WORKS等を管理します。
          </p>
        </section>
        <section className="panel">
          <h2>備品・退職返却</h2>
          <p className="muted">
            支給携帯、備品、営業車、退職時返却を管理します。
          </p>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 14 }}>
        <h2 style={{ marginTop: 0 }}>社員一覧</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>氏名</th>
                <th>所属</th>
                <th>店舗</th>
                <th>役職</th>
                <th>入社日</th>
                <th>支給携帯</th>
                <th>Google</th>
                <th>ステータス</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={8} className="muted">
                  次の実装で社員マスタ・応募者・備品データを接続します。
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
