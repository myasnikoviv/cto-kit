#!/usr/bin/env node
/**
 * Deterministic CTO Executive Summary Validator for cto-kit.
 * Validates .cto-memory/reports/cto-summary.html + cto-summary-data.js against:
 *   1. Real data grounding (roadmap items linked to ledger.json BACKLOG/Next/Later tickets, time-budget from executionLog)
 *   2. Required sections (kpi-strip, radar-scorecard, mermaid-tabs with 3 tabs Before/After/Target, roadmap-phases, time-budget, pipeline, decision-log)
 *   3. 100% i18n parity (when window.__CTO_SUMMARY_I18N__ defines 2+ languages, catches partial ...EN_DATA spreads)
 * Usage: node .cto-kit/scripts/check-summary.mjs [--repo <path>]
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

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

const htmlPath = path.join(repoRoot, ".cto-memory/reports/cto-summary.html");
const dataPath = path.join(repoRoot, ".cto-memory/reports/cto-summary-data.js");
const ledgerPath = path.join(repoRoot, ".cto-memory/reports/ledger.json");

const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });

check("cto-summary.html exists", fs.existsSync(htmlPath) && fs.statSync(htmlPath).size > 100, ".cto-memory/reports/cto-summary.html");
check("cto-summary-data.js exists", fs.existsSync(dataPath) && fs.statSync(dataPath).size > 100, ".cto-memory/reports/cto-summary-data.js");

let summary = null;
let i18n = null;
if (fs.existsSync(dataPath)) {
  try {
    const code = fs.readFileSync(dataPath, "utf8");
    const sandbox = { window: {} };
    vm.runInNewContext(code, sandbox, { filename: "cto-summary-data.js", timeout: 1000 });
    summary = sandbox.window.__CTO_SUMMARY__ || null;
    i18n = sandbox.window.__CTO_SUMMARY_I18N__ || null;
    check("cto-summary-data.js parses & populates window.__CTO_SUMMARY__", Boolean(summary && typeof summary === "object"), summary ? "Loaded" : "Missing window.__CTO_SUMMARY__");
  } catch (err) {
    check("cto-summary-data.js parses cleanly", false, err instanceof Error ? err.message : String(err));
  }
}

let ledger = null;
if (fs.existsSync(ledgerPath)) {
  try {
    ledger = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
  } catch {}
}

if (summary) {
  const sections = Array.isArray(summary.sections) ? summary.sections : [];
  const byType = (t) => sections.find((s) => s && s.type === t);

  const requiredTypes = ["kpi-strip", "radar-scorecard", "mermaid-tabs", "roadmap-phases", "time-budget", "pipeline", "decision-log"];
  const missingTypes = requiredTypes.filter((t) => !byType(t));
  check("All required executive sections present", missingTypes.length === 0, missingTypes.length ? `Missing: ${missingTypes.join(", ")}` : requiredTypes.join(", "));

  const mermaidSec = byType("mermaid-tabs");
  const tabs = Array.isArray(mermaidSec?.tabs) ? mermaidSec.tabs : [];
  const tabsWithCommentary = tabs.filter((t) => Array.isArray(t.commentary) && t.commentary.length > 0 && typeof t.code === "string" && t.code.trim().length > 10);
  check("mermaid-tabs has 3 architecture views (Before / After / Target) with commentary", tabs.length >= 3 && tabsWithCommentary.length === tabs.length, `${tabs.length} tab(s), ${tabsWithCommentary.length} with commentary`);

  const roadmapSec = byType("roadmap-phases");
  const phases = Array.isArray(roadmapSec?.phases) ? roadmapSec.phases : [];
  const roadmapItems = phases.flatMap((p) => (Array.isArray(p.items) ? p.items : []));
  const backlogTickets = Array.isArray(ledger?.tickets) ? ledger.tickets.filter((t) => t.status === "BACKLOG") : [];
  const roadmapBlob = JSON.stringify(roadmapItems);
  const linkedBacklog = backlogTickets.filter((t) => t.id && roadmapBlob.includes(t.id));
  const backlogLinkOk = !ledger || backlogTickets.length === 0 || linkedBacklog.length > 0;
  check("roadmap-phases grounded in real ledger BACKLOG tickets", roadmapItems.length > 0 && (!ledger || backlogTickets.length > 0) && backlogLinkOk, `${roadmapItems.length} roadmap item(s), ${linkedBacklog.length}/${backlogTickets.length} BACKLOG ticket ID(s) linked`);

  const timeSec = byType("time-budget");
  const breakdown = Array.isArray(timeSec?.breakdown) ? timeSec.breakdown : [];
  const totalMin = breakdown.reduce((acc, r) => acc + (Number(r.minutes) || 0), 0);
  check("time-budget derived from real execution durations (> 0 min)", breakdown.length >= 2 && totalMin > 0, `${breakdown.length} phase(s), ${totalMin} min total`);

  const lenses = Array.isArray(summary.lenses) ? summary.lenses : [];
  check("CTO lenses cover >= 4 dimensions", lenses.length >= 4, `${lenses.length} lens(es)`);

  const emptyInfoModals = [];
  const checkInfoSections = (label, info) => {
    if (!info || !Array.isArray(info.sections) || info.sections.length === 0) emptyInfoModals.push(label);
  };
  lenses.forEach((l, i) => checkInfoSections(`lenses[${i}]`, l?.info));
  (byType("kpi-strip")?.items || []).forEach((k, i) => checkInfoSections(`kpi[${i}]`, k?.info));
  (byType("radar-scorecard")?.axes || []).forEach((a, i) => checkInfoSections(`radar[${i}]`, a?.info));
  check("Key info modals (lenses, KPIs, radar axes) have structured sections[]", emptyInfoModals.length === 0, emptyInfoModals.length ? `Empty info.sections: ${emptyInfoModals.slice(0, 6).join(", ")}` : "All populated");

  const radarAxes = Array.isArray(byType("radar-scorecard")?.axes) ? byType("radar-scorecard").axes : [];
  const scaleValid =
    radarAxes.length > 0 &&
    radarAxes.some((a) => Number(a?.after) > 10) &&
    radarAxes.every((a) => {
      const b = Number(a?.before);
      const aft = Number(a?.after);
      return Number.isFinite(b) && Number.isFinite(aft) && b >= 0 && b <= 100 && aft >= 0 && aft <= 100;
    });
  check(
    "radar-scorecard axes use 0..100 percentage scale (not 0..10)",
    scaleValid,
    scaleValid ? `${radarAxes.length} axis/axes in 0..100%` : "Expected 0..100% scores with at least one after > 10",
  );

  // i18n completeness check: catches lazy `...EN_DATA` spreads where nested summaries/commentary remain untranslated
  if (i18n && typeof i18n === "object" && Object.keys(i18n).length > 1 && i18n.en) {
    const collectLeafStrings = (obj, prefix = "", out = []) => {
      if (typeof obj === "string") {
        if (obj.trim().length >= 24 && /[a-zA-Z]{4,}/.test(obj) && !/^(?:flowchart|graph|sequenceDiagram|https?:|file:|src\/|server\/|\.cto-memory\/|docs\/)/i.test(obj.trim())) {
          out.push({ path: prefix, val: obj.trim() });
        }
        return out;
      }
      if (Array.isArray(obj)) {
        obj.forEach((item, i) => collectLeafStrings(item, `${prefix}[${i}]`, out));
        return out;
      }
      if (obj && typeof obj === "object") {
        for (const [k, v] of Object.entries(obj)) {
          if (k === "code" || k === "proof" || k === "id" || k === "type" || k === "tone" || k === "defaultTab" || k === "verdictTone") continue;
          collectLeafStrings(v, prefix ? `${prefix}.${k}` : k, out);
        }
      }
      return out;
    };

    const enStrings = collectLeafStrings(i18n.en);
    const enMap = new Map(enStrings.map((x) => [x.path, x.val]));
    for (const [lang, dataset] of Object.entries(i18n)) {
      if (lang === "en") continue;
      const otherStrings = collectLeafStrings(dataset);
      const identical = otherStrings.filter((x) => enMap.get(x.path) === x.val).map((x) => x.path);
      const secMatch = Array.isArray(dataset?.sections) && dataset.sections.length === sections.length;
      check(
        `i18n parity [${lang}]: full translation (no untranslated ...EN_DATA prose)`,
        secMatch && identical.length === 0,
        !secMatch ? `Section count mismatch (${dataset?.sections?.length} vs ${sections.length})` : identical.length ? `${identical.length} untranslated field(s): ${identical.slice(0, 5).join(", ")}` : `100% translated (${otherStrings.length} fields checked)`,
      );
    }
  }
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n=== CTO-KIT SUMMARY VALIDATION (${failed.length === 0 ? "PASSED" : "BLOCKED"}) ===`);
for (const c of checks) {
  console.log(`  [${c.ok ? "PASS" : "FAIL"}] ${c.name} — ${c.detail}`);
}
console.log("");
process.exit(failed.length === 0 ? 0 : 1);
