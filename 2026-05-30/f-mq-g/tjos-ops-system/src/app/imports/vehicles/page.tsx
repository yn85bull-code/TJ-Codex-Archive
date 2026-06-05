import { dateText } from "@/lib/format";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { importVehiclesCsv } from "./actions";

export const dynamic = "force-dynamic";

export default async function VehicleImportPage({
  searchParams,
}: {
  searchParams?: { import_id?: string };
}) {
  const supabase = createSupabaseServiceClient();
  const { data: imports } = await supabase
    .from("vehicle_imports")
    .select(
      "id, source_name, file_name, status, total_rows, inserted_count, updated_count, skipped_count, error_count, imported_at, summary",
    )
    .order("imported_at", { ascending: false })
    .limit(10);

  const completedImport = searchParams?.import_id
    ? (imports || []).find((item: any) => item.id === searchParams.import_id)
    : null;
  const hasImportErrors = Number(completedImport?.error_count || 0) > 0;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">車両データ取り込み</h1>
          <p className="muted">
            車台番号をキーに、査定CSV・買取契約・販売契約を1台の車両進捗へ統合します。
          </p>
          <p className="muted">
            ファイル名に「買取契約」「販売契約」が入っている場合は、取り込み元を自動判定します。
          </p>
        </div>
        <a className="button secondary" href="/imports/expenses">
          F項目取込へ
        </a>
      </div>

      <section className="panel">
        <form action={importVehiclesCsv} className="grid">
          <div>
            <label>取り込み元</label>
            <select name="source_name" defaultValue="satei_csv">
              <option value="satei_csv">査定CSV</option>
              <option value="purchase_contract_xlsx">買取契約XLSX</option>
              <option value="sales_contract_xlsx">販売契約XLSX</option>
            </select>
          </div>

          <div>
            <label>ファイル</label>
            <input
              type="file"
              name="file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              required
            />
          </div>

          <button type="submit">取り込み開始</button>
        </form>
      </section>

      {searchParams?.import_id ? (
        <section
          className="panel"
          style={{
            marginTop: 14,
            borderColor: hasImportErrors ? "var(--red)" : "#16a34a",
            borderWidth: 3,
            background: hasImportErrors ? "#fff5f5" : "#f0fdf4",
          }}
        >
          <strong style={{ display: "block", fontSize: 22 }}>
            {hasImportErrors ? "取込完了（一部エラーあり）" : "取込完了！"}
          </strong>

          {completedImport ? (
            <>
              <p className="muted" style={{ marginTop: 6 }}>
                {completedImport.file_name} の取り込み結果です。
              </p>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(5, minmax(120px, 1fr))",
                  gap: 10,
                  marginTop: 12,
                }}
              >
                <ImportResultCard
                  label="総行数"
                  value={completedImport.total_rows}
                />
                <ImportResultCard
                  label="新規"
                  value={completedImport.inserted_count}
                />
                <ImportResultCard
                  label="更新"
                  value={completedImport.updated_count}
                />
                <ImportResultCard
                  label="スキップ"
                  value={completedImport.skipped_count}
                />
                <ImportResultCard
                  label="エラー"
                  value={completedImport.error_count}
                  danger={hasImportErrors}
                />
              </div>
            </>
          ) : (
            <p className="muted" style={{ marginBottom: 0 }}>
              下の取り込み履歴で追加・更新・スキップ・エラー件数を確認してください。
            </p>
          )}
        </section>
      ) : null}

      <section className="panel" style={{ marginTop: 14 }}>
        <h2 style={{ marginTop: 0 }}>統合ルール</h2>
        <div className="field-list">
          <div className="field">
            <strong>査定CSV</strong>
            車両基本情報、査定結果、商談担当、入庫金額を取り込みます。
          </div>
          <div className="field">
            <strong>買取契約XLSX</strong>
            顧客情報、入庫予定日、書類予定日、支払予定日、完了日を統合します。
          </div>
          <div className="field">
            <strong>販売契約XLSX</strong>
            販売済み、入金、書類、整備、名義変更、納車予定を統合します。
          </div>
        </div>
      </section>

      <section className="panel" style={{ marginTop: 14 }}>
        <h2 style={{ marginTop: 0 }}>直近の取り込み履歴</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>日時</th>
                <th>取り込み元</th>
                <th>ファイル</th>
                <th>状態</th>
                <th>総行数</th>
                <th>新規</th>
                <th>更新</th>
                <th>スキップ</th>
                <th>エラー</th>
              </tr>
            </thead>
            <tbody>
              {(imports || []).map((item: any) => (
                <tr key={item.id}>
                  <td>{dateText(item.imported_at)}</td>
                  <td>{sourceLabel(item.source_name)}</td>
                  <td>{item.file_name}</td>
                  <td>{item.status}</td>
                  <td>{item.total_rows}</td>
                  <td>{item.inserted_count}</td>
                  <td>{item.updated_count}</td>
                  <td>{item.skipped_count}</td>
                  <td>{item.error_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function ImportResultCard({
  label,
  value,
  danger = false,
}: {
  label: string;
  value: number | string;
  danger?: boolean;
}) {
  return (
    <div
      style={{
        border: "2px solid #111",
        background: "#fff",
        padding: "12px 14px",
        minHeight: 70,
      }}
    >
      <div className="muted" style={{ fontWeight: 700 }}>
        {label}
      </div>
      <div
        style={{
          fontSize: 26,
          fontWeight: 900,
          color: danger ? "var(--red)" : "#111",
        }}
      >
        {value ?? 0}
      </div>
    </div>
  );
}

function sourceLabel(value: string) {
  const labels: Record<string, string> = {
    satei_csv: "査定CSV",
    purchase_contract_xlsx: "買取契約XLSX",
    sales_contract_xlsx: "販売契約XLSX",
  };
  return labels[value] || value;
}
