#!/usr/bin/env node
/**
 * Validates ledger schema integrity and syncs .cto-memory/reports/ledger.json -> ledger-data.js.
 * Single-writer helper for Orchestrator / Project Manager.
 * Usage: node .cto-kit/scripts/sync-ledger.mjs [--repo <path>]
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ALLOWED_STATUSES = new Set(["BACKLOG", "TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"]);
const ALLOWED_TYPES = new Set(["audit", "epic", "story", "task", "bug", "review", "security", "e2e", "retrospective", "self-healing", "bar-raiser"]);

function detectRepoRoot(cwd) {
  try {
    return execFileSync("git", ["-C", cwd, "rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return cwd;
  }
}

const args = process.argv.slice(2);
const repoIdx = args.indexOf("--repo");
const repoRoot = repoIdx >= 0 && args[repoIdx + 1] ? path.resolve(args[repoIdx + 1]) : detectRepoRoot(process.cwd());

const ledgerPath = path.join(repoRoot, ".cto-memory/reports/ledger.json");
const dataJsPath = path.join(repoRoot, ".cto-memory/reports/ledger-data.js");

if (!fs.existsSync(ledgerPath)) {
  console.error(`Error: ${ledgerPath} not found.`);
  process.exit(1);
}

let parsed;
try {
  parsed = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
} catch (err) {
  console.error(`Error: invalid JSON in ${ledgerPath}: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

if (!Array.isArray(parsed.tickets) || !Array.isArray(parsed.gates)) {
  console.error("Error: ledger.json must contain top-level arrays 'tickets' and 'gates'.");
  process.exit(1);
}

const errors = [];
for (const t of parsed.tickets) {
  if (!t.id || typeof t.id !== "string") errors.push("Ticket missing string id");
  if (!ALLOWED_STATUSES.has(t.status)) errors.push(`${t.id}: invalid status "${t.status}"`);
  if (!ALLOWED_TYPES.has(t.type)) errors.push(`${t.id}: invalid type "${t.type}"`);
  if (t.points !== undefined && (typeof t.points !== "number" || !Number.isFinite(t.points) || t.points < 1)) {
    errors.push(`${t.id}: invalid points "${t.points}"`);
  }
}
if (errors.length) {
  console.error("Ledger schema errors:\n  - " + errors.join("\n  - "));
  process.exit(1);
}

fs.writeFileSync(dataJsPath, `window.__LEDGER_DATA__ = ${JSON.stringify(parsed)};\n`, "utf8");
console.log(`Synced ${dataJsPath} (${parsed.tickets.length} tickets, ${parsed.gates.length} gates).`);
