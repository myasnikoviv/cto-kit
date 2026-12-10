#!/usr/bin/env node
/**
 * Deterministic Pre-Sprint Artifact-to-Ticket Reconciliation for cto-kit.
 * Verifies that 100% of G-1 findings, G-2 brainstorm/SPEC requirements, D2 tech-debt triage,
 * Test-Architect verification proposals, and frozen contracts.md ports are traced into ledger.json
 * BEFORE G-3 Builders begin coding.
 *
 * Usage:
 *   node .cto-kit/scripts/check-traceability.mjs [--repo <path>] [--json]
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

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

function readJsonSafe(filePath, fallback = null) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function readTextSafe(filePath) {
  if (!fs.existsSync(filePath)) return "";
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return "";
  }
}

function stripFutureSections(md, includeTargetSections = true) {
  const lines = String(md || "").split("\n");
  const out = [];
  let skipLevel = 0;
  const headingRe = includeTargetSections
    ? /^\d*\.?\s*(?:Out[- ]of[- ]Scope|Target\s+Scale[- ]?Up|Future|Deferred)\b/i
    : /^\d*\.?\s*Out[- ]of[- ]Scope\b/i;
  for (const line of lines) {
    const m = line.match(/^(#{2,4})\s+(.+)$/);
    if (skipLevel > 0) {
      if (m && m[1].length <= skipLevel) {
        skipLevel = 0;
        out.push(line);
      }
      continue;
    }
    if (m && headingRe.test(m[2].trim())) {
      skipLevel = m[1].length;
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}

function toText(v) {
  if (Array.isArray(v)) return v.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" ");
  return String(v || "");
}

function ticketTextBlob(t) {
  return [
    t?.title || "",
    t?.description || "",
    toText(t?.scope),
    toText(t?.acceptanceCriteria),
    toText(t?.ownedFiles),
    t?.sourceRef || "",
  ].join(" ");
}

export function runTraceabilityCheck(rawRepoRoot) {
  const repoRoot = detectRepoRoot(rawRepoRoot ? path.resolve(String(rawRepoRoot)) : process.cwd());
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });

  const ledger = readJsonSafe(path.join(repoRoot, ".cto-memory/reports/ledger.json"), null);
  if (!ledger || !Array.isArray(ledger.tickets)) {
    add("Canonical ledger.json present", false, "Missing or invalid .cto-memory/reports/ledger.json");
    return { ok: false, checks };
  }

  const tickets = ledger.tickets;
  const ticketById = new Map(tickets.filter((t) => t && t.id).map((t) => [String(t.id).trim().toUpperCase(), t]));
  const g3Tickets = tickets.filter((t) => t && t.gateId === "G-3" && t.status !== "BACKLOG" && t.type !== "epic");
  const g3Ids = new Set(g3Tickets.map((t) => t.id));

  // 1. G-1 Findings -> Tickets
  const findings = Array.isArray(ledger.findings) ? ledger.findings : [];
  if (findings.length > 0) {
    const missingTid = [];
    const danglingTid = [];
    for (const f of findings) {
      const fid = f?.id || f?.area || "finding";
      const tid = String(f?.ticketId || "").trim().toUpperCase();
      if (!tid) {
        missingTid.push(fid);
      } else if (!ticketById.has(tid)) {
        danglingTid.push(`${fid}->${tid}`);
      }
    }
    add(
      "G-1 Findings -> Tickets (ledger.findings[])",
      missingTid.length === 0 && danglingTid.length === 0,
      missingTid.length || danglingTid.length
        ? [
            missingTid.length ? `Missing ticketId on finding(s): ${missingTid.join(", ")}` : null,
            danglingTid.length ? `Unresolved finding ticketId(s): ${danglingTid.join(", ")}` : null,
          ]
            .filter(Boolean)
            .join("; ")
        : `${findings.length}/${findings.length} findings traced to ledger tickets`,
    );
  }

  // 2. G-2 Intake Brainstorm -> Backlog Epic & Now items
  const intakeBrief = readJsonSafe(path.join(repoRoot, ".cto-memory/reports/intake-brief.json"), null);
  if (intakeBrief && typeof intakeBrief === "object") {
    const brainItems = Array.isArray(intakeBrief.productBrainstorm) ? intakeBrief.productBrainstorm : [];
    const epicId = String(intakeBrief.productExpansionBacklogEpicId || "").trim().toUpperCase();
    const hasNext = brainItems.some((b) => String(b?.recommendedDecision || "").toLowerCase() === "next");
    const hasNow = brainItems.some((b) => String(b?.recommendedDecision || "").toLowerCase() === "now");
    const epicMissing = (epicId && !ticketById.has(epicId)) || (hasNext && !epicId);
    const nowMissing = hasNow && g3Tickets.length === 0;
    if (brainItems.length > 0 || epicId) {
      add(
        "G-2 Product Brainstorm -> Backlog Epic & Sprint",
        !epicMissing && !nowMissing,
        epicMissing
          ? `Missing productExpansionBacklogEpicId (${epicId || "unset"}) in ledger.json`
          : nowMissing
            ? "Brainstorm has recommendedDecision='now' item(s) but ledger has 0 G-3 tickets"
            : `Tracked (${brainItems.length} brainstorm item(s))`,
      );
    }
  }

  // 3. G-2 SPEC FR-* & UC-* -> G-3 Tickets
  const specRaw = readTextSafe(path.join(repoRoot, "docs/SPEC.md"));
  if (specRaw.trim() && g3Tickets.length > 0) {
    const specActive = stripFutureSections(specRaw, false);
    const specFrs = [...new Set((specActive.match(/\bFR-\d+\b/gi) || []).map((s) => s.toUpperCase()))];
    const specUcs = [...new Set((specActive.match(/\bUC-\d+\b/gi) || []).map((s) => s.toUpperCase()))];
    const coveredFrs = new Set();
    const coveredUcs = new Set();
    for (const gt of g3Tickets) {
      for (const f of Array.isArray(gt.frIds) ? gt.frIds : []) coveredFrs.add(String(f).toUpperCase());
      for (const u of Array.isArray(gt.ucIds) ? gt.ucIds : []) coveredUcs.add(String(u).toUpperCase());
      const blob = ticketTextBlob(gt);
      for (const m of blob.match(/\bFR-\d+\b/gi) || []) coveredFrs.add(m.toUpperCase());
      for (const m of blob.match(/\bUC-\d+\b/gi) || []) coveredUcs.add(m.toUpperCase());
    }
    const unmappedFr = specFrs.filter((f) => !coveredFrs.has(f));
    const unmappedUc = specUcs.filter((u) => !coveredUcs.has(u));
    if (specFrs.length > 0 || specUcs.length > 0) {
      add(
        "G-2 SPEC FR-* & UC-* -> G-3 Tickets",
        unmappedFr.length === 0 && unmappedUc.length === 0,
        unmappedFr.length || unmappedUc.length
          ? [
              unmappedFr.length ? `Unmapped FR(s): ${unmappedFr.join(", ")}` : null,
              unmappedUc.length ? `Unmapped UC(s): ${unmappedUc.join(", ")}` : null,
            ]
              .filter(Boolean)
              .join("; ")
          : `${specFrs.length} FR(s) & ${specUcs.length} UC(s) traced to G-3`,
      );
    }
  }

  // 4. G-2 Tech Decision Brief (D2 nowTicketIds, D3 targetTopologyTicketId, D5 targetScaleUpBacklogEpicId) -> Tickets
  const techBrief = readJsonSafe(path.join(repoRoot, ".cto-memory/reports/tech-decision-brief.json"), null);
  if (techBrief && typeof techBrief === "object") {
    const errors = [];
    const nowIds = Array.isArray(techBrief?.techDebtTriage?.nowTicketIds)
      ? techBrief.techDebtTriage.nowTicketIds.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim())
      : [];
    if (nowIds.length > 0 && g3Tickets.length > 0) {
      const untracedNow = nowIds.filter((nowId) => {
        const idRe = new RegExp(`\\b${nowId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
        const inG3 = g3Tickets.some((gt) => {
          if (Array.isArray(gt.coversBacklogIds) && gt.coversBacklogIds.some((c) => String(c).trim().toUpperCase() === nowId.toUpperCase())) return true;
          if (typeof gt.sourceRef === "string" && idRe.test(gt.sourceRef)) return true;
          return idRe.test(ticketTextBlob(gt));
        });
        if (inG3) return false;
        const selfT = ticketById.get(nowId.toUpperCase());
        if (!selfT) return true;
        if (selfT.gateId === "G-3") return false;
        const resolvers = [
          selfT.resolvedByTicketId,
          ...(Array.isArray(selfT.implementedByTicketIds) ? selfT.implementedByTicketIds : []),
        ].filter(Boolean);
        return !resolvers.some((rid) => g3Ids.has(rid));
      });
      if (untracedNow.length > 0) errors.push(`Dropped D2 nowTicketId(s): ${untracedNow.join(", ")}`);
    }
    const topoChanged = techBrief?.targetTopology?.targetTopologyChanged === true;
    const topoTid = String(techBrief?.targetTopology?.targetTopologyTicketId || "").trim().toUpperCase();
    if (topoChanged && (!topoTid || !ticketById.has(topoTid))) {
      errors.push(`Missing/unresolved targetTopologyTicketId (${topoTid || "unset"})`);
    }
    const scaleEpic = String(techBrief?.targetScaleUpBacklogEpicId || "").trim().toUpperCase();
    if (scaleEpic && !ticketById.has(scaleEpic)) {
      errors.push(`Unresolved targetScaleUpBacklogEpicId (${scaleEpic})`);
    }
    if (nowIds.length > 0 || topoChanged || scaleEpic) {
      add(
        "G-2 Tech Decision Brief (D2/D3/D5) -> Tickets",
        errors.length === 0,
        errors.length ? errors.join("; ") : "D2/D3/D5 references traced in ledger.json",
      );
    }
  }

  // 5. G-2 Test Plan -> Materialized Tickets
  const vp = readJsonSafe(path.join(repoRoot, ".cto-memory/reports/verification-plan.json"), null);
  if (vp && typeof vp === "object") {
    const harnesses = Array.isArray(vp.syntheticHarnessProposals) ? vp.syntheticHarnessProposals : [];
    const gaps = Array.isArray(vp.existingTestGaps) ? vp.existingTestGaps : [];
    const requiredIds = [
      ...harnesses
        .filter((h) => String(h?.recommendedDecision || "").toLowerCase() !== "skip")
        .map((h) => String(h?.id || "").trim().toUpperCase()),
      ...gaps.map((g) => String(g?.id || "").trim().toUpperCase()),
    ].filter(Boolean);

    if (requiredIds.length > 0) {
      const untracedVp = requiredIds.filter((pid) => {
        const ref = `test-plan:${pid}`.toUpperCase();
        const idRe = new RegExp(`\\b${pid.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
        return !tickets.some((t) => String(t?.sourceRef || "").trim().toUpperCase() === ref || idRe.test(ticketTextBlob(t)));
      });
      add(
        "G-2 Test Architect Plan -> Materialized Tickets (verification-plan.json)",
        untracedVp.length === 0,
        untracedVp.length === 0
          ? `${requiredIds.length}/${requiredIds.length} harness & gap items materialized`
          : `Unmaterialized test-plan item(s): ${untracedVp.join(", ")}`,
      );
    }
  }

  // 6. G-2 Frozen Ports (contracts.md) -> G-3 Ticket Scope
  const contractsRaw = readTextSafe(path.join(repoRoot, ".cto-memory/shared/contracts.md"));
  if (contractsRaw.trim() && g3Tickets.length > 0) {
    const activeContracts = stripFutureSections(contractsRaw, true);
    const symRe = /`([A-Z][A-Za-z0-9]*(?:Port|Store|Sink|Verifier|Builder|Session|Guardrail|Guardrails|Router|Adapter|Client|Repository|Reporter|Provider|Engine))`/g;
    const frozenSymbols = [...new Set([...activeContracts.matchAll(symRe)].map((m) => m[1]))];
    if (frozenSymbols.length > 0) {
      const g3Blob = g3Tickets.map(ticketTextBlob).join(" ");
      const unscoped = frozenSymbols.filter((sym) => {
        const re = new RegExp(`\\b${sym.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
        return !re.test(g3Blob);
      });
      add(
        "G-2 Frozen Ports (contracts.md) -> G-3 Ticket Scope",
        unscoped.length === 0,
        unscoped.length === 0
          ? `${frozenSymbols.length}/${frozenSymbols.length} frozen port(s) scoped in G-3 tickets`
          : `Frozen port(s) missing from all G-3 ticket scopes: ${unscoped.join(", ")}`,
      );
    }
  }

  const ok = checks.every((c) => c.ok);
  return { ok, checks };
}

function parseCliArgs(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--json") {
      flags.json = true;
    } else if (a.startsWith("--repo=")) {
      flags.repo = a.slice("--repo=".length);
    } else if (a === "--repo" && argv[i + 1]) {
      flags.repo = argv[++i];
    }
  }
  return flags;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const flags = parseCliArgs(process.argv.slice(2));
  const res = runTraceabilityCheck(flags.repo);
  if (flags.json) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.log(`\n=== CTO-KIT ARTIFACT-TO-TICKET RECONCILIATION (${res.ok ? "PASS" : "BLOCKED"}) ===`);
    for (const c of res.checks) {
      console.log(`  [${c.ok ? "PASS" : "FAIL"}] ${c.name} — ${c.detail}`);
    }
    if (res.checks.length === 0) {
      console.log("  [PASS] No optional G-1/G-2 artifacts present yet.");
    }
  }
  process.exit(res.ok ? 0 : 1);
}
