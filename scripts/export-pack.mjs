#!/usr/bin/env node
/**
 * Opt-in CTO Delivery Pack exporter for cto-kit.
 * Bundles curated stakeholder-ready artifacts (viewers, HITL trail, reports, mockups,
 * E2E screenshots) plus a GitHub-native README.md and an offline index.html hub.
 *
 * Usage:
 *   node .cto-kit/scripts/export-pack.mjs [--repo <dir>] [--out <dir>] [--run-id <id>] [--zip]
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const VIEWER_FILES = [
  "cto-summary.html",
  "cto-summary-data.js",
  "cto-summary-data.ru.js",
  "cto-journal.html",
  "cto-journal-data.js",
  "ledger-viewer.html",
  "ledger-data.js",
];

const CURATED_REPORTS = [
  "intake-qa.md",
  "audit-security.md",
  "e2e-report.md",
  "review-report.md",
  "security-report.md",
  "retrospective.md",
  "test-strategy-audit.md",
];

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function detectRepoRoot(cwd) {
  try {
    return execFileSync("git", ["-C", cwd, "rev-parse", "--show-toplevel"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return cwd;
  }
}

function gitValue(repoRoot, args, fallback = "unknown") {
  try {
    const out = execFileSync("git", ["-C", repoRoot, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return out || fallback;
  } catch {
    return fallback;
  }
}

function safeReadJson(filePath, fallback = null) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function sanitizeRunId(raw) {
  const cleaned = String(raw || "").trim().replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return cleaned || `pack-${new Date().toISOString().slice(0, 10)}`;
}

function collectMatchingFiles(dirPath, matcher) {
  if (!fs.existsSync(dirPath)) return [];
  return fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((d) => d.isFile() && matcher.test(d.name))
    .map((d) => d.name)
    .sort();
}

function copyIntoPack(srcFile, outAbs, relDest, copiedFiles) {
  if (!fs.existsSync(srcFile)) return false;
  const dst = path.join(outAbs, relDest);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(srcFile, dst);
  copiedFiles.add(toPosix(relDest));
  return true;
}

function collectEngineeringDocs(repoRoot, outAbs) {
  const docs = [];
  for (const rel of ["docs/SPEC.md", "docs/ARCHITECTURE.md"]) {
    const abs = path.join(repoRoot, rel);
    if (fs.existsSync(abs)) {
      docs.push({ label: rel, relFromPack: toPosix(path.relative(outAbs, abs)) });
    }
  }
  const adrDir = path.join(repoRoot, "docs/adr");
  for (const name of collectMatchingFiles(adrDir, /^ADR-.*\.md$/i)) {
    const rel = `docs/adr/${name}`;
    docs.push({ label: rel, relFromPack: toPosix(path.relative(outAbs, path.join(repoRoot, rel))) });
  }
  return docs;
}

function buildHitlRows(hitlState, copiedFiles) {
  const checkpoints = hitlState?.checkpoints && typeof hitlState.checkpoints === "object" ? hitlState.checkpoints : {};
  return Object.entries(checkpoints)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, cp]) => {
      const challengeId = cp?.challengeId || "—";
      const htmlFile = challengeId !== "—" ? `hitl-${challengeId}.html` : "";
      const hasForm = Boolean(htmlFile && copiedFiles.has(htmlFile));
      const rawResp = String(cp?.userResponse || "").replace(/\s+/g, " ").trim();
      const excerpt = rawResp.length > 140 ? `${rawResp.slice(0, 137)}...` : rawResp || "—";
      return {
        checkpoint: key,
        challengeId,
        status: cp?.status || (cp?.approvedAt ? "APPROVED" : "PENDING"),
        approvedAt: cp?.approvedAt || "—",
        excerpt,
        formFile: hasForm ? htmlFile : null,
      };
    });
}

function buildReadme(meta) {
  const {
    project,
    runId,
    branch,
    headSha,
    track,
    exportedAt,
    doneCount,
    totalCount,
    journalCount,
    gates,
    hitlRows,
    reports,
    docs,
    viewers,
    screenshots,
    mockups,
    hasSummary,
    hasJournal,
    hasLedger,
  } = meta;

  const lines = [];
  lines.push(`# CTO Delivery Pack — ${project} (\`${runId}\`)`);
  lines.push("");
  lines.push(
    "> **Offline Interactive Viewing:** GitHub displays `.html` files as source code. After `git clone` or unzipping this archive, open [`index.html`](./index.html) locally in any browser for interactive dashboards (`Executive Summary`, `Glass-Box Journal`, `Ticket Ledger`, `HITL Questionnaires`, and `UI Mockups`)."
  );
  lines.push("");
  lines.push("| Field | Value |");
  lines.push("|---|---|");
  lines.push(`| **Project** | ${project} |`);
  lines.push(`| **Run ID** | \`${runId}\` |`);
  lines.push(`| **Branch / Commit** | \`${branch}\` @ \`${headSha}\` |`);
  lines.push(`| **Governance Track** | Track ${track} |`);
  lines.push(`| **Tickets** | ${doneCount} / ${totalCount} DONE |`);
  lines.push(`| **Glass-Box Journal Entries** | ${journalCount} |`);
  lines.push(`| **Exported At** | ${exportedAt} |`);
  lines.push("");

  if (gates.length > 0) {
    lines.push("## Stage-Gate Status");
    lines.push("");
    lines.push("| Gate | Status | HITL Approval |");
    lines.push("|---|---|---|");
    for (const g of gates) {
      lines.push(`| \`${g.id}\` | ${g.status || "MISSING"} | ${g.hitlApprovedAt || "—"} |`);
    }
    lines.push("");
  }

  if (hitlRows.length > 0) {
    lines.push("## Human-in-the-Loop (HITL) Decisions");
    lines.push("");
    lines.push("| Checkpoint | Challenge | Status | Approved At | Decision Summary | Form |");
    lines.push("|---|---|---|---|---|---|");
    for (const r of hitlRows) {
      const formCell = r.formFile ? `[${r.formFile}](./${r.formFile})` : "—";
      const safeExcerpt = r.excerpt.replaceAll("|", "\\|");
      lines.push(`| \`${r.checkpoint}\` | \`${r.challengeId}\` | ${r.status} | ${r.approvedAt} | ${safeExcerpt} | ${formCell} |`);
    }
    lines.push("");
  }

  if (hasSummary || hasJournal || hasLedger || viewers.length > 0) {
    lines.push("## Interactive Offline Dashboards");
    lines.push("");
    lines.push("- [`index.html`](./index.html) — Unified Delivery Pack Hub (open locally via `file://` or `open index.html`)");
    if (hasSummary) lines.push("- [`cto-summary.html`](./cto-summary.html) — CTO Executive Summary");
    if (hasJournal) lines.push("- [`cto-journal.html`](./cto-journal.html) — Glass-Box Reasoning & Decision Journal");
    if (hasLedger) lines.push("- [`ledger-viewer.html`](./ledger-viewer.html) — Interactive Ticket & Sprint Ledger");
    for (const m of mockups) {
      lines.push(`- [\`mockups/${m}\`](./mockups/${m}) — UI Mockup`);
    }
    lines.push("");
  }

  if (reports.length > 0 || docs.length > 0) {
    lines.push("## Reports & Engineering Documentation");
    lines.push("");
    for (const rep of reports) {
      lines.push(`- [\`${rep}\`](./${rep})`);
    }
    for (const d of docs) {
      lines.push(`- [\`${d.label}\`](${d.relFromPack})`);
    }
    lines.push("");
  }

  if (screenshots.length > 0) {
    lines.push("## Visual E2E Evidence (`screenshots/`)");
    lines.push("");
    for (const s of screenshots) {
      lines.push(`### ${s}`);
      lines.push("");
      lines.push(`![${s}](screenshots/${s})`);
      lines.push("");
    }
  }

  return lines.join("\n");
}

function buildIndexHtml(meta) {
  const {
    project,
    runId,
    branch,
    headSha,
    track,
    exportedAt,
    doneCount,
    totalCount,
    journalCount,
    gates,
    hitlRows,
    reports,
    docs,
    screenshots,
    mockups,
    hasSummary,
    hasJournal,
    hasLedger,
  } = meta;

  const statusTone = (st) => {
    const s = String(st || "").toUpperCase();
    if (s === "PASSED" || s === "APPROVED") return "ok";
    if (s === "SKIPPED" || s === "WAIVED") return "muted";
    return "warn";
  };

  const primaryCards = [
    hasSummary
      ? `<a class="card link-card" href="./cto-summary.html"><div class="card-kicker">Executive View</div><div class="card-title">CTO Executive Summary</div><p>Architecture overview, Mermaid flows, verification receipts, and next horizons.</p></a>`
      : "",
    hasJournal
      ? `<a class="card link-card" href="./cto-journal.html"><div class="card-kicker">Glass-Box Trace</div><div class="card-title">Decision Journal (${journalCount})</div><p>Step-by-step subagent reasoning, findings tables, and architectural trade-offs.</p></a>`
      : "",
    hasLedger
      ? `<a class="card link-card" href="./ledger-viewer.html"><div class="card-kicker">Sprint Governance</div><div class="card-title">Ticket Ledger (${doneCount}/${totalCount})</div><p>Atomic 1–2 pt tickets, role handoffs, acceptance criteria, and evidence.</p></a>`
      : "",
    `<a class="card link-card" href="./README.md"><div class="card-kicker">GitHub Index</div><div class="card-title">README.md</div><p>Markdown summary formatted for direct GitHub PR & repository browsing.</p></a>`,
  ]
    .filter(Boolean)
    .join("\n      ");

  const gatePills = gates
    .map((g) => `<span class="pill ${statusTone(g.status)}">${esc(g.id)}: ${esc(g.status || "MISSING")}</span>`)
    .join(" ");

  const hitlSection = hitlRows.length
    ? `<section class="panel">
      <h2>Human-in-the-Loop (HITL) Decision Trail</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Checkpoint</th><th>Challenge</th><th>Status</th><th>Approved At</th><th>Decision Summary</th><th>Form</th></tr></thead>
          <tbody>
            ${hitlRows
              .map(
                (r) => `<tr>
              <td><code>${esc(r.checkpoint)}</code></td>
              <td><code>${esc(r.challengeId)}</code></td>
              <td><span class="pill ${statusTone(r.status)}">${esc(r.status)}</span></td>
              <td>${esc(r.approvedAt)}</td>
              <td>${esc(r.excerpt)}</td>
              <td>${r.formFile ? `<a href="./${esc(r.formFile)}">Open form</a>` : "—"}</td>
            </tr>`
              )
              .join("\n            ")}
          </tbody>
        </table>
      </div>
    </section>`
    : "";

  const reportsSection =
    reports.length || docs.length
      ? `<section class="panel">
      <h2>Reports &amp; Engineering Specs</h2>
      <ul class="link-list">
        ${reports.map((r) => `<li><a href="./${esc(r)}"><code>${esc(r)}</code></a></li>`).join("\n        ")}
        ${docs.map((d) => `<li><a href="${esc(d.relFromPack)}"><code>${esc(d.label)}</code></a></li>`).join("\n        ")}
      </ul>
    </section>`
      : "";

  const mockupsSection = mockups.length
    ? `<section class="panel">
      <h2>Interactive UI Mockups</h2>
      <ul class="link-list">
        ${mockups.map((m) => `<li><a href="./mockups/${esc(m)}"><code>mockups/${esc(m)}</code></a></li>`).join("\n        ")}
      </ul>
    </section>`
    : "";

  const screenshotsSection = screenshots.length
    ? `<section class="panel">
      <h2>Visual E2E Evidence</h2>
      <div class="shot-grid">
        ${screenshots
          .map(
            (s) => `<figure class="shot">
          <a href="./screenshots/${esc(s)}" target="_blank" rel="noopener"><img src="./screenshots/${esc(s)}" alt="${esc(s)}" loading="lazy" /></a>
          <figcaption><code>${esc(s)}</code></figcaption>
        </figure>`
          )
          .join("\n        ")}
      </div>
    </section>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>CTO Delivery Pack — ${esc(project)} (${esc(runId)})</title>
  <style>
    :root {
      --bg: #0b1020;
      --surface: #121a2f;
      --surface-2: #18233e;
      --border: #263559;
      --text: #e6edf7;
      --muted: #93a4c3;
      --accent: #60a5fa;
      --ok: #34d399;
      --warn: #fbbf24;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .container { max-width: 1180px; margin: 0 auto; padding: 28px 20px 56px; }
    header {
      background: linear-gradient(135deg, #131c34, #0f172a);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 22px 24px;
      margin-bottom: 22px;
    }
    h1 { margin: 0 0 8px; font-size: 1.5rem; }
    h2 { margin: 0 0 14px; font-size: 1.15rem; }
    .meta { color: var(--muted); font-size: 0.9rem; display: flex; flex-wrap: wrap; gap: 14px; margin-bottom: 12px; }
    .pills { display: flex; flex-wrap: wrap; gap: 8px; }
    .pill {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 600;
      border: 1px solid var(--border);
      background: var(--surface-2);
    }
    .pill.ok { color: var(--ok); border-color: rgba(52, 211, 153, 0.35); }
    .pill.warn { color: var(--warn); border-color: rgba(251, 191, 36, 0.35); }
    .pill.muted { color: var(--muted); }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; margin-bottom: 22px; }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px 18px;
      text-decoration: none;
      color: inherit;
      transition: border-color 0.15s ease, transform 0.15s ease;
    }
    .link-card:hover { border-color: var(--accent); transform: translateY(-2px); }
    .card-kicker { color: var(--accent); font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
    .card-title { font-size: 1.05rem; font-weight: 700; margin: 4px 0 6px; }
    .card p { margin: 0; color: var(--muted); font-size: 0.88rem; }
    .panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px 20px;
      margin-bottom: 18px;
    }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
    th { color: var(--muted); font-weight: 600; }
    a { color: var(--accent); }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.84em; }
    .link-list { margin: 0; padding-left: 18px; display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 8px 18px; }
    .shot-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; }
    .shot {
      margin: 0;
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow: hidden;
    }
    .shot img { display: block; width: 100%; height: auto; max-height: 280px; object-fit: contain; background: #070b16; }
    .shot figcaption { padding: 8px 10px; color: var(--muted); border-top: 1px solid var(--border); }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>CTO Delivery Pack — ${esc(project)}</h1>
      <div class="meta">
        <span>Run: <code>${esc(runId)}</code></span>
        <span>Branch: <code>${esc(branch)}</code> @ <code>${esc(headSha)}</code></span>
        <span>Track ${esc(track)}</span>
        <span>Tickets: ${esc(doneCount)}/${esc(totalCount)} DONE</span>
        <span>Exported: ${esc(exportedAt)}</span>
      </div>
      <div class="pills">${gatePills}</div>
    </header>
    <div class="grid">
      ${primaryCards}
    </div>
    ${hitlSection}
    ${mockupsSection}
    ${reportsSection}
    ${screenshotsSection}
  </div>
</body>
</html>
`;
}

export function exportDeliveryPack(opts = {}) {
  const repoRoot = detectRepoRoot(opts.repo ? path.resolve(String(opts.repo)) : process.cwd());
  const reportsDir = path.join(repoRoot, ".cto-memory/reports");
  const ledger = safeReadJson(path.join(reportsDir, "ledger.json"), {});
  const hitlState = safeReadJson(path.join(reportsDir, "hitl-state.json"), { checkpoints: {} });
  const journal = safeReadJson(path.join(reportsDir, "journal.json"), { entries: [] });

  const project = String(ledger?.project || path.basename(repoRoot));
  const branch = gitValue(repoRoot, ["rev-parse", "--abbrev-ref", "HEAD"], "HEAD");
  const headSha = gitValue(repoRoot, ["rev-parse", "--short", "HEAD"], "nogit");
  const cyclePart = ledger?.activeCycleId || new Date().toISOString().slice(0, 10);
  const runId = sanitizeRunId(opts.runId || `${cyclePart}-${headSha}`);

  const outRelOrAbs = opts.out ? String(opts.out) : path.join(".cto-memory/exports", runId);
  const outAbs = path.isAbsolute(outRelOrAbs) ? outRelOrAbs : path.resolve(repoRoot, outRelOrAbs);
  fs.mkdirSync(outAbs, { recursive: true });

  const copiedFiles = new Set();

  for (const name of VIEWER_FILES) {
    copyIntoPack(path.join(reportsDir, name), outAbs, name, copiedFiles);
  }

  for (const name of collectMatchingFiles(reportsDir, /^hitl-HITL-.*\.html$/)) {
    copyIntoPack(path.join(reportsDir, name), outAbs, name, copiedFiles);
  }

  const copiedReports = [];
  for (const name of CURATED_REPORTS) {
    if (copyIntoPack(path.join(reportsDir, name), outAbs, name, copiedFiles)) {
      copiedReports.push(name);
    }
  }
  for (const name of collectMatchingFiles(reportsDir, /^bar-raiser-round-\d+\.md$/)) {
    if (copyIntoPack(path.join(reportsDir, name), outAbs, name, copiedFiles)) {
      copiedReports.push(name);
    }
  }

  const screenshotsDir = path.join(reportsDir, "screenshots");
  const copiedScreenshots = [];
  for (const name of collectMatchingFiles(screenshotsDir, /\.(png|jpe?g|webp|gif)$/i)) {
    if (copyIntoPack(path.join(screenshotsDir, name), outAbs, path.join("screenshots", name), copiedFiles)) {
      copiedScreenshots.push(name);
    }
  }

  const mockupsDir = path.join(reportsDir, "mockups");
  const copiedMockups = [];
  for (const name of collectMatchingFiles(mockupsDir, /\.(html|css|svg|png|jpe?g|webp)$/i)) {
    if (copyIntoPack(path.join(mockupsDir, name), outAbs, path.join("mockups", name), copiedFiles)) {
      copiedMockups.push(name);
    }
  }

  const tickets = Array.isArray(ledger?.tickets) ? ledger.tickets : [];
  const activeCycle =
    Array.isArray(ledger?.cycles) && ledger?.activeCycleId
      ? ledger.cycles.find((c) => c.id === ledger.activeCycleId) || null
      : null;
  const track = String(activeCycle?.track || ledger?.projectProfile?.track || "B").toUpperCase();
  const gates = Array.isArray(ledger?.gates) ? ledger.gates : [];
  const exportedAt = new Date().toISOString();
  const hitlRows = buildHitlRows(hitlState, copiedFiles);
  const docs = collectEngineeringDocs(repoRoot, outAbs);

  const meta = {
    project,
    runId,
    branch,
    headSha,
    track,
    exportedAt,
    doneCount: tickets.filter((t) => t.status === "DONE").length,
    totalCount: tickets.length,
    journalCount: Array.isArray(journal?.entries) ? journal.entries.length : 0,
    gates,
    hitlRows,
    reports: copiedReports,
    docs,
    viewers: VIEWER_FILES.filter((f) => copiedFiles.has(f)),
    screenshots: copiedScreenshots,
    mockups: copiedMockups.filter((m) => m.endsWith(".html")),
    hasSummary: copiedFiles.has("cto-summary.html"),
    hasJournal: copiedFiles.has("cto-journal.html"),
    hasLedger: copiedFiles.has("ledger-viewer.html"),
  };

  fs.writeFileSync(path.join(outAbs, "README.md"), buildReadme(meta), "utf8");
  copiedFiles.add("README.md");

  fs.writeFileSync(path.join(outAbs, "index.html"), buildIndexHtml(meta), "utf8");
  copiedFiles.add("index.html");

  const sortedFiles = [...copiedFiles].sort();
  let zipPath = null;
  if (opts.zip) {
    const zipAbs = `${outAbs}.zip`;
    try {
      if (fs.existsSync(zipAbs)) fs.rmSync(zipAbs, { force: true });
      execFileSync("zip", ["-rq", zipAbs, path.basename(outAbs)], {
        cwd: path.dirname(outAbs),
        stdio: ["ignore", "pipe", "pipe"],
      });
      zipPath = toPosix(path.relative(repoRoot, zipAbs));
    } catch (err) {
      throw new Error(`Failed to create zip archive (${zipAbs}): ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const manifest = {
    project,
    runId,
    branch,
    headSha,
    exportedAt,
    outDir: toPosix(path.relative(repoRoot, outAbs)) || ".",
    files: [...sortedFiles, "manifest.json"].sort(),
    zipPath,
  };
  fs.writeFileSync(path.join(outAbs, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");

  return manifest;
}

function parseCliArgs(argv) {
  const flags = {};
  const boolFlags = new Set(["zip"]);
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const eq = a.indexOf("=");
    if (eq > 2) {
      flags[a.slice(2, eq)] = a.slice(eq + 1);
      continue;
    }
    const key = a.slice(2);
    if (boolFlags.has(key)) {
      flags[key] = true;
      continue;
    }
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) {
      console.error(`Missing value for flag --${key}`);
      process.exit(1);
    }
    flags[key] = next;
    i += 1;
  }
  return flags;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const flags = parseCliArgs(process.argv.slice(2));
  try {
    const res = exportDeliveryPack({
      repo: flags.repo,
      out: flags.out,
      runId: flags["run-id"],
      zip: flags.zip === true,
    });
    const zipNote = res.zipPath ? ` + ${res.zipPath}` : "";
    console.log(`Exported CTO Delivery Pack (${res.runId}) to ${res.outDir} (${res.files.length} files)${zipNote}`);
    process.exit(0);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
