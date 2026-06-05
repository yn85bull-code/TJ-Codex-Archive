import type { CSSProperties } from "react";
import { dateText, statusLabel, yen } from "@/lib/format";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import {
  displayChassis,
  groupName,
  hasSource,
  moneyFrom,
  numberValue,
  rawValue,
  sourceBadge,
  type NamedMaster,
  type ProgressRow,
  type VehicleListRow,
} from "@/lib/vehicle-display";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type MetricBar = {
  label: string;
  value: string;
  percent: number;
  tone?: "red" | "black" | "blue" | "yellow";
  sub?: string;
};

export default async function PurchaseDetailsPage() {
  const supabase = createSupabaseServiceClient();
  const [{ data: vehicles, error }, progressResult, departmentsResult, storesResult] =
    await Promise.all([
      supabase
        .from("vehicles")
        .select(
          "id, chassis_number, customer_name, car_name, grade, purchase_staff_name, approver_name, contract_amount, purchase_date, purchase_contract_date, sales_department_id, store_id, raw_data",
        )
        .order("updated_at", { ascending: false })
        .limit(800),
      supabase
        .from("vehicle_progress")
        .select(
          "vehicle_id, transaction_status, receiving_status, document_status, payment_status, expected_receiving_date, received_date, document_due_date, document_expected_arrival_date, document_received_date, payment_due_date, payment_date, assessment_difference_required, app_field_missing",
        ),
      supabase.from("sales_departments").select("id, name"),
      supabase.from("stores").select("id, name, sales_department_id"),
    ]);

  if (error) {
    return (
      <section className="panel">
        <h1 className="page-title">買取詳細</h1>
        <p className="muted">データ取得中にエラーが発生しました。</p>
        <p>{error.message}</p>
      </section>
    );
  }

  const rows = ((vehicles || []) as VehicleListRow[]).filter(
    (row) => hasSource(row, "satei_csv") || hasSource(row, "purchase_contract_xlsx"),
  );
  const progressByVehicle = mapByVehicle((progressResult.data || []) as ProgressRow[]);
  const departments = mapById((departmentsResult.data || []) as NamedMaster[]);
  const stores = mapById((storesResult.data || []) as NamedMaster[]);

  const assessedRows = rows.filter((row) => hasSource(row, "satei_csv"));
  const contractedRows = rows.filter((row) => isPurchased(row));
  const aaRows = rows.filter((row) => includesAny(categoryText(row), ["AA", "オークション"]));
  const displayRows = rows.filter((row) => includesAny(categoryText(row), ["展示", "商品"]));
  const scrapRows = rows.filter((row) => includesAny(categoryText(row), ["スクラップ", "ｽｸﾗｯﾌﾟ"]));
  const loanerRows = rows.filter((row) => includesAny(categoryText(row), ["代車", "営業車"]));

  const totalContractAmount = sumRows(contractedRows, purchaseAmount);
  const totalMq = sumRows(rows, purchaseMq);
  const receivedCount = rows.filter((row) => doneDate(progressByVehicle.get(row.id)?.received_date)).length;
  const notReceivedCount = Math.max(rows.length - receivedCount, 0);
  const documentDoneCount = rows.filter((row) =>
    doneDate(progressByVehicle.get(row.id)?.document_received_date),
  ).length;
  const paymentDoneCount = rows.filter((row) => doneDate(progressByVehicle.get(row.id)?.payment_date)).length;
  const overdueReceiving = rows.filter((row) =>
    isOverdue(progressByVehicle.get(row.id)?.expected_receiving_date, progressByVehicle.get(row.id)?.received_date),
  ).length;
  const overdueDocument = rows.filter((row) =>
    isOverdue(
      progressByVehicle.get(row.id)?.document_due_date ||
        progressByVehicle.get(row.id)?.document_expected_arrival_date,
      progressByVehicle.get(row.id)?.document_received_date,
    ),
  ).length;
  const overduePayment = rows.filter((row) =>
    isOverdue(progressByVehicle.get(row.id)?.payment_due_date, progressByVehicle.get(row.id)?.payment_date),
  ).length;

  const purchaseRouteBars: MetricBar[] = [
    bar("AA", aaRows.length, rows.length, `${aaRows.length}台`),
    bar("展示", displayRows.length, rows.length, `${displayRows.length}台`, "black"),
    bar("スクラップ", scrapRows.length, rows.length, `${scrapRows.length}台`, "blue"),
    bar("代車・営業車", loanerRows.length, rows.length, `${loanerRows.length}台`, "yellow"),
  ];

  const storeSummaries = buildStoreSummaries(rows, stores, progressByVehicle);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">買取詳細</h1>
          <p className="muted">
            査定CSVと買取契約を車台番号で統合し、査定・買取・入庫・書類・支払の実績を確認します。
          </p>
        </div>
        <a className="button" href="/imports/vehicles">
          買取データを取り込む
        </a>
      </div>

      <section className="detail-dashboard">
        <div className="detail-section-title">買取実績詳細</div>
        <div className="detail-hero-grid">
          <HeroMetric
            label="査定数"
            value={`${assessedRows.length}件`}
            badgeLabel="査定CVR"
            badgeValue={rateText(contractedRows.length, assessedRows.length)}
            footer={[
              ["AA率", rateText(aaRows.length, rows.length)],
              ["展示比率", rateText(displayRows.length, rows.length)],
            ]}
          />
          <HeroMetric
            label="買取台数"
            value={`${contractedRows.length}台`}
            badgeLabel="成約CVR"
            badgeValue={rateText(contractedRows.length, assessedRows.length)}
            footer={[
              ["契約金額", `￥${yen(totalContractAmount)}`],
              ["平均単価", `￥${yen(avg(totalContractAmount, contractedRows.length))}`],
            ]}
          />
        </div>

        <div className="detail-grid two">
          <section className="detail-block">
            <BlockTitle title="販路内訳" />
            <BarList bars={purchaseRouteBars} />
          </section>
          <section className="detail-block">
            <BlockTitle title="買取MQ・粗利" />
            <div className="detail-big-strip">
              <span>推定MQ</span>
              <strong>￥{yen(totalMq)}</strong>
            </div>
            <BarList
              bars={[
                bar("AA想定MQ", sumRows(aaRows, purchaseMq), totalMq, `￥${yen(sumRows(aaRows, purchaseMq))}`),
                bar("展示想定MQ", sumRows(displayRows, purchaseMq), totalMq, `￥${yen(sumRows(displayRows, purchaseMq))}`, "black"),
                bar("スクラップMQ", sumRows(scrapRows, purchaseMq), totalMq, `￥${yen(sumRows(scrapRows, purchaseMq))}`, "blue"),
              ]}
            />
          </section>
        </div>

        <div className="detail-grid three">
          <StatusPanel
            title="入庫状況"
            main={`${receivedCount}台`}
            rows={[
              bar("入庫済", receivedCount, rows.length, `${receivedCount}台`),
              bar("未入庫", notReceivedCount, rows.length, `${notReceivedCount}台`, "black"),
              bar("入庫予定超過", overdueReceiving, rows.length, `${overdueReceiving}台`, "red"),
            ]}
          />
          <StatusPanel
            title="書類状況"
            main={`${documentDoneCount}台`}
            rows={[
              bar("書類受領済", documentDoneCount, rows.length, `${documentDoneCount}台`),
              bar("書類待ち", Math.max(rows.length - documentDoneCount, 0), rows.length, `${Math.max(rows.length - documentDoneCount, 0)}台`, "black"),
              bar("書類期限超過", overdueDocument, rows.length, `${overdueDocument}台`, "red"),
            ]}
          />
          <StatusPanel
            title="支払状況"
            main={`${paymentDoneCount}台`}
            rows={[
              bar("支払済", paymentDoneCount, rows.length, `${paymentDoneCount}台`),
              bar("支払待ち", Math.max(rows.length - paymentDoneCount, 0), rows.length, `${Math.max(rows.length - paymentDoneCount, 0)}台`, "black"),
              bar("支払期限超過", overduePayment, rows.length, `${overduePayment}台`, "red"),
            ]}
          />
        </div>

        <div className="detail-grid two">
          <section className="detail-block">
            <BlockTitle title="在庫金額" />
            <div className="detail-mini-grid">
              <MiniMetric label="合計買取金額" value={`￥${yen(totalContractAmount)}`} />
              <MiniMetric label="1台あたり" value={`￥${yen(avg(totalContractAmount, contractedRows.length))}`} />
            </div>
          </section>
          <section className="detail-block">
            <BlockTitle title="営業部・拠点別 買取状況" />
            <div className="compact-rank-list">
              {storeSummaries.slice(0, 8).map((store) => (
                <div className="compact-rank-row" key={store.name}>
                  <span>{store.name}</span>
                  <strong>{store.count}台</strong>
                  <small>入庫 {store.received}台 / MQ ￥{yen(store.mq)}</small>
                </div>
              ))}
            </div>
          </section>
        </div>
      </section>

      <section className="panel detail-table-panel">
        <h2 className="detail-table-title">買取明細</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>営業部</th>
                <th>拠点</th>
                <th>車台番号</th>
                <th>車種</th>
                <th>顧客名</th>
                <th>買取担当</th>
                <th>決裁者</th>
                <th>査定日</th>
                <th>契約日</th>
                <th>結果</th>
                <th>区分</th>
                <th>金額</th>
                <th>入庫予定</th>
                <th>入庫日</th>
                <th>書類予定</th>
                <th>書類受領</th>
                <th>支払予定</th>
                <th>支払日</th>
                <th>状態</th>
                <th>データ元</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((vehicle) => {
                const progress = progressByVehicle.get(vehicle.id);
                const amount = purchaseAmount(vehicle);

                return (
                  <tr key={vehicle.id}>
                    <td>{groupName(vehicle.sales_department_id, departments)}</td>
                    <td>{groupName(vehicle.store_id, stores)}</td>
                    <td>
                      <a href={`/vehicles/${vehicle.id}`}>{displayChassis(vehicle)}</a>
                    </td>
                    <td>{vehicle.car_name || "-"}</td>
                    <td>{vehicle.customer_name || "-"}</td>
                    <td>{vehicle.purchase_staff_name || "-"}</td>
                    <td>{vehicle.approver_name || rawValue(vehicle, ["値付担当30", "値付担当"]) || "-"}</td>
                    <td>{dateText(vehicle.purchase_date || rawValue(vehicle, ["査定日"], "satei_csv"))}</td>
                    <td>{dateText(vehicle.purchase_contract_date || rawValue(vehicle, ["契約日"], "purchase_contract_xlsx"))}</td>
                    <td>{rawValue(vehicle, ["結果", "ステータス"]) || "-"}</td>
                    <td>{categoryText(vehicle) || "-"}</td>
                    <td>￥{yen(amount)}</td>
                    <td>{dateText(progress?.expected_receiving_date)}</td>
                    <td>{dateText(progress?.received_date)}</td>
                    <td>{dateText(progress?.document_due_date || progress?.document_expected_arrival_date)}</td>
                    <td>{dateText(progress?.document_received_date)}</td>
                    <td>{dateText(progress?.payment_due_date)}</td>
                    <td>{dateText(progress?.payment_date)}</td>
                    <td>
                      <span className="badge">{statusLabel(progress?.transaction_status)}</span>
                    </td>
                    <td>{sourceBadge(vehicle)}</td>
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

function mapById<T extends { id: string }>(rows: T[]) {
  return new Map(rows.map((row) => [row.id, row]));
}

function isPurchased(vehicle: VehicleListRow) {
  const result = rawValue(vehicle, ["結果", "ステータス"]);
  return hasSource(vehicle, "purchase_contract_xlsx") || result.includes("成約") || result.includes("契約");
}

function categoryText(vehicle: VehicleListRow) {
  return rawValue(vehicle, ["査定先", "区分→B2からﾍﾟｰｽﾄ", "区分→B2からペースト", "区分", "買取区分"]);
}

function purchaseAmount(vehicle: VehicleListRow) {
  return (
    numberValue(vehicle.contract_amount) ||
    moneyFrom(vehicle, ["入庫金額", "契約金額", "買取金額", "契約金額"], "purchase_contract_xlsx") ||
    moneyFrom(vehicle, ["入庫金額", "契約金額", "買取金額"], "satei_csv")
  );
}

function purchaseMq(vehicle: VehicleListRow) {
  return moneyFrom(vehicle, ["MQ", "粗利", "利益", "予定粗利", "買取粗利", "販売粗利"]);
}

function sumRows(rows: VehicleListRow[], selector: (row: VehicleListRow) => number) {
  return rows.reduce((total, row) => total + selector(row), 0);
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

function includesAny(value: string, words: string[]) {
  const normalized = value.toUpperCase();
  return words.some((word) => normalized.includes(word.toUpperCase()));
}

function doneDate(value?: string | null) {
  return Boolean(value);
}

function isOverdue(due?: string | null, done?: string | null) {
  if (!due || done) return false;
  const dueDate = new Date(`${due}T00:00:00+09:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return dueDate.getTime() < today.getTime();
}

function buildStoreSummaries(
  rows: VehicleListRow[],
  stores: Map<string, NamedMaster>,
  progressByVehicle: Map<string, ProgressRow>,
) {
  const grouped = new Map<string, { name: string; count: number; received: number; mq: number }>();
  for (const row of rows) {
    const name = groupName(row.store_id, stores, rawValue(row, ["店舗名", "店舗", "買取拠点"]) || "未設定");
    const current = grouped.get(name) || { name, count: 0, received: 0, mq: 0 };
    current.count += 1;
    current.received += progressByVehicle.get(row.id)?.received_date ? 1 : 0;
    current.mq += purchaseMq(row);
    grouped.set(name, current);
  }
  return Array.from(grouped.values()).sort((a, b) => b.count - a.count);
}
