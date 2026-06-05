import fs from "node:fs";
import path from "node:path";

const rootDir = path.resolve(import.meta.dirname, "..");
const envPath = path.join(rootDir, ".env");

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`.env がありません: ${filePath}`);
  }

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

loadEnv(envPath);

const domain = process.env.CYBOZU_DOMAIN;
const token = process.env.CYBOZU_API_TOKEN;

if (!domain || !token || token === "your_api_token_here") {
  throw new Error("CYBOZU_DOMAIN と CYBOZU_API_TOKEN を .env に設定してください。");
}

const url = new URL(`https://${domain}/v1/users.json`);
url.searchParams.set("size", "5");

const response = await fetch(url, {
  method: "GET",
  headers: {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  },
});

const text = await response.text();

if (!response.ok) {
  console.error("User API接続に失敗しました。");
  console.error(`Status: ${response.status} ${response.statusText}`);
  console.error(text);
  process.exit(1);
}

const data = JSON.parse(text);
const users = data.users ?? [];

console.log("User API接続に成功しました。");
console.log(`取得ユーザー数: ${users.length}`);

for (const user of users) {
  console.log(`- ${user.name} (${user.code})`);
}

