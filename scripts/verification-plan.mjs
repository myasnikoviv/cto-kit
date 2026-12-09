#!/usr/bin/env node
/**
 * Canonical validator for Testability by Design (G-2 `.cto-memory/reports/verification-plan.json`)
 * and Honest Multi-Tier Verification Evidence (G-4 `.cto-memory/reports/e2e-evidence.json`).
 *
 * Shared by cto-flow.mjs, check-gate.mjs, and check-artifacts.mjs so agents can NEVER silently
 * downgrade live/fixture E2E journeys to mocked unit tests without an explicit HITL waiver.
 */
import fs from "node:fs";
import path from "node:path";

export const VERIFICATION_MODE_RANK = {
  "live-sandbox": 4,
  "browser-synthetic-media-e2e": 4,
  "browser-fixture-replay": 3,
  "local-contract-stub": 3,
  "headless-system-e2e": 2,
  "waived-unit-only": 1,
};

export const VALID_VERIFICATION_MODES = Object.keys(VERIFICATION_MODE_RANK);
const VALID_UI_STATUSES = new Set(["PASS", "NOT_APPLICABLE", "WAIVED", "FAIL"]);
const VALID_SYS_STATUSES = new Set(["PASS", "WAIVED", "FAIL"]);
const VALID_UNIT_STATUSES = new Set(["PASS", "FAIL", "NOT_RUN"]);
const PLACEHOLDER_RE = /^(?:tbd|n\/a|none|pending|todo|placeholder)$/i;

export function validateVerificationPlan(plan, { specUcs = [] } = {}) {
  const errors = [];
  if (!plan || typeof plan !== "object" || Array.isArray(plan)) {
    return { ok: false, errors: ["verification-plan.json must be a JSON object"], ucMap: new Map() };
  }
  if (!["product-manager", "architect", "test-architect", "cto"].includes(String(plan.authoredBy || ""))) {
    errors.push(`authoredBy must be "product-manager", "architect", "test-architect", or "cto" (got ${JSON.stringify(plan.authoredBy)})`);
  }
  const useCases = Array.isArray(plan.useCases) ? plan.useCases : [];
  if (useCases.length === 0) {
    errors.push("useCases[] must be a non-empty array declaring verification strategy for every SPEC UC-*");
  }

  const ucMap = new Map();
  useCases.forEach((uc, idx) => {
    const id = String(uc?.id || "").trim().toUpperCase();
    if (!/^UC-\d+$/i.test(id)) {
      errors.push(`useCases[${idx}].id must match UC-<number> (got ${JSON.stringify(uc?.id)})`);
      return;
    }
    if (ucMap.has(id)) {
      errors.push(`duplicate useCase id "${id}" in verification-plan.json`);
      return;
    }
    ucMap.set(id, uc);

    const mode = String(uc?.plannedVerificationMode || "").trim();
    if (!VALID_VERIFICATION_MODES.includes(mode)) {
      errors.push(`${id}: plannedVerificationMode must be one of [${VALID_VERIFICATION_MODES.join(", ")}] (got ${JSON.stringify(mode)})`);
    }
    if (!Array.isArray(uc?.externalDeps)) {
      errors.push(`${id}: externalDeps must be an array of external dependency names (use [] if none)`);
    }
    if (typeof uc?.requiresUiVisual !== "boolean") {
      errors.push(`${id}: requiresUiVisual must be a boolean`);
    }
    const enabler = String(uc?.testabilityEnabler || "").trim();
    if (enabler.length < 15 || PLACEHOLDER_RE.test(enabler)) {
      errors.push(`${id}: testabilityEnabler must describe the G-3 enabler/fixture/sandbox mechanism (>= 15 chars)`);
    }
    if (mode === "waived-unit-only") {
      const rationale = String(uc?.waiverRationale || "").trim();
      if (rationale.length < 20 || PLACEHOLDER_RE.test(rationale)) {
        errors.push(`${id}: plannedVerificationMode="waived-unit-only" requires explicit waiverRationale (>= 20 chars) for HITL #2b sign-off`);
      }
    }
  });

  for (const specUc of specUcs) {
    const norm = String(specUc || "").trim().toUpperCase();
    if (norm && !ucMap.has(norm)) {
      errors.push(`SPEC journey ${norm} is missing from verification-plan.json useCases[]`);
    }
  }

  // Optional Test Architect extensions: existingTestGaps[], syntheticHarnessProposals[], edgeCaseMatrix[]
  if (plan.existingTestGaps !== undefined) {
    const gaps = Array.isArray(plan.existingTestGaps) ? plan.existingTestGaps : [];
    const VALID_SEV = new Set(["high", "medium", "low"]);
    gaps.forEach((g, idx) => {
      if (!String(g?.id || "").trim() || !String(g?.area || "").trim() || String(g?.missingEdgeCase || "").trim().length < 15) {
        errors.push(`existingTestGaps[${idx}] must include id, area, and missingEdgeCase (>= 15 chars)`);
      }
      if (!VALID_SEV.has(String(g?.severity || "").trim().toLowerCase())) {
        errors.push(`existingTestGaps[${idx}].severity must be one of [high, medium, low]`);
      }
    });
  }

  if (plan.syntheticHarnessProposals !== undefined) {
    const harnesses = Array.isArray(plan.syntheticHarnessProposals) ? plan.syntheticHarnessProposals : [];
    const seenH = new Set();
    harnesses.forEach((h, idx) => {
      const hid = String(h?.id || "").trim().toUpperCase();
      if (!/^H\d+$/.test(hid) || seenH.has(hid)) {
        errors.push(`syntheticHarnessProposals[${idx}].id must be a unique H<number> (got ${JSON.stringify(h?.id)})`);
      } else {
        seenH.add(hid);
      }
      if (String(h?.title || "").trim().length < 5 || String(h?.targetBoundary || "").trim().length < 5 || String(h?.mechanism || "").trim().length < 20) {
        errors.push(`syntheticHarnessProposals[${idx}] ("${hid}") must include title, targetBoundary, and mechanism (>= 20 chars)`);
      }
      if (typeof h?.zeroKeyCompatible !== "boolean") {
        errors.push(`syntheticHarnessProposals[${idx}] ("${hid}").zeroKeyCompatible must be a boolean`);
      }
      if (!["now", "next", "drop"].includes(String(h?.recommendedDecision || "").trim().toLowerCase())) {
        errors.push(`syntheticHarnessProposals[${idx}] ("${hid}").recommendedDecision must be "now", "next", or "drop"`);
      }
    });
  }

  if (plan.edgeCaseMatrix !== undefined) {
    const rows = Array.isArray(plan.edgeCaseMatrix) ? plan.edgeCaseMatrix : [];
    rows.forEach((r, idx) => {
      if (!String(r?.scenario || "").trim() || !Array.isArray(r?.layers) || r.layers.length === 0) {
        errors.push(`edgeCaseMatrix[${idx}] must include non-empty scenario and layers[]`);
      }
    });
  }

  return { ok: errors.length === 0, errors, ucMap };
}

export function validateE2eEvidence(evidence, { repoRoot = null, specUcs = [], plan = null, hitlState = null, isValidImageFile = null } = {}) {
  const errors = [];
  if (!evidence || typeof evidence !== "object" || Array.isArray(evidence)) {
    return { ok: false, errors: ["e2e-evidence.json must be a JSON object"], verifiedCount: 0, waivedCount: 0 };
  }

  const planMap = new Map();
  if (plan && Array.isArray(plan.useCases)) {
    for (const u of plan.useCases) {
      if (u?.id) planMap.set(String(u.id).trim().toUpperCase(), u);
    }
  }

  const waiverCp = hitlState?.checkpoints?.["G-4:verification-waiver"] || null;
  const approvedWaiverIds = new Set();
  if (waiverCp && waiverCp.approvedAt && waiverCp.challengeId) {
    approvedWaiverIds.add(waiverCp.challengeId);
  }
  if (Array.isArray(waiverCp?.rounds)) {
    for (const r of waiverCp.rounds) {
      if (r?.outcome === "APPROVED" && r?.challengeId) approvedWaiverIds.add(r.challengeId);
    }
  }

  const useCases = Array.isArray(evidence.useCases) ? evidence.useCases : [];
  if (useCases.length === 0) {
    errors.push("e2e-evidence.json useCases[] must be a non-empty array");
  }

  const seen = new Set();
  let verifiedCount = 0;
  let waivedCount = 0;

  useCases.forEach((uc, idx) => {
    const id = String(uc?.id || "").trim().toUpperCase();
    if (!/^UC-\d+$/i.test(id)) {
      errors.push(`useCases[${idx}].id must match UC-<number> (got ${JSON.stringify(uc?.id)})`);
      return;
    }
    if (seen.has(id)) {
      errors.push(`duplicate useCase id "${id}" in e2e-evidence.json`);
      return;
    }
    seen.add(id);

    const planned = planMap.get(id) || null;
    const ui = uc?.uiVisual;
    const sys = uc?.systemE2e;
    const unit = uc?.unitMocked;

    // 1. Validate uiVisual axis
    if (!ui || typeof ui !== "object" || !VALID_UI_STATUSES.has(String(ui.status || ""))) {
      errors.push(`${id}: uiVisual.status must be one of [PASS, NOT_APPLICABLE, WAIVED, FAIL]`);
    } else if (ui.status === "FAIL") {
      errors.push(`${id}: uiVisual.status is FAIL`);
    } else if (ui.status === "NOT_APPLICABLE" && planned?.requiresUiVisual === true) {
      errors.push(`${id}: uiVisual cannot be NOT_APPLICABLE when verification-plan.json has requiresUiVisual=true (escalate G-4:verification-waiver if blocked)`);
    } else if (ui.status === "WAIVED") {
      const wid = String(ui.waiverChallengeId || "").trim();
      if (!wid || !approvedWaiverIds.has(wid)) {
        errors.push(`${id}: uiVisual WAIVED requires an approved G-4:verification-waiver challengeId in hitl-state.json (got ${JSON.stringify(wid)})`);
      } else {
        waivedCount += 1;
      }
    } else if (ui.status === "PASS" && planned?.requiresUiVisual === true) {
      const shot = String(ui.screenshot || "").trim().replace(/\\/g, "/").replace(/^\.\//, "");
      if (!shot) {
        errors.push(`${id}: uiVisual PASS with requiresUiVisual=true must attach a per-UC screenshot path`);
      } else if (repoRoot) {
        const abs = path.join(repoRoot, shot);
        const valid = typeof isValidImageFile === "function" ? isValidImageFile(abs) : (fs.existsSync(abs) && fs.statSync(abs).size >= 64);
        if (!valid) {
          errors.push(`${id}: uiVisual screenshot "${shot}" is missing or invalid`);
        }
      }
    }

    // 2. Validate systemE2e axis (NO SILENT DOWNGRADE!)
    if (!sys || typeof sys !== "object" || !VALID_SYS_STATUSES.has(String(sys.status || ""))) {
      errors.push(`${id}: systemE2e.status must be one of [PASS, WAIVED, FAIL]`);
    } else if (sys.status === "FAIL") {
      errors.push(`${id}: systemE2e.status is FAIL`);
    } else if (sys.status === "WAIVED") {
      const wid = String(sys.waiverChallengeId || "").trim();
      const plannedWaived = planned?.plannedVerificationMode === "waived-unit-only";
      if (!plannedWaived && (!wid || !approvedWaiverIds.has(wid))) {
        errors.push(`${id}: systemE2e WAIVED requires an approved G-4:verification-waiver challengeId in hitl-state.json (no silent downgrade allowed; got ${JSON.stringify(wid)})`);
      } else {
        waivedCount += 1;
      }
    } else if (sys.status === "PASS") {
      const actualMode = String(sys.actualMode || "").trim();
      if (!VALID_VERIFICATION_MODES.includes(actualMode)) {
        errors.push(`${id}: systemE2e.actualMode must be one of [${VALID_VERIFICATION_MODES.join(", ")}] (got ${JSON.stringify(actualMode)})`);
      } else if (actualMode === "waived-unit-only") {
        errors.push(`${id}: actualMode="waived-unit-only" cannot claim systemE2e.status="PASS" — mocked unit tests are NOT system E2E (mark WAIVED with approved HITL waiver)`);
      } else if (planned && VERIFICATION_MODE_RANK[actualMode] < VERIFICATION_MODE_RANK[planned.plannedVerificationMode]) {
        errors.push(`${id}: silent downgrade blocked — planned "${planned.plannedVerificationMode}" (rank ${VERIFICATION_MODE_RANK[planned.plannedVerificationMode]}) but ran "${actualMode}" (rank ${VERIFICATION_MODE_RANK[actualMode]}). Escalate via cto-flow.mjs request-hitl G-4 --kind verification-waiver.`);
      } else {
        verifiedCount += 1;
      }
    }

    // 3. Validate unitMocked axis (strictly separate, never substitutes for systemE2e)
    if (!unit || typeof unit !== "object" || !VALID_UNIT_STATUSES.has(String(unit.status || ""))) {
      errors.push(`${id}: unitMocked.status must be one of [PASS, FAIL, NOT_RUN]`);
    } else if (unit.status === "FAIL") {
      errors.push(`${id}: unitMocked.status is FAIL`);
    }
  });

  for (const specUc of specUcs) {
    const norm = String(specUc || "").trim().toUpperCase();
    if (norm && !seen.has(norm)) {
      errors.push(`SPEC journey ${norm} is missing from e2e-evidence.json useCases[]`);
    }
  }

  return { ok: errors.length === 0, errors, verifiedCount, waivedCount };
}

export function loadJsonFileSafe(filePath) {
  if (!fs.existsSync(filePath)) return { missing: true, data: null, error: `Missing ${filePath}` };
  try {
    return { missing: false, data: JSON.parse(fs.readFileSync(filePath, "utf8")), error: null };
  } catch (err) {
    return { missing: false, data: null, error: `Invalid JSON in ${filePath}: ${err.message}` };
  }
}
