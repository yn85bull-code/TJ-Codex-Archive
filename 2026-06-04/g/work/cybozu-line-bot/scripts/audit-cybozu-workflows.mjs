import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const bundledNodeModules =
  "C:/Users/user/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules";
const bundledPlaywrightPackage = path.join(
  bundledNodeModules,
  ".pnpm",
  "playwright@1.60.0",
  "node_modules",
  "playwright",
  "package.json",
);
const bundledPython =
  "C:/Users/user/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe";

const requireFromBundle = createRequire(bundledPlaywrightPackage);
const { chromium } = requireFromBundle("playwright");

const rootDir = path.resolve(import.meta.dirname, "..");
const envPath = path.join(rootDir, ".env");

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

function normalizeWhitespace(value = "") {
  return value.replace(/\s+/g, " ").trim();
}

function safeFilename(value) {
  return value.replace(/[\\/:*?"<>|]/g, "_").trim() || "attachment";
}

function parseArgs(argv) {
  const args = {
    wid: "",
    limit: 5,
    headless: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--wid") args.wid = argv[++index] ?? "";
    else if (arg === "--limit") args.limit = Number(argv[++index] ?? "5");
    else if (arg === "--headless") args.headless = true;
    else if (arg === "--help") args.help = true;
  }

  return args;
}

async function waitForLogin(page, domain) {
  await page.goto(`https://${domain}/o/ag.cgi?page=WorkFlowIndex`, { waitUntil: "domcontentloaded" });
  if (!/\/login/.test(page.url())) return;

  const loginName = process.env.CYBOZU_LOGIN_NAME || process.env.CYBOZU_USERNAME;
  const password = process.env.CYBOZU_PASSWORD;

  if (loginName && password) {
    console.log("サイボウズに自動ログインしています。");

    const loginNameInput = page.locator('input[name="username"], input[placeholder="ログイン名"]').first();
    const passwordInput = page.locator('input[name="password"], input[type="password"]').first();

    await loginNameInput.fill(loginName, { timeout: 15000 });
    await passwordInput.fill(password, { timeout: 15000 });
    await Promise.all([
      page.waitForURL(/\/o\/ag\.cgi/, { timeout: 30000 }),
      page.getByRole("button", { name: "ログイン" }).click(),
    ]);
    return;
  }

  if (args.headless) {
    throw new Error("サイボウズのログインが必要です。.env に CYBOZU_LOGIN_NAME と CYBOZU_PASSWORD を設定してください。");
  }

  console.log("ログイン画面を開きました。ブラウザでログインしてください。ログイン完了まで待機します。");
  await page.waitForURL(/\/o\/ag\.cgi/, { timeout: 10 * 60 * 1000 });
}

async function listPendingWorkflows(page, domain, limit) {
  await page.goto(`https://${domain}/o/ag.cgi?page=WorkFlowIndex`, { waitUntil: "domcontentloaded" });

  return page.evaluate((maxItems) => {
    const links = Array.from(document.querySelectorAll('a[href*="page=WorkFlowHandle"]'));
    return links.slice(0, maxItems).map((link) => {
      const row = link.closest("tr");
      const cells = row ? Array.from(row.children).map((cell) => cell.innerText.trim()) : [];
      const wid = new URL(link.href).searchParams.get("wid") ?? "";
      return {
        wid,
        title: link.innerText.trim(),
        href: link.href,
        row: cells,
      };
    });
  }, limit);
}

async function extractWorkflowPage(page) {
  return page.evaluate(() => {
    const bodyText = document.body.innerText;
    const noTitle = bodyText.match(/No\.\s*(\d+)\s+([^\n]+)/);

    const fields = [];
    for (const tr of Array.from(document.querySelectorAll("tr"))) {
      const cells = Array.from(tr.children)
        .map((cell) => cell.innerText.trim())
        .filter(Boolean);
      if (cells.length >= 2) fields.push({ label: cells[0], value: cells.slice(1).join(" / ") });
    }

    const attachments = Array.from(document.querySelectorAll('a[href*="WorkFlowDownload"]')).map((link) => ({
      name: link.innerText.trim(),
      href: link.href,
    }));

    const commentBlocks = Array.from(document.querySelectorAll("textarea, input, td"))
      .map((el) => el.innerText || el.value || "")
      .map((text) => text.trim())
      .filter((text) => text && /コメント|承認|却下|差し戻/.test(text));

    return {
      no: noTitle?.[1] ?? "",
      title: noTitle?.[2]?.trim() ?? document.title,
      url: location.href,
      applicant: bodyText.match(/申請者\s+([^\n]+)/)?.[1]?.trim() ?? "",
      appliedAt: bodyText.match(/申請日\s+([^\n]+)/)?.[1]?.trim() ?? "",
      fields,
      comments: Array.from(new Set(commentBlocks)),
      attachments,
    };
  });
}

async function downloadAttachments(context, workflow, outputDir) {
  const downloaded = [];

  for (const attachment of workflow.attachments) {
    const url = new URL(attachment.href);
    url.searchParams.set("inline", "0");

    const response = await context.request.get(url.toString());
    if (!response.ok()) {
      downloaded.push({ ...attachment, error: `download failed: ${response.status()}` });
      continue;
    }

    const filePath = path.join(outputDir, safeFilename(attachment.name));
    fs.writeFileSync(filePath, await response.body());
    downloaded.push({ name: attachment.name, path: filePath, contentType: response.headers()["content-type"] ?? "" });
  }

  workflow.attachments = downloaded;
}

function extractAttachmentText(workflow, outputDir) {
  const python = process.env.PYTHON_PATH || bundledPython;
  for (const attachment of workflow.attachments) {
    if (!attachment.path || attachment.error) continue;

    const ext = path.extname(attachment.path).toLowerCase();
    if (ext !== ".pdf") continue;

    const textPath = path.join(outputDir, `${path.basename(attachment.path)}.txt`);
    const result = spawnSync(python, [path.join(rootDir, "scripts", "extract-pdf-text.py"), attachment.path, textPath], {
      cwd: rootDir,
      encoding: "utf8",
    });

    if (result.status !== 0) {
      attachment.textError = result.stderr || result.stdout || "PDF text extraction failed";
      continue;
    }

    attachment.textPath = textPath;
    attachment.text = fs.readFileSync(textPath, "utf8");

    const workflowText = `${workflow.title ?? ""}\n${(workflow.fields ?? [])
      .map((field) => `${field.label}: ${field.value}`)
      .join("\n")}`;
    const needsOcr = /個人立替/.test(workflowText) || !/[¥￥]\s*\d|\d[\d,]*\s*円/.test(attachment.text);
    if (needsOcr) {
      const ocrTextPath = path.join(outputDir, `${path.basename(attachment.path)}.ocr.txt`);
      const ocrResult = spawnSync(process.execPath, [path.join(rootDir, "scripts", "ocr-pdf-text.mjs"), attachment.path, ocrTextPath], {
        cwd: rootDir,
        encoding: "utf8",
        timeout: 180000,
      });

      if (ocrResult.status === 0 && fs.existsSync(ocrTextPath)) {
        attachment.ocrTextPath = ocrTextPath;
        attachment.ocrText = fs.readFileSync(ocrTextPath, "utf8");
        attachment.text = `${attachment.text}\n\n${attachment.ocrText}`;
        fs.writeFileSync(textPath, attachment.text, "utf8");
      } else {
        attachment.ocrError = ocrResult.stderr || ocrResult.stdout || "OCR failed";
      }
    }
  }
}

function runAudit(jsonPath) {
  const result = spawnSync(process.execPath, [path.join(rootDir, "scripts", "audit-workflow-json.mjs"), jsonPath], {
    cwd: rootDir,
    encoding: "utf8",
  });

  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || "audit failed");
  }

  return normalizeWhitespace(result.stdout);
}

loadEnv(envPath);
const args = parseArgs(process.argv);

if (args.help) {
  console.log("Usage: node scripts/audit-cybozu-workflows.mjs [--wid WID] [--limit 5] [--headless]");
  process.exit(0);
}

const domain = process.env.CYBOZU_DOMAIN;
if (!domain) {
  throw new Error("CYBOZU_DOMAIN を .env に設定してください。");
}

const userDataDir = process.env.CYBOZU_BROWSER_PROFILE || path.join(rootDir, ".browser-profile");
const context = await chromium.launchPersistentContext(userDataDir, {
  acceptDownloads: true,
  headless: args.headless,
});

try {
  const page = context.pages()[0] ?? (await context.newPage());
  console.log("サイボウズへ接続しています。");
  await waitForLogin(page, domain);
  console.log("サイボウズに接続しました。");

  const targets = args.wid
    ? [{ wid: args.wid, href: `https://${domain}/o/ag.cgi?page=WorkFlowHandle&wid=${args.wid}&cp=ww&sp=&tp=` }]
    : await listPendingWorkflows(page, domain, args.limit);

  console.log(`精査対象: ${targets.length}件`);

  if (targets.length === 0) {
    console.log("未処理ワークフローはありません。");
    process.exit(0);
  }

  for (const target of targets) {
    console.log(`精査中: ${target.wid || target.href}`);
    await page.goto(target.href, { waitUntil: "domcontentloaded" });
    const workflow = await extractWorkflowPage(page);
    const outputDir = path.join(rootDir, "workflow-audits", workflow.no || target.wid || Date.now().toString());
    fs.mkdirSync(outputDir, { recursive: true });

    console.log(`添付取得: ${workflow.attachments.length}件`);
    await downloadAttachments(context, workflow, outputDir);
    console.log("添付テキスト抽出中");
    extractAttachmentText(workflow, outputDir);

    const jsonPath = path.join(outputDir, "workflow.json");
    fs.writeFileSync(jsonPath, JSON.stringify({ workflow }, null, 2), "utf8");

    const reportPath = runAudit(jsonPath);
    console.log(`監査レポート: ${reportPath}`);
  }
} finally {
  await context.close();
}
