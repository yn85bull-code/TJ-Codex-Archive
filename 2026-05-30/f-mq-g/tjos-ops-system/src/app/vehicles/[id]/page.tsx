import { dateText, statusLabel, yen } from "@/lib/format";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { updateVehicleProgress } from "../actions";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function VehicleDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const supabase = createSupabaseServiceClient();
  const { data: vehicle, error } = await supabase
    .from("vehicles")
    .select("*")
    .eq("id", params.id)
    .single();

  if (error || !vehicle) {
    return <p className="panel">{error?.message || "車両が見つかりません。"}</p>;
  }

  const [
    assessmentResult,
    registrationResult,
    progressResult,
    alertsResult,
    departmentResult,
    storeResult,
  ] = await Promise.all([
    supabase
      .from("assessments")
      .select("*")
      .eq("vehicle_id", vehicle.id)
      .order("assessment_date", { ascending: false })
      .limit(1),
    supabase
      .from("vehicle_registration_numbers")
      .select("*")
      .eq("vehicle_id", vehicle.id)
      .limit(1),
    supabase.from("vehicle_progress").select("*").eq("vehicle_id", vehicle.id).limit(1),
    supabase.from("vehicle_alerts").select("*").eq("vehicle_id", vehicle.id),
    vehicle.sales_department_id
      ? supabase
          .from("sales_departments")
          .select("id, name")
          .eq("id", vehicle.sales_department_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    vehicle.store_id
      ? supabase.from("stores").select("id, name").eq("id", vehicle.store_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const relatedError =
    optionalTableError(assessmentResult.error?.message) ||
    optionalTableError(registrationResult.error?.message) ||
    optionalTableError(alertsResult.error?.message) ||
    progressResult.error?.message ||
    departmentResult.error?.message ||
    storeResult.error?.message ||
    "";

  if (relatedError) {
    return (
      <section className="panel">
        <h1 className="page-title">車両詳細</h1>
        <p className="muted">関連データ取得中にエラーが発生しました。</p>
        <p>{relatedError}</p>
      </section>
    );
  }

  const assessment = assessmentResult.data?.[0] || {};
  const registration = registrationResult.data?.[0] || {};
  const progress = progressResult.data?.[0] || {};
  const alerts = (alertsResult.data || []).filter((alert: any) => alert.is_active);
  const department = departmentResult.data;
  const store = storeResult.data;
  const chassis = displayChassis(vehicle);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{vehicle.car_name || "車両詳細"}</h1>
          <p className="muted">{chassis}</p>
        </div>
        <a className="button secondary" href="/vehicles">
          一覧へ戻る
        </a>
      </div>

      <div className="grid grid-3">
        <section className="panel">
          <h2>基本情報</h2>
          <div className="field-list">
            <Field label="営業部" value={department?.name} />
            <Field label="拠点" value={store?.name} />
            <Field label="買取担当" value={vehicle.purchase_staff_name} />
            <Field label="決裁者" value={vehicle.approver_name} />
            <Field label="顧客名" value={vehicle.customer_name} />
            <Field label="契約金額" value={yen(vehicle.contract_amount)} />
            <Field label="買取日" value={dateText(vehicle.purchase_date)} />
            <Field
              label="登録ナンバー"
              value={registration.registration_number || vehicle.registration_number}
            />
            <Field label="査定ID" value={assessment.assessment_id} />
            <Field label="販路" value={routeText(vehicle, assessment)} />
            <Field
              label="展示販売拠点"
              value={
                readRaw(vehicle, ["展示販売店", "商品化拠点", "販売店"]) ||
                assessment.display_sales_store_name
              }
            />
            <Field
              label="外装・内装評価"
              value={scoreText(vehicle, assessment)}
            />
            <Field
              label="顧客所在地"
              value={
                vehicle.customer_area ||
                assessment.customer_area ||
                readRaw(vehicle, ["顧客住所", "住所", "都道府県"])
              }
            />
          </div>
        </section>

        <section className="panel">
          <h2>現在ステータス</h2>
          <div className="field-list">
            <Field label="取引" value={statusLabel(progress.transaction_status)} />
            <Field label="入庫" value={statusLabel(progress.receiving_status)} />
            <Field label="書類" value={statusLabel(progress.document_status)} />
            <Field label="振込" value={statusLabel(progress.payment_status)} />
            <Field label="名義変更" value={statusLabel(progress.name_change_status)} />
            <Field
              label="所有権解除"
              value={statusLabel(progress.ownership_release_status)}
            />
          </div>
        </section>

        <section className="panel">
          <h2>アラート</h2>
          {alerts.length ? (
            <div className="grid">
              {alerts.map((alert: any) => (
                <div key={alert.id}>
                  <span className="badge red">{alert.severity}</span>
                  <strong style={{ marginLeft: 8 }}>{alert.title}</strong>
                  <p className="muted">{alert.body}</p>
                </div>
              ))}
            </div>
          ) : (
            <span className="badge green">未対応アラートなし</span>
          )}
        </section>
      </div>

      <section className="panel" style={{ marginTop: 14 }}>
        <h2>進捗更新</h2>
        <form className="toolbar" action={updateVehicleProgress}>
          <input type="hidden" name="vehicle_id" value={vehicle.id} />
          <div>
            <label>取引ステータス</label>
            <select
              name="transaction_status"
              defaultValue={progress.transaction_status || "not_started"}
            >
              <option value="not_started">未着手</option>
              <option value="in_progress">進行中</option>
              <option value="payment_checking">振込確認中</option>
              <option value="payment_completed">振込完了</option>
              <option value="in_stock">在庫中</option>
              <option value="completed">取引完了</option>
              <option value="cancelled">キャンセル</option>
              <option value="app_field_missing">APP入力漏れ</option>
              <option value="assessment_difference_urgent">査定相違 即確認</option>
            </select>
          </div>
          <div>
            <label>入庫</label>
            <select name="receiving_status" defaultValue={progress.receiving_status || "not_started"}>
              <option value="not_started">未着手</option>
              <option value="waiting">待ち</option>
              <option value="in_progress">進行中</option>
              <option value="completed">完了</option>
              <option value="overdue">超過</option>
            </select>
          </div>
          <div>
            <label>書類</label>
            <select name="document_status" defaultValue={progress.document_status || "not_started"}>
              <option value="not_started">未着手</option>
              <option value="waiting">待ち</option>
              <option value="in_progress">進行中</option>
              <option value="completed">完了</option>
              <option value="overdue">超過</option>
            </select>
          </div>
          <div>
            <label>振込</label>
            <select name="payment_status" defaultValue={progress.payment_status || "not_started"}>
              <option value="not_started">未着手</option>
              <option value="waiting">待ち</option>
              <option value="in_progress">進行中</option>
              <option value="completed">完了</option>
              <option value="overdue">超過</option>
            </select>
          </div>
          <button type="submit">更新</button>
        </form>
      </section>
    </>
  );
}

function displayChassis(vehicle: any) {
  const rawChassis =
    vehicle?.raw_data?.satei_csv?.["車台番号"] ||
    vehicle?.raw_data?.purchase_contract_xlsx?.["車台番号"] ||
    vehicle?.raw_data?.sales_contract_xlsx?.["車台番号"] ||
    vehicle?.raw_data?.sales_contract_xlsx?.["車台No"];

  return String(rawChassis || vehicle?.chassis_number || "-")
    .replace(/[\s　]/g, "")
    .toUpperCase();
}

function routeText(vehicle: any, assessment?: any) {
  return (
    readRaw(vehicle, ["販路", "種別", "区分→B2からﾍﾟｰｽﾄ"]) ||
    assessment?.internal_sales_route_label ||
    "-"
  );
}

function scoreText(vehicle: any, assessment?: any) {
  const exterior =
    readRaw(vehicle, ["元評価点:外装", "外装", "評価点"]) ||
    assessment?.result ||
    "";
  const interior = readRaw(vehicle, ["元評価点:内装", "内装"]) || "";
  return joinScores(exterior, interior);
}

function readRaw(vehicle: any, keys: string[]) {
  const buckets = [
    vehicle?.raw_data?.satei_csv,
    vehicle?.raw_data?.purchase_contract_xlsx,
    vehicle?.raw_data?.sales_contract_xlsx,
  ];

  for (const bucket of buckets) {
    if (!bucket) continue;
    for (const key of keys) {
      const value = bucket[key];
      if (value !== undefined && value !== null && String(value).trim() !== "") {
        return String(value);
      }
    }
  }

  return "";
}

function optionalTableError(message?: string) {
  if (!message) return "";
  if (message.includes("Could not find the table")) return "";
  if (message.includes("schema cache")) return "";
  return message;
}

function Field({
  label,
  value,
}: {
  label: string;
  value?: string | number | null;
}) {
  return (
    <div className="field">
      <strong>{label}</strong>
      <span>{value || "-"}</span>
    </div>
  );
}

function joinScores(exterior?: string | null, interior?: string | null) {
  const values = [exterior, interior].filter(
    (value) => value && String(value).trim() !== "",
  );
  return values.length ? values.join(" / ") : "-";
}
