#!/usr/bin/env node
/**
 * Canonical validator for `.cto-memory/reports/intake-brief.json` (G-2:intake / HITL #2a).
 * Shared by cto-flow.mjs, check-gate.mjs, and check-artifacts.mjs so orchestrator improvisation,
 * shallow <5-question intakes, missing coverage axes, and stakeholder tech-debt dumps are
 * deterministically blocked at the control plane.
 */
import crypto from "node:crypto";
import fs from "node:fs";

export const REQUIRED_INTAKE_AXES = [
  "scopeAndUseCases",
  "uiUxAndAccess",
  "dataPrivacyRetention",
  "nfrSlaAndFailMode",
  "constraintsAndTimebox",
];

const VALID_SURFACES = new Set(["backend", "ui", "both"]);
const PLACEHOLDER_RE = /^(?:tbd|n\/a|none|pending|todo|placeholder)$/i;
const RAW_BACKLOG_ID_RE = /\bB-\d{3}\b/i;
const STAKEHOLDER_DEBT_DUMP_RE = /\b(?:which|select|choose|pick|triage|prioriti[sz]e)\b[^.?]{0,70}\b(?:backlog|tech[- ]?debt)\s+(?:tickets?|items?|ids?)\b/i;

export function hashIntakeBrief(rawText) {
  return crypto.createHash("sha256").update(String(rawText || ""), "utf8").digest("hex");
}

export function validateIntakeBrief(brief, { ledger = null, projectProfile = null, expectedRound = null } = {}) {
  const errors = [];
  if (!brief || typeof brief !== "object" || Array.isArray(brief)) {
    return { ok: false, errors: ["intake-brief.json must be a JSON object"], round: 0, questionIds: [], assumptionIds: [] };
  }

  const profile = projectProfile || ledger?.projectProfile || {};
  const intakeMode = String(brief.intakeMode || "product").toLowerCase();
  if (!["product", "technical"].includes(intakeMode)) {
    errors.push(`intakeMode must be "product" or "technical" (got ${JSON.stringify(brief.intakeMode)})`);
  }

  const allowedAuthors = intakeMode === "technical" ? ["architect", "systems-architect", "project-manager", "product-manager"] : ["product-manager"];
  if (!allowedAuthors.includes(String(brief.authoredBy || ""))) {
    errors.push(`authoredBy must be ${allowedAuthors.map((a) => `"${a}"`).join(" or ")} for intakeMode="${intakeMode}" (got ${JSON.stringify(brief.authoredBy)}). Orchestrator must NEVER improvise intake questions.`);
  }

  const round = Number(brief.round);
  if (!Number.isInteger(round) || round < 1) {
    errors.push(`round must be an integer >= 1 (got ${JSON.stringify(brief.round)})`);
  } else if (expectedRound !== null && round < expectedRound) {
    errors.push(`round must be >= ${expectedRound} for this clarification cycle (got ${round})`);
  }

  const intakeTicketId = String(brief.intakeTicketId || "").trim();
  if (!intakeTicketId) {
    errors.push("intakeTicketId is required and must reference the G-2 type=\"intake\" ticket");
  } else if (ledger && Array.isArray(ledger.tickets)) {
    const ticket = ledger.tickets.find((t) => t && t.id === intakeTicketId);
    if (!ticket) {
      errors.push(`intakeTicketId "${intakeTicketId}" does not exist in ledger.json`);
    } else if (ticket.gateId !== "G-2" || ticket.type !== "intake") {
      errors.push(`intakeTicketId "${intakeTicketId}" must have gateId="G-2" and type="intake" (got gateId=${ticket.gateId}, type=${ticket.type})`);
    }
  }

  const contextBrief = String(brief.contextBrief || "").trim();
  if (contextBrief.length < 120 || PLACEHOLDER_RE.test(contextBrief)) {
    errors.push(`contextBrief must be >= 120 chars grounded in G-1 repo audit & protocol boundaries (got ${contextBrief.length} chars)`);
  }

  if (!Array.isArray(brief.featuresDraft) || brief.featuresDraft.length === 0) {
    errors.push("featuresDraft must be a non-empty array of { id, name, surface }");
  } else {
    brief.featuresDraft.forEach((f, idx) => {
      if (!f || !String(f.id || "").trim() || !String(f.name || "").trim() || !VALID_SURFACES.has(String(f.surface || ""))) {
        errors.push(`featuresDraft[${idx}] must include non-empty id, name, and surface in [backend|ui|both]`);
      }
    });
  }

  if (!Array.isArray(brief.grayAreas) || brief.grayAreas.length === 0 || brief.grayAreas.some((g) => String(g || "").trim().length < 15)) {
    errors.push("grayAreas must be a non-empty array of concrete repo/protocol boundary strings (>= 15 chars each)");
  }

  if (brief.techDebtTriageOwner !== "product-manager") {
    errors.push(`techDebtTriageOwner must be "product-manager" (got ${JSON.stringify(brief.techDebtTriageOwner)}). PM owns backlog debt triage; do not offload it to the stakeholder.`);
  }

  const questions = Array.isArray(brief.questions) ? brief.questions : [];
  const minQ = intakeMode === "technical" ? 1 : (round === 1 ? 5 : 1);
  const maxQ = intakeMode === "technical" ? 5 : (round === 1 ? 7 : 5);
  if (questions.length < minQ || questions.length > maxQ) {
    errors.push(`questions must contain ${minQ}..${maxQ} targeted questions for Round ${round || 1} (${intakeMode}) (got ${questions.length})`);
  }

  const questionIds = [];
  const seenQ = new Set();
  questions.forEach((q, idx) => {
    const qid = String(q?.id || "").trim();
    const axis = String(q?.axis || "").trim();
    const why = String(q?.why || "").trim();
    const prompt = String(q?.prompt || "").trim();
    const options = Array.isArray(q?.options) ? q.options.filter((o) => String(o || "").trim().length >= 2) : [];

    if (!/^Q\d+$/i.test(qid)) {
      errors.push(`questions[${idx}].id must match Q<number> (got ${JSON.stringify(qid)})`);
    } else if (seenQ.has(qid.toUpperCase())) {
      errors.push(`duplicate question id "${qid}"`);
    } else {
      seenQ.add(qid.toUpperCase());
      questionIds.push(qid.toUpperCase());
    }

    if (!REQUIRED_INTAKE_AXES.includes(axis)) {
      errors.push(`questions[${idx}].axis must be one of [${REQUIRED_INTAKE_AXES.join(", ")}] (got ${JSON.stringify(axis)})`);
    }
    if (why.length < 25 || PLACEHOLDER_RE.test(why)) {
      errors.push(`questions[${idx}].why must explain the repo constraint/trade-off (>= 25 chars)`);
    }
    if (prompt.length < 15 || PLACEHOLDER_RE.test(prompt)) {
      errors.push(`questions[${idx}].prompt must be a clear question (>= 15 chars)`);
    }
    if (intakeMode === "product" && (RAW_BACKLOG_ID_RE.test(prompt) || STAKEHOLDER_DEBT_DUMP_RE.test(prompt))) {
      errors.push(`questions[${idx}] ("${qid}") violates Separation of Concerns: do not dump raw backlog ticket IDs (B-XXX) or tech-debt triage onto the stakeholder in product intake. PM/Architect propose debt triage at G-2:tech-design.`);
    }
    if (options.length < 2) {
      errors.push(`questions[${idx}] ("${qid}") must provide at least 2 concrete options`);
    }
  });

  if (intakeMode === "product" && round === 1) {
    const cov = brief.coverageAxes && typeof brief.coverageAxes === "object" ? brief.coverageAxes : null;
    if (!cov) {
      errors.push(`coverageAxes object is required in Round 1 covering: ${REQUIRED_INTAKE_AXES.join(", ")}`);
    } else {
      for (const axis of REQUIRED_INTAKE_AXES) {
        const entry = cov[axis];
        if (Array.isArray(entry)) {
          const validIds = entry.map((x) => String(x || "").trim().toUpperCase()).filter((id) => seenQ.has(id));
          if (validIds.length === 0) {
            errors.push(`coverageAxes.${axis} must reference at least one valid question id from questions[] (or provide { notApplicableReason })`);
          }
        } else if (entry && typeof entry === "object" && typeof entry.notApplicableReason === "string") {
          const reason = entry.notApplicableReason.trim();
          if (reason.length < 20 || PLACEHOLDER_RE.test(reason)) {
            errors.push(`coverageAxes.${axis}.notApplicableReason must be >= 20 chars`);
          }
          if (axis === "uiUxAndAccess" && profile.hasWebUi === true && profile.uiScreensChanged !== false) {
            errors.push("coverageAxes.uiUxAndAccess cannot be marked notApplicable when projectProfile.hasWebUi=true and uiScreensChanged!=false");
          }
        } else {
          errors.push(`coverageAxes.${axis} is missing; provide [\"Q...\"] or { notApplicableReason: \"...\" }`);
        }
      }
    }
  }

  const assumptions = Array.isArray(brief.explicitAssumptions) ? brief.explicitAssumptions : [];
  const assumptionIds = [];
  assumptions.forEach((a, idx) => {
    const aid = String(a?.id || "").trim();
    const stmt = String(a?.statement || "").trim();
    if (!/^A\d+$/i.test(aid) || stmt.length < 15) {
      errors.push(`explicitAssumptions[${idx}] must have id "A<number>" and statement >= 15 chars`);
    } else {
      assumptionIds.push(aid.toUpperCase());
    }
  });

  // Optional / Product Brainstorm & Value-Add Proposals (P1..Pn) + Backlog Epic Accountability
  const brainstormIds = [];
  let productExpansionBacklogEpicId = null;
  if (brief.productBrainstorm !== undefined) {
    const ideas = Array.isArray(brief.productBrainstorm) ? brief.productBrainstorm : [];
    const seenP = new Set();
    if (ideas.length < 2 || ideas.length > 5) {
      errors.push(`productBrainstorm[] must contain 2..5 concrete user-value proposals (got ${ideas.length})`);
    } else {
      ideas.forEach((p, idx) => {
        const pid = String(p?.id || "").trim().toUpperCase();
        const title = String(p?.title || "").trim();
        const val = String(p?.userValue || "").trim();
        const effort = String(p?.effortDelta || "").trim();
        const rec = String(p?.recommendedDecision || "").trim().toLowerCase();
        if (!/^P\d+$/.test(pid) || seenP.has(pid)) {
          errors.push(`productBrainstorm[${idx}].id must be a unique P<number> (got ${JSON.stringify(p?.id)})`);
        } else {
          seenP.add(pid);
          brainstormIds.push(pid);
        }
        if (title.length < 5) errors.push(`productBrainstorm[${idx}].title must be >= 5 chars`);
        if (val.length < 20 || PLACEHOLDER_RE.test(val)) errors.push(`productBrainstorm[${idx}].userValue must explain concrete user value (>= 20 chars)`);
        if (!effort) errors.push(`productBrainstorm[${idx}].effortDelta is required (e.g. "+1 pt Now" or "Next sprint")`);
        if (!["now", "next", "drop"].includes(rec)) errors.push(`productBrainstorm[${idx}].recommendedDecision must be "now", "next", or "drop" (got ${JSON.stringify(p?.recommendedDecision)})`);
      });
    }
  }
  if (brief.productExpansionBacklogEpicId !== undefined) {
    productExpansionBacklogEpicId = String(brief.productExpansionBacklogEpicId || "").trim() || null;
    if (!productExpansionBacklogEpicId || PLACEHOLDER_RE.test(productExpansionBacklogEpicId)) {
      errors.push("productExpansionBacklogEpicId must reference a valid BACKLOG Epic/Ticket ID in ledger.json");
    } else if (ledger && Array.isArray(ledger.tickets) && !ledger.tickets.some((t) => t && t.id === productExpansionBacklogEpicId)) {
      errors.push(`productExpansionBacklogEpicId "${productExpansionBacklogEpicId}" does not exist in ledger.json`);
    }
  }

  // Multi-locale artifact validation when projectProfile.preferredLocale is non-English (e.g. "ru")
  const preferredLocale = String(profile.preferredLocale || "").trim().toLowerCase();
  if (preferredLocale && preferredLocale !== "en") {
    const locPack = (brief.locales && typeof brief.locales === "object" ? brief.locales[preferredLocale] : null) || brief[preferredLocale];
    if (!locPack || typeof locPack !== "object") {
      errors.push(`projectProfile.preferredLocale="${preferredLocale}" requires localized content in intake-brief.json under locales.${preferredLocale} (contextBrief, grayAreas, questions, explicitAssumptions)`);
    } else {
      const locCtx = String(locPack.contextBrief || "").trim();
      if (locCtx.length < 80) {
        errors.push(`locales.${preferredLocale}.contextBrief must be >= 80 chars`);
      }
      if (preferredLocale === "ru" && !/[А-Яа-яЁё]{10,}/.test(locCtx)) {
        errors.push(`locales.ru.contextBrief must contain genuine Russian prose (not untranslated English)`);
      }
      const locQs = Array.isArray(locPack.questions) ? locPack.questions : [];
      const locQMap = new Map(locQs.map((q) => [String(q?.id || "").toUpperCase(), q]));
      for (const qid of questionIds) {
        const lq = locQMap.get(qid);
        if (!lq || String(lq.prompt || "").trim().length < 10 || !Array.isArray(lq.options) || lq.options.length < 2) {
          errors.push(`locales.${preferredLocale}.questions is missing localized prompt/options for ${qid}`);
        }
      }
      if (Array.isArray(brief.grayAreas) && brief.grayAreas.length > 0 && (!Array.isArray(locPack.grayAreas) || locPack.grayAreas.length < brief.grayAreas.length)) {
        errors.push(`locales.${preferredLocale}.grayAreas must localize all ${brief.grayAreas.length} grayAreas`);
      }
      if (assumptionIds.length > 0) {
        const locAs = Array.isArray(locPack.explicitAssumptions) ? locPack.explicitAssumptions : [];
        const locAMap = new Map(locAs.map((a) => [String(a?.id || "").toUpperCase(), a]));
        for (const aid of assumptionIds) {
          const la = locAMap.get(aid);
          if (!la || String(la.statement || "").trim().length < 10) {
            errors.push(`locales.${preferredLocale}.explicitAssumptions is missing localized statement for ${aid}`);
          }
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    round: Number.isInteger(round) ? round : 0,
    intakeTicketId,
    authoredBy: brief.authoredBy,
    contextBrief,
    questionIds,
    assumptionIds,
  };
}

export function loadAndValidateIntakeBrief(filePath, opts = {}) {
  if (!fs.existsSync(filePath)) {
    return { ok: false, missing: true, errors: [`Missing ${filePath}`], hash: null, brief: null, questionIds: [], assumptionIds: [], round: 0 };
  }
  const raw = fs.readFileSync(filePath, "utf8");
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return { ok: false, missing: false, errors: [`Invalid JSON in ${filePath}: ${err.message}`], hash: null, brief: null, questionIds: [], assumptionIds: [], round: 0 };
  }
  const res = validateIntakeBrief(parsed, opts);
  return { ...res, missing: false, hash: hashIntakeBrief(raw), brief: parsed };
}
