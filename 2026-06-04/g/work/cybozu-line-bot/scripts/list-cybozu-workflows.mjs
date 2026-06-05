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
    limit: 50,
    headless: true,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--limit") args.limit = Number(argv[++index] ?? "50");
    else if (arg === "--visible") args.headless = false;
    else if (arg === "--help") args.help = true;
  }

  return args;
}

function workflowIndexUrl(domain) {
  return `https://${domain}/o/ag.cgi?page=WorkFlowIndex`;
}

async function clickAndWait(page, locator) {
  await Promise.all([
    page.waitForLoadState("domcontentloaded", { timeout: 30000 }).catch(() => {}),
    locator.click({ timeout: 15000 }),
  ]);
  await page.waitForTimeout(500);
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

async function listPendingWorkflows(page, domain, limit) {
  await page.goto(workflowIndexUrl(domain), { waitUntil: "domcontentloaded" });

  return page.evaluate((maxItems) => {
    const links = Array.from(document.querySelectorAll('a[href*="page=WorkFlowHandle"]'));
    return links.slice(0, maxItems).map((link) => {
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
        no,
        wid,
        title: link.innerText.trim(),
        href: link.href,
        row: cells,
      };
    });
  }, limit);
}

loadEnv(envPath);
const args = parseArgs(process.argv);

if (args.help) {
  console.log("Usage: node scripts/list-cybozu-workflows.mjs [--limit 50] [--visible]");
  process.exit(0);
}

const domain = process.env.CYBOZU_DOMAIN;
if (!domain) {
  throw new Error("CYBOZU_DOMAIN を .env に設定してください。");
}

const userDataDir = process.env.CYBOZU_LIST_BROWSER_PROFILE || path.join(rootDir, ".browser-profile-list");
const context = await chromium.launchPersistentContext(userDataDir, {
  acceptDownloads: false,
  headless: args.headless,
});

try {
  const page = context.pages()[0] ?? (await context.newPage());
  await waitForLogin(page, domain);
  const workflows = await listPendingWorkflows(page, domain, args.limit);
  console.log(JSON.stringify({ ok: true, workflows }));
} finally {
  await context.close();
}
