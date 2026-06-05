import { dateText } from "@/lib/format";
import { createSupabaseServiceClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

export default async function FleetPage() {
  const supabase = createSupabaseServiceClient();
  const { data, error } = await supabase
    .from("fleet_vehicles")
    .select(
      "id, vehicle_type, status, chassis_number, car_name, registration_number, current_customer_name, inspection_due_date, insurance_due_date, stores(name), sales_departments(name)",
    )
    .order("updated_at", { ascending: false })
    .limit(50);

  if (error) {
    return <p className="panel">{error.message}</p>;
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">代車管理</h1>
          <p className="muted">
            代車・営業車の貸出、返却、車検、保険、備品、修理履歴を管理します。
          </p>
        </div>
      </div>

      <section className="panel">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>種別</th>
                <th>状態</th>
                <th>営業部</th>
                <th>保管拠点</th>
                <th>車種</th>
                <th>車台番号</th>
                <th>ナンバー</th>
                <th>現在貸出先</th>
                <th>車検期限</th>
                <th>保険期限</th>
              </tr>
            </thead>
            <tbody>
              {(data || []).map((row: any) => {
                const salesDepartment = first(row.sales_departments);
                const store = first(row.stores);

                return (
                  <tr key={row.id}>
                    <td>{row.vehicle_type === "loaner" ? "代車" : "営業車"}</td>
                    <td>
                      <span
                        className={
                          row.status === "available" ? "badge green" : "badge"
                        }
                      >
                        {fleetStatusLabel(row.status)}
                      </span>
                    </td>
                    <td>{salesDepartment?.name || "-"}</td>
                    <td>{store?.name || "-"}</td>
                    <td>{row.car_name || "-"}</td>
                    <td>{row.chassis_number || "-"}</td>
                    <td>{row.registration_number || "-"}</td>
                    <td>{row.current_customer_name || "-"}</td>
                    <td>{dateText(row.inspection_due_date)}</td>
                    <td>{dateText(row.insurance_due_date)}</td>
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

function first<T>(value: T[] | T | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] || null : value;
}

function fleetStatusLabel(status: string | null | undefined) {
  const labels: Record<string, string> = {
    available: "使用可能",
    rented: "貸出中",
    maintenance: "整備中",
    retired: "廃止",
  };

  return status ? labels[status] || status : "-";
}
