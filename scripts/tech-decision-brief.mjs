#!/usr/bin/env node
/**
 * Canonical validator for `.cto-memory/reports/tech-decision-brief.json`
 * (G-2:tech-design — Principal Architecture Presentation Package for Human CTO).
 *
 * Enforces BEFORE docs/ARCHITECTURE.md & contracts.md are frozen:
 *   - Grounded Context Narrative (no bare questions)
 *   - D1: 2+ Architecture Options & trade-offs + recommendation rationale
 *   - D2: Tech-Debt Triage proposal (Now vs Deferred High-Risk items)
 *   - D3: Module Topology, Contracts & Mandatory Backlog Ticket for Target Directory Reform
 *   - D4: Verification & External-Dependency Strategy summary
 *   - Principal Systems Lenses: As-Is / Proposed / Target Mermaid diagrams,
 *     Entry Points & Trust Boundaries, SPOFs / Bottlenecks & Scale-Up Seams,
 *     Standardized ADR Drafts (ADR-001..N), and Grounded CTO Questions (if any).
 *   - Round 2+ collegial revisionDelta[] traceability.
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

  // Grounded Context Narrative (accepts structured contextNarrative OR legacy contextBrief >= 80)
  const narr = brief.contextNarrative && typeof brief.contextNarrative === "object" ? brief.contextNarrative : null;
  let contextBrief = String(brief.contextBrief || "").trim();
  if (narr) {
    const rb = String(narr.repoBaseline || "").trim();
    const pc = String(narr.problemAndConstraints || "").trim();
    const ft = String(narr.fitWithTargetArchitecture || "").trim();
    if (rb.length < 40) errors.push("contextNarrative.repoBaseline must be >= 40 chars (facts from G-1 repo audit)");
    if (pc.length < 40) errors.push("contextNarrative.problemAndConstraints must be >= 40 chars");
    if (ft.length < 40) errors.push("contextNarrative.fitWithTargetArchitecture must be >= 40 chars (how current sprint fits Target Architecture)");
    if (!contextBrief) contextBrief = `${rb} ${pc} ${ft}`.trim();
  }
  if (contextBrief.length < 80 || PLACEHOLDER_RE.test(contextBrief)) {
    errors.push(`contextBrief / contextNarrative must total >= 80 chars summarizing repo facts, constraints & target fit (got ${contextBrief.length} chars)`);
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
    if (!Array.isArray(triage.deferredHighRiskNotes)) errors.push("D2 techDebtTriage.deferredHighRiskNotes must be an array");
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

  // Principal Systems Engineering Lenses (validated strictly when provided, or required for full Presentation Package)
  const diagrams = brief.diagrams && typeof brief.diagrams === "object" ? brief.diagrams : null;
  if (diagrams) {
    for (const key of ["asIs", "proposedSprint", "targetScaleUp"]) {
      const dg = diagrams[key];
      if (!dg || typeof dg !== "object" || !String(dg.code || "").trim()) {
        errors.push(`diagrams.${key}.code is required (Mermaid v11 diagram)`);
      }
      if (!dg || String(dg.caption || "").trim().length < 40) {
        errors.push(`diagrams.${key}.caption must be >= 40 chars explaining this architectural view`);
      }
    }
  }

  if (brief.entryPointsAndTrustBoundaries !== undefined) {
    const eps = Array.isArray(brief.entryPointsAndTrustBoundaries) ? brief.entryPointsAndTrustBoundaries : [];
    if (eps.length === 0) {
      errors.push("entryPointsAndTrustBoundaries[] must contain at least 1 entry point when provided");
    } else {
      eps.forEach((ep, idx) => {
        if (!String(ep?.entryPoint || "").trim() || !String(ep?.trustBoundary || "").trim() || !String(ep?.weakSpot || "").trim() || !String(ep?.mitigationNow || "").trim()) {
          errors.push(`entryPointsAndTrustBoundaries[${idx}] must include entryPoint, trustBoundary, weakSpot, and mitigationNow`);
        }
      });
    }
  }

  if (brief.spofsAndScaleSeams !== undefined) {
    const spofs = Array.isArray(brief.spofsAndScaleSeams) ? brief.spofsAndScaleSeams : [];
    if (spofs.length === 0) {
      errors.push("spofsAndScaleSeams[] must contain at least 1 SPOF/scale-up seam when provided");
    } else {
      spofs.forEach((s, idx) => {
        if (!String(s?.componentNow || "").trim() || !String(s?.knownSpofOrBottleneck || "").trim() || !String(s?.portOrSeam || "").trim() || !String(s?.targetScaleUp || "").trim() || !String(s?.migrationTrigger || "").trim()) {
          errors.push(`spofsAndScaleSeams[${idx}] must include componentNow, knownSpofOrBottleneck, portOrSeam, targetScaleUp, and migrationTrigger`);
        }
      });
    }
  }

  if (brief.adrDrafts !== undefined) {
    const adrs = Array.isArray(brief.adrDrafts) ? brief.adrDrafts : [];
    if (adrs.length === 0) {
      errors.push("adrDrafts[] must contain at least 1 ADR draft when provided");
    } else {
      adrs.forEach((a, idx) => {
        if (!/^ADR-\d{3}$/i.test(String(a?.id || "").trim())) {
          errors.push(`adrDrafts[${idx}].id must match ADR-NNN (e.g. ADR-001)`);
        }
        if (String(a?.title || "").trim().length < 5) {
          errors.push(`adrDrafts[${idx}].title must be >= 5 chars`);
        }
        if (String(a?.rationale || "").trim().length < 30) {
          errors.push(`adrDrafts[${idx}].rationale must be >= 30 chars`);
        }
        if (!String(a?.reversibility || "").trim()) {
          errors.push(`adrDrafts[${idx}].reversibility must describe how this decision can be reversed/swapped later`);
        }
      });
    }
  }

  // D5: Target Scale-Up Architecture Options (3 contrasting horizons: conservative / moderate / transformative)
  // + Backlog Epic Accountability so approved Target Scale-Up never hangs in mid-air.
  const REQUIRED_TARGET_TIERS = ["conservative", "moderate", "transformative"];
  let recommendedTargetOptionId = null;
  let targetScaleUpBacklogEpicId = null;
  if (diagrams?.targetScaleUp || brief.targetScaleUpOptions !== undefined || brief.targetScaleUpBacklogEpicId !== undefined) {
    const tOpts = Array.isArray(brief.targetScaleUpOptions) ? brief.targetScaleUpOptions : [];
    const tIds = new Set();
    const seenTiers = new Set();
    if (tOpts.length < 3) {
      errors.push(`D5 targetScaleUpOptions[] must present 3 contrasting Target Scale-Up options (tiers: conservative, moderate, transformative) so the Human CTO actively chooses the long-term platform instead of inheriting a conservative default (got ${tOpts.length})`);
    } else {
      tOpts.forEach((opt, idx) => {
        const oid = String(opt?.id || "").trim();
        const tier = String(opt?.tier || "").trim().toLowerCase();
        const name = String(opt?.name || "").trim();
        const stack = Array.isArray(opt?.stackAndLibraries) ? opt.stackAndLibraries.filter((x) => String(x || "").trim().length >= 2) : [];
        const relaxed = Array.isArray(opt?.relaxedRepoConstraints) ? opt.relaxedRepoConstraints : null;
        const pros = Array.isArray(opt?.pros) ? opt.pros.filter((x) => String(x || "").trim().length >= 5) : [];
        const cons = Array.isArray(opt?.cons) ? opt.cons.filter((x) => String(x || "").trim().length >= 5) : [];
        const trigger = String(opt?.migrationTrigger || "").trim();

        if (!oid || name.length < 5) errors.push(`D5 targetScaleUpOptions[${idx}] must have non-empty id and name (>= 5 chars)`);
        else tIds.add(oid);
        if (!REQUIRED_TARGET_TIERS.includes(tier)) {
          errors.push(`D5 targetScaleUpOptions[${idx}] ("${oid}") tier must be one of [${REQUIRED_TARGET_TIERS.join(", ")}] (got ${JSON.stringify(opt?.tier)})`);
        } else {
          seenTiers.add(tier);
        }
        if (stack.length === 0) {
          errors.push(`D5 targetScaleUpOptions[${idx}] ("${oid}") must declare stackAndLibraries[] (concrete services/engines/libraries)`);
        }
        if (!relaxed) {
          errors.push(`D5 targetScaleUpOptions[${idx}] ("${oid}") must declare relaxedRepoConstraints[] (use [] for conservative if zero repo rules are relaxed, or list challenged/relaxed repo rules for moderate/transformative)`);
        } else if (tier === "transformative" && relaxed.filter((x) => String(x || "").trim().length >= 5).length === 0) {
          errors.push(`D5 targetScaleUpOptions[${idx}] ("${oid}", tier="transformative") must explicitly state at least 1 challenged/relaxed repo constraint in relaxedRepoConstraints[]`);
        }
        if (pros.length === 0 || cons.length === 0) {
          errors.push(`D5 targetScaleUpOptions[${idx}] ("${oid}") must include at least 1 pro and 1 con`);
        }
        if (trigger.length < 15) {
          errors.push(`D5 targetScaleUpOptions[${idx}] ("${oid}") must include a concrete migrationTrigger (>= 15 chars)`);
        }
      });
      for (const reqTier of REQUIRED_TARGET_TIERS) {
        if (!seenTiers.has(reqTier)) {
          errors.push(`D5 targetScaleUpOptions[] is missing required tier "${reqTier}" (must cover conservative, moderate, and transformative)`);
        }
      }
    }

    recommendedTargetOptionId = String(brief.recommendedTargetOptionId || "").trim() || null;
    if (!recommendedTargetOptionId || (tIds.size > 0 && !tIds.has(recommendedTargetOptionId))) {
      errors.push(`D5 recommendedTargetOptionId "${recommendedTargetOptionId || ""}" must match one of targetScaleUpOptions[].id`);
    }

    targetScaleUpBacklogEpicId = String(brief.targetScaleUpBacklogEpicId || "").trim() || null;
    if (!targetScaleUpBacklogEpicId || PLACEHOLDER_RE.test(targetScaleUpBacklogEpicId)) {
      errors.push("D5 Target Scale-Up Backlog Accountability: targetScaleUpBacklogEpicId is required and must reference a tracked BACKLOG Epic or Ticket in ledger.json so the approved Target Scale-Up architecture never hangs in mid-air");
    } else if (ledger && Array.isArray(ledger.tickets)) {
      const epicTicket = ledger.tickets.find((t) => t && t.id === targetScaleUpBacklogEpicId);
      if (!epicTicket) {
        errors.push(`D5 Target Scale-Up Backlog Accountability: targetScaleUpBacklogEpicId "${targetScaleUpBacklogEpicId}" does not exist in ledger.json`);
      }
    }
  }

  // Reusable Repo Capabilities Disposition (prevents silently ignoring existing proxies/endpoints/services)
  if (brief.reusedRepoCapabilities !== undefined) {
    const caps = Array.isArray(brief.reusedRepoCapabilities) ? brief.reusedRepoCapabilities : [];
    const VALID_DISP = new Set(["reuse-now", "extend-now", "not-reused"]);
    if (caps.length === 0) {
      errors.push("reusedRepoCapabilities[] must list at least 1 inspected repository capability when provided");
    } else {
      caps.forEach((c, idx) => {
        if (!String(c?.capability || "").trim() || !String(c?.sourcePath || "").trim()) {
          errors.push(`reusedRepoCapabilities[${idx}] must include non-empty capability and sourcePath`);
        }
        if (!VALID_DISP.has(String(c?.disposition || "").trim().toLowerCase())) {
          errors.push(`reusedRepoCapabilities[${idx}].disposition must be one of [reuse-now, extend-now, not-reused] (got ${JSON.stringify(c?.disposition)})`);
        }
        if (String(c?.rationale || "").trim().length < 20) {
          errors.push(`reusedRepoCapabilities[${idx}].rationale must explain why this existing capability is reused or deferred (>= 20 chars)`);
        }
      });
    }
  }

  // AI Pipeline Semantic-vs-Lexical Strategy & Tokenomics Controls (mandatory when hasAiPipeline=true with diagrams, or whenever provided)
  const hasAiPipeline = ledger?.projectProfile?.hasAiPipeline === true;
  if (brief.aiPipelineStrategy !== undefined || (hasAiPipeline && Boolean(diagrams))) {
    const ai = brief.aiPipelineStrategy && typeof brief.aiPipelineStrategy === "object" ? brief.aiPipelineStrategy : null;
    const VALID_AI_MODES = new Set(["hybrid-deterministic-and-llm-judge", "deterministic-only", "llm-only"]);
    if (!ai) {
      errors.push("D6 aiPipelineStrategy is required when projectProfile.hasAiPipeline=true: explicitly evaluate the Semantic vs. Lexical boundary (hybrid-deterministic-and-llm-judge vs deterministic-only) and tokenomicsControls[]");
    } else if (!VALID_AI_MODES.has(String(ai.mode || "").trim().toLowerCase())) {
      errors.push(`aiPipelineStrategy.mode must be one of [hybrid-deterministic-and-llm-judge, deterministic-only, llm-only] (got ${JSON.stringify(ai?.mode)})`);
    } else {
      if (String(ai.rationale || "").trim().length < 30) {
        errors.push("aiPipelineStrategy.rationale must be >= 30 chars explaining deterministic vs LLM judge trade-offs");
      }
      if (String(ai.mode).toLowerCase() === "deterministic-only") {
        const gaps = Array.isArray(ai.knownSemanticGaps) ? ai.knownSemanticGaps.filter((x) => String(x || "").trim().length >= 10) : [];
        if (gaps.length === 0) {
          errors.push("aiPipelineStrategy with mode=\"deterministic-only\" must explicitly list knownSemanticGaps[] (e.g. spoken paraphrases or indirect PII regexes cannot catch) and must not leave dangling test-only async hooks");
        }
      }
      const tokenomics = Array.isArray(ai.tokenomicsControls) ? ai.tokenomicsControls.filter((x) => String(x || "").trim().length >= 15) : [];
      if (tokenomics.length === 0) {
        errors.push("aiPipelineStrategy.tokenomicsControls[] must list at least 1 concrete tokenomics/context-budget control (>= 15 chars, e.g. rolling context compaction, pre-send filler/noise stripping, tiered model routing, prompt caching, or bounded retention)");
      }
    }
  }

  // Anti-Bare-Questions validation for optional ctoQuestions[]
  if (Array.isArray(brief.ctoQuestions)) {
    brief.ctoQuestions.forEach((q, idx) => {
      if (String(q?.repoContext || "").trim().length < 40) {
        errors.push(`ctoQuestions[${idx}] violates Anti-Bare-Questions Rule: repoContext must be >= 40 chars explaining repo facts & constraints`);
      }
      if (!Array.isArray(q?.options) || q.options.length < 2) {
        errors.push(`ctoQuestions[${idx}] must provide >= 2 options with trade-offs`);
      }
      if (String(q?.recommendationWhy || "").trim().length < 25) {
        errors.push(`ctoQuestions[${idx}] must include recommendationWhy (>= 25 chars)`);
      }
    });
  }

  // Round 2+ collegial revisionDelta[]
  if (round >= 2) {
    const deltas = Array.isArray(brief.revisionDelta) ? brief.revisionDelta : [];
    if (deltas.length === 0 || deltas.some((d) => !String(d?.ctoFeedback || "").trim() || !String(d?.architecturalChange || "").trim())) {
      errors.push(`round ${round} (>= 2) requires non-empty revisionDelta[] ({ ctoFeedback, architecturalChange }) showing how Human CTO feedback was incorporated`);
    }
  }

  // Multi-locale artifact validation when projectProfile.preferredLocale is non-English (e.g. "ru")
  const preferredLocale = String(ledger?.projectProfile?.preferredLocale || "").trim().toLowerCase();
  if (preferredLocale && preferredLocale !== "en") {
    const locPack = (brief.locales && typeof brief.locales === "object" ? brief.locales[preferredLocale] : null) || brief[preferredLocale];
    if (!locPack || typeof locPack !== "object") {
      errors.push(`projectProfile.preferredLocale="${preferredLocale}" requires localized content in tech-decision-brief.json under locales.${preferredLocale}`);
    } else {
      const locCtx = String(locPack.contextBrief || locPack.contextNarrative?.repoBaseline || "").trim();
      if (locCtx.length < 60) {
        errors.push(`locales.${preferredLocale}.contextBrief (or contextNarrative) must be >= 60 chars`);
      }
      if (preferredLocale === "ru" && !/[А-Яа-яЁё]{10,}/.test(locCtx)) {
        errors.push(`locales.ru.contextBrief must contain genuine Russian prose (not untranslated English)`);
      }
      if (!Array.isArray(locPack.architectureOptions) || locPack.architectureOptions.length < options.length) {
        errors.push(`locales.${preferredLocale}.architectureOptions must localize all ${options.length} architecture options`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    round,
    authoredBy: brief.authoredBy,
    archTicketId: String(brief.archTicketId || "").trim() || null,
    contextBrief,
    recommendedOptionId: recId,
    recommendedTargetOptionId,
    targetTopologyTicketId: topo?.targetTopologyTicketId || null,
    targetScaleUpBacklogEpicId,
    adrCount: Array.isArray(brief.adrDrafts) ? brief.adrDrafts.length : 0,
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
