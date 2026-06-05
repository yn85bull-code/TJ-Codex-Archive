import { yen } from "@/lib/format";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import type { CSSProperties } from "react";
import {
  groupName,
  hasSource,
  moneyFrom,
  numberValue,
  rawValue,
  type NamedMaster,
  type VehicleListRow,
} from "@/lib/vehicle-display";
import { CountValue } from "./count-value";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type PageProps = {
  searchParams?: {
    dept?: string;
  };
};

type GroupSummary = {
  name: string;
  assessmentCount: number;
  purchaseCount: number;
  salesCount: number;
  aaCount: number;
  displayCount: number;
  mq: number;
  aaMq: number;
  salesMq: number;
  optionMq: number;
  scrapMq: number;
  creditMq: number;
  purchaseAmount: number;
  salesAmount: number;
  f: number;
  fixedCost: number;
  laborCost: number;
  adCost: number;
  infoCost: number;
  contractCost: number;
  otherCost: number;
  g: number;
};

type RankingRow = {
  name: string;
  storeName: string;
  assessmentCount: number;
  purchaseCount: number;
  salesCount: number;
  mq: number;
};

type ExpenseRow = {
  target_month?: string | null;
  sales_department_id: string | null;
  store_id?: string | null;
  category_name: string | null;
  amount: number | string | null;
};

type ExpenseData = {
  storeExpenses: ExpenseRow[];
  departmentExpenses: ExpenseRow[];
  tableMissing: boolean;
};

const DEFAULT_DEPARTMENT_OPTIONS = [
  "サービス",
  "千葉営業部",
  "埼玉営業部",
  "神奈川営業部",
  "北関東営業部",
  "大阪営業部",
];

export default async function PerformancePage({ searchParams }: PageProps) {
  const supabase = createSupabaseServiceClient();
  const [vehicleResult, departmentsResult, storesResult, expenseData] = await Promise.all([
    supabase
      .from("vehicles")
      .select(
        "id, chassis_number, customer_name, car_name, purchase_staff_name, contract_amount, purchase_date, sales_department_id, store_id, raw_data",
      )
      .order("updated_at", { ascending: false })
      .limit(5000),
    supabase.from("sales_departments").select("id, name"),
    supabase.from("stores").select("id, name, sales_department_id"),
    fetchExpenseRows(supabase),
  ]);
  const { data: vehicles, error } = vehicleResult;

  if (error) {
    return (
      <section className="panel">
        <h1 className="page-title">実績管理</h1>
        <p className="muted">データ取得中にエラーが発生しました。</p>
        <p>{error.message}</p>
      </section>
    );
  }

  const rows = (vehicles || []) as VehicleListRow[];
  const departments = mapById((departmentsResult.data || []) as NamedMaster[]);
  const stores = mapById((storesResult.data || []) as NamedMaster[]);
  const departmentSummaries = buildDepartmentSummaries(rows, departments, stores, expenseData);
  const departmentOptions = buildDepartmentOptions(departmentSummaries, departments);
  const requestedDept = decodeURIComponent(searchParams?.dept || "本部");
  const selectedDept = departmentOptions.includes(requestedDept) ? requestedDept : "本部";
  const scopedRows =
    selectedDept === "本部"
      ? rows
      : rows.filter((row) => departmentName(row, departments, stores) === selectedDept);
  const shownDepartmentSummaries =
    selectedDept === "本部"
      ? departmentSummaries
      : departmentSummaries.filter((item) => item.name === selectedDept);
  const summary =
    selectedDept === "本部"
      ? combineSummaries("本部", departmentSummaries)
      : cloneSummary(shownDepartmentSummaries[0] || summarizeRows(selectedDept, scopedRows));
  const storeSummaries = buildStoreSummaries(scopedRows, stores, departments, expenseData, selectedDept);
  const mqRankings = buildMemberRankings(scopedRows, stores).slice(0, 5);
  const purchaseRankings = buildMemberRankings(scopedRows, stores)
    .sort((a, b) => b.purchaseCount - a.purchaseCount)
    .slice(0, 5);
  const salesRankings = buildMemberRankings(scopedRows, stores)
    .sort((a, b) => b.salesCount - a.salesCount)
    .slice(0, 5);

  return (
    <>
      <div className="page-head sales-page-head">
        <div>
          <h1 className="page-title">実績管理</h1>
          <p className="muted">
            営業部ボタンで表示範囲を切り替えます。本部は全体、各営業部は該当営業部のみ表示します。
          </p>
        </div>
        <div className="sales-os-mark">G / MQ / F / Q Management</div>
      </div>

      <section className="dept-switch-panel">
        <div className="dept-switch-title">営業部選択</div>
        <div className="dept-switcher" aria-label="営業部選択">
          {departmentOptions.map((dept) => (
            <a
              className={`dept-button ${dept === selectedDept ? "active" : ""}`}
              href={dept === "本部" ? "/performance" : `/performance?dept=${encodeURIComponent(dept)}`}
              key={dept}
            >
              {dept}
            </a>
          ))}
        </div>
      </section>

      <section className="sales-management-board">
        <SectionTag label="営業実績詳細" />
        <div className="sales-hero-grid">
          <MetricCard label="G" value={summary.g} type="money" size="hero" />
          <MetricCard label="MQ" value={summary.mq} type="money" size="hero" />
          <div className="operating-view">
            <div className="mini-label">OPERATING VIEW</div>
            <strong>{selectedDept}</strong>
            <span>MQ / F / G の流れを一括で分析</span>
            <div className="stamp">TJOS</div>
          </div>
        </div>

        <div className="priority-grid">
          <MetricCard label="F" value={summary.f} type="money" />
          <MetricCard label="売上" value={summary.salesAmount} type="money" />
          <MetricCard label="買取Q" value={summary.purchaseCount} type="count" />
          <MetricCard label="販売Q" value={summary.salesCount} type="count" />
          <MetricCard label="AA@" value={average(summary.aaMq, summary.aaCount)} type="money" />
          <MetricCard label="販売@" value={average(summary.salesAmount, summary.salesCount)} type="money" />
        </div>

        <div className="summary-strip">
          <SummaryMini label="査定Q" value={summary.assessmentCount} />
          <SummaryMini label="成約率" value={rate(summary.purchaseCount, summary.assessmentCount)} />
          <SummaryMini label="AA比率" value={rate(summary.aaCount, summary.purchaseCount)} />
          <SummaryMini label="展示比率" value={rate(summary.displayCount, summary.purchaseCount)} />
        </div>
      </section>

      <section className="sales-management-board">
        <SectionTag label="MQ内訳" />
        <div className="board-total">
          <span>TOTAL MQ</span>
          <strong className={valueClass(summary.mq)}>¥{yen(summary.mq)}</strong>
        </div>
        <Bars
          rows={[
            { label: "AAMQ", value: summary.aaMq },
            { label: "販売MQ", value: summary.salesMq },
            { label: "付帯MQ", value: summary.optionMq },
            { label: "KBMQ", value: 0 },
            { label: "スクラップMQ", value: summary.scrapMq },
            { label: "クレジットMQ", value: summary.creditMq },
          ]}
          type="money"
        />
        <div className="notice-line">
          本部独自収益は追加用の明細が確定したら、この欄に追加表示できます。
        </div>
      </section>

      <section className="sales-management-board">
        <SectionTag label="F内訳" />
        <div className="board-total">
          <span>TOTAL F</span>
          <strong className={valueClass(summary.f)}>¥{yen(summary.f)}</strong>
        </div>
        <Bars
          rows={[
            { label: "固定費", value: summary.fixedCost },
            { label: "人件費", value: summary.laborCost },
            { label: "契約金", value: summary.contractCost },
            { label: "情報料", value: summary.infoCost },
            { label: "広告費", value: summary.adCost },
            { label: "その他経費", value: summary.otherCost },
          ]}
          type="money"
        />
        <div className="notice-line">
          {expenseData.tableMissing
            ? "F項目テーブル未作成です。supabase/f_expense_mvp.sql をSupabaseで実行すると、F取込の結果がここに反映されます。"
            : "F項目取込の金額を営業部・拠点ごとに集計しています。Gは MQ - F です。"}
        </div>
      </section>

      <section className="sales-management-board">
        <SectionTag label="個人別ランキング" />
        <div className="leaderboard-grid">
          <RankingList title="MQ LEADERBOARD" rows={mqRankings} valueKey="mq" />
          <RankingList title="買取Q LEADERBOARD" rows={purchaseRankings} valueKey="purchaseCount" />
          <RankingList title="販売Q LEADERBOARD" rows={salesRankings} valueKey="salesCount" />
        </div>
      </section>

      <section className="sales-management-board">
        <SectionTag label="目標進捗" />
        <TargetProgress summary={summary} />
      </section>

      <div className="split-board">
        <section className="sales-management-board">
          <SectionTag label="営業部内 拠点実績" />
          <SummaryTable rows={storeSummaries} firstLabel="拠点名" />
        </section>

        <section className="sales-management-board">
          <SectionTag label={selectedDept === "本部" ? "営業部別 実績" : "選択営業部 実績"} />
          <SummaryTable rows={shownDepartmentSummaries} firstLabel="営業部名" />
        </section>
      </div>
    </>
  );
}

function SectionTag({ label }: { label: string }) {
  return <div className="section-tag">{label}</div>;
}

function MetricCard({
  label,
  value,
  type,
  size = "normal",
}: {
  label: string;
  value: number;
  type: "money" | "count" | "rate";
  size?: "normal" | "hero";
}) {
  return (
    <article className={`sales-metric ${size}`}>
      <span>{label}</span>
      <strong>
        <CountValue className={valueClass(value)} type={type} value={value} />
      </strong>
    </article>
  );
}

function SummaryMini({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="summary-mini">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Bars({ rows, type }: { rows: { label: string; value: number }[]; type: "money" | "count" }) {
  const max = Math.max(...rows.map((row) => Math.abs(row.value)), 1);

  return (
    <div className="sales-bar-list">
      {rows.map((row, index) => {
        const width = Math.max(2, Math.min(100, (Math.abs(row.value) / max) * 100));
        return (
          <div className="sales-bar-row" key={row.label}>
            <div className="sales-bar-label">{row.label}</div>
            <div className="sales-bar-track">
              <div
                className={`sales-bar-fill ${index % 2 ? "black" : "red"}`}
                style={{ "--bar-width": `${width}%` } as CSSProperties}
              />
            </div>
            <div className={`sales-bar-value ${valueClass(row.value)}`}>{formatMetric(row.value, type)}</div>
          </div>
        );
      })}
    </div>
  );
}

function RankingList({
  rows,
  title,
  valueKey,
}: {
  rows: RankingRow[];
  title: string;
  valueKey: "mq" | "purchaseCount" | "salesCount";
}) {
  if (!rows.length) {
    return (
      <div className="leaderboard">
        <h3>{title}</h3>
        <p className="muted">ランキング対象データがありません。</p>
      </div>
    );
  }

  return (
    <div className="leaderboard">
      <h3>{title}</h3>
      <div className="leaderboard-rows">
        {rows.map((row, index) => {
          const value = row[valueKey];
          return (
            <article className={`leader-row ${index === 0 ? "first" : ""}`} key={`${title}-${row.name}-${index}`}>
              <div className="leader-rank">{rankLabel(index)}</div>
              <div className="leader-name">
                <strong>{row.name}</strong>
                <span>{row.storeName}</span>
              </div>
              <div className="leader-value">
                {valueKey === "mq" ? (
                  <CountValue className={valueClass(value)} type="money" value={value} />
                ) : (
                  <CountValue className={valueClass(value)} type="count" value={value} />
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function TargetProgress({ summary }: { summary: GroupSummary }) {
  const rows = [
    { label: "G", target: summary.g || 1, actual: summary.g },
    { label: "MQ", target: summary.mq || 1, actual: summary.mq },
    { label: "査定Q", target: summary.assessmentCount || 1, actual: summary.assessmentCount },
    { label: "買取Q", target: summary.purchaseCount || 1, actual: summary.purchaseCount },
    { label: "販売Q", target: summary.salesCount || 1, actual: summary.salesCount },
  ];

  return (
    <div className="table-wrap">
      <table className="table target-table">
        <thead>
          <tr>
            <th>項目</th>
            <th>目標</th>
            <th>実績</th>
            <th>差分</th>
            <th>進捗</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const diff = row.actual - row.target;
            const width = Math.max(2, Math.min(100, Math.abs(row.actual / row.target) * 100));
            return (
              <tr key={row.label}>
                <td>{row.label}</td>
                <td>{formatTarget(row.target, row.label)}</td>
                <td>{formatTarget(row.actual, row.label)}</td>
                <td className={valueClass(diff)}>{formatTarget(diff, row.label)}</td>
                <td>
                  <div className="target-progress">
                    <div className="target-progress-fill" style={{ "--bar-width": `${width}%` } as CSSProperties} />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SummaryTable({ rows, firstLabel }: { rows: GroupSummary[]; firstLabel: string }) {
  return (
    <div className="table-wrap">
      <table className="table compact-table">
        <thead>
          <tr>
            <th>{firstLabel}</th>
            <th>売上</th>
            <th>MQ</th>
            <th>F</th>
            <th>G</th>
            <th>査定Q</th>
            <th>買取Q</th>
            <th>販売Q</th>
            <th>成約率</th>
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((item) => (
              <tr key={item.name}>
                <td>{item.name}</td>
                <td className={valueClass(item.salesAmount)}>¥{yen(item.salesAmount)}</td>
                <td className={valueClass(item.mq)}>¥{yen(item.mq)}</td>
                <td className={valueClass(item.f)}>¥{yen(item.f)}</td>
                <td className={valueClass(item.g)}>¥{yen(item.g)}</td>
                <td>{item.assessmentCount}</td>
                <td>{item.purchaseCount}</td>
                <td>{item.salesCount}</td>
                <td>{rate(item.purchaseCount, item.assessmentCount)}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={9} className="muted">
                表示できるデータがありません。
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function buildDepartmentSummaries(
  rows: VehicleListRow[],
  departments: Map<string, NamedMaster>,
  stores: Map<string, NamedMaster>,
  expenseData: ExpenseData,
) {
  const map = new Map<string, GroupSummary>();

  for (const row of rows) {
    const name = departmentName(row, departments, stores);
    map.set(name, addToSummary(map.get(name) || emptySummary(name), row));
  }

  applyStoreExpensesToDepartments(map, expenseData.storeExpenses, departments, stores);
  applyDepartmentExpenses(map, expenseData.departmentExpenses, departments);

  return Array.from(map.values()).sort((a, b) => b.g - a.g);
}

function buildStoreSummaries(
  rows: VehicleListRow[],
  stores: Map<string, NamedMaster>,
  departments: Map<string, NamedMaster>,
  expenseData: ExpenseData,
  selectedDept: string,
) {
  const map = new Map<string, GroupSummary>();

  for (const row of rows) {
    const name = groupName(row.store_id, stores, "未設定");
    map.set(name, addToSummary(map.get(name) || emptySummary(name), row));
  }

  applyStoreExpensesToStores(map, expenseData.storeExpenses, stores, departments, selectedDept);

  return Array.from(map.values()).sort((a, b) => b.g - a.g);
}

function buildMemberRankings(rows: VehicleListRow[], stores: Map<string, NamedMaster>) {
  const map = new Map<string, RankingRow>();

  for (const row of rows) {
    const name = row.purchase_staff_name || rawValue(row, ["商談担当", "買取担当", "担当"]) || "未設定";
    const current =
      map.get(name) ||
      {
        name,
        storeName: groupName(row.store_id, stores, "未設定"),
        assessmentCount: 0,
        purchaseCount: 0,
        salesCount: 0,
        mq: 0,
      };

    if (hasSource(row, "satei_csv")) current.assessmentCount += 1;
    if (isPurchased(row)) current.purchaseCount += 1;
    if (hasSource(row, "sales_contract_xlsx")) current.salesCount += 1;
    current.mq += vehicleMq(row);
    map.set(name, current);
  }

  return Array.from(map.values()).sort((a, b) => b.mq - a.mq);
}

function summarizeRows(name: string, rows: VehicleListRow[]) {
  return rows.reduce((summary, row) => addToSummary(summary, row), emptySummary(name));
}

function emptySummary(name: string): GroupSummary {
  return {
    name,
    assessmentCount: 0,
    purchaseCount: 0,
    salesCount: 0,
    aaCount: 0,
    displayCount: 0,
    mq: 0,
    aaMq: 0,
    salesMq: 0,
    optionMq: 0,
    scrapMq: 0,
    creditMq: 0,
    purchaseAmount: 0,
    salesAmount: 0,
    f: 0,
    fixedCost: 0,
    laborCost: 0,
    adCost: 0,
    infoCost: 0,
    contractCost: 0,
    otherCost: 0,
    g: 0,
  };
}

function addToSummary(summary: GroupSummary, row: VehicleListRow) {
  if (hasSource(row, "satei_csv")) summary.assessmentCount += 1;
  if (isPurchased(row)) summary.purchaseCount += 1;
  if (hasSource(row, "sales_contract_xlsx")) summary.salesCount += 1;

  const mq = vehicleMq(row);
  const sale = salesAmount(row);
  const purchase = numberValue(row.contract_amount) || moneyFrom(row, ["入庫金額", "契約金額"]);
  const category = rawValue(row, ["区分→B2からﾍﾟｰｽﾄ", "区分", "査定先"], "satei_csv");

  summary.mq += mq;
  summary.salesMq += hasSource(row, "sales_contract_xlsx") ? mq : 0;
  summary.optionMq += moneyFrom(row, ["付帯MQ", "付帯粗利", "当月付帯MQ"]);
  summary.scrapMq += category.includes("スクラップ") || category.includes("ｽｸﾗｯﾌﾟ") ? mq : 0;
  summary.creditMq += moneyFrom(row, ["クレジットMQ", "ローンMQ"]);
  summary.purchaseAmount += purchase;
  summary.salesAmount += sale;

  if (category.includes("AA")) {
    summary.aaCount += 1;
    summary.aaMq += mq;
  }

  if (category.includes("展示")) {
    summary.displayCount += 1;
  }

  summary.g = summary.mq - summary.f;
  return summary;
}

function applyStoreExpensesToDepartments(
  map: Map<string, GroupSummary>,
  expenses: ExpenseRow[],
  departments: Map<string, NamedMaster>,
  stores: Map<string, NamedMaster>,
) {
  expenses.forEach((expense) => {
    const department = departmentNameFromExpense(expense, departments, stores);
    addExpenseToSummary(map.get(department) || emptySummary(department), expense, map);
  });
}

function applyDepartmentExpenses(
  map: Map<string, GroupSummary>,
  expenses: ExpenseRow[],
  departments: Map<string, NamedMaster>,
) {
  expenses.forEach((expense) => {
    const department = groupName(expense.sales_department_id, departments, "未設定");
    addExpenseToSummary(map.get(department) || emptySummary(department), expense, map);
  });
}

function applyStoreExpensesToStores(
  map: Map<string, GroupSummary>,
  expenses: ExpenseRow[],
  stores: Map<string, NamedMaster>,
  departments: Map<string, NamedMaster>,
  selectedDept: string,
) {
  expenses.forEach((expense) => {
    if (!shouldShowStoreExpense(expense, stores, departments, selectedDept)) return;
    const store = groupName(expense.store_id, stores, "未設定");
    addExpenseToSummary(map.get(store) || emptySummary(store), expense, map);
  });
}

function addExpenseToSummary(
  summary: GroupSummary,
  expense: ExpenseRow,
  map: Map<string, GroupSummary>,
) {
  const amount = numberValue(expense.amount);
  const category = String(expense.category_name || "");

  summary.f += amount;

  switch (expenseCategoryGroup(category)) {
    case "fixed":
      summary.fixedCost += amount;
      break;
    case "labor":
      summary.laborCost += amount;
      break;
    case "ad":
      summary.adCost += amount;
      break;
    case "info":
      summary.infoCost += amount;
      break;
    case "contract":
      summary.contractCost += amount;
      break;
    default:
      summary.otherCost += amount;
      break;
  }

  summary.g = summary.mq - summary.f;
  map.set(summary.name, summary);
}

function expenseCategoryGroup(category: string) {
  if (/固定|家賃|光熱|電話|運送|共通|固定費/.test(category)) return "fixed";
  if (/人件|給与|給料|社保|社会保険|労務/.test(category)) return "labor";
  if (/広告|掲載|求人|MOTA|モータ|媒体/.test(category)) return "ad";
  if (/情報/.test(category)) return "info";
  if (/契約|奨励|インセンティブ/.test(category)) return "contract";
  return "other";
}

function departmentNameFromExpense(
  expense: ExpenseRow,
  departments: Map<string, NamedMaster>,
  stores: Map<string, NamedMaster>,
) {
  return (
    groupName(expense.sales_department_id, departments, "") ||
    groupName(stores.get(expense.store_id || "")?.sales_department_id, departments, "") ||
    "未設定"
  );
}

function shouldShowStoreExpense(
  expense: ExpenseRow,
  stores: Map<string, NamedMaster>,
  departments: Map<string, NamedMaster>,
  selectedDept: string,
) {
  if (selectedDept === "本部") return true;
  return departmentNameFromExpense(expense, departments, stores) === selectedDept;
}

function combineSummaries(name: string, summaries: GroupSummary[]) {
  return summaries.reduce((total, item) => mergeSummary(total, item), emptySummary(name));
}

function cloneSummary(summary: GroupSummary) {
  return { ...summary };
}

function mergeSummary(total: GroupSummary, item: GroupSummary) {
  total.assessmentCount += item.assessmentCount;
  total.purchaseCount += item.purchaseCount;
  total.salesCount += item.salesCount;
  total.aaCount += item.aaCount;
  total.displayCount += item.displayCount;
  total.mq += item.mq;
  total.aaMq += item.aaMq;
  total.salesMq += item.salesMq;
  total.optionMq += item.optionMq;
  total.scrapMq += item.scrapMq;
  total.creditMq += item.creditMq;
  total.purchaseAmount += item.purchaseAmount;
  total.salesAmount += item.salesAmount;
  total.f += item.f;
  total.fixedCost += item.fixedCost;
  total.laborCost += item.laborCost;
  total.adCost += item.adCost;
  total.infoCost += item.infoCost;
  total.contractCost += item.contractCost;
  total.otherCost += item.otherCost;
  total.g = total.mq - total.f;
  return total;
}

function buildDepartmentOptions(summaries: GroupSummary[], departments: Map<string, NamedMaster>) {
  const names = new Set<string>();
  DEFAULT_DEPARTMENT_OPTIONS.forEach((name) => names.add(name));
  summaries.forEach((summary) => {
    if (summary.name && summary.name !== "未設定") names.add(summary.name);
  });
  departments.forEach((department) => {
    if (department.name) names.add(department.name);
  });

  return ["本部", ...Array.from(names).sort((a, b) => a.localeCompare(b, "ja"))];
}

function departmentName(
  row: VehicleListRow,
  departments: Map<string, NamedMaster>,
  stores: Map<string, NamedMaster>,
) {
  return (
    groupName(row.sales_department_id, departments, "") ||
    groupName(stores.get(row.store_id || "")?.sales_department_id, departments, "") ||
    rawValue(row, ["営業部", "管轄", "部署"]) ||
    "未設定"
  );
}

function isPurchased(row: VehicleListRow) {
  const result = rawValue(row, ["結果"], "satei_csv");
  return result === "成約" || hasSource(row, "purchase_contract_xlsx");
}

function vehicleMq(row: VehicleListRow) {
  return moneyFrom(row, ["利益", "予定粗利", "MQ", "粗利"], "satei_csv");
}

function salesAmount(row: VehicleListRow) {
  return moneyFrom(row, ["販売価格合計", "販売価格", "販売金額", "契約金額"], "sales_contract_xlsx");
}

function average(total: number, count: number) {
  return count ? total / count : 0;
}

function rate(numerator: number, denominator: number) {
  if (!denominator) return "0%";
  return `${Math.round((numerator / denominator) * 1000) / 10}%`;
}

function formatMetric(value: number, type: "money" | "count") {
  if (type === "money") return `¥${yen(Math.round(value))}`;
  return `${Math.round(value).toLocaleString("ja-JP")}`;
}

function formatTarget(value: number, label: string) {
  if (["G", "MQ"].includes(label)) return `¥${yen(Math.round(value))}`;
  return Math.round(value).toLocaleString("ja-JP");
}

function rankLabel(index: number) {
  return ["1st", "2nd", "3rd"][index] || `${index + 1}th`;
}

function valueClass(value: number) {
  return value < 0 ? "negative" : "positive";
}

async function fetchExpenseRows(
  supabase: ReturnType<typeof createSupabaseServiceClient>,
): Promise<ExpenseData> {
  const [storeResult, departmentResult] = await Promise.all([
    supabase
      .from("store_expenses")
      .select("target_month, sales_department_id, store_id, category_name, amount"),
    supabase
      .from("department_expenses")
      .select("target_month, sales_department_id, category_name, amount"),
  ]);

  return {
    storeExpenses: storeResult.error ? [] : ((storeResult.data || []) as ExpenseRow[]),
    departmentExpenses: departmentResult.error ? [] : ((departmentResult.data || []) as ExpenseRow[]),
    tableMissing: isMissingExpenseTable(storeResult.error) || isMissingExpenseTable(departmentResult.error),
  };
}

function isMissingExpenseTable(error: unknown) {
  const message = error && typeof error === "object" && "message" in error ? String(error.message) : "";
  return /store_expenses|department_expenses|does not exist|schema cache/i.test(message);
}

function mapById<T extends { id: string }>(rows: T[]) {
  return new Map(rows.map((row) => [row.id, row]));
}
