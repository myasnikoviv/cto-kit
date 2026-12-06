#!/usr/bin/env node
/**
 * Canonical Control Plane CLI for cto-kit.
 * Provides deterministic stage orchestration, role-chain handoff recording,
 * HITL approval logging, Glass-Box Decision Journal updates, and gate execution.
 *
 * Usage:
 *   node .cto-kit/scripts/cto-flow.mjs status [--repo <path>]
 *   node .cto-kit/scripts/cto-flow.mjs next [--repo <path>]
 *   node .cto-kit/scripts/cto-flow.mjs record-step --gate <G-1..G-5> --title "<t>" --skill "<path>" --summary "<s>" [options]
 *   node .cto-kit/scripts/cto-flow.mjs handoff <TICKET_ID> --from <role> --to <role> --status <status> --evidence "<proof>" [--repo <path>]
 *   node .cto-kit/scripts/cto-flow.mjs approve-hitl <G-1|G-2> [--kind init|gate] [--repo <path>]
 *   node .cto-kit/scripts/cto-flow.mjs sync [--repo <path>]
 *   node .cto-kit/scripts/cto-flow.mjs gate <G-1..G-5> [--track A|B] [--repo <path>]
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const SCRIPT_DIR = import.meta.dirname;
const VALID_GATES = ["G-1", "G-2", "G-3", "G-4", "G-5"];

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
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

function loadJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, filePath);
}

function syncJournal(repoRoot) {
  const journalPath = path.join(repoRoot, ".cto-memory/reports/journal.json");
  const dataJsPath = path.join(repoRoot, ".cto-memory/reports/cto-journal-data.js");
  const journal = loadJson(journalPath, {
    project: path.basename(repoRoot),
    updatedAt: new Date().toISOString(),
    entries: [],
  });
  if (!Array.isArray(journal.entries)) journal.entries = [];
  journal.updatedAt = new Date().toISOString();
  writeJsonAtomic(journalPath, journal);
  const tmp = `${dataJsPath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `window.__CTO_JOURNAL__ = ${JSON.stringify(journal)};\n`, "utf8");
  fs.renameSync(tmp, dataJsPath);
  return journal;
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

function missingChainTransitions(ticket) {
  const chain = Array.isArray(ticket?.requiredChain) ? ticket.requiredChain : [];
  if (chain.length < 2) return [];
  const handoffs = Array.isArray(ticket?.handoffs) ? ticket.handoffs : [];
  const missing = [];
  for (let i = 0; i < chain.length - 1; i += 1) {
    const from = String(chain[i]).toLowerCase();
    const to = String(chain[i + 1]).toLowerCase();
    const ok = handoffs.some(
      (h) =>
        String(h?.from || "").toLowerCase() === from &&
        String(h?.to || "").toLowerCase() === to &&
        String(h?.status || "").trim().length > 0,
    );
    if (!ok) missing.push(`${chain[i]} -> ${chain[i + 1]}`);
  }
  return missing;
}

const { positional, flags } = parseArgs(process.argv.slice(2));
const cmd = positional[0] || "status";
const repoRoot = flags.repo ? path.resolve(String(flags.repo)) : detectRepoRoot(process.cwd());
const ledgerPath = path.join(repoRoot, ".cto-memory/reports/ledger.json");
const journalPath = path.join(repoRoot, ".cto-memory/reports/journal.json");

if (cmd === "sync") {
  syncJournal(repoRoot);
  if (fs.existsSync(ledgerPath)) {
    const code = runSubscript("sync-ledger.mjs", ["--repo", repoRoot]);
    process.exit(code);
  }
  console.log("Synced journal (ledger.json not yet initialized).");
  process.exit(0);
}

if (cmd === "status" || cmd === "next") {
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
    const gateJournalCount = (journal.entries || []).filter((e) => e.gateId === activeGate).length;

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
  const gateId = String(flags.gate || "").toUpperCase();
  const title = String(flags.title || "").trim();
  const skillPath = String(flags.skill || "").trim();
  const summary = String(flags.summary || "").trim();
  if (!VALID_GATES.includes(gateId) || !title || !skillPath || !summary) {
    console.error("Usage: cto-flow.mjs record-step --gate <G-1..G-5> --title \"...\" --skill \"skills/.../SKILL.md\" --summary \"...\" [--command \"...\"] [--context \"...\"] [--findings '<json>'] [--decisions '<json>'] [--tickets \"T-001,T-002\"] [--mermaid \"...\"]");
    process.exit(1);
  }
  const parseJsonFlag = (val, fallback) => {
    if (!val || val === true) return fallback;
    try {
      return JSON.parse(String(val));
    } catch (err) {
      console.error(`Invalid JSON flag: ${err.message}`);
      process.exit(1);
    }
  };
  const journal = loadJson(journalPath, {
    project: path.basename(repoRoot),
    updatedAt: new Date().toISOString(),
    entries: [],
  });
  if (!Array.isArray(journal.entries)) journal.entries = [];

  const entry = {
    id: `J-${String(journal.entries.length + 1).padStart(3, "0")}`,
    gateId,
    timestamp: new Date().toISOString(),
    title,
    skillPath,
    command: typeof flags.command === "string" ? flags.command.trim() : "",
    summary,
    contextBrief: typeof flags.context === "string" ? flags.context.trim() : "",
    findings: parseJsonFlag(flags.findings, []),
    decisions: parseJsonFlag(flags.decisions, []),
    ticketIds: typeof flags.tickets === "string"
      ? flags.tickets.split(",").map((s) => s.trim()).filter(Boolean)
      : [],
    mermaid: typeof flags.mermaid === "string" ? flags.mermaid.trim() : "",
  };
  journal.entries.push(entry);
  writeJsonAtomic(journalPath, journal);
  syncJournal(repoRoot);
  console.log(`Recorded journal entry ${entry.id} [${gateId}] (${skillPath}).`);
  process.exit(0);
}

if (cmd === "handoff") {
  const ticketId = positional[1];
  const from = String(flags.from || "").trim();
  const to = String(flags.to || "").trim();
  const status = String(flags.status || "DONE").trim();
  const evidence = String(flags.evidence || "").trim();
  if (!ticketId || !from || !to || !evidence) {
    console.error("Usage: cto-flow.mjs handoff <TICKET_ID> --from <role> --to <role> --status <DONE|ANSWERED|APPROVED> --evidence \"<proof>\"");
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
  if (Array.isArray(ticket.requiredChain) && ticket.requiredChain.length >= 2) {
    const allowedPairs = [];
    for (let i = 0; i < ticket.requiredChain.length - 1; i += 1) {
      allowedPairs.push(`${ticket.requiredChain[i].toLowerCase()}->${ticket.requiredChain[i + 1].toLowerCase()}`);
    }
    const pair = `${from.toLowerCase()}->${to.toLowerCase()}`;
    if (!allowedPairs.includes(pair)) {
      console.error(`Handoff ${from} -> ${to} is not in ${ticketId}.requiredChain (${ticket.requiredChain.join(" -> ")})`);
      process.exit(1);
    }
  }
  if (!Array.isArray(ticket.handoffs)) ticket.handoffs = [];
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

if (cmd === "approve-hitl") {
  const gateId = String(positional[1] || "").toUpperCase();
  const kind = String(flags.kind || "gate").toLowerCase();
  if (!VALID_GATES.includes(gateId) || !["init", "gate"].includes(kind)) {
    console.error("Usage: cto-flow.mjs approve-hitl <G-1|G-2> [--kind init|gate]");
    process.exit(1);
  }
  const ledger = loadJson(ledgerPath, null);
  if (!ledger) {
    console.error(`Missing ${ledgerPath}`);
    process.exit(1);
  }
  const gate = (ledger.gates || []).find((g) => g.id === gateId);
  if (!gate) {
    console.error(`Gate ${gateId} not found in ledger.json`);
    process.exit(1);
  }
  const now = new Date().toISOString();
  if (kind === "init") gate.initApprovedAt = now;
  else gate.hitlApprovedAt = now;
  ledger.updatedAt = now;
  writeJsonAtomic(ledgerPath, ledger);
  const code = runSubscript("sync-ledger.mjs", ["--repo", repoRoot]);
  if (code !== 0) process.exit(code);

  const journal = loadJson(journalPath, { project: ledger.project || path.basename(repoRoot), updatedAt: now, entries: [] });
  if (!Array.isArray(journal.entries)) journal.entries = [];
  journal.entries.push({
    id: `J-${String(journal.entries.length + 1).padStart(3, "0")}`,
    gateId,
    timestamp: now,
    title: `HITL Approval Recorded (${gateId} · ${kind})`,
    skillPath: "contracts/governance-matrix.md",
    command: `node .cto-kit/scripts/cto-flow.mjs approve-hitl ${gateId} --kind ${kind}`,
    summary: `Stakeholder / Product Owner explicitly approved ${gateId} (${kind}) checkpoint at ${now}.`,
    contextBrief: "",
    findings: [],
    decisions: [{ decision: `Approve ${gateId} (${kind})`, rationale: "Human-in-the-loop sign-off recorded via canonical CLI." }],
    ticketIds: [],
    mermaid: "",
  });
  writeJsonAtomic(journalPath, journal);
  syncJournal(repoRoot);
  console.log(`Approved HITL (${kind}) for ${gateId} at ${now}.`);
  process.exit(0);
}

if (cmd === "gate") {
  const gateId = String(positional[1] || "").toUpperCase();
  if (!VALID_GATES.includes(gateId)) {
    console.error("Usage: cto-flow.mjs gate <G-1..G-5> [--track A|B] [--repo <path>]");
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

console.error(`Unknown cto-flow command: ${cmd}`);
process.exit(1);
