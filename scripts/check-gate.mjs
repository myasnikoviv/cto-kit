#!/usr/bin/env node
/**
 * Deterministic, Stack-Agnostic Stage-Gate & Governance Matrix Verifier for cto-kit.
 * Usage: node .cto-kit/scripts/check-gate.mjs <G-1|G-2|G-3|G-4|G-5> [--repo <path>] [--track A|B] [--base <branch>]
 * Zero external dependencies (Node 20+ ESM). Exits 0 on PASS, 1 on BLOCKED.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const VALID_GATES = ["G-1", "G-2", "G-3", "G-4", "G-5"];
const IGNORE_DIRS = new Set([
  "node_modules", ".git", "dist", "build", "out", "target", "vendor",
  "venv", ".venv", "__pycache__", ".next", ".nuxt", ".dart_tool",
  "coverage", "htmlcov", "playwright-report", "test-results",
  ".cto-kit", ".cto-memory", ".storybook",
  ".svelte-kit", ".wrangler", ".vercel", ".expo", ".turbo", ".output",
]);
const DEFAULT_NON_APP_TS_ROOTS = new Set([
  "e2e", "scripts", "tools", "tests", "test", "__tests__", "mocks",
  "playwright", "cypress", "examples", "prisma", "supabase", "docs",
  "migrations", "drizzle", "infra", "fixtures", "config", "bench", "spec", "db", ".github",
]);
const CTO_KIT_INTERNAL_FILES = new Set([
  "cto-summary.html", "cto-summary-data.js", "cto-summary-data.ru.js",
  "ledger.json", "ledger-data.js", "ledger-viewer.html",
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
let baseOverride = null;

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--repo" && args[i + 1]) repoRoot = path.resolve(args[++i]);
  else if (args[i] === "--track" && args[i + 1]) trackOverride = args[++i].toUpperCase();
  else if (args[i] === "--base" && args[i + 1]) baseOverride = args[++i];
  else if (VALID_GATES.includes(args[i])) gateId = args[i];
}

if (!gateId) {
  console.error(`Usage: node check-gate.mjs <${VALID_GATES.join("|")}> [--repo <path>] [--track A|B] [--base <branch>]`);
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

function detectBaseBranch(profileBase) {
  if (baseOverride) return baseOverride;
  if (profileBase && typeof profileBase === "string") return profileBase;
  const sym = runGit(["symbolic-ref", "refs/remotes/origin/HEAD", "--short"]);
  if (sym.ok && sym.out) return sym.out;
  for (const cand of ["main", "master", "develop", "trunk"]) {
    if (runGit(["rev-parse", "--verify", cand]).ok) return cand;
  }
  return null;
}

function walkFiles(dir, maxDepth = 10, depth = 0, out = []) {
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
  // Remove trailing commas ONLY outside string literals
  let clean = "";
  inStr = false;
  esc = false;
  for (let i = 0; i < out.length; i++) {
    const c = out[i];
    if (inStr) {
      clean += c;
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; clean += c; continue; }
    if (c === ",") {
      let j = i + 1;
      while (j < out.length && /\s/.test(out[j])) j++;
      if (out[j] === "}" || out[j] === "]") continue;
    }
    clean += c;
  }
  return clean;
}

function loadTsConfig(relPath, visited = new Set()) {
  const norm = relPath.replace(/\\/g, "/");
  if (visited.has(norm) || !exists(norm)) return { include: [], exclude: [], references: [] };
  visited.add(norm);
  let cfg;
  try {
    cfg = JSON.parse(stripJsonc(readText(norm)));
  } catch {
    return { include: [], exclude: [], references: [] };
  }
  let include = Array.isArray(cfg.include) ? [...cfg.include] : [];
  let exclude = Array.isArray(cfg.exclude) ? [...cfg.exclude] : [];
  const references = Array.isArray(cfg.references) ? [...cfg.references] : [];
  if (typeof cfg.extends === "string" && cfg.extends.startsWith(".")) {
    const baseDir = path.dirname(norm);
    let extRel = path.posix.join(baseDir, cfg.extends);
    if (!extRel.endsWith(".json") && exists(`${extRel}.json`)) extRel += ".json";
    const parent = loadTsConfig(extRel, visited);
    if (include.length === 0) include = parent.include;
    if (exclude.length === 0) exclude = parent.exclude;
  }
  return { include, exclude, references };
}

function extractAllowlistEntries(text) {
  let inList = false;
  let inBlockComment = false;
  let depth = 0;
  const entries = new Set();
  for (const line of text.split("\n")) {
    let inQ = null;
    let esc = false;
    let codeOnly = "";
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      const next = line[i + 1];
      if (inBlockComment) {
        if (ch === "*" && next === "/") { inBlockComment = false; i++; }
        continue;
      }
      if (inQ) {
        codeOnly += ch;
        if (esc) { esc = false; continue; }
        if (ch === "\\") { esc = true; continue; }
        if (ch === inQ) inQ = null;
        continue;
      }
      if (ch === "/" && next === "*") { inBlockComment = true; i++; continue; }
      if (ch === "/" && next === "/") break;
      if (ch === "#") break;
      if (ch === '"' || ch === "'" || ch === "`") inQ = ch;
      codeOnly += ch;
    }
    const trimmed = codeOnly.trim();
    if (/(?:^|\s)(?:LEGACY_[A-Z_]*ALLOWLIST|legacy_[a-z_]*allowlist|legacy[A-Za-z_]*Allowlist)\b/.test(trimmed) && /[=:]/.test(trimmed)) {
      inList = true;
      depth = 0;
    }
    if (!inList) continue;
    let q = null;
    let e = false;
    let lit = "";
    let sawBracket = false;
    for (let i = 0; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (q) {
        if (e) { lit += ch; e = false; continue; }
        if (ch === "\\") { e = true; continue; }
        if (ch === q) { if (lit) entries.add(lit); lit = ""; q = null; continue; }
        lit += ch;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") { q = ch; lit = ""; continue; }
      if (ch === "(" || ch === "[" || ch === "{") { depth++; sawBracket = true; }
      else if (ch === ")" || ch === "]" || ch === "}") { depth--; sawBracket = true; }
    }
    if (depth <= 0 && (/[)\]}]\s*;?\s*$/.test(trimmed) || (!sawBracket && /;\s*$/.test(trimmed)))) {
      inList = false;
    }
  }
  return entries;
}

function globToRegex(pattern) {
  const norm = pattern.replace(/\\/g, "/").replace(/^\.\//, "");
  let re = "^";
  for (let i = 0; i < norm.length; i++) {
    const c = norm[i];
    if (c === "*" && norm[i + 1] === "*") {
      re += ".*";
      i++;
      if (norm[i + 1] === "/") i++;
    } else if (c === "*") {
      re += "[^/]*";
    } else if (c === "?") {
      re += "[^/]";
    } else if (/[.+^${}()|[\]\\]/.test(c)) {
      re += "\\" + c;
    } else {
      re += c;
    }
  }
  return new RegExp(re + "$", "i");
}

function checkCleanGitAndDocs() {
  const st = runGit(["status", "--porcelain"]);
  check("Git working tree clean", st.ok && st.out.length === 0, !st.ok ? `git error: ${st.out}` : st.out.length ? "Uncommitted changes present" : "Clean");

  const docsDir = path.join(repoRoot, "docs");
  const leakedInternal = fs.existsSync(docsDir)
    ? fs.readdirSync(docsDir).filter((f) => CTO_KIT_INTERNAL_FILES.has(f.toLowerCase()))
    : [];
  check("docs/ free of cto-kit internal dashboards/ledgers", leakedInternal.length === 0,
    leakedInternal.length ? `Move to .cto-memory/reports/: ${leakedInternal.join(", ")}` : "Clean docs/");
}

function checkFeatureBranch(baseBranch) {
  const baseShort = baseBranch ? baseBranch.replace(/^origin\//, "") : null;
  const curBranch = runGit(["rev-parse", "--abbrev-ref", "HEAD"]);
  const valid = curBranch.ok && curBranch.out !== "HEAD" && curBranch.out !== baseBranch && curBranch.out !== baseShort && curBranch.out !== "main" && curBranch.out !== "master";
  check("Working on a feature branch (not base or detached HEAD)", valid, curBranch.ok ? `branch=${curBranch.out}` : "unknown");
}

const repoFiles = walkFiles(repoRoot, 10);

function artifactExistsNonEmpty(p) {
  if (p.includes("*")) {
    const re = globToRegex(p);
    // Check both normal repo files and .cto-memory/reports files
    const candidates = p.startsWith(".cto-memory")
      ? walkFiles(path.join(repoRoot, ".cto-memory"), 6).map((f) => f)
      : repoFiles;
    return candidates.some((f) => {
      if (!re.test(f)) return false;
      const full = path.join(repoRoot, f);
      return fs.existsSync(full) && fs.statSync(full).isFile() && fs.statSync(full).size > 0;
    });
  }
  const full = path.isAbsolute(p) ? p : path.join(repoRoot, p);
  return fs.existsSync(full) && fs.statSync(full).isFile() && fs.statSync(full).size > 0;
}

// Canonical ledger (.cto-memory/reports/ledger.json)
const ledgerRel = ".cto-memory/reports/ledger.json";
if (!exists(ledgerRel)) {
  console.error(`\n=== CTO-KIT GOVERNANCE GATE: ${gateId} (BLOCKED) ===\n  [FAIL] Canonical ledger exists — Missing ${ledgerRel}\n`);
  process.exit(1);
}

let ledger = null;
try {
  ledger = JSON.parse(readText(ledgerRel));
  check("Canonical ledger valid JSON", true, ledgerRel);
} catch (err) {
  console.error(`\n=== CTO-KIT GOVERNANCE GATE: ${gateId} (BLOCKED) ===\n  [FAIL] Ledger valid JSON — ${String(err)}\n`);
  process.exit(1);
}

const profile = ledger?.projectProfile || {};
const track = trackOverride || String(profile.track || "B").toUpperCase();
const baseBranch = detectBaseBranch(profile.baseBranch);

if (track === "A" && (gateId === "G-2" || gateId === "G-5")) {
  console.log(`\n=== CTO-KIT GOVERNANCE GATE: ${gateId} [Track A] (SKIPPED) ===\n  [PASS] ${gateId} is intentionally skipped on Track A.\n`);
  process.exit(0);
}

const findAtlFiles = () => {
  const configured = Array.isArray(profile.atlPaths) ? profile.atlPaths : (profile.atlPath ? [profile.atlPath] : []);
  const matched = new Set();
  for (const p of configured) {
    if (p && exists(p)) matched.add(p.replace(/\\/g, "/"));
  }
  // Token-bounded matching prevents false positives like search.test.ts, archive.test.ts, atlas_test.rs
  for (const f of repoFiles) {
    const base = path.basename(f);
    const isTestFile = /^test_|_test\.|\.(?:unit\.)?(?:test|spec)\.|Test\.(?:java|kt|cs|go)$/i.test(base) ||
      /(?:^|\/)tests\/[^/]+\.rs$/i.test(f);
    const isAtlTopic = /(?:^|[-_.])(?:architecture|arch|atl|boundaries|layers|solid[-_]?dry|security[-_]?ai)(?:[-_.]|$)/i.test(base);
    if (isTestFile && isAtlTopic) matched.add(f);
  }
  return [...matched];
};

const isFlutterMobile = exists("pubspec.yaml") && !exists("web/index.html") && profile.hasWebUi !== true;
const hasWebUi = typeof profile.hasWebUi === "boolean"
  ? profile.hasWebUi
  : !isFlutterMobile && (
    repoFiles.some((f) => /(?:^|\/)(?:vite|next|nuxt|svelte|astro|remix|webpack)\.config\./i.test(f)) ||
    repoFiles.some((f) => /(?:^|\/)(?:index\.html|angular\.json)$/i.test(f) && !f.startsWith("docs/") && !f.startsWith("examples/"))
  );

const specNoOutOfScope = readText("docs/SPEC.md").split(/^#{2,3}\s*\d*\.?\s*Out of Scope/im)[0] || "";
const hasAiPipeline = typeof profile.hasAiPipeline === "boolean"
  ? profile.hasAiPipeline
  : /\b(?:llm|openai|anthropic|gemini\s+api|system\s+prompt|prompt\s+injection|guardrail|ai\s+agent|embedding|rag\b|model\s+router|ai\s+sdk)\b/i.test(specNoOutOfScope);

const tickets = Array.isArray(ledger?.tickets) ? ledger.tickets : [];
const gatesArr = Array.isArray(ledger?.gates) ? ledger.gates : [];
const gateIndex = VALID_GATES.indexOf(gateId);

if (gateIndex > 0) {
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

const missingHandoffs = gateTickets.filter((t) => {
  if (!Array.isArray(t.handoffs) || t.handoffs.length === 0) return true;
  return !t.handoffs.every((h) => h && typeof h === "object" && typeof h.from === "string" && h.from.trim() && typeof h.to === "string" && h.to.trim() && typeof h.status === "string" && h.status.trim());
}).map((t) => t.id);
check(`All ${gateId} tickets have valid handoffs[]`, missingHandoffs.length === 0, missingHandoffs.length ? `Missing/malformed: ${missingHandoffs.join(", ")}` : "Complete");

const missingExecLog = gateTickets
  .filter((t) => !t.executionLog || typeof t.executionLog.durationMin !== "number" || !Number.isFinite(t.executionLog.durationMin) || t.executionLog.durationMin < 0)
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
    if (!produced.has(p) && !p.includes("*")) missingArtifacts.push(`${t.id}:not-in-artifacts(${p})`);
    if (!artifactExistsNonEmpty(p)) missingArtifacts.push(`${t.id}:missing-or-empty(${p})`);
  }
}
check(`All ${gateId} expectedArtifacts non-empty & recorded`, missingArtifacts.length === 0, missingArtifacts.length ? missingArtifacts.join(", ") : "All verified on disk");

const expectedDataJs = `window.__LEDGER_DATA__ = ${JSON.stringify(ledger)};`;
const actualDataJs = readText(".cto-memory/reports/ledger-data.js").trim();
check(
  "Companion ledger-data.js exact sync (run sync-ledger.mjs)",
  actualDataJs === expectedDataJs,
  actualDataJs === expectedDataJs ? "Exact match" : "Stale/missing — run: node .cto-kit/scripts/sync-ledger.mjs",
);

// Stage-specific deterministic governance checks
if (gateId === "G-1") {
  checkFeatureBranch(baseBranch);
  if (track === "B") {
    const atlFiles = findAtlFiles();
    check("ATL fitness test exists", atlFiles.length > 0, atlFiles.length ? atlFiles.join(", ") : "Missing architecture/boundaries test file");
    if (atlFiles.length > 0) {
      const uncommitted = atlFiles.filter((f) => !runGit(["ls-files", "--error-unmatch", f]).ok);
      check("G-1 ATL baseline committed to git", uncommitted.length === 0, uncommitted.length ? `Commit ATL baseline: ${uncommitted.join(", ")}` : "Tracked in git");
    }
  }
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
  const aiMatrixOk = !hasAiPipeline || (
    /sanitiz|guardrail|pii|injection/i.test(contracts) &&
    /fail-?mode|timeout|fallback|retry|budget/i.test(contracts)
  );
  check(
    `Frozen contracts in .cto-memory/shared/contracts.md (${hasAiPipeline ? "AI+System" : "System"})`,
    contracts.length >= 120 && hasHeadings && aiMatrixOk,
    !contracts ? "Missing .cto-memory/shared/contracts.md" : `len=${contracts.length}, headings=${hasHeadings}, aiSafety=${aiMatrixOk}`,
  );
}

if (gateId === "G-3") {
  checkFeatureBranch(baseBranch);

  // Check disjoint ownedFiles within parallel batches
  const batchGroups = new Map();
  for (const t of gateTickets) {
    if (!t.parallelGroup || !Array.isArray(t.ownedFiles)) continue;
    if (!batchGroups.has(t.parallelGroup)) batchGroups.set(t.parallelGroup, new Map());
    const fileMap = batchGroups.get(t.parallelGroup);
    for (const f of t.ownedFiles) {
      const norm = String(f).replace(/\\/g, "/");
      if (!fileMap.has(norm)) fileMap.set(norm, []);
      fileMap.get(norm).push(t.id);
    }
  }
  const overlaps = [];
  for (const [group, fileMap] of batchGroups) {
    for (const [file, ids] of fileMap) {
      if (ids.length > 1) overlaps.push(`${group}:${file}(${ids.join(",")})`);
    }
  }
  check("Parallel batch ownedFiles disjoint", overlaps.length === 0, overlaps.length ? `Overlap: ${overlaps.join("; ")}` : "Disjoint");

  const atlFiles = findAtlFiles();
  if (atlFiles.length > 0) {
    if (!baseBranch) {
      check("Anti-Cheat: base branch resolvable for ATL diff", false, "Set projectProfile.baseBranch in ledger.json or pass --base <branch>");
    } else {
      const baselineEntries = new Set();
      const currentEntries = new Set();
      const uncheckedNewAtl = [];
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
        if (baselineContent === null) {
          uncheckedNewAtl.push(f);
        } else {
          for (const item of extractAllowlistEntries(baselineContent)) baselineEntries.add(item);
        }
        for (const item of extractAllowlistEntries(readText(f))) currentEntries.add(item);
      }
      let addedEntries = 0;
      for (const item of currentEntries) {
        if (!baselineEntries.has(item)) addedEntries++;
      }
      check(
        "Anti-Cheat: G-1 ATL baseline committed & zero new LEGACY_*_ALLOWLIST entries",
        uncheckedNewAtl.length === 0 && addedEntries === 0,
        uncheckedNewAtl.length ? `Commit G-1 ATL baseline first: ${uncheckedNewAtl.join(", ")}` : `${addedEntries} newly added allowlist entry(ies)`,
      );
    }
  }

  // Root tsconfig.json + extends + explicit references + exclude awareness
  if (exists("tsconfig.json")) {
    try {
      const nonAppRoots = new Set([...DEFAULT_NON_APP_TS_ROOTS, ...(Array.isArray(profile.ignoreTsRoots) ? profile.ignoreTsRoots : [])]);
      const rootCfg = loadTsConfig("tsconfig.json");
      const includes = [...rootCfg.include];
      const excludes = [...rootCfg.exclude];
      for (const ref of rootCfg.references) {
        const p = ref?.path;
        if (!p) continue;
        const target = p.endsWith(".json") ? p : `${p.replace(/\/$/, "")}/tsconfig.json`;
        const sub = loadTsConfig(target);
        includes.push(...sub.include);
        excludes.push(...sub.exclude);
      }
      const subTsConfigs = repoFiles
        .filter((f) => f !== "tsconfig.json" && /\/tsconfig(?:\.[^/]+)?\.json$/.test(f))
        .map((f) => path.dirname(f));
      const excludeRegexes = excludes.map((pat) => globToRegex(pat.endsWith("/") ? `${pat}**` : pat));
      const coversAll = includes.length === 0 || includes.some((p) => {
        const clean = p.replace(/^\.\//, "");
        return clean === "." || clean === "*" || clean.startsWith("**");
      });
      const incPrefixes = includes.map((p) => p.replace(/^\.\//, "").replace(/\/\*.*$/, "").replace(/\/$/, ""));
      const uncovered = new Set();
      for (const f of repoFiles) {
        if (!/\.(?:ts|tsx)$/.test(f) || !f.includes("/")) continue;
        const top = f.split("/")[0];
        if (nonAppRoots.has(top)) continue;
        if (subTsConfigs.some((sub) => f.startsWith(`${sub}/`))) continue;
        const isExcluded = excludeRegexes.some((re) => re.test(f));
        const isIncluded = coversAll || incPrefixes.some((p) => f === p || f.startsWith(`${p}/`));
        if (!isIncluded || isExcluded) uncovered.add(top);
      }
      check("tsconfig.json covers all app TS roots (no excluded/uncovered roots)", uncovered.size === 0, uncovered.size ? `Uncovered/excluded: ${[...uncovered].join(", ")}` : "Covered");
    } catch {}
  }

  const trackedDbFiles = runGit(["ls-files"]).out
    .split("\n")
    .filter((f) => /\.(?:db|sqlite|sqlite3|db-wal|db-shm)$/i.test(f) && !/fixture|mock|test/i.test(f));
  check("No production SQLite database files tracked in git", trackedDbFiles.length === 0, trackedDbFiles.length ? `Tracked DB files: ${trackedDbFiles.join(", ")}` : "Clean");
}

if (gateId === "G-4") {
  const openSelfHealing = tickets.filter((t) => t.type === "self-healing" && t.status !== "DONE").map((t) => `${t.id}(${t.status})`);
  check("Zero open self-healing tickets (including BACKLOG)", openSelfHealing.length === 0, openSelfHealing.length ? `Open: ${openSelfHealing.join(", ")}` : "All resolved");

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
    check("Security report exists on disk", artifactExistsNonEmpty(".cto-memory/reports/security-report.md"), ".cto-memory/reports/security-report.md");
  }

  const revTicket = gateTickets.filter((t) => t.type === "review").slice(-1)[0];
  const revClean = Boolean(revTicket) &&
    typeof revTicket.blockers === "number" && revTicket.blockers === 0 &&
    typeof revTicket.majors === "number" && revTicket.majors === 0;
  check("Independent Review DONE (explicit 0 Blocker/Major)", revClean,
    revTicket ? `${revTicket.id} (B:${revTicket.blockers}, M:${revTicket.majors})` : "Missing type=\"review\" ticket");
  check("Review report exists on disk", artifactExistsNonEmpty(".cto-memory/reports/review-report.md"), ".cto-memory/reports/review-report.md");

  const retroTicket = gateTickets.filter((t) => t.type === "retrospective").slice(-1)[0];
  check("Milestone Retrospective ticket DONE", Boolean(retroTicket), retroTicket ? `${retroTicket.id} DONE` : "Missing type=\"retrospective\" ticket");
  check("Retrospective report exists on disk", artifactExistsNonEmpty(".cto-memory/reports/retrospective.md"), ".cto-memory/reports/retrospective.md");

  checkCleanGitAndDocs();
}

if (gateId === "G-5") {
  const brTicket = gateTickets.filter((t) => t.type === "bar-raiser").slice(-1)[0];
  const verdict = String(brTicket?.verdict || "");
  const validCounts = typeof brTicket?.blockers === "number" && typeof brTicket?.majors === "number";
  const passed = Boolean(brTicket) && /^(?:APPROVE|PASS|GO|Strong Hire|Hire)$/i.test(verdict) && validCounts && brTicket.blockers === 0 && brTicket.majors === 0;
  check(
    "Zero-Context Bar-Raiser verdict APPROVE/PASS/GO (explicit 0 Blocker/Major)",
    passed,
    brTicket ? `${brTicket.id} verdict=${verdict || "unset"}, B:${brTicket.blockers}, M:${brTicket.majors}` : "Missing type=\"bar-raiser\" ticket",
  );
  const reportText = readText(".cto-memory/reports/bar-raiser-report.md");
  const reportFresh = reportText.length >= 50 && (!brTicket || reportText.includes(verdict) || reportText.includes(brTicket.id));
  check("Bar-Raiser report saved & matches latest verdict", reportFresh, reportFresh ? ".cto-memory/reports/bar-raiser-report.md" : "Missing, empty, or stale .cto-memory/reports/bar-raiser-report.md");
  checkCleanGitAndDocs();
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n=== CTO-KIT GOVERNANCE GATE: ${gateId} [Track ${track}] (${failed.length === 0 ? "PASSED" : "BLOCKED"}) ===`);
for (const c of checks) {
  console.log(`  [${c.ok ? "PASS" : "FAIL"}] ${c.name} — ${c.detail}`);
}
console.log("");
process.exit(failed.length === 0 ? 0 : 1);
