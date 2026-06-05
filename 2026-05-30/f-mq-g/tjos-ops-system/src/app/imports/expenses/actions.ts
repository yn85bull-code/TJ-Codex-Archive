"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { importExpenseRows, parseExpenseImportFile } from "@/lib/expense-import";

export async function importExpensesFile(formData: FormData) {
  const supabase = createSupabaseServiceClient();
  const file = formData.get("file") as File | null;

  if (!file) {
    throw new Error("F項目ファイルを選択してください。");
  }

  const cleanFileName = normalizeUploadFileName(file.name);
  validateExpenseFile(cleanFileName);

  const parsed = await parseExpenseImportFile(file);
  const result = await importExpenseRows({
    supabase,
    fileName: cleanFileName,
    rows: parsed.rows,
    detectedHeaderRow: parsed.detectedHeaderRow,
  });

  revalidatePath("/imports/expenses");
  revalidatePath("/performance");
  redirect(`/imports/expenses?import_id=${result.importId}`);
}

function normalizeUploadFileName(fileName: string) {
  const name = String(fileName || "").trim();

  try {
    const repaired = Buffer.from(name, "latin1").toString("utf8");
    if (/[一-龠々〆ヵヶぁ-んァ-ン]/.test(repaired)) return repaired;
  } catch {
    // Keep original.
  }

  return name;
}

function validateExpenseFile(fileName: string) {
  const lowerName = fileName.toLowerCase();

  if (!lowerName.endsWith(".csv") && !lowerName.endsWith(".xlsx")) {
    throw new Error("F項目は .csv または .xlsx ファイルを選択してください。");
  }
}
