import { dateText, statusLabel } from "@/lib/format";
import { createSupabaseServiceClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type SearchParams = {
  q?: string;
  department?: string;
  store?: string;
  status?: string;
};

type VehicleRow = {
  id: string;
  chassis_number: string | null;
  normalized_chassis_number: string | null;
  registration_number: string | null;
  customer_name: string | null;
  car_name: string | null;
  grade: string | null;
  purchase_staff_name: string | null;
  purchase_date: string | null;
  sales_department_id: string | null;
  store_id: string | null;
  raw_data: any;
};

type VehicleProgress = {
  vehicle_id: string;
  transaction_status: string | null;
  receiving_status: string | null;
  document_status: string | null;
  payment_status: string | null;
  expected_receiving_date: string | null;
  received_date: string | null;
  document_due_date: string | null;
  document_received_date: string | null;
  payment_due_date: string | null;
  payment_date: string | null;
};

type Assessment = {
  vehicle_id: string;
  assessment_id: string | null;
  assessment_date: string | null;
  result: string | null;
  internal_sales_route_label: string | null;
  assessment_destination: string | null;
};

type Registration = {
  vehicle_id: string;
  registration_number: string | null;
};

type Alert = {
  vehicle_id: string;
  id: string;
  severity: string | null;
  title: string | null;
  is_active: boolean | null;
};

type NamedMaster = {
  id: string;
  name: string | null;
};

export default async function VehiclesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const supabase = createSupabaseServiceClient();
  const q = searchParams.q?.trim() || "";
  const departmentFilter = searchParams.department?.trim() || "";
  const storeFilter = searchParams.store?.trim() || "";
  const statusFilter = searchParams.status?.trim() || "";

  let vehicleQuery = supabase
    .from("vehicles")
    .select(
      `
      id,
      chassis_number,
      normalized_chassis_number,
      registration_number,
      customer_name,
      car_name,
      grade,
      purchase_staff_name,
      purchase_date,
      sales_department_id,
      store_id,
      raw_data
    `,
      { count: "exact" },
    )
    .order("updated_at", { ascending: false })
    .limit(200);

  if (q) {
    const normalizedQ = normalizeSearchChassis(q);
    vehicleQuery = vehicleQuery.or(
      [
        `chassis_number.ilike.%${q}%`,
        `normalized_chassis_number.ilike.%${normalizedQ}%`,
        `registration_number.ilike.%${q}%`,
        `customer_name.ilike.%${q}%`,
        `car_name.ilike.%${q}%`,
        `purchase_staff_name.ilike.%${q}%`,
      ].join(","),
    );
  }

  const { data, error, count } = await vehicleQuery;

  if (error) {
    return (
      <section className="panel">
        <h1 className="page-title">車両進捗管理</h1>
        <p className="muted">データ取得中にエラーが発生しました。</p>
        <p>{error.message}</p>
      </section>
    );
  }

  const vehicles = (data || []) as VehicleRow[];
  const vehicleIds = vehicles.map((vehicle) => vehicle.id);

  const {
    assessmentsByVehicle,
    registrationsByVehicle,
    progressByVehicle,
    alertsByVehicle,
    departmentsById,
    storesById,
    relatedError,
  } = await loadVehicleRelations(supabase, vehicleIds);

  if (relatedError) {
    return (
      <section className="panel">
        <h1 className="page-title">車両進捗管理</h1>
        <p className="muted">関連データ取得中にエラーが発生しました。</p>
        <p>{relatedError}</p>
      </section>
    );
  }

  const filteredVehicles = vehicles.filter((vehicle) => {
    const progress = progressByVehicle.get(vehicle.id);
    const departmentName = departmentsById.get(vehicle.sales_department_id || "")?.name || "";
    const storeName = storesById.get(vehicle.store_id || "")?.name || "";

    if (departmentFilter && !departmentName.includes(departmentFilter)) return false;
    if (storeFilter && !storeName.includes(storeFilter)) return false;
    if (
      statusFilter &&
      ![
        progress?.transaction_status,
        progress?.receiving_status,
        progress?.document_status,
        progress?.payment_status,
      ]
        .map((value) => statusLabel(value))
        .some((label) => label.includes(statusFilter) || String(label) === statusFilter)
    ) {
      return false;
    }

    return true;
  });

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">車両進捗一覧</h1>
          <p className="muted">
            入庫、書類、振込、名変、所有権解除の進捗を車台番号単位で確認します。
          </p>
        </div>
        <a className="button" href="/imports/vehicles">
          CSV取込
        </a>
      </div>

      <form className="panel toolbar" action="/vehicles">
        <div>
          <label>検索</label>
          <input
            name="q"
            defaultValue={q}
            placeholder="車台番号・車種・顧客名・担当・登録ナンバー"
          />
        </div>
        <div>
          <label>営業部</label>
          <input
            name="department"
            defaultValue={departmentFilter}
            placeholder="任意"
          />
        </div>
        <div>
          <label>拠点</label>
          <input name="store" defaultValue={storeFilter} placeholder="任意" />
        </div>
        <div>
          <label>ステータス</label>
          <input name="status" defaultValue={statusFilter} placeholder="任意" />
        </div>
        <button type="submit">検索</button>
      </form>

      <section className="panel" style={{ marginTop: 14 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 12,
          }}
        >
          <strong>表示中: {filteredVehicles.length} 台</strong>
          <span className="muted">登録総数: {count ?? 0} 台</span>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>営業部</th>
                <th>拠点</th>
                <th>買取担当</th>
                <th>車種</th>
                <th>グレード</th>
                <th>車台番号</th>
                <th>査定ID</th>
                <th>販路</th>
                <th>評価</th>
                <th>登録ナンバー</th>
                <th>買取日</th>
                <th>入庫予定</th>
                <th>入庫日</th>
                <th>書類予定</th>
                <th>書類受領</th>
                <th>振込予定</th>
                <th>振込日</th>
                <th>取引</th>
                <th>アラート</th>
              </tr>
            </thead>
            <tbody>
              {filteredVehicles.map((vehicle) => {
                const progress = progressByVehicle.get(vehicle.id);
                const assessment = assessmentsByVehicle.get(vehicle.id);
                const registration = registrationsByVehicle.get(vehicle.id);
                const department = departmentsById.get(vehicle.sales_department_id || "");
                const store = storesById.get(vehicle.store_id || "");
                const activeAlerts = (alertsByVehicle.get(vehicle.id) || []).filter(
                  (alert) => alert.is_active,
                );

                return (
                  <tr key={vehicle.id}>
                    <td>{department?.name || "-"}</td>
                    <td>{store?.name || "-"}</td>
                    <td>{vehicle.purchase_staff_name || "-"}</td>
                    <td>{vehicle.car_name || "-"}</td>
                    <td>{vehicle.grade || "-"}</td>
                    <td>
                      <a href={`/vehicles/${vehicle.id}`}>{displayChassis(vehicle)}</a>
                    </td>
                    <td>{assessment?.assessment_id || "-"}</td>
                    <td>{routeText(vehicle, assessment)}</td>
                    <td>{scoreText(vehicle, assessment)}</td>
                    <td>
                      {registration?.registration_number ||
                        vehicle.registration_number ||
                        "-"}
                    </td>
                    <td>{dateText(vehicle.purchase_date)}</td>
                    <td>{dateText(progress?.expected_receiving_date)}</td>
                    <td>{dateText(progress?.received_date)}</td>
                    <td>{dateText(progress?.document_due_date)}</td>
                    <td>{dateText(progress?.document_received_date)}</td>
                    <td>{dateText(progress?.payment_due_date)}</td>
                    <td>{dateText(progress?.payment_date)}</td>
                    <td>
                      <span className="badge">
                        {statusLabel(progress?.transaction_status)}
                      </span>
                    </td>
                    <td>
                      {activeAlerts.length ? (
                        <span className="badge red">{activeAlerts.length}件</span>
                      ) : (
                        <span className="badge green">なし</span>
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

async function loadVehicleRelations(supabase: any, vehicleIds: string[]) {
  const empty = {
    assessmentsByVehicle: new Map<string, Assessment>(),
    registrationsByVehicle: new Map<string, Registration>(),
    progressByVehicle: new Map<string, VehicleProgress>(),
    alertsByVehicle: new Map<string, Alert[]>(),
    departmentsById: new Map<string, NamedMaster>(),
    storesById: new Map<string, NamedMaster>(),
    relatedError: "",
  };

  if (vehicleIds.length === 0) return empty;

  const [
    assessmentsResult,
    registrationsResult,
    progressResult,
    alertsResult,
    departmentsResult,
    storesResult,
  ] = await Promise.all([
    supabase
      .from("assessments")
      .select(
        "vehicle_id, assessment_id, assessment_date, result, internal_sales_route_label, assessment_destination",
      )
      .in("vehicle_id", vehicleIds)
      .order("assessment_date", { ascending: false }),
    supabase
      .from("vehicle_registration_numbers")
      .select("vehicle_id, registration_number")
      .in("vehicle_id", vehicleIds),
    supabase
      .from("vehicle_progress")
      .select(
        "vehicle_id, transaction_status, receiving_status, document_status, payment_status, expected_receiving_date, received_date, document_due_date, document_received_date, payment_due_date, payment_date",
      )
      .in("vehicle_id", vehicleIds),
    supabase
      .from("vehicle_alerts")
      .select("vehicle_id, id, severity, title, is_active")
      .in("vehicle_id", vehicleIds),
    supabase.from("sales_departments").select("id, name"),
    supabase.from("stores").select("id, name"),
  ]);

  const relatedError =
    optionalTableError(assessmentsResult.error?.message) ||
    optionalTableError(registrationsResult.error?.message) ||
    optionalTableError(alertsResult.error?.message) ||
    progressResult.error?.message ||
    departmentsResult.error?.message ||
    storesResult.error?.message ||
    "";

  const assessmentsByVehicle = new Map<string, Assessment>();
  for (const row of (assessmentsResult.data || []) as Assessment[]) {
    if (!assessmentsByVehicle.has(row.vehicle_id)) assessmentsByVehicle.set(row.vehicle_id, row);
  }

  const registrationsByVehicle = new Map<string, Registration>();
  for (const row of (registrationsResult.data || []) as Registration[]) {
    registrationsByVehicle.set(row.vehicle_id, row);
  }

  const progressByVehicle = new Map<string, VehicleProgress>();
  for (const row of (progressResult.data || []) as VehicleProgress[]) {
    progressByVehicle.set(row.vehicle_id, row);
  }

  const alertsByVehicle = new Map<string, Alert[]>();
  for (const row of (alertsResult.data || []) as Alert[]) {
    const current = alertsByVehicle.get(row.vehicle_id) || [];
    current.push(row);
    alertsByVehicle.set(row.vehicle_id, current);
  }

  const departmentsById = new Map<string, NamedMaster>();
  for (const row of (departmentsResult.data || []) as NamedMaster[]) {
    departmentsById.set(row.id, row);
  }

  const storesById = new Map<string, NamedMaster>();
  for (const row of (storesResult.data || []) as NamedMaster[]) {
    storesById.set(row.id, row);
  }

  return {
    assessmentsByVehicle,
    registrationsByVehicle,
    progressByVehicle,
    alertsByVehicle,
    departmentsById,
    storesById,
    relatedError,
  };
}

function displayChassis(vehicle: VehicleRow) {
  const rawChassis =
    vehicle.raw_data?.satei_csv?.["車台番号"] ||
    vehicle.raw_data?.purchase_contract_xlsx?.["車台番号"] ||
    vehicle.raw_data?.sales_contract_xlsx?.["車台番号"] ||
    vehicle.raw_data?.sales_contract_xlsx?.["車台No"];

  return String(rawChassis || vehicle.chassis_number || "-")
    .replace(/[\s　]/g, "")
    .toUpperCase();
}

function routeText(vehicle: VehicleRow, assessment?: Assessment | null) {
  return (
    readRaw(vehicle, ["販路", "種別", "区分→B2からﾍﾟｰｽﾄ"]) ||
    assessment?.internal_sales_route_label ||
    "-"
  );
}

function scoreText(vehicle: VehicleRow, assessment?: Assessment | null) {
  const exterior =
    readRaw(vehicle, ["元評価点:外装", "外装", "評価点"]) ||
    assessment?.result ||
    "";
  const interior = readRaw(vehicle, ["元評価点:内装", "内装"]) || "";
  return joinScores(exterior, interior);
}

function readRaw(vehicle: VehicleRow, keys: string[]) {
  const buckets = [
    vehicle.raw_data?.satei_csv,
    vehicle.raw_data?.purchase_contract_xlsx,
    vehicle.raw_data?.sales_contract_xlsx,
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

function normalizeSearchChassis(value: string) {
  return String(value || "")
    .replace(/[\s　\-－ーｰ−]/g, "")
    .toUpperCase()
    .trim();
}

function joinScores(exterior?: string | null, interior?: string | null) {
  const values = [exterior, interior].filter(
    (value) => value && String(value).trim() !== "",
  );
  return values.length ? values.join(" / ") : "-";
}
