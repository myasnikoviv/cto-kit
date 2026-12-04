#!/usr/bin/env node
/**
 * Deterministic, Stack-Agnostic Stage-Gate & Governance Matrix Verifier for cto-kit.
 * Usage: node .cto-kit/scripts/check-gate.mjs <G-1|G-2|G-3|G-4|G-5> [--repo <path>] [--track A|B]
 * Zero external dependencies (Node 20+ ESM). Exits 0 on PASS, 1 on BLOCKED.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const VALID_GATES = ["G-1", "G-2", "G-3", "G-4", "G-5"];
const IGNORE_DIRS = new Set([
  "node_modules", ".git", "dist", "build", "out", "target", "vendor",
  "venv", ".venv", "__pycache__", ".next", ".nuxt", ".dart_tool",
  "coverage", ".cto-kit", ".cto-memory", ".storybook",
]);
const NON_APP_TS_ROOTS = new Set([
  "e2e", "scripts", "tools", "tests", "test", "__tests__", "mocks",
  "playwright", "cypress", "examples", "prisma", "supabase", "docs",
  "migrations", "drizzle", "infra", "fixtures",
]);

function detectRepoRoot(cwd) {
  try {
    return execFileSync("git", ["-C", cwd, "rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return cwd;
  }
}

const args = process.argv.slice(2);
let gateId = null;
let repoRoot = detectRepoRoot(process.cwd());
let trackOverride = null;

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--repo" && args[i + 1]) repoRoot = path.resolve(args[++i]);
  else if (args[i] === "--track" && args[i + 1]) trackOverride = args[++i].toUpperCase();
  else if (VALID_GATES.includes(args[i])) gateId = args[i];
}

if (!gateId) {
  console.error(`Usage: node check-gate.mjs <${VALID_GATES.join("|")}> [--repo <path>] [--track A|B]`);
  process.exit(1);
}

const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });

const exists = (rel) => fs.existsSync(path.join(repoRoot, rel));
const readText = (rel) => {
  const full = path.join(repoRoot, rel);
  return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
};

function runGit(gitArgs) {
  try {
    return {
      ok: true,
      out: execFileSync("git", ["-C", repoRoot, ...gitArgs], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(),
    };
  } catch (err) {
    return { ok: false, out: String(err?.stderr || err?.message || err) };
  }
}

function detectBaseBranch() {
  const sym = runGit(["symbolic-ref", "refs/remotes/origin/HEAD", "--short"]);
  if (sym.ok && sym.out) return sym.out;
  for (const cand of ["main", "master", "develop", "trunk"]) {
    if (runGit(["rev-parse", "--verify", cand]).ok) return cand;
  }
  return null;
}

function walkFiles(dir, maxDepth = 7, depth = 0, out = []) {
  if (depth > maxDepth || !fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, maxDepth, depth + 1, out);
    else out.push(path.relative(repoRoot, full).replace(/\\/g, "/"));
  }
  return out;
}

function stripJsonc(raw) {
  let out = "";
  let inStr = false;
  let esc = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    const next = raw[i + 1];
    if (inStr) {
      out += c;
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; out += c; continue; }
    if (c === "/" && next === "/") { while (i < raw.length && raw[i] !== "\n") i++; out += "\n"; continue; }
    if (c === "/" && next === "*") { i += 2; while (i < raw.length && !(raw[i] === "*" && raw[i + 1] === "/")) i++; i++; continue; }
    out += c;
  }
  return out.replace(/,\s*([}\]])/g, "$1");
}

function countAllowlistEntries(text) {
  const stripped = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"""[\s\S]*?"""/g, "");
  let inList = false;
  let depth = 0;
  let count = 0;
  for (const line of stripped.split("\n")) {
    const clean = line.replace(/\/\/.*$/, "").replace(/#.*$/, "");
    if (/(?:const|let|var)\s+(?:LEGACY_[A-Z_]*ALLOWLIST|legacy[A-Za-z_]*Allowlist)\b|^(?:LEGACY_[A-Z_]*ALLOWLIST)\b/.test(clean.trim())) {
      inList = true;
      depth = 0;
    }
    if (!inList) continue;
    for (const ch of clean) {
      if (ch === "(" || ch === "[" || ch === "{") depth++;
      else if (ch === ")" || ch === "]" || ch === "}") depth--;
    }
    const literals = clean.match(/["'`][^"'`]+["'`]/g);
    if (literals) count += literals.length;
    if (depth <= 0 && /[)\]}]\s*;?\s*$/.test(clean)) inList = false;
  }
  return count;
}

function checkCleanGitAndDocs() {
  const st = runGit(["status", "--porcelain"]);
  check("Git working tree clean", st.ok && st.out.length === 0, !st.ok ? `git error: ${st.out}` : st.out.length ? "Uncommitted changes present" : "Clean");

  const docsDir = path.join(repoRoot, "docs");
  const bannedDocs = fs.existsSync(docsDir)
    ? fs.readdirSync(docsDir).filter((f) => /^(?:cto-summary|ledger|tickets|context-map)/i.test(f))
    : [];
  check("docs/ clean (no local dashboards/ledgers)", bannedDocs.length === 0,
    bannedDocs.length ? `Move to .cto-memory/reports/: ${bannedDocs.join(", ")}` : "Clean docs/");
}

const repoFiles = walkFiles(repoRoot, 7);

// Canonical ledger (.cto-memory/reports/ledger.json)
const ledgerRel = ".cto-memory/reports/ledger.json";
const ledgerExists = exists(ledgerRel);
check("Canonical ledger exists", ledgerExists, ledgerExists ? ledgerRel : `Missing ${ledgerRel}`);

let ledger = null;
if (ledgerExists) {
  try {
    ledger = JSON.parse(readText(ledgerRel));
  } catch (err) {
    check("Ledger valid JSON", false, String(err));
  }
}

const profile = ledger?.projectProfile || {};
const track = trackOverride || String(profile.track || "B").toUpperCase();

const findAtlFiles = () => {
  const matched = new Set(
    repoFiles.filter((f) =>
      /(?:^|\/)(?:test_)?(?:architecture|boundaries|security_ai_atl)(?:_test|Test)?\.(?:unit\.)?(?:test|spec)?\.?(?:ts|tsx|js|mjs|cjs|mts|py|dart|go|rs|rb|java|kt)$/i.test(f),
    ),
  );
  if (profile.atlPath && exists(profile.atlPath)) matched.add(profile.atlPath);
  return [...matched];
};

const isFlutterMobile = exists("pubspec.yaml") && profile.hasWebUi !== true;
const hasWebUi = typeof profile.hasWebUi === "boolean"
  ? profile.hasWebUi
  : !isFlutterMobile && (
    exists("index.html") || exists("public/index.html") || exists("angular.json") ||
    repoFiles.some((f) => /^(?:vite|next|nuxt|svelte|astro|remix|webpack)\.config\./i.test(f))
  );

const specNoOutOfScope = readText("docs/SPEC.md").split(/##\s*\d*\.?\s*Out of Scope/i)[0] || "";
const hasAiPipeline = typeof profile.hasAiPipeline === "boolean"
  ? profile.hasAiPipeline
  : /\b(?:llm|system prompt|prompt injection|guardrail|ai agent|embedding|rag|model router)\b/i.test(specNoOutOfScope);

const tickets = Array.isArray(ledger?.tickets) ? ledger.tickets : [];
const gatesArr = Array.isArray(ledger?.gates) ? ledger.gates : [];
const gateIndex = VALID_GATES.indexOf(gateId);

// Strict sequential gate progression: SKIPPED allowed ONLY for Track A on G-2 / G-5
if (ledger && gateIndex > 0) {
  const prevGates = VALID_GATES.slice(0, gateIndex);
  const missingPrev = prevGates.filter((gid) => {
    const canSkip = track === "A" && (gid === "G-2" || gid === "G-5");
    if (canSkip) return false;
    return !gatesArr.some((g) => g.id === gid && g.status === "PASSED");
  });
  check(
    `Prior gates PASSED (${prevGates.join(", ")})`,
    missingPrev.length === 0,
    missingPrev.length ? `Must be PASSED in ledger.gates[]: ${missingPrev.join(", ")}` : `Track ${track} sequence OK`,
  );
}

const parentIds = new Set(tickets.map((t) => t.parentId).filter(Boolean));
const gateTickets = tickets.filter(
  (t) => t.gateId === gateId && t.status !== "BACKLOG" && t.type !== "epic" && !(t.type === "story" && parentIds.has(t.id)),
);

if (ledger) {
  check(
    `${gateId} has atomic tickets in ledger`,
    gateTickets.length > 0,
    gateTickets.length > 0 ? `${gateTickets.length} ticket(s) assigned to ${gateId}` : `No executable tickets with gateId="${gateId}"`,
  );

  const notDone = gateTickets.filter((t) => t.status !== "DONE").map((t) => `${t.id}(${t.status})`);
  check(`All ${gateId} tickets DONE`, notDone.length === 0, notDone.length ? `Pending: ${notDone.join(", ")}` : "All DONE");

  const badPoints = gateTickets
    .filter((t) => typeof t.points !== "number" || !Number.isFinite(t.points) || t.points < 1 || t.points > 2)
    .map((t) => `${t.id}(${t.points})`);
  check(`All ${gateId} tickets atomic (1–2 pts)`, badPoints.length === 0, badPoints.length ? `Invalid/oversized: ${badPoints.join(", ")}` : "All 1–2 pts");

  const missingHandoffs = gateTickets.filter((t) => !Array.isArray(t.handoffs) || t.handoffs.length === 0).map((t) => t.id);
  check(`All ${gateId} tickets have handoffs[]`, missingHandoffs.length === 0, missingHandoffs.length ? `Missing: ${missingHandoffs.join(", ")}` : "Complete");

  const missingExecLog = gateTickets
    .filter((t) => !t.executionLog || typeof t.executionLog.durationMin !== "number" || !Number.isFinite(t.executionLog.durationMin) || t.executionLog.durationMin <= 0)
    .map((t) => t.id);
  check(`All ${gateId} tickets have valid executionLog`, missingExecLog.length === 0, missingExecLog.length ? `Missing/invalid durationMin: ${missingExecLog.join(", ")}` : "Complete");

  const missingArtifacts = [];
  for (const t of gateTickets) {
    const expected = Array.isArray(t.expectedArtifacts) ? t.expectedArtifacts : [];
    const produced = new Set((Array.isArray(t.artifacts) ? t.artifacts : []).map((a) => (typeof a === "string" ? a : a?.path)));
    if (expected.length === 0) {
      missingArtifacts.push(`${t.id}:(empty expectedArtifacts)`);
      continue;
    }
    for (const art of expected) {
      const p = typeof art === "string" ? art : art?.path;
      if (!p) continue;
      if (!produced.has(p)) missingArtifacts.push(`${t.id}:not-in-artifacts(${p})`);
      if (!fs.existsSync(path.isAbsolute(p) ? p : path.join(repoRoot, p))) {
        missingArtifacts.push(`${t.id}:missing-on-disk(${p})`);
      }
    }
  }
  check(`All ${gateId} expectedArtifacts verified & recorded`, missingArtifacts.length === 0, missingArtifacts.length ? missingArtifacts.join(", ") : "All verified on disk");

  const expectedDataJs = `window.__LEDGER_DATA__ = ${JSON.stringify(ledger)};`;
  const actualDataJs = readText(".cto-memory/reports/ledger-data.js").trim();
  check(
    "Companion ledger-data.js exact sync (run sync-ledger.mjs)",
    actualDataJs === expectedDataJs,
    actualDataJs === expectedDataJs ? "Exact match" : "Stale/missing — run: node .cto-kit/scripts/sync-ledger.mjs",
  );
}

// Stage-specific deterministic governance checks
if (gateId === "G-1") {
  const atlFiles = findAtlFiles();
  check("ATL fitness test exists", atlFiles.length > 0, atlFiles.length ? atlFiles.join(", ") : "Missing architecture/boundaries fitness test");
  check("Shared project-context.md exists", exists(".cto-memory/shared/project-context.md"), ".cto-memory/shared/project-context.md");
}

if (gateId === "G-2") {
  const specText = readText("docs/SPEC.md");
  const archText = readText("docs/ARCHITECTURE.md");
  const specLines = specText ? specText.split("\n").length : 0;
  const archLines = archText ? archText.split("\n").length : 0;
  const hasFr = /\bFR-1\b|requirements/i.test(specText);
  const hasAc = /\b(?:Given|When|Then|AC-1)\b/i.test(specText);
  check("docs/SPEC.md exists (>= 10 lines) with FR & AC", specLines >= 10 && hasFr && hasAc, `${specLines} lines, FR=${hasFr}, AC=${hasAc}`);
  check("docs/ARCHITECTURE.md exists (>= 10 lines)", archLines >= 10, `${archLines} lines`);

  const contracts = readText(".cto-memory/shared/contracts.md");
  const hasHeadings = (contracts.match(/^##\s+/gm) || []).length >= 3;
  const aiMatrixOk = !hasAiPipeline || /sanitiz|guardrail|fail-?mode|timeout/i.test(contracts);
  check(
    `Frozen contracts in .cto-memory/shared/contracts.md (${hasAiPipeline ? "AI+System" : "System"})`,
    contracts.length >= 120 && hasHeadings && aiMatrixOk,
    !contracts ? "Missing .cto-memory/shared/contracts.md" : `len=${contracts.length}, headings=${hasHeadings}, aiSafety=${aiMatrixOk}`,
  );
}

if (gateId === "G-3") {
  const baseBranch = detectBaseBranch();
  const curBranch = runGit(["rev-parse", "--abbrev-ref", "HEAD"]);
  check(
    "Working on a feature branch (not base branch)",
    curBranch.ok && curBranch.out !== baseBranch && curBranch.out !== "main" && curBranch.out !== "master",
    curBranch.ok ? `branch=${curBranch.out}` : "detached/unknown",
  );

  const atlFiles = findAtlFiles();
  if (baseBranch && atlFiles.length > 0) {
    let addedEntries = 0;
    for (const f of atlFiles) {
      let baselineContent = null;
      const baseBlob = runGit(["show", `${baseBranch}:${f}`]);
      if (baseBlob.ok) {
        baselineContent = baseBlob.out;
      } else {
        const firstCommit = runGit(["log", "--reverse", "--format=%H", `${baseBranch}..HEAD`, "--", f]);
        const sha = firstCommit.ok ? firstCommit.out.split("\n")[0] : "";
        if (sha) {
          const firstBlob = runGit(["show", `${sha}:${f}`]);
          if (firstBlob.ok) baselineContent = firstBlob.out;
        }
      }
      if (baselineContent !== null) {
        const before = countAllowlistEntries(baselineContent);
        const after = countAllowlistEntries(readText(f));
        if (after > before) addedEntries += after - before;
      }
    }
    check("Anti-Cheat: no new entries added to LEGACY_*_ALLOWLIST", addedEntries === 0, `${addedEntries} added allowlist entry(ies)`);
  }

  // TypeScript root check (skip when using extends/references; respect sub-package tsconfig.json files)
  if (exists("tsconfig.json")) {
    try {
      const tsJson = JSON.parse(stripJsonc(readText("tsconfig.json")));
      if (!tsJson.references && !tsJson.extends && Array.isArray(tsJson.include)) {
        const incPrefixes = tsJson.include.map((p) => p.replace(/^\.\//, "").replace(/\/\*.*$/, "").replace(/\/$/, ""));
        const subTsConfigs = repoFiles
          .filter((f) => f !== "tsconfig.json" && f.endsWith("/tsconfig.json"))
          .map((f) => f.slice(0, -"/tsconfig.json".length));
        const uncovered = new Set();
        for (const f of repoFiles) {
          if (!/\.(?:ts|tsx)$/.test(f) || !f.includes("/")) continue;
          const top = f.split("/")[0];
          if (NON_APP_TS_ROOTS.has(top)) continue;
          if (subTsConfigs.some((sub) => f.startsWith(`${sub}/`))) continue;
          const covered = incPrefixes.some((p) => f === p || f.startsWith(`${p}/`));
          if (!covered) uncovered.add(top);
        }
        check("tsconfig.json covers all app TS roots", uncovered.size === 0, uncovered.size ? `Uncovered: ${[...uncovered].join(", ")}` : "Covered");
      }
    } catch {
      // ignore exotic tsconfig syntax
    }
  }

  // SQLite check
  const usesSqlite = repoFiles.some((f) => /\.(?:ts|js|py|go|dart|rs)$/.test(f) && !/\.test\.|\.spec\.|_test\./.test(f) && /\b(?:node:sqlite|sqlite3|better-sqlite3|aiosqlite|sqflite|rusqlite|libsql)\b/i.test(readText(f)));
  if (usesSqlite) {
    const giLines = readText(".gitignore").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    const ignoresDb = giLines.some((l) => l.includes("*.db") || l.includes("*.sqlite"));
    check(".gitignore excludes SQLite *.db* files", ignoresDb, ignoresDb ? "Excluded" : "Add *.db* / *.sqlite* to .gitignore");
  }
}

if (gateId === "G-4") {
  if (track === "B") {
    if (hasWebUi) {
      const e2eTickets = gateTickets.filter((t) => t.type === "e2e");
      const validShots = [];
      for (const t of e2eTickets) {
        for (const a of (t.artifacts || [])) {
          const p = typeof a === "string" ? a : a?.path || "";
          const norm = p.replace(/\\/g, "/");
          const full = path.isAbsolute(p) ? p : path.join(repoRoot, p);
          if (
            /\.(png|jpg|jpeg|webp)$/i.test(norm) &&
            norm.includes(".cto-memory/reports/screenshots/") &&
            fs.existsSync(full) &&
            fs.statSync(full).size > 0
          ) {
            validShots.push(p);
          }
        }
      }
      check("Live E2E ticket with verified screenshot in .cto-memory/reports/screenshots/", e2eTickets.length > 0 && validShots.length > 0,
        validShots.length ? `${validShots.length} verified screenshot(s)` : "Missing e2e ticket or non-empty screenshot in .cto-memory/reports/screenshots/");
    } else {
      const e2eTicket = gateTickets.filter((t) => t.type === "e2e").slice(-1)[0];
      check("Live E2E acceptance ticket (non-UI mode)", Boolean(e2eTicket), e2eTicket ? `${e2eTicket.id} DONE` : "Missing type=\"e2e\" ticket");
    }

    const secTicket = gateTickets.filter((t) => t.type === "security").slice(-1)[0];
    const secPass = Boolean(secTicket) &&
      String(secTicket.verdict || "").toUpperCase() === "PASS" &&
      typeof secTicket.blockers === "number" && secTicket.blockers === 0 &&
      typeof secTicket.majors === "number" && secTicket.majors === 0;
    check("Security Red-Team PASS (explicit 0 Blocker/Major)", secPass,
      secTicket ? `${secTicket.id} verdict=${secTicket.verdict}, B:${secTicket.blockers}, M:${secTicket.majors}` : "Missing type=\"security\" ticket");
  }

  const revTicket = gateTickets.filter((t) => t.type === "review").slice(-1)[0];
  const revClean = Boolean(revTicket) &&
    typeof revTicket.blockers === "number" && revTicket.blockers === 0 &&
    typeof revTicket.majors === "number" && revTicket.majors === 0;
  check("Cross-Model Independent Review DONE (explicit 0 Blocker/Major)", revClean,
    revTicket ? `${revTicket.id} (B:${revTicket.blockers}, M:${revTicket.majors})` : "Missing type=\"review\" ticket");

  const retroTicket = gateTickets.filter((t) => t.type === "retrospective").slice(-1)[0];
  check("Milestone Retrospective ticket DONE", Boolean(retroTicket), retroTicket ? `${retroTicket.id} DONE` : "Missing type=\"retrospective\" ticket");

  checkCleanGitAndDocs();
}

if (gateId === "G-5") {
  const brTicket = gateTickets.filter((t) => t.type === "bar-raiser").slice(-1)[0];
  const verdict = String(brTicket?.verdict || "");
  const validCounts = typeof brTicket?.blockers === "number" && typeof brTicket?.majors === "number";
  const passed = Boolean(brTicket) && /^(?:Strong Hire|Hire)$/i.test(verdict) && validCounts && brTicket.blockers === 0 && brTicket.majors === 0;
  check(
    "Zero-Context Bar-Raiser verdict Hire/Strong Hire (explicit 0 Blocker/Major)",
    passed,
    brTicket ? `${brTicket.id} verdict=${verdict || "unset"}, B:${brTicket.blockers}, M:${brTicket.majors}` : "Missing type=\"bar-raiser\" ticket",
  );
  const reportPath = path.join(repoRoot, ".cto-memory/reports/bar-raiser-report.md");
  const reportOk = fs.existsSync(reportPath) && fs.statSync(reportPath).size >= 50;
  check("Bar-Raiser report saved on disk", reportOk, reportOk ? ".cto-memory/reports/bar-raiser-report.md" : "Missing or empty .cto-memory/reports/bar-raiser-report.md");
  checkCleanGitAndDocs();
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n=== CTO-KIT GOVERNANCE GATE: ${gateId} [Track ${track}] (${failed.length === 0 ? "PASSED" : "BLOCKED"}) ===`);
for (const c of checks) {
  console.log(`  [${c.ok ? "PASS" : "FAIL"}] ${c.name} — ${c.detail}`);
}
console.log("");
process.exit(failed.length === 0 ? 0 : 1);
