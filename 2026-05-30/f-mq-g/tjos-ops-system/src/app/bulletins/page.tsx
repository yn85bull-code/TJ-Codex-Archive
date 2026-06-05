export default function BulletinsPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">速報</h1>
          <p className="muted">
            当日の取込結果、成約、販売、納車、期限超過を速報として表示していきます。
          </p>
        </div>
      </div>

      <section className="panel">
        <h2 style={{ marginTop: 0 }}>準備中</h2>
        <p className="muted">
          データ統合後、今日動いた車両・未対応アラート・売上速報をここにまとめます。
        </p>
      </section>
    </>
  );
}
