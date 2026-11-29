// Weekly backup: exports every table to JSON (and CSV for the main logs) into ./backup-out.
// Run by .github/workflows/backup.yml, which commits the files to the `backups` branch.
// Also keeps the Supabase free-tier project from pausing for inactivity.
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, writeFileSync } from "node:fs";

const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

const TABLES = [
  "food_entries",
  "usuals",
  "quick_log_options",
  "quick_logs",
  "targets",
  "settings",
  "activities",
  "hobbies",
  "hobby_logs",
  "daily_health",
];

function toCsv(rows) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const esc = (v) => {
    const s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

mkdirSync("backup-out", { recursive: true });
for (const t of TABLES) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(t).select("*").range(from, from + 999);
    if (error && error.code === "42P01") break; // table not created yet
    if (error) throw new Error(`${t}: ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) break;
  }
  writeFileSync(`backup-out/${t}.json`, JSON.stringify(rows, null, 2));
  if (["food_entries", "quick_logs", "activities", "hobby_logs"].includes(t)) writeFileSync(`backup-out/${t}.csv`, toCsv(rows));
  console.log(`${t}: ${rows.length} rows`);
}
writeFileSync("backup-out/backed-up-at.txt", new Date().toISOString() + "\n");
