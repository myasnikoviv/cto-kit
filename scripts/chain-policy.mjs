/**
 * Shared role-chain floor and gate-type policy (contracts/handoff-policy.md).
 * Used by both sync-ledger.mjs and check-gate.mjs so direct gate runs cannot bypass floor checks.
 */

const ROLE_CANON = {
  "orchestrator": "cto",
  "human-cto": "product-owner",
  "systems-architect": "architect",
  "external-bar-raiser": "bar-raiser",
};

function canonRole(r) {
  const s = String(r || "").trim().toLowerCase();
  return ROLE_CANON[s] || s;
}

export function hasOrderedSubsequence(chain, floor) {
  let fi = 0;
  for (const role of chain) {
    if (canonRole(role) === canonRole(floor[fi])) {
      fi += 1;
      if (fi === floor.length) return true;
    }
  }
  return fi === floor.length;
}

export const ALLOWED_TYPES_BY_GATE = {
  "G-1": new Set(["audit", "task"]),
  "G-2": new Set(["intake", "story", "task"]),
  "G-3": new Set(["task", "bug", "self-healing", "story"]),
  "G-4": new Set(["e2e", "security", "review", "retrospective", "self-healing"]),
  "G-5": new Set(["bar-raiser", "summary", "task", "self-healing"]),
};

export function isAllowedTypeForGate(gateId, type) {
  const allowed = ALLOWED_TYPES_BY_GATE[gateId];
  if (!allowed) return true;
  return allowed.has(type);
}

export function mandatoryFloorFor(ticket) {
  if (!ticket) return null;
  if (ticket.gateId === "G-1") {
    return ticket.type === "audit" ? ["auditor", "cto"] : ["auditor", "project-manager", "cto"];
  }
  if (ticket.gateId === "G-2") {
    if (ticket.type === "intake") return ["product-manager", "product-owner", "product-manager"];
    return ["product-manager", "architect", "product-owner"];
  }
  if (ticket.gateId === "G-3") {
    if (ticket.cycleType === "hotfix") return ["builder", "verifier", "reviewer"];
    return ["project-manager", "builder", "reviewer", "verifier", "project-manager"];
  }
  if (ticket.gateId === "G-4") {
    if (ticket.type === "e2e") return ["verifier", "project-manager", "cto"];
    if (ticket.type === "security") return ["security-tester", "project-manager", "cto"];
    if (ticket.type === "review") return ["reviewer", "project-manager", "cto"];
    if (ticket.type === "retrospective") return ["project-manager", "cto"];
    return ["project-manager", "builder", "reviewer", "verifier", "project-manager"];
  }
  if (ticket.gateId === "G-5") {
    if (ticket.type === "bar-raiser") return ["bar-raiser", "cto"];
    return ["project-manager", "cto"];
  }
  return ["orchestrator", "cto"];
}
