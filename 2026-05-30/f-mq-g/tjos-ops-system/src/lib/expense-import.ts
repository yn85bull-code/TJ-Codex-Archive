import type { SupabaseClient } from "@supabase/supabase-js";
import * as XLSX from "xlsx";

type RawRow = Record<string, string>;

type ScopeCache = {
  departments: Array<{ id: string; name: string }>;
  stores: Array<{ id: string; name: string; sales_department_id: string | null }>;
};

type ExpenseCounters = {
  inserted: number;
  updated: number;
  skipped: number;
  errors: number;
};

type ParsedRows = {
  rows: RawRow[];
  detectedHeaderRow: number;
};

type ExpenseScope = {
  sales_department_id: string | null;
  store_id: string | null;
  scopeType: "store" | "department" | "missing";
  scopeName: string;
};

export async function parseExpenseImportFile(file: File): Promise<ParsedRows> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const fileName = file.name.toLowerCase();

  if (fileName.endsWith(".xlsx")) {
    const workbook = XLSX.read(buffer, { type: "buffer", cellDates: false });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<RawRow>(sheet, {
      defval: "",
      raw: false,
    });

    return {
      rows: rows.map(normalizeRawRow),
      detectedHeaderRow: 1,
    };
  }

  const text = new TextDecoder("shift_jis").decode(buffer);
  const records = parseCsvRecords(text);
  const headerRowIndex = records.findIndex(
    (record) =>
      record.some((cell) => ["科目", "経費種別", "F項目", "項目"].includes(cell)) &&
      record.some((cell) => ["金額", "金額（円）", "F", "F合計"].includes(cell)),
  );
  const safeHeaderRowIndex = headerRowIndex === -1 ? 0 : headerRowIndex;
  const headers = records[safeHeaderRowIndex] || [];
  const rows = records.slice(safeHeaderRowIndex + 1).map((cells) => rowFromHeaders(headers, cells));

  return {
    rows,
    detectedHeaderRow: safeHeaderRowIndex + 1,
  };
}

export async function importExpenseRows(params: {
  supabase: SupabaseClient;
  fileName: string;
  rows: RawRow[];
  detectedHeaderRow: number;
}) {
  const { supabase, fileName, rows, detectedHeaderRow } = params;
  const scopeCache = await loadScopeCache(supabase);

  const { data: importBatch, error: importError } = await supabase
    .from("expense_imports")
    .insert({
      source_name: "expense_file",
      file_name: fileName,
      status: "processing",
      total_rows: rows.length,
      summary: { detectedHeaderRow },
    })
    .select("id")
    .single();

  if (importError) {
    throw new Error(
      importError.message.includes("expense_imports")
        ? "F取込用テーブルが未作成です。supabase/f_expense_mvp.sql をSupabase SQL Editorで実行してください。"
        : importError.message,
    );
  }

  const counters: ExpenseCounters = {
    inserted: 0,
    updated: 0,
    skipped: 0,
    errors: 0,
  };

  for (let index = 0; index < rows.length; index++) {
    const rowNumber = detectedHeaderRow + index + 1;
    const raw = normalizeRawRow(rows[index]);

    try {
      const status = await importOneExpenseRow({
        supabase,
        importId: importBatch.id,
        rowNumber,
        raw,
        fileName,
        scopeCache,
      });

      counters[status]++;
    } catch (error) {
      counters.errors++;
      await supabase.from("expense_import_rows").insert({
        import_id: importBatch.id,
        row_number: rowNumber,
        status: "error",
        raw_data: raw,
        error_message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  await supabase
    .from("expense_imports")
    .update({
      status: counters.errors ? "completed_with_errors" : "completed",
      inserted_count: counters.inserted,
      updated_count: counters.updated,
      skipped_count: counters.skipped,
      error_count: counters.errors,
      summary: {
        detectedHeaderRow,
        inserted: counters.inserted,
        updated: counters.updated,
        skipped: counters.skipped,
        errors: counters.errors,
      },
    })
    .eq("id", importBatch.id);

  return {
    importId: importBatch.id as string,
    ...counters,
  };
}

async function importOneExpenseRow(params: {
  supabase: SupabaseClient;
  importId: string;
  rowNumber: number;
  raw: RawRow;
  fileName: string;
  scopeCache: ScopeCache;
}): Promise<"inserted" | "updated" | "skipped"> {
  const { supabase, importId, rowNumber, raw, fileName, scopeCache } = params;
  const category = get(raw, "科目", "経費種別", "F項目", "項目");
  const amount = parseNumber(get(raw, "金額", "金額（円）", "F", "F合計"));
  const targetMonth = parseTargetMonth(get(raw, "対象月", "月", "年月", "日付"));
  const memo = joinNonBlank([get(raw, "内容", "摘要"), get(raw, "備考", "メモ")], " / ");
  const scope = resolveExpenseScope(raw, scopeCache);

  if (!category && amount === null) {
    await logExpenseRow(supabase, importId, rowNumber, "skipped", raw, {}, "科目と金額が空のためスキップしました。");
    return "skipped";
  }

  if (!category) {
    throw new Error("科目が空です。");
  }

  if (amount === null) {
    throw new Error("金額が空、または数値として読めません。");
  }

  if (scope.scopeType === "missing") {
    throw new Error(`営業部または店舗が見つかりません: ${scope.scopeName || "未入力"}`);
  }

  const basePayload = {
    target_month: targetMonth,
    sales_department_id: scope.sales_department_id,
    category_name: category,
    amount,
    memo,
    source_name: "expense_file",
    source_file: fileName,
    source_row_number: rowNumber,
    raw_data: raw,
  };

  const tableName = scope.scopeType === "store" ? "store_expenses" : "department_expenses";
  let matchQuery = supabase
    .from(tableName)
    .select("id")
    .eq("target_month", targetMonth)
    .eq("category_name", category)
    .eq("source_file", fileName)
    .eq("source_row_number", rowNumber);

  matchQuery =
    scope.scopeType === "store"
      ? matchQuery.eq("store_id", scope.store_id)
      : matchQuery.eq("sales_department_id", scope.sales_department_id);

  const { data: existing, error: matchError } = await matchQuery.maybeSingle();

  if (matchError) throw new Error(matchError.message);

  const payload =
    scope.scopeType === "store"
      ? { ...basePayload, store_id: scope.store_id }
      : basePayload;

  const mutation = existing
    ? supabase.from(tableName).update(payload).eq("id", existing.id)
    : supabase.from(tableName).insert(payload);

  const { data: expense, error: expenseError } = await mutation.select("id").single();
  if (expenseError) throw new Error(expenseError.message);

  const rowStatus = existing ? "updated" : "inserted";
  await logExpenseRow(supabase, importId, rowNumber, rowStatus, raw, {
    table: tableName,
    expense_id: expense.id,
    category,
    amount,
    targetMonth,
    scope,
  });

  await supabase.from("audit_logs").insert({
    action: "import",
    module_name: "expense_import",
    target_table: tableName,
    target_record_id: expense.id,
    target_key: `${targetMonth}:${scope.scopeName}:${category}`,
    after_data: payload,
    import_id: importId,
  });

  return rowStatus;
}

async function logExpenseRow(
  supabase: SupabaseClient,
  importId: string,
  rowNumber: number,
  status: "inserted" | "updated" | "skipped" | "error",
  raw: RawRow,
  mapped: Record<string, unknown>,
  errorMessage?: string,
) {
  await supabase.from("expense_import_rows").insert({
    import_id: importId,
    row_number: rowNumber,
    status,
    raw_data: raw,
    mapped_data: mapped,
    error_message: errorMessage,
  });
}

async function loadScopeCache(supabase: SupabaseClient): Promise<ScopeCache> {
  const [{ data: departments }, { data: stores }] = await Promise.all([
    supabase.from("sales_departments").select("id, name"),
    supabase.from("stores").select("id, name, sales_department_id"),
  ]);

  return {
    departments: departments || [],
    stores: stores || [],
  };
}

function resolveExpenseScope(raw: RawRow, scopeCache: ScopeCache): ExpenseScope {
  const rawStoreName = firstNonBlank(get(raw, "店舗", "店舗名", "拠点"), get(raw, "部門"));
  const rawDepartmentName = firstNonBlank(get(raw, "営業部", "所属営業部"), get(raw, "部門"));
  const normalizedStoreName = normalizeTaurosName(rawStoreName);
  const normalizedDepartmentName = normalizeTaurosName(rawDepartmentName);

  const store = scopeCache.stores.find((item) => normalizeTaurosName(item.name) === normalizedStoreName);
  const department =
    scopeCache.departments.find((item) => normalizeTaurosName(item.name) === normalizedDepartmentName) ||
    scopeCache.departments.find((item) => item.id === store?.sales_department_id);

  if (store) {
    return {
      sales_department_id: store.sales_department_id || department?.id || null,
      store_id: store.id,
      scopeType: "store",
      scopeName: store.name,
    };
  }

  if (department) {
    return {
      sales_department_id: department.id,
      store_id: null,
      scopeType: "department",
      scopeName: department.name,
    };
  }

  return {
    sales_department_id: null,
    store_id: null,
    scopeType: "missing",
    scopeName: firstNonBlank(rawStoreName, rawDepartmentName),
  };
}

function normalizeRawRow(row: RawRow): RawRow {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [String(key).trim(), String(value ?? "").trim()]));
}

function rowFromHeaders(headers: string[], cells: string[]): RawRow {
  return normalizeRawRow(Object.fromEntries(headers.map((header, index) => [header, cells[index] || ""])));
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

function parseNumber(value: string) {
  const cleaned = String(value || "").replace(/[^\d.-]/g, "");
  if (!cleaned) return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

function parseTargetMonth(value: string) {
  const raw = String(value || "").trim();
  const now = new Date();

  if (!raw) {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  }

  const normalized = raw
    .replace(/年/g, "/")
    .replace(/月/g, "/")
    .replace(/日/g, "")
    .replace(/\./g, "/")
    .trim();

  const match = normalized.match(/(\d{4})[/-](\d{1,2})/);
  if (match) {
    return `${match[1]}-${String(Number(match[2])).padStart(2, "0")}-01`;
  }

  const date = new Date(raw);
  if (!Number.isNaN(date.getTime())) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`;
  }

  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

function firstNonBlank(...values: string[]) {
  return values.find((value) => String(value || "").trim() !== "") || "";
}

function joinNonBlank(values: string[], delimiter: string) {
  return values.filter((value) => String(value || "").trim() !== "").join(delimiter);
}

function normalizeTaurosName(value: string) {
  return String(value || "")
    .replace(/株式会社Tauros Japan/g, "")
    .replace(/[\s　]/g, "")
    .trim();
}
