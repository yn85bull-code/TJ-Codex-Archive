export function yen(value: number | string | null | undefined) {
  const n = Number(String(value ?? 0).replace(/[￥¥,\s　]/g, ""));
  return Number.isFinite(n) ? n.toLocaleString("ja-JP") : "0";
}

export function dateText(value: string | null | undefined) {
  if (!value) return "-";
  return value.slice(0, 10).replaceAll("-", "/");
}

export function statusLabel(value: string | null | undefined) {
  if (!value) return "-";

  const labels: Record<string, string> = {
    not_started: "未着手",
    draft: "下書き",
    submitted: "申請中",
    reviewing: "確認中",
    approved: "承認済",
    returned: "差戻し",
    rejected: "否認",
    in_progress: "進行中",
    vehicle_and_documents_waiting: "車両・書類待ち",
    received_waiting_documents: "入庫済・書類待ち",
    documents_done_waiting_vehicle: "書類済・入庫待ち",
    inspection_waiting: "確認待ち",
    payment_checking: "振込確認中",
    payment_requested: "振込申請済",
    payment_completed: "振込完了",
    in_stock: "在庫中",
    waiting: "待ち",
    overdue: "超過",
    sold: "販売済",
    completed: "完了",
    cancelled: "キャンセル",
    app_field_missing: "APP入力漏れ",
    assessment_difference_urgent: "査定相違 即確認",
  };

  return labels[value] ?? value;
}
