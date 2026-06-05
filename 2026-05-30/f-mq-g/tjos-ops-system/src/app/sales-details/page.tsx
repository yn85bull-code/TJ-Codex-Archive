import type { CSSProperties } from "react";
import { dateText, statusLabel, yen } from "@/lib/format";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import {
  displayChassis,
  groupName,
  hasSource,
  moneyFrom,
  rawValue,
  type NamedMaster,
  type ProgressRow,
  type VehicleListRow,
} from "@/lib/vehicle-display";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type DeliveryApplication = {
  vehicle_id: string | null;
  sales_vehicle_chassis_number: string | null;
  status: string | null;
  desired_delivery_date: string | null;
  sale_price: number | string | null;
  payment_completed: boolean | null;
  document_completed: boolean | null;
  maintenance_completed: boolean | null;
  name_change_completed: boolean | null;
  completed_at?: string | null;
};

type MetricBar = {
  label: string;
  value: string;
  percent: number;
  tone?: "red" | "black" | "blue" | "green" | "yellow" | "purple" | "pink";
  sub?: string;
};

export default async function SalesDetailsPage() {
  const supabase = createSupabaseServiceClient();
  const [
    { data: vehicles, error },
    progressResult,
    departmentsResult,
    storesResult,
    deliveryResult,
  ] = await Promise.all([
    supabase
      .from("vehicles")
      .select(
        "id, chassis_number, customer_name, car_name, grade, purchase_staff_name, contract_amount, sales_department_id, store_id, raw_data",
      )
      .order("updated_at", { ascending: false })
      .limit(800),
    supabase
      .from("vehicle_progress")
      .select(
        "vehicle_id, transaction_status, payment_status, document_status, name_change_status, payment_due_date, payment_date, document_due_date, document_received_date, name_change_due_date",
      ),
    supabase.from("sales_departments").select("id, name"),
    supabase.from("stores").select("id, name, sales_department_id"),
    supabase
      .from("delivery_applications")
      .select(
        "vehicle_id, sales_vehicle_chassis_number, status, desired_delivery_date, sale_price, payment_completed, document_completed, maintenance_completed, name_change_completed, completed_at",
      ),
  ]);

  if (error) {
    return (
      <section className="panel">
        <h1 className="page-title">販売詳細</h1>
        <p className="muted">データ取得中にエラーが発生しました。</p>
        <p>{error.message}</p>
      </section>
    );
  }

  const rows = (vehicles || []) as VehicleListRow[];
  const salesRows = rows.filter((row) => hasSource(row, "sales_contract_xlsx"));
  const progressByVehicle = mapByVehicle((progressResult.data || []) as ProgressRow[]);
  const departments = mapById((departmentsResult.data || []) as NamedMaster[]);
  const stores = mapById((storesResult.data || []) as NamedMaster[]);
  const deliveryByVehicle = buildDeliveryMap((deliveryResult.data || []) as DeliveryApplication[]);

  const inventoryCount = Math.max(rows.length - salesRows.length, 0);
  const salesCount = salesRows.length;
  const totalSalesAmount = sumSalesAmount(salesRows, deliveryByVehicle);
  const deliveredCount = salesRows.filter((row) => isDeliveryDone(deliveryByVehicle.get(row.id))).length;
  const undeliveredCount = Math.max(salesRows.length - deliveredCount, 0);
  const paymentDone = salesRows.filter((row) => paymentDoneFor(row, progressByVehicle, deliveryByVehicle)).length;
  const documentDone = salesRows.filter((row) => documentDoneFor(row, progressByVehicle, deliveryByVehicle)).length;
  const maintenanceDone = salesRows.filter((row) => deliveryByVehicle.get(row.id)?.maintenance_completed).length;
  const nameChangeDone = salesRows.filter((row) => nameChangeDoneFor(row, progressByVehicle, deliveryByVehicle)).length;
  const nextDelivery = salesRows.filter((row) => futureDate(deliveryByVehicle.get(row.id)?.desired_delivery_date)).length;
  const currentMonthDelivery = salesRows.filter((row) =>
    isCurrentMonth(deliveryByVehicle.get(row.id)?.desired_delivery_date),
  ).length;
  const optionMetrics = buildOptionMetrics(salesRows);
  const totalOptionMq = optionMetrics.reduce((total, item) => total + item.amount, 0);
  const storeSummaries = buildStoreSummaries(salesRows, stores, deliveryByVehicle);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">販売詳細</h1>
          <p className="muted">
            販売契約・納車申請をもとに、販売台数、売上、入金、書類、整備、登録、納車の進捗を確認します。
          </p>
        </div>
        <a className="button" href="/imports/vehicles">
          販売データを取り込む
        </a>
      </div>

      {!salesRows.length ? (
        <section className="panel import-success" style={{ marginBottom: 14 }}>
          <h2>販売契約データはまだ未取込です。</h2>
          <p>
            販売契約XLSXをCSV取込から投入すると、販売台数・売上・入金・書類・納車予定がこの画面に反映されます。
          </p>
        </section>
      ) : null}

      <section className="detail-dashboard">
        <div className="detail-section-title">販売実績詳細</div>
        <div className="detail-hero-grid">
          <HeroMetric
            label="在庫台数"
            value={`${inventoryCount}台`}
            badgeLabel="販売比率"
            badgeValue={rateText(salesCount, rows.length)}
            footer={[
              ["未入庫含む", `${rows.length}台`],
              ["未納車", `${undeliveredCount}台`],
            ]}
          />
          <HeroMetric
            label="販売台数"
            value={`${salesCount}台`}
            badgeLabel="売上"
            badgeValue={`￥${yen(totalSalesAmount)}`}
            footer={[
              ["当月納車", `${currentMonthDelivery}台`],
              ["平均単価", `￥${yen(avg(totalSalesAmount, salesCount))}`],
            ]}
          />
        </div>

        <div className="detail-grid two">
          <section className="detail-block">
            <BlockTitle title="在庫・納車状況" />
            <BarList
              bars={[
                bar("在庫台数", inventoryCount, rows.length, `${inventoryCount}台`, "black"),
                bar("販売済", salesCount, rows.length, `${salesCount}台`),
                bar("納車済", deliveredCount, salesCount, `${deliveredCount}台`, "blue"),
                bar("未納車", undeliveredCount, salesCount, `${undeliveredCount}台`, "red"),
              ]}
            />
          </section>
          <section className="detail-block">
            <BlockTitle title="販売・納車実績" />
            <div className="detail-mini-grid">
              <MiniMetric label="受注Q" value={`${salesCount}台`} />
              <MiniMetric label="納車Q" value={`${deliveredCount}台`} />
              <MiniMetric label="翌月以降納車" value={`${nextDelivery}台`} />
              <MiniMetric label="販売平均@" value={`￥${yen(avg(totalSalesAmount, salesCount))}`} />
            </div>
          </section>
        </div>

        <div className="detail-grid four">
          <StatusPanel
            title="入金"
            main={`${paymentDone}台`}
            rows={[bar("完了", paymentDone, salesCount, `${paymentDone}台`), bar("未完了", salesCount - paymentDone, salesCount, `${Math.max(salesCount - paymentDone, 0)}台`, "black")]}
          />
          <StatusPanel
            title="書類"
            main={`${documentDone}台`}
            rows={[bar("完了", documentDone, salesCount, `${documentDone}台`), bar("未完了", salesCount - documentDone, salesCount, `${Math.max(salesCount - documentDone, 0)}台`, "black")]}
          />
          <StatusPanel
            title="整備"
            main={`${maintenanceDone}台`}
            rows={[bar("完了", maintenanceDone, salesCount, `${maintenanceDone}台`, "blue"), bar("未完了", salesCount - maintenanceDone, salesCount, `${Math.max(salesCount - maintenanceDone, 0)}台`, "black")]}
          />
          <StatusPanel
            title="登録"
            main={`${nameChangeDone}台`}
            rows={[bar("完了", nameChangeDone, salesCount, `${nameChangeDone}台`, "green"), bar("未完了", salesCount - nameChangeDone, salesCount, `${Math.max(salesCount - nameChangeDone, 0)}台`, "black")]}
          />
        </div>

        <section className="detail-block">
          <BlockTitle title="付帯MQ構成" />
          <div className="detail-big-strip">
            <span>付帯MQ合計</span>
            <strong>￥{yen(totalOptionMq)}</strong>
          </div>
          <div className="option-stack">
            {optionMetrics.map((item) => (
              <div
                className={`option-stack-segment ${item.tone}`}
                key={item.label}
                style={{ "--bar-width": `${percent(item.amount, totalOptionMq)}%` } as CSSProperties}
                title={`${item.label} ￥${yen(item.amount)}`}
              />
            ))}
          </div>
          <div className="option-grid">
            {optionMetrics.map((item) => (
              <div className={`option-card ${item.tone}`} key={item.label}>
                <span>{item.label}</span>
                <strong>￥{yen(item.amount)}</strong>
                <small>
                  {item.count}件 / {rateText(item.amount, totalOptionMq)}
                </small>
              </div>
            ))}
          </div>
        </section>

        <div className="detail-grid two">
          <section className="detail-block">
            <BlockTitle title="売上" />
            <div className="detail-mini-grid">
              <MiniMetric label="販売価格合計" value={`￥${yen(totalSalesAmount)}`} />
              <MiniMetric label="販売平均@" value={`￥${yen(avg(totalSalesAmount, salesCount))}`} />
            </div>
          </section>
          <section className="detail-block">
            <BlockTitle title="営業部・拠点別 販売状況" />
            <div className="compact-rank-list">
              {storeSummaries.slice(0, 8).map((store) => (
                <div className="compact-rank-row" key={store.name}>
                  <span>{store.name}</span>
                  <strong>{store.count}台</strong>
                  <small>納車 {store.delivered}台 / 売上 ￥{yen(store.amount)}</small>
                </div>
              ))}
            </div>
          </section>
        </div>
      </section>

      <section className="panel detail-table-panel">
        <h2 className="detail-table-title">販売明細</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>営業部</th>
                <th>拠点</th>
                <th>車台番号</th>
                <th>車種</th>
                <th>顧客名</th>
                <th>販売担当</th>
                <th>販売日</th>
                <th>販売価格</th>
                <th>入金期限</th>
                <th>入金日</th>
                <th>書類予定</th>
                <th>書類受領</th>
                <th>名変期限</th>
                <th>納車予定</th>
                <th>販売状態</th>
                <th>納車申請</th>
              </tr>
            </thead>
            <tbody>
              {salesRows.map((vehicle) => {
                const progress = progressByVehicle.get(vehicle.id);
                const delivery =
                  deliveryByVehicle.get(vehicle.id) || deliveryByVehicle.get(displayChassis(vehicle));

                return (
                  <tr key={vehicle.id}>
                    <td>{groupName(vehicle.sales_department_id, departments)}</td>
                    <td>{groupName(vehicle.store_id, stores)}</td>
                    <td>
                      <a href={`/vehicles/${vehicle.id}`}>{displayChassis(vehicle)}</a>
                    </td>
                    <td>{vehicle.car_name || rawValue(vehicle, ["車名", "車種"], "sales_contract_xlsx") || "-"}</td>
                    <td>{vehicle.customer_name || rawValue(vehicle, ["顧客名"], "sales_contract_xlsx") || "-"}</td>
                    <td>{salesStaffName(vehicle)}</td>
                    <td>{dateText(rawValue(vehicle, ["契約日時", "契約日", "販売日"], "sales_contract_xlsx"))}</td>
                    <td>￥{yen(salesAmount(vehicle, delivery))}</td>
                    <td>{dateText(progress?.payment_due_date)}</td>
                    <td>{dateText(progress?.payment_date)}</td>
                    <td>{dateText(progress?.document_due_date)}</td>
                    <td>{dateText(progress?.document_received_date)}</td>
                    <td>{dateText(progress?.name_change_due_date)}</td>
                    <td>{dateText(delivery?.desired_delivery_date)}</td>
                    <td>
                      <span className="badge green">{statusLabel(progress?.transaction_status)}</span>
                    </td>
                    <td>{delivery?.status ? statusLabel(delivery.status) : "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function HeroMetric({
  label,
  value,
  badgeLabel,
  badgeValue,
  footer,
}: {
  label: string;
  value: string;
  badgeLabel: string;
  badgeValue: string;
  footer: Array<[string, string]>;
}) {
  return (
    <section className="detail-hero-card">
      <div className="section-tag">{label}</div>
      <strong className="detail-hero-value">{value}</strong>
      <div className="detail-hero-badge">
        <span>{badgeLabel}</span>
        <strong>{badgeValue}</strong>
      </div>
      <div className="detail-hero-footer">
        {footer.map(([footerLabel, footerValue]) => (
          <div key={footerLabel}>
            <span>{footerLabel}</span>
            <strong>{footerValue}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

function StatusPanel({ title, main, rows }: { title: string; main: string; rows: MetricBar[] }) {
  return (
    <section className="detail-block">
      <BlockTitle title={title} />
      <div className="detail-status-main">{main}</div>
      <BarList bars={rows} />
    </section>
  );
}

function BlockTitle({ title }: { title: string }) {
  return <h2 className="detail-block-title">{title}</h2>;
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="detail-mini-metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function BarList({ bars }: { bars: MetricBar[] }) {
  return (
    <div className="detail-bar-list">
      {bars.map((item) => (
        <div className="detail-bar-row" key={item.label}>
          <div>
            <span>{item.label}</span>
            {item.sub ? <small>{item.sub}</small> : null}
          </div>
          <div className="detail-bar-track">
            <div
              className={`detail-bar-fill ${item.tone || "red"}`}
              style={{ "--bar-width": `${item.percent}%` } as CSSProperties}
            />
          </div>
          <strong>{item.value}</strong>
        </div>
      ))}
    </div>
  );
}

function mapByVehicle(rows: ProgressRow[]) {
  return new Map(rows.map((row) => [row.vehicle_id, row]));
}

function buildDeliveryMap(rows: DeliveryApplication[]) {
  const map = new Map<string, DeliveryApplication>();
  for (const row of rows) {
    if (row.vehicle_id) map.set(row.vehicle_id, row);
    if (row.sales_vehicle_chassis_number) map.set(row.sales_vehicle_chassis_number, row);
  }
  return map;
}

function mapById<T extends { id: string }>(rows: T[]) {
  return new Map(rows.map((row) => [row.id, row]));
}

function salesAmount(vehicle: VehicleListRow, delivery?: DeliveryApplication) {
  return (
    Number(delivery?.sale_price || 0) ||
    moneyFrom(vehicle, ["販売価格合計", "販売価格", "販売金額", "契約金額"], "sales_contract_xlsx")
  );
}

function sumSalesAmount(rows: VehicleListRow[], deliveries: Map<string, DeliveryApplication>) {
  return rows.reduce((total, row) => total + salesAmount(row, deliveries.get(row.id)), 0);
}

function salesStaffName(vehicle: VehicleListRow) {
  return (
    rawValue(vehicle, ["担当者", "販売担当", "営業担当"], "sales_contract_xlsx") ||
    rawValue(vehicle, ["使用者名"], "sales_contract_xlsx") ||
    "-"
  );
}

function paymentDoneFor(
  row: VehicleListRow,
  progressByVehicle: Map<string, ProgressRow>,
  deliveries: Map<string, DeliveryApplication>,
) {
  return Boolean(deliveries.get(row.id)?.payment_completed || progressByVehicle.get(row.id)?.payment_date);
}

function documentDoneFor(
  row: VehicleListRow,
  progressByVehicle: Map<string, ProgressRow>,
  deliveries: Map<string, DeliveryApplication>,
) {
  return Boolean(deliveries.get(row.id)?.document_completed || progressByVehicle.get(row.id)?.document_received_date);
}

function nameChangeDoneFor(
  row: VehicleListRow,
  progressByVehicle: Map<string, ProgressRow>,
  deliveries: Map<string, DeliveryApplication>,
) {
  const progress = progressByVehicle.get(row.id);
  return Boolean(deliveries.get(row.id)?.name_change_completed || progress?.name_change_status === "completed");
}

function isDeliveryDone(delivery?: DeliveryApplication) {
  return Boolean(delivery?.completed_at || delivery?.status === "completed");
}

function avg(total: number, count: number) {
  return count ? Math.round(total / count) : 0;
}

function rateText(part: number, total: number) {
  if (!total) return "0%";
  return `${Math.round((part / total) * 1000) / 10}%`;
}

function percent(part: number, total: number) {
  if (!total) return 0;
  return Math.max(0, Math.min(100, Math.round((part / total) * 1000) / 10));
}

function bar(
  label: string,
  part: number,
  total: number,
  value: string,
  tone: MetricBar["tone"] = "red",
): MetricBar {
  return {
    label,
    value,
    percent: percent(part, total),
    tone,
    sub: rateText(part, total),
  };
}

function futureDate(value?: string | null) {
  if (!value) return false;
  const date = new Date(`${value}T00:00:00+09:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return date.getTime() > today.getTime();
}

function isCurrentMonth(value?: string | null) {
  if (!value) return false;
  const date = new Date(`${value}T00:00:00+09:00`);
  const today = new Date();
  return date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth();
}

function buildOptionMetrics(rows: VehicleListRow[]) {
  const defs = [
    { label: "クレジット", keys: ["クレジットMQ", "クレジット", "ローンMQ"], tone: "black" as const },
    { label: "保証", keys: ["保証MQ", "保証"], tone: "red" as const },
    { label: "メンテナンス", keys: ["メンテナンスMQ", "メンテナンス"], tone: "blue" as const },
    { label: "クリーニング", keys: ["クリーニングMQ", "クリーニング"], tone: "green" as const },
    { label: "コーティング", keys: ["コーティングMQ", "コーティング"], tone: "yellow" as const },
    { label: "エアコン", keys: ["エアコンMQ", "エアコン"], tone: "pink" as const },
    { label: "楽々納車", keys: ["楽々納車MQ", "楽々納車"], tone: "purple" as const },
    { label: "タイヤ交換", keys: ["タイヤ交換MQ", "タイヤ交換"], tone: "black" as const },
  ];

  return defs.map((def) => {
    const amounts = rows.map((row) => moneyFrom(row, def.keys, "sales_contract_xlsx"));
    return {
      ...def,
      amount: amounts.reduce((total, amount) => total + amount, 0),
      count: amounts.filter((amount) => amount > 0).length,
    };
  });
}

function buildStoreSummaries(
  rows: VehicleListRow[],
  stores: Map<string, NamedMaster>,
  deliveries: Map<string, DeliveryApplication>,
) {
  const grouped = new Map<string, { name: string; count: number; delivered: number; amount: number }>();
  for (const row of rows) {
    const name = groupName(row.store_id, stores, rawValue(row, ["店舗名", "店舗"], "sales_contract_xlsx") || "未設定");
    const current = grouped.get(name) || { name, count: 0, delivered: 0, amount: 0 };
    current.count += 1;
    current.delivered += isDeliveryDone(deliveries.get(row.id)) ? 1 : 0;
    current.amount += salesAmount(row, deliveries.get(row.id));
    grouped.set(name, current);
  }
  return Array.from(grouped.values()).sort((a, b) => b.count - a.count);
}
