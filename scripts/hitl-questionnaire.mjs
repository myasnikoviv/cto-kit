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

function buildQuestionsAndVisuals({ gateId, kind, intakeBrief, techBrief, testPlan, ledger }) {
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
    for (const p of Array.isArray(intakeBrief.productBrainstorm) ? intakeBrief.productBrainstorm : []) {
      const rec = String(p.recommendedDecision || "next").toLowerCase();
      const recIdx = rec === "now" ? 0 : (rec === "drop" ? 2 : 1);
      const epicHint = intakeBrief.productExpansionBacklogEpicId ? ` (tracked under ${intakeBrief.productExpansionBacklogEpicId})` : "";
      questions.push({
        id: p.id,
        axis: "productBrainstorm",
        why: `Product Value-Add Brainstorm (${p.effortDelta || "TBD"}): ${p.userValue || ""}`,
        prompt: `[Brainstorm] ${p.title} — include in this sprint or park in Backlog${epicHint}?`,
        options: [
          `Pull into Now (Sprint 1)${rec === "now" ? " (Recommended)" : ""}`,
          `Park in Backlog Epic (Next)${epicHint}${rec === "next" ? " (Recommended)" : ""}`,
          `Drop (Out of scope)${rec === "drop" ? " (Recommended)" : ""}`,
        ],
        recommendedIndex: recIdx,
      });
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
    if (Array.isArray(techBrief.reusedRepoCapabilities) && techBrief.reusedRepoCapabilities.length > 0) {
      referenceTables.push({
        title: "Existing Repo Capabilities Disposition (Reuse vs Defer)",
        columns: ["Capability", "Source Path", "Disposition", "Rationale"],
        rows: techBrief.reusedRepoCapabilities.map((c) => [
          c.capability || "", c.sourcePath || "", c.disposition || "", c.rationale || "",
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

    // D5: Target Scale-Up Architecture Options (3 tiers: conservative / moderate / transformative) + Backlog Epic
    const targetOpts = Array.isArray(techBrief.targetScaleUpOptions) ? techBrief.targetScaleUpOptions : [];
    if (targetOpts.length > 0) {
      const recTIdx = Math.max(0, targetOpts.findIndex((o) => o.id === techBrief.recommendedTargetOptionId));
      const epicId = techBrief.targetScaleUpBacklogEpicId || "unlinked";
      questions.push({
        id: "D5",
        axis: "targetScaleUp",
        why: `Choose the long-term Target Scale-Up platform & libraries (Conservative vs Moderate vs Transformative — explicitly showing which repo constraints can be relaxed). Tracked in backlog by ${epicId} so the approved target never hangs in mid-air.`,
        prompt: `Which Target Scale-Up architecture horizon should govern our port seams and backlog epic ${epicId}?`,
        options: targetOpts.map((o) => {
          const stack = Array.isArray(o.stackAndLibraries) && o.stackAndLibraries.length ? `Stack: ${o.stackAndLibraries.join(", ")}` : "";
          const relaxed = Array.isArray(o.relaxedRepoConstraints) && o.relaxedRepoConstraints.length
            ? `Relaxed repo rules: ${o.relaxedRepoConstraints.join("; ")}`
            : "Relaxed repo rules: none (stays within current repo rules)";
          const trigger = o.migrationTrigger ? `Trigger: ${o.migrationTrigger}` : "";
          return {
            id: o.id,
            label: `[${String(o.tier || "").toUpperCase()}] ${o.name}${o.id === techBrief.recommendedTargetOptionId ? " (Recommended)" : ""} — ${[stack, relaxed].filter(Boolean).join(" | ")}`,
            pros: [...(Array.isArray(o.pros) ? o.pros : []), ...(trigger ? [trigger] : [])].join("; "),
            cons: Array.isArray(o.cons) ? o.cons.join("; ") : "",
            recommended: o.id === techBrief.recommendedTargetOptionId,
          };
        }),
        recommendedIndex: recTIdx,
      });
    }

    // D6: AI Pipeline Classification / Guardrail Strategy & Tokenomics (when declared)
    if (techBrief.aiPipelineStrategy && typeof techBrief.aiPipelineStrategy === "object") {
      const ai = techBrief.aiPipelineStrategy;
      const gaps = Array.isArray(ai.knownSemanticGaps) && ai.knownSemanticGaps.length
        ? ` Known semantic gaps: ${ai.knownSemanticGaps.join("; ")}.`
        : "";
      const tok = Array.isArray(ai.tokenomicsControls) && ai.tokenomicsControls.length
        ? ` Tokenomics & context-budget controls: ${ai.tokenomicsControls.join("; ")}.`
        : "";
      const secondOption =
        ai.mode === "hybrid-deterministic-and-llm-judge"
          ? "Maximize LLM semantic handling (shift classification & intent to LLM with thin pluggable locale-pack fallback)"
          : "Upgrade to hybrid (fast deterministic pre-check + async LLM JSON judge reusing existing repo proxy)";
      questions.push({
        id: "D6",
        axis: "aiPipelineStrategy",
        why: `${ai.rationale || ""}${gaps}${tok}`.trim(),
        prompt: `Approve AI pipeline evaluation & tokenomics strategy (proposed: ${ai.mode})?`,
        options: [
          `Approve proposed strategy: ${ai.mode} (Recommended)`,
          secondOption,
          "Use deterministic-only (remove any dangling async hooks and log semantic gaps to backlog)",
        ],
        recommendedIndex: 0,
      });
    }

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
  } else if (gateId === "G-2" && kind === "test-plan" && testPlan && typeof testPlan === "object") {
    if (Array.isArray(testPlan.existingTestGaps) && testPlan.existingTestGaps.length > 0) {
      referenceTables.push({
        title: "Existing Test Suite Gaps & Blind Spots",
        columns: ["ID", "Area", "Severity", "Layer", "Missing Edge Case"],
        rows: testPlan.existingTestGaps.map((g) => [
          g.id || "", g.area || "", g.severity || "", g.recommendedLayer || "", g.missingEdgeCase || "",
        ]),
      });
    }
    if (Array.isArray(testPlan.edgeCaseMatrix) && testPlan.edgeCaseMatrix.length > 0) {
      referenceTables.push({
        title: "Multi-Layer Edge-Case Matrix",
        columns: ["Scenario", "Layers", "Notes"],
        rows: testPlan.edgeCaseMatrix.map((r) => [
          r.scenario || "", Array.isArray(r.layers) ? r.layers.join(", ") : "", r.notes || "",
        ]),
      });
    }
    for (const h of Array.isArray(testPlan.syntheticHarnessProposals) ? testPlan.syntheticHarnessProposals : []) {
      const rec = String(h.recommendedDecision || "now").toLowerCase();
      const recIdx = rec === "now" ? 0 : (rec === "drop" ? 2 : 1);
      questions.push({
        id: h.id,
        axis: "syntheticHarness",
        why: `Target boundary: ${h.targetBoundary} | Zero-key offline: ${h.zeroKeyCompatible ? "YES" : "NO"} | Mechanism: ${h.mechanism}${h.commandOrEntrypoint ? ` | Command: ${h.commandOrEntrypoint}` : ""}`,
        prompt: `[Test Harness] ${h.title} — build in this sprint or park in Backlog?`,
        options: [
          `Build in Now (Sprint ticket)${rec === "now" ? " (Recommended)" : ""}`,
          `Park in Backlog (Next sprint)${rec === "next" ? " (Recommended)" : ""}`,
          `Drop${rec === "drop" ? " (Recommended)" : ""}`,
        ],
        recommendedIndex: recIdx,
      });
    }
    if (questions.length === 0) {
      questions.push({
        id: "TP-1",
        axis: "testPlan",
        why: "Confirm the verification-plan.json test strategy and E2E tiers before G-3 implementation.",
        prompt: "Approve the Test Strategy & Verification Plan?",
        options: ["Approve test strategy as proposed (Recommended)", "Request changes (describe below)"],
        recommendedIndex: 0,
      });
    }
  } else if (gateId === "G-1" && kind === "init") {
    questions.push(
      {
        id: "Q-INIT-1",
        axis: "governanceTrack",
        why: "Determines which stage gates (G-1..G-5) are mandatory vs skipped.",
        prompt: "Which Governance Track should govern this session?",
        options: [
          "Track B — Full lifecycle G-1..G-5 (Audit, Intake, Spec/Mockups, Arch, Sprint Build, E2E + Bar-Raiser) (Recommended)",
          "Track A — Scoped engineering bugfix/refactor (G-1 -> G-3 -> G-4)",
          "Track T — Tech-debt / architecture improvement cycle",
        ],
        recommendedIndex: 0,
      },
      {
        id: "Q-INIT-2",
        axis: "timebox",
        why: "PM, Architect, and Project Manager use projectProfile.timebox to scope Now vs BACKLOG and decide between lean ports and heavy infra.",
        prompt: "Timebox & Session Budget for this delivery?",
        options: [
          "Live Session / Short Timebox (~60–90 min — lean MVP + clean ports, defer heavy infra to BACKLOG) (Recommended)",
          "Focused Session (2–4 hours — deeper coverage + extra polish)",
          "Mini-Sprint (1–2 days — extended edge-case & infra hardening)",
          "Full Sprint (1–2 weeks — end-to-end production build)",
          "Open / Unbounded (no hard timebox constraint)",
        ],
        recommendedIndex: 0,
      },
      {
        id: "Q-INIT-3",
        axis: "executionMode",
        why: "Controls whether the Orchestrator pauses at every HITL checkpoint or runs unattended after G-1+G-2.",
        prompt: "Preferred HITL Execution Mode?",
        options: [
          "Strict Interactive — pause at every HITL decision gate (Recommended)",
          "Autonomous — consolidated sign-off checkpoint",
        ],
        recommendedIndex: 0,
      },
      {
        id: "Q-INIT-4",
        axis: "hitlSignoff",
        why: "Selects how approvals are recorded in hitl-state.json.",
        prompt: "Preferred HITL Sign-off Channel?",
        options: [
          "Chat or Interactive HTML Form (Recommended)",
          "Human CLI (explicit approve-hitl command in terminal)",
        ],
        recommendedIndex: 0,
      },
    );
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

function localizePack({ enBuilt, locPack, locCode, summary, summaryRu, contextBrief, contextBriefRu, gateId, kind }) {
  const isRu = locCode === "ru";
  const lp = locPack && typeof locPack === "object" ? locPack : {};
  const locSummary = String(lp.summary || (isRu ? summaryRu : "") || summary || "");
  const locContext = String(
    lp.contextBrief ||
    (lp.contextNarrative ? [lp.contextNarrative.repoBaseline, lp.contextNarrative.problemAndConstraints, lp.contextNarrative.fitWithTargetArchitecture].filter(Boolean).join(" ") : "") ||
    (isRu ? contextBriefRu : "") ||
    contextBrief || "",
  );

  // Features draft
  const locFeatMap = new Map((Array.isArray(lp.featuresDraft) ? lp.featuresDraft : []).map((f) => [String(f?.id || ""), f]));
  const featuresDraft = enBuilt.featuresDraft.map((f) => {
    const lf = locFeatMap.get(String(f.id || ""));
    return lf ? { ...f, name: lf.name || f.name } : f;
  });

  // Gray areas
  const grayAreas = Array.isArray(lp.grayAreas) && lp.grayAreas.length > 0 ? lp.grayAreas : enBuilt.grayAreas;

  // Diagrams (localize title & caption while keeping Mermaid code identical)
  const ruDiagTitles = {
    asIs: "Архитектура As-Is (текущее состояние)",
    proposedSprint: "Предлагаемая архитектура спринта (Now)",
    targetScaleUp: "Целевая архитектура масштабирования (Target)",
  };
  const diagKeys = ["asIs", "proposedSprint", "targetScaleUp"];
  const diagrams = enBuilt.diagrams.map((dg, idx) => {
    const dk = diagKeys[idx];
    const ldg = dk && lp.diagrams?.[dk] ? lp.diagrams[dk] : null;
    return {
      ...dg,
      title: ldg?.title || (isRu && dk ? ruDiagTitles[dk] : dg.title),
      caption: ldg?.caption || dg.caption,
    };
  });

  // Reference tables
  const referenceTables = enBuilt.referenceTables.map((tbl, idx) => {
    if (isRu && idx === 0 && Array.isArray(lp.entryPointsAndTrustBoundaries)) {
      return {
        title: "Точки входа, границы доверия и слабые места",
        columns: ["Точка входа", "Граница доверия", "Слабое место", "Защита сейчас"],
        rows: lp.entryPointsAndTrustBoundaries.map((e) => [e.entryPoint || "", e.trustBoundary || "", e.weakSpot || "", e.mitigationNow || ""]),
      };
    }
    if (isRu && idx === 1 && Array.isArray(lp.spofsAndScaleSeams)) {
      return {
        title: "SPOF, узкие места и швы масштабирования (Scale-Up Seams)",
        columns: ["Компонент (Now)", "SPOF / Лимит", "Порт / Шов", "Целевое масштабирование", "Триггер"],
        rows: lp.spofsAndScaleSeams.map((s) => [s.componentNow || "", s.knownSpofOrBottleneck || "", s.portOrSeam || "", s.targetScaleUp || "", s.migrationTrigger || ""]),
      };
    }
    return tbl;
  });

  // Questions
  const locQMap = new Map((Array.isArray(lp.questions) ? lp.questions : []).map((q) => [String(q?.id || "").toUpperCase(), q]));
  const locCtoQMap = new Map((Array.isArray(lp.ctoQuestions) ? lp.ctoQuestions : []).map((q) => [String(q?.id || "").toUpperCase(), q]));
  const locArchOptMap = new Map((Array.isArray(lp.architectureOptions) ? lp.architectureOptions : []).map((o) => [String(o?.id || ""), o]));
  const locTargetOptMap = new Map((Array.isArray(lp.targetScaleUpOptions) ? lp.targetScaleUpOptions : []).map((o) => [String(o?.id || ""), o]));

  const questions = enBuilt.questions.map((q) => {
    const qid = String(q.id || "").toUpperCase();
    if (locQMap.has(qid)) {
      const lq = locQMap.get(qid);
      return {
        ...q,
        why: lq.why || q.why,
        prompt: lq.prompt || q.prompt,
        options: Array.isArray(lq.options) && lq.options.length > 0 ? lq.options : q.options,
      };
    }
    if (locCtoQMap.has(qid)) {
      const lq = locCtoQMap.get(qid);
      return {
        ...q,
        why: lq.context || lq.why || q.why,
        prompt: lq.question || lq.prompt || q.prompt,
        options: Array.isArray(lq.options) && lq.options.length > 0 ? lq.options : q.options,
      };
    }
    if (gateId === "G-2" && kind === "tech-design" && qid === "D1" && locArchOptMap.size > 0) {
      return {
        ...q,
        why: lp.recommendationRationale || q.why,
        prompt: isRu ? "Какой вариант архитектуры утверждаем для этого спринта и будущего масштабирования?" : q.prompt,
        options: q.options.map((opt) => {
          const lo = typeof opt === "object" ? locArchOptMap.get(String(opt.id || "")) : null;
          if (!lo) return opt;
          return {
            ...opt,
            label: `${lo.name || opt.label}${opt.recommended ? (isRu ? " (Рекомендуется)" : " (Recommended)") : ""}`,
            pros: Array.isArray(lo.pros) ? lo.pros.join("; ") : opt.pros,
            cons: Array.isArray(lo.cons) ? lo.cons.join("; ") : opt.cons,
          };
        }),
      };
    }
    if (gateId === "G-2" && kind === "tech-design" && qid === "D5" && (isRu || locTargetOptMap.size > 0)) {
      return {
        ...q,
        why: lp.targetScaleUpRationale || (isRu
          ? "Выберите долгосрочную целевую архитектуру (Консервативная vs Умеренная vs Сильная переделка — с явным перечнем правил репо, которые снимаются). Зафиксировано в бэклоге, чтобы целевой план не повис в воздухе."
          : q.why),
        prompt: isRu ? "Какой горизонт целевой Scale-Up архитектуры утверждаем для портов и эпика в бэклоге?" : q.prompt,
        options: q.options.map((opt) => {
          const lo = typeof opt === "object" ? locTargetOptMap.get(String(opt.id || "")) : null;
          if (!lo) return opt;
          const stack = Array.isArray(lo.stackAndLibraries) && lo.stackAndLibraries.length ? `Стек: ${lo.stackAndLibraries.join(", ")}` : "";
          const relaxed = Array.isArray(lo.relaxedRepoConstraints) && lo.relaxedRepoConstraints.length
            ? `Снимаемые правила репо: ${lo.relaxedRepoConstraints.join("; ")}`
            : "Снимаемые правила репо: нет (в рамках текущих правил)";
          return {
            ...opt,
            label: `${lo.name || opt.label}${opt.recommended ? (isRu ? " (Рекомендуется)" : " (Recommended)") : ""}${stack || relaxed ? ` — ${[stack, relaxed].filter(Boolean).join(" | ")}` : ""}`,
            pros: Array.isArray(lo.pros) ? lo.pros.join("; ") : opt.pros,
            cons: Array.isArray(lo.cons) ? lo.cons.join("; ") : opt.cons,
          };
        }),
      };
    }
    if (isRu && gateId === "G-1" && kind === "init") {
      if (qid === "Q-INIT-1") {
        return {
          ...q,
          why: "Определяет набор обязательных гейтов (G-1..G-5) для текущей задачи.",
          prompt: "Какой трек пайплайна выбираем для этой сессии?",
          options: [
            "Track B — Полный цикл G-1..G-5 (Аудит, Интейк, Спека/Мокапы, Архитектура, Спринт, E2E + Bar-Raiser) (Рекомендуется)",
            "Track A — Точечный багфикс или рефакторинг (G-1 -> G-3 -> G-4)",
            "Track T — Цикл закрытия техдолга или архитектурной реформы",
          ],
        };
      }
      if (qid === "Q-INIT-2") {
        return {
          ...q,
          why: "Фиксирует projectProfile.timebox в ledger.json, чтобы PM, Архитектор и Project Manager осознанно делили скоуп на Now и BACKLOG.",
          prompt: "Таймбокс и бюджет времени на текущую задачу?",
          options: [
            "Лайв-сессия / короткий таймбокс (~60–90 мин — чистые порты и MVP в Now, тяжёлая инфра в BACKLOG) (Рекомендуется)",
            "Фокусная сессия (2–4 часа — расширенное покрытие и доработка деталей)",
            "Мини-спринт (1–2 дня — глубокая проработка edge-кейсов и инфры)",
            "Полноценный спринт (1–2 недели — полная production-реализация)",
            "Открытый / без жёсткого таймбокса (open)",
          ],
        };
      }
      if (qid === "Q-INIT-3") {
        return {
          ...q,
          why: "Определяет, останавливается ли оркестратор на каждом HITL-гейте или проходит этапы с единым аппрувом.",
          prompt: "Режим прохождения HITL-остановок?",
          options: [
            "Strict Interactive — пауза на каждом HITL-решении (Рекомендуется)",
            "Autonomous — объединённая точка утверждения",
          ],
        };
      }
      if (qid === "Q-INIT-4") {
        return {
          ...q,
          why: "Выбирает способ фиксации ответов в hitl-state.json.",
          prompt: "Способ подтверждения HITL-решений?",
          options: [
            "Чат или интерактивная HTML-форма (Рекомендуется)",
            "Human CLI (подтверждение через терминал командой approve-hitl)",
          ],
        };
      }
    }
    if (isRu && gateId !== "G-2" && qid === "D1" && q.options.length === 2) {
      return {
        ...q,
        why: `Требуется явное подтверждение для перехода дальше этапа ${gateId} (${kind}).`,
        prompt: `Подтвердить решение по этапу ${gateId} (${kind})?`,
        options: [
          `Утвердить ${gateId} (${kind}) и продолжить (Рекомендуется)`,
          `Приостановить ${gateId} (${kind}) — внести правки (опишите ниже)`,
        ],
      };
    }
    return q;
  });

  // Assumptions / ADRs
  const locAMap = new Map((Array.isArray(lp.explicitAssumptions) ? lp.explicitAssumptions : []).map((a) => [String(a?.id || "").toUpperCase(), a]));
  const locAdrMap = new Map((Array.isArray(lp.adrDrafts) ? lp.adrDrafts : []).map((a) => [String(a?.id || "").toUpperCase(), a]));
  const assumptions = enBuilt.assumptions.map((a) => {
    const aid = String(a.id || "").toUpperCase();
    if (locAMap.has(aid)) return { ...a, statement: locAMap.get(aid).statement || a.statement };
    if (locAdrMap.has(aid)) {
      const la = locAdrMap.get(aid);
      return { ...a, statement: `${la.title || aid} — Предложение: ${la.recommendedOption || "Принять"} (${la.rationale || ""})` };
    }
    return a;
  });

  return {
    summary: locSummary,
    contextBrief: locContext,
    featuresDraft,
    grayAreas,
    diagrams,
    referenceTables,
    questions,
    assumptions,
  };
}

export function generateHitlQuestionnaire({
  repoRoot,
  kitRoot = DEFAULT_KIT_ROOT,
  checkpoint,
  intakeBrief = null,
  techBrief = null,
  testPlan = null,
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
  const built = buildQuestionsAndVisuals({ gateId, kind, intakeBrief, techBrief, testPlan, ledger });

  const allDiagrams = [...built.diagrams, ...(Array.isArray(extraDiagrams) ? extraDiagrams : [])];
  const enBuilt = { ...built, diagrams: allDiagrams };
  const normalizedImages = (Array.isArray(images) ? images : [])
    .filter(Boolean)
    .map((img) => (typeof img === "string" ? { src: img, caption: path.basename(img) } : img));

  const srcBrief = intakeBrief || techBrief || {};
  const locales = {
    en: {
      summary: summary || checkpoint.summary || "",
      contextBrief: contextBrief || checkpoint.contextBrief || "",
      featuresDraft: enBuilt.featuresDraft,
      grayAreas: enBuilt.grayAreas,
      diagrams: enBuilt.diagrams,
      referenceTables: enBuilt.referenceTables,
      questions: enBuilt.questions,
      assumptions: enBuilt.assumptions,
    },
  };

  // Collect all declared locales (supports brief.locales.<lang> and shorthand brief.ru)
  const declaredLocales = new Set(["ru"]);
  if (srcBrief.locales && typeof srcBrief.locales === "object") {
    for (const k of Object.keys(srcBrief.locales)) declaredLocales.add(k.toLowerCase());
  }
  for (const locCode of declaredLocales) {
    if (locCode === "en") continue;
    const locPack = (srcBrief.locales && srcBrief.locales[locCode]) || srcBrief[locCode] || null;
    locales[locCode] = localizePack({
      enBuilt,
      locPack,
      locCode,
      summary: summary || checkpoint.summary || "",
      summaryRu,
      contextBrief: contextBrief || checkpoint.contextBrief || "",
      contextBriefRu,
      gateId,
      kind,
    });
  }

  const preferredLocale = String(ledger?.projectProfile?.preferredLocale || "").trim().toLowerCase();
  const defaultLang = preferredLocale && locales[preferredLocale]
    ? preferredLocale
    : (summaryRu || contextBriefRu || srcBrief.locales?.ru || srcBrief.ru ? "ru" : "en");

  const ticketMap = {};
  for (const tk of Array.isArray(ledger?.tickets) ? ledger.tickets : []) {
    if (!tk || !tk.id) continue;
    ticketMap[String(tk.id).toUpperCase()] = {
      id: tk.id,
      title: tk.title || "",
      status: tk.status || "",
      priority: tk.priority || "",
      points: tk.points ?? null,
      gateId: tk.gateId || "",
      type: tk.type || "",
      parentId: tk.parentId || "",
      owner: tk.owner || "",
      description: tk.description || "",
      scope: Array.isArray(tk.scope) ? tk.scope : [],
      acceptanceCriteria: Array.isArray(tk.acceptanceCriteria) ? tk.acceptanceCriteria : [],
      artifacts: Array.isArray(tk.artifacts) ? tk.artifacts : [],
    };
  }

  const payload = {
    project: ledger?.project || path.basename(repoRoot),
    repoFileBase: `file://${repoRoot.replace(/\\/g, "/")}`,
    gateId,
    kind,
    round: checkpoint.activeRound || 1,
    challengeId,
    requestedAt: checkpoint.requestedAt || new Date().toISOString(),
    owner,
    defaultLang,
    availableLocales: Object.keys(locales),
    locales,
    tickets: ticketMap,
    // Keep top-level EN fields for backward compatibility
    summary: locales.en.summary,
    summaryRu: locales.ru?.summary || summaryRu || "",
    contextBrief: locales.en.contextBrief,
    contextBriefRu: locales.ru?.contextBrief || contextBriefRu || "",
    featuresDraft: locales.en.featuresDraft,
    grayAreas: locales.en.grayAreas,
    diagrams: locales.en.diagrams,
    referenceTables: locales.en.referenceTables,
    images: normalizedImages,
    questions: locales.en.questions,
    assumptions: locales.en.assumptions,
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
    } else if (gateId === "G-1" && kind === "init") {
    questions.push(
      {
        id: "Q-INIT-1",
        axis: "governanceTrack",
        why: "Determines which stage gates (G-1..G-5) are mandatory vs skipped.",
        prompt: "Which Governance Track should govern this session?",
        options: [
          "Track B — Full lifecycle G-1..G-5 (Audit, Intake, Spec/Mockups, Arch, Sprint Build, E2E + Bar-Raiser) (Recommended)",
          "Track A — Scoped engineering bugfix/refactor (G-1 -> G-3 -> G-4)",
          "Track T — Tech-debt / architecture improvement cycle",
        ],
        recommendedIndex: 0,
      },
      {
        id: "Q-INIT-2",
        axis: "timebox",
        why: "PM, Architect, and Project Manager use projectProfile.timebox to scope Now vs BACKLOG and decide between lean ports and heavy infra.",
        prompt: "Timebox & Session Budget for this delivery?",
        options: [
          "Live Session / Short Timebox (~60–90 min — lean MVP + clean ports, defer heavy infra to BACKLOG) (Recommended)",
          "Focused Session (2–4 hours — deeper coverage + extra polish)",
          "Mini-Sprint (1–2 days — extended edge-case & infra hardening)",
          "Full Sprint (1–2 weeks — end-to-end production build)",
          "Open / Unbounded (no hard timebox constraint)",
        ],
        recommendedIndex: 0,
      },
      {
        id: "Q-INIT-3",
        axis: "executionMode",
        why: "Controls whether the Orchestrator pauses at every HITL checkpoint or runs unattended after G-1+G-2.",
        prompt: "Preferred HITL Execution Mode?",
        options: [
          "Strict Interactive — pause at every HITL decision gate (Recommended)",
          "Autonomous — consolidated sign-off checkpoint",
        ],
        recommendedIndex: 0,
      },
      {
        id: "Q-INIT-4",
        axis: "hitlSignoff",
        why: "Selects how approvals are recorded in hitl-state.json.",
        prompt: "Preferred HITL Sign-off Channel?",
        options: [
          "Chat or Interactive HTML Form (Recommended)",
          "Human CLI (explicit approve-hitl command in terminal)",
        ],
        recommendedIndex: 0,
      },
    );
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
    } else if (gateId === "G-1" && kind === "init") {
    questions.push(
      {
        id: "Q-INIT-1",
        axis: "governanceTrack",
        why: "Determines which stage gates (G-1..G-5) are mandatory vs skipped.",
        prompt: "Which Governance Track should govern this session?",
        options: [
          "Track B — Full lifecycle G-1..G-5 (Audit, Intake, Spec/Mockups, Arch, Sprint Build, E2E + Bar-Raiser) (Recommended)",
          "Track A — Scoped engineering bugfix/refactor (G-1 -> G-3 -> G-4)",
          "Track T — Tech-debt / architecture improvement cycle",
        ],
        recommendedIndex: 0,
      },
      {
        id: "Q-INIT-2",
        axis: "timebox",
        why: "PM, Architect, and Project Manager use projectProfile.timebox to scope Now vs BACKLOG and decide between lean ports and heavy infra.",
        prompt: "Timebox & Session Budget for this delivery?",
        options: [
          "Live Session / Short Timebox (~60–90 min — lean MVP + clean ports, defer heavy infra to BACKLOG) (Recommended)",
          "Focused Session (2–4 hours — deeper coverage + extra polish)",
          "Mini-Sprint (1–2 days — extended edge-case & infra hardening)",
          "Full Sprint (1–2 weeks — end-to-end production build)",
          "Open / Unbounded (no hard timebox constraint)",
        ],
        recommendedIndex: 0,
      },
      {
        id: "Q-INIT-3",
        axis: "executionMode",
        why: "Controls whether the Orchestrator pauses at every HITL checkpoint or runs unattended after G-1+G-2.",
        prompt: "Preferred HITL Execution Mode?",
        options: [
          "Strict Interactive — pause at every HITL decision gate (Recommended)",
          "Autonomous — consolidated sign-off checkpoint",
        ],
        recommendedIndex: 0,
      },
      {
        id: "Q-INIT-4",
        axis: "hitlSignoff",
        why: "Selects how approvals are recorded in hitl-state.json.",
        prompt: "Preferred HITL Sign-off Channel?",
        options: [
          "Chat or Interactive HTML Form (Recommended)",
          "Human CLI (explicit approve-hitl command in terminal)",
        ],
        recommendedIndex: 0,
      },
    );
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
      ticketIds: [cp.intakeTicketId, techBrief?.topologyAndContracts?.targetTopologyTicketId, techBrief?.targetScaleUpBacklogEpicId].filter(Boolean),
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
