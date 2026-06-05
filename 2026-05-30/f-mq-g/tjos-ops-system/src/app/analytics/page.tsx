export default function AnalyticsPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">分析</h1>
          <p className="muted">
            CSV取込データ、車両進捗、実績管理をもとに分析画面を追加していきます。
          </p>
        </div>
      </div>

      <section className="panel">
        <h2 style={{ marginTop: 0 }}>準備中</h2>
        <p className="muted">
          まずは査定CSV、買取契約、販売契約の統合精度を固めてから、営業部別・店舗別・担当者別の分析を表示します。
        </p>
      </section>
    </>
  );
}
