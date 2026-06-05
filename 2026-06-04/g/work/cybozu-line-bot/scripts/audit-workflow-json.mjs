import fs from "node:fs";
import path from "node:path";

const inputPath = process.argv[2];

if (!inputPath) {
  console.error("Usage: node scripts/audit-workflow-json.mjs workflow.json");
  process.exit(2);
}

const data = JSON.parse(fs.readFileSync(inputPath, "utf8"));

function normalizeWhitespace(value = "") {
  return value.replace(/\s+/g, " ").trim();
}

function normalizeNumber(raw) {
  const cleaned = raw.replace(/[,\s円¥￥]/g, "");
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  return Number(cleaned);
}

function surroundingText(text, start, end, width = 28) {
  return normalizeWhitespace(text.slice(Math.max(0, start - width), Math.min(text.length, end + width)));
}

function extractNumericEvidence(text, source) {
  const results = [];
  const patterns = [
    /[¥￥]\s*\d[\d,]*(?:\.\d+)?/g,
    /\d[\d,]*(?:\.\d+)?\s*円/g,
    /\d[\d,]*(?:\.\d+)?\s*(?:台|個|件|時間|h|H|km|KM|％|%)/g,
  ];

  const seen = new Set();
  const addMatch = (match, raw) => {
    const value = normalizeNumber(raw);
    if (value === null) return;

    const before = text.slice(Math.max(0, match.index - 1), match.index);
    const after = text.slice(match.index + raw.length, match.index + raw.length + 1);
    if (/[/:_]/.test(before) || /[/:_]/.test(after)) return;

    const key = `${source}:${match.index}:${raw}`;
    if (seen.has(key)) return;
    seen.add(key);

    results.push({
      raw,
      value,
      source,
      context: surroundingText(text, match.index, match.index + raw.length),
    });
  };

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      addMatch(match, match[0]);
    }
  }

  const importantLinePattern = /(金額|価格|費用|経費|代金|支払|請求|税込|税抜|合計|単価|数量|台数|件数|時間|日数|距離|走行|利益|粗利|売上|仕入)/;
  let offset = 0;
  for (const line of text.split(/\r?\n/)) {
    if (importantLinePattern.test(line)) {
      for (const match of line.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
        addMatch({ ...match, index: offset + match.index }, match[0]);
      }
    }
    offset += line.length + 1;
  }

  return results;
}

function fieldText(fields = []) {
  return fields.map((field) => `${field.label}: ${field.value}`).join("\n");
}

function groupByValue(items) {
  const map = new Map();
  for (const item of items) {
    if (!map.has(item.value)) map.set(item.value, []);
    map.get(item.value).push(item);
  }
  return map;
}

function yen(value) {
  return `${Math.abs(value).toLocaleString("ja-JP")}円`;
}

function isMoney(item) {
  return /[円¥￥]/.test(item.raw) || /金額|価格|費用|経費|代金|支払|請求|税込|税抜|合計|初期費用/.test(item.context);
}

function isExplicitMoney(item) {
  return /[円¥￥]/.test(item.raw);
}

function isPersonalReimbursement(workflow) {
  return /個人立替/.test(
    `${workflow.title ?? ""}\n${(workflow.fields ?? []).map((field) => `${field.label}: ${field.value}`).join("\n")}`,
  );
}

function uniqueByValue(items) {
  const seen = new Set();
  const results = [];
  for (const item of items) {
    if (seen.has(item.value)) continue;
    seen.add(item.value);
    results.push(item);
  }
  return results;
}

function isLikelyReceiptAmount(item, targetAmount) {
  if (!isMoney(item) || item.value <= 0) return false;
  if (item.value > targetAmount) return false;
  if (item.value < 100) return false;

  const context = item.context;
  if (/TEL|FAX|No\.?|登録番号|事業者|電話|日時|202\d|令和|平成|税率|税額|消費税|内税|対象|単価|数量|釣|お釣|残高|番号/i.test(context)) {
    return false;
  }

  return true;
}

function findSubsetSum(items, targetAmount) {
  const target = Math.round(targetAmount);
  const candidates = items
    .map((item, index) => ({ item, index, value: Math.round(item.value) }))
    .filter(({ value }) => Number.isInteger(value) && value > 0 && value <= target)
    .slice(0, 120);

  const sums = new Map([[0, []]]);

  for (const candidate of candidates) {
    const entries = Array.from(sums.entries());
    for (const [sum, path] of entries) {
      const next = sum + candidate.value;
      if (next > target || sums.has(next)) continue;
      const nextPath = [...path, candidate];
      if (next === target) return nextPath.map(({ item }) => item);
      sums.set(next, nextPath);
    }
  }

  let nearest = null;
  for (const [sum, path] of sums.entries()) {
    if (sum === 0) continue;
    const diff = Math.abs(target - sum);
    if (!nearest || diff < nearest.diff) nearest = { sum, path, diff };
  }

  return nearest?.path?.map(({ item }) => item) ?? [];
}

function formatReceiptItems(items) {
  return items.map((item) => item.raw).join(" + ");
}

function summarizeWorkflow(workflow) {
  const lines = [];
  lines.push(`${workflow.no ? `No. ${workflow.no} ` : ""}${workflow.title ?? "申請"}`);
  if (workflow.applicant) lines.push(`申請者: ${workflow.applicant}`);
  if (workflow.appliedAt) lines.push(`申請日: ${workflow.appliedAt}`);

  const importantFields = (workflow.fields ?? [])
    .filter((field) => normalizeWhitespace(field.value))
    .slice(0, 12);

  for (const field of importantFields) {
    lines.push(`${field.label}: ${normalizeWhitespace(field.value)}`);
  }

  return lines;
}

function buildDecision(workflow, workflowNumbers, attachmentNumbers, matches, workflowOnly) {
  const workflowMoney = uniqueByValue(workflowNumbers.filter(isMoney));
  const evidenceMoney = uniqueByValue(attachmentNumbers.filter(isMoney));
  const unmatchedWorkflowMoney = workflowOnly.filter(isMoney);
  const matchedValues = new Set(matches.map((match) => match.workflow.value));
  const matchedMoney = uniqueByValue(
    matches.map((match) => match.workflow).filter((item) => isMoney(item) && isExplicitMoney(item)),
  );

  const primaryWorkflowMoney =
    unmatchedWorkflowMoney.find((item) => item.value > 0 && isExplicitMoney(item)) ??
    matchedMoney.find((item) => item.value > 0) ??
    workflowMoney.find((item) => item.value > 0 && isExplicitMoney(item)) ??
    null;

  if (isPersonalReimbursement(workflow) && primaryWorkflowMoney) {
    const receiptCandidates = attachmentNumbers.filter((item) => isLikelyReceiptAmount(item, primaryWorkflowMoney.value));
    const subset = findSubsetSum(receiptCandidates, primaryWorkflowMoney.value);
    const total = subset.reduce((sum, item) => sum + item.value, 0);

    if (subset.length > 0 && total === primaryWorkflowMoney.value) {
      return {
        status: "OK",
        recommendation: "承認候補",
        reason: "個人立替申請の申請金額と、添付内の領収書金額合計が一致しました。",
        workflowAmount: primaryWorkflowMoney,
        evidenceAmount: {
          raw: `${yen(total)}（領収書合計）`,
          value: total,
          source: "receipt-sum",
          context: formatReceiptItems(subset),
        },
        difference: 0,
      };
    }

    if (subset.length > 0) {
      return {
        status: "CHECK",
        recommendation: "目視確認",
        reason: "個人立替申請です。OCRで読めた領収書金額候補の合計は申請金額と一致しません。読み落としの可能性があるため目視確認してください。",
        workflowAmount: primaryWorkflowMoney,
        evidenceAmount: {
          raw: `${yen(total)}（領収書合計候補）`,
          value: total,
          source: "receipt-sum",
          context: formatReceiptItems(subset),
        },
        difference: primaryWorkflowMoney.value - total,
      };
    }

    return {
      status: "CHECK",
      recommendation: "目視確認",
      reason: "個人立替申請です。添付内の領収書金額合計をOCRで十分に検出できませんでした。",
      workflowAmount: primaryWorkflowMoney,
      evidenceAmount: null,
      difference: null,
    };
  }

  const exactEvidence = primaryWorkflowMoney
    ? evidenceMoney.find((item) => item.value === primaryWorkflowMoney.value)
    : null;

  const nearestEvidence = primaryWorkflowMoney
    ? evidenceMoney
        .filter((item) => item.value > 0)
        .map((item) => ({ item, diff: Math.abs(item.value - primaryWorkflowMoney.value) }))
        .sort((a, b) => a.diff - b.diff)[0]?.item ?? null
    : null;

  if (!primaryWorkflowMoney && evidenceMoney.length === 0) {
    return {
      status: "CHECK",
      recommendation: "目視確認",
      reason: "照合対象となる金額を申請・添付から検出できませんでした。",
      workflowAmount: null,
      evidenceAmount: null,
      difference: null,
    };
  }

  if (primaryWorkflowMoney && exactEvidence && matchedValues.has(primaryWorkflowMoney.value)) {
    return {
      status: "OK",
      recommendation: "承認候補",
      reason: "申請金額と添付エビデンス内の金額が一致しました。",
      workflowAmount: primaryWorkflowMoney,
      evidenceAmount: exactEvidence,
      difference: 0,
    };
  }

  if (primaryWorkflowMoney && nearestEvidence) {
    return {
      status: "NG",
      recommendation: "差し戻し候補",
      reason: "申請金額と添付エビデンス内の金額が一致しません。",
      workflowAmount: primaryWorkflowMoney,
      evidenceAmount: nearestEvidence,
      difference: primaryWorkflowMoney.value - nearestEvidence.value,
    };
  }

  if (primaryWorkflowMoney && evidenceMoney.length === 0) {
    return {
      status: "NG",
      recommendation: "差し戻し候補",
      reason: "申請金額はありますが、添付エビデンス内に金額を検出できませんでした。",
      workflowAmount: primaryWorkflowMoney,
      evidenceAmount: null,
      difference: null,
    };
  }

  return {
    status: "CHECK",
    recommendation: "目視確認",
    reason: "金額照合の判定に十分な情報がありません。",
    workflowAmount: primaryWorkflowMoney,
    evidenceAmount: nearestEvidence,
    difference: null,
  };
}

function buildReport(workflow) {
  const workflowText = [
    workflow.no ? `No: ${workflow.no}` : "",
    workflow.title ? `タイトル: ${workflow.title}` : "",
    workflow.applicant ? `申請者: ${workflow.applicant}` : "",
    workflow.appliedAt ? `申請日: ${workflow.appliedAt}` : "",
    fieldText(workflow.fields ?? []),
  ]
    .filter(Boolean)
    .join("\n");
  const attachmentTexts = (workflow.attachments ?? [])
    .map((file) => ({
      name: file.name,
      text: file.text ?? "",
    }))
    .filter((file) => file.text.trim());

  const workflowNumbers = extractNumericEvidence(workflowText, "workflow");
  const attachmentNumbers = attachmentTexts.flatMap((file) => extractNumericEvidence(file.text, file.name));

  const evidenceByValue = groupByValue(attachmentNumbers);
  const workflowByValue = groupByValue(workflowNumbers);

  const matches = workflowNumbers
    .filter((item) => evidenceByValue.has(item.value))
    .map((item) => ({
      workflow: item,
      evidence: evidenceByValue.get(item.value).slice(0, 3),
    }));

  const workflowOnly = workflowNumbers.filter((item) => !evidenceByValue.has(item.value));
  const evidenceOnly = attachmentNumbers.filter((item) => !workflowByValue.has(item.value));
  const decision = buildDecision(workflow, workflowNumbers, attachmentNumbers, matches, workflowOnly);

  return {
    decision,
    summary: summarizeWorkflow(workflow),
    counts: {
      workflowNumbers: workflowNumbers.length,
      attachmentNumbers: attachmentNumbers.length,
      matches: matches.length,
      workflowOnly: workflowOnly.length,
      evidenceOnly: evidenceOnly.length,
    },
    matches,
    workflowOnly,
    evidenceOnly,
  };
}

function formatEvidence(item) {
  return `${item.raw} | ${item.source} | ${item.context}`;
}

const report = buildReport(data.workflow ?? data);
const lines = [];

lines.push("# ワークフロー精査レポート");
lines.push("");
lines.push("## 判定");
lines.push(`- 判定: ${report.decision.status}`);
lines.push(`- 推奨対応: ${report.decision.recommendation}`);
if (report.decision.workflowAmount) lines.push(`- 申請金額: ${report.decision.workflowAmount.raw}`);
if (report.decision.evidenceAmount) lines.push(`- エビデンス金額: ${report.decision.evidenceAmount.raw}`);
if (typeof report.decision.difference === "number") lines.push(`- 差額: ${yen(report.decision.difference)}`);
lines.push(`- 理由: ${report.decision.reason}`);
if (report.decision.workflowAmount) lines.push(`- 申請側根拠: ${report.decision.workflowAmount.context}`);
if (report.decision.evidenceAmount) lines.push(`- エビデンス側根拠: ${report.decision.evidenceAmount.context}`);
lines.push("");

lines.push("## 要約");
for (const line of report.summary) lines.push(`- ${line}`);
lines.push("");
lines.push("## 数値照合サマリー");
lines.push(`- 申請側の数値: ${report.counts.workflowNumbers}`);
lines.push(`- 添付/エビデンス側の数値: ${report.counts.attachmentNumbers}`);
lines.push(`- 一致: ${report.counts.matches}`);
lines.push(`- 申請にあるがエビデンスで未検出: ${report.counts.workflowOnly}`);
lines.push(`- エビデンスにあるが申請で未検出: ${report.counts.evidenceOnly}`);
lines.push("");

lines.push("## 一致した数値");
if (report.matches.length === 0) {
  lines.push("- なし");
} else {
  for (const match of report.matches.slice(0, 30)) {
    lines.push(`- 申請: ${formatEvidence(match.workflow)}`);
    for (const evidence of match.evidence) lines.push(`  エビデンス: ${formatEvidence(evidence)}`);
  }
}
lines.push("");

lines.push("## 申請にあるがエビデンスで未検出");
if (report.workflowOnly.length === 0) {
  lines.push("- なし");
} else {
  for (const item of report.workflowOnly.slice(0, 50)) lines.push(`- ${formatEvidence(item)}`);
}
lines.push("");

lines.push("## エビデンスにあるが申請で未検出");
if (report.evidenceOnly.length === 0) {
  lines.push("- なし");
} else {
  for (const item of report.evidenceOnly.slice(0, 50)) lines.push(`- ${formatEvidence(item)}`);
}

const outputPath = path.join(path.dirname(inputPath), "audit-report.md");
fs.writeFileSync(outputPath, `${lines.join("\n")}\n`, "utf8");
console.log(outputPath);
