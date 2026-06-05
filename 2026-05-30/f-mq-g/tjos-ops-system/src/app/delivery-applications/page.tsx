import { dateText } from "@/lib/format";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { approveDeliveryApplication } from "./actions";

export const dynamic = "force-dynamic";

export default async function DeliveryApplicationsPage() {
  const supabase = createSupabaseServiceClient();
  const { data, error } = await supabase
    .from("delivery_applications")
    .select(
      "id, status, desired_delivery_date, customer_name, car_name, sales_vehicle_chassis_number, submitted_at, approved_at, missing_requirements, stores(name), sales_departments(name)",
    )
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return <p className="panel">{error.message}</p>;
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">納車申請</h1>
          <p className="muted">
            納車前チェック、申請、承認、差戻し、完了までのフローを管理します。
          </p>
        </div>
      </div>

      <section className="panel">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>状態</th>
                <th>営業部</th>
                <th>店舗</th>
                <th>車種</th>
                <th>車台番号</th>
                <th>顧客名</th>
                <th>納車予定</th>
                <th>不足</th>
                <th>承認</th>
              </tr>
            </thead>
            <tbody>
              {(data || []).map((row: any) => {
                const salesDepartment = first(row.sales_departments);
                const store = first(row.stores);
                const missingCount = Array.isArray(row.missing_requirements)
                  ? row.missing_requirements.length
                  : 0;

                return (
                  <tr key={row.id}>
                    <td>
                      <span
                        className={
                          row.status === "approved"
                            ? "badge green"
                            : row.status === "returned"
                              ? "badge red"
                              : "badge"
                        }
                      >
                        {deliveryStatusLabel(row.status)}
                      </span>
                    </td>
                    <td>{salesDepartment?.name || "-"}</td>
                    <td>{store?.name || "-"}</td>
                    <td>{row.car_name || "-"}</td>
                    <td>{row.sales_vehicle_chassis_number || "-"}</td>
                    <td>{row.customer_name || "-"}</td>
                    <td>{dateText(row.desired_delivery_date)}</td>
                    <td>{missingCount}件</td>
                    <td>
                      {row.status !== "approved" && (
                        <form action={approveDeliveryApplication}>
                          <input type="hidden" name="id" value={row.id} />
                          <button type="submit">承認</button>
                        </form>
                      )}
                    </td>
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

function deliveryStatusLabel(status: string | null | undefined) {
  const labels: Record<string, string> = {
    draft: "下書き",
    submitted: "申請中",
    approved: "承認済",
    returned: "差戻し",
    completed: "完了",
  };

  return status ? labels[status] || status : "-";
}
