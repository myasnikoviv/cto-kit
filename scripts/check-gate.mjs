#!/usr/bin/env node
/**
 * Deterministic Stage-Gate & Governance Matrix Verifier for cto-kit.
 * Usage: node .cto-kit/scripts/check-gate.mjs <G-1|G-2|G-3|G-4|G-5> [--repo <path>]
 * Zero external dependencies (Node 20+ ESM). Exits 0 on PASS, 1 on BLOCKED.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const args = process.argv.slice(2);
const gateId = args[0];
const repoFlagIdx = args.indexOf("--repo");
const repoRoot = repoFlagIdx >= 0 && args[repoFlagIdx + 1]
  ? path.resolve(args[repoFlagIdx + 1])
  : process.cwd();

const VALID_GATES = ["G-1", "G-2", "G-3", "G-4", "G-5"];
if (!VALID_GATES.includes(gateId)) {
  console.error(`Usage: node check-gate.mjs <${VALID_GATES.join("|")}> [--repo <path>]`);
  process.exit(1);
}

const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });

const exists = (rel) => fs.existsSync(path.join(repoRoot, rel));
const readText = (rel) => {
  const full = path.join(repoRoot, rel);
  return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
};
const runGit = (cmd) => {
  try {
    return execSync(`git -C "${repoRoot}" ${cmd}`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
};

// Locate ledger (.cto-memory/reports/ledger.json preferred; fallback docs/ledger.json)
const ledgerRel = exists(".cto-memory/reports/ledger.json")
  ? ".cto-memory/reports/ledger.json"
  : exists("docs/ledger.json")
    ? "docs/ledger.json"
    : null;

check("Ledger exists", Boolean(ledgerRel), ledgerRel || "Missing .cto-memory/reports/ledger.json");

let ledger = null;
if (ledgerRel) {
  try {
    ledger = JSON.parse(readText(ledgerRel));
  } catch (err) {
    check("Ledger valid JSON", false, String(err));
  }
}

const tickets = Array.isArray(ledger?.tickets) ? ledger.tickets : [];
const gateTickets = tickets.filter((t) => t.gateId === gateId && t.status !== "BACKLOG");

// Universal Gate Ticket Enforcement (if tickets carry gateId)
if (ledger) {
  check(
    `${gateId} has atomic tickets in ledger`,
    gateTickets.length > 0,
    gateTickets.length > 0 ? `${gateTickets.length} ticket(s) assigned to ${gateId}` : `No tickets with gateId="${gateId}"`,
  );

  const notDone = gateTickets.filter((t) => t.status !== "DONE").map((t) => `${t.id}(${t.status})`);
  check(`All ${gateId} tickets DONE`, notDone.length === 0, notDone.length ? `Pending: ${notDone.join(", ")}` : "All DONE");

  const oversized = gateTickets.filter((t) => Number(t.points) > 2).map((t) => `${t.id}(${t.points}pt)`);
  check(`All ${gateId} tickets atomic (<= 2 pts)`, oversized.length === 0, oversized.length ? `Split required: ${oversized.join(", ")}` : "All <= 2 pts");

  const missingHandoffs = gateTickets.filter((t) => !Array.isArray(t.handoffs) || t.handoffs.length === 0).map((t) => t.id);
  check(`All ${gateId} tickets have handoffs[]`, missingHandoffs.length === 0, missingHandoffs.length ? `Missing: ${missingHandoffs.join(", ")}` : "Complete");

  const missingExecLog = gateTickets.filter((t) => !t.executionLog || typeof t.executionLog.durationMin !== "number").map((t) => t.id);
  check(`All ${gateId} tickets have executionLog`, missingExecLog.length === 0, missingExecLog.length ? `Missing: ${missingExecLog.join(", ")}` : "Complete");

  const missingArtifacts = [];
  for (const t of gateTickets) {
    for (const art of (t.expectedArtifacts || [])) {
      const p = typeof art === "string" ? art : art?.path;
      if (p && !p.startsWith("http") && !fs.existsSync(path.isAbsolute(p) ? p : path.join(repoRoot, p))) {
        missingArtifacts.push(`${t.id}:${p}`);
      }
    }
  }
  check(`All ${gateId} expectedArtifacts exist`, missingArtifacts.length === 0, missingArtifacts.length ? `Missing: ${missingArtifacts.join(", ")}` : "Verified on disk");
}

// Stage-specific deterministic governance checks
if (gateId === "G-1") {
  const atlFound = exists("src/architecture.test.ts") || exists("tests/test_architecture.py") || exists("test/architecture_test.dart");
  check("ATL fitness test exists", atlFound, atlFound ? "ATL file present" : "Missing architecture test");
  check("Shared project-context.md exists", exists(".cto-memory/shared/project-context.md"), ".cto-memory/shared/project-context.md");
}

if (gateId === "G-2") {
  const specLines = readText("docs/SPEC.md").split("\n").filter(Boolean).length;
  const archLines = readText("docs/ARCHITECTURE.md").split("\n").filter(Boolean).length;
  check("docs/SPEC.md concise (1..80 lines)", specLines > 0 && specLines <= 80, `${specLines} lines`);
  check("docs/ARCHITECTURE.md concise (1..80 lines)", archLines > 0 && archLines <= 80, `${archLines} lines`);
  const contracts = readText(".cto-memory/shared/contracts.md").toLowerCase();
  const matrixKeys = ["protocol", "dx", "sanitizer", "dead abstraction", "adapter"];
  const missingKeys = matrixKeys.filter((k) => !contracts.includes(k));
  check("Architecture Matrix sections in contracts.md", Boolean(contracts) && missingKeys.length === 0,
    !contracts ? "Missing .cto-memory/shared/contracts.md" : missingKeys.length ? `Missing topics: ${missingKeys.join(", ")}` : "All 5 matrix dimensions documented");
}

if (gateId === "G-3") {
  const diff = runGit("diff main -- src/architecture.test.ts tests/test_architecture.py");
  const addedAllowlist = diff.split("\n").filter((l) => l.startsWith("+") && /LEGACY_[A-Z_]*ALLOWLIST/.test(l) && !l.startsWith("+++"));
  const hasServerTs = exists("server") && fs.readdirSync(path.join(repoRoot, "server")).some((f) => f.endsWith(".ts"));
  if (hasServerTs && exists("tsconfig.json")) {
    const tsCfg = readText("tsconfig.json");
    check("tsconfig.json includes server/", tsCfg.includes('"server"'), tsCfg.includes('"server"') ? "Included" : "Add \"server\" to tsconfig.json");
  }
  const hasSqlite = readText("server/db.ts").includes("sqlite") || readText("package.json").includes("sqlite");
  if (hasSqlite) {
    const gi = readText(".gitignore");
    check(".gitignore excludes *.db*", gi.includes("*.db"), gi.includes("*.db") ? "Excluded" : "Add *.db* to .gitignore");
  }
  check("Anti-Cheat: no unauthorized LEGACY allowlist additions", addedAllowlist.length <= 4, `${addedAllowlist.length} allowlist diff line(s)`);
}

if (gateId === "G-4") {
  const e2eTicket = gateTickets.find((t) => t.type === "e2e");
  const e2eShots = (e2eTicket?.artifacts || []).filter((a) => /\.(png|jpg|jpeg|webp)$/i.test(typeof a === "string" ? a : a?.path || ""));
  check("Live E2E ticket with screenshot artifact", Boolean(e2eTicket) && e2eShots.length > 0,
    e2eShots.length ? `${e2eShots.length} screenshot(s)` : "Missing e2e ticket or screenshot artifact");

  const secTicket = gateTickets.find((t) => t.type === "security");
  const secPass = secTicket && String(secTicket.verdict || "").toUpperCase() === "PASS";
  check("Security Red-Team ticket PASS", Boolean(secPass), secTicket ? `verdict=${secTicket.verdict || "unset"}` : "Missing security ticket");

  const dirty = runGit("status --porcelain");
  check("Git working tree clean", dirty.length === 0, dirty.length ? "Uncommitted changes present" : "Clean");

  const docsDir = path.join(repoRoot, "docs");
  const leakedDashboards = fs.existsSync(docsDir)
    ? fs.readdirSync(docsDir).filter((f) => /^(cto-summary|ledger)/.test(f))
    : [];
  check("docs/ free of local dashboards (use .cto-memory/reports/)", leakedDashboards.length === 0,
    leakedDashboards.length ? `Move to .cto-memory/reports/: ${leakedDashboards.join(", ")}` : "Clean docs/");
}

if (gateId === "G-5") {
  const brTicket = gateTickets.find((t) => t.type === "bar-raiser");
  const verdict = String(brTicket?.verdict || "");
  const passed = brTicket && /^(Strong Hire|Hire)$/i.test(verdict) && (brTicket.blockers ?? 0) === 0 && (brTicket.majors ?? 0) === 0;
  check("Zero-Context Bar-Raiser verdict Hire/Strong Hire (0 Blocker/Major)", Boolean(passed),
    brTicket ? `verdict=${verdict || "unset"}, blockers=${brTicket.blockers ?? "?"}, majors=${brTicket.majors ?? "?"}` : "Missing bar-raiser ticket");
}

// Print report
const failed = checks.filter((c) => !c.ok);
console.log(`\n=== CTO-KIT GOVERNANCE GATE: ${gateId} (${failed.length === 0 ? "PASSED" : "BLOCKED"}) ===`);
for (const c of checks) {
  console.log(`  [${c.ok ? "PASS" : "FAIL"}] ${c.name} — ${c.detail}`);
}
console.log("");
process.exit(failed.length === 0 ? 0 : 1);
