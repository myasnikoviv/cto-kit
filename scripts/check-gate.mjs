#!/usr/bin/env node
/**
 * Deterministic, Stack-Agnostic Stage-Gate & Governance Matrix Verifier for cto-kit.
 * Usage: node .cto-kit/scripts/check-gate.mjs <G-1|G-2|G-3|G-4|G-5> [--repo <path>] [--track A|B]
 * Zero external dependencies (Node 20+ ESM). Exits 0 on PASS, 1 on BLOCKED.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const VALID_GATES = ["G-1", "G-2", "G-3", "G-4", "G-5"];
const IGNORE_DIRS = new Set([
  "node_modules", ".git", "dist", "build", "out", "target", "vendor",
  "venv", ".venv", "__pycache__", ".next", ".nuxt", ".dart_tool",
  "coverage", ".cto-kit", ".cto-memory",
]);

const args = process.argv.slice(2);
let gateId = null;
let repoRoot = process.cwd();
let trackOverride = null;

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--repo" && args[i + 1]) {
    repoRoot = path.resolve(args[++i]);
  } else if (args[i] === "--track" && args[i + 1]) {
    trackOverride = args[++i].toUpperCase();
  } else if (VALID_GATES.includes(args[i])) {
    gateId = args[i];
  }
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

function runGit(cmd) {
  try {
    return {
      ok: true,
      out: execSync(`git -C "${repoRoot}" ${cmd}`, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(),
    };
  } catch (err) {
    return { ok: false, out: String(err?.stderr || err?.message || err) };
  }
}

function detectBaseBranch() {
  const sym = runGit("symbolic-ref refs/remotes/origin/HEAD --short");
  if (sym.ok && sym.out) return sym.out;
  for (const cand of ["main", "master", "develop", "trunk"]) {
    if (runGit(`rev-parse --verify ${cand}`).ok) return cand;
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
  if (profile.atlPath && exists(profile.atlPath)) return [profile.atlPath];
  return repoFiles.filter((f) =>
    /(?:^|\/)(?:test_)?(?:architecture|boundaries)(?:_test|Test)?\.(?:test|spec)?\.?(?:ts|tsx|js|mjs|cjs|mts|py|dart|go|rs|rb|java|kt)$/i.test(f),
  );
};

const hasWebUi = typeof profile.hasWebUi === "boolean"
  ? profile.hasWebUi
  : exists("index.html") || exists("public/index.html") || exists("web/index.html") || exists("angular.json") ||
    repoFiles.some((f) => /(?:^|\/)(?:vite|next|nuxt|svelte|astro)\.config\./i.test(f));

const hasAiPipeline = typeof profile.hasAiPipeline === "boolean"
  ? profile.hasAiPipeline
  : /\b(?:llm|system prompt|prompt injection|guardrail|ai agent|embedding|rag|model router)\b/i.test(readText("docs/SPEC.md"));

const tickets = Array.isArray(ledger?.tickets) ? ledger.tickets : [];
const gatesArr = Array.isArray(ledger?.gates) ? ledger.gates : [];
const gateIndex = VALID_GATES.indexOf(gateId);

// Enforce sequential gate progression (allowing status="SKIPPED" for Track A on G-2/G-5)
if (ledger && gateIndex > 0) {
  const prevGates = VALID_GATES.slice(0, gateIndex);
  const missingPrev = prevGates.filter((gid) => {
    if (track === "A" && gid === "G-2") return false;
    return !gatesArr.some((g) => g.id === gid && (g.status === "PASSED" || g.status === "SKIPPED"));
  });
  check(
    `Prior gates satisfied (${prevGates.join(", ")})`,
    missingPrev.length === 0,
    missingPrev.length ? `Not PASSED/SKIPPED in ledger.gates[]: ${missingPrev.join(", ")}` : `Track ${track} sequence OK`,
  );
}

const gateTickets = tickets.filter((t) => t.gateId === gateId && t.status !== "BACKLOG");

if (ledger) {
  check(
    `${gateId} has atomic tickets in ledger`,
    gateTickets.length > 0,
    gateTickets.length > 0 ? `${gateTickets.length} ticket(s) assigned to ${gateId}` : `No tickets with gateId="${gateId}"`,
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
      if (!p.startsWith("http") && !fs.existsSync(path.isAbsolute(p) ? p : path.join(repoRoot, p))) {
        missingArtifacts.push(`${t.id}:missing-on-disk(${p})`);
      }
    }
  }
  check(`All ${gateId} expectedArtifacts verified & recorded`, missingArtifacts.length === 0, missingArtifacts.length ? missingArtifacts.join(", ") : "All verified on disk");

  const dataJs = readText(".cto-memory/reports/ledger-data.js");
  check(
    "Companion ledger-data.js synced (run sync-ledger.mjs)",
    dataJs.startsWith("window.__LEDGER_DATA__ =") && dataJs.length > 30,
    dataJs.length > 30 ? "Synced" : "Run: node .cto-kit/scripts/sync-ledger.mjs",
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
  const specHasAc = /\b(?:Given|When|Then|AC-1|FR-1)\b/i.test(specText);
  check("docs/SPEC.md concise (10..150 lines) with FR/AC", specLines >= 10 && specLines <= 150 && specHasAc, `${specLines} lines, FR/AC=${specHasAc}`);
  check("docs/ARCHITECTURE.md exists (>= 10 lines)", archLines >= 10, `${archLines} lines`);

  const contracts = readText(".cto-memory/shared/contracts.md");
  const hasHeadings = (contracts.match(/^##\s+/gm) || []).length >= 3;
  check(
    "Frozen contracts & Architecture Matrix in .cto-memory/shared/contracts.md",
    contracts.length >= 120 && hasHeadings,
    !contracts ? "Missing .cto-memory/shared/contracts.md" : `${contracts.length} chars, headings=${hasHeadings}`,
  );
}

if (gateId === "G-3") {
  const baseBranch = detectBaseBranch();
  const atlFiles = findAtlFiles();
  if (baseBranch && atlFiles.length > 0) {
    const existingAtl = atlFiles.filter((f) => runGit(`cat-file -e ${baseBranch}:${f}`).ok);
    if (existingAtl.length > 0) {
      const diffRes = runGit(`diff -U10 ${baseBranch} -- ${existingAtl.map((f) => `"${f}"`).join(" ")}`);
      let inAllowlist = false;
      let bracketDepth = 0;
      let addedEntries = 0;
      for (const line of (diffRes.ok ? diffRes.out : "").split("\n")) {
        if (line.startsWith("@@")) { inAllowlist = false; bracketDepth = 0; continue; }
        if (/LEGACY_[A-Z_]*ALLOWLIST/.test(line)) {
          inAllowlist = true;
          bracketDepth = 0;
        }
        if (inAllowlist) {
          const code = line.replace(/^[+ -]/, "");
          for (const ch of code) {
            if (ch === "(" || ch === "[" || ch === "{") bracketDepth++;
            else if (ch === ")" || ch === "]" || ch === "}") bracketDepth--;
          }
          if (line.startsWith("+") && !line.startsWith("+++") && !/LEGACY_[A-Z_]*ALLOWLIST/.test(line) && /["'`][^"'`]+["'`]/.test(line)) {
            addedEntries++;
          }
          if (bracketDepth <= 0 && /[)\]}]\s*;?\s*$/.test(code)) {
            inAllowlist = false;
          }
        }
      }
      check("Anti-Cheat: no new entries added to existing LEGACY_*_ALLOWLIST", addedEntries === 0, `${addedEntries} added allowlist entry line(s)`);
    }
  }

  // TypeScript check: skip if using project references; otherwise verify top-level TS roots
  if (exists("tsconfig.json")) {
    const rawTs = readText("tsconfig.json");
    const hasReferences = /"references"\s*:/.test(rawTs);
    if (!hasReferences) {
      const incMatch = rawTs.match(/"include"\s*:\s*\[([^\]]*)\]/);
      if (incMatch) {
        const includedRoots = new Set(
          (incMatch[1].match(/"([^"]+)"/g) || []).map((s) => s.replace(/"/g, "").split("/")[0]),
        );
        const tsRoots = [...new Set(
          repoFiles
            .filter((f) => /\.(?:ts|tsx)$/.test(f) && f.includes("/"))
            .map((f) => f.split("/")[0])
            .filter((r) => !["e2e", "scripts", "tools"].includes(r)),
        )];
        const missingRoots = tsRoots.filter((r) => !includedRoots.has(r));
        check("tsconfig.json covers all TS code roots", missingRoots.length === 0, missingRoots.length ? `Uncovered TS roots: ${missingRoots.join(", ")}` : "All TS roots covered");
      }
    }
  }

  // SQLite check: if any source file imports sqlite, ensure .gitignore ignores *.db*
  const usesSqlite = repoFiles.some((f) => /\.(?:ts|js|py|go|dart)$/.test(f) && /node:sqlite|sqlite3|better-sqlite3/i.test(readText(f)));
  if (usesSqlite) {
    const giLines = readText(".gitignore").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    const ignoresDb = giLines.some((l) => l.includes("*.db") || l.includes("*.sqlite"));
    check(".gitignore excludes SQLite *.db* files", ignoresDb, ignoresDb ? "Excluded" : "Add *.db* / *.sqlite* to .gitignore");
  }
}

if (gateId === "G-4") {
  if (hasWebUi) {
    const e2eTickets = gateTickets.filter((t) => t.type === "e2e");
    const validShots = [];
    for (const t of e2eTickets) {
      for (const a of (t.artifacts || [])) {
        const p = typeof a === "string" ? a : a?.path || "";
        if (/\.(png|jpg|jpeg|webp)$/i.test(p) && fs.existsSync(path.isAbsolute(p) ? p : path.join(repoRoot, p))) {
          validShots.push(p);
        }
      }
    }
    check("Live E2E ticket with verified screenshot on disk", e2eTickets.length > 0 && validShots.length > 0,
      validShots.length ? `${validShots.length} verified screenshot(s)` : "Missing e2e ticket or verified screenshot in .cto-memory/reports/screenshots/");
  } else {
    const e2eTicket = gateTickets.find((t) => t.type === "e2e");
    check("Live E2E acceptance ticket (non-UI mode)", Boolean(e2eTicket), e2eTicket ? `${e2eTicket.id} DONE` : "Missing type=\"e2e\" ticket");
  }

  const secTicket = gateTickets.find((t) => t.type === "security");
  const secPass = secTicket && String(secTicket.verdict || "").toUpperCase() === "PASS";
  check("Security Red-Team ticket PASS", Boolean(secPass), secTicket ? `${secTicket.id} verdict=${secTicket.verdict || "unset"}` : "Missing type=\"security\" ticket");

  const revTicket = gateTickets.find((t) => t.type === "review");
  const revClean = Boolean(revTicket) && (revTicket.blockers === undefined || revTicket.blockers === 0) && (revTicket.majors === undefined || revTicket.majors === 0);
  check("Cross-Model Independent Review DONE (0 Blocker/Major)", revClean, revTicket ? `${revTicket.id} (B:${revTicket.blockers ?? 0} M:${revTicket.majors ?? 0})` : "Missing type=\"review\" ticket");

  const retroTicket = gateTickets.find((t) => t.type === "retrospective");
  check("Milestone Retrospective ticket DONE", Boolean(retroTicket), retroTicket ? `${retroTicket.id} DONE` : "Missing type=\"retrospective\" ticket");

  const st = runGit("status --porcelain");
  check("Git working tree clean", st.ok && st.out.length === 0, !st.ok ? `git error: ${st.out}` : st.out.length ? "Uncommitted changes present" : "Clean");

  const docsDir = path.join(repoRoot, "docs");
  const bannedDocs = fs.existsSync(docsDir)
    ? fs.readdirSync(docsDir).filter((f) => /^(?:cto-summary|ledger|tickets|context-map)/i.test(f))
    : [];
  check("docs/ clean (no local dashboards/ledgers)", bannedDocs.length === 0,
    bannedDocs.length ? `Move to .cto-memory/reports/: ${bannedDocs.join(", ")}` : "Clean docs/");
}

if (gateId === "G-5") {
  const brTicket = gateTickets.find((t) => t.type === "bar-raiser");
  const verdict = String(brTicket?.verdict || "");
  const validCounts = typeof brTicket?.blockers === "number" && typeof brTicket?.majors === "number";
  const passed = Boolean(brTicket) && /^(?:Strong Hire|Hire)$/i.test(verdict) && validCounts && brTicket.blockers === 0 && brTicket.majors === 0;
  check(
    "Zero-Context Bar-Raiser verdict Hire/Strong Hire (explicit 0 Blocker/Major)",
    passed,
    brTicket ? `verdict=${verdict || "unset"}, blockers=${brTicket.blockers}, majors=${brTicket.majors}` : "Missing type=\"bar-raiser\" ticket",
  );
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n=== CTO-KIT GOVERNANCE GATE: ${gateId} (${failed.length === 0 ? "PASSED" : "BLOCKED"}) ===`);
for (const c of checks) {
  console.log(`  [${c.ok ? "PASS" : "FAIL"}] ${c.name} — ${c.detail}`);
}
console.log("");
process.exit(failed.length === 0 ? 0 : 1);
