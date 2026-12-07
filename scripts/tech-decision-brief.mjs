#!/usr/bin/env node
/**
 * Canonical validator for `.cto-memory/reports/tech-decision-brief.json` (G-2:tech-design / Human-as-CTO Decision Card).
 * Ensures the Human CTO explicitly reviews & approves BEFORE docs/ARCHITECTURE.md & contracts.md are frozen:
 *   D1: 2+ Architecture Options & trade-offs
 *   D2: Tech-Debt Triage proposal (Now vs Deferred High-Risk items)
 *   D3: Module Topology, Contracts & Mandatory Backlog Ticket for Target Directory Reform
 *   D4: Verification & External-Dependency Strategy summary
 */
import crypto from "node:crypto";
import fs from "node:fs";

const PLACEHOLDER_RE = /^(?:tbd|n\/a|none|pending|todo|placeholder)$/i;

export function hashTechDecisionBrief(rawText) {
  return crypto.createHash("sha256").update(String(rawText || ""), "utf8").digest("hex");
}

export function validateTechDecisionBrief(brief, { ledger = null } = {}) {
  const errors = [];
  if (!brief || typeof brief !== "object" || Array.isArray(brief)) {
    return { ok: false, errors: ["tech-decision-brief.json must be a JSON object"], round: 0, recommendedOptionId: null };
  }

  if (!["architect", "systems-architect", "project-manager"].includes(String(brief.authoredBy || ""))) {
    errors.push(`authoredBy must be "architect", "systems-architect", or "project-manager" (got ${JSON.stringify(brief.authoredBy)})`);
  }

  const round = Number(brief.round || 1);
  if (!Number.isInteger(round) || round < 1) {
    errors.push(`round must be an integer >= 1 (got ${JSON.stringify(brief.round)})`);
  }

  const contextBrief = String(brief.contextBrief || "").trim();
  if (contextBrief.length < 80 || PLACEHOLDER_RE.test(contextBrief)) {
    errors.push(`contextBrief must be >= 80 chars summarizing architectural constraints & decisions (got ${contextBrief.length} chars)`);
  }

  // D1: Architecture Options (at least 2 concrete options + recommendation)
  const options = Array.isArray(brief.architectureOptions) ? brief.architectureOptions : [];
  const optionIds = new Set();
  if (options.length < 2) {
    errors.push(`D1 architectureOptions[] must present at least 2 concrete architectural approaches for Human CTO choice (got ${options.length})`);
  } else {
    options.forEach((opt, idx) => {
      const oid = String(opt?.id || "").trim();
      const name = String(opt?.name || "").trim();
      const pros = Array.isArray(opt?.pros) ? opt.pros.filter((x) => String(x || "").trim().length >= 5) : [];
      const cons = Array.isArray(opt?.cons) ? opt.cons.filter((x) => String(x || "").trim().length >= 5) : [];
      if (!oid || name.length < 5) errors.push(`architectureOptions[${idx}] must have non-empty id and name (>= 5 chars)`);
      else optionIds.add(oid);
      if (pros.length === 0 || cons.length === 0) errors.push(`architectureOptions[${idx}] ("${oid}") must include at least 1 pro and 1 con`);
    });
  }
  const recId = String(brief.recommendedOptionId || "").trim();
  if (!recId || (optionIds.size > 0 && !optionIds.has(recId))) {
    errors.push(`recommendedOptionId "${recId}" must match one of architectureOptions[].id`);
  }
  const recRationale = String(brief.recommendationRationale || "").trim();
  if (recRationale.length < 25 || PLACEHOLDER_RE.test(recRationale)) {
    errors.push("recommendationRationale must explain why the recommended option wins (>= 25 chars)");
  }

  // D2: Tech-Debt Triage proposal for CTO review
  const triage = brief.techDebtTriage;
  if (!triage || typeof triage !== "object") {
    errors.push("D2 techDebtTriage object is required ({ nowTicketIds[], deferredHighRiskNotes[] })");
  } else {
    if (!Array.isArray(triage.nowTicketIds)) errors.push("D2 techDebtTriage.nowTicketIds must be an array");
    if (!Array.isArray(triage.deferredHighRiskNotes)) errors.push("D2 techDebtTriage.deferredHighRiskNotes must be an array (explicitly surfacing any deferred security/privacy/P0 items for CTO sign-off)");
  }

  // D3: Topology & Contracts + Mandatory Target Directory Reform Ticket Accountability
  const topo = brief.topologyAndContracts;
  if (!topo || typeof topo !== "object") {
    errors.push("D3 topologyAndContracts object is required ({ newModules[], targetTopologyChanged, targetTopologyTicketId, keyTradeoffs[] })");
  } else {
    if (!Array.isArray(topo.newModules) || topo.newModules.length === 0) {
      errors.push("D3 topologyAndContracts.newModules must list the planned module paths/roots");
    }
    if (typeof topo.targetTopologyChanged !== "boolean") {
      errors.push("D3 topologyAndContracts.targetTopologyChanged must be a boolean");
    } else if (topo.targetTopologyChanged === true) {
      const tid = String(topo.targetTopologyTicketId || "").trim();
      if (!tid || PLACEHOLDER_RE.test(tid)) {
        errors.push("D3 Topology Accountability: targetTopologyChanged=true requires targetTopologyTicketId referencing a tracked BACKLOG or G-3 ticket in ledger.json");
      } else if (ledger && Array.isArray(ledger.tickets)) {
        const exists = ledger.tickets.some((t) => t && t.id === tid);
        if (!exists) {
          errors.push(`D3 Topology Accountability: targetTopologyTicketId "${tid}" does not exist in ledger.json`);
        }
      }
    }
    if (!Array.isArray(topo.keyTradeoffs) || topo.keyTradeoffs.length === 0) {
      errors.push("D3 topologyAndContracts.keyTradeoffs must list key technical choices (ports, crypto, timeouts, invariants)");
    }
  }

  // D4: Verification Strategy summary
  const ver = brief.verificationSummary;
  if (!ver || typeof ver !== "object" || !String(ver.planPath || "").trim()) {
    errors.push("D4 verificationSummary object with planPath (e.g. .cto-memory/reports/verification-plan.json) is required");
  } else if (!Array.isArray(ver.nonLiveUseCases)) {
    errors.push("D4 verificationSummary.nonLiveUseCases must be an array (use [] if all UC-* run live)");
  }

  return {
    ok: errors.length === 0,
    errors,
    round,
    authoredBy: brief.authoredBy,
    contextBrief,
    recommendedOptionId: recId,
    targetTopologyTicketId: topo?.targetTopologyTicketId || null,
  };
}

export function loadAndValidateTechDecisionBrief(filePath, opts = {}) {
  if (!fs.existsSync(filePath)) {
    return { ok: false, missing: true, errors: [`Missing ${filePath}`], hash: null, brief: null, round: 0 };
  }
  const raw = fs.readFileSync(filePath, "utf8");
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return { ok: false, missing: false, errors: [`Invalid JSON in ${filePath}: ${err.message}`], hash: null, brief: null, round: 0 };
  }
  const res = validateTechDecisionBrief(parsed, opts);
  return { ...res, missing: false, hash: hashTechDecisionBrief(raw), brief: parsed };
}
