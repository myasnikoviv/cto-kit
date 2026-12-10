#!/usr/bin/env node
/**
 * Validates ledger schema integrity and atomically syncs .cto-memory/reports/ledger.json -> ledger-data.js.
 * Single-writer helper for Orchestrator / Project Manager.
 * Usage: node .cto-kit/scripts/sync-ledger.mjs [--repo <path>]
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { hasOrderedSubsequence, isAllowedTypeForGate, mandatoryFloorFor } from "./chain-policy.mjs";

const ALLOWED_STATUSES = new Set(["BACKLOG", "TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"]);
const ALLOWED_PRIORITIES = new Set(["P0", "P1", "P2", "P3"]);
const ALLOWED_TYPES = new Set(["audit", "intake", "epic", "story", "task", "bug", "review", "security", "e2e", "retrospective", "self-healing", "bar-raiser", "summary"]);
const ALLOWED_GATES = new Set(["G-1", "G-2", "G-3", "G-4", "G-5"]);
const ALLOWED_GATE_STATUSES = new Set(["PENDING", "PASSED", "FAILED", "SKIPPED", "WAIVED"]);

function detectRepoRoot(cwd) {
  try {
    return execFileSync("git", ["-C", cwd, "rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return cwd;
  }
}

function pathsOverlap(a, b) {
  const na = String(a).replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/$/, "");
  const nb = String(b).replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/$/, "");
  return na === nb || na.startsWith(`${nb}/`) || nb.startsWith(`${na}/`);
}

const args = process.argv.slice(2);
const repoIdx = args.indexOf("--repo");
const repoRoot = repoIdx >= 0 && args[repoIdx + 1] ? path.resolve(args[repoIdx + 1]) : detectRepoRoot(process.cwd());

const ledgerPath = path.join(repoRoot, ".cto-memory/reports/ledger.json");
const dataJsPath = path.join(repoRoot, ".cto-memory/reports/ledger-data.js");

if (!fs.existsSync(ledgerPath)) {
  console.error(`Error: ${ledgerPath} not found.`);
  process.exit(1);
}

let parsed;
try {
  parsed = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
} catch (err) {
  console.error(`Error: invalid JSON in ${ledgerPath}: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

if (!Array.isArray(parsed.tickets) || !Array.isArray(parsed.gates)) {
  console.error("Error: ledger.json must contain top-level arrays 'tickets' and 'gates'.");
  process.exit(1);
}

const errors = [];
const seenIds = new Set();
const parentIds = new Set(parsed.tickets.map((t) => t.parentId).filter(Boolean));

const profile = parsed.projectProfile || {};
if (profile.track !== undefined && !["A", "B"].includes(String(profile.track).toUpperCase())) {
  errors.push(`projectProfile.track must be "A" or "B" (got "${profile.track}")`);
}
if (profile.executionMode !== undefined && !["strict", "autonomous"].includes(String(profile.executionMode).toLowerCase())) {
  errors.push(`projectProfile.executionMode must be "strict" or "autonomous"`);
}
if (profile.hitlSignoff !== undefined && !["chat", "human-cli"].includes(String(profile.hitlSignoff).toLowerCase())) {
  errors.push(`projectProfile.hitlSignoff must be "chat" or "human-cli"`);
}
if (profile.timebox !== undefined && (typeof profile.timebox !== "string" || !profile.timebox.trim())) {
  errors.push(`projectProfile.timebox must be a non-empty string (e.g., "90 min live session", "4 hours", "1 sprint", or "open")`);
}
if (profile.hasWebUi !== undefined && typeof profile.hasWebUi !== "boolean") {
  errors.push("projectProfile.hasWebUi must be a boolean");
}
if (profile.uiScreensChanged !== undefined && typeof profile.uiScreensChanged !== "boolean") {
  errors.push("projectProfile.uiScreensChanged must be a boolean");
}
if (profile.hasAiPipeline !== undefined && typeof profile.hasAiPipeline !== "boolean") {
  errors.push("projectProfile.hasAiPipeline must be a boolean");
}
if (parsed.rulesMatrix !== undefined) {
  if (!Array.isArray(parsed.rulesMatrix)) {
    errors.push("rulesMatrix must be an array");
  } else {
    for (const r of parsed.rulesMatrix) {
      if (!r || typeof r !== "object" || typeof r.rule !== "string" || !r.rule.trim() || typeof r.status !== "string" || !r.status.trim()) {
        errors.push("rulesMatrix[] entries must have non-empty string rule and status");
      }
    }
  }
}
if (parsed.findings !== undefined) {
  if (!Array.isArray(parsed.findings)) {
    errors.push("findings must be an array");
  } else {
    for (const f of parsed.findings) {
      if (
        !f || typeof f !== "object" ||
        typeof f.id !== "string" || !f.id.trim() ||
        typeof f.area !== "string" || !f.area.trim() ||
        typeof f.finding !== "string" || !f.finding.trim() ||
        !["Now", "Next", "Later"].includes(String(f.horizon || ""))
      ) {
        errors.push(`findings[${f?.id || "?"}]: must have id, area, finding, and horizon (Now|Next|Later)`);
      }
    }
  }
}

for (const t of parsed.tickets) {
  if (!t.id || typeof t.id !== "string") {
    errors.push("Ticket missing string id");
    continue;
  }
  if (seenIds.has(t.id)) errors.push(`Duplicate ticket id "${t.id}"`);
  seenIds.add(t.id);

  if (!ALLOWED_STATUSES.has(t.status)) errors.push(`${t.id}: invalid status "${t.status}"`);
  if (!ALLOWED_TYPES.has(t.type)) errors.push(`${t.id}: invalid type "${t.type}"`);
  if (t.gateId !== undefined && t.gateId !== null && !ALLOWED_GATES.has(t.gateId)) {
    errors.push(`${t.id}: invalid gateId "${t.gateId}"`);
  }
  if (t.points !== undefined && (typeof t.points !== "number" || !Number.isFinite(t.points) || t.points < 1)) {
    errors.push(`${t.id}: invalid points "${t.points}"`);
  }
  if (t.priority !== undefined && t.priority !== null && !ALLOWED_PRIORITIES.has(String(t.priority).toUpperCase())) {
    errors.push(`${t.id}: invalid priority "${t.priority}" (expected P0|P1|P2|P3)`);
  }
  const isLeafBacklogTicket = t.status === "BACKLOG" && t.type !== "epic" && !(t.type === "story" && parentIds.has(t.id));
  if (isLeafBacklogTicket) {
    if (!t.priority || !ALLOWED_PRIORITIES.has(String(t.priority).toUpperCase())) {
      errors.push(`${t.id}: BACKLOG ticket missing Scrum priority (P0|P1|P2|P3)`);
    }
    if (typeof t.description !== "string" || t.description.trim().length < 20) {
      errors.push(`${t.id}: BACKLOG ticket missing substantive description (>= 20 chars)`);
    }
    if (!Array.isArray(t.scope) || t.scope.length === 0) {
      errors.push(`${t.id}: BACKLOG ticket missing non-empty scope[]`);
    }
    if (!Array.isArray(t.acceptanceCriteria) || t.acceptanceCriteria.length === 0) {
      errors.push(`${t.id}: BACKLOG ticket missing non-empty acceptanceCriteria[]`);
    }
    if (!Array.isArray(t.verificationCommands) || t.verificationCommands.length === 0) {
      errors.push(`${t.id}: BACKLOG ticket missing non-empty verificationCommands[]`);
    }
  }
  const isLeafGateTicket = t.gateId && t.status !== "BACKLOG" && t.type !== "epic" && !(t.type === "story" && parentIds.has(t.id));
  if (isLeafGateTicket && (typeof t.points !== "number" || t.points > 2)) {
    errors.push(`${t.id}: executable gate ticket must be 1–2 pts (got ${t.points})`);
  }
  if (isLeafGateTicket) {
    if (!isAllowedTypeForGate(t.gateId, t.type)) {
      errors.push(`${t.id}: type "${t.type}" is not allowed in ${t.gateId}`);
    }
    if (typeof t.description !== "string" || t.description.trim().length < 10) {
      errors.push(`${t.id}: executable gate ticket missing non-empty description (>= 10 chars)`);
    }
    if (!Array.isArray(t.scope) || t.scope.length === 0) {
      errors.push(`${t.id}: executable gate ticket missing non-empty scope[]`);
    }
    if (!Array.isArray(t.acceptanceCriteria) || t.acceptanceCriteria.length === 0) {
      errors.push(`${t.id}: executable gate ticket missing non-empty acceptanceCriteria[]`);
    }
    if (!Array.isArray(t.verificationCommands) || t.verificationCommands.length === 0) {
      errors.push(`${t.id}: executable gate ticket missing non-empty verificationCommands[]`);
    }
    if (t.gateId === "G-3") {
      if (!Array.isArray(t.ownedFiles) || t.ownedFiles.length === 0) {
        errors.push(`${t.id}: G-3 ticket missing non-empty ownedFiles[]`);
      }
      if (!Array.isArray(t.outOfScope) || t.outOfScope.length === 0) {
        errors.push(`${t.id}: G-3 ticket missing non-empty outOfScope[]`);
      }
    }
    if (t.status === "DONE" && t.executionLog) {
      if (typeof t.executionLog.durationMin !== "number" || t.executionLog.durationMin <= 0) {
        errors.push(`${t.id}: DONE ticket executionLog.durationMin must be > 0`);
      }
      if (t.executionLog.attempts !== undefined && (typeof t.executionLog.attempts !== "number" || t.executionLog.attempts < 1 || t.executionLog.attempts > 3)) {
        errors.push(`${t.id}: executionLog.attempts must be 1..3 (escalate to HITL after 3)`);
      }
    }
  }
  if (t.frIds !== undefined && (!Array.isArray(t.frIds) || !t.frIds.every((x) => typeof x === "string" && x.trim()))) {
    errors.push(`${t.id}: frIds must be an array of non-empty strings`);
  }
  if (t.ucIds !== undefined && (!Array.isArray(t.ucIds) || !t.ucIds.every((x) => typeof x === "string" && x.trim()))) {
    errors.push(`${t.id}: ucIds must be an array of non-empty strings`);
  }
  if (t.mockupPath !== undefined && t.mockupPath !== null && typeof t.mockupPath !== "string") {
    errors.push(`${t.id}: mockupPath must be a string or null`);
  }
  if (t.scope !== undefined && (!Array.isArray(t.scope) || !t.scope.every((x) => typeof x === "string"))) {
    errors.push(`${t.id}: scope must be an array of strings`);
  }
  if (t.acceptanceCriteria !== undefined && (!Array.isArray(t.acceptanceCriteria) || !t.acceptanceCriteria.every((x) => typeof x === "string"))) {
    errors.push(`${t.id}: acceptanceCriteria must be an array of strings`);
  }
  if (isLeafGateTicket && !Array.isArray(t.requiredChain)) {
    errors.push(`${t.id}: executable gate ticket missing mandatory requiredChain[]`);
  } else if (t.requiredChain !== undefined) {
    if (!Array.isArray(t.requiredChain) || t.requiredChain.length < 2 || !t.requiredChain.every((r) => typeof r === "string" && r.trim())) {
      errors.push(`${t.id}: requiredChain must be an array of >= 2 non-empty role names`);
    } else if (isLeafGateTicket) {
      const lower = t.requiredChain.map((r) => r.trim().toLowerCase());
      const floor = mandatoryFloorFor(t);
      if (floor && !hasOrderedSubsequence(lower, floor)) {
        errors.push(`${t.id}: requiredChain [${t.requiredChain.join(" -> ")}] violates mandatory ordered floor [${floor.join(" -> ")}]`);
      }
    }
  }
}

for (const t of parsed.tickets) {
  if (t.parentId && !seenIds.has(t.parentId)) {
    errors.push(`${t.id}: parentId "${t.parentId}" does not exist in tickets[]`);
  }
}

const ticketById = new Map(parsed.tickets.filter((t) => t && t.id).map((t) => [t.id, t]));
const isLeafTicket = (t) => t && t.type !== "epic" && !(t.type === "story" && parentIds.has(t.id));

// Close "Ghost DONE" loophole: non-gate DONE tickets MUST carry verified artifacts[] or resolver ticket IDs whose status is DONE
for (const t of parsed.tickets) {
  if (!isLeafTicket(t) || t.gateId || t.status !== "DONE") continue;
  const hasArtifacts =
    Array.isArray(t.artifacts) &&
    t.artifacts.some((a) => Boolean(typeof a === "string" ? a.trim() : String(a?.path || "").trim()));
  const resolverIds = [
    t.resolvedByTicketId,
    ...(Array.isArray(t.implementedByTicketIds) ? t.implementedByTicketIds : []),
  ].filter((x) => typeof x === "string" && x.trim());
  const hasValidResolver = resolverIds.length > 0 && resolverIds.every((rid) => ticketById.get(rid)?.status === "DONE");
  if (!hasArtifacts && !hasValidResolver) {
    errors.push(
      `${t.id}: DONE ticket without gateId cannot close with empty artifacts — provide non-empty artifacts[] or resolvedByTicketId / implementedByTicketIds[] referencing a DONE ticket`,
    );
  }
}

// Backlog & Active Semantic Deduplication Guard
const DEDUP_STOPWORDS = new Set(["the", "and", "for", "with", "from", "into", "that", "this", "add", "fix"]);
const normalizeDedupTokens = (title) =>
  String(title || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !DEDUP_STOPWORDS.has(tok));

const openDedupRows = parsed.tickets
  .filter((t) => isLeafTicket(t) && t.status !== "DONE")
  .map((t) => ({ ticket: t, tokens: normalizeDedupTokens(t.title) }))
  .filter((r) => r.tokens.length >= 3);

for (let i = 0; i < openDedupRows.length; i++) {
  for (let j = i + 1; j < openDedupRows.length; j++) {
    const a = openDedupRows[i];
    const b = openDedupRows[j];
    const keyA = a.tokens.join(" ");
    const keyB = b.tokens.join(" ");
    if (keyA === keyB) {
      errors.push(`Duplicate non-DONE ticket title: ${a.ticket.id} <-> ${b.ticket.id} ("${b.ticket.title}")`);
      continue;
    }
    if (a.tokens.length >= 4 && b.tokens.length >= 4) {
      const setA = new Set(a.tokens);
      const setB = new Set(b.tokens);
      let inter = 0;
      for (const tok of setA) if (setB.has(tok)) inter++;
      const union = new Set([...setA, ...setB]).size;
      const jaccard = union > 0 ? inter / union : 0;
      if (jaccard >= 0.75) {
        console.warn(
          `[sync-ledger] Potential duplicate non-DONE ticket (${Math.round(jaccard * 100)}% overlap): ${a.ticket.id} ("${a.ticket.title}") <-> ${b.ticket.id} ("${b.ticket.title}")`,
        );
      }
    }
  }
}

// Prevent overlapping ownedFiles among concurrent IN_PROGRESS tickets
const activeTickets = parsed.tickets.filter((t) => t.status === "IN_PROGRESS" && Array.isArray(t.ownedFiles) && t.ownedFiles.length > 0);
for (let i = 0; i < activeTickets.length; i++) {
  for (let j = i + 1; j < activeTickets.length; j++) {
    for (const fa of activeTickets[i].ownedFiles) {
      for (const fb of activeTickets[j].ownedFiles) {
        if (pathsOverlap(fa, fb)) {
          errors.push(`Concurrent IN_PROGRESS ownedFiles overlap: ${activeTickets[i].id}(${fa}) <-> ${activeTickets[j].id}(${fb})`);
        }
      }
    }
  }
}

const seenGateIds = new Set();
const isValidIso = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v.trim()) && !Number.isNaN(Date.parse(v));
for (const g of parsed.gates) {
  if (!g || !ALLOWED_GATES.has(g.id)) errors.push(`gates[]: invalid gate id "${g?.id}"`);
  if (g?.id) {
    if (seenGateIds.has(g.id)) errors.push(`gates[]: duplicate gate id "${g.id}"`);
    seenGateIds.add(g.id);
  }
  if (!g || !ALLOWED_GATE_STATUSES.has(g.status)) errors.push(`gates[${g?.id}]: invalid gate status "${g?.status}"`);
  for (const tsField of ["initRequestedAt", "initApprovedAt", "intakeRequestedAt", "intakeApprovedAt", "hitlRequestedAt", "hitlApprovedAt"]) {
    if (g?.[tsField] !== undefined && g[tsField] !== null && !isValidIso(g[tsField])) {
      errors.push(`gates[${g?.id}]: ${tsField} must be a valid ISO date/timestamp string or null`);
    }
  }
}

if (errors.length) {
  console.error("Ledger schema errors:\n  - " + errors.join("\n  - "));
  process.exit(1);
}

const tmpPath = `${dataJsPath}.${process.pid}.tmp`;
fs.writeFileSync(tmpPath, `window.__LEDGER_DATA__ = ${JSON.stringify(parsed)};\n`, "utf8");
fs.renameSync(tmpPath, dataJsPath);
console.log(`Synced ${dataJsPath} (${parsed.tickets.length} tickets, ${parsed.gates.length} gates).`);
