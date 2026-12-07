#!/usr/bin/env node
/**
 * Deterministic Artifact Compilation & Syntax Validator for cto-kit.
 * Validates every generated artifact before presenting to users or passing any gate:
 *   1. JSON files (.cto-memory/reports/*.json) -> JSON.parse()
 *   2. JS data files (.cto-memory/reports/*-data.js) -> vm.Script syntax compile
 *   3. HTML files (.cto-memory/reports/*.html, mockups/*.html) -> inline <script> vm.Script compile + balanced tags
 *   4. Mermaid diagrams (journal.json, cto-summary-data.js, docs/*.md, .cto-memory/reports/*.md) -> Mermaid v11 strict lint
 *
 * Usage: node .cto-kit/scripts/check-artifacts.mjs [--repo <path>]
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { validateIntakeBrief } from "./intake-brief.mjs";
import { validateTechDecisionBrief } from "./tech-decision-brief.mjs";
import { validateE2eEvidence, validateVerificationPlan } from "./verification-plan.mjs";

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

const args = process.argv.slice(2);
const repoIdx = args.indexOf("--repo");
const repoRoot = repoIdx >= 0 && args[repoIdx + 1] ? path.resolve(args[repoIdx + 1]) : detectRepoRoot(process.cwd());

const errors = [];
let checkedCount = 0;

function checkJsonFile(absPath, relLabel) {
  checkedCount += 1;
  try {
    return JSON.parse(fs.readFileSync(absPath, "utf8"));
  } catch (err) {
    errors.push(`JSON syntax error in ${relLabel}: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

function checkJsCode(code, label) {
  checkedCount += 1;
  try {
    new vm.Script(code, { filename: label });
  } catch (err) {
    errors.push(`JS compile error in ${label}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function checkHtmlFile(absPath, relLabel) {
  const html = fs.readFileSync(absPath, "utf8");
  const openScripts = (html.match(/<script\b[^>]*>/gi) || []).length;
  const closeScripts = (html.match(/<\/script>/gi) || []).length;
  if (openScripts !== closeScripts) {
    errors.push(`HTML unbalanced <script> tags in ${relLabel} (open=${openScripts}, close=${closeScripts})`);
  }
  let idx = 0;
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = m[1] || "";
    const body = (m[2] || "").trim();
    if (!body || /\bsrc\s*=/i.test(attrs)) continue;
    idx += 1;
    checkJsCode(body, `${relLabel}<script#${idx}>`);
  }
}

const MERMAID_HEADER_RE = /^(?:flowchart|graph)\s+(?:TB|TD|BT|RL|LR)\b|^(?:sequenceDiagram|stateDiagram|stateDiagram-v2|classDiagram|erDiagram|xychart-beta)\b/;

export function validateMermaid(code, label) {
  checkedCount += 1;
  const trimmed = String(code || "").trim();
  if (!trimmed) return;
  const lines = trimmed.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("%%"));
  if (lines.length === 0 || !MERMAID_HEADER_RE.test(lines[0])) {
    errors.push(`Mermaid syntax error in ${label}: invalid/missing diagram header "${lines[0] || ""}"`);
    return;
  }
  const isFlow = /^(?:flowchart|graph)\b/.test(lines[0]);
  let subgraphDepth = 0;
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i];
    const lineRef = `${label}:L${i + 1}`;

    // Check balanced double quotes on each line
    const quoteCount = (line.match(/(?<!\\)"/g) || []).length;
    if (quoteCount % 2 !== 0) {
      errors.push(`Mermaid syntax error in ${lineRef}: unbalanced double quotes`);
    }

    // Disallow HTML tags under strict / htmlLabels:false rendering
    if (/<(?:br|b|i|div|span|script|img|a)\b[^>]*>/i.test(line)) {
      errors.push(`Mermaid syntax error in ${lineRef}: HTML tags break strict/htmlLabels:false rendering`);
    }

    if (isFlow) {
      if (/^subgraph\b/.test(line)) subgraphDepth += 1;
      else if (line === "end") subgraphDepth -= 1;

      // Edge labels |...| must quote text containing parentheses, brackets, or braces in Mermaid v11
      for (const em of line.matchAll(/\|([^|]+)\|/g)) {
        const edgeText = em[1].trim();
        const isQuoted = edgeText.startsWith('"') && edgeText.endsWith('"') && edgeText.length >= 2;
        if (!isQuoted && /[()[\]{}]/.test(edgeText)) {
          errors.push(`Mermaid syntax error in ${lineRef}: unquoted special char in edge label "|${edgeText}|" (wrap in quotes or remove parens/brackets)`);
        }
      }

      // Node square-bracket labels id[...] containing () must be quoted id["..."]
      for (const nm of line.matchAll(/\b[A-Za-z0-9_-]+\[([^\]]+)\]/g)) {
        const nodeText = nm[1].trim();
        const isQuoted = nodeText.startsWith('"') && nodeText.endsWith('"') && nodeText.length >= 2;
        if (!isQuoted && /[(){}]/.test(nodeText)) {
          errors.push(`Mermaid syntax error in ${lineRef}: unquoted parens/braces in node label "[${nodeText}]" (use ["..."])`);
        }
      }
    }
  }
  if (isFlow && subgraphDepth !== 0) {
    errors.push(`Mermaid syntax error in ${label}: unbalanced subgraph/end blocks (depth=${subgraphDepth})`);
  }
}

function scanMarkdownMermaid(absPath, relLabel) {
  const md = fs.readFileSync(absPath, "utf8");
  let idx = 0;
  for (const m of md.matchAll(/```mermaid\s*\n([\s\S]*?)```/gi)) {
    idx += 1;
    validateMermaid(m[1], `${relLabel}#mermaid-${idx}`);
  }
}

function hasCyrillic(s) {
  return /[\u0400-\u04FF]/.test(String(s || ""));
}

function validateJournalLocalization(entries, rel) {
  const hasAnyRu = entries.some((e) => e && e.ru && typeof e.ru === "object");
  if (!hasAnyRu) return;
  for (const je of entries) {
    if (!je || typeof je !== "object") continue;
    const id = je.id || "?";
    checkedCount += 1;
    if (!je.ru || typeof je.ru !== "object") {
      errors.push(`Localization parity error in ${rel}[${id}]: missing ru{} block while journal is bilingual`);
      continue;
    }
    const ru = je.ru;
    if (typeof je.title === "string" && je.title.trim()) {
      if (typeof ru.title !== "string" || !ru.title.trim() || ru.title.trim() === je.title.trim() || !hasCyrillic(ru.title)) {
        errors.push(`Localization parity error in ${rel}[${id}].ru.title: must be translated (distinct from EN and contain Cyrillic; technical Latin terms allowed)`);
      }
    }
    if (typeof je.summary === "string" && je.summary.trim()) {
      if (typeof ru.summary !== "string" || !ru.summary.trim() || ru.summary.trim() === je.summary.trim() || !hasCyrillic(ru.summary)) {
        errors.push(`Localization parity error in ${rel}[${id}].ru.summary: must be translated (distinct from EN and contain Cyrillic; technical Latin terms allowed)`);
      }
    }
    if (Array.isArray(je.decisions) && je.decisions.length > 0) {
      if (!Array.isArray(ru.decisions) || ru.decisions.length !== je.decisions.length) {
        errors.push(`Localization parity error in ${rel}[${id}].ru.decisions: expected ${je.decisions.length} translated item(s)`);
      } else if (!ru.decisions.every((d) => d && hasCyrillic(`${d.decision || ""} ${d.rationale || ""}`))) {
        errors.push(`Localization parity error in ${rel}[${id}].ru.decisions: every decision must include Cyrillic translation`);
      }
    }
    if (Array.isArray(je.findings) && je.findings.length > 0) {
      if (!Array.isArray(ru.findings) || ru.findings.length !== je.findings.length) {
        errors.push(`Localization parity error in ${rel}[${id}].ru.findings: expected ${je.findings.length} translated item(s)`);
      } else if (!ru.findings.every((f) => f && hasCyrillic(`${f.area || ""} ${f.observation || ""}`))) {
        errors.push(`Localization parity error in ${rel}[${id}].ru.findings: every finding must include Cyrillic translation`);
      }
    }
    if (je.diagramBreakdown && typeof je.diagramBreakdown === "object") {
      const rb = ru.diagramBreakdown;
      if (!rb || typeof rb !== "object" || !hasCyrillic(rb.howItWorks)) {
        errors.push(`Localization parity error in ${rel}[${id}].ru.diagramBreakdown: missing translated howItWorks`);
      }
    }
    if (je.directoryAudit && typeof je.directoryAudit === "object") {
      const rd = ru.directoryAudit;
      if (!rd || typeof rd !== "object" || !hasCyrillic(rd.summary)) {
        errors.push(`Localization parity error in ${rel}[${id}].ru.directoryAudit: missing translated summary`);
      }
    }
    if (je.aiPipelineAudit && typeof je.aiPipelineAudit === "object") {
      const ra = ru.aiPipelineAudit;
      if (!ra || typeof ra !== "object" || !hasCyrillic(ra.summary)) {
        errors.push(`Localization parity error in ${rel}[${id}].ru.aiPipelineAudit: missing translated summary`);
      }
    }
    if (Array.isArray(je.blocks) && je.blocks.length > 0) {
      if (!Array.isArray(ru.blocks) || ru.blocks.length !== je.blocks.length) {
        errors.push(`Localization parity error in ${rel}[${id}].ru.blocks: expected ${je.blocks.length} translated block(s)`);
      } else {
        for (let bi = 0; bi < je.blocks.length; bi += 1) {
          const eb = je.blocks[bi];
          const rb = ru.blocks[bi];
          if (!rb || rb.type !== eb?.type) {
            errors.push(`Localization parity error in ${rel}[${id}].ru.blocks[${bi}]: type mismatch (expected ${eb?.type})`);
          } else if (eb.type !== "file-tree" && !hasCyrillic(JSON.stringify(rb))) {
            errors.push(`Localization parity error in ${rel}[${id}].ru.blocks[${bi}] (${eb.type}): missing Cyrillic translation`);
          }
        }
      }
    }
  }
}

// 1. Scan .cto-memory/reports/
const reportsDir = path.join(repoRoot, ".cto-memory/reports");
if (fs.existsSync(reportsDir)) {
  for (const entry of fs.readdirSync(reportsDir, { withFileTypes: true })) {
    const abs = path.join(reportsDir, entry.name);
    const rel = `.cto-memory/reports/${entry.name}`;
    if (entry.isFile()) {
      if (entry.name.endsWith(".json")) {
        const parsed = checkJsonFile(abs, rel);
        if (entry.name === "intake-brief.json" && parsed) {
          checkedCount += 1;
          const ledgerPath = path.join(reportsDir, "ledger.json");
          let ledgerObj = null;
          try { if (fs.existsSync(ledgerPath)) ledgerObj = JSON.parse(fs.readFileSync(ledgerPath, "utf8")); } catch { /* handled separately */ }
          const briefRes = validateIntakeBrief(parsed, { ledger: ledgerObj });
          if (!briefRes.ok) {
            for (const be of briefRes.errors) errors.push(`Intake brief schema error in ${rel}: ${be}`);
          }
        }
        if (entry.name === "tech-decision-brief.json" && parsed) {
          checkedCount += 1;
          const ledgerPath = path.join(reportsDir, "ledger.json");
          let ledgerObj = null;
          try { if (fs.existsSync(ledgerPath)) ledgerObj = JSON.parse(fs.readFileSync(ledgerPath, "utf8")); } catch { /* handled separately */ }
          const tdRes = validateTechDecisionBrief(parsed, { ledger: ledgerObj });
          if (!tdRes.ok) {
            for (const te of tdRes.errors) errors.push(`Tech decision brief schema error in ${rel}: ${te}`);
          }
          if (parsed.diagrams && typeof parsed.diagrams === "object") {
            for (const key of ["asIs", "proposedSprint", "targetScaleUp"]) {
              const code = parsed.diagrams[key]?.code;
              if (typeof code === "string" && code.trim()) {
                validateMermaid(code, `${rel}.diagrams.${key}`);
              }
            }
          }
        }
        if (entry.name === "verification-plan.json" && parsed) {
          checkedCount += 1;
          const vpRes = validateVerificationPlan(parsed);
          if (!vpRes.ok) {
            for (const ve of vpRes.errors) errors.push(`Verification plan schema error in ${rel}: ${ve}`);
          }
        }
        if (entry.name === "e2e-evidence.json" && parsed) {
          checkedCount += 1;
          let planObj = null;
          let hsObj = null;
          try { const vp = path.join(reportsDir, "verification-plan.json"); if (fs.existsSync(vp)) planObj = JSON.parse(fs.readFileSync(vp, "utf8")); } catch { /* handled separately */ }
          try { const hs = path.join(reportsDir, "hitl-state.json"); if (fs.existsSync(hs)) hsObj = JSON.parse(fs.readFileSync(hs, "utf8")); } catch { /* handled separately */ }
          const evRes = validateE2eEvidence(parsed, { repoRoot, plan: planObj, hitlState: hsObj });
          if (!evRes.ok) {
            for (const ee of evRes.errors) errors.push(`E2E evidence schema error in ${rel}: ${ee}`);
          }
        }
        if (entry.name === "journal.json" && parsed && Array.isArray(parsed.entries)) {
          for (const je of parsed.entries) {
            if (je && typeof je.mermaid === "string" && je.mermaid.trim()) {
              validateMermaid(je.mermaid, `${rel}[${je.id || "?"}].mermaid`);
            }
            if (je && Array.isArray(je.blocks)) {
              je.blocks.forEach((b, bi) => {
                const ctx = `${rel}[${je.id || "?"}].blocks[${bi}]`;
                if (!b || typeof b !== "object") {
                  errors.push(`Block schema error in ${ctx}: block must be an object`);
                  return;
                }
                if (b.type === "mermaid") {
                  if (typeof b.code !== "string" || !b.code.trim()) {
                    errors.push(`Block schema error in ${ctx} (mermaid): missing non-empty code`);
                  } else {
                    validateMermaid(b.code, ctx);
                  }
                  if (typeof b.caption !== "string" || b.caption.trim().length < 40) {
                    errors.push(`Block schema error in ${ctx} (mermaid): missing mandatory caption (>= 40 chars explaining WHY this architecture was chosen)`);
                  }
                } else if (b.type === "file-tree") {
                  const hasDirs = Array.isArray(b.dirs || b.fileTree) && (b.dirs || b.fileTree).length > 0;
                  const hasAscii = typeof (b.tree || b.text) === "string" && String(b.tree || b.text).trim().length >= 20;
                  if (!hasDirs && !hasAscii) {
                    errors.push(`Block schema error in ${ctx} (file-tree): must provide non-empty dirs[] or tree string (>= 20 chars)`);
                  }
                } else if (b.type === "table") {
                  const cols = Array.isArray(b.columns) ? b.columns : (Array.isArray(b.headers) ? b.headers : []);
                  const rows = Array.isArray(b.rows) ? b.rows : [];
                  if (!cols.length || !rows.length) {
                    errors.push(`Block schema error in ${ctx} (table): must provide non-empty columns[] and rows[]`);
                  }
                } else if (b.type === "ticket-groups") {
                  if (!Array.isArray(b.ticketIds) || b.ticketIds.length === 0) {
                    errors.push(`Block schema error in ${ctx} (ticket-groups): must provide non-empty ticketIds[]`);
                  }
                }
              });
            }
          }
          validateJournalLocalization(parsed.entries, rel);
        }
      } else if (entry.name.endsWith(".js")) {
        const code = fs.readFileSync(abs, "utf8");
        checkJsCode(code, rel);
        if (entry.name === "cto-summary-data.js") {
          try {
            const sandbox = { window: {} };
            vm.runInNewContext(code, sandbox, { timeout: 500 });
            const langs = sandbox.window.__CTO_SUMMARY_I18N__ || { en: sandbox.window.__CTO_SUMMARY__ };
            for (const [lang, obj] of Object.entries(langs || {})) {
              for (const sec of (obj?.sections || [])) {
                if (sec?.type === "mermaid-tabs" && Array.isArray(sec.tabs)) {
                  for (const tab of sec.tabs) {
                    if (tab?.code) validateMermaid(tab.code, `${rel}[${lang}.${tab.id || "?"}]`);
                  }
                }
              }
            }
          } catch { /* JS compile error already recorded above */ }
        }
      } else if (/\.html?$/i.test(entry.name)) {
        checkHtmlFile(abs, rel);
      } else if (/\.md$/i.test(entry.name)) {
        scanMarkdownMermaid(abs, rel);
      }
    }
  }
  const mockupsDir = path.join(reportsDir, "mockups");
  if (fs.existsSync(mockupsDir)) {
    for (const f of fs.readdirSync(mockupsDir)) {
      if (/\.html?$/i.test(f)) {
        checkHtmlFile(path.join(mockupsDir, f), `.cto-memory/reports/mockups/${f}`);
      }
    }
  }
}

// 2. Scan docs/*.md for fenced mermaid blocks
const docsDir = path.join(repoRoot, "docs");
if (fs.existsSync(docsDir)) {
  for (const f of fs.readdirSync(docsDir)) {
    const abs = path.join(docsDir, f);
    if (/\.md$/i.test(f) && fs.statSync(abs).isFile()) {
      scanMarkdownMermaid(abs, `docs/${f}`);
    }
  }
}

if (errors.length > 0) {
  console.error(`\n=== ARTIFACT COMPILATION & SYNTAX CHECK FAILED (${errors.length} error(s)) ===`);
  for (const e of errors) console.error(`  [FAIL] ${e}`);
  console.error("");
  process.exit(1);
}

console.log(`Artifact compilation & syntax check PASSED (${checkedCount} artifact/diagram check(s) clean).`);
process.exit(0);
