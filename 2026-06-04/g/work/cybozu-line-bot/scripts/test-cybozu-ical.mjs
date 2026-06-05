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

function unfoldIcsLines(text) {
  const rawLines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const lines = [];

  for (const line of rawLines) {
    if (/^[ \t]/.test(line) && lines.length > 0) {
      lines[lines.length - 1] += line.slice(1);
    } else {
      lines.push(line);
    }
  }

  return lines;
}

function parseDate(value) {
  if (!value) return null;

  const dateOnly = value.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateOnly) {
    return new Date(`${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}T00:00:00+09:00`);
  }

  const dateTime = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z?$/);
  if (dateTime) {
    const iso = `${dateTime[1]}-${dateTime[2]}-${dateTime[3]}T${dateTime[4]}:${dateTime[5]}:${dateTime[6]}`;
    return value.endsWith("Z") ? new Date(`${iso}Z`) : new Date(`${iso}+09:00`);
  }

  return null;
}

function unescapeIcsText(value = "") {
  return value
    .replace(/\\n/g, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\");
}

function parseIcsEvents(text) {
  const lines = unfoldIcsLines(text);
  const events = [];
  let current = null;

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      current = {};
      continue;
    }
    if (line === "END:VEVENT") {
      if (current) events.push(current);
      current = null;
      continue;
    }
    if (!current) continue;

    const separatorIndex = line.indexOf(":");
    if (separatorIndex === -1) continue;

    const rawKey = line.slice(0, separatorIndex);
    const value = line.slice(separatorIndex + 1);
    const key = rawKey.split(";")[0];

    if (key === "SUMMARY") current.summary = unescapeIcsText(value);
    if (key === "LOCATION") current.location = unescapeIcsText(value);
    if (key === "DTSTART") current.start = parseDate(value);
    if (key === "DTEND") current.end = parseDate(value);
  }

  return events;
}

function formatTime(date) {
  if (!date) return "--:--";
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function isToday(date) {
  if (!date) return false;

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return formatter.format(date) === formatter.format(new Date());
}

loadEnv(envPath);

const icalUrl = process.env.CYBOZU_ICAL_URL;

if (!icalUrl || icalUrl === "your_ical_url_here") {
  throw new Error("CYBOZU_ICAL_URL を .env に設定してください。");
}

const response = await fetch(icalUrl, {
  headers: {
    Accept: "text/calendar,*/*",
  },
});

const text = await response.text();

if (!response.ok) {
  console.error("iCalendar取得に失敗しました。");
  console.error(`Status: ${response.status} ${response.statusText}`);
  console.error(text.slice(0, 500));
  process.exit(1);
}

if (!text.includes("BEGIN:VCALENDAR")) {
  console.error("iCalendar形式ではないレスポンスが返りました。");
  console.error(text.slice(0, 500));
  process.exit(1);
}

const events = parseIcsEvents(text);
const todaysEvents = events
  .filter((event) => isToday(event.start))
  .sort((a, b) => (a.start?.getTime() ?? 0) - (b.start?.getTime() ?? 0));

console.log("iCalendar取得に成功しました。");
console.log(`取得予定数: ${events.length}`);
console.log(`今日の予定数: ${todaysEvents.length}`);

for (const event of todaysEvents) {
  const time = `${formatTime(event.start)}-${formatTime(event.end)}`;
  const location = event.location ? ` @ ${event.location}` : "";
  console.log(`- ${time} ${event.summary ?? "(タイトルなし)"}${location}`);
}

