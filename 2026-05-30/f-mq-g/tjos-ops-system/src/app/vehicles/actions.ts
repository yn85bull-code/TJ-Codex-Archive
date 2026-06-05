"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function updateVehicleProgress(formData: FormData) {
  const supabase = createSupabaseServerClient();
  const vehicleId = String(formData.get("vehicle_id") || "");
  const transactionStatus = String(formData.get("transaction_status") || "");
  const receivingStatus = String(formData.get("receiving_status") || "");
  const documentStatus = String(formData.get("document_status") || "");
  const paymentStatus = String(formData.get("payment_status") || "");

  if (!vehicleId) {
    throw new Error("車両IDがありません。");
  }

  const { data: before } = await supabase
    .from("vehicle_progress")
    .select("*")
    .eq("vehicle_id", vehicleId)
    .single();

  const { error } = await supabase
    .from("vehicle_progress")
    .upsert({
      vehicle_id: vehicleId,
      transaction_status: transactionStatus || before?.transaction_status || "not_started",
      receiving_status: receivingStatus || before?.receiving_status || "not_started",
      document_status: documentStatus || before?.document_status || "not_started",
      payment_status: paymentStatus || before?.payment_status || "not_started"
    }, { onConflict: "vehicle_id" });

  if (error) throw new Error(error.message);

  await supabase.from("audit_logs").insert({
    actor_id: (await supabase.auth.getUser()).data.user?.id,
    action: "update",
    module_name: "vehicle_progress",
    target_table: "vehicle_progress",
    target_record_id: vehicleId,
    target_key: vehicleId,
    before_data: before,
    after_data: {
      transaction_status: transactionStatus,
      receiving_status: receivingStatus,
      document_status: documentStatus,
      payment_status: paymentStatus
    }
  });

  revalidatePath("/vehicles");
  revalidatePath(`/vehicles/${vehicleId}`);
}

