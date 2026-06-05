import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { classifyLineCommand } from "./line-command-intent.mjs";

const rootDir = path.resolve(import.meta.dirname, "..");
const envPath = path.join(rootDir, ".env");
const bindingsPath = path.join(rootDir, "workflow-audits", "line-message-bindings.json");
const statePath = path.join(rootDir, "workflow-audits", "line-bot-state.json");
const latestBindingWindowMs = 5 * 60 * 1000;
const maxBulkApproveCount = 20;

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return;

  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) continue;

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();
    if (key && process.env[key] === undefined) {
      process.env[key] = value.replace(/^["']|["']$/g, "");
    }
  }
}

function verifySignature(body, signature, channelSecret) {
  const digest = crypto.createHmac("sha256", channelSecret).update(body).digest("base64");
  return crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(signature ?? ""));
}

function runNodeScript(args, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: rootDir,
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("処理がタイムアウトしました。PC上でサイボウズにログイン済みか確認してください。"));
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr || stdout || `script failed: ${code}`));
    });
  });
}

function resolveReportPath(reportPath) {
  return path.isAbsolute(reportPath) ? reportPath : path.join(rootDir, reportPath);
}

function getMarkdownValue(markdown, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return markdown.match(new RegExp(`^- ${escaped}:\\s*(.+)$`, "m"))?.[1]?.trim() ?? "";
}

function getWorkflowMetadata(reportPath) {
  const workflowJsonPath = path.join(path.dirname(reportPath), "workflow.json");
  if (!fs.existsSync(workflowJsonPath)) return {};

  try {
    const data = JSON.parse(fs.readFileSync(workflowJsonPath, "utf8"));
    const workflowUrl = data.workflow?.url ?? "";
    const wid = workflowUrl ? new URL(workflowUrl).searchParams.get("wid") ?? "" : "";
    return {
      wid,
      workflowUrl,
    };
  } catch {
    return {};
  }
}

function parseAuditReport(reportPath) {
  const markdown = fs.readFileSync(reportPath, "utf8");
  const noLine = markdown.match(/^- No\.?\s*(\d+)\s*(.+)$/m);
  const metadata = getWorkflowMetadata(reportPath);

  return {
    no: noLine?.[1] ?? path.basename(path.dirname(reportPath)),
    wid: metadata.wid ?? "",
    workflowUrl: metadata.workflowUrl ?? "",
    title: noLine?.[2]?.trim() ?? "",
    applicant: getMarkdownValue(markdown, "申請者"),
    status: getMarkdownValue(markdown, "判定") || "CHECK",
    recommendation: getMarkdownValue(markdown, "推奨対応") || "目視確認",
    workflowAmount: getMarkdownValue(markdown, "申請金額"),
    evidenceAmount: getMarkdownValue(markdown, "エビデンス金額"),
    difference: getMarkdownValue(markdown, "差額"),
    reason: getMarkdownValue(markdown, "理由"),
  };
}

function loadMessageBindings() {
  if (!fs.existsSync(bindingsPath)) return {};
  try {
    return JSON.parse(fs.readFileSync(bindingsPath, "utf8"));
  } catch {
    return {};
  }
}

function saveMessageBindings(bindings) {
  fs.mkdirSync(path.dirname(bindingsPath), { recursive: true });
  fs.writeFileSync(bindingsPath, JSON.stringify(bindings, null, 2), "utf8");
}

function loadState() {
  if (!fs.existsSync(statePath)) return {};
  try {
    return JSON.parse(fs.readFileSync(statePath, "utf8"));
  } catch {
    return {};
  }
}

function saveState(state) {
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2), "utf8");
}

function rememberLineUser(event) {
  const userId = event.source?.userId;
  if (!userId) return;

  const state = loadState();
  state.lastUserId = userId;
  state.lastUserSeenAt = new Date().toISOString();
  saveState(state);
}

function rememberSentMessages(sentMessages, pendingBindings) {
  if (!Array.isArray(sentMessages) || pendingBindings.length === 0) return;

  const bindings = loadMessageBindings();
  const now = new Date().toISOString();

  for (let index = 0; index < sentMessages.length; index += 1) {
    const sent = sentMessages[index];
    const pending = pendingBindings[index];
    if (!sent?.id || !pending?.workflowNo) continue;

    bindings[sent.id] = {
      ...pending,
      lineMessageId: sent.id,
      savedAt: now,
    };
  }

  saveMessageBindings(bindings);
}

function getQuotedBinding(event) {
  const quotedMessageId = event.message?.quotedMessageId;
  if (!quotedMessageId) return null;

  const bindings = loadMessageBindings();
  return bindings[quotedMessageId] ?? null;
}

function workflowNoOf(item) {
  return item.workflowNo || item.no || "";
}

function workflowKey(item) {
  return item.wid || item.workflowNo || item.no || "";
}

function getLatestWorkflowBindings() {
  const bindings = Object.values(loadMessageBindings())
    .filter((binding) => binding?.workflowNo)
    .sort((a, b) => Date.parse(b.savedAt ?? "") - Date.parse(a.savedAt ?? ""));

  if (bindings.length === 0) return [];

  const latestTime = Date.parse(bindings[0].savedAt ?? "");
  const recent = bindings.filter((binding) => {
    const savedAt = Date.parse(binding.savedAt ?? "");
    return Number.isFinite(savedAt) && Number.isFinite(latestTime) && latestTime - savedAt <= latestBindingWindowMs;
  });

  const uniqueByNo = new Map();
  for (const binding of recent) {
    if (!uniqueByNo.has(binding.workflowNo)) uniqueByNo.set(binding.workflowNo, binding);
  }

  return Array.from(uniqueByNo.values()).sort((a, b) => Number(a.workflowNo) - Number(b.workflowNo));
}

function findLatestBindingByNo(workflowNo) {
  const bindings = Object.values(loadMessageBindings())
    .filter((binding) => binding?.workflowNo === workflowNo)
    .sort((a, b) => Date.parse(b.savedAt ?? "") - Date.parse(a.savedAt ?? ""));
  return bindings[0] ?? null;
}

function resolveBulkApproveTargets(intent, quotedBinding) {
  const latestBindings = getLatestWorkflowBindings();
  const latestByNo = new Map(latestBindings.map((binding) => [binding.workflowNo, binding]));

  if (intent.mode === "include") {
    const targets = intent.workflowNos.map((workflowNo) => {
      const binding = latestByNo.get(workflowNo) || findLatestBindingByNo(workflowNo);
      return binding || { workflowNo, title: "", applicant: "", status: "No指定", recommendation: "承認指定" };
    });
    return { targets, skipped: [], sourceCount: targets.length };
  }

  if (latestBindings.length === 0) {
    return {
      error: "一括承認の対象がありません。先に「未承認チェック」を送って、申請レポートを出してください。",
    };
  }

  let targets = latestBindings;
  if (intent.mode === "exclude_quoted") {
    if (!quotedBinding?.workflowNo) {
      return { error: "「これ以外承認」は、申請レポートへのリプライで送ってください。" };
    }
    targets = latestBindings.filter((binding) => binding.workflowNo !== quotedBinding.workflowNo);
  } else if (intent.mode === "exclude") {
    const excludedNos = new Set(intent.workflowNos);
    targets = latestBindings.filter((binding) => !excludedNos.has(binding.workflowNo));
  } else if (!["all", "ok_only"].includes(intent.mode)) {
    return { error: "一括承認の指定を読み取れませんでした。" };
  }

  let skipped = [];
  if (intent.mode === "ok_only") {
    skipped = targets.filter((target) => target.status !== "OK");
    targets = targets.filter((target) => target.status === "OK");
  }

  return { targets, skipped, sourceCount: latestBindings.length };
}

function parseScriptJson(stdout) {
  const line = stdout
    .trim()
    .split(/\r?\n/)
    .reverse()
    .find((candidate) => candidate.trim().startsWith("{"));
  if (!line) throw new Error(stdout || "処理結果を読み取れませんでした。");
  return JSON.parse(line);
}

async function runWorkflowAction({ action, workflowNo, wid, comment }) {
  const args = ["scripts/act-cybozu-workflow.mjs", "--action", action, "--max-steps", "3"];
  if (workflowNo) args.push("--no", workflowNo);
  if (wid) args.push("--wid", wid);
  if (comment) args.push("--comment", comment);

  const stdout = await runNodeScript(args, 180000);
  return parseScriptJson(stdout);
}

function extractRejectComment(message, workflowNo) {
  let comment = String(message ?? "").trim();
  comment = comment.replace(/^(ng|だめ|ダメ|駄目|あかん|却下|差し戻し|差戻|戻して|止めて|不可)[！!。.\s]*/i, "");
  if (workflowNo) {
    comment = comment.replace(new RegExp(`(?:no\\.?|番号)?\\s*${workflowNo}`, "i"), "");
  }
  comment = comment.trim();
  return comment || "金額・証憑内容の確認が必要なため、LINE Botから差し戻します。";
}

function formatWorkflowActionResult(result, binding) {
  const no = result.no || binding?.workflowNo || "";
  const title = result.title || binding?.title || "";

  if (result.alreadyProcessed) {
    return `No.${no} は未処理一覧にありません。\nすでに処理済みの可能性があります。`;
  }

  if (!result.ok) {
    return [`No.${no} の処理に失敗しました。`, title && `表題: ${title}`, result.message].filter(Boolean).join("\n");
  }

  if (result.action === "approve") {
    return [
      `No.${no} 承認/決裁を実行しました。`,
      title && `表題: ${title}`,
      result.steps?.length ? `実行: ${result.steps.join(" → ")}` : result.message,
    ]
      .filter(Boolean)
      .join("\n");
  }

  return [`No.${no} 差し戻しを実行しました。`, title && `表題: ${title}`, result.message]
    .filter(Boolean)
    .join("\n");
}

async function runBulkApprove(targets) {
  const results = [];
  for (const target of targets.slice(0, maxBulkApproveCount)) {
    try {
      const result = await runWorkflowAction({
        action: "approve",
        workflowNo: workflowNoOf(target),
        wid: target.wid ?? "",
        comment: "LINE Botから一括承認/決裁しました。",
      });
      results.push({ target, result });
    } catch (error) {
      results.push({ target, error });
    }
  }
  return results;
}

function formatBulkApproveResult({ results, skipped, totalTargets }) {
  const succeeded = results.filter((item) => item.result?.ok && !item.result?.alreadyProcessed);
  const alreadyProcessed = results.filter((item) => item.result?.alreadyProcessed);
  const failed = results.filter((item) => item.error || item.result?.ok === false);
  const lines = [
    `一括承認結果: 成功 ${succeeded.length}件 / 処理済み ${alreadyProcessed.length}件 / 失敗 ${failed.length}件`,
  ];

  if (totalTargets > maxBulkApproveCount) {
    lines.push(`対象が多いため先頭${maxBulkApproveCount}件だけ実行しました。残りは分けて指示してください。`);
  }

  if (succeeded.length > 0) {
    lines.push(`成功: ${succeeded.map((item) => `No.${item.result.no || workflowNoOf(item.target)}`).join(", ")}`);
  }

  if (alreadyProcessed.length > 0) {
    lines.push(`処理済み: ${alreadyProcessed.map((item) => `No.${item.result.no || workflowNoOf(item.target)}`).join(", ")}`);
  }

  if (skipped.length > 0) {
    lines.push(`スキップ: ${skipped.map((item) => `No.${workflowNoOf(item)} ${item.status}`).join(", ")}`);
    lines.push("OKのみ承認のため、OK判定以外はスキップしました。");
  }

  if (failed.length > 0) {
    lines.push(
      `失敗: ${failed
        .map((item) => `No.${workflowNoOf(item.target)} ${item.error?.message || item.result?.message || ""}`.trim())
        .join(" / ")}`,
    );
  }

  return lines.join("\n").slice(0, 4500);
}

function formatSingleAuditReport(report) {
  const lines = [`No.${report.no} ${report.status} ${report.recommendation}`];
  if (report.title) lines.push(`表題: ${report.title}`);
  if (report.applicant) lines.push(`申請者: ${report.applicant}`);
  if (report.workflowAmount) lines.push(`申請: ${report.workflowAmount}`);
  if (report.evidenceAmount) lines.push(`証憑: ${report.evidenceAmount}`);
  if (report.difference) lines.push(`差額: ${report.difference}`);
  if (report.reason) lines.push(`理由: ${report.reason}`);
  lines.push("");
  lines.push("この報告にリプライで OK / だめ");
  return lines.join("\n").slice(0, 4500);
}

function formatAuditSummary(reports) {
  if (reports.length === 0) {
    return { messages: ["未処理ワークフローはありません。"], bindings: [] };
  }

  const messages = reports.map(formatSingleAuditReport);
  const bindings = reports.map((report) => ({
    workflowNo: report.no,
    wid: report.wid,
    title: report.title,
    applicant: report.applicant,
    status: report.status,
    recommendation: report.recommendation,
  }));
  return { messages, bindings };
}

async function buildReplyPayload(event) {
  const message = event.message.text;
  const intent = classifyLineCommand(message);
  const quotedBinding = getQuotedBinding(event);
  const workflowNo = intent.workflowNo ?? quotedBinding?.workflowNo ?? null;
  const wid = intent.workflowNo && intent.workflowNo !== quotedBinding?.workflowNo ? "" : quotedBinding?.wid ?? "";

  if (intent.intent === "check") {
    const stdout = await runNodeScript(["scripts/audit-cybozu-workflows.mjs", "--limit", "5"], 120000);
    const reportPaths = [...stdout.matchAll(/監査レポート:\s*(.+)$/gm)]
      .map((match) => resolveReportPath(match[1].trim()))
      .filter((reportPath) => fs.existsSync(reportPath));
    return formatAuditSummary(reportPaths.map(parseAuditReport));
  }

  if (intent.intent === "bulk_approve") {
    const resolved = resolveBulkApproveTargets(intent, quotedBinding);
    if (resolved.error) {
      return { messages: [resolved.error], bindings: [] };
    }

    if (resolved.targets.length === 0) {
      return {
        messages: [
          resolved.skipped?.length
            ? `承認対象はありません。${resolved.skipped.length}件はOK判定ではないためスキップしました。`
            : "承認対象はありません。",
        ],
        bindings: [],
      };
    }

    const results = await runBulkApprove(resolved.targets);
    return {
      messages: [
        formatBulkApproveResult({
          results,
          skipped: resolved.skipped ?? [],
          totalTargets: resolved.targets.length,
        }),
      ],
      bindings: [],
    };
  }

  if (intent.intent === "approve") {
    if (!workflowNo && !wid) {
      return {
        messages: ["対象Noが分かりません。申請レポートにリプライするか、例: OK 5775 のように送ってください。"],
        bindings: [],
      };
    }

    const result = await runWorkflowAction({
      action: "approve",
      workflowNo,
      wid,
      comment: "LINE Botから承認/決裁しました。",
    });

    return {
      messages: [formatWorkflowActionResult(result, quotedBinding)],
      bindings: [],
    };
  }

  if (intent.intent === "reject") {
    if (!workflowNo && !wid) {
      return {
        messages: ["対象Noが分かりません。申請レポートにリプライするか、例: だめ 5776 のように送ってください。"],
        bindings: [],
      };
    }

    const result = await runWorkflowAction({
      action: "sendback",
      workflowNo,
      wid,
      comment: extractRejectComment(message, workflowNo),
    });

    return {
      messages: [formatWorkflowActionResult(result, quotedBinding)],
      bindings: [],
    };
  }

  return {
    messages: ["受け取りました。使える例: 未承認チェック / 通知チェック / OK 5775 / だめ 5776"],
    bindings: [],
  };
}

async function replyToLine(replyToken, messages, accessToken) {
  const response = await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      replyToken,
      messages: messages.slice(0, 5).map((text) => ({ type: "text", text })),
    }),
  });

  const body = await response.text();
  if (!response.ok) {
    throw new Error(`LINE reply failed: ${response.status} ${body}`);
  }

  return body ? JSON.parse(body) : {};
}

async function pushToLine(to, messages, accessToken) {
  const response = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to,
      messages: messages.slice(0, 5).map((text) => ({ type: "text", text })),
    }),
  });

  const body = await response.text();
  if (!response.ok) {
    throw new Error(`LINE push failed: ${response.status} ${body}`);
  }

  return body ? JSON.parse(body) : {};
}

function chunks(items, size) {
  const results = [];
  for (let index = 0; index < items.length; index += size) {
    results.push(items.slice(index, index + size));
  }
  return results;
}

async function sendAuditReportsToUser(userId) {
  if (!userId) return;

  try {
    const stdout = await runNodeScript(["scripts/audit-cybozu-workflows.mjs", "--limit", "20"], 240000);
    const reportPaths = [...stdout.matchAll(/監査レポート:\s*(.+)$/gm)]
      .map((match) => resolveReportPath(match[1].trim()))
      .filter((reportPath) => fs.existsSync(reportPath));
    const payload = formatAuditSummary(reportPaths.map(parseAuditReport));

    for (const group of chunks(payload.messages.map((message, index) => ({ message, binding: payload.bindings[index] })), 5)) {
      const result = await pushToLine(
        userId,
        group.map((item) => item.message),
        accessToken,
      );
      rememberSentMessages(
        result.sentMessages,
        group.map((item) => item.binding),
      );
    }
  } catch (error) {
    console.error(error);
    await pushToLine(userId, [`未承認チェックでエラーが出ました。\n${error.message}`], accessToken);
  }
}

async function listPendingWorkflowsForNotify() {
  const stdout = await runNodeScript(["scripts/list-cybozu-workflows.mjs", "--limit", "50"], 120000);
  const result = parseScriptJson(stdout);
  return Array.isArray(result.workflows) ? result.workflows : [];
}

async function auditWorkflowByWid(wid) {
  const stdout = await runNodeScript(["scripts/audit-cybozu-workflows.mjs", "--wid", wid, "--headless"], 240000);
  return [...stdout.matchAll(/監査レポート:\s*(.+)$/gm)]
    .map((match) => resolveReportPath(match[1].trim()))
    .filter((reportPath) => fs.existsSync(reportPath))
    .map(parseAuditReport);
}

async function notifyNewWorkflows(userId, workflows) {
  const reports = [];
  const simpleMessages = [];
  const notifyLimit = Number(process.env.LINE_WORKFLOW_NOTIFY_LIMIT ?? "20");
  const handledWorkflows = workflows.slice(0, notifyLimit);

  for (const workflow of handledWorkflows) {
    if (!workflow.wid) {
      simpleMessages.push(`新しい未処理申請があります。\nNo.${workflow.no || "不明"} ${workflow.title || ""}`.trim());
      continue;
    }

    try {
      reports.push(...(await auditWorkflowByWid(workflow.wid)));
    } catch (error) {
      console.error(error);
      simpleMessages.push(
        [`新しい未処理申請があります。`, `No.${workflow.no || "不明"} ${workflow.title || ""}`, `精査エラー: ${error.message}`]
          .filter(Boolean)
          .join("\n"),
      );
    }
  }

  if (workflows.length > handledWorkflows.length) {
    simpleMessages.push(
      `新規申請が多いため、今回は先頭${handledWorkflows.length}件を通知しました。残り${
        workflows.length - handledWorkflows.length
      }件は次回チェックで通知します。`,
    );
  }

  const payload = reports.length > 0 ? formatAuditSummary(reports) : { messages: [], bindings: [] };
  const messageItems = [
    ...simpleMessages.map((message) => ({ message, binding: null })),
    ...payload.messages.map((message, index) => ({
      message: `新規申請通知\n${message}`,
      binding: payload.bindings[index],
    })),
  ];

  for (const group of chunks(messageItems, 5)) {
    const result = await pushToLine(
      userId,
      group.map((item) => item.message),
      accessToken,
    );
    rememberSentMessages(
      result.sentMessages,
      group.map((item) => item.binding),
    );
  }

  return handledWorkflows;
}

function baselineWorkflowNotificationState(state, workflows) {
  const now = new Date().toISOString();
  state.notifiedWorkflows = {};
  for (const workflow of workflows) {
    const key = workflowKey(workflow);
    if (!key) continue;
    state.notifiedWorkflows[key] = {
      no: workflow.no,
      wid: workflow.wid,
      title: workflow.title,
      baselineAt: now,
    };
  }
  state.workflowNotifierInitialized = true;
  state.workflowNotifierInitializedAt = now;
  state.lastWorkflowPollAt = now;
  return state;
}

async function resetWorkflowNotificationBaseline(userId) {
  const workflows = await listPendingWorkflowsForNotify();
  const state = loadState();
  if (userId) {
    state.lastUserId = userId;
    state.lastUserSeenAt = new Date().toISOString();
  }
  baselineWorkflowNotificationState(state, workflows);
  saveState(state);
  return { ok: true, baselineCount: workflows.length };
}

async function runWorkflowNotificationCheck(userId) {
  const state = loadState();
  if (userId) {
    state.lastUserId = userId;
    state.lastUserSeenAt = new Date().toISOString();
  }

  const notifyUserId = userId || state.lastUserId;
  if (!notifyUserId) {
    return { ok: false, message: "通知先ユーザーが未登録です。まずBotにメッセージを送ってください。" };
  }

  const workflows = await listPendingWorkflowsForNotify();
  state.notifiedWorkflows ??= {};

  if (!state.workflowNotifierInitialized) {
    baselineWorkflowNotificationState(state, workflows);
    saveState(state);
    return {
      ok: true,
      initialized: true,
      totalPending: workflows.length,
      newCount: 0,
      message: `通知基準を作りました。現在の未処理 ${workflows.length}件は通知済み扱いにします。`,
    };
  }

  const newWorkflows = workflows.filter((workflow) => {
    const key = workflowKey(workflow);
    return key && !state.notifiedWorkflows[key];
  });

  if (newWorkflows.length > 0) {
    const handledWorkflows = await notifyNewWorkflows(notifyUserId, newWorkflows);
    newWorkflows.splice(0, newWorkflows.length, ...handledWorkflows);
  }

  const now = new Date().toISOString();
  for (const workflow of newWorkflows) {
    const key = workflowKey(workflow);
    if (!key) continue;
    state.notifiedWorkflows[key] = {
      no: workflow.no,
      wid: workflow.wid,
      title: workflow.title,
      notifiedAt: now,
    };
  }
  state.lastWorkflowPollAt = now;
  saveState(state);

  return {
    ok: true,
    totalPending: workflows.length,
    newCount: newWorkflows.length,
    newNos: newWorkflows.map((workflow) => workflow.no).filter(Boolean),
    message:
      newWorkflows.length > 0
        ? `新規申請 ${newWorkflows.length}件を通知しました。`
        : `新しい申請はありません。現在の未処理は ${workflows.length}件です。`,
  };
}

function formatNotificationStatus() {
  const state = loadState();
  const notifiedCount = Object.keys(state.notifiedWorkflows ?? {}).length;
  return [
    "通知状況",
    `通知先: ${state.lastUserId ? "登録済み" : "未登録"}`,
    `基準作成: ${state.workflowNotifierInitialized ? "済み" : "未作成"}`,
    `記録済み申請: ${notifiedCount}件`,
    state.lastWorkflowPollAt && `最終チェック: ${state.lastWorkflowPollAt}`,
  ]
    .filter(Boolean)
    .join("\n");
}

function formatNotificationCheckResult(result) {
  if (!result.ok) return result.message;
  const lines = [result.message];
  if (result.newNos?.length) lines.push(`通知No: ${result.newNos.map((no) => `No.${no}`).join(", ")}`);
  return lines.join("\n");
}

let workflowNotifyInProgress = false;

async function pollNewWorkflowNotifications() {
  if (workflowNotifyInProgress) return;
  workflowNotifyInProgress = true;

  try {
    const state = loadState();
    const userId = state.lastUserId;
    if (!userId) return;
    await runWorkflowNotificationCheck(userId);
  } catch (error) {
    console.error(error);
  } finally {
    workflowNotifyInProgress = false;
  }
}

function startWorkflowNotifier() {
  const intervalMs = Number(process.env.LINE_WORKFLOW_NOTIFY_INTERVAL_MS ?? "30000");
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return;

  setTimeout(() => {
    pollNewWorkflowNotifications();
  }, 15000);
  setInterval(() => {
    pollNewWorkflowNotifications();
  }, intervalMs);
}

loadEnv(envPath);

const channelSecret = process.env.LINE_CHANNEL_SECRET;
const accessToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
const port = Number(process.env.PORT ?? 3000);

if (!channelSecret || !accessToken) {
  throw new Error("LINE_CHANNEL_SECRET と LINE_CHANNEL_ACCESS_TOKEN を .env に設定してください。");
}

const server = http.createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/health") {
    response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("ok");
    return;
  }

  if (request.method !== "POST" || request.url !== "/webhook") {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("not found");
    return;
  }

  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = Buffer.concat(chunks);
  const signature = request.headers["x-line-signature"];

  try {
    if (!verifySignature(body, signature, channelSecret)) {
      response.writeHead(401, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("invalid signature");
      return;
    }

    const payload = JSON.parse(body.toString("utf8"));
    for (const event of payload.events ?? []) {
      if (event.type !== "message" || event.message?.type !== "text") continue;
      rememberLineUser(event);
      const intent = classifyLineCommand(event.message.text);

      if (intent.intent === "notify_status") {
        await replyToLine(event.replyToken, [formatNotificationStatus()], accessToken);
        continue;
      }

      if (intent.intent === "notify_reset") {
        const userId = event.source?.userId;
        if (!userId) {
          await replyToLine(event.replyToken, ["通知先ユーザーを取得できませんでした。1対1トークで送ってください。"], accessToken);
          continue;
        }
        await replyToLine(event.replyToken, ["通知基準を作り直しています。完了したらLINEで報告します。"], accessToken);
        resetWorkflowNotificationBaseline(userId)
          .then((result) =>
            pushToLine(
              userId,
              [`通知基準をリセットしました。\n現在の未処理 ${result.baselineCount}件を通知済み扱いにしました。`],
              accessToken,
            ),
          )
          .catch((error) => {
            console.error(error);
            return pushToLine(userId, [`通知リセットでエラーが出ました。\n${error.message}`], accessToken);
          });
        continue;
      }

      if (intent.intent === "notify_check") {
        const userId = event.source?.userId;
        if (!userId) {
          await replyToLine(event.replyToken, ["通知先ユーザーを取得できませんでした。1対1トークで送ってください。"], accessToken);
          continue;
        }
        await replyToLine(event.replyToken, ["新規申請の通知チェックを開始しました。"], accessToken);
        runWorkflowNotificationCheck(userId)
          .then((result) => pushToLine(userId, [formatNotificationCheckResult(result)], accessToken))
          .catch((error) => {
            console.error(error);
            return pushToLine(userId, [`通知チェックでエラーが出ました。\n${error.message}`], accessToken);
          });
        continue;
      }

      if (intent.intent === "check") {
        await replyToLine(event.replyToken, ["未承認チェックを開始しました。結果は申請ごとに送ります。"], accessToken);
        sendAuditReportsToUser(event.source?.userId);
        continue;
      }

      const replyPayload = await buildReplyPayload(event);
      const result = await replyToLine(event.replyToken, replyPayload.messages, accessToken);
      rememberSentMessages(result.sentMessages, replyPayload.bindings);
    }

    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ ok: true }));
  } catch (error) {
    console.error(error);
    response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("server error");
  }
});

server.listen(port, () => {
  console.log(`LINE Bot server listening on http://localhost:${port}`);
  console.log(`Webhook path: /webhook`);
  startWorkflowNotifier();
});
