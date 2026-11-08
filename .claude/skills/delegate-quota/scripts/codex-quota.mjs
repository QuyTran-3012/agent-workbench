#!/usr/bin/env node
// Read the Codex account's rate-limit windows through `codex app-server` (JSON-RPC over stdio).
// Read-only: it spends no model tokens. Prints a short summary, or the raw result with --json.
// The account id in the raw response is dropped on purpose so it never lands in logs or chat.
import { spawn } from "node:child_process";

const asJson = process.argv.includes("--json");
const TIMEOUT_MS = 30000;

const child = spawn("codex", ["app-server"], { shell: true, stdio: ["pipe", "pipe", "pipe"] });
let buf = "";
let stderr = "";
const send = (o) => child.stdin.write(JSON.stringify(o) + "\n");

const timer = setTimeout(() => fail(`quá ${TIMEOUT_MS / 1000}s không có phản hồi từ codex app-server`), TIMEOUT_MS);

function fail(msg) {
  clearTimeout(timer);
  console.error(`codex-quota: ${msg}${stderr ? `\n${stderr.trim().slice(-400)}` : ""}`);
  child.kill();
  process.exit(2);
}

function windowName(mins) {
  if (mins == null) return "?";
  if (mins % 1440 === 0) return `${mins / 1440} ngày`;
  if (mins % 60 === 0) return `${mins / 60} giờ`;
  return `${mins} phút`;
}

function resetText(epochSec) {
  if (!epochSec) return "không rõ";
  const d = new Date(epochSec * 1000);
  const left = Math.max(0, Math.round((d - Date.now()) / 60000));
  const h = Math.floor(left / 60);
  const rest = h >= 24 ? `${Math.floor(h / 24)} ngày ${h % 24} giờ` : `${h} giờ ${left % 60} phút`;
  return `${d.toLocaleString("vi-VN", { hour12: false })} (còn ${rest})`;
}

function summarize(r) {
  const l = r.rateLimits ?? {};
  const line = (label, w) =>
    w ? `  ${label} (${windowName(w.windowDurationMins)}): đã dùng ${w.usedPercent}%, còn ${100 - w.usedPercent}% - reset ${resetText(w.resetsAt)}` : null;
  const credits = l.credits
    ? l.credits.unlimited ? "không giới hạn" : `${l.credits.balance ?? 0}${l.credits.hasCredits ? "" : " (không có credit)"}`
    : "không rõ";
  return [
    `Codex - gói ${l.planType ?? "?"}`,
    line("cửa sổ ngắn", l.primary),
    line("cửa sổ dài", l.secondary),
    `  credit: ${credits}`,
    `  được dùng bình thường: ${r.ordinaryUsageAllowed ? "có" : "KHÔNG"}`,
    l.rateLimitReachedType ? `  ĐÃ CHẠM GIỚI HẠN: ${l.rateLimitReachedType}` : null,
  ].filter(Boolean).join("\n");
}

child.stderr.on("data", (d) => { stderr += d; });
child.on("error", (e) => fail(`không chạy được codex (${e.message}). Đã cài và có trong PATH chưa?`));
child.stdout.on("data", (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i);
    buf = buf.slice(i + 1);
    if (!line.trim()) continue;
    let m;
    try { m = JSON.parse(line); } catch { continue; }
    if (m.id === 1) {
      if (m.error) return fail(`initialize lỗi: ${m.error.message}`);
      send({ method: "initialized" });
      send({ id: 2, method: "account/rateLimits/read", params: null });
    } else if (m.id === 2) {
      clearTimeout(timer);
      if (m.error) return fail(`đọc quota lỗi: ${m.error.message}. Đã đăng nhập chưa? Thử "codex login status".`);
      const { accountId, ...safe } = m.result;
      console.log(asJson ? JSON.stringify(safe, null, 2) : summarize(safe));
      child.kill();
      process.exit(0);
    }
  }
});

send({ id: 1, method: "initialize", params: { clientInfo: { name: "delegate-quota", title: "delegate-quota", version: "0.1.0" } } });
