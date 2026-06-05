import { classifyLineCommand } from "./line-command-intent.mjs";

const cases = [
  ["OK", "approve"],
  ["OK！", "approve"],
  ["いいよ", "approve"],
  ["承認 5775", "approve"],
  ["決裁して", "approve"],
  ["だめ", "reject"],
  ["ダメ！", "reject"],
  ["NG", "reject"],
  ["差し戻し 5776", "reject"],
  ["未承認チェック", "check"],
  ["確認して", "check"],
  ["通知チェック", "notify_check"],
  ["通知リセット", "notify_reset"],
  ["通知状況", "notify_status"],
  ["全部承認", "bulk_approve", "all"],
  ["全部承認して", "bulk_approve", "all"],
  ["全件承認", "bulk_approve", "all"],
  ["全部強制承認", "bulk_approve", "all"],
  ["OKのみ承認", "bulk_approve", "ok_only"],
  ["OKだけ承認して", "bulk_approve", "ok_only"],
  ["これ以外承認", "bulk_approve", "exclude_quoted"],
  ["これ以外は承認して", "bulk_approve", "exclude_quoted"],
  ["5785と5789以外は承認", "bulk_approve", "exclude"],
  ["5785と5789は承認", "bulk_approve", "include"],
  ["5785は承認", "approve"],
];

let failed = 0;

for (const [message, expected, expectedMode] of cases) {
  const result = classifyLineCommand(message);
  const ok = result.intent === expected && (!expectedMode || result.mode === expectedMode);
  if (!ok) failed += 1;
  console.log(
    `${ok ? "OK" : "FAIL"} ${message} -> ${result.intent}${result.mode ? `/${result.mode}` : ""}${
      result.workflowNo ? ` #${result.workflowNo}` : ""
    }${result.workflowNos?.length > 1 ? ` #${result.workflowNos.join(",")}` : ""}`,
  );
}

if (failed > 0) {
  process.exitCode = 1;
}
