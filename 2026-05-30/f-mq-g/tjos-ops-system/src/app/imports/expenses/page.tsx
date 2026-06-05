import { dateText } from "@/lib/format";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { importExpensesFile } from "./actions";

export const dynamic = "force-dynamic";

export default async function ExpenseImportPage({
  searchParams,
}: {
  searchParams?: { import_id?: string };
}) {
  const supabase = createSupabaseServiceClient();
  const { data: imports, error } = await supabase
    .from("expense_imports")
    .select(
      "id, source_name, file_name, status, total_rows, inserted_count, updated_count, skipped_count, error_count, imported_at, summary",
    )
    .order("imported_at", { ascending: false })
    .limit(10);

  const tableMissing = Boolean(error?.message?.includes("expense_imports"));
  const completedImport = searchParams?.import_id
    ? (imports || []).find((item: any) => item.id === searchParams.import_id)
    : null;
  const hasImportErrors = Number(completedImport?.error_count || 0) > 0;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">F項目・経費取り込み</h1>
          <p className="muted">
            F項目CSV/XLSXを取り込み、営業部・拠点ごとのF合計を実績管理へ反映します。
          </p>
          <p className="muted">
            想定ヘッダー：対象月、科目、営業部、店舗または部門、金額、内容、備考。
          </p>
        </div>
        <a className="button secondary" href="/imports/vehicles">
          車両CSV取込へ
        </a>
      </div>

      {tableMissing ? (
        <section className="panel auth-error" style={{ marginBottom: 14 }}>
          <strong>F取込用テーブルがまだありません。</strong>
          <p>
            Supabase SQL Editorで
            <code> supabase/f_expense_mvp.sql </code>
            を実行すると、この画面からF項目を取り込めます。
          </p>
        </section>
      ) : null}

      <section className="panel">
        <form action={importExpensesFile} className="grid">
          <div>
            <label>取り込み元</label>
            <select name="source_name" defaultValue="expense_file" disabled>
              <option value="expense_file">F項目CSV / 経費XLSX</option>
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

          <button type="submit" disabled={tableMissing}>
            F項目を取り込む
          </button>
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
            {hasImportErrors ? "F取込完了（一部エラーあり）" : "F取込完了！"}
          </strong>

          {completedImport ? (
            <>
              <p className="muted" style={{ marginTop: 6 }}>
                {completedImport.file_name} の取り込み結果です。
              </p>
              <div className="import-result-grid">
                <ImportResultCard label="総行数" value={completedImport.total_rows} />
                <ImportResultCard label="新規" value={completedImport.inserted_count} />
                <ImportResultCard label="更新" value={completedImport.updated_count} />
                <ImportResultCard label="スキップ" value={completedImport.skipped_count} />
                <ImportResultCard label="エラー" value={completedImport.error_count} danger={hasImportErrors} />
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
        <h2 style={{ marginTop: 0 }}>F反映ルール</h2>
        <div className="field-list">
          <div className="field">
            <strong>店舗または拠点がある行</strong>
            拠点別Fとして保存し、店舗別実績と営業部別実績に反映します。
          </div>
          <div className="field">
            <strong>営業部のみの行</strong>
            営業部直下のFとして保存し、営業部別実績と本部合計に反映します。
          </div>
          <div className="field">
            <strong>Gの計算</strong>
            実績管理では G = MQ - F で表示します。
          </div>
        </div>
      </section>

      <section className="panel" style={{ marginTop: 14 }}>
        <h2 style={{ marginTop: 0 }}>直近のF取り込み履歴</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>日時</th>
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
              {imports?.length ? (
                imports.map((item: any) => (
                  <tr key={item.id}>
                    <td>{dateText(item.imported_at)}</td>
                    <td>{item.file_name}</td>
                    <td>{item.status}</td>
                    <td>{item.total_rows}</td>
                    <td>{item.inserted_count}</td>
                    <td>{item.updated_count}</td>
                    <td>{item.skipped_count}</td>
                    <td>{item.error_count}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="muted">
                    まだF取り込み履歴がありません。
                  </td>
                </tr>
              )}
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
    <div className="import-result-card">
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
