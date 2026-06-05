"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function createLoanerReservation(formData: FormData) {
  const supabase = createSupabaseServerClient();
  const fleetVehicleId = String(formData.get("fleet_vehicle_id") || "");
  const customerName = String(formData.get("customer_name") || "");
  const loanStartAt = String(formData.get("loan_start_at") || "");
  const expectedReturnAt = String(formData.get("expected_return_at") || "");
  const user = (await supabase.auth.getUser()).data.user;

  if (!fleetVehicleId || !loanStartAt || !expectedReturnAt) {
    throw new Error("車両、貸出開始、返却予定は必須です。");
  }

  const { data: overlaps } = await supabase
    .from("loaner_reservations")
    .select("id")
    .eq("fleet_vehicle_id", fleetVehicleId)
    .in("status", ["reserved", "loaned"])
    .lt("loan_start_at", expectedReturnAt)
    .gt("expected_return_at", loanStartAt);

  if (overlaps && overlaps.length > 0) {
    throw new Error("この期間はすでに貸出予定があります。");
  }

  const { error } = await supabase.from("loaner_reservations").insert({
    fleet_vehicle_id: fleetVehicleId,
    customer_name: customerName,
    loan_start_at: loanStartAt,
    expected_return_at: expectedReturnAt,
    loan_staff_id: user?.id,
    status: "reserved"
  });

  if (error) throw new Error(error.message);

  await supabase
    .from("fleet_vehicles")
    .update({ status: "reserved" })
    .eq("id", fleetVehicleId);

  revalidatePath("/fleet");
}

