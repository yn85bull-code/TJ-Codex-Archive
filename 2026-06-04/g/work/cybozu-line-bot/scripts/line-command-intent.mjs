const approvePatterns = [
  /^(ok|okay|approve)$/i,
  /^(o+k+|おけ|オケ|おｋ)$/i,
  /^(いいよ|よし|問題ない|大丈夫|承認|決裁|進めて|やって|登録して|通して|許可)$/i,
  /^(ok|okay|いいよ|承認|決裁|通して|進めて)[！!。.\s]*(.+)?$/i,
];

const rejectPatterns = [
  /^(ng|no)$/i,
  /^(だめ|ダメ|駄目|あかん|却下|差し戻し|差戻|戻して|止めて|不可)$/i,
  /^(ng|だめ|ダメ|却下|差し戻し|差戻|戻して|止めて)[！!。.\s]*(.+)?$/i,
];

const checkPatterns = [
  /^(チェック|確認|精査|未承認チェック|未処理チェック|ワークフロー確認)$/i,
  /^(見て|確認して|チェックして|精査して)[！!。.\s]*(.+)?$/i,
];

const notificationPatterns = {
  check: /^(通知チェック|新規申請チェック|自動通知チェック|通知確認)$/i,
  reset: /^(通知リセット|通知基準リセット|通知初期化|通知をリセット)$/i,
  status: /^(通知状況|通知ステータス|通知状態)$/i,
};

const bulkApprovePatterns = {
  all: /^(全部|全て|すべて|全件|一括|まとめて)(強制)?(承認|決裁|通して|ok|okay)(して)?$/i,
  okOnly: /^(ok|okay|ＯＫ)(判定)?(のみ|だけ)(を)?(承認|決裁|通して)(して)?$/i,
  excludeQuoted: /^(これ|この申請|このNo|このＮｏ|この番号)以外(は)?(全部|全て|すべて)?(承認|決裁|通して|ok|okay)(して)?$/i,
};

function normalizeMessage(message) {
  return String(message ?? "")
    .trim()
    .replace(/[　\s]+/g, " ")
    .replace(/[？?]+$/g, "")
    .trim();
}

function getWorkflowNumber(message) {
  const match = normalizeMessage(message).match(/(?:no\.?|番号)?\s*(\d{3,})/i);
  return match?.[1] ?? null;
}

function getWorkflowNumbers(message) {
  return Array.from(new Set([...normalizeMessage(message).matchAll(/\d{3,}/g)].map((match) => match[0])));
}

function hasApproveWord(message) {
  return /(ok|okay|いいよ|承認|決裁|通して|進めて)/i.test(message);
}

export function classifyLineCommand(message) {
  const normalized = normalizeMessage(message);
  const compact = normalized.replace(/[　\s]+/g, "");
  const workflowNo = getWorkflowNumber(normalized);
  const workflowNos = getWorkflowNumbers(normalized);

  if (notificationPatterns.check.test(normalized) || notificationPatterns.check.test(compact)) {
    return { intent: "notify_check", workflowNo: null, workflowNos: [], confidence: "high", text: normalized };
  }

  if (notificationPatterns.reset.test(normalized) || notificationPatterns.reset.test(compact)) {
    return { intent: "notify_reset", workflowNo: null, workflowNos: [], confidence: "high", text: normalized };
  }

  if (notificationPatterns.status.test(normalized) || notificationPatterns.status.test(compact)) {
    return { intent: "notify_status", workflowNo: null, workflowNos: [], confidence: "high", text: normalized };
  }

  if (bulkApprovePatterns.okOnly.test(normalized) || bulkApprovePatterns.okOnly.test(compact)) {
    return {
      intent: "bulk_approve",
      mode: "ok_only",
      workflowNo: null,
      workflowNos: [],
      force: false,
      confidence: "high",
      text: normalized,
    };
  }

  const allMatch = normalized.match(bulkApprovePatterns.all) ?? compact.match(bulkApprovePatterns.all);
  if (allMatch) {
    return {
      intent: "bulk_approve",
      mode: "all",
      workflowNo: null,
      workflowNos: [],
      force: true,
      confidence: "high",
      text: normalized,
    };
  }

  if (bulkApprovePatterns.excludeQuoted.test(normalized) || bulkApprovePatterns.excludeQuoted.test(compact)) {
    return {
      intent: "bulk_approve",
      mode: "exclude_quoted",
      workflowNo: null,
      workflowNos: [],
      force: true,
      confidence: "high",
      text: normalized,
    };
  }

  if (workflowNos.length > 0 && /以外/.test(normalized) && hasApproveWord(normalized)) {
    return {
      intent: "bulk_approve",
      mode: "exclude",
      workflowNo: null,
      workflowNos,
      force: true,
      confidence: "high",
      text: normalized,
    };
  }

  if (workflowNos.length > 1 && hasApproveWord(normalized)) {
    return {
      intent: "bulk_approve",
      mode: "include",
      workflowNo: null,
      workflowNos,
      force: true,
      confidence: "high",
      text: normalized,
    };
  }

  if (workflowNos.length === 1 && hasApproveWord(normalized)) {
    return {
      intent: "approve",
      workflowNo: workflowNos[0],
      workflowNos,
      confidence: "high",
      text: normalized,
    };
  }

  if (approvePatterns.some((pattern) => pattern.test(normalized) || pattern.test(compact))) {
    return { intent: "approve", workflowNo, workflowNos: workflowNo ? [workflowNo] : [], confidence: "high", text: normalized };
  }

  if (rejectPatterns.some((pattern) => pattern.test(normalized) || pattern.test(compact))) {
    return { intent: "reject", workflowNo, workflowNos: workflowNo ? [workflowNo] : [], confidence: "high", text: normalized };
  }

  if (checkPatterns.some((pattern) => pattern.test(normalized) || pattern.test(compact))) {
    return { intent: "check", workflowNo, workflowNos: workflowNo ? [workflowNo] : [], confidence: "high", text: normalized };
  }

  return { intent: "unknown", workflowNo, workflowNos, confidence: "low", text: normalized };
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, "/")}`) {
  const messages = process.argv.slice(2);
  for (const message of messages) {
    console.log(JSON.stringify(classifyLineCommand(message), null, 2));
  }
}
