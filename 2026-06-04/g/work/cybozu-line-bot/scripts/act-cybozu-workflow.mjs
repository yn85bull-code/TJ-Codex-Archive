import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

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

function parseArgs(argv) {
  const args = {
    action: "",
    no: "",
    wid: "",
    comment: "",
    dryRun: false,
    headless: true,
    maxSteps: 3,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--action") args.action = argv[++index] ?? "";
    else if (arg === "--no") args.no = argv[++index] ?? "";
    else if (arg === "--wid") args.wid = argv[++index] ?? "";
    else if (arg === "--comment") args.comment = argv[++index] ?? "";
    else if (arg === "--max-steps") args.maxSteps = Number(argv[++index] ?? "3");
    else if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--visible") args.headless = false;
    else if (arg === "--help") args.help = true;
  }

  if (args.action === "reject") args.action = "sendback";
  return args;
}

function workflowIndexUrl(domain) {
  return `https://${domain}/o/ag.cgi?page=WorkFlowIndex`;
}

function workflowHandleUrl(domain, wid) {
  return `https://${domain}/o/ag.cgi?page=WorkFlowHandle&wid=${encodeURIComponent(wid)}&cp=ww&sp=&tp=`;
}

async function clickAndWait(page, locator) {
  await Promise.all([
    page.waitForLoadState("domcontentloaded", { timeout: 30000 }).catch(() => {}),
    locator.click({ timeout: 15000 }),
  ]);
  await page.waitForTimeout(700);
}

async function waitForLogin(page, domain) {
  await page.goto(workflowIndexUrl(domain), { waitUntil: "domcontentloaded" });
  if (!/\/login/.test(page.url())) return;

  const loginName = process.env.CYBOZU_LOGIN_NAME || process.env.CYBOZU_USERNAME;
  const password = process.env.CYBOZU_PASSWORD;

  if (!loginName || !password) {
    throw new Error(".env に CYBOZU_LOGIN_NAME と CYBOZU_PASSWORD を設定してください。");
  }

  const loginNameInput = page.locator('input[name="username"], input[placeholder="ログイン名"]').first();
  const passwordInput = page.locator('input[name="password"], input[type="password"]').first();

  await loginNameInput.fill(loginName, { timeout: 15000 });
  await passwordInput.fill(password, { timeout: 15000 });

  const loginButton = page
    .locator('button:has-text("ログイン"), input[type="submit"][value*="ログイン"], input[type="button"][value*="ログイン"]')
    .first();
  await clickAndWait(page, loginButton);

  if (/\/login/.test(page.url())) {
    throw new Error("サイボウズへの自動ログインに失敗しました。ID/パスワードを確認してください。");
  }
}

async function listPendingWorkflows(page, domain) {
  await page.goto(workflowIndexUrl(domain), { waitUntil: "domcontentloaded" });

  return page.evaluate(() => {
    const links = Array.from(document.querySelectorAll('a[href*="page=WorkFlowHandle"]'));
    return links.map((link) => {
      const row = link.closest("tr");
      const cells = row ? Array.from(row.children).map((cell) => cell.innerText.trim()).filter(Boolean) : [];
      const rowText = row?.innerText ?? "";
      const wid = new URL(link.href).searchParams.get("wid") ?? "";
      const no =
        cells.find((cell) => /^\d{3,}$/.test(cell)) ??
        rowText.match(/No\.\s*(\d{3,})/)?.[1] ??
        rowText.match(/(?:^|\s)(\d{3,})(?:\s|$)/)?.[1] ??
        "";

      return {
        wid,
        no,
        title: link.innerText.trim(),
        href: link.href,
        row: cells,
      };
    });
  });
}

async function readWorkflowIdentity(page) {
  return page.evaluate(() => {
    const bodyText = document.body.innerText;
    const noTitle = bodyText.match(/No\.\s*(\d+)\s+([^\n]+)/);
    return {
      no: noTitle?.[1] ?? "",
      title: noTitle?.[2]?.trim() ?? document.title,
      url: location.href,
      wid: new URL(location.href).searchParams.get("wid") ?? "",
    };
  });
}

async function findPendingTarget(page, domain, { no, wid }) {
  const candidates = await listPendingWorkflows(page, domain);

  if (wid) {
    const target = candidates.find((candidate) => candidate.wid === wid);
    if (target) return target;
  }

  if (no) {
    const directTarget = candidates.find((candidate) => candidate.no === no);
    if (directTarget) return directTarget;

    for (const candidate of candidates) {
      await page.goto(candidate.href, { waitUntil: "domcontentloaded" });
      const identity = await readWorkflowIdentity(page);
      if (identity.no === no) {
        return { ...candidate, ...identity, href: candidate.href };
      }
    }
  }

  return null;
}

async function readActionButtons(page) {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('input[type="submit"], button')).map((button) => ({
      name: button.getAttribute("name") ?? "",
      value: button.getAttribute("value") || button.innerText.trim(),
    })),
  );
}

async function fillCommentIfPossible(page, comment) {
  if (!comment) return;
  const commentBox = page.locator('textarea[name="Comment"], textarea').first();
  if ((await commentBox.count()) === 0) return;
  await commentBox.fill(comment, { timeout: 10000 }).catch(() => {});
}

async function approveWorkflow(page, domain, target, args) {
  const steps = [];
  let currentTarget = target;

  for (let step = 0; step < args.maxSteps; step += 1) {
    await page.goto(currentTarget.href, { waitUntil: "domcontentloaded" });
    const identity = await readWorkflowIdentity(page);
    const approveButton = page.locator('input[name="Approve"], button[name="Approve"]').first();

    if ((await approveButton.count()) === 0) {
      return {
        ok: steps.length > 0,
        action: "approve",
        no: identity.no || args.no,
        wid: identity.wid || args.wid,
        title: identity.title,
        steps,
        done: steps.length > 0,
        message: steps.length > 0 ? "処理ボタンがなくなりました。" : "この申請には承認/決裁ボタンがありません。",
      };
    }

    const buttonLabel =
      (await approveButton.getAttribute("value").catch(() => "")) ||
      (await approveButton.innerText().catch(() => "")) ||
      "承認";

    if (args.dryRun) {
      return {
        ok: true,
        dryRun: true,
        action: "approve",
        no: identity.no || args.no,
        wid: identity.wid || args.wid,
        title: identity.title,
        availableButton: buttonLabel,
      };
    }

    await fillCommentIfPossible(page, args.comment);
    await clickAndWait(page, approveButton);
    steps.push(buttonLabel);

    const stillPending = await findPendingTarget(page, domain, {
      no: identity.no || args.no,
      wid: identity.wid || args.wid,
    });
    if (!stillPending) {
      return {
        ok: true,
        action: "approve",
        no: identity.no || args.no,
        wid: identity.wid || args.wid,
        title: identity.title,
        steps,
        done: true,
        message: "未処理一覧から消えました。",
      };
    }

    currentTarget = stillPending;
  }

  return {
    ok: true,
    action: "approve",
    no: args.no,
    wid: args.wid,
    steps,
    done: false,
    message: "最大処理回数まで実行しましたが、まだ未処理一覧に残っています。",
  };
}

async function sendBackWorkflow(page, target, args) {
  await page.goto(target.href, { waitUntil: "domcontentloaded" });
  const identity = await readWorkflowIdentity(page);
  const sentBackButton = page.locator('input[name="SentBack"], button[name="SentBack"]').first();

  if ((await sentBackButton.count()) === 0) {
    return {
      ok: false,
      action: "sendback",
      no: identity.no || args.no,
      wid: identity.wid || args.wid,
      title: identity.title,
      message: "この申請には差し戻しボタンがありません。",
    };
  }

  const buttonLabel =
    (await sentBackButton.getAttribute("value").catch(() => "")) ||
    (await sentBackButton.innerText().catch(() => "")) ||
    "差し戻す";

  if (args.dryRun) {
    return {
      ok: true,
      dryRun: true,
      action: "sendback",
      no: identity.no || args.no,
      wid: identity.wid || args.wid,
      title: identity.title,
      availableButton: buttonLabel,
    };
  }

  const comment = args.comment || "金額・証憑内容の確認が必要なため、LINE Botから差し戻します。";
  await fillCommentIfPossible(page, comment);
  await clickAndWait(page, sentBackButton);

  return {
    ok: true,
    action: "sendback",
    no: identity.no || args.no,
    wid: identity.wid || args.wid,
    title: identity.title,
    steps: [buttonLabel],
    done: true,
    message: "差し戻しを実行しました。",
  };
}

loadEnv(envPath);
const args = parseArgs(process.argv);

if (args.help) {
  console.log("Usage: node scripts/act-cybozu-workflow.mjs --action approve|sendback --no 5775 [--wid 230620] [--comment TEXT] [--dry-run] [--visible]");
  process.exit(0);
}

if (!["approve", "sendback"].includes(args.action)) {
  throw new Error("--action は approve または sendback を指定してください。");
}

if (!args.no && !args.wid) {
  throw new Error("--no または --wid を指定してください。");
}

const domain = process.env.CYBOZU_DOMAIN;
if (!domain) {
  throw new Error("CYBOZU_DOMAIN を .env に設定してください。");
}

const userDataDir = process.env.CYBOZU_ACTION_BROWSER_PROFILE || path.join(rootDir, ".browser-profile-action");
const context = await chromium.launchPersistentContext(userDataDir, {
  acceptDownloads: true,
  headless: args.headless,
});

try {
  const page = context.pages()[0] ?? (await context.newPage());
  page.on("dialog", (dialog) => dialog.accept().catch(() => {}));

  await waitForLogin(page, domain);
  const target = args.wid
    ? { no: args.no, wid: args.wid, href: workflowHandleUrl(domain, args.wid) }
    : await findPendingTarget(page, domain, args);

  if (!target) {
    console.log(
      JSON.stringify({
        ok: true,
        action: args.action,
        no: args.no,
        wid: args.wid,
        done: true,
        alreadyProcessed: true,
        message: "対象申請は未処理一覧にありません。すでに処理済みの可能性があります。",
      }),
    );
    process.exit(0);
  }

  const result =
    args.action === "approve"
      ? await approveWorkflow(page, domain, target, args)
      : await sendBackWorkflow(page, target, args);

  result.buttons = args.dryRun ? await readActionButtons(page) : undefined;
  console.log(JSON.stringify(result));
} finally {
  await context.close();
}
