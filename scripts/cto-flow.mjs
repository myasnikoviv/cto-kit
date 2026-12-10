#!/usr/bin/env node
/**
 * Canonical Control Plane CLI for cto-kit.
 * Provides deterministic stage orchestration, ordered role-chain handoff recording,
 * HITL approval logging, Glass-Box Decision Journal updates, and gate execution.
 *
 * Usage:
 *   node .cto-kit/scripts/cto-flow.mjs status [--repo <path>]
 *   node .cto-kit/scripts/cto-flow.mjs next [--repo <path>]
 *   node .cto-kit/scripts/cto-flow.mjs record-step --gate <G-1..G-5> --title "<t>" --skill "<path>" --summary "<s>" [options]
 *   node .cto-kit/scripts/cto-flow.mjs handoff <TICKET_ID> --from <role> --to <role> --status <status> --evidence "<proof>" [--repo <path>]
 *   node .cto-kit/scripts/cto-flow.mjs request-hitl <G-1|G-2|G-5> [--kind init|gate] --summary "<prompt>" [--repo <path>]
 *   node .cto-kit/scripts/cto-flow.mjs approve-hitl <G-1|G-2|G-5> [--kind init|gate] --user-response "<reply>" [--human-only] [--repo <path>]
 *   node .cto-kit/scripts/cto-flow.mjs verify --cmd "<test/build cmd>" [--repo <path>]
 *   node .cto-kit/scripts/cto-flow.mjs sync [--repo <path>]
 *   node .cto-kit/scripts/cto-flow.mjs gate <G-1..G-5> [--track A|B] [--repo <path>]
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { loadAndValidateIntakeBrief } from "./intake-brief.mjs";
import { loadAndValidateTechDecisionBrief } from "./tech-decision-brief.mjs";
import { validateVerificationPlan } from "./verification-plan.mjs";
import { generateHitlQuestionnaire, resolveAndParseFormResponse } from "./hitl-questionnaire.mjs";
import { runTraceabilityCheck } from "./check-traceability.mjs";

const SCRIPT_DIR = import.meta.dirname;
const VALID_GATES = ["G-1", "G-2", "G-3", "G-4", "G-5"];
const HITL_GATES = ["G-1", "G-2", "G-5"];
const BOOLEAN_FLAGS = new Set(["allow-detached", "human-only", "json", "from-form", "standalone", "zip"]);
const COMPLETED_HANDOFF_STATUSES = new Set(["DONE", "ANSWERED", "APPROVED", "VERIFIED", "PASSED", "OK", "CONFIRMED"]);
const ALLOWED_HANDOFF_STATUSES = new Set(COMPLETED_HANDOFF_STATUSES);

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

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const eqIdx = a.indexOf("=");
      if (eqIdx > 2) {
        flags[a.slice(2, eqIdx)] = a.slice(eqIdx + 1);
        continue;
      }
      const key = a.slice(2);
      if (BOOLEAN_FLAGS.has(key)) {
        flags[key] = true;
        continue;
      }
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) {
        console.error(`Missing value for flag --${key}`);
        process.exit(1);
      }
      flags[key] = next;
      i += 1;
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

function loadJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    console.error(`Failed to parse JSON at ${filePath}: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
    fs.renameSync(tmp, filePath);
  } catch (err) {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch {}
    throw err;
  }
}

function nextJournalId(entries) {
  let maxNum = 0;
  for (const e of entries) {
    const m = String(e?.id || "").match(/^J-(\d+)$/);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return `J-${String(maxNum + 1).padStart(3, "0")}`;
}

function resolvePreviewFile(repoRoot, rawRef) {
  const clean = String(rawRef || "").trim().split("#")[0].replace(/\\/g, "/").replace(/^\.\//, "");
  if (!clean || path.isAbsolute(clean) || clean.includes("..")) return null;
  if (!/\.(?:md|ts|tsx|js|mjs|cjs|json|css|yml|yaml|sh|txt)$/i.test(clean)) return null;
  const candidates = /^(?:skills|contracts|agents)\//i.test(clean)
    ? [path.join(".cto-kit", clean), clean]
    : [clean];
  const rootPrefix = repoRoot.endsWith(path.sep) ? repoRoot : `${repoRoot}${path.sep}`;
  for (const rel of candidates) {
    const full = path.resolve(repoRoot, rel);
    if (full.startsWith(rootPrefix) && fs.existsSync(full) && fs.statSync(full).isFile()) {
      return { key: clean, full };
    }
  }
  return null;
}

function collectJournalPreviews(repoRoot, journal) {
  const previews = {};
  const refs = new Set();
  for (const e of (journal.entries || [])) {
    if (!e || typeof e !== "object") continue;
    if (typeof e.skillPath === "string") refs.add(e.skillPath);
    for (const a of (Array.isArray(e.artifacts) ? e.artifacts : [])) {
      if (typeof a === "string") refs.add(a);
    }
    for (const f of (Array.isArray(e.findings) ? e.findings : [])) {
      if (f && typeof f.rule === "string") refs.add(f.rule);
    }
    if (e.ru && Array.isArray(e.ru.findings)) {
      for (const f of e.ru.findings) {
        if (f && typeof f.rule === "string") refs.add(f.rule);
      }
    }
    const scanTree = (tree) => {
      for (const d of (Array.isArray(tree) ? tree : [])) {
        for (const f of (Array.isArray(d?.files) ? d.files : [])) {
          if (typeof f?.path === "string") refs.add(f.path);
          for (const iss of (Array.isArray(f?.issues) ? f.issues : [])) {
            if (typeof iss?.rule === "string") refs.add(iss.rule);
          }
        }
      }
    };
    scanTree(e.fileTree);
    if (e.ru) scanTree(e.ru.fileTree);
    const scanBlocks = (blocks) => {
      for (const b of (Array.isArray(blocks) ? blocks : [])) {
        if (!b || typeof b !== "object") continue;
        if (b.type === "file-tree") scanTree(b.dirs || b.fileTree);
        if (b.type === "table" && Array.isArray(b.rows)) {
          for (const row of b.rows) {
            for (const cell of (Array.isArray(row) ? row : [])) {
              if (typeof cell === "string" && /\.(?:md|ts|tsx|js|mjs|cjs|json|css|yml|yaml|py)(?:#L\d+(?:-L?\d+)?)?$/i.test(cell.trim())) {
                refs.add(cell.trim());
              }
            }
          }
        }
      }
    };
    scanBlocks(e.blocks);
    if (e.ru) scanBlocks(e.ru.blocks);
  }
  for (const r of refs) {
    const hit = resolvePreviewFile(repoRoot, r);
    if (!hit || previews[hit.key] !== undefined) continue;
    try {
      const lines = fs.readFileSync(hit.full, "utf8").split("\n");
      const truncated = lines.length > 500;
      previews[hit.key] = (truncated ? [...lines.slice(0, 500), "... (truncated at 500 lines)"] : lines).join("\n");
    } catch {}
  }
  return previews;
}

function syncJournal(repoRoot, preloaded = null) {
  const journalPath = path.join(repoRoot, ".cto-memory/reports/journal.json");
  const dataJsPath = path.join(repoRoot, ".cto-memory/reports/cto-journal-data.js");
  const journal = preloaded || loadJson(journalPath, {
    project: path.basename(repoRoot),
    updatedAt: new Date().toISOString(),
    entries: [],
  });
  if (!journal.project || journal.project === "target-repo") {
    journal.project = path.basename(repoRoot);
  }
  if (!Array.isArray(journal.entries)) journal.entries = [];
  journal.updatedAt = new Date().toISOString();
  writeJsonAtomic(journalPath, journal);
  const previews = collectJournalPreviews(repoRoot, journal);
  const tmp = `${dataJsPath}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(
      tmp,
      `window.__CTO_JOURNAL__ = ${JSON.stringify(journal)};\nwindow.__CTO_JOURNAL_PREVIEWS__ = ${JSON.stringify(previews)};\n`,
      "utf8",
    );
    fs.renameSync(tmp, dataJsPath);
  } catch (err) {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch {}
    throw err;
  }
  return journal;
}

function appendControlJournalEntry(repoRoot, ledger, payload) {
  const jPath = path.join(repoRoot, ".cto-memory/reports/journal.json");
  const now = new Date().toISOString();
  const journal = loadJson(jPath, { project: ledger?.project || path.basename(repoRoot), updatedAt: now, entries: [] });
  if (!Array.isArray(journal.entries)) journal.entries = [];
  journal.entries.push({
    id: nextJournalId(journal.entries),
    timestamp: now,
    ...payload,
  });
  return syncJournal(repoRoot, journal);
}

function runSubscript(scriptName, extraArgs) {
  const scriptPath = path.join(SCRIPT_DIR, scriptName);
  try {
    execFileSync("node", [scriptPath, ...extraArgs], { stdio: "inherit" });
    return 0;
  } catch (err) {
    return err.status ?? 1;
  }
}

function isCompletedTransition(handoffs, fromRole, toRole) {
  const from = String(fromRole).trim().toLowerCase();
  const to = String(toRole).trim().toLowerCase();
  return handoffs.some(
    (h) =>
      String(h?.from || "").trim().toLowerCase() === from &&
      String(h?.to || "").trim().toLowerCase() === to &&
      COMPLETED_HANDOFF_STATUSES.has(String(h?.status || "").trim().toUpperCase()) &&
      typeof h?.evidence === "string" &&
      h.evidence.trim().length > 0,
  );
}

function missingChainTransitions(ticket) {
  const chain = Array.isArray(ticket?.requiredChain) ? ticket.requiredChain : [];
  if (chain.length < 2) return [];
  const handoffs = Array.isArray(ticket?.handoffs) ? ticket.handoffs : [];
  const missing = [];
  for (let i = 0; i < chain.length - 1; i += 1) {
    if (!isCompletedTransition(handoffs, chain[i], chain[i + 1])) {
      missing.push(`${chain[i]} -> ${chain[i + 1]}`);
    }
  }
  return missing;
}

const { positional, flags } = parseArgs(process.argv.slice(2));
const cmd = positional[0] || "status";
const repoRoot = flags.repo ? path.resolve(String(flags.repo)) : detectRepoRoot(process.cwd());
const ledgerPath = path.join(repoRoot, ".cto-memory/reports/ledger.json");
const journalPath = path.join(repoRoot, ".cto-memory/reports/journal.json");

if (cmd === "sync") {
  if (!fs.existsSync(ledgerPath)) {
    console.error(`Missing ${ledgerPath}`);
    process.exit(1);
  }
  syncJournal(repoRoot);
  if (fs.existsSync(ledgerPath)) {
    const ledgerObj = loadJson(ledgerPath, null);
    const hitlSt = loadJson(path.join(repoRoot, ".cto-memory/reports/hitl-state.json"), null);
    const initCp = hitlSt?.checkpoints?.["G-1:init"];
    const g1 = Array.isArray(ledgerObj?.gates) ? ledgerObj.gates.find((g) => g.id === "G-1") : null;
    if (g1 && initCp && initCp.approvedAt && !g1.initApprovedAt) {
      g1.initRequestedAt = initCp.requestedAt;
      g1.initApprovedAt = initCp.approvedAt;
      g1.initUserResponse = initCp.userResponse;
      g1.initChallengeId = initCp.challengeId;
      writeJsonAtomic(ledgerPath, ledgerObj);
    }
    const code = runSubscript("sync-ledger.mjs", ["--repo", repoRoot]);
    if (code !== 0) process.exit(code);
    const artCode = runSubscript("check-artifacts.mjs", ["--repo", repoRoot]);
    process.exit(artCode);
  }
  const artCode = runSubscript("check-artifacts.mjs", ["--repo", repoRoot]);
  if (artCode !== 0) process.exit(artCode);
  console.log("Synced journal (ledger.json not yet initialized).");
  process.exit(0);
}

if (cmd === "next") {
  const asJson = flags.json === true;
  const emitNext = (payload) => {
    if (asJson) {
      console.log(JSON.stringify(payload, null, 2));
    } else {
      console.log(`=== CTO-FLOW NEXT ACTION ===`);
      console.log(`Action:   ${payload.action}`);
      console.log(`Gate:     ${payload.gateId || "NONE"}`);
      console.log(`MustStop: ${payload.mustStop ? "YES (wait for user)" : "NO"}`);
      console.log(`Reason:   ${payload.reason}`);
      if (payload.role) console.log(`Role:     ${payload.role}`);
      if (payload.skillPath) console.log(`Skill:    ${payload.skillPath}`);
      if (payload.ticketId) console.log(`Ticket:   ${payload.ticketId}`);
      if (payload.command) console.log(`Command:  ${payload.command}`);
    }
    process.exit(0);
  };

  const hitlState = loadJson(path.join(repoRoot, ".cto-memory/reports/hitl-state.json"), { checkpoints: {} });
  const cpOf = (gid, kind) => hitlState?.checkpoints?.[`${gid}:${kind}`] || null;
  const resolveVerifiedSkillPath = (relPath) => {
    const kitRoot = path.resolve(SCRIPT_DIR, "..");
    if (!fs.existsSync(path.join(kitRoot, relPath))) {
      console.error(`Internal cto-kit error: skillPath "${relPath}" does not exist under ${kitRoot}`);
      process.exit(1);
    }
    return relPath;
  };
  const skillForGate = (gid, type) => {
    if (gid === "G-1") return resolveVerifiedSkillPath("skills/repo-audit/SKILL.md");
    if (gid === "G-2") return resolveVerifiedSkillPath("skills/spec-intake/SKILL.md");
    if (gid === "G-3") return resolveVerifiedSkillPath("skills/ticket-flow/SKILL.md");
    if (gid === "G-4") {
      if (type === "security") return resolveVerifiedSkillPath("agents/security-tester.md");
      if (type === "review") return resolveVerifiedSkillPath("skills/independent-review/SKILL.md");
      if (type === "retrospective") return resolveVerifiedSkillPath("agents/project-manager.md");
      return resolveVerifiedSkillPath("skills/final-verify/SKILL.md");
    }
    if (type === "summary") return resolveVerifiedSkillPath("skills/cto-summary/SKILL.md");
    return resolveVerifiedSkillPath("skills/bar-raiser-review/SKILL.md");
  };

  const ledger = loadJson(ledgerPath, null);
  if (!ledger) {
    const initCp = cpOf("G-1", "init");
    if (!initCp || !initCp.requestedAt) {
      emitNext({
        action: "REQUEST_HITL",
        gateId: "G-1",
        kind: "init",
        mustStop: true,
        role: "orchestrator",
        skillPath: "skills/repo-audit/SKILL.md",
        reason: "No ledger.json exists yet. Scout detected stack/roots, propose Track, Timebox, Mode & Sign-off in HITL #0, and STOP.",
        command: 'node .cto-kit/scripts/cto-flow.mjs request-hitl G-1 --kind init --summary "<detected stack & code roots>"',
      });
    }
    if (!initCp.approvedAt) {
      emitNext({
        action: "AWAIT_HITL",
        gateId: "G-1",
        kind: "init",
        challengeId: initCp.challengeId,
        mustStop: true,
        role: "product-owner",
        reason: `Waiting for user approval of HITL #0 (${initCp.challengeId}). Do NOT self-approve.`,
        command: `node .cto-kit/scripts/cto-flow.mjs approve-hitl G-1 --kind init --challenge ${initCp.challengeId} --user-response "<verbatim user reply>"`,
      });
    }
    emitNext({
      action: "INITIALIZE_LEDGER",
      gateId: "G-1",
      mustStop: false,
      role: "orchestrator",
      skillPath: "skills/repo-audit/SKILL.md",
      reason: `HITL #0 (${initCp.challengeId}) approved. Create .cto-memory/reports/ledger.json with projectProfile (including track, timebox, hitlSignoff) and 3 atomic G-1 audit tickets, then sync.`,
      command: "node .cto-kit/scripts/cto-flow.mjs sync",
    });
  }

  const gates = Array.isArray(ledger.gates) ? ledger.gates : [];
  const tickets = Array.isArray(ledger.tickets) ? ledger.tickets : [];
  const activeCycle = Array.isArray(ledger.cycles) && ledger.activeCycleId
    ? ledger.cycles.find((c) => c.id === ledger.activeCycleId) || null
    : null;
  const track = String(activeCycle?.track || ledger.projectProfile?.track || "B").toUpperCase();
  const journal = loadJson(journalPath, { entries: [] });
  const isGateWaivedValidly = (gid, g) => {
    if (!g || g.status !== "WAIVED" || !g.waiverChallengeId) return false;
    const wcp = cpOf(gid, "waive-gate");
    return Boolean(wcp && wcp.approvedAt && wcp.challengeId === g.waiverChallengeId);
  };
  const activeGate = VALID_GATES.find((gid) => {
    const g = gates.find((x) => x.id === gid);
    if (track === "A" && (gid === "G-2" || gid === "G-5")) return false;
    if (track === "T" && gid === "G-5" && g?.status === "SKIPPED") return false;
    if (isGateWaivedValidly(gid, g)) return false;
    // Block silent unwaived SKIPPED on non-Track-A gates (e.g., manual G-5 SKIPPED bypass)
    if (g?.status === "SKIPPED" && track !== "A" && !(track === "T" && gid === "G-5")) return true;
    return !g || g.status !== "PASSED";
  }) || "COMPLETE";

  if (activeGate === "COMPLETE") {
    emitNext({ action: "COMPLETE", gateId: null, mustStop: false, reason: "All required gates PASSED (or validly waived). Offer the user opt-in Delivery Pack export ('cto-flow.mjs export-pack [--zip | --out docs/cto-packs/<run-id>]') or start a new cycle via 'cto-flow.mjs cycle start --type feature|tech-debt|hotfix --title \"...\"'." });
  }

  const hitlOwnerForNext = (gid, kind) => (gid === "G-2" && kind === "intake" ? "product-owner" : "human-cto");
  const checkHitlStep = (gid, kind, label, extraCmdFlags = "") => {
    const cp = cpOf(gid, kind);
    if (!cp || !cp.requestedAt || cp.status === "NEEDS_CLARIFICATION") {
      const ctxFlag = (gid === "G-1" && kind === "init") ? ' --context-brief "<>=80 chars repo/options brief>"' : "";
      emitNext({
        action: "REQUEST_HITL",
        gateId: gid,
        kind,
        mustStop: true,
        role: "orchestrator",
        skillPath: skillForGate(gid),
        reason: `${label} has not been requested yet. Present summary/artifacts, run request-hitl, and STOP.`,
        command: `node .cto-kit/scripts/cto-flow.mjs request-hitl ${gid} --kind ${kind} --summary "<summary presented to user>"${ctxFlag}${extraCmdFlags}`,
      });
    }
    if (!cp.approvedAt) {
      emitNext({
        action: "AWAIT_HITL",
        gateId: gid,
        kind,
        challengeId: cp.challengeId,
        mustStop: true,
        role: hitlOwnerForNext(gid, kind),
        reason: `Waiting for ${hitlOwnerForNext(gid, kind)} approval of ${label} (${cp.challengeId}). STOP until user responds.`,
        command: `node .cto-kit/scripts/cto-flow.mjs approve-hitl ${gid} --kind ${kind} --challenge ${cp.challengeId} --user-response "<verbatim user reply>"`,
      });
    }
  };

  if (activeGate === "G-1") checkHitlStep("G-1", "init", "G-1 Ledger Init (HITL #0)");

  const parentIds = new Set(tickets.map((t) => t.parentId).filter(Boolean));
  const gateTickets = tickets.filter(
    (t) =>
      t.gateId === activeGate &&
      t.status !== "BACKLOG" &&
      t.type !== "epic" &&
      !(t.type === "story" && parentIds.has(t.id)) &&
      (!activeCycle || !t.cycleId || t.cycleId === activeCycle.id),
  );

  if (activeGate === "G-2") {
    const intakeTickets = gateTickets.filter((t) => t.type === "intake");
    if (intakeTickets.length === 0) {
      emitNext({
        action: "PLAN_TICKETS",
        gateId: "G-2",
        mustStop: false,
        role: "project-manager",
        skillPath: "skills/spec-intake/SKILL.md",
        reason: 'G-2 must start with an atomic 1 pt type="intake" ticket before creating SPEC/ARCHITECTURE tickets or asking intake questions.',
        command: "node .cto-kit/scripts/cto-flow.mjs sync",
      });
    }
    const intakeTicket = intakeTickets[0];
    const intakeCp = cpOf("G-2", "intake");
    const intakeBriefRel = ".cto-memory/reports/intake-brief.json";
    const intakeBriefAbs = path.join(repoRoot, intakeBriefRel);

    if (!intakeCp || !intakeCp.approvedAt) {
      if (intakeCp && intakeCp.requestedAt && intakeCp.status !== "NEEDS_CLARIFICATION") {
        checkHitlStep("G-2", "intake", `G-2 Intake Q&A Round ${intakeCp.activeRound || 1} (HITL #2a)`);
      } else {
        const expectedRound = intakeCp?.status === "NEEDS_CLARIFICATION" ? Number(intakeCp.activeRound || 1) + 1 : 1;
        const briefCheck = loadAndValidateIntakeBrief(intakeBriefAbs, { ledger, expectedRound });
        if (!briefCheck.ok) {
          emitNext({
            action: "DISPATCH_SUBAGENT",
            gateId: "G-2",
            ticketId: intakeTicket.id,
            mustStop: false,
            role: "product-manager",
            skillPath: "skills/spec-intake/SKILL.md",
            reason: `Product Manager must author a valid ${intakeBriefRel} (Round ${expectedRound}) BEFORE HITL #2a. Orchestrator must NEVER improvise intake questions. Validation: ${briefCheck.errors[0]}`,
            command: `node .cto-kit/scripts/cto-flow.mjs request-hitl G-2 --kind intake --brief-file ${intakeBriefRel} --summary "<summary presented to user>"`,
          });
        }
        checkHitlStep("G-2", "intake", `G-2 Intake Q&A Round ${briefCheck.round} (HITL #2a)`, ` --brief-file ${intakeBriefRel}`);
      }
    }

    const openIntake = intakeTickets.find((t) => t.status !== "DONE");
    if (openIntake) {
      const missing = missingChainTransitions(openIntake);
      emitNext({
        action: "DISPATCH_SUBAGENT",
        gateId: "G-2",
        ticketId: openIntake.id,
        mustStop: false,
        role: "product-manager",
        skillPath: "skills/spec-intake/SKILL.md",
        reason: `HITL #2a is approved. Product Manager must finalize .cto-memory/reports/intake-qa.md (with Autonomous PM Tech-Debt Triage), record product-manager -> product-owner -> product-manager handoffs, and mark ${openIntake.id} DONE BEFORE starting SPEC.md or ARCHITECTURE.md.`,
        command: missing.length
          ? `node .cto-kit/scripts/cto-flow.mjs handoff ${openIntake.id} --from ${missing[0].split("->")[0]} --to ${missing[0].split("->")[1]} --status DONE --evidence "<proof>"`
          : "node .cto-kit/scripts/cto-flow.mjs sync",
      });
    }

    const nonIntakeTickets = gateTickets.filter((t) => t.type !== "intake");
    if (nonIntakeTickets.length === 0) {
      emitNext({
        action: "PLAN_TICKETS",
        gateId: "G-2",
        mustStop: false,
        role: "project-manager",
        skillPath: "skills/spec-intake/SKILL.md",
        reason: "G-2 intake ticket is DONE. Now create atomic G-2 story/task tickets for docs/SPEC.md, interactive HTML mockups (if Web UI), docs/ARCHITECTURE.md + .cto-memory/shared/contracts.md, and Test Strategy & Edge-Case Audit (skills/test-architect/SKILL.md -> .cto-memory/reports/verification-plan.json).",
        command: "node .cto-kit/scripts/cto-flow.mjs sync",
      });
    }
  }

  if (gateTickets.length === 0) {
    emitNext({
      action: "PLAN_TICKETS",
      gateId: activeGate,
      mustStop: false,
      role: "project-manager",
      skillPath: skillForGate(activeGate),
      reason: `No atomic 1–2 pt tickets assigned to ${activeGate}. Create atomic tickets in ledger.json and sync.`,
      command: "node .cto-kit/scripts/cto-flow.mjs sync",
    });
  }

  if (activeGate === "G-3" && gateTickets.length > 0 && gateTickets.every((t) => t.status === "TODO")) {
    const traceRes = runTraceabilityCheck(repoRoot);
    if (!traceRes.ok) {
      const firstFail = traceRes.checks.find((c) => !c.ok);
      emitNext({
        action: "FIX_TRACEABILITY_GAPS",
        gateId: "G-3",
        mustStop: false,
        role: "project-manager",
        skillPath: "skills/ticket-flow/SKILL.md",
        reason: `Pre-Sprint Reconciliation failed BEFORE dispatching G-3 Builders: ${firstFail ? `${firstFail.name} (${firstFail.detail})` : "untraced artifacts"}. Resolve all traceability gaps and run 'cto-flow.mjs check-traceability'.`,
        command: "node .cto-kit/scripts/cto-flow.mjs check-traceability",
      });
    }
  }

  const openTicket = gateTickets.find((t) => t.status !== "DONE");
  if (openTicket) {
    const missing = missingChainTransitions(openTicket);
    const nextRole = missing.length ? missing[0].split("->")[0] : (Array.isArray(openTicket.requiredChain) ? openTicket.requiredChain[0] : "builder");
    emitNext({
      action: "DISPATCH_SUBAGENT",
      gateId: activeGate,
      ticketId: openTicket.id,
      mustStop: false,
      role: nextRole,
      skillPath: skillForGate(activeGate, openTicket.type),
      reason: `Ticket ${openTicket.id} (${openTicket.type}, ${openTicket.status}) is open. Delegate to specialist subagent (${nextRole}) with its skill and expectedArtifacts.`,
      command: missing.length
        ? `node .cto-kit/scripts/cto-flow.mjs handoff ${openTicket.id} --from ${missing[0].split("->")[0]} --to ${missing[0].split("->")[1]} --status DONE --evidence "<proof>"`
        : "node .cto-kit/scripts/cto-flow.mjs sync",
    });
  }

  for (const t of gateTickets) {
    const missing = missingChainTransitions(t);
    if (missing.length > 0) {
      const [from, to] = missing[0].split("->");
      emitNext({
        action: "RECORD_HANDOFF",
        gateId: activeGate,
        ticketId: t.id,
        mustStop: false,
        role: from,
        reason: `Ticket ${t.id} is DONE but missing requiredChain transition ${missing[0]}.`,
        command: `node .cto-kit/scripts/cto-flow.mjs handoff ${t.id} --from ${from} --to ${to} --status DONE --evidence "<proof>"`,
      });
    }
  }

  const gateJournalCount = (journal.entries || []).filter(
    (e) => e && e.gateId === activeGate && e.kind !== "hitl-approval" && e.kind !== "hitl-request",
  ).length;
  if (gateJournalCount === 0) {
    emitNext({
      action: "RECORD_STEP",
      gateId: activeGate,
      mustStop: false,
      role: "orchestrator",
      skillPath: skillForGate(activeGate),
      reason: `No Glass-Box reasoning entry recorded for ${activeGate} yet.`,
      command: `node .cto-kit/scripts/cto-flow.mjs record-step --gate ${activeGate} --title "<summary>" --skill "${skillForGate(activeGate)}" --summary "<reasoning & findings>"`,
    });
  }

  const needsVerify = (activeGate === "G-1" && track === "B") || ["G-3", "G-4", "G-5"].includes(activeGate);
  if (needsVerify) {
    let headSha = "";
    try { headSha = execFileSync("git", ["-C", repoRoot, "rev-parse", "HEAD"], { encoding: "utf8" }).trim(); } catch { /* ignore */ }
    const receipts = loadJson(path.join(repoRoot, ".cto-memory/reports/verification-receipts.json"), { receipts: [] });
    const hasReceipt = (Array.isArray(receipts?.receipts) ? receipts.receipts : []).some(
      (r) => r && r.headSha === headSha && r.exitCode === 0 && r.cleanTree === true,
    );
    if (!hasReceipt) {
      emitNext({
        action: "VERIFY_HEAD",
        gateId: activeGate,
        mustStop: false,
        role: "verifier",
        reason: `No passing clean-tree verification receipt for current HEAD (${headSha.slice(0, 7) || "?"}). Commit changes and run verify.`,
        command: 'node .cto-kit/scripts/cto-flow.mjs verify --cmd "<test && typecheck && build>"',
      });
    }
  }

  if (activeGate === "G-1") checkHitlStep("G-1", "gate", "G-1 Audit & Backlog (HITL #1)");
  if (activeGate === "G-2") {
    const vpRel = ".cto-memory/reports/verification-plan.json";
    const vpAbs = path.join(repoRoot, vpRel);
    const vpObj = loadJson(vpAbs, null);
    const hasTestArchAudit = Boolean(
      vpObj &&
      ((Array.isArray(vpObj.syntheticHarnessProposals) && vpObj.syntheticHarnessProposals.length > 0) ||
        (Array.isArray(vpObj.existingTestGaps) && vpObj.existingTestGaps.length > 0)),
    );
    if (hasTestArchAudit) {
      checkHitlStep("G-2", "test-plan", "G-2 Test Strategy & Edge-Case Audit (HITL #2c)", ` --brief-file ${vpRel}`);
      const tpCp = hitlState?.checkpoints?.["G-2:test-plan"];
      if (tpCp?.approvedAt && !tpCp.materializedAt) {
        emitNext({
          action: "MATERIALIZE_TEST_PLAN",
          gateId: "G-2",
          mustStop: false,
          role: "project-manager",
          skillPath: "skills/test-architect/SKILL.md",
          reason: "G-2:test-plan is approved. Run materialize-test-plan to convert approved Now harnesses & high test gaps into G-3 tickets and deferred Next items into BACKLOG tickets so zero findings are lost.",
          command: `node .cto-kit/scripts/cto-flow.mjs materialize-test-plan --brief-file ${vpRel}`,
        });
      }
    }
    checkHitlStep("G-2", "gate", "G-2 Spec & Mockups (HITL #2b)");
  }
  if (activeGate === "G-5") checkHitlStep("G-5", "gate", "G-5 Release Sign-off (HITL #3)");

  emitNext({
    action: "RUN_GATE",
    gateId: activeGate,
    mustStop: false,
    role: "orchestrator",
    reason: `All ${activeGate} prerequisites ready. Execute canonical gate check.`,
    command: `node .cto-kit/scripts/cto-flow.mjs gate ${activeGate}`,
  });
}

if (cmd === "status") {
  const ledger = loadJson(ledgerPath, null);
  const journal = loadJson(journalPath, { entries: [] });
  if (!ledger) {
    console.log("State: UNINITIALIZED (no .cto-memory/reports/ledger.json)");
    console.log("Next: Present G-1 Ledger Init plan (HITL #0), then create ledger.json and run `cto-flow.mjs approve-hitl G-1 --kind init`.");
    process.exit(0);
  }
  const gates = Array.isArray(ledger.gates) ? ledger.gates : [];
  const tickets = Array.isArray(ledger.tickets) ? ledger.tickets : [];
  const activeGate = VALID_GATES.find((gid) => {
    const g = gates.find((x) => x.id === gid);
    return !g || (g.status !== "PASSED" && g.status !== "SKIPPED");
  }) || "COMPLETE";

  console.log(`=== CTO-FLOW STATUS (${ledger.project || path.basename(repoRoot)}) ===`);
  console.log(`Active Gate: ${activeGate} | Track: ${ledger.projectProfile?.track || "B"} | Journal Entries: ${(journal.entries || []).length}`);
  for (const gid of VALID_GATES) {
    const g = gates.find((x) => x.id === gid);
    const hits = [g?.initApprovedAt ? "initHITL:OK" : null, g?.hitlApprovedAt ? "HITL:OK" : null].filter(Boolean).join(", ");
    console.log(`  ${gid}: ${g?.status || "MISSING"}${hits ? ` (${hits})` : ""}`);
  }

  if (activeGate !== "COMPLETE") {
    const gateTickets = tickets.filter((t) => t.gateId === activeGate && t.status !== "BACKLOG");
    const openTickets = gateTickets.filter((t) => t.status !== "DONE");
    const chainGaps = gateTickets
      .map((t) => ({ id: t.id, missing: missingChainTransitions(t) }))
      .filter((x) => x.missing.length > 0);
    const gateJournalCount = (journal.entries || []).filter((e) => e.gateId === activeGate && e.kind !== "hitl-approval" && e.kind !== "hitl-request").length;

    console.log(`\nNext Actions for ${activeGate}:`);
    if (activeGate === "G-1" && !gates.find((x) => x.id === "G-1")?.initApprovedAt) {
      console.log("  - HITL #0: Get user approval to initialize ledger, then run `cto-flow.mjs approve-hitl G-1 --kind init`.");
    }
    if (gateJournalCount === 0) {
      console.log(`  - Record Glass-Box reasoning entry: \`cto-flow.mjs record-step --gate ${activeGate} --title "..." --skill "skills/.../SKILL.md" --summary "..."\`.`);
    }
    if (openTickets.length > 0) {
      console.log(`  - Complete ${openTickets.length} open ticket(s): ${openTickets.map((t) => `${t.id}(${t.status})`).join(", ")}.`);
    }
    for (const gap of chainGaps) {
      console.log(`  - Missing requiredChain handoffs on ${gap.id}: ${gap.missing.join(", ")}.`);
    }
    console.log(`  - Run gate verification: \`cto-flow.mjs gate ${activeGate}\`.`);
  }
  process.exit(0);
}

if (cmd === "record-step") {
  const gateId = typeof flags.gate === "string" ? flags.gate.toUpperCase() : "";
  const title = typeof flags.title === "string" ? flags.title.trim() : "";
  const skillPath = typeof flags.skill === "string" ? flags.skill.trim() : "";
  const summary = typeof flags.summary === "string" ? flags.summary.trim() : "";
  if (!VALID_GATES.includes(gateId) || !title || !skillPath || summary.length < 10) {
    console.error("Usage: cto-flow.mjs record-step --gate <G-1..G-5> --title \"...\" --skill \"skills/.../SKILL.md\" --summary \"... (>=10 chars)\" [--command \"...\"] [--context \"...\"] [--findings '<json-array>'] [--decisions '<json-array>'] [--tickets \"T-001,T-002\"] [--mermaid \"...\"]");
    process.exit(1);
  }
  if (skillPath.includes("..") || !/^(?:skills|contracts|agents)\/[A-Za-z0-9._/-]+\.md(?:#L\d+(?:-L?\d+)?)?$/i.test(skillPath)) {
    console.error(`Invalid --skill path "${skillPath}". Expected skills/.../*.md[#L1-L20], contracts/.../*.md, or agents/.../*.md`);
    process.exit(1);
  }
  const parseArrayFlag = (name, val) => {
    if (val === undefined) return [];
    let parsed;
    try {
      parsed = JSON.parse(String(val));
    } catch (err) {
      console.error(`Invalid JSON for --${name}: ${err.message}`);
      process.exit(1);
    }
    if (!Array.isArray(parsed)) {
      console.error(`--${name} must be a JSON array`);
      process.exit(1);
    }
    if (parsed.some((item) => item === null || (typeof item !== "object" && typeof item !== "string"))) {
      console.error(`--${name} elements must be non-null objects or strings`);
      process.exit(1);
    }
    return parsed;
  };
  const findings = parseArrayFlag("findings", flags.findings);
  const decisions = parseArrayFlag("decisions", flags.decisions);

  const journal = loadJson(journalPath, {
    project: path.basename(repoRoot),
    updatedAt: new Date().toISOString(),
    entries: [],
  });
  if (!Array.isArray(journal.entries)) journal.entries = [];

  const blocksFromFile = (() => {
    if (typeof flags["blocks-file"] !== "string" || !flags["blocks-file"].trim()) return undefined;
    const p = path.resolve(repoRoot, flags["blocks-file"].trim());
    const parsed = loadJson(p, null);
    if (!Array.isArray(parsed)) {
      console.error(`--blocks-file must point to a JSON array: ${flags["blocks-file"]}`);
      process.exit(1);
    }
    return parsed;
  })();
  const ruFromFile = (() => {
    if (typeof flags["ru-file"] !== "string" || !flags["ru-file"].trim()) return undefined;
    const p = path.resolve(repoRoot, flags["ru-file"].trim());
    const parsed = loadJson(p, null);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      console.error(`--ru-file must point to a JSON object: ${flags["ru-file"]}`);
      process.exit(1);
    }
    return parsed;
  })();

  const entry = {
    id: nextJournalId(journal.entries),
    kind: typeof flags.kind === "string" && ["reasoning-step", "subagent-run"].includes(flags.kind.trim()) ? flags.kind.trim() : "reasoning-step",
    gateId,
    actor: typeof flags.actor === "string" && flags.actor.trim() ? flags.actor.trim() : "orchestrator",
    timestamp: new Date().toISOString(),
    title,
    skillPath,
    command: typeof flags.command === "string" ? flags.command.trim() : "",
    summary,
    contextBrief: typeof flags.context === "string" ? flags.context.trim() : "",
    findings,
    decisions,
    ...(blocksFromFile ? { blocks: blocksFromFile } : {}),
    ...(ruFromFile ? { ru: ruFromFile } : {}),
    ticketIds: typeof flags.tickets === "string"
      ? flags.tickets.split(",").map((s) => s.trim()).filter(Boolean)
      : [],
    artifacts: typeof flags.artifacts === "string"
      ? flags.artifacts.split(",").map((s) => s.trim()).filter(Boolean)
      : [],
    mermaid: typeof flags.mermaid === "string" ? flags.mermaid.trim() : "",
    mermaidCaption: typeof flags["mermaid-caption"] === "string" ? flags["mermaid-caption"].trim() : "",
    fileTree: parseArrayFlag("file-tree", flags["file-tree"]),
    diagramBreakdown: (() => {
      if (flags["diagram-breakdown"] === undefined) return undefined;
      try {
        const parsed = JSON.parse(String(flags["diagram-breakdown"]));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          console.error("--diagram-breakdown must be a JSON object { howItWorks?, pros?: [], cons?: [] }");
          process.exit(1);
        }
        return parsed;
      } catch (err) {
        console.error(`Invalid JSON for --diagram-breakdown: ${err.message}`);
        process.exit(1);
      }
    })(),
    ru: (() => {
      if (flags.ru === undefined) return undefined;
      try {
        const parsed = JSON.parse(String(flags.ru));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          console.error("--ru must be a JSON object");
          process.exit(1);
        }
        return parsed;
      } catch (err) {
        console.error(`Invalid JSON for --ru: ${err.message}`);
        process.exit(1);
      }
    })(),
  };
  journal.entries.push(entry);
  syncJournal(repoRoot, journal);
  console.log(`Recorded journal entry ${entry.id} [${gateId}] (${skillPath}).`);
  process.exit(0);
}

if (cmd === "handoff") {
  const ticketId = positional[1];
  const from = typeof flags.from === "string" ? flags.from.trim() : "";
  const to = typeof flags.to === "string" ? flags.to.trim() : "";
  const status = typeof flags.status === "string" ? flags.status.trim().toUpperCase() : "DONE";
  const evidence = typeof flags.evidence === "string" ? flags.evidence.trim() : "";
  if (!ticketId || !from || !to || !evidence) {
    console.error("Usage: cto-flow.mjs handoff <TICKET_ID> --from <role> --to <role> --status <DONE|ANSWERED|APPROVED|VERIFIED|PASSED|OK|CONFIRMED> --evidence \"<proof>\"");
    process.exit(1);
  }
  if (!ALLOWED_HANDOFF_STATUSES.has(status)) {
    console.error(`Invalid handoff status "${status}". Allowed: ${[...ALLOWED_HANDOFF_STATUSES].join(", ")}`);
    process.exit(1);
  }
  const ledger = loadJson(ledgerPath, null);
  if (!ledger) {
    console.error(`Missing ${ledgerPath}`);
    process.exit(1);
  }
  const ticket = (ledger.tickets || []).find((t) => t.id === ticketId);
  if (!ticket) {
    console.error(`Ticket not found: ${ticketId}`);
    process.exit(1);
  }
  if (!Array.isArray(ticket.handoffs)) ticket.handoffs = [];
  if (Array.isArray(ticket.requiredChain) && ticket.requiredChain.length >= 2) {
    const matchIdx = [];
    for (let i = 0; i < ticket.requiredChain.length - 1; i += 1) {
      if (
        ticket.requiredChain[i].trim().toLowerCase() === from.toLowerCase() &&
        ticket.requiredChain[i + 1].trim().toLowerCase() === to.toLowerCase()
      ) {
        matchIdx.push(i);
      }
    }
    if (matchIdx.length === 0) {
      console.error(`Handoff ${from} -> ${to} is not in ${ticketId}.requiredChain (${ticket.requiredChain.join(" -> ")})`);
      process.exit(1);
    }
    // Enforce sequential ordering: find an index whose prior transitions 0..idx-1 are already completed
    const validOrder = matchIdx.some((idx) => {
      for (let p = 0; p < idx; p += 1) {
        if (!isCompletedTransition(ticket.handoffs, ticket.requiredChain[p], ticket.requiredChain[p + 1])) {
          return false;
        }
      }
      return true;
    });
    if (!validOrder) {
      const needed = missingChainTransitions(ticket)[0];
      console.error(`Out-of-order handoff on ${ticketId}: complete "${needed}" before "${from} -> ${to}"`);
      process.exit(1);
    }
  }
  ticket.handoffs.push({
    from,
    to,
    status,
    evidence,
    at: new Date().toISOString(),
  });
  ledger.updatedAt = new Date().toISOString();
  writeJsonAtomic(ledgerPath, ledger);
  const code = runSubscript("sync-ledger.mjs", ["--repo", repoRoot]);
  if (code !== 0) process.exit(code);
  const rem = missingChainTransitions(ticket);
  console.log(`Recorded handoff ${ticketId}: ${from} -> ${to} [${status}]. Remaining chain steps: ${rem.length ? rem.join(", ") : "NONE (chain complete)"}.`);
  process.exit(0);
}

const hitlStatePath = path.join(repoRoot, ".cto-memory/reports/hitl-state.json");
const HITL_MIN_GAP_MS = 5000;
const VALID_HITL_KINDS = new Set([
  "init", "intake", "tech-design", "test-plan", "gate",
  "escalation", "amendment", "risk-signoff", "verification-waiver", "waive-gate",
]);

function hitlOwnerFor(gateId, kind) {
  return gateId === "G-2" && kind === "intake" ? "product-owner" : "human-cto";
}

function isValidHitlPair(gateId, kind) {
  if (!VALID_HITL_KINDS.has(kind)) return false;
  if (kind === "init") return gateId === "G-1";
  if (kind === "intake" || kind === "tech-design" || kind === "test-plan") return gateId === "G-2";
  if (kind === "escalation") return gateId === "G-3";
  if (kind === "amendment") return gateId === "G-3" || gateId === "G-4";
  if (kind === "risk-signoff" || kind === "verification-waiver") return gateId === "G-4";
  if (kind === "waive-gate") return ["G-2", "G-4", "G-5"].includes(gateId);
  return HITL_GATES.includes(gateId);
}

function hitlFieldPrefix(kind) {
  if (kind === "init") return "init";
  if (kind === "intake") return "intake";
  if (kind === "tech-design") return "techDesign";
  if (kind === "test-plan") return "testPlan";
  if (kind === "verification-waiver") return "waiver";
  if (kind === "risk-signoff") return "riskSignoff";
  if (kind === "waive-gate") return "gateWaiver";
  if (kind === "amendment") return "amendment";
  if (kind === "escalation") return "escalation";
  return "hitl";
}

if (cmd === "request-hitl") {
  const gateId = String(positional[1] || "").toUpperCase();
  const kind = typeof flags.kind === "string" ? flags.kind.toLowerCase() : "gate";
  const summary = typeof flags.summary === "string" ? flags.summary.trim() : "";
  let contextBrief = typeof flags["context-brief"] === "string" ? flags["context-brief"].trim() : "";
  const contextBriefRu = typeof flags["context-brief-ru"] === "string" ? flags["context-brief-ru"].trim() : "";
  if (!isValidHitlPair(gateId, kind) || summary.length < 10) {
    console.error("Usage: cto-flow.mjs request-hitl <G-1..G-5> [--kind init|intake|tech-design|gate|escalation|amendment|risk-signoff|verification-waiver|waive-gate] --summary \"<>=10 chars>\" [--context-brief \"<>=80 chars>\"] [--brief-file <path>] [--repo <path>]");
    process.exit(1);
  }

  const ledger = loadJson(ledgerPath, null);
  const state = loadJson(hitlStatePath, { checkpoints: {} });
  if (!state.checkpoints || typeof state.checkpoints !== "object") state.checkpoints = {};
  const key = `${gateId}:${kind}`;
  const prevCp = state.checkpoints[key] || null;

  let intakeMeta = null;
  let intakeBriefObj = null;
  if (gateId === "G-2" && kind === "intake") {
    const briefRel = typeof flags["brief-file"] === "string" ? flags["brief-file"].trim() : ".cto-memory/reports/intake-brief.json";
    const briefAbs = path.isAbsolute(briefRel) ? briefRel : path.join(repoRoot, briefRel);
    const expectedRound = prevCp?.status === "NEEDS_CLARIFICATION" ? Number(prevCp.activeRound || 1) + 1 : 1;
    const briefCheck = loadAndValidateIntakeBrief(briefAbs, { ledger, expectedRound });
    if (!briefCheck.ok) {
      console.error(`Error: request-hitl G-2 --kind intake requires a valid PM/Architect-authored ${briefRel}:`);
      for (const e of briefCheck.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    if (!contextBrief) contextBrief = briefCheck.contextBrief;
    intakeBriefObj = briefCheck.brief || loadJson(briefAbs, null);
    intakeMeta = {
      briefPath: path.relative(repoRoot, briefAbs).replace(/\\/g, "/"),
      briefHash: briefCheck.hash,
      round: briefCheck.round,
      authoredBy: briefCheck.authoredBy,
      intakeTicketId: briefCheck.intakeTicketId,
      questionIds: briefCheck.questionIds,
      assumptionIds: briefCheck.assumptionIds,
    };
  }
  let techBriefObj = null;
  if (gateId === "G-2" && kind === "tech-design") {
    const briefRel = typeof flags["brief-file"] === "string" ? flags["brief-file"].trim() : ".cto-memory/reports/tech-decision-brief.json";
    const briefAbs = path.isAbsolute(briefRel) ? briefRel : path.join(repoRoot, briefRel);
    const briefCheck = loadAndValidateTechDecisionBrief(briefAbs, { ledger });
    if (!briefCheck.ok) {
      console.error(`Error: request-hitl G-2 --kind tech-design requires a valid ${briefRel}:`);
      for (const e of briefCheck.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    if (!contextBrief) contextBrief = briefCheck.contextBrief;
    techBriefObj = briefCheck.brief;
    intakeMeta = {
      isTechDesign: true,
      briefPath: path.relative(repoRoot, briefAbs).replace(/\\/g, "/"),
      briefHash: briefCheck.hash,
      round: briefCheck.round,
      authoredBy: briefCheck.authoredBy,
      intakeTicketId: briefCheck.archTicketId || null,
      recommendedOptionId: briefCheck.recommendedOptionId,
      recommendedTargetOptionId: briefCheck.recommendedTargetOptionId || null,
      targetTopologyTicketId: briefCheck.targetTopologyTicketId,
      targetScaleUpBacklogEpicId: briefCheck.targetScaleUpBacklogEpicId || null,
      questionIds: briefCheck.recommendedTargetOptionId ? ["D1", "D2", "D3", "D4", "D5"] : ["D1", "D2", "D3", "D4"],
      assumptionIds: [],
    };
  }

  let testPlanObj = null;
  if (gateId === "G-2" && kind === "test-plan") {
    const briefRel = typeof flags["brief-file"] === "string" ? flags["brief-file"].trim() : ".cto-memory/reports/verification-plan.json";
    const briefAbs = path.isAbsolute(briefRel) ? briefRel : path.join(repoRoot, briefRel);
    const parsed = loadJson(briefAbs, null);
    const check = validateVerificationPlan(parsed);
    if (!check.ok) {
      console.error(`Error: request-hitl G-2 --kind test-plan requires a valid ${briefRel}:`);
      for (const e of check.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    testPlanObj = parsed;
    if (!contextBrief) {
      const gapCount = Array.isArray(parsed.existingTestGaps) ? parsed.existingTestGaps.length : 0;
      const harnessCount = Array.isArray(parsed.syntheticHarnessProposals) ? parsed.syntheticHarnessProposals.length : 0;
      contextBrief = `Test Strategy & Edge-Case Audit authored by ${parsed.authoredBy}: covers ${parsed.useCases.length} UC-* journey(s), ${gapCount} existing test gap(s), and ${harnessCount} synthetic E2E harness proposal(s) in ${briefRel}.`;
    }
  }

  const needsContextBrief =
    (gateId === "G-1" && kind === "init") ||
    (gateId === "G-2" && (kind === "intake" || kind === "tech-design" || kind === "test-plan")) ||
    (gateId === "G-3" && (kind === "escalation" || kind === "amendment")) ||
    (gateId === "G-4" && (kind === "verification-waiver" || kind === "risk-signoff" || kind === "amendment")) ||
    kind === "waive-gate";
  if (needsContextBrief && contextBrief.length < 80) {
    console.error(`Error: request-hitl ${gateId} --kind ${kind} requires --context-brief (>= 80 chars explaining repo audit/stack, gray areas, and trade-offs) so context-free questions cannot be sent to the user.`);
    process.exit(1);
  }
  const now = new Date().toISOString();
  const challengeId = `HITL-${gateId}-${kind.toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

  const priorRounds = Array.isArray(prevCp?.rounds) ? prevCp.rounds : [];
  const nextRoundNumber = intakeMeta ? intakeMeta.round : priorRounds.length + 1;
  const roundEntry = {
    round: nextRoundNumber,
    challengeId,
    requestedAt: now,
    summary,
    ...(intakeMeta ? {
      briefPath: intakeMeta.briefPath,
      briefHash: intakeMeta.briefHash,
      authoredBy: intakeMeta.authoredBy,
      intakeTicketId: intakeMeta.intakeTicketId,
      questionIds: intakeMeta.questionIds,
      assumptionIds: intakeMeta.assumptionIds,
    } : {}),
    respondedAt: null,
    userResponse: null,
    outcome: "AWAITING_USER",
  };

  state.checkpoints[key] = {
    gateId,
    kind,
    status: "AWAITING_USER",
    activeRound: nextRoundNumber,
    challengeId,
    requestedAt: now,
    summary,
    contextBrief,
    ...(intakeMeta ? {
      briefPath: intakeMeta.briefPath,
      briefHash: intakeMeta.briefHash,
      authoredBy: intakeMeta.authoredBy,
      intakeTicketId: intakeMeta.intakeTicketId,
      questionIds: intakeMeta.questionIds,
      assumptionIds: intakeMeta.assumptionIds,
    } : {}),
    approvedAt: null,
    userResponse: null,
    signedBy: null,
    rounds: [...priorRounds, roundEntry],
  };
  writeJsonAtomic(hitlStatePath, state);

  if (ledger && Array.isArray(ledger.gates)) {
    const gate = ledger.gates.find((g) => g.id === gateId);
    if (gate) {
      const pfx = hitlFieldPrefix(kind);
      gate[`${pfx}RequestedAt`] = now;
      gate[`${pfx}ChallengeId`] = challengeId;
      ledger.updatedAt = now;
      writeJsonAtomic(ledgerPath, ledger);
      const code = runSubscript("sync-ledger.mjs", ["--repo", repoRoot]);
      if (code !== 0) process.exit(code);
    }
  }

  const summaryRu = typeof flags["summary-ru"] === "string" ? flags["summary-ru"].trim() : "";
  const journal = loadJson(journalPath, { project: ledger?.project || path.basename(repoRoot), updatedAt: now, entries: [] });
  if (!Array.isArray(journal.entries)) journal.entries = [];
  const isTech = Boolean(intakeMeta?.isTechDesign && techBriefObj);
  const intakeArtifacts = intakeMeta ? [intakeMeta.briefPath] : [];
  const intakeNote = intakeMeta ? ` (Round ${intakeMeta.round}, authored by ${intakeMeta.authoredBy}, ${isTech ? `recommended: ${intakeMeta.recommendedOptionId}` : `questions: ${intakeMeta.questionIds.join(", ")}`})` : "";
  const intakeNoteRu = intakeMeta ? ` (Раунд ${intakeMeta.round}, автор: ${intakeMeta.authoredBy}, ${isTech ? `рекомендация: ${intakeMeta.recommendedOptionId}` : `вопросы: ${intakeMeta.questionIds.join(", ")}`})` : "";

  const buildTechBlocks = (lang) => {
    const isRu = lang === "ru";
    const blocks = [];
    if (contextBrief) {
      blocks.push({
        type: "callout",
        tone: "info",
        badge: isRu ? "КОНТЕКСТ АРХИТЕКТУРЫ" : "ARCHITECTURE CONTEXT",
        title: isRu ? "Контекст и обоснование перед выбором CTO" : "Grounded Architecture Context (Before CTO Decision)",
        body: isRu ? (contextBriefRu || `Архитектурный контекст (Раунд ${intakeMeta.round}): ${contextBrief}`) : contextBrief,
      });
    }
    if (Array.isArray(techBriefObj.revisionDelta) && techBriefObj.revisionDelta.length > 0) {
      blocks.push({
        type: "callout",
        tone: "pass",
        badge: isRu ? `РЕВИЗИЯ Р${intakeMeta.round}` : `REVISED R${intakeMeta.round}`,
        title: isRu ? "Учтённые замечания Human CTO" : "Incorporated Human CTO Feedback",
        items: techBriefObj.revisionDelta.map((d) => `${d.ctoFeedback} → ${d.architecturalChange}`),
      });
    }
    if (techBriefObj.diagrams && typeof techBriefObj.diagrams === "object") {
      const labels = [
        ["asIs", "As-Is Architecture (Current Baseline)", "Архитектура As-Is (текущее состояние)"],
        ["proposedSprint", "Proposed Sprint Architecture (Now)", "Предлагаемая архитектура спринта (Now)"],
        ["targetScaleUp", "Target Scale-Up Architecture (Long-Term)", "Целевая архитектура масштабирования (Target)"],
      ];
      for (const [dk, enTitle, ruTitle] of labels) {
        const dg = techBriefObj.diagrams[dk];
        if (dg?.code && dg?.caption) {
          blocks.push({
            type: "mermaid",
            title: isRu ? ruTitle : enTitle,
            code: dg.code,
            caption: isRu ? `Пояснение (${ruTitle}): ${dg.caption}` : dg.caption,
          });
        }
      }
    }
    if (Array.isArray(techBriefObj.architectureOptions) && techBriefObj.architectureOptions.length > 0) {
      blocks.push({
        type: "table",
        title: isRu ? "D1 · Варианты архитектуры спринта и компромиссы" : "D1 · Sprint Architectural Options & Trade-offs",
        columns: isRu ? ["Вариант", "Плюсы", "Минусы", "Рекомендация"] : ["Option", "Pros", "Cons", "Recommended"],
        rows: techBriefObj.architectureOptions.map((o) => [
          `${o.id}: ${o.name}`,
          (o.pros || []).join("; "),
          (o.cons || []).join("; "),
          o.id === techBriefObj.recommendedOptionId ? (isRu ? "РЕКОМЕНДУЕТСЯ" : "RECOMMENDED") : "-",
        ]),
      });
    }
    if (Array.isArray(techBriefObj.targetScaleUpOptions) && techBriefObj.targetScaleUpOptions.length > 0) {
      const epicTag = techBriefObj.targetScaleUpBacklogEpicId ? ` (${techBriefObj.targetScaleUpBacklogEpicId})` : "";
      blocks.push({
        type: "table",
        title: isRu
          ? `D5 · Варианты целевой Scale-Up архитектуры — 3 уровня переделки${epicTag}`
          : `D5 · Target Scale-Up Architecture Options — 3 Horizons${epicTag}`,
        columns: isRu
          ? ["Горизонт", "Стек и библиотеки", "Снимаемые правила репо", "Плюсы / Минусы", "Рекомендация"]
          : ["Horizon", "Stack & Libraries", "Relaxed Repo Constraints", "Pros / Cons", "Recommended"],
        rows: techBriefObj.targetScaleUpOptions.map((o) => [
          `${o.id} [${o.tier}]: ${o.name}`,
          (o.stackAndLibraries || []).join(", "),
          (o.relaxedRepoConstraints || []).length ? o.relaxedRepoConstraints.join("; ") : (isRu ? "Нет (в рамках правил репо)" : "None (within current repo rules)"),
          `+ ${(o.pros || []).join("; ")} | - ${(o.cons || []).join("; ")}`,
          o.id === techBriefObj.recommendedTargetOptionId ? (isRu ? "РЕКОМЕНДУЕТСЯ" : "RECOMMENDED") : "-",
        ]),
      });
    }
    if (Array.isArray(techBriefObj.entryPointsAndTrustBoundaries) && techBriefObj.entryPointsAndTrustBoundaries.length > 0) {
      blocks.push({
        type: "table",
        title: isRu ? "Точки входа, границы доверия и слабые места" : "Client Entry Points, Trust Boundaries & Weak Spots",
        columns: isRu ? ["Точка входа", "Граница доверия", "Слабое место", "Защита сейчас"] : ["Entry Point", "Trust Boundary", "Weak Spot", "Mitigation Now"],
        rows: techBriefObj.entryPointsAndTrustBoundaries.map((ep) => [ep.entryPoint, ep.trustBoundary, ep.weakSpot, ep.mitigationNow]),
      });
    }
    if (Array.isArray(techBriefObj.spofsAndScaleSeams) && techBriefObj.spofsAndScaleSeams.length > 0) {
      blocks.push({
        type: "table",
        title: isRu ? "SPOF, узкие места и швы масштабирования (Scale-Up Seams)" : "SPOFs, Bottlenecks & Scale-Up Seams",
        columns: isRu ? ["Компонент (Now)", "SPOF / Лимит", "Порт / Шов", "Целевое масштабирование", "Триггер"] : ["Component (Now)", "Known SPOF / Limit", "Port / Seam", "Target Scale-Up", "Migration Trigger"],
        rows: techBriefObj.spofsAndScaleSeams.map((s) => [s.componentNow, s.knownSpofOrBottleneck, s.portOrSeam, s.targetScaleUp, s.migrationTrigger]),
      });
    }
    if (Array.isArray(techBriefObj.reusedRepoCapabilities) && techBriefObj.reusedRepoCapabilities.length > 0) {
      blocks.push({
        type: "table",
        title: isRu ? "Переиспользование существующих сервисов и прокси репозитория" : "Existing Repo Capabilities Disposition (Reuse vs Defer)",
        columns: isRu ? ["Компонент", "Путь", "Решение", "Обоснование"] : ["Capability", "Source Path", "Disposition", "Rationale"],
        rows: techBriefObj.reusedRepoCapabilities.map((c) => [c.capability, c.sourcePath, c.disposition, c.rationale]),
      });
    }
    if (Array.isArray(techBriefObj.adrDrafts) && techBriefObj.adrDrafts.length > 0) {
      blocks.push({
        type: "decisions",
        title: isRu ? "Черновики ADR на утверждение Human CTO" : "Proposed ADR Drafts (Pending Human CTO Decision)",
        items: techBriefObj.adrDrafts.map((a) => ({
          decision: `${a.id}: ${a.title} (${a.recommendedOption || "Proposed"})`,
          rationale: isRu ? `Обоснование: ${a.rationale} | Обратимость: ${a.reversibility}` : `${a.rationale} | Reversibility: ${a.reversibility}`,
        })),
      });
    }
    blocks.push({
      type: "decisions",
      title: isRu ? "Решение и обоснование" : "Decision & Rationale",
      items: [{
        decision: isRu ? `Пауза на этапе ${gateId} (${kind})` : `Pause at ${gateId} (${kind})`,
        rationale: isRu
          ? `Ожидание коллегиального решения Human CTO (${challengeId})${intakeNoteRu}.`
          : `Awaiting explicit Human CTO decision (${challengeId})${intakeNote}.`,
      }],
    });
    return blocks;
  };

  const enBlocks = isTech ? buildTechBlocks("en") : [
    ...(contextBrief ? [{ type: "callout", tone: "info", badge: "CONTEXT", title: "Pre-HITL Context Brief", body: contextBrief }] : []),
    { type: "decisions", title: "Decision & Rationale", items: [{ decision: `Pause at ${gateId} (${kind})`, rationale: `Awaiting explicit ${hitlOwnerFor(gateId, kind)} sign-off (${challengeId})${intakeNote}.` }] },
  ];
  const ruBlocks = isTech ? buildTechBlocks("ru") : [
    ...(contextBrief ? [{ type: "callout", tone: "info", badge: "КОНТЕКСТ", title: "Контекст перед вопросами / решением", body: contextBriefRu || `Контекст этапа ${gateId} (${kind}): ${contextBrief}` }] : []),
    { type: "decisions", title: "Решение и обоснование", items: [{ decision: `Пауза на этапе ${gateId} (${kind})`, rationale: `Ожидание явного подтверждения от ${hitlOwnerFor(gateId, kind)} (${challengeId})${intakeNoteRu}.` }] },
  ];

  const linkedTickets = [
    ...(intakeMeta?.intakeTicketId ? [intakeMeta.intakeTicketId] : []),
    ...(intakeMeta?.targetTopologyTicketId ? [intakeMeta.targetTopologyTicketId] : []),
    ...(intakeMeta?.targetScaleUpBacklogEpicId ? [intakeMeta.targetScaleUpBacklogEpicId] : []),
  ];

  // Auto-generate interactive Bootstrap 5 HITL questionnaire (dual Chat-or-Form channel)
  let questionnaireOut = null;
  try {
    const imagesList = typeof flags.images === "string"
      ? flags.images.split(",").map((s) => s.trim()).filter(Boolean)
      : [];
    questionnaireOut = generateHitlQuestionnaire({
      repoRoot,
      kitRoot: path.resolve(SCRIPT_DIR, ".."),
      checkpoint: state.checkpoints[key],
      intakeBrief: intakeBriefObj,
      techBrief: techBriefObj,
      testPlan: testPlanObj,
      ledger,
      summary,
      summaryRu,
      contextBrief,
      contextBriefRu,
      owner: hitlOwnerFor(gateId, kind),
      images: imagesList,
      artifacts: [".cto-memory/reports/hitl-state.json", ...intakeArtifacts, ".cto-memory/reports/cto-journal.html"],
      ticketIds: linkedTickets,
    });
    state.checkpoints[key].questionnairePath = questionnaireOut.htmlRel;
    writeJsonAtomic(hitlStatePath, state);
  } catch (err) {
    console.error(`Warning: failed to generate interactive HITL questionnaire: ${err.message}`);
  }

  const questionnaireArtifacts = questionnaireOut ? [questionnaireOut.htmlRel] : [];

  journal.entries.push({
    id: nextJournalId(journal.entries),
    kind: "hitl-request",
    gateId,
    actor: isTech ? "architect" : (intakeMeta ? "product-manager" : "orchestrator"),
    timestamp: now,
    title: isTech
      ? `Architecture Presentation & CTO Decision Card (${gateId} · R${intakeMeta.round} · ${challengeId})`
      : `HITL Pause Requested (${gateId} · ${kind}${intakeMeta ? ` · R${intakeMeta.round}` : ""} · ${challengeId})`,
    skillPath: isTech ? "skills/systems-architect/SKILL.md" : (intakeMeta ? "skills/spec-intake/SKILL.md" : "contracts/governance-matrix.md"),
    command: `node .cto-kit/scripts/cto-flow.mjs request-hitl ${gateId} --kind ${kind}${intakeMeta ? ` --brief-file ${intakeMeta.briefPath}` : ""}`,
    summary: `[${challengeId}] ${summary}${intakeNote}`,
    contextBrief,
    blocks: enBlocks,
    findings: [],
    decisions: [{ decision: `Pause at ${gateId} (${kind})`, rationale: `Awaiting explicit ${hitlOwnerFor(gateId, kind)} sign-off (${challengeId})${intakeNote}.` }],
    ticketIds: linkedTickets,
    artifacts: [".cto-memory/reports/hitl-state.json", ...intakeArtifacts, ...questionnaireArtifacts, ".cto-memory/reports/cto-journal.html"],
    mermaid: "",
    ru: {
      title: isTech
        ? `Презентация архитектуры и карточка решений CTO (${gateId} · Р${intakeMeta.round} · ${challengeId})`
        : `Запрошена остановка HITL (${gateId} · ${kind}${intakeMeta ? ` · Р${intakeMeta.round}` : ""} · ${challengeId})`,
      summary: summaryRu ? `[${challengeId}] ${summaryRu}${intakeNoteRu}` : `[${challengeId}] Запрошено решение ${hitlOwnerFor(gateId, kind)} на этапе ${gateId} (${kind}): ${summary}${intakeNoteRu}`,
      blocks: ruBlocks,
      decisions: [{ decision: `Пауза на этапе ${gateId} (${kind})`, rationale: `Ожидание явного подтверждения от ${hitlOwnerFor(gateId, kind)} (${challengeId})${intakeNoteRu}.` }],
    },
  });
  syncJournal(repoRoot, journal);
  console.log(`STOP — HITL requested (${gateId} · ${kind}${intakeMeta ? ` · R${intakeMeta.round}` : ""} · ${challengeId}) at ${now}.`);
  if (questionnaireOut) {
    console.log(`Interactive Bootstrap HITL Questionnaire: ${questionnaireOut.htmlAbs}`);
    console.log(`Active Questionnaire Link: ${questionnaireOut.activeAbs}`);
  }
  console.log(`After the user responds (via chat OR interactive form), run:\n  Chat: node .cto-kit/scripts/cto-flow.mjs approve-hitl ${gateId} --kind ${kind} --challenge ${challengeId} --user-response "<verbatim user reply>"\n  Form: node .cto-kit/scripts/cto-flow.mjs approve-hitl ${gateId} --kind ${kind} --challenge ${challengeId} --from-form`);
  process.exit(0);
}

if (cmd === "approve-hitl") {
  const gateId = String(positional[1] || "").toUpperCase();
  const kind = typeof flags.kind === "string" ? flags.kind.toLowerCase() : "gate";
  const challenge = typeof flags.challenge === "string" ? flags.challenge.trim() : "";
  const fromFormFlag = flags["from-form"] === true;
  const responseFileFlag = typeof flags["response-file"] === "string" ? flags["response-file"].trim() : "";
  let userResponse = typeof flags["user-response"] === "string" ? flags["user-response"].trim() : "";
  let outcome = typeof flags.outcome === "string" ? flags.outcome.toLowerCase().trim() : "";
  if (!isValidHitlPair(gateId, kind)) {
    console.error("Usage: cto-flow.mjs approve-hitl <G-1|G-2|G-5> [--kind init|intake|tech-design|gate|...] --challenge <ID> (--user-response \"<verbatim user reply>\" | --from-form | --response-file <path>) [--outcome approved|needs-clarification|revise] [--human-only] [--repo <path>]");
    process.exit(1);
  }
  const ledger = loadJson(ledgerPath, null);
  const gate = ledger && Array.isArray(ledger.gates) ? ledger.gates.find((g) => g.id === gateId) : null;
  if (kind !== "init" && (!ledger || !gate)) {
    console.error(`Error: missing ${ledgerPath} or gate ${gateId}`);
    process.exit(1);
  }
  const state = loadJson(hitlStatePath, null);
  const key = `${gateId}:${kind}`;
  const cp = state?.checkpoints?.[key];
  if (!cp || !cp.requestedAt || Number.isNaN(Date.parse(cp.requestedAt)) || !cp.challengeId) {
    console.error(`Error: cannot approve ${gateId} (${kind}) without a prior 'cto-flow.mjs request-hitl ${gateId} --kind ${kind} --summary "..."' recorded in .cto-memory/reports/hitl-state.json.`);
    process.exit(1);
  }
  if (cp.approvedAt) {
    console.error(`Error: HITL checkpoint ${key} (${cp.challengeId}) is already approved at ${cp.approvedAt}. Run a new request-hitl to re-open.`);
    process.exit(1);
  }
  if (!challenge || challenge !== cp.challengeId) {
    console.error(`Error: --challenge must match the active request-hitl challengeId (${cp.challengeId}).`);
    process.exit(1);
  }

  let formResult = null;
  if (fromFormFlag || responseFileFlag) {
    formResult = resolveAndParseFormResponse({
      repoRoot,
      challengeId: cp.challengeId,
      responseFileFlag,
      fromFormFlag,
    });
    if (!formResult.ok) {
      console.error(`Error: ${formResult.error}`);
      process.exit(1);
    }
    if (!userResponse) userResponse = formResult.userResponse;
    if (!outcome) outcome = formResult.outcome || "approved";
  }
  if (!outcome) outcome = "approved";

  const isAllowedOutcome =
    outcome === "approved" ||
    (outcome === "needs-clarification" && gateId === "G-2" && kind === "intake") ||
    (outcome === "revise" && gateId === "G-2" && kind === "tech-design");
  if (!isAllowedOutcome) {
    console.error("Error: --outcome must be 'approved' (or 'needs-clarification' for G-2 --kind intake, or 'revise' for G-2 --kind tech-design).");
    process.exit(1);
  }
  if (userResponse.length < 2 || /^(?:tbd|n\/a|none|pending)$/i.test(userResponse)) {
    console.error("Error: --user-response (or --from-form / --response-file) is required (>= 2 chars, verbatim user reply, no placeholders).");
    process.exit(1);
  }

  const requireHumanCli =
    flags["human-only"] === true ||
    process.env.CTO_HITL_HUMAN_ONLY === "1" ||
    String(ledger?.projectProfile?.hitlSignoff || "").toLowerCase() === "human-cli";
  const isTty = Boolean(process.stdin.isTTY);
  if (requireHumanCli && !isTty) {
    console.error(`Error: hitlSignoff="human-cli" requires an interactive human terminal (stdin.isTTY=true). Agents cannot self-approve this checkpoint; ask the user to run approve-hitl directly in their terminal.`);
    process.exit(1);
  }

  const nowMs = Date.now();
  const reqMs = Date.parse(cp.requestedAt);
  if (nowMs - reqMs < HITL_MIN_GAP_MS) {
    console.error(`Error: HITL cooldown violated (${nowMs - reqMs}ms < ${HITL_MIN_GAP_MS}ms since request-hitl). Pause and wait for the user's actual reply before calling approve-hitl.`);
    process.exit(1);
  }

  const now = new Date(nowMs).toISOString();
  const isChatProfile = String(ledger?.projectProfile?.hitlSignoff || "").toLowerCase() === "chat" && !requireHumanCli;
  const signedBy = formResult && !requireHumanCli
    ? "hitl-form"
    : (isChatProfile ? "chat-mediated" : (isTty ? "human-tty" : "chat-mediated"));

  const isRoundLoop = outcome === "needs-clarification" || outcome === "revise";
  const loopStatus = outcome === "revise" ? "NEEDS_REVISION" : "NEEDS_CLARIFICATION";
  const updatedRounds = Array.isArray(cp.rounds) ? cp.rounds.map((r) =>
    r.challengeId === cp.challengeId
      ? { ...r, respondedAt: now, userResponse, signedBy, ...(formResult ? { formResponsePath: formResult.responseRel } : {}), outcome: isRoundLoop ? loopStatus : "APPROVED" }
      : r,
  ) : [];

  state.checkpoints[key] = {
    ...cp,
    status: isRoundLoop ? loopStatus : "APPROVED",
    approvedAt: isRoundLoop ? null : now,
    userResponse,
    signedBy,
    ...(formResult ? { formResponsePath: formResult.responseRel, formAnswers: formResult.payload } : {}),
    rounds: updatedRounds,
  };
  writeJsonAtomic(hitlStatePath, state);

  if (ledger && gate && outcome === "approved") {
    const pfx = hitlFieldPrefix(kind);
    gate[`${pfx}RequestedAt`] = cp.requestedAt;
    gate[`${pfx}ApprovedAt`] = now;
    gate[`${pfx}UserResponse`] = userResponse;
    gate[`${pfx}ChallengeId`] = cp.challengeId;
    ledger.updatedAt = now;
    writeJsonAtomic(ledgerPath, ledger);
    const code = runSubscript("sync-ledger.mjs", ["--repo", repoRoot]);
    if (code !== 0) process.exit(code);
  }

  const journal = loadJson(journalPath, { project: ledger?.project || path.basename(repoRoot), updatedAt: now, entries: [] });
  if (!Array.isArray(journal.entries)) journal.entries = [];
  const isClarify = outcome === "needs-clarification" || outcome === "revise";
  journal.entries.push({
    id: nextJournalId(journal.entries),
    kind: "hitl-approval",
    gateId,
    actor: hitlOwnerFor(gateId, kind),
    timestamp: now,
    title: isClarify
      ? `HITL Clarification Round Recorded (${gateId} · ${kind} · R${cp.activeRound || 1} · ${cp.challengeId} · ${signedBy})`
      : `HITL Approval Recorded (${gateId} · ${kind} · ${cp.challengeId} · ${signedBy})`,
    skillPath: "contracts/governance-matrix.md",
    command: `node .cto-kit/scripts/cto-flow.mjs approve-hitl ${gateId} --kind ${kind} --challenge ${cp.challengeId}${isClarify ? " --outcome needs-clarification" : ""}`,
    summary: isClarify
      ? `[${cp.challengeId}] Round ${cp.activeRound || 1} response recorded (${signedBy}); follow-up clarification round required. Verbatim response: "${userResponse}"`
      : `[${cp.challengeId}] Stakeholder / Product Owner approved ${gateId} (${kind}) at ${now} (${signedBy}). Verbatim response: "${userResponse}"`,
    contextBrief: "",
    findings: [],
    decisions: [{ decision: isClarify ? `Continue ${gateId} (${kind}) to Round ${(cp.activeRound || 1) + 1}` : `Approve ${gateId} (${kind})`, rationale: `User response (${signedBy}, ${cp.challengeId}): "${userResponse}"` }],
    ticketIds: cp.intakeTicketId ? [cp.intakeTicketId] : [],
    artifacts: [
      ".cto-memory/reports/hitl-state.json",
      ...(formResult ? [formResult.responseRel] : []),
      ".cto-memory/reports/ledger-viewer.html",
      ".cto-memory/reports/ledger.json",
    ],
    mermaid: "",
    ru: {
      title: isClarify
        ? `Зафиксирован раунд уточнений HITL (${gateId} · ${kind} · Р${cp.activeRound || 1} · ${cp.challengeId} · ${signedBy})`
        : `Зафиксировано одобрение HITL (${gateId} · ${kind} · ${cp.challengeId} · ${signedBy})`,
      summary: isClarify
        ? `[${cp.challengeId}] Ответы Раунда ${cp.activeRound || 1} зафиксированы (${signedBy}); требуется следующий раунд уточнений. Дословный ответ: «${userResponse}»`
        : `[${cp.challengeId}] Владелец продукта одобрил этап ${gateId} (${kind}) в ${now} (${signedBy}). Дословный ответ: «${userResponse}»`,
      decisions: [{ decision: isClarify ? `Перейти к Раунду ${(cp.activeRound || 1) + 1} интейка ${gateId}` : `Одобрить ${gateId} (${kind})`, rationale: `Ответ пользователя (${signedBy}, ${cp.challengeId}): «${userResponse}»` }],
    },
  });
  syncJournal(repoRoot, journal);
  console.log(isClarify
    ? `Recorded clarification round (${kind} · R${cp.activeRound || 1}) for ${gateId} (${cp.challengeId}) at ${now} (${signedBy}). Dispatch product-manager for Round ${(cp.activeRound || 1) + 1}.`
    : `Approved HITL (${kind}) for ${gateId} (${cp.challengeId}) at ${now} (${signedBy}).`);
  process.exit(0);
}

if (cmd === "verify") {
  const verifyCmd = typeof flags.cmd === "string" ? flags.cmd.trim() : "";
  if (!verifyCmd) {
    console.error("Usage: cto-flow.mjs verify --cmd \"<test/build command>\" [--repo <path>]");
    process.exit(1);
  }
  const headSha = execFileSync("git", ["-C", repoRoot, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const treeSha = execFileSync("git", ["-C", repoRoot, "rev-parse", "HEAD^{tree}"], { encoding: "utf8" }).trim();
  const dirtyProd = execFileSync("git", ["-C", repoRoot, "status", "--porcelain", "--", ".", ":!.cto-memory"], { encoding: "utf8" }).trim();
  const cleanTree = dirtyProd.length === 0;
  let exitCode = 0;
  try {
    execFileSync(process.env.SHELL || "/bin/sh", ["-c", verifyCmd], { cwd: repoRoot, stdio: "inherit" });
  } catch (err) {
    exitCode = err.status ?? 1;
  }
  const receiptsPath = path.join(repoRoot, ".cto-memory/reports/verification-receipts.json");
  const receipts = loadJson(receiptsPath, { receipts: [] });
  if (!Array.isArray(receipts.receipts)) receipts.receipts = [];
  receipts.receipts.push({ headSha, treeSha, cleanTree, command: verifyCmd, exitCode, ranAt: new Date().toISOString() });
  writeJsonAtomic(receiptsPath, receipts);
  console.log(`Recorded verification receipt for HEAD ${headSha.slice(0, 7)} (cleanTree=${cleanTree}): exitCode=${exitCode}`);
  process.exit(exitCode);
}

if (cmd === "gate") {
  const gateId = String(positional[1] || "").toUpperCase();
  if (!VALID_GATES.includes(gateId)) {
    console.error("Usage: cto-flow.mjs gate <G-1..G-5> [--track A|B] [--repo <path>]");
    process.exit(1);
  }
  if (!fs.existsSync(ledgerPath)) {
    console.error(`Missing ${ledgerPath}`);
    process.exit(1);
  }
  syncJournal(repoRoot);
  const syncCode = runSubscript("sync-ledger.mjs", ["--repo", repoRoot]);
  if (syncCode !== 0) process.exit(syncCode);
  const gateArgs = [gateId, "--repo", repoRoot];
  if (flags.track) gateArgs.push("--track", String(flags.track));
  if (flags.base) gateArgs.push("--base", String(flags.base));
  if (flags["allow-detached"]) gateArgs.push("--allow-detached");
  const gateCode = runSubscript("check-gate.mjs", gateArgs);
  process.exit(gateCode);
}

// --- Human-as-CTO Steering & Multi-Cycle Adaptability Commands ---

if (cmd === "steer") {
  const gateId = String(flags.gate || "G-3").toUpperCase();
  const directive = typeof flags.directive === "string" ? flags.directive.trim() : "";
  const supersedes = typeof flags.supersedes === "string" ? flags.supersedes.trim() : "";
  if (!VALID_GATES.includes(gateId) || directive.length < 10) {
    console.error('Usage: cto-flow.mjs steer --gate <G-1..G-5> --directive "<>=10 chars>" [--supersedes "<ref>"] [--repo <path>]');
    process.exit(1);
  }
  const now = new Date().toISOString();
  const ledger = loadJson(ledgerPath, null);
  if (ledger) {
    if (!Array.isArray(ledger.ctoDirectives)) ledger.ctoDirectives = [];
    ledger.ctoDirectives.push({ gateId, directive, supersedes: supersedes || null, at: now, actor: "human-cto" });
    ledger.updatedAt = now;
    writeJsonAtomic(ledgerPath, ledger);
    runSubscript("sync-ledger.mjs", ["--repo", repoRoot]);
  }
  const journal = loadJson(journalPath, { project: ledger?.project || path.basename(repoRoot), updatedAt: now, entries: [] });
  if (!Array.isArray(journal.entries)) journal.entries = [];
  journal.entries.push({
    id: nextJournalId(journal.entries),
    kind: "reasoning-step",
    gateId,
    actor: "human-cto",
    timestamp: now,
    title: `Human CTO Steering Directive (${gateId}${supersedes ? ` · supersedes ${supersedes}` : ""})`,
    skillPath: "contracts/governance-matrix.md",
    command: `node .cto-kit/scripts/cto-flow.mjs steer --gate ${gateId}`,
    summary: directive,
    blocks: [{ type: "callout", tone: "info", badge: "CTO DIRECTIVE", title: "Human CTO Steering", body: directive }],
    ticketIds: [],
    artifacts: [".cto-memory/reports/ledger.json"],
    ru: {
      title: `Техническая директива Human CTO (${gateId}${supersedes ? ` · заменяет ${supersedes}` : ""})`,
      summary: `Директива CTO: ${directive}`,
      blocks: [{ type: "callout", tone: "info", badge: "ДИРЕКТИВА CTO", title: "Корректировка от Human CTO", body: `Директива CTO: ${directive}` }],
    },
  });
  syncJournal(repoRoot, journal);
  console.log(`Recorded Human CTO steering directive for ${gateId} at ${now}.`);
  process.exit(0);
}

if (cmd === "cycle") {
  const sub = String(positional[1] || "").toLowerCase();
  const cycleType = String(flags.type || "").toLowerCase();
  const title = typeof flags.title === "string" ? flags.title.trim() : "";
  const CYCLE_PROFILES = {
    feature: { track: "B", intakeMode: "product", requiredGates: ["G-2", "G-3", "G-4", "G-5"] },
    "tech-debt": { track: "T", intakeMode: "technical", requiredGates: ["G-2", "G-3", "G-4"] },
    hotfix: { track: "A", intakeMode: "none", requiredGates: ["G-3", "G-4"] },
  };
  if (sub !== "start" || !CYCLE_PROFILES[cycleType] || title.length < 5) {
    console.error('Usage: cto-flow.mjs cycle start --type <feature|tech-debt|hotfix> --title "<>=5 chars>" [--repo <path>]');
    process.exit(1);
  }
  const ledger = loadJson(ledgerPath, null);
  if (!ledger || !Array.isArray(ledger.gates)) {
    console.error("Error: initialize repo baseline (G-1) before starting a new delivery cycle.");
    process.exit(1);
  }
  const g1 = ledger.gates.find((g) => g.id === "G-1");
  if (!g1 || g1.status !== "PASSED") {
    console.error("Error: G-1 Repo Baseline must be PASSED before starting a new delivery cycle.");
    process.exit(1);
  }
  const now = new Date().toISOString();
  const profile = CYCLE_PROFILES[cycleType];
  if (!Array.isArray(ledger.cycles)) ledger.cycles = [];
  const prevCycleId = ledger.activeCycleId || "C-000";
  const nextCycleId = `C-${String(ledger.cycles.length + 1).padStart(3, "0")}`;
  const headSha = execFileSync("git", ["-C", repoRoot, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  ledger.cycles.push({
    id: nextCycleId,
    type: cycleType,
    track: profile.track,
    intakeMode: profile.intakeMode,
    title,
    requiredGates: profile.requiredGates,
    baseSha: headSha,
    startedAt: now,
    status: "ACTIVE",
  });
  ledger.activeCycleId = nextCycleId;
  for (const g of ledger.gates) {
    if (g.id === "G-1") continue;
    g.status = profile.requiredGates.includes(g.id) ? "PENDING" : "SKIPPED";
    g.epoch = Number(g.epoch || 1) + 1;
    delete g.intakeRequestedAt;
    delete g.intakeApprovedAt;
    delete g.intakeChallengeId;
    delete g.intakeUserResponse;
    delete g.techDesignRequestedAt;
    delete g.techDesignApprovedAt;
    delete g.techDesignChallengeId;
    delete g.hitlRequestedAt;
    delete g.hitlApprovedAt;
    delete g.hitlChallengeId;
    delete g.hitlUserResponse;
    delete g.waiverChallengeId;
  }
  ledger.updatedAt = now;
  writeJsonAtomic(ledgerPath, ledger);

  const hs = loadJson(hitlStatePath, { checkpoints: {} });
  if (!hs.archivedCycles || typeof hs.archivedCycles !== "object") hs.archivedCycles = {};
  const archived = {};
  for (const [k, v] of Object.entries(hs.checkpoints || {})) {
    if (!k.startsWith("G-1:")) {
      archived[k] = v;
      delete hs.checkpoints[k];
    }
  }
  if (Object.keys(archived).length > 0) hs.archivedCycles[prevCycleId] = archived;
  writeJsonAtomic(hitlStatePath, hs);

  const code = runSubscript("sync-ledger.mjs", ["--repo", repoRoot]);
  if (code !== 0) process.exit(code);
  console.log(`Started delivery cycle ${nextCycleId} (type=${cycleType}, track=${profile.track}, intakeMode=${profile.intakeMode}, gates=${profile.requiredGates.join("->")}).`);
  process.exit(0);
}

if (cmd === "amend") {
  const summary = typeof flags.summary === "string" ? flags.summary.trim() : "";
  const addsFr = typeof flags["adds-fr"] === "string" ? flags["adds-fr"].split(",").map((s) => s.trim()).filter(Boolean) : [];
  const addsUc = typeof flags["adds-uc"] === "string" ? flags["adds-uc"].split(",").map((s) => s.trim()).filter(Boolean) : [];
  if (summary.length < 10) {
    console.error('Usage: cto-flow.mjs amend --summary "<>=10 chars>" [--adds-fr "FR-9"] [--adds-uc "UC-6"] [--repo <path>]');
    process.exit(1);
  }
  const ledger = loadJson(ledgerPath, null);
  if (!ledger) {
    console.error(`Missing ${ledgerPath}`);
    process.exit(1);
  }
  const now = new Date().toISOString();
  if (!Array.isArray(ledger.amendments)) ledger.amendments = [];
  const id = `AMD-${String(ledger.amendments.length + 1).padStart(3, "0")}`;
  ledger.amendments.push({ id, cycleId: ledger.activeCycleId || null, summary, addsFr, addsUc, recordedAt: now });
  ledger.updatedAt = now;
  writeJsonAtomic(ledgerPath, ledger);
  runSubscript("sync-ledger.mjs", ["--repo", repoRoot]);
  console.log(`Recorded append-only Change Request ${id} (FR=[${addsFr.join(",")}], UC=[${addsUc.join(",")}]). Preserves G-2 briefHash & chronology.`);
  process.exit(0);
}

if (cmd === "reopen-gate") {
  const gateId = String(positional[1] || "").toUpperCase();
  const reason = typeof flags.reason === "string" ? flags.reason.trim() : "";
  if (!["G-2", "G-3", "G-4", "G-5"].includes(gateId) || reason.length < 10) {
    console.error('Usage: cto-flow.mjs reopen-gate <G-2|G-3|G-4|G-5> --reason "<>=10 chars>" [--repo <path>]');
    process.exit(1);
  }
  const ledger = loadJson(ledgerPath, null);
  if (!ledger || !Array.isArray(ledger.gates)) {
    console.error(`Missing ${ledgerPath}`);
    process.exit(1);
  }
  const startIdx = VALID_GATES.indexOf(gateId);
  const reopened = VALID_GATES.slice(startIdx);
  const now = new Date().toISOString();
  for (const g of ledger.gates) {
    if (reopened.includes(g.id)) {
      g.status = "PENDING";
      g.epoch = Number(g.epoch || 1) + 1;
      g.reopenedReason = reason;
      g.reopenedAt = now;
      delete g.intakeApprovedAt;
      delete g.techDesignApprovedAt;
      delete g.hitlApprovedAt;
      delete g.waiverChallengeId;
    }
  }
  ledger.updatedAt = now;
  writeJsonAtomic(ledgerPath, ledger);

  const hs = loadJson(hitlStatePath, { checkpoints: {} });
  if (!Array.isArray(hs.archivedRounds)) hs.archivedRounds = [];
  for (const [k, v] of Object.entries(hs.checkpoints || {})) {
    if (reopened.some((gid) => k.startsWith(`${gid}:`))) {
      hs.archivedRounds.push({ key: k, archivedAt: now, reason, checkpoint: v });
      delete hs.checkpoints[k];
    }
  }
  writeJsonAtomic(hitlStatePath, hs);
  runSubscript("sync-ledger.mjs", ["--repo", repoRoot]);
  console.log(`Reopened ${reopened.join(", ")} (new epoch incremented; prior HITL checkpoints archived cleanly).`);
  process.exit(0);
}

if (cmd === "waive-gate") {
  const gateId = String(positional[1] || "").toUpperCase();
  const challenge = typeof flags.challenge === "string" ? flags.challenge.trim() : "";
  const reason = typeof flags.reason === "string" ? flags.reason.trim() : "";
  const userResponse = typeof flags["user-response"] === "string" ? flags["user-response"].trim() : "";
  if (!["G-2", "G-4", "G-5"].includes(gateId) || !challenge || reason.length < 10 || userResponse.length < 2) {
    console.error('Usage: cto-flow.mjs waive-gate <G-2|G-4|G-5> --challenge <HITL-ID> --reason "<>=10 chars>" --user-response "<verbatim>" [--repo <path>]');
    process.exit(1);
  }
  const state = loadJson(hitlStatePath, null);
  const key = `${gateId}:waive-gate`;
  const cp = state?.checkpoints?.[key];
  if (!cp || cp.challengeId !== challenge || !cp.requestedAt) {
    console.error(`Error: waive-gate ${gateId} requires prior 'cto-flow.mjs request-hitl ${gateId} --kind waive-gate --summary "..." --context-brief "..."'.`);
    process.exit(1);
  }
  const nowMs = Date.now();
  if (nowMs - Date.parse(cp.requestedAt) < HITL_MIN_GAP_MS) {
    console.error(`Error: HITL cooldown violated for waive-gate (${nowMs - Date.parse(cp.requestedAt)}ms < ${HITL_MIN_GAP_MS}ms).`);
    process.exit(1);
  }
  const now = new Date(nowMs).toISOString();
  state.checkpoints[key] = { ...cp, status: "APPROVED", approvedAt: now, userResponse, signedBy: "chat-mediated" };
  writeJsonAtomic(hitlStatePath, state);

  const ledger = loadJson(ledgerPath, null);
  const gate = ledger?.gates?.find((g) => g.id === gateId);
  if (!gate) {
    console.error(`Missing gate ${gateId} in ${ledgerPath}`);
    process.exit(1);
  }
  gate.status = "WAIVED";
  gate.waiverChallengeId = challenge;
  gate.waiverReason = reason;
  gate.waivedAt = now;
  ledger.updatedAt = now;
  writeJsonAtomic(ledgerPath, ledger);
  runSubscript("sync-ledger.mjs", ["--repo", repoRoot]);
  console.log(`Waived gate ${gateId} (${challenge}) at ${now} with Human CTO audit trail.`);
  process.exit(0);
}

if (cmd === "export-adrs") {
  const briefRel = typeof flags["brief-file"] === "string" ? flags["brief-file"].trim() : ".cto-memory/reports/tech-decision-brief.json";
  const briefAbs = path.isAbsolute(briefRel) ? briefRel : path.join(repoRoot, briefRel);
  const ledger = loadJson(ledgerPath, null);
  const briefCheck = loadAndValidateTechDecisionBrief(briefAbs, { ledger });
  if (!briefCheck.ok) {
    console.error(`Error: cannot export ADRs — invalid ${briefRel}: ${briefCheck.errors.join("; ")}`);
    process.exit(1);
  }
  const adrs = Array.isArray(briefCheck.brief?.adrDrafts) ? briefCheck.brief.adrDrafts : [];
  if (adrs.length === 0) {
    console.error("Error: tech-decision-brief.json contains no adrDrafts[] to export.");
    process.exit(1);
  }
  const hs = loadJson(hitlStatePath, { checkpoints: {} });
  const tdCp = hs?.checkpoints?.["G-2:tech-design"] || null;
  if (!tdCp || !tdCp.approvedAt) {
    console.error("Error: G-2:tech-design must be approved by Human CTO before exporting Accepted ADRs.");
    process.exit(1);
  }
  const outDir = path.join(repoRoot, "docs/adr");
  fs.mkdirSync(outDir, { recursive: true });
  const ledgerForAdr = loadJson(ledgerPath, null);
  const dateStr = tdCp.approvedAt.slice(0, 10);
  const created = [];
  for (const a of adrs) {
    const slug = String(a.title || "decision").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "decision";
    const fileName = `${String(a.id).toUpperCase()}-${slug}.md`;
    const fileAbs = path.join(outDir, fileName);
    const md = [
      `# ${String(a.id).toUpperCase()}: ${a.title}`,
      "",
      `- **Status:** \`Accepted\``,
      `- **Date:** \`${dateStr}\``,
      `- **Deciders:** Human CTO + Systems Architect`,
      `- **Approval Reference:** \`${tdCp.challengeId}\` (${tdCp.signedBy || "chat-mediated"})`,
      `- **Human CTO Response:** "${tdCp.userResponse || "Approved"}"`,
      "",
      "## 1. Context & Repo Grounding",
      a.context || briefCheck.contextBrief,
      "",
      "## 2. Options Considered",
      ...(Array.isArray(a.options) ? a.options.map((o) => `- ${typeof o === "string" ? o : JSON.stringify(o)}`) : ["- Evaluated in `.cto-memory/reports/tech-decision-brief.json`"]),
      "",
      "## 3. Decision & Rationale",
      `- **Chosen Option:** ${a.recommendedOption || briefCheck.recommendedOptionId}`,
      `- **Why:** ${a.rationale}`,
      "",
      "## 4. Consequences, SPOFs & Reversibility",
      `- **Consequences:** ${a.consequences || "Documented in docs/ARCHITECTURE.md"}`,
      `- **Reversibility & Scale-Up Seam:** ${a.reversibility}`,
      "",
    ].join("\n");
    fs.writeFileSync(fileAbs, md, "utf8");
    created.push(`docs/adr/${fileName}`);
  }
  if (created.length > 0) {
    appendControlJournalEntry(repoRoot, ledgerForAdr, {
      kind: "reasoning-step",
      gateId: "G-2",
      actor: "architect",
      skillPath: "skills/systems-architect/SKILL.md",
      command: "node .cto-kit/scripts/cto-flow.mjs export-adrs",
      title: `Exported ${created.length} Accepted ADR(s)`,
      summary: `Exported ${created.length} Accepted ADR document(s) to docs/adr/ from approved G-2:tech-design brief (${tdCp.challengeId}).`,
      artifacts: [...created, ".cto-memory/reports/cto-journal.html"],
      blocks: [
        {
          type: "callout",
          tone: "pass",
          badge: "ACCEPTED ADRS",
          title: "Accepted Architecture Decision Records",
          body: `Persisted immutable ADR markdown files referencing Human CTO approval ${tdCp.challengeId}.`,
          items: created,
        },
      ],
      ru: {
        title: `Экспортировано ADR: ${created.length}`,
        summary: `Сохранено ${created.length} утверждённых ADR в docs/adr/ на основании решения CTO ${tdCp.challengeId}.`,
        blocks: [
          {
            type: "callout",
            tone: "pass",
            badge: "ACCEPTED ADRS",
            title: "Принятые архитектурные решения (ADR)",
            body: `Зафиксированы неизменяемые markdown-файлы ADR со ссылкой на утверждение CTO ${tdCp.challengeId}.`,
            items: created,
          },
        ],
      },
    });
  }
  console.log(`Exported ${created.length} Accepted ADR(s): ${created.join(", ")}`);
  process.exit(0);
}

if (cmd === "materialize-test-plan") {
  const briefRel = typeof flags["brief-file"] === "string" ? flags["brief-file"].trim() : ".cto-memory/reports/verification-plan.json";
  const briefAbs = path.isAbsolute(briefRel) ? briefRel : path.join(repoRoot, briefRel);
  const standalone = flags.standalone === true;
  const parsed = loadJson(briefAbs, null);
  const check = validateVerificationPlan(parsed);
  if (!check.ok) {
    console.error(`Error: materialize-test-plan requires a valid ${briefRel}:`);
    for (const e of check.errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  const hs = loadJson(hitlStatePath, { checkpoints: {} });
  if (!hs.checkpoints || typeof hs.checkpoints !== "object") hs.checkpoints = {};
  const tpCp = hs.checkpoints["G-2:test-plan"] || null;
  if (!standalone && (!tpCp || !tpCp.approvedAt)) {
    console.error("Error: materialize-test-plan requires prior G-2:test-plan HITL approval (or pass --standalone for standalone audits).");
    process.exit(1);
  }
  const ledger = loadJson(ledgerPath, null);
  if (!ledger || !Array.isArray(ledger.tickets)) {
    console.error(`Error: missing ${ledgerPath}`);
    process.exit(1);
  }

  let maxT = 0;
  let maxB = 0;
  const existingRefs = new Set();
  for (const tk of ledger.tickets) {
    if (tk?.sourceRef) existingRefs.add(String(tk.sourceRef));
    const mT = String(tk?.id || "").match(/^T-(\d+)$/);
    if (mT) maxT = Math.max(maxT, Number(mT[1]));
    const mB = String(tk?.id || "").match(/^B-(\d+)$/);
    if (mB) maxB = Math.max(maxB, Number(mB[1]));
  }
  const nextTId = () => `T-${String(++maxT).padStart(3, "0")}`;
  const nextBId = () => `B-${String(++maxB).padStart(3, "0")}`;

  const formDecisionById = new Map();
  const formAnswers = Array.isArray(tpCp?.formAnswers?.answers) ? tpCp.formAnswers.answers : [];
  for (const a of formAnswers) {
    const id = String(a?.id || "").trim().toUpperCase();
    const sel = String(a?.selectedOption || "").trim().toUpperCase();
    if (id && sel === "A") formDecisionById.set(id, "now");
    else if (id && sel === "B") formDecisionById.set(id, "next");
    else if (id && sel === "C") formDecisionById.set(id, "drop");
  }

  const now = new Date().toISOString();
  const createdG3 = [];
  const createdBacklog = [];

  for (const h of Array.isArray(parsed.syntheticHarnessProposals) ? parsed.syntheticHarnessProposals : []) {
    const hid = String(h.id || "").trim().toUpperCase();
    const ref = `test-plan:${hid}`;
    if (existingRefs.has(ref)) continue;
    const dec = formDecisionById.get(hid) || String(h.recommendedDecision || "now").toLowerCase();
    if (dec === "drop") continue;

    if (dec === "now") {
      const id = nextTId();
      ledger.tickets.push({
        id,
        gateId: "G-3",
        type: "task",
        title: `Test Harness ${hid}: ${h.title}`,
        description: `Implement synthetic verification harness ${hid} targeting ${h.targetBoundary}: ${h.mechanism}`,
        points: 1,
        priority: "P0",
        status: "TODO",
        owner: "builder",
        sourceRef: ref,
        requiredChain: ["project-manager", "builder", "reviewer", "verifier", "project-manager"],
        ownedFiles: [`tests/harness-${hid.toLowerCase()}.test.ts`],
        scope: [h.mechanism],
        outOfScope: ["Unrelated production refactors"],
        acceptanceCriteria: [`Harness ${hid} passes cleanly offline/zero-key and writes verification evidence`],
        verificationCommands: [h.commandOrEntrypoint || "npm test"],
        expectedArtifacts: Array.isArray(h.artifactsProduced) && h.artifactsProduced.length ? h.artifactsProduced : [".cto-memory/reports/e2e-evidence.json"],
        artifacts: [],
        handoffs: [],
        createdAt: now,
        updatedAt: now,
      });
      createdG3.push(id);
    } else {
      const id = nextBId();
      ledger.tickets.push({
        id,
        gateId: "G-1",
        type: "task",
        title: `Test Harness ${hid} (Deferred): ${h.title}`,
        description: `Deferred synthetic verification harness ${hid} targeting ${h.targetBoundary}: ${h.mechanism}`,
        points: 1,
        priority: "P1",
        status: "BACKLOG",
        sourceRef: ref,
        scope: [h.mechanism],
        acceptanceCriteria: [`Harness ${hid} passes and captures real evidence`],
        verificationCommands: [h.commandOrEntrypoint || "npm test"],
        artifacts: [],
        handoffs: [],
        createdAt: now,
        updatedAt: now,
      });
      createdBacklog.push(id);
    }
    existingRefs.add(ref);
  }

  for (const g of Array.isArray(parsed.existingTestGaps) ? parsed.existingTestGaps : []) {
    const gid = String(g.id || "").trim().toUpperCase();
    const ref = `test-plan:${gid}`;
    if (existingRefs.has(ref)) continue;
    const sev = String(g.severity || "medium").toLowerCase();

    if (sev === "high") {
      const id = nextTId();
      ledger.tickets.push({
        id,
        gateId: "G-3",
        type: "task",
        title: `Close Test Gap ${gid}: ${g.area}`,
        description: `Close high-severity test gap ${gid} (${g.area}): ${g.missingEdgeCase}`,
        points: 1,
        priority: "P0",
        status: "TODO",
        owner: "builder",
        sourceRef: ref,
        requiredChain: ["project-manager", "builder", "reviewer", "verifier", "project-manager"],
        ownedFiles: [`tests/gap-${gid.toLowerCase()}.test.ts`],
        scope: [`Add ${g.recommendedLayer || "regression"} tests for ${g.missingEdgeCase}`],
        outOfScope: ["Unrelated feature changes"],
        acceptanceCriteria: [`Edge case ${gid} covered and verified in CI`],
        verificationCommands: ["npm test"],
        expectedArtifacts: [".cto-memory/reports/e2e-evidence.json"],
        artifacts: [],
        handoffs: [],
        createdAt: now,
        updatedAt: now,
      });
      createdG3.push(id);
    } else {
      const id = nextBId();
      ledger.tickets.push({
        id,
        gateId: "G-1",
        type: "task",
        title: `Close Test Gap ${gid}: ${g.area}`,
        description: `Close ${sev}-severity test gap ${gid} (${g.area}): ${g.missingEdgeCase}`,
        points: 1,
        priority: sev === "medium" ? "P1" : "P2",
        status: "BACKLOG",
        sourceRef: ref,
        scope: [`Add ${g.recommendedLayer || "regression"} tests for ${g.missingEdgeCase}`],
        acceptanceCriteria: [`Edge case ${gid} covered and verified`],
        verificationCommands: ["npm test"],
        artifacts: [],
        handoffs: [],
        createdAt: now,
        updatedAt: now,
      });
      createdBacklog.push(id);
    }
    existingRefs.add(ref);
  }

  ledger.updatedAt = now;
  writeJsonAtomic(ledgerPath, ledger);
  const code = runSubscript("sync-ledger.mjs", ["--repo", repoRoot]);
  if (code !== 0) process.exit(code);

  if (tpCp) {
    tpCp.materializedAt = now;
    writeJsonAtomic(hitlStatePath, hs);
  }
  if (createdG3.length > 0 || createdBacklog.length > 0) {
    const allIds = [...createdG3, ...createdBacklog];
    const rowsEn = [
      ["G-3 Sprint (TODO)", String(createdG3.length), createdG3.join(", ") || "—"],
      ["BACKLOG (Deferred)", String(createdBacklog.length), createdBacklog.join(", ") || "—"],
    ];
    const rowsRu = [
      ["Спринт G-3 (TODO)", String(createdG3.length), createdG3.join(", ") || "—"],
      ["Бэклог (BACKLOG)", String(createdBacklog.length), createdBacklog.join(", ") || "—"],
    ];
    appendControlJournalEntry(repoRoot, ledger, {
      kind: "reasoning-step",
      gateId: "G-2",
      actor: "project-manager",
      skillPath: "skills/test-architect/SKILL.md",
      command: `node .cto-kit/scripts/cto-flow.mjs materialize-test-plan --brief-file ${briefRel}`,
      title: `Materialized Test Architect plan (${createdG3.length} G-3, ${createdBacklog.length} BACKLOG)`,
      summary: `Converted approved verification harnesses & test gaps from ${briefRel} into ${createdG3.length} G-3 sprint ticket(s) and ${createdBacklog.length} BACKLOG ticket(s).`,
      ticketIds: allIds,
      artifacts: [briefRel, ".cto-memory/reports/ledger-viewer.html"],
      blocks: [
        {
          type: "table",
          title: "Test Architect Materialization Summary",
          columns: ["Destination", "Count", "Ticket IDs"],
          rows: rowsEn,
        },
      ],
      ru: {
        title: `Материализован план Test Architect (${createdG3.length} G-3, ${createdBacklog.length} BACKLOG)`,
        summary: `Утверждённые тестовые стенды и пробелы из ${briefRel} переведены в тикеты: ${createdG3.length} в G-3 и ${createdBacklog.length} в BACKLOG.`,
        blocks: [
          {
            type: "table",
            title: "Итоги материализации тестовых тикетов",
            columns: ["Назначение", "Кол-во", "Тикеты"],
            rows: rowsRu,
          },
        ],
      },
    });
  }
  console.log(`Materialized test plan (${briefRel}): ${createdG3.length} G-3 ticket(s) [${createdG3.join(", ")}], ${createdBacklog.length} BACKLOG ticket(s) [${createdBacklog.join(", ")}].`);
  process.exit(0);
}

if (cmd === "export-pack") {
  const args = ["--repo", repoRoot];
  if (flags.out) args.push("--out", String(flags.out));
  if (flags["run-id"]) args.push("--run-id", String(flags["run-id"]));
  if (flags.zip === true) args.push("--zip");
  const code = runSubscript("export-pack.mjs", args);
  process.exit(code);
}

if (cmd === "check-traceability") {
  const res = runTraceabilityCheck(repoRoot);
  if (flags.json === true) {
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
  if (res.checks.length > 0) {
    const ledgerForTrace = loadJson(ledgerPath, null);
    const passCount = res.checks.filter((c) => c.ok).length;
    const rowsEn = res.checks.map((c) => [c.name, c.ok ? "PASS" : "FAIL", c.detail]);
    const rowsRu = res.checks.map((c) => [c.name, c.ok ? "PASS" : "FAIL", c.detail]);
    appendControlJournalEntry(repoRoot, ledgerForTrace, {
      kind: "reasoning-step",
      gateId: "G-3",
      actor: "project-manager",
      skillPath: "skills/ticket-flow/SKILL.md",
      command: "node .cto-kit/scripts/cto-flow.mjs check-traceability",
      title: `Pre-Sprint Artifact-to-Ticket Reconciliation (${res.ok ? "PASS" : "BLOCKED"})`,
      summary: `Reconciled ${passCount}/${res.checks.length} artifact-to-ticket traceability axes across findings, SPEC, D2/D3/D5, test-plan, and frozen contracts.md ports.`,
      artifacts: [".cto-memory/reports/ledger.json", ".cto-memory/reports/ledger-viewer.html"],
      blocks: [
        {
          type: "table",
          title: "Artifact-to-Ticket Reconciliation Scorecard",
          columns: ["Axis", "Status", "Detail"],
          rows: rowsEn,
        },
      ],
      ru: {
        title: `Pre-Sprint сверка артефактов и тикетов (${res.ok ? "PASS" : "BLOCKED"})`,
        summary: `Проверено ${passCount}/${res.checks.length} осей трассировки (находки, SPEC FR/UC, решения D2/D3/D5, Test Architect и порты contracts.md).`,
        blocks: [
          {
            type: "table",
            title: "Матрица сверки артефактов и тикетов",
            columns: ["Ось проверки", "Статус", "Детали"],
            rows: rowsRu,
          },
        ],
      },
    });
  }
  process.exit(res.ok ? 0 : 1);
}

console.error(`Unknown cto-flow command: ${cmd}`);
process.exit(1);
