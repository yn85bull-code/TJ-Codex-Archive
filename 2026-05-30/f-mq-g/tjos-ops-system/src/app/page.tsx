const modules = [
  {
    title: "CSV取込",
    body: "査定CSV・買取契約・販売契約・F項目を取り込む入口です。",
    href: "/imports/vehicles",
  },
  {
    title: "車両進捗管理",
    body: "入庫、書類、振込、名変、所有権解除の進捗を一覧で確認します。",
    href: "/vehicles",
  },
  {
    title: "実績管理",
    body: "査定CSV・契約データから買取Q、販売Q、MQ、売上を集計します。",
    href: "/performance",
  },
  {
    title: "買取詳細",
    body: "査定・買取契約・入庫・書類・支払予定を車台番号で確認します。",
    href: "/purchase-details",
  },
  {
    title: "販売詳細",
    body: "販売契約、入金、書類、整備、名変、納車予定を確認します。",
    href: "/sales-details",
  },
  {
    title: "納車申請",
    body: "納車前チェック、申請、承認、差戻し、完了までの流れを管理します。",
    href: "/delivery-applications",
  },
  {
    title: "代車管理",
    body: "代車・営業車の貸出、返却、車検、保険、備品を管理します。",
    href: "/fleet",
  },
  {
    title: "CC予約管理",
    body: "コールセンターの出張査定予約を担当者とカレンダーへ連携します。",
    href: "/cc-reservations",
  },
  {
    title: "社員名簿",
    body: "採用、入社手続き、備品、アカウント、営業車管理を一元化します。",
    href: "/employees",
  },
  {
    title: "分析",
    body: "営業部別、店舗別、担当者別の実績や進捗を分析します。",
    href: "/analytics",
  },
  {
    title: "速報",
    body: "当日の成約、販売、納車、未対応アラートを速報で確認します。",
    href: "/bulletins",
  },
  {
    title: "日報",
    body: "営業スタッフの日報入力と確認を行います。",
    href: "/daily-reports",
  },
  {
    title: "設定",
    body: "権限、マスタ、CSV取込ルール、通知設定を管理します。",
    href: "/settings",
  },
];

export default function HomePage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">TJOS</h1>
          <p className="muted">
            中古車買取・販売・在庫・人事をつなぐ業務オペレーションシステムです。
          </p>
        </div>
      </div>

      <div className="grid grid-3">
        {modules.map((module) => (
          <a className="panel module-card" key={module.href} href={module.href}>
            <h2>{module.title}</h2>
            <p className="muted">{module.body}</p>
          </a>
        ))}
      </div>
    </>
  );
}
