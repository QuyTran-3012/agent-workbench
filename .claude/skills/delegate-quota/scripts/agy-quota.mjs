#!/usr/bin/env node
// Read Antigravity (agy) quota by running `agy -p /usage --output-format json`.
// agy answers this slash command itself: no model call, 0 tokens, and it handles its own login.
// The JSON shape is not documented, so a failed check below can mean agy changed it.
// Usage: node agy-quota.mjs [--json]
// Set AGY_BIN to the path of agy.exe when `agy` is not on PATH.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const WINDOWS = { "5h": "5 giờ", weekly: "7 ngày" };
const asJson = process.argv.includes("--json");
// The official Windows installer's folder, which is often missing from PATH in app-launched shells.
// On Linux/macOS there is no such folder, so `agy` is looked up on PATH.
const installed = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "agy", "bin", "agy.exe") : "";
const bin = process.env.AGY_BIN || (installed && existsSync(installed) ? installed : "agy");

const fail = (msg) => {
  console.error(`agy-quota: ${msg}`);
  process.exit(1);
};

const args = ["-p", "/usage", "--output-format", "json", "--print-timeout", "30s"];
execFile(bin, args, { timeout: 40_000, windowsHide: true }, (err, stdout) => {
  if (err?.code === "ENOENT") fail(`không tìm thấy ${bin}. Thêm agy vào PATH hoặc đặt AGY_BIN.`);
  if (err) fail(`agy lỗi hoặc quá thời gian (mã ${err.code ?? "?"}). agy đã đăng nhập chưa?`);

  let groupsRaw;
  try {
    const reply = JSON.parse(stdout);
    // No command block means agy treated /usage as a prompt, so there is no quota to read.
    if (reply.status !== "SUCCESS" || reply.command?.name !== "usage") throw 0;
    groupsRaw = reply.command.data.groups;
    if (!Array.isArray(groupsRaw)) throw 0;
  } catch {
    fail("agy không trả dữ liệu /usage như mong đợi (có thể bản agy mới đã đổi định dạng).");
  }

  const groups = groupsRaw.map((g) => ({
    name: String(g.name ?? "Quota").replace(/ models$/i, ""),
    buckets: (g.buckets ?? [])
      .filter((b) => typeof b.remaining_fraction === "number")
      .map((b) => ({
        window: b.window ?? b.id,
        usedPercent: Math.round((1 - b.remaining_fraction) * 1000) / 10,
        resetsAt: b.reset_time ?? null,
      })),
  }));

  if (asJson) {
    console.log(JSON.stringify({ groups }, null, 2));
    return;
  }
  console.log("agy");
  for (const g of groups) {
    for (const b of g.buckets) {
      const reset = b.resetsAt ? new Date(b.resetsAt).toLocaleString("vi-VN") : "không rõ";
      console.log(`  ${g.name} · ${WINDOWS[b.window] ?? b.window}: đã dùng ${b.usedPercent}%, reset ${reset}`);
    }
  }
});
