"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function createDeliveryApplication(formData: FormData) {
  const supabase = createSupabaseServerClient();
  const vehicleId = String(formData.get("vehicle_id") || "");
  const desiredDeliveryDate = String(formData.get("desired_delivery_date") || "");
  const note = String(formData.get("note") || "");
  const user = (await supabase.auth.getUser()).data.user;

  if (!vehicleId) {
    throw new Error("車両IDがありません。");
  }

  const { data: vehicle } = await supabase
    .from("vehicles")
    .select("id, chassis_number, customer_name, car_name, sales_department_id, store_id, vehicle_progress(*)")
    .eq("id", vehicleId)
    .single();

  if (!vehicle) {
    throw new Error("車両が見つかりません。");
  }

  const progress = vehicle.vehicle_progress?.[0] || {};
  const missing = [
    !progress.payment_date && "入金/振込完了",
    progress.document_status !== "completed" && "書類完了",
    progress.name_change_status !== "completed" && "名義変更完了",
    progress.ownership_release_status !== "completed" && "所有権解除完了"
  ].filter(Boolean);

  const { data, error } = await supabase
    .from("delivery_applications")
    .insert({
      vehicle_id: vehicle.id,
      sales_vehicle_chassis_number: vehicle.chassis_number,
      applicant_id: user?.id,
      sales_department_id: vehicle.sales_department_id,
      store_id: vehicle.store_id,
      status: missing.length ? "draft" : "submitted",
      desired_delivery_date: desiredDeliveryDate || null,
      customer_name: vehicle.customer_name,
      car_name: vehicle.car_name,
      payment_completed: Boolean(progress.payment_date),
      document_completed: progress.document_status === "completed",
      name_change_completed: progress.name_change_status === "completed",
      ownership_release_completed: progress.ownership_release_status === "completed",
      missing_requirements: missing,
      submitted_at: missing.length ? null : new Date().toISOString(),
      note
    })
    .select("id, status")
    .single();

  if (error) throw new Error(error.message);

  await supabase.from("delivery_approval_logs").insert({
    delivery_application_id: data.id,
    actor_id: user?.id,
    action: missing.length ? "create" : "submit",
    to_status: data.status,
    reason: missing.length ? "不足項目があるため下書き作成" : "条件を満たしたため申請"
  });

  await supabase.from("audit_logs").insert({
    actor_id: user?.id,
    action: missing.length ? "create" : "submit",
    module_name: "delivery_application",
    target_table: "delivery_applications",
    target_record_id: data.id,
    target_key: vehicle.chassis_number,
    after_data: data
  });

  revalidatePath("/delivery-applications");
}

export async function approveDeliveryApplication(formData: FormData) {
  const supabase = createSupabaseServerClient();
  const id = String(formData.get("id") || "");
  const user = (await supabase.auth.getUser()).data.user;

  const { data: before } = await supabase
    .from("delivery_applications")
    .select("*")
    .eq("id", id)
    .single();

  const { error } = await supabase
    .from("delivery_applications")
    .update({
      status: "approved",
      approved_at: new Date().toISOString(),
      approved_by: user?.id
    })
    .eq("id", id);

  if (error) throw new Error(error.message);

  await supabase.from("delivery_approval_logs").insert({
    delivery_application_id: id,
    actor_id: user?.id,
    action: "approve",
    from_status: before?.status,
    to_status: "approved"
  });

  await supabase.from("audit_logs").insert({
    actor_id: user?.id,
    action: "approve",
    module_name: "delivery_application",
    target_table: "delivery_applications",
    target_record_id: id,
    before_data: before,
    after_data: { status: "approved" }
  });

  revalidatePath("/delivery-applications");
}

