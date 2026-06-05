export type VehicleListRow = {
  id: string;
  chassis_number: string | null;
  registration_number?: string | null;
  customer_name: string | null;
  car_name: string | null;
  grade?: string | null;
  purchase_staff_name: string | null;
  approver_name?: string | null;
  contract_amount: number | string | null;
  purchase_date: string | null;
  purchase_contract_date?: string | null;
  sales_department_id: string | null;
  store_id: string | null;
  raw_data: any;
};

export type ProgressRow = {
  vehicle_id: string;
  transaction_status?: string | null;
  receiving_status?: string | null;
  document_status?: string | null;
  payment_status?: string | null;
  name_change_status?: string | null;
  expected_receiving_date?: string | null;
  received_date?: string | null;
  document_due_date?: string | null;
  document_expected_arrival_date?: string | null;
  document_received_date?: string | null;
  payment_due_date?: string | null;
  payment_date?: string | null;
  name_change_due_date?: string | null;
};

export type NamedMaster = {
  id: string;
  name: string | null;
  sales_department_id?: string | null;
};

const SOURCE_ORDER = ["satei_csv", "purchase_contract_xlsx", "sales_contract_xlsx"];

export function displayChassis(vehicle: VehicleListRow | any) {
  const rawChassis =
    vehicle?.raw_data?.satei_csv?.["車台番号"] ||
    vehicle?.raw_data?.purchase_contract_xlsx?.["車台番号"] ||
    vehicle?.raw_data?.sales_contract_xlsx?.["車台番号"] ||
    vehicle?.raw_data?.sales_contract_xlsx?.["車台No"] ||
    vehicle?.chassis_number;

  return String(rawChassis || "-")
    .replace(/[\s　]/g, "")
    .toUpperCase();
}

export function rawValue(vehicle: VehicleListRow | any, keys: string[], source?: string) {
  const buckets = source
    ? [vehicle?.raw_data?.[source]]
    : SOURCE_ORDER.map((sourceName) => vehicle?.raw_data?.[sourceName]);

  for (const bucket of buckets) {
    if (!bucket) continue;
    for (const key of keys) {
      const value = bucket[key];
      if (value !== undefined && value !== null && String(value).trim() !== "") {
        return String(value).trim();
      }
    }
  }

  return "";
}

export function numberValue(value: unknown) {
  const parsed = Number(String(value ?? "").replace(/[￥¥,\s　]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function moneyFrom(vehicle: VehicleListRow | any, keys: string[], source?: string) {
  return numberValue(rawValue(vehicle, keys, source));
}

export function hasSource(vehicle: VehicleListRow | any, source: string) {
  const raw = vehicle?.raw_data?.[source];
  return Boolean(raw && Object.keys(raw).length > 0);
}

export function groupName(
  id: string | null | undefined,
  map: Map<string, NamedMaster>,
  fallback = "-",
) {
  if (!id) return fallback;
  return map.get(id)?.name || fallback;
}

export function sourceBadge(vehicle: VehicleListRow | any) {
  const labels = [
    hasSource(vehicle, "satei_csv") && "査定",
    hasSource(vehicle, "purchase_contract_xlsx") && "買取契約",
    hasSource(vehicle, "sales_contract_xlsx") && "販売契約",
  ].filter(Boolean);

  return labels.length ? labels.join(" / ") : "-";
}
