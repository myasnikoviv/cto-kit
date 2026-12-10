#!/usr/bin/env node
/**
 * Deterministic, Stack-Agnostic Stage-Gate & Governance Matrix Verifier for cto-kit.
 * Usage: node .cto-kit/scripts/check-gate.mjs <G-1|G-2|G-3|G-4|G-5> [--repo <path>] [--track A|B] [--base <branch>] [--allow-detached]
 * Zero external dependencies (Node 20+ ESM). Exits 0 on PASS, 1 on BLOCKED.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { hasOrderedSubsequence, isAllowedTypeForGate, mandatoryFloorFor } from "./chain-policy.mjs";
import { loadAndValidateIntakeBrief } from "./intake-brief.mjs";
import { loadAndValidateTechDecisionBrief } from "./tech-decision-brief.mjs";
import { loadJsonFileSafe, validateE2eEvidence, validateVerificationPlan } from "./verification-plan.mjs";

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
let allowDetached = false;

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--repo" && args[i + 1]) repoRoot = path.resolve(args[++i]);
  else if (args[i] === "--track" && args[i + 1]) trackOverride = args[++i].toUpperCase();
  else if (args[i] === "--base" && args[i + 1]) baseOverride = args[++i];
  else if (args[i] === "--allow-detached") allowDetached = true;
  else if (VALID_GATES.includes(args[i])) gateId = args[i];
}

if (!gateId) {
  console.error(`Usage: node check-gate.mjs <${VALID_GATES.join("|")}> [--repo <path>] [--track A|B] [--base <branch>] [--allow-detached]`);
  process.exit(1);
}

const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });

const resolveRepoPath = (rel) => {
  const raw = String(rel || "").trim();
  if (!raw || path.isAbsolute(raw)) return null;
  const resolved = path.resolve(repoRoot, raw);
  const rootPrefix = repoRoot.endsWith(path.sep) ? repoRoot : `${repoRoot}${path.sep}`;
  if (resolved !== repoRoot && !resolved.startsWith(rootPrefix)) return null;
  return resolved;
};
const exists = (rel) => {
  const full = resolveRepoPath(rel);
  return Boolean(full && fs.existsSync(full));
};
const readText = (rel) => {
  const full = resolveRepoPath(rel);
  return full && fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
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

function verifyGitRef(ref) {
  return Boolean(ref && typeof ref === "string" && runGit(["rev-parse", "--verify", ref]).ok);
}

function detectBaseBranch(profileBase) {
  if (verifyGitRef(baseOverride)) return baseOverride;
  if (verifyGitRef(profileBase)) return profileBase;
  const sym = runGit(["symbolic-ref", "refs/remotes/origin/HEAD", "--short"]);
  if (sym.ok && verifyGitRef(sym.out)) return sym.out;
  for (const cand of ["main", "master", "develop", "trunk"]) {
    if (verifyGitRef(cand)) return cand;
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

function prefixPattern(baseDir, pat) {
  const clean = String(pat).replace(/^\.\//, "");
  if (!baseDir || baseDir === ".") return clean;
  return path.posix.join(baseDir, clean);
}

function loadTsConfig(relPath, visited = new Set()) {
  const norm = relPath.replace(/\\/g, "/").replace(/^\.\//, "");
  if (visited.has(norm) || !exists(norm)) return { ok: true, dir: path.posix.dirname(norm), include: [], exclude: [], files: null, references: [] };
  visited.add(norm);
  let cfg;
  try {
    cfg = JSON.parse(stripJsonc(readText(norm)));
  } catch (err) {
    return { ok: false, error: `${norm}: ${err instanceof Error ? err.message : String(err)}`, dir: path.posix.dirname(norm), include: [], exclude: [], files: null, references: [] };
  }
  const baseDir = path.posix.dirname(norm);
  let include = Array.isArray(cfg.include) ? cfg.include.map((p) => prefixPattern(baseDir, p)) : [];
  let exclude = Array.isArray(cfg.exclude) ? cfg.exclude.map((p) => prefixPattern(baseDir, p)) : [];
  let files = Array.isArray(cfg.files) ? cfg.files.map((p) => prefixPattern(baseDir, p)) : null;
  const references = Array.isArray(cfg.references) ? [...cfg.references] : [];
  if (typeof cfg.extends === "string" && cfg.extends.startsWith(".")) {
    let extRel = path.posix.join(baseDir, cfg.extends);
    if (!extRel.endsWith(".json") && exists(`${extRel}.json`)) extRel += ".json";
    const parent = loadTsConfig(extRel, visited);
    if (!parent.ok) return parent;
    if (include.length === 0) include = parent.include;
    if (exclude.length === 0) exclude = parent.exclude;
    if (files === null) files = parent.files;
  }
  return { ok: true, dir: baseDir, include, exclude, files, references };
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

function tsConfigCoversFile(cfg, filePath) {
  const hasExplicitFilesOnly = Array.isArray(cfg.files) && cfg.include.length === 0;
  if (hasExplicitFilesOnly) {
    return cfg.files.includes(filePath);
  }
  const dirPrefix = cfg.dir && cfg.dir !== "." ? `${cfg.dir}/` : "";
  const inScopeByDefault = cfg.include.length === 0 && (!dirPrefix || filePath.startsWith(dirPrefix));
  const included = inScopeByDefault || cfg.include.some((pat) => {
    const clean = pat.replace(/^\.\//, "").replace(/\/$/, "");
    if (clean === "." || clean === "*" || clean.startsWith("**")) return true;
    if (clean.includes("*") || clean.includes("?")) return globToRegex(clean).test(filePath);
    return filePath === clean || filePath.startsWith(`${clean}/`);
  });
  if (!included) return false;
  const excluded = cfg.exclude.some((pat) => {
    const clean = pat.replace(/^\.\//, "").replace(/\/$/, "");
    if (clean.includes("*") || clean.includes("?")) return globToRegex(clean).test(filePath);
    return filePath === clean || filePath.startsWith(`${clean}/`);
  });
  return !excluded;
}

function extractAllowlistEntries(text) {
  let inList = false;
  let inBlockComment = false;
  let inMultiQuote = null;
  let depth = 0;
  let sawAnyBracket = false;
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
      if (inMultiQuote) {
        if (inMultiQuote.length === 3 && line.slice(i, i + 3) === inMultiQuote) {
          inMultiQuote = null;
          i += 2;
        } else if (inMultiQuote === "`" && ch === "`" && line[i - 1] !== "\\") {
          inMultiQuote = null;
        }
        continue;
      }
      if (inQ) {
        codeOnly += ch;
        if (esc) { esc = false; continue; }
        if (ch === "\\") { esc = true; continue; }
        if (ch === inQ) inQ = null;
        continue;
      }
      if (!inList && (line.slice(i, i + 3) === '"""' || line.slice(i, i + 3) === "'''")) {
        inMultiQuote = line.slice(i, i + 3);
        i += 2;
        continue;
      }
      if (ch === "/" && next === "*") { inBlockComment = true; i++; continue; }
      if (ch === "/" && next === "/") break;
      // Ignore '#' comment only when not part of Rust raw string literal (r#"..."#)
      if (ch === "#" && line[i - 1] !== "r" && line[i + 1] !== '"') break;
      if (ch === '"' || ch === "'" || ch === "`") inQ = ch;
      codeOnly += ch;
    }
    const trimmed = codeOnly.trim();
    let scanText = trimmed;
    let startedOnThisLine = false;
    if (/(?:^|\s)(?:LEGACY_[A-Z_]*ALLOWLIST|legacy_[a-z_]*allowlist|legacy[A-Za-z_]*Allowlist)\b/.test(trimmed) && /[=:]/.test(trimmed)) {
      const eqIdx = trimmed.indexOf("=");
      inList = true;
      depth = 0;
      sawAnyBracket = false;
      startedOnThisLine = true;
      // Only scan RHS of '=' so type annotations like `: string[] =` or `: list[str] =` never close depth early
      scanText = eqIdx >= 0 ? trimmed.slice(eqIdx + 1).trim() : "";
    }
    if (!inList) continue;
    let q = null;
    let e = false;
    let lit = "";
    for (let i = 0; i < scanText.length; i++) {
      const ch = scanText[i];
      if (q) {
        if (e) { lit += ch; e = false; continue; }
        if (ch === "\\") { e = true; continue; }
        if (q.length === 3 && scanText.slice(i, i + 3) === q) {
          if (lit) entries.add(lit);
          lit = "";
          q = null;
          i += 2;
          continue;
        }
        if (q.length === 1 && ch === q) { if (lit) entries.add(lit); lit = ""; q = null; continue; }
        lit += ch;
        continue;
      }
      if (scanText.slice(i, i + 3) === '"""' || scanText.slice(i, i + 3) === "'''") {
        q = scanText.slice(i, i + 3);
        lit = "";
        i += 2;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") { q = ch; lit = ""; continue; }
      if (ch === "(" || ch === "[" || ch === "{") { depth++; sawAnyBracket = true; }
      else if (ch === ")" || ch === "]" || ch === "}") { depth--; sawAnyBracket = true; }
    }
    if ((sawAnyBracket && depth <= 0) || (startedOnThisLine && !sawAnyBracket && scanText.length > 0)) {
      inList = false;
    }
  }
  return entries;
}

function pathsOverlap(a, b) {
  const na = String(a).replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/$/, "");
  const nb = String(b).replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/$/, "");
  if (na.includes("*") && !nb.includes("*")) return globToRegex(na).test(nb);
  if (nb.includes("*") && !na.includes("*")) return globToRegex(nb).test(na);
  if (na.includes("*") && nb.includes("*")) {
    const pa = na.split("*")[0].replace(/\/$/, "");
    const pb = nb.split("*")[0].replace(/\/$/, "");
    return !pa || !pb || pa === pb || pa.startsWith(`${pb}/`) || pb.startsWith(`${pa}/`);
  }
  return na === nb || na.startsWith(`${nb}/`) || nb.startsWith(`${na}/`);
}

function checkCleanGitAndDocs() {
  const st = runGit(["status", "--porcelain"]);
  check("Git working tree clean", st.ok && st.out.length === 0, !st.ok ? `git error: ${st.out}` : st.out.length ? "Uncommitted changes present" : "Clean");

  const docsDir = path.join(repoRoot, "docs");
  const leakedInternal = [];
  const internalRe = /^(?:ledger(?:[-.]data|[-.]viewer)?\.(?:json|js|html)|cto-(?:summary|journal)(?:-data)?\.(?:html|js)|journal\.json|audit-security\.md|intake-qa\.md|bar-raiser.*\.md)$/i;
  const scanDocs = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) scanDocs(full);
      else if (CTO_KIT_INTERNAL_FILES.has(entry.name.toLowerCase()) || internalRe.test(entry.name)) {
        leakedInternal.push(path.relative(repoRoot, full).replace(/\\/g, "/"));
      }
    }
  };
  scanDocs(docsDir);
  check("docs/ free of cto-kit internal dashboards/ledgers", leakedInternal.length === 0,
    leakedInternal.length ? `Move to .cto-memory/reports/: ${leakedInternal.join(", ")}` : "Clean docs/");
}

function checkFeatureBranch(baseBranch) {
  const baseShort = baseBranch ? baseBranch.replace(/^origin\//, "") : null;
  const curBranch = runGit(["rev-parse", "--abbrev-ref", "HEAD"]);
  const detachedOk = allowDetached && curBranch.ok && curBranch.out === "HEAD";
  const valid = detachedOk || (curBranch.ok && curBranch.out !== "HEAD" && curBranch.out !== baseBranch && curBranch.out !== baseShort && curBranch.out !== "main" && curBranch.out !== "master");
  check("Working on a feature branch (not base or detached HEAD)", valid, curBranch.ok ? `branch=${curBranch.out}` : "unknown");
}

const repoFiles = walkFiles(repoRoot, 10);

function artifactExistsNonEmpty(p) {
  const norm = String(p).replace(/\\/g, "/").replace(/^\.\//, "");
  if (norm.includes("*")) {
    const re = globToRegex(norm);
    const candidates = norm.startsWith(".cto-memory")
      ? walkFiles(path.join(repoRoot, ".cto-memory"), 6)
      : repoFiles;
    return candidates.some((f) => {
      if (!re.test(f)) return false;
      const full = path.join(repoRoot, f);
      return fs.existsSync(full) && fs.statSync(full).isFile() && fs.statSync(full).size > 0;
    });
  }
  const full = resolveRepoPath(norm);
  return Boolean(full && fs.existsSync(full) && fs.statSync(full).isFile() && fs.statSync(full).size > 0);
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
const profileTrack = String(profile.track || "B").toUpperCase();
if (!["A", "B"].includes(profileTrack)) {
  console.error(`\n=== CTO-KIT GOVERNANCE GATE: ${gateId} (BLOCKED) ===\n  [FAIL] Invalid projectProfile.track "${profileTrack}" — must be "A" or "B"\n`);
  process.exit(1);
}
if (trackOverride && !["A", "B"].includes(trackOverride)) {
  console.error(`\n=== CTO-KIT GOVERNANCE GATE: ${gateId} (BLOCKED) ===\n  [FAIL] Invalid --track "${trackOverride}" — must be "A" or "B"\n`);
  process.exit(1);
}
if (trackOverride && trackOverride === "A" && profileTrack === "B") {
  console.error(`\n=== CTO-KIT GOVERNANCE GATE: ${gateId} (BLOCKED) ===\n  [FAIL] Track downgrade blocked — cannot pass --track A against a Track B ledger.json\n`);
  process.exit(1);
}
const track = trackOverride || profileTrack;
const baseBranch = detectBaseBranch(profile.baseBranch);

if (track === "A" && (gateId === "G-2" || gateId === "G-5")) {
  console.log(`\n=== CTO-KIT GOVERNANCE GATE: ${gateId} [Track A] (SKIPPED) ===\n  [PASS] ${gateId} is intentionally skipped on Track A.\n`);
  process.exit(0);
}

const findAtlFiles = () => {
  const configured = Array.isArray(profile.atlPaths) ? profile.atlPaths : (profile.atlPath ? [profile.atlPath] : []);
  if (configured.length > 0) {
    return configured.map((p) => String(p).replace(/\\/g, "/").replace(/^\.\//, "")).filter((p) => p && exists(p));
  }
  const matched = new Set();
  for (const f of repoFiles) {
    const base = path.basename(f);
    const isTestFile = /^test_|_test\.|\.(?:unit\.)?(?:test|spec)\.|Test\.(?:java|kt|cs|go)$/i.test(base) ||
      /(?:^|\/)tests\/[^/]+\.rs$/i.test(f);
    const isAtlTopic = /(?:^|[-_.])(?:architecture|arch|atl|boundaries|layers|solid[-_]?dry|security[-_]?ai)(?:[-_.]|Test\.|$)/i.test(base);
    if (isTestFile && isAtlTopic) matched.add(f);
  }
  return [...matched];
};

const isFlutterMobile = exists("pubspec.yaml") && !exists("web/index.html") && profile.hasWebUi !== true;
const hasWebUi = typeof profile.hasWebUi === "boolean"
  ? profile.hasWebUi
  : !isFlutterMobile && (
    repoFiles.some((f) => /(?:^|\/)(?:next|nuxt|svelte|astro|remix|webpack|vite)\.config\./i.test(f)) ||
    repoFiles.some((f) => /(?:^|\/)(?:index\.html|angular\.json)$/i.test(f) && !/^(?:docs|examples|fixtures|testdata)\//i.test(f)) ||
    repoFiles.some((f) => /\.(?:tsx|jsx|vue|svelte|astro)$/i.test(f) && !/^(?:docs|examples|fixtures|testdata)\//i.test(f) && !/\.(?:test|spec|stories)\./i.test(f))
  );
const uiScreensRequired = hasWebUi && profile.uiScreensChanged !== false;

function extractMarkdownSection(md, headingRe) {
  const lines = String(md || "").split("\n");
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(#{1,6})\s+(.+)$/);
    if (m && headingRe.test(m[2].trim())) {
      start = i + 1;
      level = m[1].length;
      break;
    }
  }
  if (start === -1) return "";
  const out = [];
  for (let i = start; i < lines.length; i++) {
    const m = lines[i].match(/^(#{1,6})\s+/);
    if (m && m[1].length <= level) break;
    out.push(lines[i]);
  }
  return out.join("\n").trim();
}

function stripOutOfScopeSection(md) {
  const lines = String(md || "").split("\n");
  const out = [];
  let skipLevel = 0;
  for (const line of lines) {
    const m = line.match(/^(#{2,4})\s+(.+)$/);
    if (skipLevel > 0) {
      if (m && m[1].length <= skipLevel) {
        skipLevel = 0;
        out.push(line);
      }
      continue;
    }
    if (m && /^\d*\.?\s*Out[- ]of[- ]Scope\b/i.test(m[2].trim())) {
      skipLevel = m[1].length;
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}

function stripOutOfScopeAndFutureSections(md) {
  const lines = String(md || "").split("\n");
  const out = [];
  let skipLevel = 0;
  for (const line of lines) {
    const m = line.match(/^(#{2,4})\s+(.+)$/);
    if (skipLevel > 0) {
      if (m && m[1].length <= skipLevel) {
        skipLevel = 0;
        out.push(line);
      }
      continue;
    }
    if (m && /^\d*\.?\s*(?:Out[- ]of[- ]Scope|Target\s+Scale[- ]?Up|Future|Deferred)\b/i.test(m[2].trim())) {
      skipLevel = m[1].length;
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}

function checkFrozenContractSymbolsReachable() {
  const contractsText = readText(".cto-memory/shared/contracts.md");
  if (!contractsText.trim()) return;
  const activeContracts = stripOutOfScopeAndFutureSections(stripOutOfScopeSection(contractsText));
  const symRe = /`([A-Z][A-Za-z0-9]*(?:Port|Store|Sink|Verifier|Builder|Session|Guardrail|Guardrails|Router|Adapter|Client|Repository|Reporter|Provider|Engine))`/g;
  const frozenSymbols = [...new Set([...activeContracts.matchAll(symRe)].map((m) => m[1]))];
  if (frozenSymbols.length === 0) return;

  const prodSourceFiles = repoFiles.filter(
    (f) =>
      /^(?:src|worker|server|api|lib|app|packages)\//.test(f) &&
      !/\.(?:test|spec)\.[^./]+$/i.test(f) &&
      !/(?:^|\/)__tests__\/|(?:^|\/)__mocks__\//.test(f) &&
      /\.(?:[cm]?[jt]sx?|py|go|rs|java|kt|dart|rb|cs)$/i.test(f),
  );
  const prodContents = prodSourceFiles.map((f) => {
    try {
      return fs.readFileSync(path.join(repoRoot, f), "utf8");
    } catch {
      return "";
    }
  });
  const missingSymbols = frozenSymbols.filter((sym) => {
    const re = new RegExp(`\\b${sym.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
    return !prodContents.some((txt) => re.test(txt));
  });
  check(
    "Frozen contract symbols in .cto-memory/shared/contracts.md exist in production code",
    missingSymbols.length === 0,
    missingSymbols.length === 0
      ? `${frozenSymbols.length}/${frozenSymbols.length} symbols found in prod code (${frozenSymbols.join(", ")})`
      : `Missing from prod code: ${missingSymbols.join(", ")}`,
  );
}

function checkD2SlicingCoverage(gateG3Tickets) {
  const briefAbs = path.join(repoRoot, ".cto-memory/reports/tech-decision-brief.json");
  if (!fs.existsSync(briefAbs)) return;
  const briefLoaded = loadJsonFileSafe(briefAbs);
  const brief = briefLoaded.data;
  const nowIds = Array.isArray(brief?.techDebtTriage?.nowTicketIds)
    ? brief.techDebtTriage.nowTicketIds.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim())
    : [];
  if (nowIds.length === 0) return;

  const g3Ids = new Set(gateG3Tickets.map((t) => t.id));
  const untraced = nowIds.filter((nowId) => {
    const idRe = new RegExp(`\\b${nowId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    const tracedInG3 = gateG3Tickets.some((gt) => {
      if (Array.isArray(gt.coversBacklogIds) && gt.coversBacklogIds.some((c) => String(c).trim().toUpperCase() === nowId.toUpperCase())) return true;
      if (typeof gt.sourceRef === "string" && idRe.test(gt.sourceRef)) return true;
      const scopeStr = Array.isArray(gt.scope) ? gt.scope.join(" ") : String(gt.scope || "");
      const textBlob = `${gt.title || ""} ${gt.description || ""} ${scopeStr}`;
      return idRe.test(textBlob);
    });
    if (tracedInG3) return false;
    const selfTicket = tickets.find((t) => String(t?.id || "").trim().toUpperCase() === nowId.toUpperCase());
    if (!selfTicket) return true;
    if (selfTicket.gateId === "G-3") return false;
    const resolvers = [
      selfTicket.resolvedByTicketId,
      ...(Array.isArray(selfTicket.implementedByTicketIds) ? selfTicket.implementedByTicketIds : []),
    ].filter(Boolean);
    return !resolvers.some((rid) => g3Ids.has(rid));
  });

  check(
    "G-3 Slicing Coverage: every D2 nowTicketId is traced to a G-3 ticket",
    untraced.length === 0,
    untraced.length === 0
      ? `${nowIds.length}/${nowIds.length} D2 nowTicketIds traced`
      : `Dropped D2 nowTicketId(s) not traced to any G-3 ticket: ${untraced.join(", ")}`,
  );
}

function isValidImageFile(fullPath) {
  if (!fs.existsSync(fullPath)) return false;
  const stat = fs.statSync(fullPath);
  if (stat.size < 64) return false;
  const fd = fs.openSync(fullPath, "r");
  try {
    const buf = Buffer.alloc(12);
    fs.readSync(fd, buf, 0, 12, 0);
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a;
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isWebp = buf.slice(0, 4).toString("ascii") === "RIFF" && buf.slice(8, 12).toString("ascii") === "WEBP";
    const isGif = buf.slice(0, 6).toString("ascii") === "GIF87a" || buf.slice(0, 6).toString("ascii") === "GIF89a";
    return isPng || isJpeg || isWebp || isGif;
  } finally {
    fs.closeSync(fd);
  }
}

function isValidVideoFile(fullPath) {
  if (!fs.existsSync(fullPath)) return false;
  const stat = fs.statSync(fullPath);
  if (stat.size < 64) return false;
  const fd = fs.openSync(fullPath, "r");
  try {
    const buf = Buffer.alloc(12);
    fs.readSync(fd, buf, 0, 12, 0);
    const isWebm = buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    const boxSize = buf.readUInt32BE(0);
    const boxType = buf.slice(4, 8).toString("ascii");
    const isMp4OrMov = (boxSize === 0 || boxSize === 1 || boxSize >= 8) && (boxType === "ftyp" || boxType === "moov" || boxType === "wide" || boxType === "free");
    return isWebm || isMp4OrMov;
  } finally {
    fs.closeSync(fd);
  }
}

function evaluateUiContract(contractsText) {
  const uiSec = extractMarkdownSection(contractsText, /ui\s*(?:&|\/|and)?\s*(?:design[- ]?system|contract|styling)/i);
  if (!uiSec || uiSec.length < 30) return { ok: false, bansInlineStyles: false };
  const allowsInline = /(?<!\bno\s)(?<!\bzero\s)(?<!\bnot\s)(?:inline\s+styles?\s+(?:are\s+)?(?:allowed|permitted|ok|fine))/i.test(uiSec);
  const referencesDesignSystem = /(?:tokens?|stylesheet|css|class(?:es)?|primitives?|design[- ]?system)/i.test(uiSec);
  const ok = referencesDesignSystem && !allowsInline;
  const bansInlineStyles = ok;
  return { ok, bansInlineStyles };
}

function inspectUiGitDiff(baseRef) {
  if (!baseRef) return { changedUiFiles: [], addedInlineStyleHits: [] };
  const isProdUiFile = (f) => Boolean(f) && /\.(?:tsx|jsx|vue|svelte|astro|css|scss|html)$/i.test(f) && !/\.(?:test|spec|stories)\./i.test(f) && !/(?:^|\/)__tests__\//i.test(f) && !/^(?:docs|examples|fixtures|testdata|tests?|e2e|playwright|cypress|\.cto-memory)\//i.test(f);
  const hasForbiddenInlineStyle = (line, isJsx) => {
    const trimmed = line.replace(/^[+-]/, "").trim();
    if (/^(?:\/\/|\/\*|\*|<!--)/.test(trimmed)) return false;
    if (isJsx) {
      if (!/\bstyle\s*=\s*\{/.test(trimmed)) return false;
      // Allow ONLY objects where EVERY property key is a CSS custom property (e.g., style={{ "--progress": pct }})
      const objMatch = trimmed.match(/\bstyle\s*=\s*\{\{([^}]*)\}\}/);
      if (objMatch) {
        const inner = objMatch[1].trim();
        const entries = inner.split(",").map((s) => s.trim()).filter(Boolean);
        if (entries.length > 0 && entries.every((e) => /^["']--[a-z0-9-]+["']\s*:/i.test(e))) {
          return false;
        }
      }
      return true;
    }
    return /(?:^|[\s:])style\s*=\s*["']/.test(trimmed);
  };
  const changedSet = new Set();
  const diffNames = runGit(["diff", "--name-only", baseRef]);
  if (diffNames.ok) {
    for (const f of diffNames.out.split("\n")) {
      if (isProdUiFile(f)) changedSet.add(f);
    }
  }
  const untracked = runGit(["ls-files", "--others", "--exclude-standard"]);
  if (untracked.ok) {
    for (const f of untracked.out.split("\n")) {
      if (isProdUiFile(f)) changedSet.add(f);
    }
  }

  const addedInlineStyleHits = new Set();
  const diffRes = runGit(["diff", "-U0", baseRef, "--", "*.tsx", "*.jsx", "*.vue", "*.svelte", "*.astro", "*.html"]);
  if (diffRes.ok && diffRes.out) {
    let curFile = "";
    let hunkRemovedStyles = 0;
    let hunkAddedStyles = 0;
    const flushHunk = () => {
      if (curFile && hunkAddedStyles > hunkRemovedStyles) addedInlineStyleHits.add(curFile);
      hunkRemovedStyles = 0;
      hunkAddedStyles = 0;
    };
    for (const line of diffRes.out.split("\n")) {
      if (line.startsWith("+++ b/")) {
        flushHunk();
        curFile = line.slice(6).trim();
        continue;
      }
      if (line.startsWith("@@ ")) {
        flushHunk();
        continue;
      }
      if (!isProdUiFile(curFile)) continue;
      const isJsx = /\.(?:tsx|jsx)$/i.test(curFile);
      if (line.startsWith("-") && !line.startsWith("---") && hasForbiddenInlineStyle(line, isJsx)) {
        hunkRemovedStyles++;
      } else if (line.startsWith("+") && !line.startsWith("+++") && hasForbiddenInlineStyle(line, isJsx)) {
        hunkAddedStyles++;
      }
    }
    flushHunk();
  }
  // Also scan untracked prod UI files for inline styles
  if (untracked.ok) {
    for (const f of untracked.out.split("\n")) {
      if (!isProdUiFile(f)) continue;
      const isJsx = /\.(?:tsx|jsx)$/i.test(f);
      if (readText(f).split("\n").some((l) => hasForbiddenInlineStyle(l, isJsx))) {
        addedInlineStyleHits.add(f);
      }
    }
  }
  return { changedUiFiles: [...changedSet], addedInlineStyleHits: [...addedInlineStyleHits] };
}

function evaluateUcInE2eReport(reportText, ucId) {
  const lines = String(reportText || "").split("\n");
  const ucRe = new RegExp(`\\b${ucId}\\b`, "i");
  const otherUcRe = /\bUC-\d+\b/i;
  const matchedBlocks = [];
  for (let i = 0; i < lines.length; i++) {
    if (!ucRe.test(lines[i])) continue;
    const hMatch = lines[i].match(/^(#{1,6})\s+/);
    const bulletMatch = lines[i].match(/^(\s*)(?:[-*]|\d+\.)\s+/);
    if (hMatch) {
      const block = [lines[i]];
      const level = hMatch[1].length;
      for (let j = i + 1; j < lines.length; j++) {
        const nextH = lines[j].match(/^(#{1,6})\s+/);
        if (nextH && nextH[1].length <= level) break;
        block.push(lines[j]);
      }
      matchedBlocks.push(block.join("\n"));
    } else if (bulletMatch) {
      const block = [lines[i]];
      const baseIndent = bulletMatch[1].length;
      for (let j = i + 1; j < lines.length; j++) {
        if (/^#{1,6}\s+/.test(lines[j])) break;
        const curIndent = (lines[j].match(/^(\s*)/) || ["", ""])[1].length;
        if (lines[j].trim() && curIndent <= baseIndent) break;
        if (otherUcRe.test(lines[j]) && !ucRe.test(lines[j])) break;
        block.push(lines[j]);
      }
      matchedBlocks.push(block.join("\n"));
    } else {
      matchedBlocks.push(lines[i]);
    }
  }
  if (matchedBlocks.length === 0) return false;
  const scrubBenign = (txt) => txt
    .replace(/\b(?:no|zero|0)\s+(?:failed|failing|skipped|broken|regressions?|mismatches?|defects?)\b/gi, "")
    .replace(/\bfail-(?:closed|open|safe)\b/gi, "");
  const negRe = /(?:\b(?:FAIL(?!-(?:closed|open|safe))|FAILED|SKIPPED|NOT\s+RUN|NOT\s+PASSED|DID\s+NOT\s+PASS|UNABLE\s+TO\s+PASS|NEVER\s+VERIFIED|NOT\s+(?:YET\s+)?VERIFIED)\b|❌)/i;
  const posRe = /(?<!NOT\s)(?<!DID\sNOT\s)(?<!UNABLE\sTO\s)(?<!NEVER\s)(?<!NOT\sYET\s)\b(?:PASS|PASSED|VERIFIED)\b|✅/i;
  const scrubbed = matchedBlocks.map(scrubBenign);
  if (scrubbed.some((b) => negRe.test(b))) return false;
  return scrubbed.some((b) => posRe.test(b));
}

function evaluateVisualAcceptance(reportText) {
  const sec = extractMarkdownSection(reportText, /visual\s+(?:acceptance|check|verification)|mockup\s+parity/i);
  const target = sec || String(reportText || "").split("\n").filter((l) => /visual\s+(?:acceptance|check|verification)|mockup\s+parity/i.test(l)).join("\n");
  if (!target.trim()) return { ok: false, detail: "Missing Visual Acceptance section in .cto-memory/reports/e2e-report.md" };
  const scrubbed = target
    .replace(/\b(?:no|zero|0)\s+(?:visual\s+|layout\s+)?(?:failed|failing|skipped|mismatch(?:es)?|regressions?|broken(?:\s+\w+)?|defects?(?:\s+found)?|issues?)\b/gi, "")
    .replace(/\bfail-(?:closed|open|safe)\b/gi, "");
  const negRe = /(?:\b(?:FAIL(?!-(?:closed|open|safe))|FAILED|REJECTED|BROKEN|MISMATCH|REGRESSION|NOT\s+PASSED|DID\s+NOT\s+PASS|UNABLE\s+TO\s+PASS|NEVER\s+VERIFIED|NOT\s+(?:YET\s+)?VERIFIED|DEFECTS?\s+FOUND)\b|❌)/i;
  const posRe = /(?<!NOT\s)(?<!DID\sNOT\s)(?<!UNABLE\sTO\s)(?<!NEVER\s)(?<!NOT\sYET\s)\b(?:PASS|PASSED|VERIFIED|MATCH(?:ES)?|ALIGNED|APPROVED)\b|✅/i;
  if (negRe.test(scrubbed)) return { ok: false, detail: "Visual Acceptance section reports FAIL/mismatch/regression" };
  if (!posRe.test(scrubbed)) return { ok: false, detail: "Visual Acceptance section missing explicit PASS/VERIFIED confirmation" };
  return { ok: true, detail: "Visual Acceptance PASS" };
}

const specNoOutOfScope = stripOutOfScopeSection(readText("docs/SPEC.md"));
const hasAiPipeline = typeof profile.hasAiPipeline === "boolean"
  ? profile.hasAiPipeline
  : /\b(?:llm|openai|anthropic|gemini\s+api|system\s+prompt|prompt\s+injection|(?:ai|llm)\s+guardrail|ai\s+agent|(?:vector|text)\s+embedding|rag\b|model\s+router|ai\s+sdk)\b/i.test(specNoOutOfScope);

const tickets = Array.isArray(ledger?.tickets) ? ledger.tickets : [];
const gatesArr = Array.isArray(ledger?.gates) ? ledger.gates : [];
const gateIndex = VALID_GATES.indexOf(gateId);
const HITL_MIN_GAP_MS = 5000;

{
  const seenGateIds = new Set();
  const dupGates = [];
  for (const g of gatesArr) {
    if (g?.id) {
      if (seenGateIds.has(g.id)) dupGates.push(g.id);
      seenGateIds.add(g.id);
    }
  }
  if (dupGates.length > 0) {
    check("ledger.gates[] has unique gate IDs", false, `Duplicate gate id(s): ${[...new Set(dupGates)].join(", ")}`);
  }
}

const hitlSignoffMode = String(profile?.hitlSignoff || "").toLowerCase();
const hitlSignoffExplicit = hitlSignoffMode === "chat" || hitlSignoffMode === "human-cli";
check(
  "projectProfile.hitlSignoff explicitly declared (chat | human-cli)",
  hitlSignoffExplicit,
  hitlSignoffExplicit ? `hitlSignoff="${hitlSignoffMode}"` : 'Set projectProfile.hitlSignoff to "chat" or "human-cli" (no silent fallback)',
);

function checkTwoPhaseHitl(gateObj, targetGateId, kind, label) {
  const hasIso = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v.trim()) && !Number.isNaN(Date.parse(v));
  const hitlStatePath = path.join(repoRoot, ".cto-memory/reports/hitl-state.json");
  if (!fs.existsSync(hitlStatePath)) {
    check(label, false, `Missing .cto-memory/reports/hitl-state.json — run cto-flow.mjs request-hitl ${targetGateId} --kind ${kind}`);
    return { ok: false, reqAt: null, appAt: null };
  }
  let cp = null;
  try {
    const st = JSON.parse(fs.readFileSync(hitlStatePath, "utf8"));
    cp = st?.checkpoints?.[`${targetGateId}:${kind}`] || null;
  } catch (err) {
    check(label, false, `Invalid JSON in hitl-state.json: ${err instanceof Error ? err.message : String(err)}`);
    return { ok: false, reqAt: null, appAt: null };
  }
  if (!cp || typeof cp !== "object") {
    check(label, false, `Missing checkpoint "${targetGateId}:${kind}" in .cto-memory/reports/hitl-state.json`);
    return { ok: false, reqAt: null, appAt: null };
  }

  const pfx = kind === "init" ? "init" : kind === "intake" ? "intake" : kind === "tech-design" ? "techDesign" : "hitl";
  const ledReqAt = gateObj?.[`${pfx}RequestedAt`];
  const ledAppAt = gateObj?.[`${pfx}ApprovedAt`];
  const ledResp = typeof gateObj?.[`${pfx}UserResponse`] === "string" ? gateObj[`${pfx}UserResponse`].trim() : "";
  const ledChal = typeof gateObj?.[`${pfx}ChallengeId`] === "string" ? gateObj[`${pfx}ChallengeId`].trim() : "";

  const cpReqAt = cp.requestedAt;
  const cpAppAt = cp.approvedAt;
  const cpResp = typeof cp.userResponse === "string" ? cp.userResponse.trim() : "";
  const cpChal = typeof cp.challengeId === "string" ? cp.challengeId.trim() : "";

  const expectedChalPrefix = `HITL-${targetGateId}-${kind.toUpperCase()}-`;
  const chalOk = cpChal.startsWith(expectedChalPrefix) && cpChal.length > expectedChalPrefix.length && ledChal === cpChal;
  const reqOk = hasIso(cpReqAt) && ledReqAt === cpReqAt;
  const appOk = hasIso(cpAppAt) && ledAppAt === cpAppAt;
  const nowLimit = Date.now() + 5000;
  const notFutureOk = (!reqOk || Date.parse(cpReqAt) <= nowLimit) && (!appOk || Date.parse(cpAppAt) <= nowLimit);
  const gapOk = !reqOk || !appOk || (Date.parse(cpAppAt) - Date.parse(cpReqAt) >= HITL_MIN_GAP_MS);
  const respOk = cpResp.length >= 2 && !/^(?:tbd|n\/a|none|pending)$/i.test(cpResp) && ledResp === cpResp;
  const humanSignedOk = hitlSignoffMode !== "human-cli" || cp.signedBy === "human-tty";

  // Verify journal.json parity (both hitl-request & hitl-approval entries containing cpChal)
  let journalReqOk = false;
  let journalAppOk = false;
  const jPath = path.join(repoRoot, ".cto-memory/reports/journal.json");
  if (fs.existsSync(jPath) && cpChal) {
    try {
      const jObj = JSON.parse(fs.readFileSync(jPath, "utf8"));
      const entries = Array.isArray(jObj?.entries) ? jObj.entries : [];
      const hasChal = (e) => `${e?.title || ""} ${e?.summary || ""} ${e?.command || ""}`.includes(cpChal);
      journalReqOk = entries.some((e) => e && e.gateId === targetGateId && e.kind === "hitl-request" && hasChal(e));
      journalAppOk = entries.some((e) => e && e.gateId === targetGateId && e.kind === "hitl-approval" && hasChal(e));
    } catch { /* handled below */ }
  }

  const ok = hitlSignoffExplicit && chalOk && reqOk && appOk && notFutureOk && gapOk && respOk && humanSignedOk && journalReqOk && journalAppOk;
  const detail = !chalOk
    ? `ChallengeId mismatch/missing between hitl-state.json (${cpChal || "unset"}) and ledger.gates[${targetGateId}].${pfx}ChallengeId (${ledChal || "unset"})`
    : !reqOk
      ? `requestedAt missing or out of sync between hitl-state.json and ledger.gates[${targetGateId}].${pfx}RequestedAt`
      : !appOk
        ? `approvedAt missing or out of sync between hitl-state.json and ledger.gates[${targetGateId}].${pfx}ApprovedAt`
        : !notFutureOk
          ? `HITL timestamp is in the future (requestedAt=${cpReqAt}, approvedAt=${cpAppAt})`
          : !gapOk
            ? `requestedAt (${cpReqAt}) -> approvedAt (${cpAppAt}) violates >= ${HITL_MIN_GAP_MS}ms HITL cooldown`
            : !respOk
              ? `userResponse missing or out of sync between hitl-state.json and ledger.gates[${targetGateId}].${pfx}UserResponse`
              : !humanSignedOk
                ? `hitlSignoff="human-cli" requires signedBy="human-tty" in hitl-state.json (got ${cp.signedBy || "none"})`
                : !journalReqOk || !journalAppOk
                  ? `journal.json missing matching hitl-request (${journalReqOk}) / hitl-approval (${journalAppOk}) entry for ${cpChal}`
                  : `Verified ${cpChal}: ${cpReqAt} -> ${cpAppAt} (${cp.signedBy || "chat-mediated"})`;
  check(label, ok, detail);
  return { ok, reqAt: cpReqAt, appAt: cpAppAt };
}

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

  // Enforce full two-phase HITL parity on prior gates (Track A & Track B) so downstream gates cannot bypass G-1/G-2 stops
  const g1 = gatesArr.find((g) => g.id === "G-1");
  if (g1 && g1.status === "PASSED") {
    const g1InitRes = checkTwoPhaseHitl(g1, "G-1", "init", "Prior G-1 Ledger Init HITL verified (hitl-state + ledger + journal parity)");
    const g1AuditRes = checkTwoPhaseHitl(g1, "G-1", "gate", "Prior G-1 Audit & Backlog HITL verified (hitl-state + ledger + journal parity)");
    if (g1InitRes.ok && g1AuditRes.ok && Date.parse(g1InitRes.appAt) > Date.parse(g1AuditRes.appAt)) {
      check("Prior G-1 HITL chronological (initApprovedAt <= hitlApprovedAt)", false, `initApprovedAt (${g1InitRes.appAt}) > hitlApprovedAt (${g1AuditRes.appAt})`);
    }
  }
  if (track === "B" && gateIndex >= 2) {
    const g2 = gatesArr.find((g) => g.id === "G-2");
    if (g2 && g2.status === "PASSED") {
      const g2IntakeRes = checkTwoPhaseHitl(g2, "G-2", "intake", "Prior G-2 Intake Q&A HITL verified (hitl-state + ledger + journal parity)");
      const g2GateRes = checkTwoPhaseHitl(g2, "G-2", "gate", "Prior G-2 Spec & Mockups HITL verified (hitl-state + ledger + journal parity)");
      if (g2IntakeRes.ok && g2GateRes.ok && Date.parse(g2IntakeRes.appAt) > Date.parse(g2GateRes.appAt)) {
        check("Prior G-2 HITL chronological (intakeApprovedAt <= hitlApprovedAt)", false, `intakeApprovedAt (${g2IntakeRes.appAt}) > hitlApprovedAt (${g2GateRes.appAt})`);
      }
    }
  }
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

const COMPLETED_HANDOFF_STATUSES = new Set(["DONE", "ANSWERED", "APPROVED", "VERIFIED", "PASSED", "OK", "CONFIRMED"]);
const chainGaps = [];
const missingChainTickets = [];
const floorViolations = [];
const badGateTypes = [];
for (const t of gateTickets) {
  if (!isAllowedTypeForGate(gateId, t.type)) {
    badGateTypes.push(`${t.id}(${t.type})`);
  }
  const chain = Array.isArray(t.requiredChain) ? t.requiredChain : [];
  if (chain.length < 2) {
    missingChainTickets.push(t.id);
    continue;
  }
  const lower = chain.map((r) => String(r).trim().toLowerCase());
  const floor = mandatoryFloorFor(t);
  if (floor && !hasOrderedSubsequence(lower, floor)) {
    floorViolations.push(`${t.id}[expected>=${floor.join("->")}]`);
    continue;
  }
  const handoffs = Array.isArray(t.handoffs) ? t.handoffs : [];
  const missingPairs = [];
  let prevTs = -Infinity;
  for (let i = 0; i < chain.length - 1; i += 1) {
    const from = String(chain[i]).trim().toLowerCase();
    const to = String(chain[i + 1]).trim().toLowerCase();
    const matches = handoffs.filter(
      (h) =>
        String(h?.from || "").trim().toLowerCase() === from &&
        String(h?.to || "").trim().toLowerCase() === to &&
        COMPLETED_HANDOFF_STATUSES.has(String(h?.status || "").trim().toUpperCase()) &&
        typeof h?.evidence === "string" &&
        h.evidence.trim().length > 0 &&
        typeof h?.at === "string" &&
        /^\d{4}-\d{2}-\d{2}/.test(h.at.trim()) &&
        !Number.isNaN(Date.parse(h.at)),
    );
    const chronoMatch = matches.find((h) => Date.parse(h.at) >= prevTs);
    if (!chronoMatch) {
      missingPairs.push(`${chain[i]}->${chain[i + 1]}`);
    } else {
      prevTs = Date.parse(chronoMatch.at);
    }
  }
  if (missingPairs.length) chainGaps.push(`${t.id}[${missingPairs.join(", ")}]`);
}
if (badGateTypes.length > 0) {
  check(`All ${gateId} tickets have allowed types`, false, `Disallowed ticket type(s): ${badGateTypes.join(", ")}`);
}
check(
  `All ${gateId} tickets completed their requiredChain[] role handoffs`,
  missingChainTickets.length === 0 && floorViolations.length === 0 && chainGaps.length === 0,
  missingChainTickets.length
    ? `Missing requiredChain[]: ${missingChainTickets.join(", ")}`
    : floorViolations.length
      ? `Mandatory role floor violated: ${floorViolations.join("; ")}`
      : chainGaps.length
        ? `Uncompleted/out-of-order chain transitions: ${chainGaps.join("; ")}`
        : "All required role transitions recorded chronologically with completion status, evidence & timestamp",
);

const journalPath = path.join(repoRoot, ".cto-memory/reports/journal.json");
const journalDataJsPath = path.join(repoRoot, ".cto-memory/reports/cto-journal-data.js");
if (!fs.existsSync(journalPath)) {
  check(
    `Glass-Box Decision Journal records ${gateId} reasoning & invoked skill`,
    false,
    "Missing .cto-memory/reports/journal.json (run cto-flow.mjs record-step)",
  );
} else {
  try {
    const journalRaw = fs.readFileSync(journalPath, "utf8");
    const journalObj = JSON.parse(journalRaw);
    const gateEntries = (Array.isArray(journalObj?.entries) ? journalObj.entries : []).filter(
      (e) =>
        e &&
        e.gateId === gateId &&
        e.kind !== "hitl-approval" &&
        e.kind !== "hitl-request" &&
        typeof e.skillPath === "string" &&
        !e.skillPath.includes("..") &&
        /^(?:skills|contracts|agents)\/[A-Za-z0-9._/-]+\.md(?:#L\d+(?:-L?\d+)?)?$/i.test(e.skillPath.trim()) &&
        typeof e.summary === "string" &&
        e.summary.trim().length >= 10,
    );
    const g2HasContext = gateId !== "G-2" || gateEntries.some((e) => {
      const cb = typeof e.contextBrief === "string" ? e.contextBrief.trim() : "";
      return cb.length >= 30 && !/^(?:none|n\/a|tbd|pending|not applicable)\b/i.test(cb);
    });
    const g1VisualOk = gateId !== "G-1" || track !== "B" || gateEntries.some((e) => {
      if (Array.isArray(e.blocks) && e.blocks.length > 0) {
        const types = new Set(e.blocks.map((b) => b?.type));
        const hasMermaid = e.blocks.some((b) => b?.type === "mermaid" && typeof b.code === "string" && b.code.trim().length >= 15);
        const hasTree = e.blocks.some((b) => b?.type === "file-tree" && Array.isArray(b.dirs || b.fileTree) && (b.dirs || b.fileTree).length > 0);
        return types.has("table") && types.has("pros-cons") && hasMermaid && hasTree;
      }
      return (
        Array.isArray(e.findings) && e.findings.length > 0 &&
        Array.isArray(e.decisions) && e.decisions.length > 0 &&
        Array.isArray(e.fileTree) && e.fileTree.length > 0 &&
        typeof e.mermaid === "string" && e.mermaid.trim().length >= 15 &&
        typeof e.diagramBreakdown?.howItWorks === "string" && e.diagramBreakdown.howItWorks.trim().length >= 30 &&
        Array.isArray(e.diagramBreakdown?.pros) && e.diagramBreakdown.pros.length > 0 &&
        Array.isArray(e.diagramBreakdown?.cons) && e.diagramBreakdown.cons.length > 0 &&
        typeof e.directoryAudit?.summary === "string" && e.directoryAudit.summary.trim().length >= 30 &&
        (!hasAiPipeline || (typeof e.aiPipelineAudit?.summary === "string" && e.aiPipelineAudit.summary.trim().length >= 30))
      );
    });
    const expectedJsPrefix = `window.__CTO_JOURNAL__ = ${JSON.stringify(journalObj)};\n`;
    const journalJsSynced = fs.existsSync(journalDataJsPath) && fs.readFileSync(journalDataJsPath, "utf8").startsWith(expectedJsPrefix);
    check(
      `Glass-Box Decision Journal records ${gateId} reasoning & invoked skill`,
      gateEntries.length > 0 && g2HasContext && g1VisualOk && journalJsSynced,
      gateEntries.length === 0
        ? `Missing substantive ${gateId} record-step entry in .cto-memory/reports/journal.json`
        : !g2HasContext
          ? `G-2 journal entry missing Pre-Intake contextBrief (>= 30 chars)`
          : !g1VisualOk
            ? `G-1 Track B journal entry must include findings[], decisions[], fileTree[], and mermaid diagram`
            : !journalJsSynced
              ? "cto-journal-data.js out of sync with journal.json (run cto-flow.mjs sync)"
              : `${gateEntries.length} verified reasoning entry(ies) for ${gateId}`,
    );
  } catch (err) {
    check(`Glass-Box Decision Journal valid JSON`, false, err instanceof Error ? err.message : String(err));
  }
}

const missingExecLog = gateTickets
  .filter((t) => !t.executionLog || typeof t.executionLog.durationMin !== "number" || !Number.isFinite(t.executionLog.durationMin) || t.executionLog.durationMin <= 0)
  .map((t) => t.id);
check(`All ${gateId} tickets have valid executionLog (durationMin > 0)`, missingExecLog.length === 0, missingExecLog.length ? `Missing/invalid durationMin: ${missingExecLog.join(", ")}` : "Complete");

function checkVerificationReceipt(stageLabel) {
  const receiptsPath = path.join(repoRoot, ".cto-memory/reports/verification-receipts.json");
  const headRes = runGit(["rev-parse", "HEAD"]);
  const currentHead = headRes.ok ? headRes.out.trim() : "";
  if (!fs.existsSync(receiptsPath)) {
    check(`${stageLabel} verification receipt on current HEAD (cto-flow.mjs verify)`, false, "Missing .cto-memory/reports/verification-receipts.json — run: node .cto-kit/scripts/cto-flow.mjs verify --cmd \"<test/build cmd>\"");
    return;
  }
  try {
    const data = JSON.parse(fs.readFileSync(receiptsPath, "utf8"));
    const list = Array.isArray(data?.receipts) ? data.receipts : [];
    const valid = list.filter((r) => r && r.headSha === currentHead && r.exitCode === 0 && r.cleanTree === true && typeof r.command === "string" && r.command.trim().length > 0);
    check(
      `${stageLabel} verification receipt on current HEAD (cto-flow.mjs verify)`,
      valid.length > 0,
      valid.length > 0
        ? `${valid.length} passing clean-tree receipt(s) for HEAD ${currentHead.slice(0, 7)}`
        : `No passing clean-tree receipt for HEAD ${currentHead.slice(0, 7)} (found ${list.length} total) — re-run cto-flow.mjs verify after committing`,
    );
  } catch (err) {
    check(`${stageLabel} verification receipt valid JSON`, false, err instanceof Error ? err.message : String(err));
  }
}

const missingArtifacts = [];
for (const t of gateTickets) {
  const expected = Array.isArray(t.expectedArtifacts) ? t.expectedArtifacts : [];
  const producedList = (Array.isArray(t.artifacts) ? t.artifacts : []).map((a) => String(typeof a === "string" ? a : a?.path || "").replace(/\\/g, "/").replace(/^\.\//, "")).filter(Boolean);
  const produced = new Set(producedList);
  if (expected.length === 0) {
    missingArtifacts.push(`${t.id}:(empty expectedArtifacts)`);
    continue;
  }
  for (const art of expected) {
    const p = typeof art === "string" ? art : art?.path;
    if (!p) continue;
    const normP = String(p).replace(/\\/g, "/").replace(/^\.\//, "");
    if (normP.includes("*")) {
      const re = globToRegex(normP);
      if (!producedList.some((x) => re.test(x))) missingArtifacts.push(`${t.id}:no-matching-artifact(${p})`);
    } else if (!produced.has(normP)) {
      missingArtifacts.push(`${t.id}:not-in-artifacts(${p})`);
    }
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

// Deterministic artifact compilation & syntax validation (JSON, JS, HTML <script>, Mermaid v11)
{
  const checkArtifactsScript = path.join(path.dirname(new URL(import.meta.url).pathname), "check-artifacts.mjs");
  try {
    const out = execFileSync(process.execPath, [checkArtifactsScript, "--repo", repoRoot], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    check("All generated artifacts compile cleanly (JSON, JS, HTML <script>, Mermaid v11)", true, out || "Clean");
  } catch (err) {
    const msg = String(err?.stderr || err?.stdout || err?.message || "failed").trim().split("\n").filter((l) => l.includes("[FAIL]")).join("; ");
    check("All generated artifacts compile cleanly (JSON, JS, HTML <script>, Mermaid v11)", false, msg || "Run node .cto-kit/scripts/check-artifacts.mjs");
  }
}

// Stage-specific deterministic governance checks
if (gateId === "G-1") {
  checkFeatureBranch(baseBranch);
  if (track === "B") {
    const atlFiles = findAtlFiles();
    check("ATL fitness test exists", atlFiles.length > 0, atlFiles.length ? atlFiles.join(", ") : "Missing architecture/boundaries test file");
    if (atlFiles.length > 0) {
      const headFiles = new Set(runGit(["ls-tree", "-r", "--name-only", "HEAD"]).out.split("\n").filter(Boolean));
      const uncommitted = atlFiles.filter((f) => !headFiles.has(f));
      check("G-1 ATL baseline committed to HEAD", uncommitted.length === 0, uncommitted.length ? `Commit ATL baseline to HEAD: ${uncommitted.join(", ")}` : "Committed in HEAD");
      const hasRealAssertions = atlFiles.some((f) => /\b(?:expect|assert|assertEquals|assertTrue|assertFalse|assertThat|assert_eq|assert_ne|toBe|toEqual|toThrow|toContain|toMatch|toHaveLength)\s*\(|assert\s+\S|\bt\.(?:Fatal|Fatalf|Error|Errorf)\s*\(/i.test(readText(f)));
      check("G-1 ATL test contains executable assertions", hasRealAssertions, hasRealAssertions ? "Verified assertions" : "ATL test file has no real assertion calls");
    }
    checkVerificationReceipt("G-1");
    const auditTickets = gateTickets.filter((t) => t.type === "audit");
    check("G-1 has >= 3 atomic audit tickets (Code/CI/ATL, Docs/DX/UI, Security/AI)", auditTickets.length >= 3, `${auditTickets.length} audit ticket(s)`);
    const secAuditText = readText(".cto-memory/reports/audit-security.md");
    check("G-1 security audit report (.cto-memory/reports/audit-security.md >= 60 chars)", secAuditText.trim().length >= 60, `len=${secAuditText.trim().length}`);
    const rulesMatrix = Array.isArray(ledger?.rulesMatrix) ? ledger.rulesMatrix : [];
    const hasStrictnessRule = rulesMatrix.some((r) => /(?:strict|type[- ]?safety|contract|anti[- ]?pattern|\bany\b|enum|switch|exhaustiv|dto|design\s+pattern|inline\s+style)/i.test(String(r?.rule || "")));
    check(
      "G-1 Docs vs CI rulesMatrix[] populated & includes strictness/contract/anti-pattern rule",
      rulesMatrix.length > 0 && hasStrictnessRule,
      rulesMatrix.length === 0
        ? "0 rule(s) audited"
        : !hasStrictnessRule
          ? `${rulesMatrix.length} rule(s), but missing strictness/contract/anti-pattern rule in rulesMatrix[]`
          : `${rulesMatrix.length} rule(s) audited (incl. strictness/anti-pattern)`,
    );
    const findingsArr = Array.isArray(ledger?.findings) ? ledger.findings : [];
    const hasDocFinding = findingsArr.some((f) => /doc|context/i.test(String(f?.area || "")));
    const ticketIdSet = new Set(tickets.map((t) => t.id));
    const unlinkedFindings = findingsArr
      .filter((f) => typeof f?.ticketId !== "string" || !ticketIdSet.has(f.ticketId))
      .map((f) => f?.id || "?");
    check(
      "G-1 Production Readiness findings[] populated, includes doc-audit & links to ledger tickets",
      findingsArr.length > 0 && hasDocFinding && unlinkedFindings.length === 0,
      findingsArr.length === 0
        ? "0 findings recorded"
        : !hasDocFinding
          ? "Missing doc-audit finding (area matching Documentation/Context)"
          : unlinkedFindings.length
            ? `Finding(s) missing valid ticketId in ledger.tickets[]: ${unlinkedFindings.join(", ")}`
            : `${findingsArr.length} finding(s) linked to tickets`,
    );
    const g1GateSha = gatesArr.find((g) => g.id === "G-1")?.baselineSha;
    check("G-1 gates[G-1].baselineSha recorded & valid git ref", verifyGitRef(g1GateSha), g1GateSha ? `sha=${g1GateSha}` : "Missing gates[G-1].baselineSha");
  }
  check("Shared project-context.md exists", artifactExistsNonEmpty(".cto-memory/shared/project-context.md"), ".cto-memory/shared/project-context.md");
  const ctxText = readText(".cto-memory/shared/project-context.md");
  if (track === "B") {
    const hasCodeRoots = /(?:code\s+roots?|director(?:y|ies)|module\s+map|file\s+structure|monorepo)/i.test(ctxText);
    const hasCiAudit = /(?:\bci\b|workflow|\.github\/workflows|npm\s+audit|supply[- ]chain)/i.test(ctxText);
    const hasDocAudit = /(?:doc(?:umentation)?[- ]audit|doc\s+freshness|stale\s+docs?|documentation\s+gaps?|readme)/i.test(ctxText);
    const hasStrictnessAudit = /(?:strict(?:ness)?|anti[- ]?pattern|contract|type[- ]?safety|exhaustiv|design\s+pattern|dto|\bany\b|tsconfig|mypy)/i.test(ctxText);
    check(
      "G-1 project-context.md documents Code Roots, CI/Supply-Chain, Documentation & Strictness/Anti-Pattern audit",
      ctxText.length >= 100 && hasCodeRoots && hasCiAudit && hasDocAudit && hasStrictnessAudit,
      `len=${ctxText.length}, codeRoots=${hasCodeRoots}, ci=${hasCiAudit}, docAudit=${hasDocAudit}, strictness=${hasStrictnessAudit}`,
    );
  }
  if (hasWebUi) {
    const uiSec = extractMarkdownSection(ctxText, /ui\s*(?:&|\/|and)?\s*design[- ]?system|frontend\s+styling|design\s+system/i);
    const hasSubstance = uiSec.length >= 30 && !/^(?:n\/a|none|todo|no\s+(?:audit|ui)\s+needed)/i.test(uiSec);
    check(
      "UI & Design-System audit section recorded in project-context.md",
      hasSubstance,
      hasSubstance ? `## UI & Design System (${uiSec.length} chars)` : "Missing substantive ## UI & Design System section (>= 30 chars) in .cto-memory/shared/project-context.md",
    );
  }
  const g1Gate = gatesArr.find((g) => g.id === "G-1");
  const g1InitRes = checkTwoPhaseHitl(g1Gate, "G-1", "init", "G-1 Ledger Init HITL approved (two-phase request-hitl -> approve-hitl)");
  const g1AuditRes = checkTwoPhaseHitl(g1Gate, "G-1", "gate", "G-1 Audit & Backlog HITL approved (two-phase request-hitl -> approve-hitl)");
  if (g1InitRes.ok && g1AuditRes.ok && Date.parse(g1InitRes.appAt) > Date.parse(g1AuditRes.appAt)) {
    check(
      "G-1 HITL checkpoints chronological (initApprovedAt <= hitlApprovedAt)",
      false,
      `initApprovedAt (${g1InitRes.appAt}) > hitlApprovedAt (${g1AuditRes.appAt})`,
    );
  }
}

function runAntiCheatAndHygieneChecks() {
  const atlFiles = findAtlFiles();
  if (track === "B") {
    check("ATL fitness test present (not deleted/cleared)", atlFiles.length > 0, atlFiles.length ? atlFiles.join(", ") : "ATL test file missing or profile.atlPaths cleared");
  }
  if (atlFiles.length > 0) {
    const g1Gate = gatesArr.find((g) => g.id === "G-1");
    const g1Passed = g1Gate?.status === "PASSED";
    const g1BaselineSha = verifyGitRef(g1Gate?.baselineSha) ? g1Gate.baselineSha : null;
    if (!baseBranch && !g1BaselineSha) {
      check("Anti-Cheat: base branch resolvable for ATL diff", false, "Set valid projectProfile.baseBranch, gates[G-1].baselineSha, or pass --base <branch>");
    } else {
      const baselineEntries = new Set();
      const currentEntries = new Set();
      const uncheckedNewAtl = [];
      for (const f of atlFiles) {
        let baselineContent = null;
        if (g1BaselineSha) {
          const g1Blob = runGit(["show", `${g1BaselineSha}:${f}`]);
          if (g1Blob.ok) baselineContent = g1Blob.out;
        }
        if (baselineContent === null && baseBranch) {
          const baseBlob = runGit(["show", `${baseBranch}:${f}`]);
          if (baseBlob.ok) {
            baselineContent = baseBlob.out;
          } else if (!g1Passed) {
            const firstCommit = runGit(["log", "--reverse", "--format=%H", `${baseBranch}..HEAD`, "--", f]);
            const sha = firstCommit.ok ? firstCommit.out.split("\n")[0] : "";
            if (sha) {
              const firstBlob = runGit(["show", `${sha}:${f}`]);
              if (firstBlob.ok) baselineContent = firstBlob.out;
            }
          }
        }
        if (baselineContent === null) {
          // Post-G-1 newly added ATL files must have 0 new allowlist entries (baseline = empty set)
          if (!g1Passed) uncheckedNewAtl.push(f);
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

  // Per-project tsconfig coverage: recursively load references for root & workspace tsconfigs
  if (exists("tsconfig.json")) {
    const nonAppRoots = new Set([...DEFAULT_NON_APP_TS_ROOTS, ...(Array.isArray(profile.ignoreTsRoots) ? profile.ignoreTsRoots : [])]);
    const rootCfg = loadTsConfig("tsconfig.json");
    if (!rootCfg.ok) {
      check("tsconfig.json valid JSONC", false, rootCfg.error);
    } else {
      const configs = [];
      const visitedPaths = new Set();
      let refErr = null;
      const collectConfig = (relPath) => {
        const norm = relPath.replace(/\\/g, "/").replace(/^\.\//, "");
        if (visitedPaths.has(norm) || !exists(norm)) return;
        visitedPaths.add(norm);
        const cfg = loadTsConfig(norm);
        if (!cfg.ok) { refErr = cfg.error; return; }
        configs.push(cfg);
        for (const ref of cfg.references) {
          const p = ref?.path;
          if (!p) continue;
          const baseDir = path.posix.dirname(norm);
          const joined = path.posix.join(baseDir, p);
          const target = joined.endsWith(".json") ? joined : `${joined.replace(/\/$/, "")}/tsconfig.json`;
          collectConfig(target);
        }
      };
      collectConfig("tsconfig.json");
      // Also collect workspace package tsconfigs (Turborepo/pnpm/Nx)
      const wsTsConfigs = repoFiles.filter((f) => f !== "tsconfig.json" && f.endsWith("/tsconfig.json"));
      for (const wsCfg of wsTsConfigs) collectConfig(wsCfg);
      // Drop root base config if it has files:[] or if workspace configs exist and root has no explicit include
      const effectiveConfigs = configs.filter((c, idx) => {
        if (idx !== 0) return true;
        if (Array.isArray(c.files) && c.files.length === 0 && c.include.length === 0) return false;
        if (wsTsConfigs.length > 0 && c.include.length === 0 && c.references.length === 0) return false;
        return true;
      });
      if (refErr) {
        check("tsconfig.json references valid JSONC", false, refErr);
      } else {
        const uncovered = new Set();
        for (const f of repoFiles) {
          if (!/\.(?:ts|tsx)$/.test(f) || !f.includes("/")) continue;
          if (/\.(?:test|spec|stories)\.(?:ts|tsx)$|\.d\.ts$|\/__tests__\//i.test(f)) continue;
          const top = f.split("/")[0];
          if (nonAppRoots.has(top)) continue;
          const coveredByAny = effectiveConfigs.some((cfg) => tsConfigCoversFile(cfg, f));
          if (!coveredByAny) uncovered.add(top);
        }
        check("tsconfig.json covers all app TS roots (per-project include/exclude)", uncovered.size === 0, uncovered.size ? `Uncovered/excluded: ${[...uncovered].join(", ")}` : "Covered");
      }
    }
  }

  const allowedDbFiles = new Set(Array.isArray(profile.allowedDbFiles) ? profile.allowedDbFiles : []);
  const trackedDbFiles = runGit(["ls-files"]).out
    .split("\n")
    .filter((f) => f && !allowedDbFiles.has(f) && /\.(?:db|sqlite|sqlite3|db-wal|db-shm)$/i.test(f) && !/fixture|mock|test/i.test(f));
  check("No production SQLite database files tracked in git", trackedDbFiles.length === 0, trackedDbFiles.length ? `Tracked DB files: ${trackedDbFiles.join(", ")}` : "Clean");

  const g1GateForDiff = gatesArr.find((g) => g.id === "G-1");
  const diffBase = verifyGitRef(g1GateForDiff?.baselineSha) ? g1GateForDiff.baselineSha : baseBranch;
  const { changedUiFiles, addedInlineStyleHits } = inspectUiGitDiff(diffBase);

  if (profile.hasWebUi === false) {
    check(
      "Anti-Cheat: hasWebUi=false matches git diff (no prod UI files modified)",
      changedUiFiles.length === 0,
      changedUiFiles.length ? `Modified prod UI files despite hasWebUi=false: ${changedUiFiles.join(", ")}` : "No prod UI files modified",
    );
  } else if (hasWebUi) {
    if (profile.uiScreensChanged === false) {
      check(
        "Anti-Cheat: uiScreensChanged=false matches git diff (no prod UI files modified)",
        changedUiFiles.length === 0,
        changedUiFiles.length ? `Modified UI files despite uiScreensChanged=false: ${changedUiFiles.join(", ")}` : "No prod UI files modified",
      );
    }
    const contractsText = readText(".cto-memory/shared/contracts.md");
    if (contractsText && evaluateUiContract(contractsText).bansInlineStyles) {
      check(
        "UI Design-System Anti-Cheat: zero newly added inline style={{...}} in prod UI diff",
        addedInlineStyleHits.length === 0,
        addedInlineStyleHits.length ? `New inline style added in: ${addedInlineStyleHits.join(", ")}` : "Clean (0 new inline style objects)",
      );
    }
  }
  if (diffBase) {
    const isTestOrInternal = (rel) =>
      rel.startsWith(".cto-memory/") ||
      rel.startsWith(".cto-kit/") ||
      /\.d\.ts$/i.test(rel) ||
      /(?:\.(?:test|spec)\.[A-Za-z0-9]+|_test\.(?:go|py|rs|ts|js)|(?:^|\/)test_[^/]+\.py)$/i.test(rel);

    const addedFilesRes = runGit(["diff", "--name-only", "--diff-filter=A", `${diffBase}...HEAD`]);
    if (addedFilesRes.ok && addedFilesRes.out) {
      const godFiles = [];
      for (const rel of addedFilesRes.out.split("\n").map((s) => s.trim()).filter(Boolean)) {
        if (isTestOrInternal(rel)) continue;
        if (!/\.(?:ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|swift|cs)$/i.test(rel)) continue;
        const lines = readText(rel).split("\n").length;
        if (lines > 350) godFiles.push(`${rel}(${lines}L)`);
      }
      check("Code Quality: zero newly added prod source files > 350 LOC", godFiles.length === 0, godFiles.length ? `God-file(s) > 350 LOC: ${godFiles.join(", ")}` : "All newly added prod files <= 350 LOC");
    }

    const diffRes = runGit(["diff", "-U0", `${diffBase}...HEAD`]);
    if (diffRes.ok && diffRes.out) {
      const typeEscapeHits = [];
      let curFile = "";
      for (const rawLine of diffRes.out.split("\n")) {
        if (rawLine.startsWith("+++ b/")) {
          curFile = rawLine.slice(6).trim();
          continue;
        }
        if (!curFile || isTestOrInternal(curFile) || !rawLine.startsWith("+") || rawLine.startsWith("+++")) continue;
        const code = rawLine.slice(1);
        const trimmed = code.trim();
        if (/\.(?:ts|tsx|js|jsx|mjs|cjs)$/i.test(curFile)) {
          if (/@ts-(?:ignore|nocheck)\b/.test(trimmed)) {
            typeEscapeHits.push(`${curFile}(@ts-ignore/nocheck)`);
          } else if (!trimmed.startsWith("//") && !trimmed.startsWith("*") && (/(?::\s*any\b|\bas\s+any\b|<any>)/.test(code))) {
            typeEscapeHits.push(`${curFile}(any)`);
          }
        } else if (/\.py$/i.test(curFile)) {
          if (/#\s*type:\s*ignore\s*$/.test(trimmed)) {
            typeEscapeHits.push(`${curFile}(bare type: ignore)`);
          }
        }
      }
      const uniqueHits = [...new Set(typeEscapeHits)];
      check(
        "Contract Strictness: zero newly added type escapes (any / @ts-ignore / bare type: ignore) in prod diff",
        uniqueHits.length === 0,
        uniqueHits.length ? `Type-escape anti-pattern(s): ${uniqueHits.join(", ")}` : "Clean (0 new type escapes)",
      );

      const localeDictHits = [];
      let nlFile = "";
      for (const rawLine of diffRes.out.split("\n")) {
        if (rawLine.startsWith("+++ b/")) {
          nlFile = rawLine.slice(6).trim();
          continue;
        }
        if (!nlFile || isTestOrInternal(nlFile) || !rawLine.startsWith("+") || rawLine.startsWith("+++")) continue;
        if (/(?:^|\/)(?:locales?|i18n|l10n|dictionaries|textPolicy)(?:\/|\.|$)/i.test(nlFile)) continue;
        if (!/\.(?:ts|tsx|js|jsx|mjs|cjs|py)$/i.test(nlFile)) continue;
        const trimmed = rawLine.slice(1).trim();
        if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("#")) continue;
        const hasRegexAlt = /\/(?:\(\?:|\(\?<|\^|\\p\{)[^/\n]*\|[^/\n]*\/[dgimsuvy]*/.test(trimmed);
        if (!hasRegexAlt) continue;
        const mixedScripts = /[a-zA-Z]{2,}.*[\u0400-\u04FF\u0600-\u06FF\u4E00-\u9FFF]{2,}|[\u0400-\u04FF\u0600-\u06FF\u4E00-\u9FFF]{2,}.*[a-zA-Z]{2,}/.test(trimmed);
        const wordAlts = (trimmed.match(/\|[a-zA-Z\u0400-\u04FF]{2,}/g) || []).length;
        if (mixedScripts || wordAlts >= 10) {
          localeDictHits.push(nlFile);
        }
      }
      const uniqueNlHits = [...new Set(localeDictHits)];
      check(
        "Locale & NL Hygiene: zero hardcoded multi-locale or bloated word-list regexes in domain services",
        uniqueNlHits.length === 0,
        uniqueNlHits.length
          ? `Extract NL/locale rules into declarative locales/ + Strategy/Factory port: ${uniqueNlHits.join(", ")}`
          : "Clean (0 hardcoded multi-locale service regexes)",
      );
    }
  }
  if (hasAiPipeline) {
    const promptContractDeferred = tickets.some(
      (t) => t.status === "BACKLOG" && /prompt[-_ ]?builder|PROMPT_VERSION|normalizeUntrustedText/i.test(`${t.title || ""} ${t.description || ""}`),
    );
    const prodFiles = runGit(["ls-files"])
      .out.split("\n")
      .filter((f) => f && !isTestOrInternal(f) && /\.(?:ts|tsx|js|jsx|mjs|cjs|py)$/i.test(f));
    let hasPromptVersion = false;
    let hasSanitizer = false;
    for (const f of prodFiles) {
      const content = readText(f);
      if (/\bPROMPT_VERSION\b/.test(content)) hasPromptVersion = true;
      if (/\bnormalizeUntrustedText\b/.test(content)) hasSanitizer = true;
      if (hasPromptVersion && hasSanitizer) break;
    }
    check(
      "AI Prompt Contract Hygiene: PROMPT_VERSION & normalizeUntrustedText present (or explicitly in BACKLOG)",
      promptContractDeferred || (hasPromptVersion && hasSanitizer),
      promptContractDeferred
        ? "Deferred explicitly in BACKLOG"
        : `PROMPT_VERSION=${hasPromptVersion}, normalizeUntrustedText=${hasSanitizer}`,
    );
  }
}

if (gateId === "G-2") {
  checkFeatureBranch(baseBranch);
  const intakeTickets = gateTickets.filter((t) => t.type === "intake");
  const hasPoHandoff = intakeTickets.some((t) =>
    (Array.isArray(t.handoffs) ? t.handoffs : []).some((h) => {
      const fromPo = /product[-_ ]?owner|user|stakeholder/i.test(String(h?.from || ""));
      const answeredStatus = /^(?:ANSWERED|APPROVED|DONE|OK|CONFIRMED)$/i.test(String(h?.status || "").trim());
      return fromPo && answeredStatus;
    }),
  );
  const intakeQaText = readText(".cto-memory/reports/intake-qa.md");
  const contextSec = extractMarkdownSection(intakeQaText, /Pre-Intake\s+Context|Context\s+Brief/i);
  const contextInlineMatch = intakeQaText.match(/(?:^|\n)\s*(?:[-*]\s*)?\*{0,2}Context\s*:\*{0,2}\s*([^\n]+)/i);
  const contextBody = (contextSec || (contextInlineMatch ? contextInlineMatch[1] : "")).replace(/^[-*#\s]+/, "").trim();
  const contextDismissive = /^(?:none|n\/a|tbd|pending|not applicable)\b/i.test(contextBody);
  const hasContextBrief = contextBody.length >= 30 && !contextDismissive;
  const hasQaPairs = /(?:\bQ1\b|Question\s*1|##\s*Questions)/i.test(intakeQaText) && /\b(?:Answer|Selected|Decision)\s*:\s*\S+/i.test(intakeQaText);
  const assumptionsSec = extractMarkdownSection(intakeQaText, /Assumptions|Gray\s+Areas|Edge\s+Cases/i);
  const assumptionBullets = (intakeQaText.match(/(?:^|\n)\s*[-*]\s*\*?\*?A\d+\b[^\n]{15,}/gi) || []).join("\n");
  const assumptionsBody = (assumptionsSec || assumptionBullets).trim();
  const assumptionsDismissive = /^(?:none|n\/a|tbd|not applicable|no assumptions)\b/i.test(assumptionsBody.replace(/^[-*#\s]+/, ""));
  const hasAssumptions = assumptionsBody.length >= 20 && !assumptionsDismissive;
  const qaHasPlaceholder = /<(?:user answer|pending|TBD)>|\b(?:Context|Answer|Selected|Decision)\s*:\s*(?:TBD|N\/A|pending|none)\b/i.test(intakeQaText);
  check(
    "G-2 PM Intake Q&A ticket with product-owner/user handoff",
    intakeTickets.length > 0 && hasPoHandoff,
    intakeTickets.length === 0
      ? "Missing type=\"intake\" ticket in G-2"
      : hasPoHandoff
        ? `${intakeTickets[0].id} answered by product-owner/user`
        : "Intake ticket handoffs[] missing answered response from product-owner/user",
  );
  check(
    "G-2 Interactive Intake Q&A artifact with Pre-Intake Context & Gray Areas / Explicit Assumptions (.cto-memory/reports/intake-qa.md)",
    intakeQaText.length >= 60 && hasContextBrief && hasQaPairs && hasAssumptions && !qaHasPlaceholder,
    !intakeQaText
      ? "Missing .cto-memory/reports/intake-qa.md"
      : `len=${intakeQaText.length}, contextBrief=${hasContextBrief}, qaPairs=${hasQaPairs}, assumptionsLen=${assumptionsBody.length}, dismissive=${assumptionsDismissive}, placeholder=${qaHasPlaceholder}`,
  );

  // PM-authored intake-brief.json schema, briefHash parity, full Q* coverage, chronology & PM tech-debt triage
  const intakeBriefAbs = path.join(repoRoot, ".cto-memory/reports/intake-brief.json");
  const briefCheck = loadAndValidateIntakeBrief(intakeBriefAbs, { ledger });
  let g2HitlState = null;
  try {
    const hsPath = path.join(repoRoot, ".cto-memory/reports/hitl-state.json");
    if (fs.existsSync(hsPath)) g2HitlState = JSON.parse(fs.readFileSync(hsPath, "utf8"));
  } catch { /* handled by verifyHitlCheckpoint */ }
  const intakeCp = g2HitlState?.checkpoints?.["G-2:intake"] || null;
  const expectedBriefHash = intakeCp?.briefHash || null;
  const briefHashMatches = !expectedBriefHash || (briefCheck.hash && briefCheck.hash === expectedBriefHash);
  check(
    "G-2 PM-authored Intake Brief (.cto-memory/reports/intake-brief.json) valid & matches HITL #2a hash",
    briefCheck.ok && briefHashMatches,
    !briefCheck.ok
      ? briefCheck.errors.join("; ")
      : briefHashMatches
        ? `Round ${briefCheck.round}, authoredBy=${briefCheck.authoredBy}, questions=[${briefCheck.questionIds.join(",")}]`
        : `intake-brief.json modified after HITL #2a approval (expected hash ${expectedBriefHash.slice(0, 12)}, got ${(briefCheck.hash || "").slice(0, 12)})`,
  );

  const expectedQIds = Array.isArray(intakeCp?.rounds) && intakeCp.rounds.length
    ? [...new Set(intakeCp.rounds.flatMap((r) => Array.isArray(r?.questionIds) ? r.questionIds : []))]
    : briefCheck.questionIds;
  if (expectedQIds.length > 0) {
    const missingQs = expectedQIds.filter((qid) => !new RegExp(`\\b${qid}\\b`, "i").test(intakeQaText));
    const answerMatches = (intakeQaText.match(/\b(?:Answer|Selected|Decision)\s*:\s*\S+/gi) || []).length;
    check(
      "G-2 intake-qa.md records answers for every HITL #2a question",
      missingQs.length === 0 && answerMatches >= expectedQIds.length,
      missingQs.length > 0
        ? `Missing question(s) in intake-qa.md: ${missingQs.join(", ")}`
        : answerMatches < expectedQIds.length
          ? `Found ${answerMatches} answer(s) for ${expectedQIds.length} intake question(s)`
          : `All ${expectedQIds.length} question(s) answered (${expectedQIds.join(", ")})`,
    );
  }

  const techBriefAbs = path.join(repoRoot, ".cto-memory/reports/tech-decision-brief.json");
  if (fs.existsSync(techBriefAbs)) {
    const tdCheck = loadAndValidateTechDecisionBrief(techBriefAbs, { ledger });
    const tdCp = g2HitlState?.checkpoints?.["G-2:tech-design"] || null;
    const tdHashOk = !tdCp?.briefHash || (tdCheck.hash && tdCheck.hash === tdCp.briefHash);
    const tdApproved = Boolean(tdCp && tdCp.approvedAt);
    check(
      "G-2 Human-as-CTO Technical Decision Brief (.cto-memory/reports/tech-decision-brief.json — D1..D4 & Topology Ticket)",
      tdCheck.ok && tdHashOk && tdApproved,
      !tdCheck.ok
        ? tdCheck.errors.join("; ")
        : !tdApproved
          ? "Missing approved G-2:tech-design HITL checkpoint in hitl-state.json"
          : !tdHashOk
            ? "tech-decision-brief.json modified after Human CTO sign-off"
            : `Approved (${tdCp.challengeId}), recommended=${tdCheck.recommendedOptionId}, topologyTicket=${tdCheck.targetTopologyTicketId || "none"}`,
    );
  }

  const hasBacklogDebt = (Array.isArray(ledger?.tickets) ? ledger.tickets : []).some((t) => t && t.status === "BACKLOG");
  if (hasBacklogDebt) {
    const triageSec = extractMarkdownSection(intakeQaText, /(?:Autonomous\s+PM\s+)?Tech[- ]?Debt\s+Triage/i);
    check(
      "G-2 intake-qa.md includes Autonomous PM Tech-Debt Triage (Now vs Next/Later)",
      triageSec.length >= 40,
      triageSec.length >= 40 ? `Present (${triageSec.length} chars)` : "Missing ## Autonomous PM Tech-Debt Triage section despite BACKLOG tickets in ledger.json",
    );
  }

  const intakeApprovedMs = intakeCp?.approvedAt ? Date.parse(intakeCp.approvedAt) : NaN;
  const nonIntakeG2 = gateTickets.filter((t) => t.type !== "intake");
  if (!Number.isNaN(intakeApprovedMs) && nonIntakeG2.length > 0) {
    const premature = nonIntakeG2.filter((t) =>
      (Array.isArray(t.handoffs) ? t.handoffs : []).some((h) => h?.at && !Number.isNaN(Date.parse(h.at)) && Date.parse(h.at) < intakeApprovedMs),
    );
    check(
      "G-2 Chronology: SPEC/ARCHITECTURE tickets started only after HITL #2a approval",
      premature.length === 0,
      premature.length === 0
        ? `All ${nonIntakeG2.length} downstream G-2 ticket(s) started after ${intakeCp.approvedAt}`
        : `Ticket(s) started before HITL #2a approval: ${premature.map((t) => t.id).join(", ")}`,
    );
  }

  const specText = readText("docs/SPEC.md");
  const specActive = specNoOutOfScope;
  const g2ExpectedArch = gateTickets
    .flatMap((t) => (Array.isArray(t.expectedArtifacts) ? t.expectedArtifacts : []))
    .map((a) => String(typeof a === "string" ? a : a?.path || "").replace(/\\/g, "/").replace(/^\.\//, ""))
    .find((p) => /^docs\/ARCHITECTURE(?:\.[^/]+)?\.md$/i.test(p));
  const archCandidate = g2ExpectedArch
    || repoFiles.find((f) => /^docs\/ARCHITECTURE\.[^/]+\.md$/i.test(f))
    || "docs/ARCHITECTURE.md";
  const archText = readText(archCandidate);
  const specLines = specText ? specText.split("\n").length : 0;
  const archLines = archText ? archText.split("\n").length : 0;
  const specIsTemplate = /<(?:Feature \/ Task Name|e\.g\.,|configurable from|business problem|user roles?|concrete observable behavior|starting state|step 1 -> step 2|route or query param|existing CSS tokens|screen-1|precondition|observable outcome|invariants, latency budgets|partial\/chunked delivery|explicitly name what is strictly guaranteed)/i.test(specText);
  const archIsTemplate = /<(?:Feature \/ System Increment|detected language|Brownfield Production Increment|existing DB, queue|dir|External API \/ DB|e\.g\., 5s timeout|explicit behavior|idempotencyKey \/ tx|state whether checks run pre-delivery|current boundary \+ production gap|scrubbing before logs|structured latency|Adapter A ->|tracked in \.cto-memory)/i.test(archText);
  const specUcsForPlan = [...new Set((specActive.match(/\bUC-\d+\b/gi) || []).map((id) => id.toUpperCase()))];
  const verPlanPath = path.join(repoRoot, ".cto-memory/reports/verification-plan.json");
  const verPlanLoaded = loadJsonFileSafe(verPlanPath);
  if (!verPlanLoaded.missing || specUcsForPlan.length > 0) {
    const planRes = verPlanLoaded.missing
      ? { ok: false, errors: ["Missing .cto-memory/reports/verification-plan.json (Testability by Design: declare externalDeps, plannedVerificationMode, requiresUiVisual & testabilityEnabler for every UC-* before G-3)"] }
      : verPlanLoaded.error
        ? { ok: false, errors: [verPlanLoaded.error] }
        : validateVerificationPlan(verPlanLoaded.data, { specUcs: specUcsForPlan });
    check(
      "G-2 Testability by Design: Verification & External-Dependency Plan (.cto-memory/reports/verification-plan.json)",
      planRes.ok,
      planRes.ok ? `Covers ${specUcsForPlan.length || planRes.ucMap.size} UC-* journey(s)` : planRes.errors.join("; "),
    );
  }
  const hasFr = /\bFR-1\b/i.test(specActive);
  const nfrSec = extractMarkdownSection(specActive, /Non-Functional|\bNFR\b/i);
  const hasNfr = nfrSec.length >= 15 || /(?:^|\n)\s*[-*]\s*\*?\*?NFR\b[^\n]{10,}/i.test(specActive);
  const hasAc = /\bAC-1\b/i.test(specActive) && /\bGiven\b/i.test(specActive) && /\bWhen\b/i.test(specActive) && /\bThen\b/i.test(specActive);
  const hasUc1Any = /\bUC-1\b/i.test(specActive);
  const edgeLimitsSec = extractMarkdownSection(specActive, /Edge\s+Cases|Non-Guarantees|Anti-Goals/i);
  const edgeLimitsDismissive = /^(?:none|n\/a|tbd|not applicable|no edge cases)\b/i.test(edgeLimitsSec.replace(/^[-*#\s]+/, ""));
  const hasEdgeLimits = edgeLimitsSec.length >= 30 && !edgeLimitsDismissive;
  check(
    "docs/SPEC.md filled (>= 10 lines) with FR-1, UC-1, NFR & Given/When/Then AC-1",
    specLines >= 10 && hasFr && hasUc1Any && hasNfr && hasAc && !specIsTemplate,
    `${specLines} lines, FR-1=${hasFr}, UC-1=${hasUc1Any}, NFR=${hasNfr}, AC-1(G/W/T)=${hasAc}, templatePlaceholder=${specIsTemplate}`,
  );
  check(
    "docs/SPEC.md documents Edge Cases, Anti-Goals & Known Non-Guarantees (Limits)",
    hasEdgeLimits && !specIsTemplate,
    hasEdgeLimits ? `sectionLen=${edgeLimitsSec.length}` : `Missing substantive Edge Cases / Anti-Goals / Known Non-Guarantees section in docs/SPEC.md (len=${edgeLimitsSec.length}, dismissive=${edgeLimitsDismissive})`,
  );
  const contractsTextEarly = readText(".cto-memory/shared/contracts.md");
  const archAndContracts = `${archText}\n${contractsTextEarly}`;
  const orderSec = extractMarkdownSection(archAndContracts, /Order[- ]of[- ]Arrival|Enforcement\s+Boundary|Streaming\s+Race/i);
  const orderInlineMatch = archAndContracts.match(/(?:^|\n)\s*(?:[-*]\s*)?\*{0,2}(?:Order[- ]of[- ]Arrival|Enforcement\s+Boundary|Streaming\s+Race)[^:\n]*:\*{0,2}\s*([^\n]+)/i);
  const orderInlineBody = orderInlineMatch ? orderInlineMatch[1].replace(/^[\s*:`-]+|[\s*`]+$/g, "").trim() : "";
  const orderBody = (orderSec || orderInlineBody).replace(/^[-*#\s]+/, "").trim();
  const orderDismissive = /^(?:none|n\/a|tbd|not applicable)\b/i.test(orderBody);
  const hasOrderBoundary = orderBody.length >= 15 && !orderDismissive;
  check(
    `${archCandidate} filled (>= 10 lines) with Order-of-Arrival / Enforcement Boundary`,
    archLines >= 10 && !archIsTemplate && hasOrderBoundary,
    `${archLines} lines, templatePlaceholder=${archIsTemplate}, orderBoundaryLen=${orderBody.length}, dismissive=${orderDismissive}`,
  );

  if (hasWebUi && profile.uiScreensChanged === false) {
    const featSec = extractMarkdownSection(specActive, /Feature\s+Decomposition/i) || specActive;
    const dataRows = featSec.split("\n").filter((l) => /^\s*(?:\|\s*\*?\*?F-\d+\*?\*?\s*\||[-*]\s*\*?\*?F-\d+\b)/i.test(l));
    const declaresUiFeatureNow = dataRows.some((r) => /(?:user-facing\s+ui|frontend|web\s+ui)/i.test(r) && /\bNow\b/i.test(r));
    check(
      "Anti-Cheat: uiScreensChanged=false consistent with SPEC Feature Decomposition",
      !declaresUiFeatureNow,
      declaresUiFeatureNow ? "docs/SPEC.md declares a Now user-facing UI feature — set uiScreensChanged: true" : "Consistent (backend-only scope)",
    );
  }

  if (uiScreensRequired) {
    const hasFeatureDecomp = /\bF-1\b/.test(specActive);
    const hasUc = /\bUC-1\b/i.test(specActive);
    const uiSpecSec = extractMarkdownSection(specActive, /UI\s*(?:&|\/|and)?\s*Screen|Screen\s+Specification/i);
    const hasUiSpec = uiSpecSec.length >= 30;
    check(
      "docs/SPEC.md includes Feature Decomposition (F-*), User Journeys (UC-*) & UI Screen Spec",
      hasFeatureDecomp && hasUc && hasUiSpec,
      `F-1=${hasFeatureDecomp}, UC-1=${hasUc}, uiSpecLen=${uiSpecSec.length}`,
    );

    const specMockupRefs = [...new Set((specActive.match(/\.cto-memory\/reports\/mockups\/[A-Za-z0-9._/-]+\.html?/gi) || []).map((p) => p.replace(/\\/g, "/")))];
    const mockupsDir = path.join(repoRoot, ".cto-memory/reports/mockups");
    const diskMockups = fs.existsSync(mockupsDir)
      ? fs.readdirSync(mockupsDir).filter((f) => /\.html?$/i.test(f)).map((f) => `.cto-memory/reports/mockups/${f}`)
      : [];
    const validateMockup = (rel) => {
      const full = path.join(repoRoot, rel);
      if (!fs.existsSync(full) || fs.statSync(full).size < 150) return `${rel}(missing/too-small)`;
      const html = readText(rel);
      const hasMarkup = /<(?:!doctype\s+html|html|body|main|section)\b/i.test(html);
      const styleBlocks = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1].trim());
      const hasStyle = styleBlocks.some((s) => s.replace(/\s+/g, "").length >= 12);
      const scriptBlocks = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1].trim());
      const hasInteractive = scriptBlocks.some((s) => s.replace(/\s+/g, "").length >= 12)
        || /\bon(?:click|change|input)\s*=\s*["'][^"']{3,}|data-state\s*=|<details\b|:checked\b/i.test(html);
      const hasBrokenAsset = /<(?:link|script|img)\b[^>]*(?:href|src)\s*=\s*["'](?!https?:|data:|#|mailto:)/i.test(html);
      if (!hasMarkup || !hasStyle || !hasInteractive) return `${rel}(markup=${hasMarkup},style=${hasStyle},interactive=${hasInteractive})`;
      if (hasBrokenAsset) return `${rel}(external root/relative asset breaks file://)`;
      return null;
    };
    const mockupTargets = specMockupRefs.length > 0 ? specMockupRefs : diskMockups;
    const mockupErrors = mockupTargets.map(validateMockup).filter(Boolean);
    const missingRefs = specMockupRefs.filter((r) => !exists(r));
    check(
      "Interactive self-contained HTML mockup(s) in .cto-memory/reports/mockups/*.html",
      mockupTargets.length > 0 && missingRefs.length === 0 && mockupErrors.length === 0,
      mockupTargets.length === 0
        ? "Missing interactive HTML mockup in .cto-memory/reports/mockups/"
        : mockupErrors.length
          ? `Invalid mockup(s): ${mockupErrors.join("; ")}`
          : `${mockupTargets.length} verified mockup(s): ${mockupTargets.join(", ")}`,
    );

    const g2TicketVisualRefs = new Set(
      gateTickets.flatMap((t) => [
        ...(Array.isArray(t.artifacts) ? t.artifacts : []),
        ...(Array.isArray(t.expectedArtifacts) ? t.expectedArtifacts : []),
        ...(typeof t.mockupPath === "string" ? [t.mockupPath] : []),
      ]).map((a) => String(typeof a === "string" ? a : a?.path || "").replace(/\\/g, "/").replace(/^\.\//, "")),
    );
    const linkedMockups = mockupTargets.filter((m) => g2TicketVisualRefs.has(m.replace(/^\.\//, "")));
    const missingMockupLinks = mockupTargets.filter((m) => !g2TicketVisualRefs.has(m.replace(/^\.\//, "")));
    check(
      "G-2 ledger ticket(s) attach all HTML mockup(s) for Ledger Viewer click-through",
      mockupTargets.length > 0 && linkedMockups.length === mockupTargets.length,
      linkedMockups.length === mockupTargets.length && mockupTargets.length > 0
        ? `${linkedMockups.length}/${mockupTargets.length} mockup(s) linked in G-2 tickets`
        : `Unlinked mockup(s) in G-2 tickets: ${missingMockupLinks.join(", ")}`,
    );
  }

  const g2Gate = gatesArr.find((g) => g.id === "G-2");
  const g2IntakeRes = checkTwoPhaseHitl(g2Gate, "G-2", "intake", "G-2 Intake Q&A HITL approved (two-phase request-hitl -> approve-hitl)");
  const g2GateRes = checkTwoPhaseHitl(g2Gate, "G-2", "gate", "G-2 Spec & Mockups HITL approved (two-phase request-hitl -> approve-hitl)");
  if (g2IntakeRes.ok && g2GateRes.ok && Date.parse(g2IntakeRes.appAt) > Date.parse(g2GateRes.appAt)) {
    check("G-2 HITL checkpoints chronological (intakeApprovedAt <= hitlApprovedAt)", false, `intakeApprovedAt (${g2IntakeRes.appAt}) > hitlApprovedAt (${g2GateRes.appAt})`);
  }

  const contracts = readText(".cto-memory/shared/contracts.md");
  const hasHeadings = (contracts.match(/^##\s+/gm) || []).length >= 3;
  const promptContractDeferred = tickets.some(
    (t) => t.status === "BACKLOG" && /prompt[-_ ]?builder|PROMPT_VERSION|normalizeUntrustedText/i.test(`${t.title || ""} ${t.description || ""}`),
  );
  const aiMatrixOk = !hasAiPipeline || (
    /sanitiz|guardrail|pii|injection/i.test(contracts) &&
    /fail-?mode|timeout|fallback|retry|budget/i.test(contracts) &&
    (promptContractDeferred || (
      /\b(?:PromptBuilder|PROMPT_VERSION)\b/.test(contracts) &&
      /\b(?:normalizeUntrustedText|untrusted_input|json_schema|response_format)\b|delimiter/i.test(contracts)
    ))
  );
  const uiContractOk = !uiScreensRequired || evaluateUiContract(contracts).ok;
  const contractLabel = [hasAiPipeline ? "AI" : null, uiScreensRequired ? "UI" : null, "System"].filter(Boolean).join("+");
  check(
    `Frozen contracts in .cto-memory/shared/contracts.md (${contractLabel})`,
    contracts.length >= 120 && hasHeadings && aiMatrixOk && uiContractOk,
    !contracts ? "Missing .cto-memory/shared/contracts.md" : `len=${contracts.length}, headings=${hasHeadings}, aiSafety=${aiMatrixOk}, uiContract=${uiContractOk}`,
  );
}

if (gateId === "G-3") {
  checkFeatureBranch(baseBranch);

  // Check disjoint ownedFiles (including directory prefix & glob overlap) within each parallelGroup
  const batchGroups = new Map();
  for (const t of gateTickets) {
    if (!t.parallelGroup || !Array.isArray(t.ownedFiles)) continue;
    if (!batchGroups.has(t.parallelGroup)) batchGroups.set(t.parallelGroup, []);
    batchGroups.get(t.parallelGroup).push(t);
  }
  const overlaps = [];
  for (const [group, grpTickets] of batchGroups) {
    for (let i = 0; i < grpTickets.length; i++) {
      for (let j = i + 1; j < grpTickets.length; j++) {
        for (const fa of grpTickets[i].ownedFiles) {
          for (const fb of grpTickets[j].ownedFiles) {
            if (pathsOverlap(fa, fb)) overlaps.push(`${group}:${grpTickets[i].id}(${fa})<->${grpTickets[j].id}(${fb})`);
          }
        }
      }
    }
  }
  check("Parallel batch ownedFiles disjoint", overlaps.length === 0, overlaps.length ? `Overlap: ${overlaps.join("; ")}` : "Disjoint");
  if (track === "B") {
    check("Track B docs/SPEC.md present & non-empty for G-3 traceability", Boolean(specNoOutOfScope && specNoOutOfScope.trim().length >= 30), specNoOutOfScope ? `${specNoOutOfScope.length} chars` : "Missing or empty docs/SPEC.md");
  }
  if (track === "B" && specNoOutOfScope) {
    const toText = (v) => (Array.isArray(v) ? v.join(" ") : String(v || ""));
    const specUcsG3 = [...new Set((specNoOutOfScope.match(/\bUC-\d+\b/gi) || []).map((id) => id.toUpperCase()))];
    const specFrsG3 = [...new Set((specNoOutOfScope.match(/\bFR-\d+\b/gi) || []).map((id) => id.toUpperCase()))];
    const assignedUcs = new Set();
    const assignedFrs = new Set();
    const missingMockupPaths = [];
    for (const t of gateTickets) {
      if (Array.isArray(t.ucIds)) {
        for (const id of t.ucIds) assignedUcs.add(String(id).toUpperCase());
      }
      if (Array.isArray(t.frIds)) {
        for (const id of t.frIds) assignedFrs.add(String(id).toUpperCase());
      }
      const mp = typeof t.mockupPath === "string" ? t.mockupPath.trim() : "";
      if (mp && !/^(?:n\/a|none)$/i.test(mp) && !artifactExistsNonEmpty(mp)) {
        missingMockupPaths.push(`${t.id}:${mp}`);
      }
      const blob = `${t.title || ""} ${t.description || ""} ${toText(t.scope)} ${toText(t.acceptanceCriteria)}`;
      for (const m of (blob.match(/\bUC-\d+\b/gi) || [])) assignedUcs.add(m.toUpperCase());
      for (const m of (blob.match(/\bFR-\d+\b/gi) || [])) assignedFrs.add(m.toUpperCase());
    }
    if (specFrsG3.length > 0) {
      const unmappedFr = specFrsG3.filter((f) => !assignedFrs.has(f));
      check(
        "All SPEC FR-* requirements traced to G-3 tickets",
        unmappedFr.length === 0,
        unmappedFr.length ? `Unmapped FR(s): ${unmappedFr.join(", ")}` : `${specFrsG3.length} FR(s) traced`,
      );
    }
    if (specUcsG3.length > 0) {
      const unmappedUc = specUcsG3.filter((u) => !assignedUcs.has(u));
      check(
        "All SPEC UC-* journeys traced to G-3 tickets",
        unmappedUc.length === 0,
        unmappedUc.length ? `Unmapped UC(s): ${unmappedUc.join(", ")}` : `${specUcsG3.length} UC(s) traced`,
      );
    }
    if (missingMockupPaths.length > 0) {
      check("All G-3 ticket mockupPath references exist on disk", false, `Missing: ${missingMockupPaths.join(", ")}`);
    }
  }
  checkD2SlicingCoverage(gateTickets);
  checkFrozenContractSymbolsReachable();
  checkVerificationReceipt("G-3");
  runAntiCheatAndHygieneChecks();
}

if (gateId === "G-4") {
  checkFeatureBranch(baseBranch);
  checkVerificationReceipt("G-4");
  runAntiCheatAndHygieneChecks();
  const openSelfHealing = tickets.filter((t) => t.type === "self-healing" && t.status !== "DONE").map((t) => `${t.id}(${t.status})`);
  check("Zero open self-healing tickets (including BACKLOG)", openSelfHealing.length === 0, openSelfHealing.length ? `Open: ${openSelfHealing.join(", ")}` : "All resolved");

  if (track === "B") {
    const e2eTickets = gateTickets.filter((t) => t.type === "e2e");
    const e2eReportPath = ".cto-memory/reports/e2e-report.md";
    const e2eReportText = readText(e2eReportPath);
    const specUcs = [...new Set((specNoOutOfScope.match(/\bUC-\d+\b/gi) || []).map((id) => id.toUpperCase()))];
    const uncoveredUcs = specUcs.filter((uc) => !evaluateUcInE2eReport(e2eReportText, uc));

    const verPlanAbs = path.join(repoRoot, ".cto-memory/reports/verification-plan.json");
    const e2eEvAbs = path.join(repoRoot, ".cto-memory/reports/e2e-evidence.json");
    const hasVerPlan = fs.existsSync(verPlanAbs);
    const hasE2eEv = fs.existsSync(e2eEvAbs);
    if (hasVerPlan || hasE2eEv) {
      const planLoaded = hasVerPlan ? loadJsonFileSafe(verPlanAbs) : { missing: true, data: null };
      const evLoaded = loadJsonFileSafe(e2eEvAbs);
      let g4HitlState = null;
      try {
        const hsPath = path.join(repoRoot, ".cto-memory/reports/hitl-state.json");
        if (fs.existsSync(hsPath)) g4HitlState = JSON.parse(fs.readFileSync(hsPath, "utf8"));
      } catch { /* ignore */ }
      const evRes = evLoaded.missing
        ? { ok: false, errors: ["Missing .cto-memory/reports/e2e-evidence.json (required when G-2 verification-plan.json exists — prevents silent downgrade of E2E to unit mocks)"] }
        : evLoaded.error
          ? { ok: false, errors: [evLoaded.error] }
          : validateE2eEvidence(evLoaded.data, { repoRoot, specUcs, plan: planLoaded.data, hitlState: g4HitlState, isValidImageFile });
      check(
        "G-4 Honest Multi-Tier E2E Evidence (.cto-memory/reports/e2e-evidence.json — zero silent downgrade)",
        evRes.ok,
        evRes.ok
          ? `${evRes.verifiedCount} UC(s) verified at/above planned mode, ${evRes.waivedCount} explicitly waived via HITL`
          : evRes.errors.join("; "),
      );
    }

    if (uiScreensRequired) {
      const validShots = [];
      const validVideos = [];
      for (const t of e2eTickets) {
        for (const a of (t.artifacts || [])) {
          const p = typeof a === "string" ? a : a?.path || "";
          const norm = p.replace(/\\/g, "/").replace(/^\.\//, "");
          if (!norm || path.isAbsolute(p) || norm.includes("..")) continue;
          const full = path.join(repoRoot, norm);
          if (
            /\.(png|jpg|jpeg|webp|gif)$/i.test(norm) &&
            norm.startsWith(".cto-memory/reports/screenshots/") &&
            isValidImageFile(full)
          ) {
            validShots.push(p);
          } else if (
            /\.(mp4|webm|mov)$/i.test(norm) &&
            (norm.startsWith(".cto-memory/reports/screenshots/") || norm.startsWith(".cto-memory/reports/videos/")) &&
            isValidVideoFile(full)
          ) {
            validVideos.push(p);
          }
        }
      }
      check("Live E2E ticket with verified visual artifact (screenshot/video) in .cto-memory/reports/", e2eTickets.length > 0 && (validShots.length > 0 || validVideos.length > 0),
        (validShots.length || validVideos.length)
          ? `${validShots.length} screenshot(s), ${validVideos.length} video(s) linked in e2e ticket`
          : "Missing e2e ticket or valid screenshot/video (>= 64B) in .cto-memory/reports/screenshots/ or videos/");

      const vis = evaluateVisualAcceptance(e2eReportText);
      const ucOk = specUcs.length > 0 && uncoveredUcs.length === 0;
      check(
        "Live E2E report covers all SPEC UC-* flows & Visual Acceptance",
        e2eReportText.length >= 40 && ucOk && vis.ok,
        !e2eReportText
          ? `Missing ${e2eReportPath}`
          : specUcs.length === 0
            ? "docs/SPEC.md has 0 active UC-* journeys to verify"
            : uncoveredUcs.length
              ? `Uncovered/failing UC(s): ${uncoveredUcs.join(", ")}`
              : !vis.ok
                ? vis.detail
                : `${specUcs.length} UC(s) verified + ${vis.detail}`,
      );
    } else {
      const e2eTicket = e2eTickets.slice(-1)[0];
      check("Live E2E acceptance ticket (non-UI / backend-only mode)", Boolean(e2eTicket), e2eTicket ? `${e2eTicket.id} DONE` : "Missing type=\"e2e\" ticket");
      check(
        "Live E2E report exists & covers active SPEC UC-* flows",
        e2eReportText.length >= 40 && uncoveredUcs.length === 0,
        !e2eReportText
          ? `Missing ${e2eReportPath}`
          : uncoveredUcs.length
            ? `Uncovered/failing UC(s): ${uncoveredUcs.join(", ")}`
            : `${specUcs.length} UC(s) verified in ${e2eReportPath}`,
      );
    }

    const secTicket = gateTickets.filter((t) => t.type === "security").slice(-1)[0];
    const secPass = Boolean(secTicket) &&
      String(secTicket.verdict || "").toUpperCase() === "PASS" &&
      typeof secTicket.blockers === "number" && secTicket.blockers === 0 &&
      typeof secTicket.majors === "number" && secTicket.majors === 0;
    check("Security Red-Team PASS (explicit 0 Blocker/Major)", secPass,
      secTicket ? `${secTicket.id} verdict=${secTicket.verdict}, B:${secTicket.blockers}, M:${secTicket.majors}` : "Missing type=\"security\" ticket");
    const secReportText = readText(".cto-memory/reports/security-report.md");
    const secReportNorm = secReportText.replace(/[*_`]/g, "");
    const secReportConflict = /(?:verdict|status)[^\n]{0,30}\b(?:BLOCK|FAIL|REJECT)\b|\b(?:blockers?|majors?)\s*:\s*[1-9]\d*/i.test(secReportNorm);
    const secReportOk = secReportText.trim().length >= 80 && /\bPASS\b/i.test(secReportNorm) && !secReportConflict;
    check("Security report substantive & matches PASS verdict (.cto-memory/reports/security-report.md)", secReportOk,
      !secReportText ? "Missing .cto-memory/reports/security-report.md" : `len=${secReportText.trim().length}, conflict=${secReportConflict}`);
  }

  const revTicket = gateTickets.filter((t) => t.type === "review").slice(-1)[0];
  const revClean = Boolean(revTicket) &&
    typeof revTicket.blockers === "number" && revTicket.blockers === 0 &&
    typeof revTicket.majors === "number" && revTicket.majors === 0;
  check("Independent Review DONE (explicit 0 Blocker/Major)", revClean,
    revTicket ? `${revTicket.id} (B:${revTicket.blockers}, M:${revTicket.majors})` : "Missing type=\"review\" ticket");
  const revReportText = readText(".cto-memory/reports/review-report.md");
  const revReportNorm = revReportText.replace(/[*_`]/g, "");
  const revReportConflict = /(?:verdict|status)[^\n]{0,30}\b(?:FAIL|REJECT|BLOCK)\b|\b(?:blockers?|majors?)\s*:\s*[1-9]\d*/i.test(revReportNorm);
  const revReportPositive = /\b(?:PASS|PASSED|APPROVE|APPROVED|CLEAN|0\s+blockers?)\b/i.test(revReportNorm);
  const revReportQuality = /(?:solid|dry|pattern|strict|contract|type[- ]?safety|anti[- ]?pattern|dto|enum|switch)/i.test(revReportNorm);
  const revReportOk = revReportText.trim().length >= 80 && revReportPositive && revReportQuality && !revReportConflict;
  check("Review report substantive, checks SOLID/strictness/anti-patterns & matches clean verdict (.cto-memory/reports/review-report.md)", revReportOk,
    !revReportText ? "Missing .cto-memory/reports/review-report.md" : `len=${revReportText.trim().length}, positive=${revReportPositive}, qualityAudit=${revReportQuality}, conflict=${revReportConflict}`);

  const trackedRules = (Array.isArray(ledger?.rulesMatrix) ? ledger.rulesMatrix : [])
    .filter((r) => typeof r?.id === "string" && /^R-\d+$/i.test(r.id.trim()));
  if (trackedRules.length > 0) {
    const complianceSec = extractMarkdownSection(revReportText, /repo\s+rules?\s+compliance|rules?\s+matrix\s+compliance/i);
    const complianceLines = complianceSec.split("\n");
    const missingRuleIds = [];
    const failedRuleIds = [];
    const isLineFailedVerdict = (line) => {
      if (line.includes("|")) {
        const cells = line.split("|").map((c) => c.replace(/[*_`]/g, "").trim());
        return cells.some((c) => /^(?:FAIL|FAILED|VIOLATED|NON[- ]?COMPLIANT)(?:\s*[:\-–—]|$)/i.test(c));
      }
      return /(?:\bverdict\s*:\s*|\bstatus\s*:\s*|^\s*[-*]\s*R-\d+\s*[:\-–—]\s*|\[)(?:FAIL|FAILED|VIOLATED|NON[- ]?COMPLIANT)\b/i.test(line);
    };
    for (const tr of trackedRules) {
      const id = tr.id.trim();
      const idRe = new RegExp(`\\b${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (!idRe.test(complianceSec)) {
        missingRuleIds.push(id);
      } else if (complianceLines.some((line) => idRe.test(line) && isLineFailedVerdict(line))) {
        failedRuleIds.push(id);
      }
    }
    check(
      "G-4 Repo Rules Compliance Matrix covers 100% of ledger.rulesMatrix[] (R-XX) with 0 FAIL",
      complianceSec.length >= 20 && missingRuleIds.length === 0 && failedRuleIds.length === 0,
      complianceSec.length < 20
        ? "Missing ## Repo Rules Compliance section in .cto-memory/reports/review-report.md"
        : missingRuleIds.length > 0
          ? `Missing rule ID(s) in review-report.md: ${missingRuleIds.join(", ")}`
          : failedRuleIds.length > 0
            ? `Failed/violated repo rule(s): ${failedRuleIds.join(", ")}`
            : `${trackedRules.length}/${trackedRules.length} repo rules verified PASS/N/A`,
    );
  }

  const retroTicket = gateTickets.filter((t) => t.type === "retrospective").slice(-1)[0];
  check("Milestone Retrospective ticket DONE", Boolean(retroTicket), retroTicket ? `${retroTicket.id} DONE` : "Missing type=\"retrospective\" ticket");
  const retroText = readText(".cto-memory/reports/retrospective.md");
  check("Retrospective report substantive (.cto-memory/reports/retrospective.md >= 80 chars)", retroText.trim().length >= 80,
    !retroText ? "Missing .cto-memory/reports/retrospective.md" : `len=${retroText.trim().length}`);

  checkCleanGitAndDocs();
  checkFrozenContractSymbolsReachable();
}

if (gateId === "G-5") {
  checkFeatureBranch(baseBranch);
  checkVerificationReceipt("G-5");
  runAntiCheatAndHygieneChecks();
  const openSelfHealing = tickets.filter((t) => t.type === "self-healing" && t.status !== "DONE").map((t) => `${t.id}(${t.status})`);
  check("Zero open self-healing tickets (including BACKLOG)", openSelfHealing.length === 0, openSelfHealing.length ? `Open: ${openSelfHealing.join(", ")}` : "All resolved");

  // Multi-round Bar-Raiser audit trail: every bar-raiser ticket must have its own unique persisted non-empty report artifact
  const brTickets = gateTickets.filter((t) => t.type === "bar-raiser");
  const missingBrReports = [];
  const seenBrReportPaths = new Set();
  const dupBrReports = [];
  for (const bt of brTickets) {
    const reports = (Array.isArray(bt.artifacts) ? bt.artifacts : [])
      .map((a) => String(typeof a === "string" ? a : a?.path || "").replace(/\\/g, "/").replace(/^\.\//, ""))
      .filter((p) => /\.md$/i.test(p));
    const validRep = reports.find((p) => artifactExistsNonEmpty(p) && readText(p).length >= 50);
    if (!validRep) {
      missingBrReports.push(bt.id);
    } else if (seenBrReportPaths.has(validRep)) {
      dupBrReports.push(`${bt.id}:${validRep}`);
    } else {
      seenBrReportPaths.add(validRep);
    }
  }
  check("All Bar-Raiser rounds (<= 3) have unique immutable report artifacts on disk", brTickets.length > 0 && brTickets.length <= 3 && missingBrReports.length === 0 && dupBrReports.length === 0,
    brTickets.length === 0 ? "No type=\"bar-raiser\" tickets" : brTickets.length > 3 ? `${brTickets.length} rounds (> 3 requires HITL escalation)` : missingBrReports.length ? `Missing report for: ${missingBrReports.join(", ")}` : dupBrReports.length ? `Duplicate report path reused: ${dupBrReports.join(", ")}` : `${brTickets.length} unique round(s) archived`);

  const brTicket = brTickets.slice(-1)[0];
  const verdict = String(brTicket?.verdict || "");
  const validCounts = typeof brTicket?.blockers === "number" && typeof brTicket?.majors === "number";
  const passed = Boolean(brTicket) && /^(?:APPROVE|APPROVED|PASS|PASSED|GO|Strong Hire|Hire)$/i.test(verdict) && validCounts && brTicket.blockers === 0 && brTicket.majors === 0;
  check(
    "Latest Zero-Context Bar-Raiser verdict APPROVE/PASS/GO (explicit 0 Blocker/Major)",
    passed,
    brTicket ? `${brTicket.id} verdict=${verdict || "unset"}, B:${brTicket.blockers}, M:${brTicket.majors}` : "Missing type=\"bar-raiser\" ticket",
  );

  // Match latest Bar-Raiser ticket's own report artifact (fallback to bar-raiser-report.md)
  const latestReportRel = (Array.isArray(brTicket?.artifacts) ? brTicket.artifacts : [])
    .map((a) => String(typeof a === "string" ? a : a?.path || ""))
    .find((p) => /\.md$/i.test(p)) || ".cto-memory/reports/bar-raiser-report.md";
  const reportText = readText(latestReportRel);
  const escapedVerdict = verdict.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const verdictLineRe = verdict ? new RegExp(`(?:verdict|status|decision)[^\\n]{0,40}(?<!NO[-\\s]|NOT\\s)\\b${escapedVerdict}\\b`, "i") : null;
  const negativeVerdictRe = /(?:verdict|status|decision)[^\n]{0,30}\b(?:REJECT|BLOCK|NO[- ]GO|NO[- ]HIRE|CONDITIONAL)\b/i;
  const reportFresh = reportText.length >= 50 && (!brTicket || (Boolean(verdictLineRe && verdictLineRe.test(reportText)) && !negativeVerdictRe.test(reportText)));
  check("Latest Bar-Raiser report saved & matches latest verdict", reportFresh, reportFresh ? latestReportRel : `Missing, empty, or conflicting ${latestReportRel}`);

  // Validate CTO Executive Summary (mandatory on Track B; conditional on Track A)
  const hasSummaryTicket = gateTickets.some((t) => (Array.isArray(t.expectedArtifacts) ? t.expectedArtifacts : []).some((a) => String(typeof a === "string" ? a : a?.path || "").includes("cto-summary-data.js")));
  if (track === "B" || hasSummaryTicket || exists(".cto-memory/reports/cto-summary-data.js")) {
    const checkSummaryScript = path.join(path.dirname(new URL(import.meta.url).pathname), "check-summary.mjs");
    try {
      execFileSync(process.execPath, [checkSummaryScript, "--repo", repoRoot], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      check("CTO Executive Summary validated (grounded data + 3 Mermaid tabs + i18n parity)", true, ".cto-memory/reports/cto-summary.html");
    } catch (err) {
      const msg = String(err?.stdout || err?.stderr || err?.message || "failed").trim().split("\n").filter((l) => l.includes("[FAIL]")).join("; ");
      check("CTO Executive Summary validated (grounded data + 3 Mermaid tabs + i18n parity)", false, msg || "Run node .cto-kit/scripts/check-summary.mjs");
    }
  }

  const g5Gate = gatesArr.find((g) => g.id === "G-5");
  checkTwoPhaseHitl(g5Gate, "G-5", "gate", "G-5 Release HITL approved (two-phase request-hitl -> approve-hitl)");

  checkCleanGitAndDocs();
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n=== CTO-KIT GOVERNANCE GATE: ${gateId} [Track ${track}] (${failed.length === 0 ? "PASSED" : "BLOCKED"}) ===`);
for (const c of checks) {
  console.log(`  [${c.ok ? "PASS" : "FAIL"}] ${c.name} — ${c.detail}`);
}
console.log("");
process.exit(failed.length === 0 ? 0 : 1);
