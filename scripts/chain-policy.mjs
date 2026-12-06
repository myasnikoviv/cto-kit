/**
 * Shared role-chain floor policy (contracts/handoff-policy.md).
 * Used by both sync-ledger.mjs and check-gate.mjs so direct gate runs cannot bypass floor checks.
 */

export function hasOrderedSubsequence(chain, floor) {
  let fi = 0;
  for (const role of chain) {
    if (role === floor[fi]) {
      fi += 1;
      if (fi === floor.length) return true;
    }
  }
  return fi === floor.length;
}

export function mandatoryFloorFor(ticket) {
  if (!ticket) return null;
  if (ticket.gateId === "G-1" && ticket.type === "audit") return ["auditor", "cto"];
  if (ticket.gateId === "G-2" && ticket.type === "intake") return ["product-manager", "product-owner", "product-manager"];
  if (ticket.gateId === "G-2" && ["story", "task"].includes(ticket.type)) return ["product-manager", "architect", "product-owner"];
  if (ticket.gateId === "G-3" && ["task", "bug", "self-healing", "story"].includes(ticket.type)) {
    return ["project-manager", "builder", "reviewer", "verifier", "project-manager"];
  }
  if (ticket.gateId === "G-4" && ticket.type === "e2e") return ["verifier", "project-manager", "cto"];
  if (ticket.gateId === "G-4" && ticket.type === "security") return ["security-tester", "project-manager", "cto"];
  if (ticket.gateId === "G-4" && ticket.type === "review") return ["reviewer", "project-manager", "cto"];
  if (ticket.gateId === "G-4" && ticket.type === "retrospective") return ["project-manager", "cto"];
  if (ticket.gateId === "G-5" && ticket.type === "bar-raiser") return ["bar-raiser", "cto"];
  return null;
}
