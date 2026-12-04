#!/usr/bin/env node
/**
 * Validates basic ledger schema and syncs .cto-memory/reports/ledger.json -> ledger-data.js.
 * Single-writer helper for Orchestrator / Project Manager.
 * Usage: node .cto-kit/scripts/sync-ledger.mjs [--repo <path>]
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const repoIdx = args.indexOf("--repo");
const repoRoot = repoIdx >= 0 && args[repoIdx + 1] ? path.resolve(args[repoIdx + 1]) : process.cwd();

const ledgerPath = path.join(repoRoot, ".cto-memory/reports/ledger.json");
const dataJsPath = path.join(repoRoot, ".cto-memory/reports/ledger-data.js");

if (!fs.existsSync(ledgerPath)) {
  console.error(`Error: ${ledgerPath} not found.`);
  process.exit(1);
}

const parsed = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
if (!Array.isArray(parsed.tickets) || !Array.isArray(parsed.gates)) {
  console.error("Error: ledger.json must contain top-level arrays 'tickets' and 'gates'.");
  process.exit(1);
}

fs.writeFileSync(dataJsPath, `window.__LEDGER_DATA__ = ${JSON.stringify(parsed)};\n`, "utf8");
console.log(`Synced ${dataJsPath} (${parsed.tickets.length} tickets, ${parsed.gates.length} gates).`);
