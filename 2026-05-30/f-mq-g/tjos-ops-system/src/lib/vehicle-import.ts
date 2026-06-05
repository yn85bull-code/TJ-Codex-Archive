import type { SupabaseClient } from "@supabase/supabase-js";
import * as XLSX from "xlsx";

export type ImportSource = "satei_csv" | "purchase_contract_xlsx" | "sales_contract_xlsx";

type RawRow = Record<string, string>;

type ScopeCache = {
  departments: Array<{ id: string; name: string }>;
  stores: Array<{ id: string; name: string; sales_department_id: string | null }>;
};

type ImportCounters = {
  inserted: number;
  updated: number;
  skipped: number;
  errors: number;
  deliveryDrafts: number;
};

type ParsedRows = {
  rows: RawRow[];
  detectedHeaderRow: number;
};

export async function parseVehicleImportFile(file: File, sourceName: ImportSource): Promise<ParsedRows> {
  const buffer = Buffer.from(await file.arrayBuffer());

  if (sourceName === "satei_csv") {
    const text = new TextDecoder("shift_jis").decode(buffer);
    const records = parseCsvRecords(text);
    const headerRowIndex = records.findIndex((record) => record.includes("査定ID") && record.includes("車台番号"));
    const safeHeaderRowIndex = headerRowIndex === -1 ? 0 : headerRowIndex;
    const headers = records[safeHeaderRowIndex] || [];
    const rows = records.slice(safeHeaderRowIndex + 1).map((cells) => rowFromHeaders(headers, cells));

    return {
      rows,
      detectedHeaderRow: safeHeaderRowIndex + 1
    };
  }

  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: false });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<RawRow>(sheet, {
    defval: "",
    raw: false
  });

  return {
    rows: rows.map(normalizeRawRow),
    detectedHeaderRow: 1
  };
}

export async function importVehicleRows(params: {
  supabase: SupabaseClient;
  sourceName: ImportSource;
  fileName: string;
  rows: RawRow[];
  detectedHeaderRow: number;
}) {
  const { supabase, sourceName, fileName, rows, detectedHeaderRow } = params;
  const scopeCache = await loadScopeCache(supabase);

  const { data: importBatch, error: importError } = await supabase
    .from("vehicle_imports")
    .insert({
      source_name: sourceName,
      file_name: fileName,
      status: "processing",
      total_rows: rows.length,
      summary: { detectedHeaderRow }
    })
    .select("id")
    .single();

  if (importError) throw new Error(importError.message);

  const counters: ImportCounters = {
    inserted: 0,
    updated: 0,
    skipped: 0,
    errors: 0,
    deliveryDrafts: 0
  };

  for (let index = 0; index < rows.length; index++) {
    const rowNumber = detectedHeaderRow + index + 1;
    const raw = normalizeRawRow(rows[index]);

    try {
      const result = await importOneVehicleRow({
        supabase,
        sourceName,
        importId: importBatch.id,
        rowNumber,
        raw,
        scopeCache
      });

      counters[result.status]++;
      if (result.deliveryCreated) counters.deliveryDrafts++;
    } catch (error) {
      counters.errors++;
      await supabase.from("vehicle_import_rows").insert({
        import_id: importBatch.id,
        row_number: rowNumber,
        status: "error",
        raw_data: raw,
        error_message: error instanceof Error ? error.message : String(error)
      });
    }
  }

  await supabase
    .from("vehicle_imports")
    .update({
      status: counters.errors ? "completed_with_errors" : "completed",
      inserted_count: counters.inserted,
      updated_count: counters.updated,
      skipped_count: counters.skipped,
      error_count: counters.errors,
      summary: {
        sourceName,
        detectedHeaderRow,
        inserted: counters.inserted,
        updated: counters.updated,
        skipped: counters.skipped,
        errors: counters.errors,
        deliveryDrafts: counters.deliveryDrafts
      }
    })
    .eq("id", importBatch.id);

  return {
    importId: importBatch.id as string,
    ...counters
  };
}

async function importOneVehicleRow(params: {
  supabase: SupabaseClient;
  sourceName: ImportSource;
  importId: string;
  rowNumber: number;
  raw: RawRow;
  scopeCache: ScopeCache;
}): Promise<{ status: "inserted" | "updated" | "skipped"; deliveryCreated: boolean }> {
  const { supabase, sourceName, importId, rowNumber, raw, scopeCache } = params;
  const rawChassis = get(raw, "車台番号", "車台No");
  const chassis = normalizeDisplayChassis(rawChassis);
  const normalizedChassis = normalizeChassis(rawChassis);

  if (!normalizedChassis) {
    await supabase.from("vehicle_import_rows").insert({
      import_id: importId,
      row_number: rowNumber,
      status: "skipped",
      raw_data: raw,
      error_message: "車台番号が空のためスキップしました。"
    });
    return { status: "skipped", deliveryCreated: false };
  }

  const { data: beforeVehicleByDisplay } = await supabase
    .from("vehicles")
    .select("*")
    .eq("chassis_number", chassis)
    .maybeSingle();

  const { data: beforeVehicleByNormalized } = beforeVehicleByDisplay
    ? { data: null }
    : await supabase
        .from("vehicles")
        .select("*")
        .eq("normalized_chassis_number", normalizedChassis)
        .maybeSingle();

  const beforeVehicle = beforeVehicleByDisplay || beforeVehicleByNormalized;

  const scoped = resolveScope(scopeCache, get(raw, "店舗", "店舗名"));
  const vehicleData: Record<string, any> = buildVehicleData(sourceName, raw, chassis, scoped, rowNumber);
  vehicleData.raw_data = {
    ...safeObject(beforeVehicle?.raw_data),
    [sourceName]: raw
  };

  const vehicleMutation = beforeVehicle
    ? supabase.from("vehicles").update(vehicleData).eq("id", beforeVehicle.id)
    : supabase.from("vehicles").insert(vehicleData);

  const { data: vehicle, error: vehicleError } = await vehicleMutation.select("*").single();

  if (vehicleError) throw new Error(vehicleError.message);

  const progressData: Record<string, any> = buildProgressData(sourceName, raw, vehicle.id);
  const { data: beforeProgress } = await supabase
    .from("vehicle_progress")
    .select("*")
    .eq("vehicle_id", vehicle.id)
    .maybeSingle();

  const { data: progress, error: progressError } = await supabase
    .from("vehicle_progress")
    .upsert(progressData, { onConflict: "vehicle_id" })
    .select("*")
    .single();

  if (progressError) throw new Error(progressError.message);

  let assessmentResult: Record<string, unknown> | null = null;
  let registrationResult: Record<string, unknown> | null = null;
  if (sourceName === "satei_csv") {
    assessmentResult = await upsertAssessmentFromSatei(supabase, raw, vehicle, scoped);
    registrationResult = await upsertRegistrationFromSatei(supabase, raw, vehicle);
  }

  let deliveryResult: Record<string, unknown> | null = null;
  if (sourceName === "sales_contract_xlsx") {
    deliveryResult = await upsertDeliveryDraft(supabase, raw, vehicle, scoped);
  }

  const rowStatus = beforeVehicle ? "updated" : "inserted";
  await supabase.from("vehicle_import_rows").insert({
    import_id: importId,
    row_number: rowNumber,
    chassis_number: chassis,
    status: rowStatus,
    raw_data: raw,
    mapped_data: {
      vehicle: vehicleData,
      progress: progressData,
      assessment: assessmentResult,
      registration: registrationResult,
      delivery: deliveryResult
    },
    before_data: {
      vehicle: beforeVehicle,
      progress: beforeProgress
    },
    after_data: {
      vehicle,
      progress,
      assessment: assessmentResult,
      registration: registrationResult,
      delivery: deliveryResult
    }
  });

  await supabase.from("audit_logs").insert({
    action: "import",
    module_name: "vehicle_import",
    target_table: "vehicles",
    target_record_id: vehicle.id,
    target_key: chassis,
    before_data: {
      vehicle: beforeVehicle,
      progress: beforeProgress
    },
    after_data: {
      vehicle,
      progress,
      assessment: assessmentResult,
      registration: registrationResult,
      delivery: deliveryResult
    },
    import_id: importId
  });

  return {
    status: beforeVehicle ? "updated" : "inserted",
    deliveryCreated: deliveryResult?.created === true
  };
}

function buildVehicleData(
  sourceName: ImportSource,
  raw: RawRow,
  chassis: string,
  scoped: { sales_department_id: string | null; store_id: string | null; normalizedStoreName: string },
  rowNumber: number
) {
  if (sourceName === "satei_csv") {
    return compactObject({
      chassis_number: chassis,
      sales_department_id: scoped.sales_department_id,
      store_id: scoped.store_id,
      purchase_staff_name: get(raw, "商談担当"),
      approver_name: get(raw, "値付担当", "値付担当30"),
      customer_name: get(raw, "顧客名"),
      car_name: get(raw, "車種"),
      grade: get(raw, "グレード"),
      model_year: get(raw, "年式", "モデル年"),
      registration_number: joinNonBlank([get(raw, "登録番号1"), get(raw, "登録番号2"), get(raw, "登録番号3"), get(raw, "登録番号4")], " "),
      displacement: parseNumber(get(raw, "排気量")),
      transmission: get(raw, "シフト"),
      inspection_expiry_date: parseDate(get(raw, "車検")),
      mileage: parseNumber(get(raw, "走行", "走行距離")),
      body_color: firstNonBlank(get(raw, "色名"), get(raw, "カラー")),
      exterior_score: firstNonBlank(get(raw, "評価点:外装"), get(raw, "元評価点:外装")),
      interior_score: firstNonBlank(get(raw, "評価点:内装"), get(raw, "元評価点:内装")),
      internal_sales_route_code: normalizeSalesRouteCode(get(raw, "社内販売区分", "販売区分", "区分", "査定先")),
      internal_sales_route_label: salesRouteLabel(get(raw, "社内販売区分", "販売区分", "区分", "査定先")),
      display_sales_store_name: get(raw, "展示販売拠点", "販売拠点"),
      customer_area: get(raw, "顧客居住地", "顧客住所", "都道府県"),
      contract_amount: parseNumber(get(raw, "入庫金額")),
      purchase_date: parseDate(get(raw, "査定日")),
      purchase_type: get(raw, "査定先"),
      source_system: "satei_csv",
      source_sheet: "査定",
      source_row_number: rowNumber,
      raw_data: raw
    });
  }

  if (sourceName === "purchase_contract_xlsx") {
    return compactObject({
      chassis_number: chassis,
      sales_department_id: scoped.sales_department_id,
      store_id: scoped.store_id,
      purchase_staff_name: get(raw, "担当者"),
      customer_name: get(raw, "顧客名"),
      car_name: joinNonBlank([get(raw, "メーカー"), get(raw, "車名")], " "),
      grade: get(raw, "グレード"),
      model_year: get(raw, "初度登録"),
      registration_number: get(raw, "登録番号"),
      contract_amount: parseNumber(get(raw, "契約金額")),
      purchase_contract_date: parseDate(get(raw, "契約日")),
      source_system: "purchase_contract_xlsx",
      source_sheet: "買取契約",
      source_row_number: rowNumber,
      raw_data: raw
    });
  }

  return compactObject({
    chassis_number: chassis,
    vehicle_code: get(raw, "JOCAR車両No"),
    sales_department_id: scoped.sales_department_id,
    store_id: scoped.store_id,
    car_name: joinNonBlank([get(raw, "メーカー"), get(raw, "車名")], " "),
    model_year: get(raw, "初度登録"),
    source_system: "sales_contract_xlsx",
    source_sheet: "販売契約",
    source_row_number: rowNumber,
    raw_data: raw
  });
}

function buildProgressData(sourceName: ImportSource, raw: RawRow, vehicleId: string) {
  if (sourceName === "satei_csv") {
    return compactObject({
      vehicle_id: vehicleId,
      transaction_status: mapAppraisalResult(get(raw, "結果")),
      received_date: parseDate(get(raw, "実際の入庫日")),
      receiving_status: statusFromDates(null, parseDate(get(raw, "実際の入庫日"))),
      assessment_difference_required: Boolean(get(raw, "査定相違", "査定相違 即確認"))
    });
  }

  if (sourceName === "purchase_contract_xlsx") {
    const expectedReceivingDate = parseDate(get(raw, "車両受領予定日"));
    const receivedDate = parseDate(get(raw, "車両受領日"));
    const documentExpectedDate = parseDate(get(raw, "書類受領予定日"));
    const documentReceivedDate = parseDate(get(raw, "書類受領日"));
    const paymentDueDate = parseDate(get(raw, "支払予定日"));
    const paymentDate = parseDate(get(raw, "支払日"));

    return compactObject({
      vehicle_id: vehicleId,
      transaction_status: mapPurchaseStatus(get(raw, "ステータス"), paymentDate),
      expected_receiving_date: expectedReceivingDate,
      received_date: receivedDate,
      receiving_status: statusFromDates(expectedReceivingDate, receivedDate),
      storage_location: get(raw, "受領場所"),
      document_expected_arrival_date: documentExpectedDate,
      document_due_date: documentExpectedDate,
      document_received_date: documentReceivedDate,
      document_status: statusFromDates(documentExpectedDate, documentReceivedDate),
      payment_due_date: paymentDueDate,
      payment_date: paymentDate,
      payment_status: statusFromDates(paymentDueDate, paymentDate)
    });
  }

  const paymentDate = parseDate(get(raw, "入金日"));
  const paymentDueDate = parseDate(get(raw, "入金期限日"));
  const documentReceivedDate = parseDate(get(raw, "書類受領日"));
  const documentDueDate = parseDate(get(raw, "書類受領予定日"));
  const nameChangeDate = parseDate(get(raw, "名義変更完了日"));
  const deliveryDate = parseDate(get(raw, "納車日"));
  const desiredDeliveryDate = parseDate(get(raw, "納車予定日"));

  return compactObject({
    vehicle_id: vehicleId,
    transaction_status: mapSalesVehicleStatus(get(raw, "ステータス"), deliveryDate),
    payment_due_date: paymentDueDate,
    payment_date: paymentDate,
    payment_status: statusFromDates(paymentDueDate, paymentDate),
    document_due_date: documentDueDate,
    document_received_date: documentReceivedDate,
    document_status: statusFromDates(documentDueDate, documentReceivedDate),
    name_change_due_date: desiredDeliveryDate,
    name_change_status: statusFromDates(desiredDeliveryDate, nameChangeDate)
  });
}

async function upsertAssessmentFromSatei(
  supabase: SupabaseClient,
  raw: RawRow,
  vehicle: Record<string, any>,
  scoped: { sales_department_id: string | null; store_id: string | null; normalizedStoreName: string }
) {
  const assessmentId = get(raw, "査定ID");
  if (!assessmentId) return null;

  const routeCode = normalizeSalesRouteCode(get(raw, "社内販売区分", "販売区分", "区分", "査定先"));
  const routeLabel = routeCode ? salesRouteLabel(routeCode) : salesRouteLabel(get(raw, "社内販売区分", "販売区分", "区分", "査定先"));
  const payload = compactObject({
    assessment_id: assessmentId,
    vehicle_id: vehicle.id,
    chassis_number_display: vehicle.chassis_number,
    chassis_number_normalized: normalizeChassis(vehicle.chassis_number),
    assessment_date: parseDate(get(raw, "査定日")),
    result: get(raw, "結果"),
    purchase_amount: parseNumber(get(raw, "入庫金額")),
    profit_amount: parseNumber(get(raw, "利益")),
    buyer_name: get(raw, "商談担当"),
    buyer_store_name: get(raw, "店舗名"),
    decision_maker_name: get(raw, "値付担当"),
    internal_sales_route_code: routeCode,
    internal_sales_route_label: routeLabel,
    display_sales_store_name: get(raw, "展示販売拠点", "販売拠点"),
    assessment_destination: get(raw, "査定先"),
    customer_name: get(raw, "顧客名"),
    customer_area: get(raw, "顧客居住地", "顧客住所", "都道府県"),
    exterior_score: firstNonBlank(get(raw, "評価点:外装"), get(raw, "元評価点:外装")),
    interior_score: firstNonBlank(get(raw, "評価点:内装"), get(raw, "元評価点:内装")),
    assessment_comment: joinNonBlank([get(raw, "全体コメント"), get(raw, "値付コメント"), get(raw, "検査コメント")], "\n"),
    sales_department_id: scoped.sales_department_id,
    store_id: scoped.store_id,
    raw_data: raw
  });

  const { data, error } = await supabase
    .from("assessments")
    .upsert(payload, { onConflict: "assessment_id" })
    .select("id, assessment_id, internal_sales_route_label")
    .single();

  if (error) throw new Error(error.message);
  return data;
}

async function upsertRegistrationFromSatei(
  supabase: SupabaseClient,
  raw: RawRow,
  vehicle: Record<string, any>
) {
  const area = get(raw, "登録番号1");
  const classNumber = get(raw, "登録番号2");
  const kana = get(raw, "登録番号3");
  const serialNumber = get(raw, "登録番号4");
  const registrationNumber = joinNonBlank([area, classNumber, kana, serialNumber], " ");

  if (!registrationNumber) return null;

  const payload = compactObject({
    vehicle_id: vehicle.id,
    chassis_number_display: vehicle.chassis_number,
    registration_area: area,
    registration_class: classNumber,
    registration_kana: kana,
    registration_serial: serialNumber,
    registration_number: registrationNumber,
    source_name: "satei_csv",
    raw_data: {
      登録番号1: area,
      登録番号2: classNumber,
      登録番号3: kana,
      登録番号4: serialNumber
    }
  });

  const { data, error } = await supabase
    .from("vehicle_registration_numbers")
    .upsert(payload, { onConflict: "vehicle_id" })
    .select("id, registration_number")
    .single();

  if (error) throw new Error(error.message);
  return data;
}

async function upsertDeliveryDraft(
  supabase: SupabaseClient,
  raw: RawRow,
  vehicle: Record<string, any>,
  scoped: { sales_department_id: string | null; store_id: string | null }
) {
  const chassis = String(vehicle.chassis_number);
  const status = mapSalesApplicationStatus(get(raw, "ステータス"), parseDate(get(raw, "納車日")));
  const paymentCompleted = Boolean(parseDate(get(raw, "入金日")));
  const documentCompleted = Boolean(parseDate(get(raw, "書類受領日")));
  const maintenanceCompleted = Boolean(parseDate(get(raw, "整備完了完了日")));
  const nameChangeCompleted = Boolean(parseDate(get(raw, "名義変更完了日")));
  const missing = [
    !paymentCompleted && "入金未完了",
    !documentCompleted && "書類未完了",
    !maintenanceCompleted && "整備未完了",
    !nameChangeCompleted && "名義変更未完了"
  ].filter(Boolean);

  const payload = compactObject({
    vehicle_id: vehicle.id,
    sales_vehicle_chassis_number: chassis,
    sales_department_id: scoped.sales_department_id,
    store_id: scoped.store_id,
    status,
    desired_delivery_date: parseDate(get(raw, "納車予定日")),
    customer_name: get(raw, "顧客名"),
    car_name: joinNonBlank([get(raw, "メーカー"), get(raw, "車名")], " "),
    sale_price: parseNumber(get(raw, "販売価格合計")),
    payment_completed: paymentCompleted,
    document_completed: documentCompleted,
    maintenance_completed: maintenanceCompleted,
    name_change_completed: nameChangeCompleted,
    missing_requirements: missing,
    completed_at: status === "completed" ? parseDate(get(raw, "納車日")) : null,
    note: joinNonBlank([`販売契約番号: ${get(raw, "契約番号")}`, `担当者: ${get(raw, "担当者")}`], "\n")
  });

  const { data: existing } = await supabase
    .from("delivery_applications")
    .select("*")
    .eq("sales_vehicle_chassis_number", chassis)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing) {
    const { data, error } = await supabase
      .from("delivery_applications")
      .update(payload)
      .eq("id", existing.id)
      .select("id, status, sales_vehicle_chassis_number")
      .single();

    if (error) throw new Error(error.message);
    return { ...data, created: false };
  }

  const { data, error } = await supabase
    .from("delivery_applications")
    .insert(payload)
    .select("id, status, sales_vehicle_chassis_number")
    .single();

  if (error) throw new Error(error.message);
  return { ...data, created: true };
}

async function loadScopeCache(supabase: SupabaseClient): Promise<ScopeCache> {
  const [{ data: departments }, { data: stores }] = await Promise.all([
    supabase.from("sales_departments").select("id, name"),
    supabase.from("stores").select("id, name, sales_department_id")
  ]);

  return {
    departments: departments || [],
    stores: stores || []
  };
}

function resolveScope(scopeCache: ScopeCache, rawName: string) {
  const normalizedStoreName = normalizeTaurosName(rawName);
  const store = scopeCache.stores.find((item) => normalizeTaurosName(item.name) === normalizedStoreName);
  const department =
    scopeCache.departments.find((item) => normalizeTaurosName(item.name) === normalizedStoreName) ||
    scopeCache.departments.find((item) => normalizedStoreName.includes(normalizeTaurosName(item.name)));

  return {
    sales_department_id: store?.sales_department_id || department?.id || null,
    store_id: store?.id || null,
    normalizedStoreName
  };
}

function normalizeRawRow(row: RawRow): RawRow {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [String(key).trim(), String(value ?? "").trim()]));
}

function rowFromHeaders(headers: string[], cells: string[]): RawRow {
  return normalizeRawRow(Object.fromEntries(headers.map((header, index) => [header, cells[index] || ""])));
}

function parseCsvLine(line: string) {
  const out: string[] = [];
  let current = "";
  let quoted = false;

  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"' && quoted && next === '"') {
      current += '"';
      index++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      out.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  out.push(current.trim());
  return out;
}

function parseCsvRecords(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let current = "";
  let quoted = false;

  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"' && quoted && next === '"') {
      current += '"';
      index++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(current.trim());
      current = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") index++;
      row.push(current.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      current = "";
    } else {
      current += char;
    }
  }

  if (current !== "" || row.length > 0) {
    row.push(current.trim());
    if (row.some((cell) => cell !== "")) rows.push(row);
  }

  return rows;
}

function get(row: RawRow, ...keys: string[]) {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      return String(value).trim();
    }
  }
  return "";
}

function normalizeChassis(value: string) {
  return String(value || "")
    .replace(/[\s　\-－ーｰ−]/g, "")
    .toUpperCase()
    .trim();
}

function normalizeDisplayChassis(value: string) {
  return String(value || "")
    .replace(/[\s　]/g, "")
    .replace(/[－ーｰ−]/g, "-")
    .toUpperCase()
    .trim();
}

function normalizeTaurosName(value: string) {
  return String(value || "")
    .replace(/株式会社Tauros Japan/g, "")
    .replace(/[\s　]/g, "")
    .trim();
}

function parseNumber(value: string) {
  const cleaned = String(value || "").replace(/[^\d.-]/g, "");
  if (!cleaned) return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

function parseDate(value: string) {
  const text = String(value || "").trim();
  if (!text || text === "-") return null;

  const excelSerial = Number(text);
  if (/^\d+(\.\d+)?$/.test(text) && excelSerial > 25000 && excelSerial < 80000) {
    const epoch = Date.UTC(1899, 11, 30);
    return new Date(epoch + excelSerial * 86400000).toISOString().slice(0, 10);
  }

  const normalized = text
    .replace(/[年月.]/g, "/")
    .replace(/日/g, "")
    .replace(/\(.+?\)/g, "")
    .replace(/\s.+$/, "")
    .trim();

  const eraMatch = normalized.match(/^([RrHhSs])(\d{1,2})\/(\d{1,2})(?:\/(\d{1,2}))?/);
  if (eraMatch) {
    const era = eraMatch[1].toUpperCase();
    const eraYear = Number(eraMatch[2]);
    const month = Number(eraMatch[3]);
    const day = Number(eraMatch[4] || 1);
    const base = era === "R" ? 2018 : era === "H" ? 1988 : 1925;
    return toDateText(base + eraYear, month, day);
  }

  const slashMatch = normalized.match(/^(\d{2,4})\/(\d{1,2})\/(\d{1,2})$/);
  if (slashMatch) {
    const rawYear = Number(slashMatch[1]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    return toDateText(year, Number(slashMatch[2]), Number(slashMatch[3]));
  }

  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function toDateText(year: number, month: number, day: number) {
  if (!year || !month || !day) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function statusFromDates(expectedDate: string | null, completedDate: string | null) {
  if (completedDate) return "completed";
  if (!expectedDate) return "not_started";
  return expectedDate < todayText() ? "overdue" : "waiting";
}

function todayText() {
  return new Date().toISOString().slice(0, 10);
}

function mapAppraisalResult(value: string) {
  if (value.includes("成約")) return "in_progress";
  if (value.includes("他社契約")) return "cancelled";
  return "not_started";
}

function mapPurchaseStatus(value: string, paymentDate: string | null) {
  if (value.includes("キャンセル")) return "cancelled";
  if (value.includes("完了")) return "completed";
  if (paymentDate) return "payment_completed";
  return "in_progress";
}

function mapSalesVehicleStatus(value: string, deliveryDate: string | null) {
  if (value.includes("キャンセル")) return "cancelled";
  if (value.includes("納車済") || deliveryDate) return "completed";
  if (value.includes("契約済")) return "sold";
  return "in_progress";
}

function mapSalesApplicationStatus(value: string, deliveryDate: string | null) {
  if (value.includes("キャンセル")) return "cancelled";
  if (value.includes("納車済") || deliveryDate) return "completed";
  return "draft";
}

function joinNonBlank(values: Array<string | null | undefined>, separator: string) {
  return values.filter((value) => value !== null && value !== undefined && String(value).trim() !== "").join(separator);
}

function firstNonBlank(...values: Array<string | null | undefined>) {
  return values.find((value) => value !== null && value !== undefined && String(value).trim() !== "") || "";
}

function normalizeSalesRouteCode(value: string) {
  const text = String(value || "").trim().toUpperCase();
  if (!text) return "";
  if (text === "A" || text.includes("AA")) return "A";
  if (text === "B" || text.includes("展示")) return "B";
  if (text === "C" || text.includes("スクラップ") || text.includes("ｽｸﾗｯﾌﾟ")) return "C";
  if (text === "D" || text.includes("代車")) return "D";
  return "";
}

function salesRouteLabel(value: string) {
  const code = normalizeSalesRouteCode(value);
  const labels: Record<string, string> = {
    A: "AA",
    B: "展示",
    C: "スクラップ",
    D: "代車"
  };
  return labels[code] || "";
}

function safeObject(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function compactObject<T extends Record<string, unknown>>(object: T) {
  return Object.fromEntries(
    Object.entries(object).filter(([, value]) => value !== undefined && value !== null && value !== "")
  ) as T;
}
