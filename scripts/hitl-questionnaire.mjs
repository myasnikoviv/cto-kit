#!/usr/bin/env node
/**
 * Interactive Bootstrap 5 HITL Questionnaire Generator, Form Response Parser,
 * and optional local submit server for cto-kit.
 *
 * Exports:
 *   - generateHitlQuestionnaire(opts)
 *   - resolveAndParseFormResponse(opts)
 *
 * CLI:
 *   node .cto-kit/scripts/hitl-questionnaire.mjs render [--challenge <ID>] [--images a.png,b.png] [--repo <path>]
 *   node .cto-kit/scripts/hitl-questionnaire.mjs serve [--port 4177] [--repo <path>]
 */

import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_KIT_ROOT = path.resolve(__dirname, "..");

function readJsonSafe(filePath, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function writeAtomic(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, content, "utf8");
  fs.renameSync(tmp, filePath);
}

function findRecommendedIndex(options) {
  if (!Array.isArray(options) || options.length === 0) return 0;
  const idx = options.findIndex((o) => {
    const label = typeof o === "string" ? o : String(o?.label || o?.name || "");
    return /\(recommended\)|\(рекомендуется\)/i.test(label) || o?.recommended === true;
  });
  return idx >= 0 ? idx : 0;
}

function buildQuestionsAndVisuals({ gateId, kind, intakeBrief, techBrief, ledger }) {
  const questions = [];
  const assumptions = [];
  const diagrams = [];
  const referenceTables = [];
  let featuresDraft = [];
  let grayAreas = [];

  if (gateId === "G-2" && kind === "intake" && intakeBrief && typeof intakeBrief === "object") {
    featuresDraft = Array.isArray(intakeBrief.featuresDraft) ? intakeBrief.featuresDraft : [];
    grayAreas = Array.isArray(intakeBrief.grayAreas) ? intakeBrief.grayAreas : [];
    for (const q of Array.isArray(intakeBrief.questions) ? intakeBrief.questions : []) {
      const opts = Array.isArray(q.options) ? q.options : [];
      questions.push({
        id: q.id,
        axis: q.axis || "",
        why: q.why || "",
        prompt: q.prompt || "",
        options: opts,
        recommendedIndex: findRecommendedIndex(opts),
      });
    }
    for (const a of Array.isArray(intakeBrief.explicitAssumptions) ? intakeBrief.explicitAssumptions : []) {
      assumptions.push({ id: a.id, statement: a.statement || "" });
    }
  } else if (gateId === "G-2" && kind === "tech-design" && techBrief && typeof techBrief === "object") {
    // 3 Mermaid views
    if (techBrief.diagrams && typeof techBrief.diagrams === "object") {
      const views = [
        ["asIs", "As-Is Architecture (Current Baseline)"],
        ["proposedSprint", "Proposed Sprint Architecture (Now)"],
        ["targetScaleUp", "Target Scale-Up Architecture (Long-Term)"],
      ];
      for (const [key, title] of views) {
        const dg = techBrief.diagrams[key];
        if (dg?.code) {
          diagrams.push({ title, code: dg.code, caption: dg.caption || "" });
        }
      }
    }
    // Reference tables: Entry Points & SPOFs
    if (Array.isArray(techBrief.entryPointsAndTrustBoundaries) && techBrief.entryPointsAndTrustBoundaries.length > 0) {
      referenceTables.push({
        title: "Entry Points, Trust Boundaries & Weak Spots",
        columns: ["Entry Point", "Trust Boundary", "Weak Spot", "Mitigation Now"],
        rows: techBrief.entryPointsAndTrustBoundaries.map((e) => [
          e.entryPoint || "", e.trustBoundary || "", e.weakSpot || "", e.mitigationNow || "",
        ]),
      });
    }
    if (Array.isArray(techBrief.spofsAndScaleSeams) && techBrief.spofsAndScaleSeams.length > 0) {
      referenceTables.push({
        title: "SPOFs, Bottlenecks & Scale-Up Seams",
        columns: ["Component (Now)", "Known SPOF / Limit", "Port / Seam", "Target Scale-Up", "Migration Trigger"],
        rows: techBrief.spofsAndScaleSeams.map((s) => [
          s.componentNow || "", s.knownSpofOrBottleneck || "", s.portOrSeam || "", s.targetScaleUp || "", s.migrationTrigger || "",
        ]),
      });
    }

    // D1: Architecture Options
    const archOpts = Array.isArray(techBrief.architectureOptions) ? techBrief.architectureOptions : [];
    if (archOpts.length > 0) {
      const recIdx = Math.max(0, archOpts.findIndex((o) => o.id === techBrief.recommendedOptionId));
      questions.push({
        id: "D1",
        axis: "architectureOption",
        why: techBrief.recommendationRationale || "Select the target architecture option before freezing docs/ARCHITECTURE.md and contracts.md.",
        prompt: "Which architecture option should govern this sprint and lay the seam for future scale-up?",
        options: archOpts.map((o) => ({
          id: o.id,
          label: `${o.name}${o.id === techBrief.recommendedOptionId ? " (Recommended)" : ""}`,
          pros: Array.isArray(o.pros) ? o.pros.join("; ") : "",
          cons: Array.isArray(o.cons) ? o.cons.join("; ") : "",
          recommended: o.id === techBrief.recommendedOptionId,
        })),
        recommendedIndex: recIdx,
      });
    }

    // D2: Tech Debt Triage
    const td = techBrief.techDebtTriage || {};
    const pullNow = Array.isArray(td.pullIntoNow) ? td.pullIntoNow.join(", ") : "none";
    const deferNext = Array.isArray(td.deferToNext) ? td.deferToNext.join(", ") : "none";
    const hiRisk = Array.isArray(td.deferredHighRiskNotes) && td.deferredHighRiskNotes.length > 0
      ? ` High-risk deferred notes: ${td.deferredHighRiskNotes.map((n) => `${n.ticketId} (${n.risk || n.reason || ""})`).join("; ")}.`
      : "";
    questions.push({
      id: "D2",
      axis: "techDebtTriage",
      why: `${td.rationale || "Decide which audited tech-debt/security backlog items enter Now vs stay in Next."}${hiRisk}`,
      prompt: `Confirm tech-debt triage (Now: [${pullNow}] | Next: [${deferNext}])?`,
      options: [
        `Approve proposed triage: pull [${pullNow}] into Now and defer [${deferNext}] to Next (Recommended)`,
        "Pull additional high-risk security items into Now (specify ticket IDs in comment)",
        "Defer all non-blocking tech debt to Next and keep Now strictly feature-only",
      ],
      recommendedIndex: 0,
    });

    // D3: Directory Topology & Contracts
    const topo = techBrief.topologyAndContracts || {};
    const topoTicket = topo.targetTopologyTicketId || "unlinked";
    questions.push({
      id: "D3",
      axis: "topologyAndContracts",
      why: `Target topology reform is tracked by ticket ${topoTicket}. ${topo.contractImpactSummary || ""}`.trim(),
      prompt: `Approve target directory topology reform plan linked to ${topoTicket}?`,
      options: [
        `Approve proposed topology plan and enforce accountability via ${topoTicket} (Recommended)`,
        `Approve contracts now, defer full directory move in ${topoTicket} to next sprint`,
      ],
      recommendedIndex: 0,
    });

    // D4: Verification & Testability Plan
    const ver = techBrief.verificationSummary || {};
    questions.push({
      id: "D4",
      axis: "verificationPlan",
      why: ver.summary || "Confirm the live E2E / fixture-replay verification plan in .cto-memory/reports/verification-plan.json before G-3 begins.",
      prompt: "Approve the verification & testability plan (including offline fixture-replay seams where live third-party keys are unavailable)?",
      options: [
        "Approve verification-plan.json as proposed (Recommended)",
        "Require adjustments to E2E verification tiers (specify in comment)",
      ],
      recommendedIndex: 0,
    });

    // Grounded CTO questions
    for (const cq of Array.isArray(techBrief.ctoQuestions) ? techBrief.ctoQuestions : []) {
      const opts = Array.isArray(cq.options) ? cq.options : [];
      questions.push({
        id: cq.id,
        axis: "ctoQuestion",
        why: cq.context || cq.why || "",
        prompt: cq.question || cq.prompt || "",
        options: opts,
        recommendedIndex: findRecommendedIndex(opts),
      });
    }

    // ADR drafts as confirmable assumptions
    for (const adr of Array.isArray(techBrief.adrDrafts) ? techBrief.adrDrafts : []) {
      assumptions.push({
        id: adr.id,
        statement: `${adr.title} — Proposed: ${adr.recommendedOption || "Accept"} (${adr.rationale || ""})`,
      });
    }
  } else {
    // Generic gate / init / risk-signoff / verification-waiver / waive-gate
    questions.push({
      id: "D1",
      axis: `${gateId}:${kind}`,
      why: `Explicit stakeholder / CTO decision required to proceed past ${gateId} (${kind}).`,
      prompt: `Confirm decision for ${gateId} (${kind})?`,
      options: [
        `Approve ${gateId} (${kind}) and proceed (Recommended)`,
        `Hold ${gateId} (${kind}) — request changes before proceeding (describe below)`,
      ],
      recommendedIndex: 0,
    });
  }

  return { questions, assumptions, diagrams, referenceTables, featuresDraft, grayAreas };
}

export function generateHitlQuestionnaire({
  repoRoot,
  kitRoot = DEFAULT_KIT_ROOT,
  checkpoint,
  intakeBrief = null,
  techBrief = null,
  ledger = null,
  summary = "",
  summaryRu = "",
  contextBrief = "",
  contextBriefRu = "",
  owner = "stakeholder",
  images = [],
  extraDiagrams = [],
  artifacts = [],
  ticketIds = [],
}) {
  const tplPath = path.join(kitRoot, "templates", "hitl-questionnaire.html");
  if (!fs.existsSync(tplPath)) {
    throw new Error(`Missing HITL questionnaire template: ${tplPath}`);
  }
  const tpl = fs.readFileSync(tplPath, "utf8");
  const gateId = checkpoint.gateId;
  const kind = checkpoint.kind;
  const challengeId = checkpoint.challengeId;
  const built = buildQuestionsAndVisuals({ gateId, kind, intakeBrief, techBrief, ledger });

  const allDiagrams = [...built.diagrams, ...(Array.isArray(extraDiagrams) ? extraDiagrams : [])];
  const normalizedImages = (Array.isArray(images) ? images : [])
    .filter(Boolean)
    .map((img) => (typeof img === "string" ? { src: img, caption: path.basename(img) } : img));

  const payload = {
    project: ledger?.project || path.basename(repoRoot),
    repoFileBase: `file://${repoRoot.replace(/\\/g, "/")}`,
    gateId,
    kind,
    round: checkpoint.activeRound || 1,
    challengeId,
    requestedAt: checkpoint.requestedAt || new Date().toISOString(),
    owner,
    defaultLang: summaryRu || contextBriefRu ? "ru" : "en",
    summary: summary || checkpoint.summary || "",
    summaryRu: summaryRu || "",
    contextBrief: contextBrief || checkpoint.contextBrief || "",
    contextBriefRu: contextBriefRu || "",
    featuresDraft: built.featuresDraft,
    grayAreas: built.grayAreas,
    diagrams: allDiagrams,
    referenceTables: built.referenceTables,
    images: normalizedImages,
    questions: built.questions,
    assumptions: built.assumptions,
    ticketIds: Array.from(new Set(ticketIds.filter(Boolean))),
    artifacts: Array.from(new Set(artifacts.filter(Boolean))),
  };

  const safeJson = JSON.stringify(payload, null, 2).replace(/<\/script/gi, "<\\/script");
  const html = tpl.replace("__HITL_DATA_JSON__", () => safeJson);

  const reportsDir = path.join(repoRoot, ".cto-memory", "reports");
  const htmlFile = `hitl-${challengeId}.html`;
  const htmlAbs = path.join(reportsDir, htmlFile);
  const activeAbs = path.join(reportsDir, "hitl-active.html");
  writeAtomic(htmlAbs, html);
  writeAtomic(activeAbs, html);

  return {
    htmlAbs,
    htmlRel: `.cto-memory/reports/${htmlFile}`,
    activeAbs,
    activeRel: ".cto-memory/reports/hitl-active.html",
    responseFilename: `hitl-response-${challengeId}.json`,
  };
}

export function resolveAndParseFormResponse({
  repoRoot,
  challengeId,
  responseFileFlag = "",
  fromFormFlag = false,
}) {
  const expectedName = `hitl-response-${challengeId}.json`;
  const reportsTarget = path.join(repoRoot, ".cto-memory", "reports", expectedName);
  const downloadsCandidate = path.join(os.homedir(), "Downloads", expectedName);

  const candidates = [];
  if (responseFileFlag) {
    candidates.push(path.isAbsolute(responseFileFlag) ? responseFileFlag : path.join(repoRoot, responseFileFlag));
  }
  if (fromFormFlag || !responseFileFlag) {
    candidates.push(reportsTarget, downloadsCandidate);
  }

  const foundPath = candidates.find((p) => p && fs.existsSync(p));
  if (!foundPath) {
    return {
      ok: false,
      error: `HITL form response file not found. Looked for:\n  - ${candidates.join("\n  - ")}`,
    };
  }

  const payload = readJsonSafe(foundPath, null);
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: `Invalid JSON in HITL form response: ${foundPath}` };
  }
  if (payload.challengeId !== challengeId) {
    return {
      ok: false,
      error: `HITL form response challengeId mismatch: expected ${challengeId}, got ${payload.challengeId || "missing"} (${foundPath})`,
    };
  }

  // Archive into .cto-memory/reports/ if discovered outside (e.g. ~/Downloads)
  if (path.resolve(foundPath) !== path.resolve(reportsTarget)) {
    writeAtomic(reportsTarget, `${JSON.stringify(payload, null, 2)}\n`);
  }

  const parts = [];
  const answers = Array.isArray(payload.answers) ? payload.answers : [];
  for (const a of answers) {
    let seg = `${a.id}=${a.selectedOption || "?"}`;
    if (a.selectedOption === "CUSTOM" && a.customText) {
      seg += `("${String(a.customText).trim()}")`;
    }
    if (a.comment && String(a.comment).trim()) {
      seg += ` [note: ${String(a.comment).trim()}]`;
    }
    parts.push(seg);
  }
  const assumptions = Array.isArray(payload.assumptions) ? payload.assumptions : [];
  if (assumptions.length > 0) {
    const challenged = assumptions.filter((x) => !x.confirmed || (x.note && String(x.note).trim()));
    if (challenged.length === 0) {
      parts.push(`Assumptions: all ${assumptions.length} confirmed`);
    } else {
      parts.push(
        `Assumptions: ${challenged.map((x) => `${x.id}=${x.confirmed ? "confirmed" : "CHALLENGED"}${x.note ? `(${String(x.note).trim()})` : ""}`).join(", ")}`,
      );
    }
  }
  if (payload.overallNotes && String(payload.overallNotes).trim()) {
    parts.push(`Notes: ${String(payload.overallNotes).trim()}`);
  }

  const userResponse = parts.length > 0
    ? `[Form ${challengeId}] ${parts.join("; ")}`
    : `[Form ${challengeId}] Approved via interactive HITL form`;

  return {
    ok: true,
    userResponse,
    outcome: typeof payload.outcome === "string" && payload.outcome.trim() ? payload.outcome.trim().toLowerCase() : "approved",
    responseRel: `.cto-memory/reports/${expectedName}`,
    responseAbs: reportsTarget,
    payload,
  };
}

// --- CLI ---
function parseCliArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) flags[k] = true;
      else { flags[k] = next; i++; }
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

function runCli() {
  const { positional, flags } = parseCliArgs(process.argv.slice(2));
  const cmd = positional[0] || "";
  const repoRoot = path.resolve(typeof flags.repo === "string" ? flags.repo : process.cwd());

  if (cmd === "render") {
    const hitlState = readJsonSafe(path.join(repoRoot, ".cto-memory", "reports", "hitl-state.json"), null);
    const ledger = readJsonSafe(path.join(repoRoot, ".cto-memory", "reports", "ledger.json"), null);
    const journal = readJsonSafe(path.join(repoRoot, ".cto-memory", "reports", "journal.json"), null);
    if (!hitlState?.checkpoints) {
      console.error("Error: no .cto-memory/reports/hitl-state.json found.");
      process.exit(1);
    }
    const targetChallenge = typeof flags.challenge === "string" ? flags.challenge.trim() : "";
    const cps = Object.values(hitlState.checkpoints);
    const cp = targetChallenge
      ? cps.find((c) => c.challengeId === targetChallenge)
      : cps.find((c) => c.status === "AWAITING_USER") || cps[cps.length - 1];
    if (!cp) {
      console.error(`Error: HITL checkpoint not found (${targetChallenge || "active"}).`);
      process.exit(1);
    }

    let intakeBrief = null;
    let techBrief = null;
    if (cp.briefPath) {
      const absBrief = path.join(repoRoot, cp.briefPath);
      if (cp.gateId === "G-2" && cp.kind === "intake") intakeBrief = readJsonSafe(absBrief, null);
      if (cp.gateId === "G-2" && cp.kind === "tech-design") techBrief = readJsonSafe(absBrief, null);
    }

    // Try to recover Russian summary/context from the matching journal entry
    const jEntry = Array.isArray(journal?.entries)
      ? [...journal.entries].reverse().find((e) => e.kind === "hitl-request" && String(e.summary || "").includes(cp.challengeId))
      : null;
    const summaryRu = jEntry?.ru?.summary ? jEntry.ru.summary.replace(new RegExp(`^\\[${cp.challengeId}\\]\\s*`), "") : "";
    const contextBriefRu = jEntry?.ru?.blocks?.find((b) => b.type === "callout")?.body || "";

    const images = typeof flags.images === "string"
      ? flags.images.split(",").map((s) => s.trim()).filter(Boolean)
      : [];

    const out = generateHitlQuestionnaire({
      repoRoot,
      checkpoint: cp,
      intakeBrief,
      techBrief,
      ledger,
      summary: cp.summary || "",
      summaryRu,
      contextBrief: cp.contextBrief || "",
      contextBriefRu,
      owner: cp.kind === "tech-design" ? "human-cto" : "product-owner",
      images,
      artifacts: [".cto-memory/reports/hitl-state.json", ...(cp.briefPath ? [cp.briefPath] : [])],
      ticketIds: [cp.intakeTicketId, techBrief?.topologyAndContracts?.targetTopologyTicketId].filter(Boolean),
    });
    console.log(`Generated HITL questionnaire: ${out.htmlAbs}`);
    console.log(`Active alias: ${out.activeAbs}`);
    return;
  }

  if (cmd === "serve") {
    const port = Number(flags.port || 4177);
    const reportsDir = path.join(repoRoot, ".cto-memory", "reports");
    const mime = {
      ".html": "text/html; charset=utf-8",
      ".js": "application/javascript; charset=utf-8",
      ".json": "application/json; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".svg": "image/svg+xml",
    };

    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      if (req.method === "POST" && urlPath === "/api/hitl-submit") {
        let body = "";
        req.on("data", (c) => { body += c; if (body.length > 2_000_000) req.destroy(); });
        req.on("end", () => {
          try {
            const payload = JSON.parse(body);
            if (!payload?.challengeId || !/^HITL-[A-Z0-9-]+$/.test(payload.challengeId)) {
              res.writeHead(400, { "Content-Type": "application/json" });
              res.end(JSON.stringify({ ok: false, error: "Invalid challengeId" }));
              return;
            }
            const outFile = path.join(reportsDir, `hitl-response-${payload.challengeId}.json`);
            writeAtomic(outFile, `${JSON.stringify(payload, null, 2)}\n`);
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: true, file: `.cto-memory/reports/hitl-response-${payload.challengeId}.json` }));
            console.log(`[hitl-server] Saved ${outFile}`);
          } catch (e) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: e.message }));
          }
        });
        return;
      }

      const rel = urlPath === "/" ? "hitl-active.html" : urlPath.replace(/^\/+/, "");
      const abs = path.resolve(reportsDir, rel);
      if (!abs.startsWith(path.resolve(reportsDir)) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not found");
        return;
      }
      const ext = path.extname(abs).toLowerCase();
      res.writeHead(200, { "Content-Type": mime[ext] || "application/octet-stream" });
      fs.createReadStream(abs).pipe(res);
    });

    server.listen(port, "127.0.0.1", () => {
      console.log(`HITL Questionnaire Server listening at http://127.0.0.1:${port}/hitl-active.html`);
      console.log(`Serving: ${reportsDir} (POST /api/hitl-submit writes directly to .cto-memory/reports/)`);
    });
    return;
  }

  console.error("Usage: hitl-questionnaire.mjs <render|serve> [--challenge <ID>] [--port 4177] [--repo <path>]");
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runCli();
}
