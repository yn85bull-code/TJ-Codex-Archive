"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { importVehicleRows, parseVehicleImportFile, type ImportSource } from "@/lib/vehicle-import";

export async function importVehiclesCsv(formData: FormData) {
  const supabase = createSupabaseServiceClient();
  const requestedSource = String(formData.get("source_name") || "satei_csv") as ImportSource;
  const file = formData.get("file") as File | null;

  if (!file) {
    throw new Error("取り込みファイルを選択してください。");
  }

  if (!["satei_csv", "purchase_contract_xlsx", "sales_contract_xlsx"].includes(requestedSource)) {
    throw new Error("未対応の取り込み種別です。");
  }

  const cleanFileName = normalizeUploadFileName(file.name);
  const sourceName = detectImportSource(cleanFileName, requestedSource);
  validateImportFile(sourceName, cleanFileName);

  const parsed = await parseVehicleImportFile(file, sourceName);
  const result = await importVehicleRows({
    supabase,
    sourceName,
    fileName: cleanFileName,
    rows: parsed.rows,
    detectedHeaderRow: parsed.detectedHeaderRow
  });

  revalidatePath("/vehicles");
  revalidatePath("/imports/vehicles");
  revalidatePath("/delivery-applications");
  redirect(`/imports/vehicles?import_id=${result.importId}`);
}

function normalizeUploadFileName(fileName: string) {
  const name = String(fileName || "").trim();

  // Some Windows/browser combinations pass Japanese file names as mojibake.
  // Keep the original unless the repaired value clearly contains Japanese.
  try {
    const repaired = Buffer.from(name, "latin1").toString("utf8");
    if (/[一-龠々〆ヵヶぁ-んァ-ン]/.test(repaired)) return repaired;
  } catch {
    // Keep original.
  }

  return name;
}

function detectImportSource(fileName: string, requestedSource: ImportSource): ImportSource {
  const lowerName = fileName.toLowerCase();

  if (fileName.includes("買取契約") || fileName.includes("買取")) {
    return "purchase_contract_xlsx";
  }

  if (fileName.includes("販売契約") || fileName.includes("販売")) {
    return "sales_contract_xlsx";
  }

  if (fileName.includes("査定") || lowerName.includes("satei") || lowerName.endsWith(".csv")) {
    return "satei_csv";
  }

  return requestedSource;
}

function validateImportFile(sourceName: ImportSource, fileName: string) {
  const lowerName = fileName.toLowerCase();

  if (sourceName === "satei_csv" && !lowerName.endsWith(".csv")) {
    throw new Error("査定CSVは .csv ファイルを選択してください。買取契約・販売契約は取り込み元をXLSXにしてください。");
  }

  if (sourceName !== "satei_csv" && !lowerName.endsWith(".xlsx")) {
    throw new Error("買取契約・販売契約は .xlsx ファイルを選択してください。");
  }
}
