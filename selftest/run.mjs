import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

const KIT_DIR = path.resolve(import.meta.dirname, "..");
const CHECK_GATE = path.join(KIT_DIR, "scripts/check-gate.mjs");
const SYNC_LEDGER = path.join(KIT_DIR, "scripts/sync-ledger.mjs");
const CTO_FLOW = path.join(KIT_DIR, "scripts/cto-flow.mjs");
const INSTALL_SH = path.join(KIT_DIR, "install.sh");

function run(cmd, args, cwd) {
  try {
    const out = execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return { code: 0, out };
  } catch (err) {
    return { code: err.status ?? 1, out: `${err.stdout || ""}\n${err.stderr || ""}` };
  }
}

function createTempGitRepo(branch = "feat/test") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cto-kit-test-"));
  run("git", ["init", "-b", "main"], dir);
  run("git", ["config", "user.email", "test@example.com"], dir);
  run("git", ["config", "user.name", "Test"], dir);
  fs.writeFileSync(path.join(dir, "README.md"), "# Temp Repo\n");
  run("git", ["add", "README.md"], dir);
  run("git", ["commit", "-m", "init"], dir);
  if (branch && branch !== "main") {
    run("git", ["checkout", "-b", branch], dir);
  }
  return dir;
}

function defaultChainFor(gateId, type) {
  if (gateId === "G-1") return type === "audit" ? ["auditor", "cto"] : ["auditor", "project-manager", "cto"];
  if (gateId === "G-2" && type === "intake") return ["product-manager", "product-owner", "product-manager"];
  if (gateId === "G-2") return ["product-manager", "architect", "product-owner"];
  if (gateId === "G-3") return ["project-manager", "builder", "reviewer", "verifier", "project-manager"];
  if (gateId === "G-4" && type === "e2e") return ["verifier", "project-manager", "cto"];
  if (gateId === "G-4" && type === "security") return ["security-tester", "project-manager", "cto"];
  if (gateId === "G-4" && type === "review") return ["reviewer", "project-manager", "cto"];
  if (gateId === "G-4" && type === "retrospective") return ["project-manager", "cto"];
  if (gateId === "G-5" && type === "bar-raiser") return ["bar-raiser", "cto"];
  if (gateId === "G-5") return ["project-manager", "cto"];
  return ["orchestrator", "cto"];
}

function handoffsForChain(chain) {
  const out = [];
  for (let i = 0; i < chain.length - 1; i += 1) {
    out.push({
      from: chain[i],
      to: chain[i + 1],
      status: chain[i] === "product-owner" ? "ANSWERED" : "DONE",
      evidence: `Verified transition ${chain[i]} -> ${chain[i + 1]}`,
      at: "2026-12-06T10:00:00Z",
    });
  }
  return out;
}

function writeLedger(repoDir, ledger, opts = {}) {
  const reportsDir = path.join(repoDir, ".cto-memory/reports");
  fs.mkdirSync(reportsDir, { recursive: true });
  const hitlCheckpoints = {};
  const hitlJournalEntries = [];
  if (!opts.rawHitl) {
    ledger.projectProfile = { hitlSignoff: "chat", ...(ledger.projectProfile || {}) };
    if (Array.isArray(ledger.gates)) {
      const seedCp = (g, kind, pfx, defaultResp) => {
        const appAt = g[`${pfx}ApprovedAt`];
        if (!appAt) return;
        const reqAt = g[`${pfx}RequestedAt`] || new Date(Date.parse(appAt) - 60_000).toISOString();
        const resp = g[`${pfx}UserResponse`] || defaultResp;
        const chal = g[`${pfx}ChallengeId`] || `HITL-${g.id}-${kind.toUpperCase()}-TEST`;
        g[`${pfx}RequestedAt`] = reqAt;
        g[`${pfx}UserResponse`] = resp;
        g[`${pfx}ChallengeId`] = chal;
        hitlCheckpoints[`${g.id}:${kind}`] = {
          gateId: g.id,
          kind,
          challengeId: chal,
          requestedAt: reqAt,
          summary: `Requested ${g.id} ${kind} approval`,
          approvedAt: appAt,
          userResponse: resp,
          signedBy: "chat-mediated",
        };
        hitlJournalEntries.push(
          {
            id: `J-HREQ-${g.id}-${kind}`,
            kind: "hitl-request",
            gateId: g.id,
            timestamp: reqAt,
            title: `HITL Pause Requested (${g.id} · ${kind} · ${chal})`,
            skillPath: "contracts/governance-matrix.md",
            summary: `[${chal}] Requesting ${g.id} ${kind} approval`,
          },
          {
            id: `J-HAPP-${g.id}-${kind}`,
            kind: "hitl-approval",
            gateId: g.id,
            timestamp: appAt,
            title: `HITL Approval Recorded (${g.id} · ${kind} · ${chal})`,
            skillPath: "contracts/governance-matrix.md",
            summary: `[${chal}] Approved ${g.id} ${kind}: "${resp}"`,
          },
        );
      };
      for (const g of ledger.gates) {
        if (g.id === "G-2" && g.hitlApprovedAt && !g.intakeApprovedAt) {
          g.intakeApprovedAt = new Date(Date.parse(g.hitlApprovedAt) - 120_000).toISOString();
        }
        seedCp(g, "init", "init", "Approved ledger initialization");
        seedCp(g, "intake", "intake", "Approved G-2 intake answers");
        seedCp(g, "gate", "hitl", "Approved gate checkpoint");
      }
    }
    if (Object.keys(hitlCheckpoints).length > 0) {
      fs.writeFileSync(path.join(reportsDir, "hitl-state.json"), JSON.stringify({ checkpoints: hitlCheckpoints }, null, 2) + "\n");
    }
  }
  fs.writeFileSync(path.join(reportsDir, "ledger.json"), JSON.stringify(ledger, null, 2));
  if (!opts.skipJournal) {
    const entries = [
      ...(ledger.gates || []).map((g, idx) => ({
        id: `J-${String(idx + 1).padStart(3, "0")}`,
        kind: "reasoning-step",
        gateId: g.id,
        timestamp: "2026-12-06T10:00:00Z",
        title: `Gate ${g.id} reasoning step`,
        skillPath: g.id === "G-2" ? "skills/spec-intake/SKILL.md" : "skills/ticket-flow/SKILL.md",
        summary: `Verified ${g.id} artifacts, constraints, and decisions.`,
        contextBrief: g.id === "G-2" ? "Repo audit confirmed architecture constraints, design tokens, and protocol boundaries before intake." : "",
        findings: g.id === "G-1" ? [{ area: "CI & ATL", status: "PASS", observation: "Audited code roots and CI.", rule: "skills/repo-audit/SKILL.md" }] : [],
        decisions: [{ decision: `Proceed with ${g.id}`, rationale: "All checks verified." }],
        ticketIds: [],
        fileTree: g.id === "G-1" ? [{ dir: "src/", layer: "App", files: [{ path: "src/architecture.test.ts", role: "ATL", loc: 10, issues: [] }] }] : [],
        mermaid: g.id === "G-1" ? "flowchart LR\n  A[App] --> B[Service]" : "",
        diagramBreakdown: g.id === "G-1" ? { howItWorks: "App routes requests through a clean service layer with isolated domain boundaries.", pros: ["Clean ports"], cons: ["Legacy debt tracked"] } : undefined,
        directoryAudit: g.id === "G-1" ? { verdict: "PARTIAL", summary: "Directories separate UI and services cleanly, with minor legacy coupling logged.", linkedTickets: [] } : undefined,
        aiPipelineAudit: g.id === "G-1" && ledger.projectProfile?.hasAiPipeline ? { verdict: "PARTIAL", summary: "AI adapter is isolated behind a port, with guardrails tracked in backlog.", gaps: ["Add guardrails"], linkedTickets: [] } : undefined,
      })),
      ...hitlJournalEntries,
    ];
    const journal = { project: ledger.project || "demo", updatedAt: "2026-12-06T10:00:00Z", entries };
    fs.writeFileSync(path.join(reportsDir, "journal.json"), JSON.stringify(journal, null, 2) + "\n");
    fs.writeFileSync(path.join(reportsDir, "cto-journal-data.js"), `window.__CTO_JOURNAL__ = ${JSON.stringify(journal)};\n`);
  }
  if (!opts.skipReceipt) {
    const headSha = run("git", ["rev-parse", "HEAD"], repoDir).out.trim();
    const treeSha = run("git", ["rev-parse", "HEAD^{tree}"], repoDir).out.trim();
    const receipts = {
      receipts: [{ headSha, treeSha, cleanTree: true, command: "npm test", exitCode: 0, ranAt: "2026-12-06T10:01:00Z" }],
    };
    fs.writeFileSync(path.join(reportsDir, "verification-receipts.json"), JSON.stringify(receipts, null, 2) + "\n");
  }
}

function makeTicket(overrides = {}) {
  const gateId = overrides.gateId ?? "G-1";
  const type = overrides.type ?? "task";
  const requiredChain = overrides.requiredChain ?? defaultChainFor(gateId, type);
  const handoffs = overrides.handoffs ?? (Array.isArray(requiredChain) && requiredChain.length >= 2 ? handoffsForChain(requiredChain) : [{ from: "orchestrator", to: "builder", status: "DONE", evidence: "ok", at: "2026-12-06T10:00:00Z" }]);
  return {
    id: "T-001",
    title: "Sample ticket",
    type,
    status: "DONE",
    points: 1,
    priority: overrides.priority ?? "P1",
    gateId,
    parentId: null,
    description: "Sample executable ticket description for deterministic test.",
    scope: ["Sample scope item"],
    outOfScope: ["Unrelated changes"],
    acceptanceCriteria: ["Sample acceptance criterion"],
    verificationCommands: ["npm test"],
    expectedArtifacts: ["src/architecture.test.ts"],
    artifacts: ["src/architecture.test.ts"],
    executionLog: { durationMin: 2, attempts: 1, issuesHit: [], resolutions: [] },
    requiredChain,
    handoffs,
    ...overrides,
  };
}

test("install.sh --copy creates self-contained copies (zero host symlinks) and updates idempotently", () => {
  const repo = createTempGitRepo("feat/install");
  try {
    fs.mkdirSync(path.join(repo, ".claude"), { recursive: true });
    const res1 = run("sh", [INSTALL_SH, "--copy"], repo);
    assert.equal(res1.code, 0, res1.out);

    // Zero symlinks in .cto-kit, .agents/skills, .claude/agents
    assert.equal(fs.lstatSync(path.join(repo, ".cto-kit")).isSymbolicLink(), false);
    assert.equal(fs.lstatSync(path.join(repo, ".agents/skills/repo-audit")).isSymbolicLink(), false);
    assert.equal(fs.lstatSync(path.join(repo, ".claude/agents/bar-raiser.md")).isSymbolicLink(), false);

    // Git working tree remains 100% clean
    const st = run("git", ["status", "--porcelain"], repo);
    assert.equal(st.out.trim(), "");

    // Re-running --copy updates managed .claude/agents/*.md without warning/skipping
    const res2 = run("sh", [INSTALL_SH, "--copy"], repo);
    assert.equal(res2.code, 0, res2.out);
    assert.doesNotMatch(res2.out, /skipping.*\.claude\/agents\/bar-raiser\.md/i);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("sync-ledger.mjs rejects duplicate IDs, oversized gate tickets, and concurrent IN_PROGRESS ownedFiles overlap", () => {
  const repo = createTempGitRepo();
  try {
    writeLedger(repo, {
      project: "demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false },
      gates: [{ id: "G-3", status: "PENDING" }],
      tickets: [
        makeTicket({ id: "T-1", gateId: "G-3", status: "IN_PROGRESS", points: 1, ownedFiles: ["src/api"] }),
        makeTicket({ id: "T-2", gateId: "G-3", status: "IN_PROGRESS", points: 3, ownedFiles: ["src/api/users.ts"], description: "", scope: [], acceptanceCriteria: [], verificationCommands: [] }),
      ],
    });
    const res = run("node", [SYNC_LEDGER, "--repo", repo], repo);
    assert.equal(res.code, 1);
    assert.match(res.out, /executable gate ticket must be 1–2 pts/);
    assert.match(res.out, /executable gate ticket missing non-empty description/);
    assert.match(res.out, /executable gate ticket missing non-empty scope\[\]/);
    assert.match(res.out, /executable gate ticket missing non-empty acceptanceCriteria\[\]/);
    assert.match(res.out, /executable gate ticket missing non-empty verificationCommands\[\]/);
    assert.match(res.out, /Concurrent IN_PROGRESS ownedFiles overlap/);

    // Stub BACKLOG ticket missing scope/AC/verificationCommands MUST fail sync-ledger.mjs
    writeLedger(repo, {
      project: "demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false },
      gates: [{ id: "G-1", status: "PENDING" }],
      tickets: [
        { id: "B-1", title: "Stub backlog", type: "task", status: "BACKLOG", points: 1, gateId: null, parentId: null, description: "Too short" },
      ],
    });
    const stubBacklog = run("node", [SYNC_LEDGER, "--repo", repo], repo);
    assert.equal(stubBacklog.code, 1, stubBacklog.out);
    assert.match(stubBacklog.out, /BACKLOG ticket missing Scrum priority/);
    assert.match(stubBacklog.out, /BACKLOG ticket missing substantive description/);
    assert.match(stubBacklog.out, /BACKLOG ticket missing non-empty scope\[\]/);
    assert.match(stubBacklog.out, /BACKLOG ticket missing non-empty acceptanceCriteria\[\]/);
    assert.match(stubBacklog.out, /BACKLOG ticket missing non-empty verificationCommands\[\]/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("check-gate.mjs G-1 rejects false-positive search.test.ts and enforces 3 audit tickets, rulesMatrix, findings, security audit, and committed ArchitectureTest.java", () => {
  const repo = createTempGitRepo();
  try {
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.mkdirSync(path.join(repo, ".cto-memory/shared"), { recursive: true });
    fs.mkdirSync(path.join(repo, ".cto-memory/reports"), { recursive: true });
    fs.writeFileSync(
      path.join(repo, ".cto-memory/shared/project-context.md"),
      "# Project Context\n\n## Code Roots, CI & Strictness Audit\nScanned src/ and CI workflows; npm audit verified 0 high vulnerabilities. Audited strict contracts and anti-patterns (enums, exhaustive switch). Documentation & Doc-Audit checked across 5 axes.\n",
    );
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/audit-security.md"),
      "# Security Audit\n\nVerified auth boundaries, dependency audit, and trust boundaries across all production roots.\n",
    );
    fs.writeFileSync(path.join(repo, "src/search.test.ts"), "export const x = 1;\n");
    run("git", ["add", "src/search.test.ts"], repo);
    run("git", ["commit", "-m", "add search test"], repo);

    writeLedger(repo, {
      project: "demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false },
      rulesMatrix: [{ rule: "Layer isolation", status: "GAP" }],
      findings: [{ id: "F-1", area: "Documentation & Context", finding: "Missing ATL test", horizon: "Now", status: "OPEN", ticketId: "T-01" }],
      gates: [{ id: "G-1", status: "PENDING", initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T12:00:00Z" }],
      tickets: [
        makeTicket({ id: "T-01", type: "audit", gateId: "G-1", expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] }),
        makeTicket({ id: "T-02", type: "audit", gateId: "G-1", expectedArtifacts: [".cto-memory/reports/audit-security.md"], artifacts: [".cto-memory/reports/audit-security.md"] }),
        makeTicket({ id: "T-03", type: "audit", gateId: "G-1", expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);

    // Must FAIL because search.test.ts is NOT an ATL test and baselineSha is missing
    const failRes = run("node", [CHECK_GATE, "G-1", "--repo", repo], repo);
    assert.equal(failRes.code, 1, failRes.out);
    assert.match(failRes.out, /\[FAIL\] ATL fitness test exists/);
    assert.match(failRes.out, /\[FAIL\] G-1 gates\[G-1\]\.baselineSha recorded/);

    // Now add and commit PascalCase ArchitectureTest.java with @Test assertion and baselineSha -> must PASS
    fs.writeFileSync(path.join(repo, "src/ArchitectureTest.java"), "class ArchitectureTest { @Test void checkLayers() { assertTrue(true); } }\n");
    run("git", ["add", "src/ArchitectureTest.java"], repo);
    run("git", ["commit", "-m", "add ATL"], repo);
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();
    writeLedger(repo, {
      project: "demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false },
      rulesMatrix: [
        { rule: "Layer isolation", status: "ENFORCED" },
        { rule: "Strict contracts & zero any anti-patterns", status: "ENFORCED" },
      ],
      findings: [{ id: "F-1", area: "Documentation & Context", finding: "ATL added", horizon: "Now", status: "DONE", ticketId: "T-03" }],
      gates: [{ id: "G-1", status: "PENDING", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T12:00:00Z" }],
      tickets: [
        makeTicket({ id: "T-01", type: "audit", gateId: "G-1", expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] }),
        makeTicket({ id: "T-02", type: "audit", gateId: "G-1", expectedArtifacts: [".cto-memory/reports/audit-security.md"], artifacts: [".cto-memory/reports/audit-security.md"] }),
        makeTicket({ id: "T-03", type: "audit", gateId: "G-1", expectedArtifacts: ["src/ArchitectureTest.java"], artifacts: ["src/ArchitectureTest.java"] }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);

    const passRes = run("node", [CHECK_GATE, "G-1", "--repo", repo], repo);
    assert.equal(passRes.code, 0, passRes.out);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("check-gate.mjs G-3 enforces typed multiline LEGACY_ALLOWLIST anti-cheat and per-project solution tsconfig", () => {
  const repo = createTempGitRepo();
  try {
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.mkdirSync(path.join(repo, "server"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src/app.ts"), "export const app = 1;\n");
    fs.writeFileSync(path.join(repo, "src/app.test.ts"), "export const t = 1;\n");
    fs.writeFileSync(path.join(repo, "server/index.ts"), "export const srv = 1;\n");
    fs.writeFileSync(path.join(repo, "tsconfig.json"), JSON.stringify({
      files: [],
      references: [{ path: "./tsconfig.app.json" }, { path: "./tsconfig.server.json" }],
    }));
    fs.writeFileSync(path.join(repo, "tsconfig.app.json"), JSON.stringify({
      include: ["src"],
      exclude: ["server", "**/*.test.ts"],
    }));
    fs.writeFileSync(path.join(repo, "tsconfig.server.json"), JSON.stringify({
      include: ["server"],
    }));

    // Commit G-1 ATL baseline with typed multiline allowlist
    const atlPath = path.join(repo, "src/architecture.test.ts");
    fs.writeFileSync(atlPath, 'export const LEGACY_ALLOWLIST: string[] =\n  ["src/legacy.ts"] as const;\n');
    run("git", ["add", "."], repo);
    run("git", ["commit", "-m", "g1 baseline"], repo);
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();

    fs.mkdirSync(path.join(repo, "docs"), { recursive: true });
    fs.writeFileSync(path.join(repo, "docs/SPEC.md"), "# Spec\n- FR-1: Core backend endpoint behavior verified.\n");
    writeLedger(repo, {
      project: "demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-05T12:00:00Z" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "T-10", gateId: "G-3", frIds: ["FR-1"], parallelGroup: "b1", ownedFiles: ["src/app.ts"], expectedArtifacts: ["src/app.ts"], artifacts: ["src/app.ts"] }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);

    // Solution-style tsconfig with per-project exclude + clean allowlist -> PASS
    const passRes = run("node", [CHECK_GATE, "G-3", "--repo", repo], repo);
    assert.equal(passRes.code, 0, passRes.out);

    // Smuggle a new entry into typed multiline LEGACY_ALLOWLIST -> MUST FAIL
    fs.writeFileSync(atlPath, 'export const LEGACY_ALLOWLIST: string[] =\n  ["src/legacy.ts", "src/new-cheat.ts"] as const;\n');
    const cheatRes = run("node", [CHECK_GATE, "G-3", "--repo", repo], repo);
    assert.equal(cheatRes.code, 1, cheatRes.out);
    assert.match(cheatRes.out, /1 newly added allowlist entry/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("check-gate.mjs G-5 rejects NO-GO and REJECT even if ticket ID appears, and enforces feature branch", () => {
  const repo = createTempGitRepo("feat/g5-test");
  try {
    fs.appendFileSync(path.join(repo, ".git/info/exclude"), "\n/.cto-memory/\n");
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src/architecture.test.ts"), "export const LEGACY_ALLOWLIST = [];\n");
    run("git", ["add", "src/architecture.test.ts"], repo);
    run("git", ["commit", "-m", "atl baseline"], repo);
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();

    fs.mkdirSync(path.join(repo, ".cto-memory/reports"), { recursive: true });
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/cto-summary.html"), "<!doctype html><html><body>" + "x".repeat(120) + "</body></html>");
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/cto-summary-data.js"),
      `const EN = {
        title: "CTO Executive Summary Report",
        lenses: [
          { title: "Architecture", summary: "Hexagonal ports isolated cleanly.", info: { summary: "Architecture lens.", sections: [{ heading: "Details", bullets: ["Zero layer violations."] }] } },
          { title: "Security", summary: "Zero high vulnerabilities.", info: { summary: "Security lens.", sections: [{ heading: "Details", bullets: ["0 blockers, 0 majors."] }] } },
          { title: "Quality", summary: "Full automated coverage.", info: { summary: "Quality lens.", sections: [{ heading: "Details", bullets: ["All suites green."] }] } },
          { title: "Operations", summary: "CI gates enforced.", info: { summary: "Operations lens.", sections: [{ heading: "Details", bullets: ["Deterministic checks active."] }] } }
        ],
        sections: [
          { type: "kpi-strip", items: [{ label: "Tests", value: "10/10", info: { summary: "All automated verification suites passed cleanly.", sections: [{ heading: "Scope", bullets: ["Unit and ATL suites passed."] }] } }] },
          { type: "radar-scorecard", axes: [{ label: "Arch", before: 50, after: 90, info: { summary: "Architecture fitness improved.", sections: [{ heading: "Delta", bullets: ["ATL enforced in CI."] }] } }] },
          { type: "mermaid-tabs", tabs: [
            { id: "before", label: "Before", code: "flowchart LR\\n A-->B", commentary: [{ heading: "Before", bullets: ["Legacy state."] }] },
            { id: "after", label: "After", code: "flowchart LR\\n A-->C", commentary: [{ heading: "After", bullets: ["Clean boundaries."] }] },
            { id: "target", label: "Target", code: "flowchart LR\\n A-->D", commentary: [{ heading: "Target", bullets: ["Scalable target."] }] }
          ] },
          { type: "roadmap-phases", phases: [{ title: "Next", items: [{ id: "T-90", title: "Production launch" }] }] },
          { type: "time-budget", breakdown: [{ phase: "G-1", minutes: 5 }, { phase: "G-5", minutes: 5 }] },
          { type: "pipeline", steps: [{ id: "G-5", name: "Sign-off" }] },
          { type: "decision-log", items: [{ title: "ADR-1", summary: "Hexagonal ports isolated cleanly." }] }
        ]
      };
      window.__CTO_SUMMARY__ = EN;
      window.__CTO_SUMMARY_I18N__ = { en: EN };`,
    );
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/bar-raiser-report.md"),
      "Independent audit for T-99: Verdict: REJECT (NO-GO) due to 2 blockers.\n",
    );
    writeLedger(repo, {
      project: "demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-05T12:00:00Z" },
        { id: "G-3", status: "PASSED" },
        { id: "G-4", status: "PASSED" },
        { id: "G-5", status: "PENDING", hitlApprovedAt: "2026-12-05T12:20:00Z" },
      ],
      tickets: [
        makeTicket({ id: "T-90", status: "BACKLOG", gateId: null }),
        makeTicket({
          id: "T-99",
          type: "bar-raiser",
          gateId: "G-5",
          verdict: "GO",
          blockers: 0,
          majors: 0,
          expectedArtifacts: [".cto-memory/reports/bar-raiser-report.md"],
          artifacts: [".cto-memory/reports/bar-raiser-report.md"],
        }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);

    // Must FAIL because report says REJECT / NO-GO even though T-99 appears
    const noGoRes = run("node", [CHECK_GATE, "G-5", "--repo", repo], repo);
    assert.equal(noGoRes.code, 1, noGoRes.out);
    assert.match(noGoRes.out, /\[FAIL\] Latest Bar-Raiser report saved & matches latest verdict/);

    // Update report to actual GO -> must PASS
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/bar-raiser-report.md"),
      "Independent audit result for T-99: Verdict: GO with 0 blockers and 0 majors across all checks.\n",
    );
    const goRes = run("node", [CHECK_GATE, "G-5", "--repo", repo], repo);
    assert.equal(goRes.code, 0, goRes.out);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("check-summary.mjs rejects lazy ...EN_DATA untranslated RU prose and missing Mermaid tabs", () => {
  const repo = createTempGitRepo("feat/summary-test");
  const CHECK_SUMMARY = path.join(KIT_DIR, "scripts/check-summary.mjs");
  try {
    fs.mkdirSync(path.join(repo, ".cto-memory/reports"), { recursive: true });
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/cto-summary.html"), "<!doctype html><html><body>" + "x".repeat(120) + "</body></html>");
    writeLedger(repo, {
      project: "demo",
      gates: [],
      tickets: [makeTicket({ id: "T-90", status: "BACKLOG", gateId: null })],
    });
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/cto-summary-data.js"),
      `const EN = {
        title: "Executive Summary Report for Production",
        sections: [
          { type: "kpi-strip", items: [{ label: "Tests", value: "10", info: { summary: "All automated unit and integration tests passed cleanly." } }] },
          { type: "radar-scorecard", axes: [{ label: "Arch", before: 50, after: 80 }] },
          { type: "mermaid-tabs", tabs: [{ id: "after", label: "After", code: "flowchart LR\\n A-->B", commentary: [{ heading: "Now", bullets: ["One tab only"] }] }] },
          { type: "roadmap-phases", phases: [{ title: "Next", items: [{ title: "Cloud DB" }] }] },
          { type: "time-budget", breakdown: [{ phase: "G-1", minutes: 5 }, { phase: "G-3", minutes: 10 }] },
          { type: "pipeline", steps: [{ id: "G-1", name: "Audit" }] },
          { type: "decision-log", items: [{ title: "ADR-1", summary: "Hexagonal ports chosen for clean separation." }] }
        ]
      };
      window.__CTO_SUMMARY__ = EN;
      window.__CTO_SUMMARY_I18N__ = { en: EN, es: { ...EN, title: "Resumen Ejecutivo CTO" } };`,
    );
    const badRes = run("node", [CHECK_SUMMARY, "--repo", repo], repo);
    assert.equal(badRes.code, 1, badRes.out);
    assert.match(badRes.out, /\[FAIL\] mermaid-tabs has 3 architecture views/);
    assert.match(badRes.out, /\[FAIL\] i18n parity \[es\]/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("check-gate.mjs G-1 & G-2 (hasWebUi) enforce UI/Design-System audit, UC-* journeys, self-contained HTML mockups, and UI contracts", () => {
  const repo = createTempGitRepo("feat/ui-intake");
  try {
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.mkdirSync(path.join(repo, "docs"), { recursive: true });
    fs.mkdirSync(path.join(repo, ".cto-memory/shared"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src/architecture.test.ts"), "export const LEGACY_ALLOWLIST = [];\ntest('atl', () => { expect(true).toBe(true); });\n");
    run("git", ["add", "src/architecture.test.ts"], repo);
    run("git", ["commit", "-m", "atl baseline"], repo);
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();

    // G-1 with dismissive mention "No stylesheet audit needed" and missing hitlApprovedAt -> FAIL
    fs.writeFileSync(path.join(repo, ".cto-memory/shared/project-context.md"), "# Project Context\nNo stylesheet audit needed.\n");
    fs.mkdirSync(path.join(repo, ".cto-memory/reports"), { recursive: true });
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/audit-security.md"), "# Security Audit\n\nAudited trust boundaries, auth, CORS, and supply-chain posture across all roots.\n");
    writeLedger(repo, {
      project: "demo-ui",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [{ id: "G-1", status: "PENDING" }, { id: "G-2", status: "PENDING" }],
      tickets: [
        makeTicket({ id: "T-01", type: "audit", gateId: "G-1", expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] }),
        makeTicket({ id: "T-02", gateId: "G-2", expectedArtifacts: ["docs/SPEC.md", "docs/ARCHITECTURE.md"], artifacts: ["docs/SPEC.md", "docs/ARCHITECTURE.md"] }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);

    const g1Fail = run("node", [CHECK_GATE, "G-1", "--repo", repo], repo);
    assert.equal(g1Fail.code, 1, g1Fail.out);
    assert.match(g1Fail.out, /\[FAIL\] UI & Design-System audit section recorded in project-context\.md/);
    assert.match(g1Fail.out, /\[FAIL\] G-1 Ledger Init HITL approved/);
    assert.match(g1Fail.out, /\[FAIL\] G-1 Audit & Backlog HITL approved/);
    assert.match(g1Fail.out, /\[FAIL\] G-1 has >= 3 atomic audit tickets/);
    assert.match(g1Fail.out, /\[FAIL\] G-1 Docs vs CI rulesMatrix\[\] populated/);

    // Add substantive ## UI & Design System + Code Roots/CI + 3 audit tickets + rulesMatrix + findings + baselineSha + HITL -> G-1 PASS
    fs.appendFileSync(path.join(repo, ".cto-memory/shared/project-context.md"), "\n## Code Roots, CI & Strictness\nAudited src/ and CI workflows, npm audit clean, Doc-Audit verified, strict contracts and anti-patterns checked.\n\n## UI & Design System\nUses src/scene/tokens.css variables and dedicated route stylesheets (like admin.css); zero inline styles.\n");
    writeLedger(repo, {
      project: "demo-ui",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      rulesMatrix: [{ rule: "No inline styles", status: "ENFORCED" }],
      findings: [
        { id: "F-1", area: "UI & Design System", finding: "Verified tokens.css", horizon: "Now", status: "DONE", ticketId: "T-01A" },
        { id: "F-2", area: "Documentation & Context", finding: "Doc audit verified", horizon: "Now", status: "DONE", ticketId: "T-01A" },
      ],
      gates: [{ id: "G-1", status: "PENDING", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" }, { id: "G-2", status: "PENDING" }],
      tickets: [
        makeTicket({ id: "T-01A", type: "audit", gateId: "G-1", expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] }),
        makeTicket({ id: "T-01B", type: "audit", gateId: "G-1", expectedArtifacts: [".cto-memory/reports/audit-security.md"], artifacts: [".cto-memory/reports/audit-security.md"] }),
        makeTicket({ id: "T-01C", type: "audit", gateId: "G-1", expectedArtifacts: ["src/architecture.test.ts"], artifacts: ["src/architecture.test.ts"] }),
        makeTicket({ id: "T-02", gateId: "G-2", expectedArtifacts: ["docs/SPEC.md", "docs/ARCHITECTURE.md"], artifacts: ["docs/SPEC.md", "docs/ARCHITECTURE.md"] }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);
    const g1Pass = run("node", [CHECK_GATE, "G-1", "--repo", repo], repo);
    assert.equal(g1Pass.code, 0, g1Pass.out);

    // G-2 with static stub mockup, missing second referenced mockup, missing edge cases/assumptions, and "inline styles are allowed" -> FAIL
    fs.writeFileSync(
      path.join(repo, "docs/SPEC.md"),
      [
        "# Spec",
        "## Feature Decomposition",
        "- F-1: Backend API",
        "- F-2: Settings Panel UI",
        "## Functional Requirements",
        "- FR-1: Save policy profile.",
        "## Non-Functional Requirements (NFR)",
        "- Latency < 200ms, light/dark token parity.",
        "## User Journeys",
        "- UC-1: Admin blocks rule on ?settings -> user triggers rule on / -> blocked & alert shown.",
        "## UI & Screen Specification",
        "- S-1: ?settings -> .cto-memory/reports/mockups/settings-panel.html",
        "- S-2: / -> .cto-memory/reports/mockups/app-home.html",
        "## Acceptance Criteria",
        "- AC-1: Given blocked rule, When user submits request, Then session blocks.",
      ].join("\n"),
    );
    fs.writeFileSync(
      path.join(repo, "docs/ARCHITECTURE.md"),
      "# Architecture\n\nClean hexagonal ports and adapters.\n".repeat(4) + "\n- **Order-of-Arrival & Enforcement Boundary:**\n",
    );
    fs.writeFileSync(
      path.join(repo, ".cto-memory/shared/contracts.md"),
      "## API\nGET /state\n## Persistence\nSQLite WAL\n## UI & Design-System Contract\nInline styles are allowed anywhere in React components.\n".repeat(2),
    );
    fs.mkdirSync(path.join(repo, ".cto-memory/reports/mockups"), { recursive: true });
    // Static stub without <style> or <script>
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/mockups/settings-panel.html"),
      "<!doctype html><html><head><title>Stub</title></head><body><main><button>Default</button></main></body></html>\n",
    );
    writeLedger(repo, {
      project: "demo-ui",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [{ id: "G-1", status: "PASSED", baselineSha }, { id: "G-2", status: "PENDING" }],
      tickets: [
        makeTicket({ id: "T-01", gateId: "G-1", expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] }),
        makeTicket({ id: "T-02", gateId: "G-2", expectedArtifacts: ["docs/SPEC.md", "docs/ARCHITECTURE.md"], artifacts: ["docs/SPEC.md", "docs/ARCHITECTURE.md"] }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);

    const g2Fail = run("node", [CHECK_GATE, "G-2", "--repo", repo], repo);
    assert.equal(g2Fail.code, 1, g2Fail.out);
    assert.match(g2Fail.out, /\[FAIL\] G-2 PM Intake Q&A ticket with product-owner\/user handoff/);
    assert.match(g2Fail.out, /\[FAIL\] G-2 Interactive Intake Q&A artifact with Pre-Intake Context & Gray Areas \/ Explicit Assumptions/);
    assert.match(g2Fail.out, /\[FAIL\] docs\/SPEC\.md documents Edge Cases, Anti-Goals & Known Non-Guarantees/);
    assert.match(g2Fail.out, /\[FAIL\] Interactive self-contained HTML mockup\(s\)/);
    assert.match(g2Fail.out, /app-home\.html\(missing\/too-small\)/);
    assert.match(g2Fail.out, /\[FAIL\] G-2 ledger ticket\(s\) attach all HTML mockup\(s\)/);
    assert.match(g2Fail.out, /\[FAIL\] Frozen contracts in \.cto-memory\/shared\/contracts\.md \(UI\+System\)/);

    // Populate valid self-contained interactive mockups + valid UI contract + intake Q&A (with assumptions) + Edge Cases + mockup attachment + HITL approval -> G-2 PASS
    const emptyTagsStub = "<!doctype html><html><head><title>Stub</title><style></style><script></script></head><body><main><img src=\"/logo.png\"/>" + "x".repeat(60) + "</main></body></html>\n";
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/mockups/settings-panel.html"), emptyTagsStub);
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/mockups/app-home.html"), emptyTagsStub);
    const g2EmptyStubFail = run("node", [CHECK_GATE, "G-2", "--repo", repo], repo);
    assert.equal(g2EmptyStubFail.code, 1, g2EmptyStubFail.out);
    assert.match(g2EmptyStubFail.out, /\[FAIL\] Interactive self-contained HTML mockup\(s\)/);
    assert.match(g2EmptyStubFail.out, /\[FAIL\] G-2 Spec & Mockups HITL approved/);

    // Verify empty Gray Areas heading, shadowed Rate Limits, one-way WAITING handoff, and partial 1/2 mockup attachment all FAIL G-2
    const validMockup = "<!doctype html><html><head><title>Mockup</title><style>:root{--panel:#fff;}body{background:var(--panel);}</style></head><body><main data-state=\"default\"><button onclick=\"setState('offline')\">Offline</button><script>function setState(s){document.querySelector('main').dataset.state=s;}</script></main></body></html>\n";
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/mockups/settings-panel.html"), validMockup);
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/mockups/app-home.html"), validMockup);
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/verification-plan.json"),
      JSON.stringify({
        authoredBy: "architect",
        useCases: [
          {
            id: "UC-1",
            externalDeps: [],
            plannedVerificationMode: "browser-fixture-replay",
            requiresUiVisual: true,
            testabilityEnabler: "Local HTTP server + deterministic UI test harness",
          },
          {
            id: "UC-2",
            externalDeps: [],
            plannedVerificationMode: "browser-fixture-replay",
            requiresUiVisual: true,
            testabilityEnabler: "Local HTTP server + deterministic UI test harness",
          },
        ],
      }, null, 2),
    );
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/intake-qa.md"),
      "# Intake Q&A\n\n## Questions & Answers\n- **Q1 (Scope):** Which features are Now?\n  - **Answer:** F-1 and F-2.\n\n## Gray Areas & Explicit Assumptions\n",
    );
    fs.writeFileSync(
      path.join(repo, "docs/SPEC.md"),
      [
        "# Spec",
        "## Feature Decomposition",
        "- F-1: Backend API",
        "- F-2: Settings Panel UI",
        "## Functional Requirements",
        "- FR-1: Save policy profile.",
        "## Non-Functional Requirements (NFR)",
        "### Rate Limits",
        "- Maximum 60 requests per minute per client IP address.",
        "## User Journeys",
        "- UC-1: Admin blocks rule on ?settings -> user triggers rule on / -> blocked & alert shown.",
        "## UI & Screen Specification",
        "- S-1: ?settings -> .cto-memory/reports/mockups/settings-panel.html",
        "- S-2: / -> .cto-memory/reports/mockups/app-home.html",
        "## Acceptance Criteria",
        "- AC-1: Given blocked rule, When user submits request, Then session blocks.",
      ].join("\n"),
    );
    fs.writeFileSync(
      path.join(repo, ".cto-memory/shared/contracts.md"),
      "## API\nGET /state returns JSON snapshot.\n## Persistence\nSQLite WAL mode with atomic writes.\n## UI & Design-System Contract\nNo inline styles are allowed; reuse tokens.css and dedicated settings.css stylesheet.\n",
    );
    writeLedger(repo, {
      project: "demo-ui",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [{ id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" }, { id: "G-2", status: "PENDING", hitlApprovedAt: "2026-12-05T12:00:00Z" }],
      tickets: [
        makeTicket({ id: "T-01", gateId: "G-1", expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] }),
        makeTicket({
          id: "T-01B",
          type: "intake",
          gateId: "G-2",
          expectedArtifacts: [".cto-memory/reports/intake-qa.md"],
          artifacts: [".cto-memory/reports/intake-qa.md"],
          handoffs: [{ from: "product-manager", to: "product-owner", status: "WAITING" }],
        }),
        makeTicket({
          id: "T-02",
          gateId: "G-2",
          mockupPath: ".cto-memory/reports/mockups/settings-panel.html",
          expectedArtifacts: ["docs/SPEC.md", "docs/ARCHITECTURE.md", ".cto-memory/reports/mockups/settings-panel.html"],
          artifacts: ["docs/SPEC.md", "docs/ARCHITECTURE.md", ".cto-memory/reports/mockups/settings-panel.html"],
        }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);
    const g2EdgeBypassFail = run("node", [CHECK_GATE, "G-2", "--repo", repo], repo);
    assert.equal(g2EdgeBypassFail.code, 1, g2EdgeBypassFail.out);
    assert.match(g2EdgeBypassFail.out, /\[FAIL\] G-2 PM Intake Q&A ticket with product-owner\/user handoff/);
    assert.match(g2EdgeBypassFail.out, /\[FAIL\] G-2 Interactive Intake Q&A artifact with Pre-Intake Context & Gray Areas \/ Explicit Assumptions/);
    assert.match(g2EdgeBypassFail.out, /\[FAIL\] docs\/SPEC\.md documents Edge Cases, Anti-Goals & Known Non-Guarantees/);
    assert.match(g2EdgeBypassFail.out, /\[FAIL\] docs\/ARCHITECTURE\.md filled \(>= 10 lines\) with Order-of-Arrival \/ Enforcement Boundary/);
    assert.match(g2EdgeBypassFail.out, /\[FAIL\] G-2 ledger ticket\(s\) attach all HTML mockup\(s\).*app-home\.html/);

    fs.writeFileSync(
      path.join(repo, "docs/ARCHITECTURE.md"),
      "# Architecture\n\nClean hexagonal ports and adapters.\n".repeat(4) + "\n- **Order-of-Arrival & Enforcement Boundary:** Reactive post-event moderation after chunk delivery; pre-delivery buffering is deferred.\n",
    );

    fs.writeFileSync(
      path.join(repo, "docs/SPEC.md"),
      [
        "# Spec",
        "## Feature Decomposition",
        "- F-1: Backend API",
        "- F-2: Settings Panel UI",
        "## Functional Requirements",
        "- FR-1: Save policy profile.",
        "## Non-Functional Requirements (NFR)",
        "- Latency < 200ms, light/dark token parity.",
        "## User Journeys",
        "- UC-1: Admin blocks rule on ?settings -> user triggers rule on / -> blocked & alert shown.",
        "## UI & Screen Specification",
        "- S-1: ?settings -> .cto-memory/reports/mockups/settings-panel.html",
        "- S-2: / -> .cto-memory/reports/mockups/app-home.html",
        "## Acceptance Criteria",
        "- AC-1: Given blocked rule, When user submits request, Then session blocks.",
        "## Edge Cases, Anti-Goals & Known Non-Guarantees (Limits)",
        "- Anti-Goals: Do not add blocking latency to live streaming.",
        "- Hard Guarantees vs. Non-Guarantees: Post-event text filters are reactive and cannot guarantee pre-delivery blocking when upstream streams directly.",
      ].join("\n"),
    );
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/intake-brief.json"),
      JSON.stringify({
        authoredBy: "product-manager",
        intakeTicketId: "T-01B",
        round: 1,
        contextBrief: "Repo audit confirmed zero runtime deps, existing CSS token architecture (tokens.css), and direct upstream streaming boundaries; questions below lock product scope, UX, privacy, NFRs, and timebox.",
        featuresDraft: [
          { id: "F-1", name: "Backend Policy API", surface: "backend" },
          { id: "F-2", name: "Settings Panel UI", surface: "ui" },
        ],
        grayAreas: ["Upstream stream delivers chunks directly; reactive post-event stop cannot guarantee pre-delivery blocking."],
        coverageAxes: {
          scopeAndUseCases: ["Q1"],
          uiUxAndAccess: ["Q2"],
          dataPrivacyRetention: ["Q3"],
          nfrSlaAndFailMode: ["Q4"],
          constraintsAndTimebox: ["Q5"],
        },
        questions: [
          { id: "Q1", axis: "scopeAndUseCases", why: "Defines MVP feature boundary vs deferred scope.", prompt: "Which features and user journeys belong in Now?", options: ["(Recommended) F-1 API + F-2 Settings Panel", "F-1 API only"] },
          { id: "Q2", axis: "uiUxAndAccess", why: "Settings Panel touches live UI and requires explicit state & access rules.", prompt: "Which UI states and access controls are required on Settings Panel?", options: ["(Recommended) All 6 states + local PIN lock", "All 6 states, no PIN in MVP"] },
          { id: "Q3", axis: "dataPrivacyRetention", why: "User-facing logs need explicit retention TTL and erasure behavior.", prompt: "How should stored alerts be scrubbed and erased?", options: ["(Recommended) Scrub PII + one-click atomic reset", "Keep raw logs locally"] },
          { id: "Q4", axis: "nfrSlaAndFailMode", why: "Direct streaming requires explicit timeout and fail-closed/fail-open semantics.", prompt: "What fail-mode should apply when async checks time out?", options: ["(Recommended) Fail-closed local fallback", "Fail-open allow"] },
          { id: "Q5", axis: "constraintsAndTimebox", why: "Keeps sprint delivery predictable with zero runtime dependency bloat.", prompt: "What is the target timebox and dependency constraint?", options: ["(Recommended) Single sprint, zero new runtime deps", "Multi-sprint with new infra"] },
        ],
        explicitAssumptions: [
          { id: "A1", statement: "Upstream stream delivers chunks directly; reactive post-event stop is accepted for MVP.", requiresConfirmation: true },
        ],
        techDebtTriageOwner: "product-manager",
      }, null, 2),
    );
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/verification-plan.json"),
      JSON.stringify({
        authoredBy: "architect",
        useCases: [
          {
            id: "UC-1",
            externalDeps: [],
            plannedVerificationMode: "browser-fixture-replay",
            requiresUiVisual: true,
            testabilityEnabler: "Local HTTP server + deterministic UI test harness",
          },
          {
            id: "UC-2",
            externalDeps: [],
            plannedVerificationMode: "browser-fixture-replay",
            requiresUiVisual: true,
            testabilityEnabler: "Local HTTP server + deterministic UI test harness",
          },
        ],
      }, null, 2),
    );
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/intake-qa.md"),
      "# Intake Q&A\n\n## Pre-Intake Context Brief\nRepo audit confirmed zero runtime deps, CSS token architecture, and direct upstream streaming; questions below resolve scope and trade-offs.\n\n## Questions & Answers\n- **Q1 (Scope):** Which features are Now?\n  - **Answer:** F-1 backend API and F-2 Settings Panel UI; auth is Next.\n- **Q2 (UX):** Required states?\n  - **Answer:** default, loading, empty, error, offline, confirm-delete.\n- **Q3 (Privacy):** Scrubbing and erasure?\n  - **Answer:** Scrub PII before storage and provide atomic one-click Reset.\n- **Q4 (NFR):** Fail-mode on timeout?\n  - **Answer:** Fail-closed local deterministic fallback.\n- **Q5 (Timebox):** Target delivery window?\n  - **Answer:** Single sprint with zero new runtime npm dependencies.\n\n## Explicit Assumptions & Gray Areas\n- **A1:** Upstream stream delivers chunks directly; reactive post-event stop is accepted for MVP.\n",
    );
    const intakeTicket = makeTicket({
      id: "T-01B",
      type: "intake",
      gateId: "G-2",
      expectedArtifacts: [".cto-memory/reports/intake-qa.md"],
      artifacts: [".cto-memory/reports/intake-qa.md"],
      handoffs: [
        { from: "product-manager", to: "product-owner", status: "DONE", evidence: "Questions posted", at: "2026-12-06T10:00:00Z" },
        { from: "product-owner", to: "product-manager", status: "ANSWERED", evidence: "Answers recorded in intake-qa.md", at: "2026-12-06T10:01:00Z" },
      ],
    });
    writeLedger(repo, {
      project: "demo-ui",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [{ id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" }, { id: "G-2", status: "PENDING", hitlApprovedAt: "2026-12-05T12:00:00Z" }],
      tickets: [
        makeTicket({ id: "T-01", gateId: "G-1", expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] }),
        intakeTicket,
        makeTicket({
          id: "T-02",
          gateId: "G-2",
          mockupPath: ".cto-memory/reports/mockups/settings-panel.html",
          expectedArtifacts: ["docs/SPEC.md", "docs/ARCHITECTURE.md", ".cto-memory/reports/mockups/settings-panel.html", ".cto-memory/reports/mockups/app-home.html"],
          artifacts: ["docs/SPEC.md", "docs/ARCHITECTURE.md", ".cto-memory/reports/mockups/settings-panel.html", ".cto-memory/reports/mockups/app-home.html"],
        }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);
    const g2Pass = run("node", [CHECK_GATE, "G-2", "--repo", repo], repo);
    assert.equal(g2Pass.code, 0, g2Pass.out);

    // Backend-only change in Web UI repo (uiScreensChanged: false) keeping templates/SPEC.md header -> MUST PASS G-2
    fs.writeFileSync(
      path.join(repo, "docs/SPEC.md"),
      [
        "# Spec",
        "## 2. Feature Decomposition",
        "| Feature ID | Name | Surface (`backend/infra` | `user-facing UI`) | Scope (`Now` | `Next`) |",
        "|---|---|---|---|",
        "| **F-1** | Local SQLite API | `backend/infra` | `Now` |",
        "## 3. Functional Requirements",
        "- FR-1: Persist state in SQLite.",
        "## 4. Non-Functional Requirements (NFR)",
        "- Latency < 50ms, WAL mode.",
        "## 5. User Journeys",
        "- UC-1: Client calls POST /state and receives persisted snapshot.",
        "## 7. Acceptance Criteria",
        "- AC-1: Given server running, When POST /state, Then 200 OK.",
        "## 8. Edge Cases, Anti-Goals & Known Non-Guarantees (Limits)",
        "- Anti-Goals: Never block read path on background compaction. Non-Guarantee: Local SQLite is single-node only.",
      ].join("\n"),
    );
    writeLedger(repo, {
      project: "demo-ui",
      projectProfile: { track: "B", hasWebUi: true, uiScreensChanged: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [{ id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" }, { id: "G-2", status: "PENDING", hitlApprovedAt: "2026-12-05T12:00:00Z" }],
      tickets: [
        makeTicket({ id: "T-01", gateId: "G-1", expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] }),
        intakeTicket,
        makeTicket({ id: "T-02", gateId: "G-2", expectedArtifacts: ["docs/SPEC.md", "docs/ARCHITECTURE.md"], artifacts: ["docs/SPEC.md", "docs/ARCHITECTURE.md"] }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);
    const g2BackendOnly = run("node", [CHECK_GATE, "G-2", "--repo", repo], repo);
    assert.equal(g2BackendOnly.code, 0, g2BackendOnly.out);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("check-gate.mjs G-3 enforces FR/UC traceability, HITL approval, inline style={...} anti-cheat, and hasWebUi=false diff check", () => {
  const repo = createTempGitRepo("feat/g3-ui-cheat");
  try {
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.mkdirSync(path.join(repo, "docs"), { recursive: true });
    fs.mkdirSync(path.join(repo, ".cto-memory/shared"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src/architecture.test.ts"), "export const LEGACY_ALLOWLIST = [];\n");
    fs.writeFileSync(
      path.join(repo, "docs/SPEC.md"),
      "# Spec\n- FR-1: Save\n- FR-2: Block\n- UC-1: Save profile\n- UC-2: Cross-page block\n## 8. Out of Scope\n- UC-9: Admin export\n",
    );
    fs.writeFileSync(
      path.join(repo, ".cto-memory/shared/contracts.md"),
      "## API\nGET /state\n## Persistence\nSQLite\n## UI & Design-System Contract\nReuse tokens.css and dedicated stylesheets.\n",
    );
    run("git", ["add", "src/architecture.test.ts", "docs/SPEC.md"], repo);
    run("git", ["commit", "-m", "g1 baseline"], repo);
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();

    // Uncommitted UI file containing mixed CSS-var + color inline style bypass, missing FR-2/UC-2, and missing G-2 HITL approval -> FAIL
    fs.writeFileSync(path.join(repo, "src/SettingsPanel.tsx"), 'export function SettingsPanel() { return <div style={{ "--x": "1", color: "red" }}>Hi</div>; }\n');

    writeLedger(repo, {
      project: "demo-ui",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z" },
        { id: "G-2", status: "PASSED" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [
        makeTicket({
          id: "T-10",
          gateId: "G-3",
          frIds: ["FR-1"],
          ucIds: ["UC-1"],
          ownedFiles: ["src/SettingsPanel.tsx"],
          expectedArtifacts: ["src/SettingsPanel.tsx"],
          artifacts: ["src/SettingsPanel.tsx"],
        }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);

    const g3Fail = run("node", [CHECK_GATE, "G-3", "--repo", repo], repo);
    assert.equal(g3Fail.code, 1, g3Fail.out);
    assert.match(g3Fail.out, /\[FAIL\] All SPEC FR-\* requirements traced to G-3 tickets.*Unmapped FR\(s\): FR-2/);
    assert.match(g3Fail.out, /\[FAIL\] All SPEC UC-\* journeys traced to G-3 tickets.*Unmapped UC\(s\): UC-2/);
    assert.match(g3Fail.out, /\[FAIL\] Prior G-2 Spec & Mockups HITL verified/);
    assert.match(g3Fail.out, /\[FAIL\] UI Design-System Anti-Cheat: zero newly added inline style=\{\{\.\.\.\}\}/);

    // Trying to bypass UI gates by setting hasWebUi: false while .tsx is modified -> MUST FAIL
    writeLedger(repo, {
      project: "demo-ui",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-05T12:00:00Z" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [
        makeTicket({
          id: "T-10",
          gateId: "G-3",
          frIds: ["FR-1", "FR-2"],
          ucIds: ["UC-1", "UC-2"],
          ownedFiles: ["src/SettingsPanel.tsx"],
          expectedArtifacts: ["src/SettingsPanel.tsx"],
          artifacts: ["src/SettingsPanel.tsx"],
        }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);
    const g3BypassFail = run("node", [CHECK_GATE, "G-3", "--repo", repo], repo);
    assert.equal(g3BypassFail.code, 1, g3BypassFail.out);
    assert.match(g3BypassFail.out, /\[FAIL\] Anti-Cheat: hasWebUi=false matches git diff/);

    // Replace inline style with stylesheet class + allowed CSS custom property only, map FR-2/UC-2, and set hitlApprovedAt -> PASS
    fs.writeFileSync(
      path.join(repo, "src/SettingsPanel.tsx"),
      'export function SettingsPanel() { return <div className="panel" style={{ "--progress": "50%" }}>Hi</div>; }\n',
    );
    run("git", ["add", "src/SettingsPanel.tsx"], repo);
    run("git", ["commit", "-m", "use stylesheet class and css var"], repo);
    writeLedger(repo, {
      project: "demo-ui",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-05T12:00:00Z" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [
        makeTicket({
          id: "T-10",
          gateId: "G-3",
          frIds: ["FR-1", "FR-2"],
          ucIds: ["UC-1", "UC-2"],
          mockupPath: "N/A",
          ownedFiles: ["src/SettingsPanel.tsx"],
          expectedArtifacts: ["src/SettingsPanel.tsx"],
          artifacts: ["src/SettingsPanel.tsx"],
        }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);
    const g3Pass = run("node", [CHECK_GATE, "G-3", "--repo", repo], repo);
    assert.equal(g3Pass.code, 0, g3Pass.out);

    // Track A UI bugfix in Web UI repo does NOT deadlock on missing G-2 hitlApprovedAt
    writeLedger(repo, {
      project: "demo-ui",
      projectProfile: { track: "A", hasWebUi: true, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "SKIPPED" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [
        makeTicket({
          id: "T-11",
          gateId: "G-3",
          ownedFiles: ["src/SettingsPanel.tsx"],
          expectedArtifacts: ["src/SettingsPanel.tsx"],
          artifacts: ["src/SettingsPanel.tsx"],
        }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);
    const g3TrackAPass = run("node", [CHECK_GATE, "G-3", "--track", "A", "--repo", repo], repo);
    assert.equal(g3TrackAPass.code, 0, g3TrackAPass.out);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("check-gate.mjs G-4 (hasWebUi) rejects fake PNGs, negated/contradictory UC-*, and Visual Acceptance FAIL; accepts benign safety/negated prose", () => {
  const repo = createTempGitRepo("feat/g4-uc-test");
  try {
    fs.appendFileSync(path.join(repo, ".git/info/exclude"), "\n/.cto-memory/\n");
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.mkdirSync(path.join(repo, "docs"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src/architecture.test.ts"), "export const LEGACY_ALLOWLIST = [];\n");
    fs.writeFileSync(
      path.join(repo, "docs/SPEC.md"),
      "# Spec\n- FR-1: Safety\n- NFR: Fast\n- UC-1: Save profile\n- UC-2: Cross-page block flow\n- AC-1: Given X When Y Then Z\n\n## 8. Out of Scope\n- UC-9: Deferred admin export\n",
    );
    run("git", ["add", "."], repo);
    run("git", ["commit", "-m", "baseline"], repo);
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();

    fs.mkdirSync(path.join(repo, ".cto-memory/reports/screenshots"), { recursive: true });
    // Fake 9-byte non-PNG file
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/screenshots/ui.png"), "PNG_BYTES");
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/security-report.md"), "# Security Red-Team Report\n\nVerdict: PASS. Verified CORS, input validation, PII scrubbing, and fail-closed boundaries with 0 blockers and 0 majors.\n");
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/review-report.md"), "# Independent Code Review\n\nVerdict: PASS. Verified SOLID/DRY, strict contracts & anti-pattern hygiene, architecture boundaries, test coverage, and zero inline styles with 0 blockers and 0 majors.\n");
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/retrospective.md"), "# Milestone Retrospective\n\nCompleted T-10..T-13 cleanly; key lesson is to enforce contract schemas early and track deferred backlog items explicitly.\n");
    // Adversarial report: plain bullet UC-1 with indented FAIL, UC-2 contradictory PASS+FAIL, Visual Acceptance "Unable to pass"
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/e2e-report.md"),
      "# E2E Report\n- UC-1: overview verified\n  - Step 2: FAIL\n- UC-2: VERIFIED overview\n| UC-2 | Step 2 | FAIL |\n\n## Visual Acceptance\nUnable to pass visual acceptance; never verified against mockup.\n",
    );

    writeLedger(repo, {
      project: "demo-ui",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-05T12:00:00Z" },
        { id: "G-3", status: "PASSED" },
        { id: "G-4", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "T-10", type: "e2e", gateId: "G-4", expectedArtifacts: [".cto-memory/reports/screenshots/ui.png", ".cto-memory/reports/e2e-report.md"], artifacts: [".cto-memory/reports/screenshots/ui.png", ".cto-memory/reports/e2e-report.md"] }),
        makeTicket({ id: "T-11", type: "security", gateId: "G-4", verdict: "PASS", blockers: 0, majors: 0, expectedArtifacts: [".cto-memory/reports/security-report.md"], artifacts: [".cto-memory/reports/security-report.md"] }),
        makeTicket({ id: "T-12", type: "review", gateId: "G-4", blockers: 0, majors: 0, expectedArtifacts: [".cto-memory/reports/review-report.md"], artifacts: [".cto-memory/reports/review-report.md"] }),
        makeTicket({ id: "T-13", type: "retrospective", gateId: "G-4", expectedArtifacts: [".cto-memory/reports/retrospective.md"], artifacts: [".cto-memory/reports/retrospective.md"] }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);

    const g4Fail = run("node", [CHECK_GATE, "G-4", "--repo", repo], repo);
    assert.equal(g4Fail.code, 1, g4Fail.out);
    assert.match(g4Fail.out, /\[FAIL\] Live E2E ticket with verified visual artifact/);
    assert.match(g4Fail.out, /\[FAIL\] Live E2E report covers all SPEC UC-\* flows & Visual Acceptance.*Uncovered\/failing UC\(s\): UC-1, UC-2/);

    // Write real PNG magic header (>= 64 bytes), multi-line UC-2 PASS, but keep Visual Acceptance "Unable to pass" -> MUST STILL FAIL
    const fakeValidPng = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 0x01)]);
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/screenshots/ui.png"), fakeValidPng);
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/e2e-report.md"),
      "# E2E Report\n- UC-1: PASS (profile saved & reloaded)\n\n### UC-2: Cross-page block flow\n- Result: PASS — unsafe prompt rejected cleanly on / and alert shown on ?settings\n\n## Visual Acceptance\nUnable to pass visual acceptance.\n",
    );
    const g4VisFail = run("node", [CHECK_GATE, "G-4", "--repo", repo], repo);
    assert.equal(g4VisFail.code, 1, g4VisFail.out);
    assert.match(g4VisFail.out, /Visual Acceptance section reports FAIL\/mismatch\/regression/);

    // Benign negated & domain prose ("fail-closed", "block button", "0 failed assets", "no mismatch") -> MUST PASS
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/e2e-report.md"),
      "# E2E Report\n- UC-1: PASS (profile saved & reloaded with zero failed requests; fail-closed fallback active)\n\n### UC-2: Cross-page block flow\n- Result: PASS — unsafe prompt rejected on / and alert shown on ?settings\n\n## Visual Acceptance\nPASS: Rendered screenshots (block button, fail-closed banner) match approved mockup with 0 failed assets, no mismatch, zero regression, and no broken assets.\n",
    );
    const g4Pass = run("node", [CHECK_GATE, "G-4", "--repo", repo], repo);
    assert.equal(g4Pass.code, 0, g4Pass.out);

    // Valid WebM video artifact in .cto-memory/reports/videos/ linked in e2e ticket -> MUST PASS G-4
    fs.mkdirSync(path.join(repo, ".cto-memory/reports/videos"), { recursive: true });
    const fakeValidWebm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(64, 0x02)]);
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/videos/e2e-flow.webm"), fakeValidWebm);
    writeLedger(repo, {
      project: "demo-ui",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-05T12:00:00Z" },
        { id: "G-3", status: "PASSED" },
        { id: "G-4", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "T-10", type: "e2e", gateId: "G-4", expectedArtifacts: [".cto-memory/reports/e2e-report.md", ".cto-memory/reports/videos/e2e-flow.webm"], artifacts: [".cto-memory/reports/e2e-report.md", ".cto-memory/reports/videos/e2e-flow.webm"] }),
        makeTicket({ id: "T-11", type: "security", gateId: "G-4", verdict: "PASS", blockers: 0, majors: 0, expectedArtifacts: [".cto-memory/reports/security-report.md"], artifacts: [".cto-memory/reports/security-report.md"] }),
        makeTicket({ id: "T-12", type: "review", gateId: "G-4", blockers: 0, majors: 0, expectedArtifacts: [".cto-memory/reports/review-report.md"], artifacts: [".cto-memory/reports/review-report.md"] }),
        makeTicket({ id: "T-13", type: "retrospective", gateId: "G-4", expectedArtifacts: [".cto-memory/reports/retrospective.md"], artifacts: [".cto-memory/reports/retrospective.md"] }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);
    const g4VideoPass = run("node", [CHECK_GATE, "G-4", "--repo", repo], repo);
    assert.equal(g4VideoPass.code, 0, g4VideoPass.out);

    // Backend-only change in Web UI repo (uiScreensChanged: false) passes G-4 without screenshots/mockup parity
    writeLedger(repo, {
      project: "demo-ui",
      projectProfile: { track: "B", hasWebUi: true, uiScreensChanged: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-05T12:00:00Z" },
        { id: "G-3", status: "PASSED" },
        { id: "G-4", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "T-10", type: "e2e", gateId: "G-4", expectedArtifacts: [".cto-memory/reports/e2e-report.md"], artifacts: [".cto-memory/reports/e2e-report.md"] }),
        makeTicket({ id: "T-11", type: "security", gateId: "G-4", verdict: "PASS", blockers: 0, majors: 0, expectedArtifacts: [".cto-memory/reports/security-report.md"], artifacts: [".cto-memory/reports/security-report.md"] }),
        makeTicket({ id: "T-12", type: "review", gateId: "G-4", blockers: 0, majors: 0, expectedArtifacts: [".cto-memory/reports/review-report.md"], artifacts: [".cto-memory/reports/review-report.md"] }),
        makeTicket({ id: "T-13", type: "retrospective", gateId: "G-4", expectedArtifacts: [".cto-memory/reports/retrospective.md"], artifacts: [".cto-memory/reports/retrospective.md"] }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);
    const g4BackendOnly = run("node", [CHECK_GATE, "G-4", "--repo", repo], repo);
    assert.equal(g4BackendOnly.code, 0, g4BackendOnly.out);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("templates/ledger-viewer.html supports clickable image lightbox, inline video, HTML mockups, and glob/XSS safety", () => {
  const viewerHtml = fs.readFileSync(path.join(KIT_DIR, "templates/ledger-viewer.html"), "utf8");
  assert.match(viewerHtml, /id="media-lightbox"/);
  assert.match(viewerHtml, /<video class="media-video" controls/);

  // Behavioral VM check on ledger-viewer.html helper functions
  const scriptMatch = viewerHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, "Missing inline script in ledger-viewer.html");
  const helperCode = scriptMatch[1].slice(0, scriptMatch[1].indexOf("function loadJson"));
  const sandbox = { location: { protocol: "file:" }, document: { getElementById: () => ({ innerHTML: "", open: false, showModal() {} }) } };
  vm.runInNewContext(`${helperCode}\nthis._exp = { resolveArtifactHref, renderItemChips, renderVisualArtifacts, esc };`, sandbox);
  const { resolveArtifactHref, renderItemChips, renderVisualArtifacts } = sandbox._exp;

  assert.equal(resolveArtifactHref(".cto-memory/reports/screenshots/ui.png"), "./screenshots/ui.png");
  assert.equal(resolveArtifactHref("docs/SPEC.md"), "../../docs/SPEC.md");
  assert.equal(resolveArtifactHref("data:text/html,<script>alert(1)</script>"), "#");
  assert.equal(resolveArtifactHref("//evil.example/a.png"), "#");
  assert.equal(resolveArtifactHref(".cto-memory/reports/screenshots/*.png"), "#");

  // Globs in expectedArtifacts must NOT render broken visual cards or clickable links
  const globVisuals = renderVisualArtifacts({
    expectedArtifacts: [".cto-memory/reports/screenshots/*.png", "./.cto-memory/reports/mockups/a.html"],
    artifacts: [".cto-memory/reports/mockups/a.html", ".cto-memory/reports/videos/demo.webm"],
  });
  assert.doesNotMatch(globVisuals, /\*\.png/);
  assert.match(globVisuals, /Open Interactive Mockup/);
  assert.match(globVisuals, /<video class="media-video" controls/);
  assert.equal((globVisuals.match(/mockups\/a\.html/g) || []).length > 0, true);
  assert.doesNotMatch(renderItemChips([".cto-memory/reports/screenshots/*.png"]), /href=/);
  assert.match(viewerHtml, /URLSearchParams\(location\.search\)\.get\("ticket"\)/);
  assert.match(viewerHtml, /renderRequiredChain/);
});

test("cto-flow.mjs enforces mandatory requiredChain[] handoffs, HITL approvals, and Glass-Box Decision Journal", () => {
  const repo = createTempGitRepo("feat/flow-control");
  try {
    fs.appendFileSync(path.join(repo, ".git/info/exclude"), "\n/.cto-memory/\n");
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.mkdirSync(path.join(repo, "docs"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src/architecture.test.ts"), "export const LEGACY_ALLOWLIST = [];\n");
    fs.writeFileSync(path.join(repo, "src/app.ts"), "export const ok = true;\n");
    fs.writeFileSync(path.join(repo, "docs/SPEC.md"), "# Spec\n- FR-1: Full chain enforcement works.\n");
    run("git", ["add", "src/architecture.test.ts", "src/app.ts", "docs/SPEC.md"], repo);
    run("git", ["commit", "-m", "baseline"], repo);
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();

    // 1. Omitted or reversed or shortened requiredChain on G-3 code ticket MUST be rejected by sync-ledger.mjs
    const tOmitted = makeTicket({ id: "T-30", gateId: "G-3", type: "task", frIds: ["FR-1"], ownedFiles: ["src/app.ts"], expectedArtifacts: ["src/app.ts"], artifacts: ["src/app.ts"] });
    delete tOmitted.requiredChain;
    writeLedger(repo, {
      project: "flow-demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-06T10:00:00Z", hitlApprovedAt: "2026-12-06T10:02:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-06T10:05:00Z" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [tOmitted],
    });
    const omittedSync = run("node", [SYNC_LEDGER, "--repo", repo], repo);
    assert.equal(omittedSync.code, 1, omittedSync.out);
    assert.match(omittedSync.out, /missing mandatory requiredChain/);

    writeLedger(repo, {
      project: "flow-demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-06T10:00:00Z", hitlApprovedAt: "2026-12-06T10:02:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-06T10:05:00Z" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [
        makeTicket({
          id: "T-30",
          gateId: "G-3",
          type: "task",
          frIds: ["FR-1"],
          requiredChain: ["verifier", "reviewer", "builder", "project-manager"],
          ownedFiles: ["src/app.ts"],
          expectedArtifacts: ["src/app.ts"],
          artifacts: ["src/app.ts"],
        }),
      ],
    });
    const reversedSync = run("node", [SYNC_LEDGER, "--repo", repo], repo);
    assert.equal(reversedSync.code, 1, reversedSync.out);
    assert.match(reversedSync.out, /violates mandatory ordered floor/);

    // Direct check-gate.mjs invocation MUST also reject mandatory role floor violations even if ledger-data.js was synced manually
    const spoofedLedger = {
      project: "flow-demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-06T10:00:00Z", hitlApprovedAt: "2026-12-06T10:02:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-06T10:05:00Z" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [
        makeTicket({
          id: "T-30",
          gateId: "G-3",
          type: "task",
          frIds: ["FR-1"],
          requiredChain: ["bot1", "bot2"],
          handoffs: [{ from: "bot1", to: "bot2", status: "DONE", evidence: "fake", at: "2026-12-06T10:06:00Z" }],
          ownedFiles: ["src/app.ts"],
          expectedArtifacts: ["src/app.ts"],
          artifacts: ["src/app.ts"],
        }),
      ],
    };
    writeLedger(repo, spoofedLedger);
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/ledger-data.js"), `window.__LEDGER_DATA__ = ${JSON.stringify(spoofedLedger)};\n`);
    const directBypass = run("node", [CHECK_GATE, "G-3", "--repo", repo], repo);
    assert.equal(directBypass.code, 1, directBypass.out);
    assert.match(directBypass.out, /Mandatory role floor violated/);

    // 2. Deleted journal.json + path traversal (/etc/passwd) + FAILED handoff status MUST FAIL
    writeLedger(repo, {
      project: "flow-demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-06T10:00:00Z", hitlApprovedAt: "2026-12-06T10:02:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-06T10:05:00Z" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [
        makeTicket({
          id: "T-30",
          gateId: "G-3",
          type: "task",
          frIds: ["FR-1"],
          requiredChain: ["project-manager", "builder", "reviewer", "verifier", "project-manager"],
          handoffs: [{ from: "project-manager", to: "builder", status: "DONE", evidence: "Dispatched", at: "2026-12-06T10:06:00Z" }],
          ownedFiles: ["src/app.ts"],
          expectedArtifacts: ["/etc/passwd"],
          artifacts: ["/etc/passwd"],
        }),
      ],
    }, { skipJournal: true });
    fs.rmSync(path.join(repo, ".cto-memory/reports/journal.json"), { force: true });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);
    const deletedJournalGate = run("node", [CHECK_GATE, "G-3", "--repo", repo], repo);
    assert.equal(deletedJournalGate.code, 1, deletedJournalGate.out);
    assert.match(deletedJournalGate.out, /\[FAIL\] All G-3 expectedArtifacts non-empty & recorded/);
    assert.match(deletedJournalGate.out, /\[FAIL\] Glass-Box Decision Journal records G-3 reasoning & invoked skill/);

    // 3. Reject missing flag values, non-array --findings, FAILED handoff status, and out-of-order handoffs
    assert.equal(run("node", [CTO_FLOW, "record-step", "--gate", "G-3", "--title", "--skill", "skills/ticket-flow/SKILL.md", "--summary", "Valid summary text", "--repo", repo], repo).code, 1);
    assert.equal(run("node", [CTO_FLOW, "record-step", "--gate", "G-3", "--title", "Bad", "--skill", "skills/ticket-flow/SKILL.md", "--summary", "Valid summary text", "--findings", '"not-an-array"', "--repo", repo], repo).code, 1);
    assert.equal(run("node", [CTO_FLOW, "approve-hitl", "G-3", "--repo", repo], repo).code, 1);

    writeLedger(repo, {
      project: "flow-demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-06T10:00:00Z", hitlApprovedAt: "2026-12-06T10:02:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-06T10:05:00Z" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [
        makeTicket({
          id: "T-30",
          gateId: "G-3",
          type: "task",
          frIds: ["FR-1"],
          requiredChain: ["project-manager", "builder", "reviewer", "verifier", "project-manager"],
          handoffs: [{ from: "project-manager", to: "builder", status: "DONE", evidence: "Dispatched", at: "2026-12-06T10:06:00Z" }],
          ownedFiles: ["src/app.ts"],
          expectedArtifacts: ["src/app.ts"],
          artifacts: ["src/app.ts"],
        }),
      ],
    });
    // Strip G-3 reasoning-step entry while preserving prior G-1/G-2 HITL journal audit trail
    const prevJ = JSON.parse(fs.readFileSync(path.join(repo, ".cto-memory/reports/journal.json"), "utf8"));
    prevJ.entries = prevJ.entries.filter((e) => e.gateId !== "G-3");
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/journal.json"), JSON.stringify(prevJ, null, 2));

    // FAILED status and out-of-order handoff MUST be rejected
    assert.equal(run("node", [CTO_FLOW, "handoff", "T-30", "--from", "builder", "--to", "reviewer", "--status", "FAILED", "--evidence", "broken", "--repo", repo], repo).code, 1);
    const outOfOrder = run("node", [CTO_FLOW, "handoff", "T-30", "--from", "verifier", "--to", "project-manager", "--status", "DONE", "--evidence", "skip", "--repo", repo], repo);
    assert.equal(outOfOrder.code, 1, outOfOrder.out);
    assert.match(outOfOrder.out, /Out-of-order handoff/);

    // 4. Complete full chain via cto-flow.mjs handoff + record G-3 Glass-Box Journal entry -> PASS G-3
    assert.equal(run("node", [CTO_FLOW, "handoff", "T-30", "--from", "builder", "--to", "reviewer", "--status", "DONE", "--evidence", "Code implemented", "--repo", repo], repo).code, 0);
    assert.equal(run("node", [CTO_FLOW, "handoff", "T-30", "--from", "reviewer", "--to", "verifier", "--status", "DONE", "--evidence", "Code reviewed clean", "--repo", repo], repo).code, 0);
    assert.equal(run("node", [CTO_FLOW, "handoff", "T-30", "--from", "verifier", "--to", "project-manager", "--status", "DONE", "--evidence", "All tests pass", "--repo", repo], repo).code, 0);
    assert.equal(
      run(
        "node",
        [
          CTO_FLOW, "record-step",
          "--gate", "G-3",
          "--title", "Implemented core module with full role chain",
          "--skill", "skills/ticket-flow/SKILL.md",
          "--summary", "Executed T-30 across PM -> Builder -> Reviewer -> Verifier -> PM with verified tests.",
          "--tickets", "T-30",
          "--repo", repo,
        ],
        repo,
      ).code,
      0,
    );
    assert.ok(fs.existsSync(path.join(repo, ".cto-memory/reports/cto-journal-data.js")));

    assert.equal(run("node", [CTO_FLOW, "verify", "--cmd", "true", "--repo", repo], repo).code, 0);
    const passGate = run("node", [CTO_FLOW, "gate", "G-3", "--repo", repo], repo);
    assert.equal(passGate.code, 0, passGate.out);

    // 5. Behavioral VM check on templates/cto-journal.html (malformed findings, FAILED handoff pill, XSS/URI safety)
    const journalHtml = fs.readFileSync(path.join(KIT_DIR, "templates/cto-journal.html"), "utf8");
    assert.match(journalHtml, /securityLevel:'strict',htmlLabels:false/);
    const jScript = journalHtml.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(jScript);
    const jHelpers = jScript[1].slice(0, jScript[1].indexOf("function loadScript"));
    const els = {
      "project-name": { textContent: "" },
      "ledger-link": { textContent: "" },
      "reload-btn": { textContent: "" },
      "gate-filter": { options: [{ textContent: "" }] },
      "gate-strip": { innerHTML: "" },
      timeline: { innerHTML: "" },
      "ticket-modal": { innerHTML: "", open: false, showModal() {} },
      "doc-preview-modal": { innerHTML: "", open: false, showModal() {} },
      "atl-issue-modal": { innerHTML: "", open: false, showModal() {} },
    };
    const jSandbox = {
      location: { protocol: "file:" },
      window: {},
      document: {
        getElementById: (id) => els[id] || { innerHTML: "" },
        querySelectorAll: () => [],
      },
    };
    vm.runInNewContext(`${jHelpers}\nthis._exp = { state, render, openTicketModal, openDocPreview, openAtlModal, resolveArtifactHref, renderChain };`, jSandbox);
    jSandbox._exp.state.previews = { "skills/ticket-flow/SKILL.md": "line 1\nline 2 target\nline 3 target\nline 4" };
    jSandbox._exp.openDocPreview("skills/ticket-flow/SKILL.md#L2-L3");
    assert.match(els["doc-preview-modal"].innerHTML, /doc-line hl/);
    assert.match(els["doc-preview-modal"].innerHTML, /L2–L3/);
    assert.match(els["doc-preview-modal"].innerHTML, /line 2 target/);
    jSandbox._exp.state.ledger = {
      gates: [{ id: "G-3", status: "PASSED" }],
      tickets: [{
        id: "T-30",
        title: "Test",
        status: "DONE",
        requiredChain: ["builder", "reviewer"],
        handoffs: [{ from: "builder", to: "reviewer", status: "FAILED", evidence: "err" }],
      }],
    };
    jSandbox._exp.state.journal = {
      entries: [{
        id: "J-001",
        gateId: "G-3",
        skillPath: "skills/ticket-flow/SKILL.md",
        title: "<script>xss</script>",
        summary: "Summary",
        findings: "not-an-array",
        decisions: [null, { decision: "Ship", rationale: "Safe" }],
        mermaid: "flowchart LR\n  A --> B",
        diagramBreakdown: { howItWorks: "English flow", pros: ["Strong isolation"], cons: ["Direct stream"] },
        ru: { title: "Заголовок RU", diagramBreakdown: { howItWorks: "Поток на русском", pros: ["Сильная изоляция"], cons: ["Прямой стрим"] } },
        ticketIds: ["T-30"],
      }],
    };
    jSandbox._exp.render();
    assert.doesNotMatch(els.timeline.innerHTML, /<script>xss<\/script>/);
    assert.match(els.timeline.innerHTML, /English flow/);
    assert.match(els.timeline.innerHTML, /pc-card pros/);
    assert.match(els.timeline.innerHTML, /Strong isolation/);
    jSandbox._exp.state.lang = "ru";
    jSandbox._exp.render();
    assert.match(els.timeline.innerHTML, /Заголовок RU/);
    assert.match(els.timeline.innerHTML, /Поток на русском/);
    assert.match(els.timeline.innerHTML, /Сильная изоляция/);
    jSandbox._exp.openTicketModal("T-30");
    assert.match(els["ticket-modal"].innerHTML, /status-pill GAP">FAILED/);
    assert.doesNotMatch(els["ticket-modal"].innerHTML, /✓ builder/);
    assert.equal(jSandbox._exp.resolveArtifactHref("data:text/html,boom"), "#");
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("check-gate.mjs & sync-ledger.mjs enforce verification receipts, real ATL assertions, God-file >350 LOC, bold G-4 blockers, and G-5 summary type", () => {
  const repo = createTempGitRepo("feat/p0-hardening");
  try {
    fs.appendFileSync(path.join(repo, ".git/info/exclude"), "\n/.cto-memory/\n");
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.mkdirSync(path.join(repo, "docs"), { recursive: true });
    fs.mkdirSync(path.join(repo, ".cto-memory/shared"), { recursive: true });
    fs.mkdirSync(path.join(repo, ".cto-memory/reports"), { recursive: true });

    // Empty test("todo", () => {}) ATL must fail G-1 assertion check; inverted HITL timestamps must fail; missing receipt must fail
    fs.writeFileSync(path.join(repo, "src/architecture.test.ts"), 'test("todo", () => {});\n');
    run("git", ["add", "src/architecture.test.ts"], repo);
    run("git", ["commit", "-m", "empty atl"], repo);
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();

    fs.writeFileSync(path.join(repo, ".cto-memory/shared/project-context.md"), "# Project Context\n## CI\nOnly mentioned CI.\n");
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/audit-security.md"), "# Security Audit\nVerified trust boundaries, dependency audit, and auth posture across all roots.\n");
    writeLedger(repo, {
      project: "p0-demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      rulesMatrix: [{ rule: "Boundaries", status: "ENFORCED" }],
      findings: [{ id: "F-1", area: "Architecture", finding: "Unlinked finding", horizon: "Now", status: "OPEN" }],
      gates: [{ id: "G-1", status: "PENDING", baselineSha, initApprovedAt: "2026-12-06T12:00:00Z", hitlApprovedAt: "2026-12-06T11:00:00Z" }],
      tickets: [
        makeTicket({ id: "T-01", type: "audit", gateId: "G-1", expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] }),
        makeTicket({ id: "T-02", type: "audit", gateId: "G-1", expectedArtifacts: [".cto-memory/reports/audit-security.md"], artifacts: [".cto-memory/reports/audit-security.md"] }),
        makeTicket({ id: "T-03", type: "audit", gateId: "G-1", expectedArtifacts: ["src/architecture.test.ts"], artifacts: ["src/architecture.test.ts"] }),
      ],
    }, { skipReceipt: true });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);
    const g1Bad = run("node", [CHECK_GATE, "G-1", "--repo", repo], repo);
    assert.equal(g1Bad.code, 1, g1Bad.out);
    assert.match(g1Bad.out, /\[FAIL\] G-1 ATL test contains executable assertions/);
    assert.match(g1Bad.out, /\[FAIL\] G-1 verification receipt on current HEAD/);
    assert.match(g1Bad.out, /\[FAIL\] G-1 Docs vs CI rulesMatrix\[\] populated & includes strictness\/contract\/anti-pattern rule/);
    assert.match(g1Bad.out, /\[FAIL\] G-1 Production Readiness findings\[\] populated/);
    assert.match(g1Bad.out, /\[FAIL\] G-1 project-context\.md documents Code Roots, CI\/Supply-Chain, Documentation & Strictness\/Anti-Pattern audit/);
    assert.match(g1Bad.out, /\[FAIL\] G-1 HITL checkpoints chronological/);

    // Newly added prod file > 350 LOC + loose `any` / `@ts-ignore` must fail G-3
    fs.writeFileSync(path.join(repo, "src/godFile.ts"), "// @ts-ignore\nexport const loose: any = 1;\n" + Array.from({ length: 360 }, (_, i) => `export const v${i} = ${i};`).join("\n") + "\n");
    fs.writeFileSync(path.join(repo, "docs/SPEC.md"), "# Spec\n- FR-1: Check god file.\n- UC-1: Run flow.\n");
    run("git", ["add", "src/godFile.ts", "docs/SPEC.md"], repo);
    run("git", ["commit", "-m", "add god file"], repo);
    writeLedger(repo, {
      project: "p0-demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-06T10:00:00Z", hitlApprovedAt: "2026-12-06T10:05:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-06T10:10:00Z" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "T-10", gateId: "G-3", frIds: ["FR-1"], ucIds: ["UC-1"], ownedFiles: ["src/godFile.ts"], expectedArtifacts: ["src/godFile.ts"], artifacts: ["src/godFile.ts"] }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);
    const g3God = run("node", [CHECK_GATE, "G-3", "--repo", repo], repo);
    assert.equal(g3God.code, 1, g3God.out);
    assert.match(g3God.out, /\[FAIL\] Code Quality: zero newly added prod source files > 350 LOC/);
    assert.match(g3God.out, /\[FAIL\] Contract Strictness: zero newly added type escapes/);

    // G-4 bold **Blockers:** 1 in security-report.md and missing positive verdict in review-report.md must fail
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/e2e-report.md"), "# E2E Report\n- UC-1: PASS verified end-to-end across backend API flow.\n");
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/security-report.md"), "# Security Report\nVerdict: PASS\n- **Blockers:** 1 critical SSRF issue discovered during red-team.\n");
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/review-report.md"), "# Review Report\nInspected all modules in src/ and noted several architectural observations without giving a final sign-off.\n");
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/retrospective.md"), "# Retrospective\nWhat went well: fast cycle. What to improve: add stricter receipt verification before handoff.\n");
    writeLedger(repo, {
      project: "p0-demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-06T10:00:00Z", hitlApprovedAt: "2026-12-06T10:05:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-06T10:10:00Z" },
        { id: "G-3", status: "PASSED" },
        { id: "G-4", status: "PENDING" },
        { id: "G-5", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "T-20", type: "e2e", gateId: "G-4", expectedArtifacts: [".cto-memory/reports/e2e-report.md"], artifacts: [".cto-memory/reports/e2e-report.md"] }),
        makeTicket({ id: "T-21", type: "security", gateId: "G-4", verdict: "PASS", blockers: 0, majors: 0, expectedArtifacts: [".cto-memory/reports/security-report.md"], artifacts: [".cto-memory/reports/security-report.md"] }),
        makeTicket({ id: "T-22", type: "review", gateId: "G-4", blockers: 0, majors: 0, expectedArtifacts: [".cto-memory/reports/review-report.md"], artifacts: [".cto-memory/reports/review-report.md"] }),
        makeTicket({ id: "T-23", type: "retrospective", gateId: "G-4", expectedArtifacts: [".cto-memory/reports/retrospective.md"], artifacts: [".cto-memory/reports/retrospective.md"] }),
        makeTicket({ id: "T-24", type: "summary", gateId: "G-5", expectedArtifacts: [".cto-memory/reports/cto-summary.html"], artifacts: [".cto-memory/reports/cto-summary.html"] }),
      ],
    });
    // Also proves sync-ledger.mjs accepts type="summary" in G-5
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);
    const g4Bad = run("node", [CHECK_GATE, "G-4", "--repo", repo], repo);
    assert.equal(g4Bad.code, 1, g4Bad.out);
    assert.match(g4Bad.out, /\[FAIL\] Security report substantive & matches PASS verdict/);
    assert.match(g4Bad.out, /\[FAIL\] Review report substantive, checks SOLID\/strictness\/anti-patterns & matches clean verdict/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("cto-flow.mjs & check-gate.mjs enforce two-phase HITL parity (challengeId, 5s floor, no env bypass, unique gates, G-1..G-5)", () => {
  const repo = createTempGitRepo("feat/two-phase-hitl");
  try {
    fs.appendFileSync(path.join(repo, ".git/info/exclude"), "\n/.cto-memory/\n");
    fs.mkdirSync(path.join(repo, ".cto-memory/reports"), { recursive: true });
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src/architecture.test.ts"), "export const LEGACY_ALLOWLIST = [];\ntest('a', () => expect(1).toBe(1));\n");
    run("git", ["add", "src/architecture.test.ts"], repo);
    run("git", ["commit", "-m", "atl"], repo);
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();

    // 1. approve-hitl WITHOUT prior request-hitl MUST FAIL
    const noReq = run("node", [CTO_FLOW, "approve-hitl", "G-1", "--kind", "init", "--challenge", "HITL-FAKE-0000", "--user-response", "Yes, proceed", "--repo", repo], repo);
    assert.equal(noReq.code, 1, noReq.out);
    assert.match(noReq.out, /without a prior 'cto-flow\.mjs request-hitl/);

    // 2. request-hitl G-1 --kind init WITHOUT --context-brief MUST FAIL; WITH --context-brief (>=80 chars) SUCCEEDS
    const noCtx = run("node", [CTO_FLOW, "request-hitl", "G-1", "--kind", "init", "--summary", "Detected React + TS + Worker roots; request permission to initialize ledger.", "--repo", repo], repo);
    assert.equal(noCtx.code, 1, noCtx.out);
    assert.match(noCtx.out, /requires --context-brief/);
    const reqInit = run("node", [CTO_FLOW, "request-hitl", "G-1", "--kind", "init", "--summary", "Detected React + TS + Worker roots; request permission to initialize ledger.", "--context-brief", "Detected React + TS + Worker code roots. Proposing Track B (full G-1..G-5 lifecycle) vs Track A (fast fix), strict interactive HITL pauses, and chat-mediated sign-off.", "--repo", repo], repo);
    assert.equal(reqInit.code, 0, reqInit.out);
    const chalMatch = reqInit.out.match(/HITL-G-1-INIT-[A-F0-9]{4}/);
    assert.ok(chalMatch, reqInit.out);
    const challengeId = chalMatch[0];

    // 3. approve-hitl WITHOUT --challenge or WRONG --challenge MUST FAIL
    const badChal = run("node", [CTO_FLOW, "approve-hitl", "G-1", "--kind", "init", "--challenge", "HITL-WRONG-9999", "--user-response", "Yes", "--repo", repo], repo);
    assert.equal(badChal.code, 1, badChal.out);
    assert.match(badChal.out, /--challenge must match/);

    // 4. Instant self-approve (< 5000ms) MUST FAIL even if CTO_HITL_MIN_GAP_MS=0 is set in env
    let envBypassCode = 0;
    let envBypassOut = "";
    try {
      execFileSync("node", [CTO_FLOW, "approve-hitl", "G-1", "--kind", "init", "--challenge", challengeId, "--user-response", "Yes", "--repo", repo], {
        cwd: repo,
        env: { ...process.env, CTO_HITL_MIN_GAP_MS: "0" },
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (err) {
      envBypassCode = err.status ?? 1;
      envBypassOut = `${err.stdout || ""}\n${err.stderr || ""}`;
    }
    assert.equal(envBypassCode, 1, envBypassOut);
    assert.match(envBypassOut, /HITL cooldown violated/);

    // 5. human-cli / --human-only from non-TTY MUST FAIL
    const humanOnly = run("node", [CTO_FLOW, "approve-hitl", "G-1", "--kind", "init", "--challenge", challengeId, "--user-response", "Yes", "--human-only", "--repo", repo], repo);
    assert.equal(humanOnly.code, 1, humanOnly.out);
    assert.match(humanOnly.out, /requires an interactive human terminal/);

    // 6. Backdate requestedAt by 10s -> approve-hitl with matching challengeId SUCCEEDS
    const statePath = path.join(repo, ".cto-memory/reports/hitl-state.json");
    const st = JSON.parse(fs.readFileSync(statePath, "utf8"));
    st.checkpoints["G-1:init"].requestedAt = new Date(Date.now() - 10_000).toISOString();
    fs.writeFileSync(statePath, JSON.stringify(st, null, 2));

    const okApprove = run("node", [CTO_FLOW, "approve-hitl", "G-1", "--kind", "init", "--challenge", challengeId, "--user-response", "Approved, initialize ledger", "--repo", repo], repo);
    assert.equal(okApprove.code, 0, okApprove.out);

    // 6b. Replaying approve-hitl on an already-approved checkpoint MUST FAIL
    const replayApprove = run("node", [CTO_FLOW, "approve-hitl", "G-1", "--kind", "init", "--challenge", challengeId, "--user-response", "Replay", "--repo", repo], repo);
    assert.equal(replayApprove.code, 1, replayApprove.out);
    assert.match(replayApprove.out, /already approved/);

    // 7. Invalid --track X MUST be rejected by check-gate.mjs
    writeLedger(repo, {
      project: "hitl-demo",
      projectProfile: { track: "B", hitlSignoff: "chat", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-06T10:00:00Z", hitlApprovedAt: "2026-12-06T10:05:00Z" },
        { id: "G-2", status: "PASSED" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [makeTicket({ id: "T-1", gateId: "G-3", ownedFiles: ["src/a.ts"], expectedArtifacts: ["src/architecture.test.ts"], artifacts: ["src/architecture.test.ts"] })],
    });
    const invalidTrack = run("node", [CHECK_GATE, "G-3", "--track", "X", "--repo", repo], repo);
    assert.equal(invalidTrack.code, 1, invalidTrack.out);
    assert.match(invalidTrack.out, /Invalid --track "X"/);

    // 8. Duplicate gates[].id MUST be rejected by sync-ledger.mjs AND check-gate.mjs
    writeLedger(repo, {
      project: "hitl-demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PENDING" },
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-06T10:00:00Z", hitlApprovedAt: "2026-12-06T10:05:00Z" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [makeTicket({ id: "T-1", gateId: "G-3", ownedFiles: ["src/a.ts"], expectedArtifacts: ["src/architecture.test.ts"], artifacts: ["src/architecture.test.ts"] })],
    }, { rawHitl: true });
    const dupSync = run("node", [SYNC_LEDGER, "--repo", repo], repo);
    assert.equal(dupSync.code, 1, dupSync.out);
    assert.match(dupSync.out, /duplicate gate id "G-1"/);

    // 8. Downstream G-3 without hitl-state.json / explicit hitlSignoff MUST FAIL even with forged ledger timestamps
    fs.rmSync(statePath, { force: true });
    writeLedger(repo, {
      project: "hitl-demo",
      projectProfile: { track: "A", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-99-99", hitlApprovedAt: "2026-99-99" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [makeTicket({ id: "T-1", gateId: "G-3", ownedFiles: ["src/a.ts"], expectedArtifacts: ["src/architecture.test.ts"], artifacts: ["src/architecture.test.ts"] })],
    }, { rawHitl: true });
    const forgedG3 = run("node", [CHECK_GATE, "G-3", "--track", "A", "--repo", repo], repo);
    assert.equal(forgedG3.code, 1, forgedG3.out);
    assert.match(forgedG3.out, /\[FAIL\] projectProfile\.hitlSignoff explicitly declared/);
    assert.match(forgedG3.out, /\[FAIL\] Prior G-1 Ledger Init HITL verified/);
    assert.match(forgedG3.out, /\[FAIL\] Prior G-1 Audit & Backlog HITL verified/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("cto-flow.mjs next --json acts as a deterministic single-action state machine for the thin Orchestrator", () => {
  const repo = createTempGitRepo("feat/thin-orchestrator");
  try {
    fs.appendFileSync(path.join(repo, ".git/info/exclude"), "\n/.cto-memory/\n");
    const nextJson = () => {
      const r = run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo);
      assert.equal(r.code, 0, r.out);
      return JSON.parse(r.out);
    };

    // 1. Fresh repo -> REQUEST_HITL (G-1:init, mustStop=true)
    const s1 = nextJson();
    assert.equal(s1.action, "REQUEST_HITL");
    assert.equal(s1.gateId, "G-1");
    assert.equal(s1.kind, "init");
    assert.equal(s1.mustStop, true);

    // 2. After request-hitl -> AWAIT_HITL (mustStop=true, carries challengeId)
    const req = run("node", [CTO_FLOW, "request-hitl", "G-1", "--kind", "init", "--summary", "Detected TS + Vite repo; request HITL #0.", "--context-brief", "Detected TypeScript + Vite repository with src/ root. Proposing Track B (full lifecycle G-1..G-5) vs Track A (quick fix), strict interactive mode, and chat sign-off.", "--repo", repo], repo);
    assert.equal(req.code, 0, req.out);
    const s2 = nextJson();
    assert.equal(s2.action, "AWAIT_HITL");
    assert.equal(s2.mustStop, true);
    assert.ok(s2.challengeId);

    // 3. After approve-hitl -> INITIALIZE_LEDGER
    const statePath = path.join(repo, ".cto-memory/reports/hitl-state.json");
    const st = JSON.parse(fs.readFileSync(statePath, "utf8"));
    st.checkpoints["G-1:init"].requestedAt = new Date(Date.now() - 10_000).toISOString();
    fs.writeFileSync(statePath, JSON.stringify(st, null, 2));
    assert.equal(run("node", [CTO_FLOW, "approve-hitl", "G-1", "--kind", "init", "--challenge", s2.challengeId, "--user-response", "Proceed", "--repo", repo], repo).code, 0);
    const s3 = nextJson();
    assert.equal(s3.action, "INITIALIZE_LEDGER");
    assert.equal(s3.mustStop, false);

    // 4. With open G-1 ticket -> DISPATCH_SUBAGENT (auditor)
    writeLedger(repo, {
      project: "orch-demo",
      projectProfile: { track: "B", hitlSignoff: "chat", hasWebUi: false, hasAiPipeline: false },
      gates: [{ id: "G-1", status: "PENDING", initApprovedAt: "2026-12-06T10:00:00Z" }],
      tickets: [makeTicket({ id: "T-01", type: "audit", gateId: "G-1", status: "TODO" })],
    });
    const s4 = nextJson();
    assert.equal(s4.action, "DISPATCH_SUBAGENT");
    assert.equal(s4.ticketId, "T-01");
    assert.equal(s4.role, "auditor");
    assert.equal(s4.skillPath, "skills/repo-audit/SKILL.md");
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("check-artifacts.mjs catches Mermaid v11 syntax errors (unquoted parens in edge labels), broken HTML <script>, and passes on clean artifacts", () => {
  const repo = createTempGitRepo("feat/artifact-compile-check");
  const CHECK_ARTIFACTS = path.join(KIT_DIR, "scripts/check-artifacts.mjs");
  try {
    fs.mkdirSync(path.join(repo, ".cto-memory/reports/mockups"), { recursive: true });
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/journal.json"),
      JSON.stringify({
        project: "demo",
        entries: [{
          id: "J-001",
          mermaid: "flowchart LR\n  subgraph Edge[\"Worker\"]\n    A -->|Metered JSON (no timeout)| B\n",
        }],
      }),
    );
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/mockups/screen.html"),
      "<!doctype html><html><body><script>function broken( { return 1; }</script></body></html>",
    );

    const bad = run("node", [CHECK_ARTIFACTS, "--repo", repo], repo);
    assert.equal(bad.code, 1, bad.out);
    assert.match(bad.out, /unquoted special char in edge label/);
    assert.match(bad.out, /unbalanced subgraph\/end/);
    assert.match(bad.out, /JS compile error in \.cto-memory\/reports\/mockups\/screen\.html/);

    // Fix Mermaid (quoted edge label + closed subgraph) and fix HTML <script> -> PASS
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/journal.json"),
      JSON.stringify({
        project: "demo",
        entries: [{
          id: "J-001",
          mermaid: "flowchart LR\n  subgraph Edge[\"Worker\"]\n    A -->|\"Metered JSON (no timeout)\"| B\n  end\n",
        }],
      }),
    );
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/mockups/screen.html"),
      "<!doctype html><html><body><script>function ok() { return 1; }</script></body></html>",
    );
    const good = run("node", [CHECK_ARTIFACTS, "--repo", repo], repo);
    assert.equal(good.code, 0, good.out);
    assert.match(good.out, /Artifact compilation & syntax check PASSED/);

    // Partial bilingual journal (J-001 has ru{}, J-002 missing ru{}) MUST FAIL; mixed Cyrillic + Latin technical terms MUST PASS
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/journal.json"),
      JSON.stringify({
        project: "demo",
        entries: [
          { id: "J-001", title: "Audit", summary: "Ran ATL.", ru: { title: "Аудит ATL", summary: "Проверен React 19 и Worker." } },
          { id: "J-002", title: "HITL Pause", summary: "Waiting for approval." },
        ],
      }),
    );
    const partialRu = run("node", [CHECK_ARTIFACTS, "--repo", repo], repo);
    assert.equal(partialRu.code, 1, partialRu.out);
    assert.match(partialRu.out, /Localization parity error in \.cto-memory\/reports\/journal\.json\[J-002\]/);

    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/journal.json"),
      JSON.stringify({
        project: "demo",
        entries: [
          { id: "J-001", title: "Audit", summary: "Ran ATL.", ru: { title: "Аудит ATL", summary: "Проверен React 19 и Worker." } },
          { id: "J-002", title: "HITL Pause", summary: "Waiting for approval.", ru: { title: "Пауза HITL", summary: "Ожидание подтверждения для G-1." } },
        ],
      }),
    );
    const fullRu = run("node", [CHECK_ARTIFACTS, "--repo", repo], repo);
    assert.equal(fullRu.code, 0, fullRu.out);

    // Composable blocks[] Mermaid & bilingual parity validation
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/journal.json"),
      JSON.stringify({
        project: "demo",
        entries: [{
          id: "J-001",
          kind: "subagent-run",
          actor: "auditor",
          title: "Audit",
          summary: "Done.",
          blocks: [
            { type: "mermaid", title: "Arch", code: "flowchart LR\n  A -->|Bad (parens)| B" },
          ],
          ru: {
            title: "Аудит",
            summary: "Готово.",
            blocks: [{ type: "mermaid", title: "Архитектура", code: "flowchart LR\n  A --> B" }],
          },
        }],
      }),
    );
    const badBlockMermaid = run("node", [CHECK_ARTIFACTS, "--repo", repo], repo);
    assert.equal(badBlockMermaid.code, 1, badBlockMermaid.out);
    assert.match(badBlockMermaid.out, /blocks\[0\]/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("cto-flow.mjs & check-gate.mjs enforce PM-authored intake-brief.json, 5-axis coverage, anti-backlog-dump, multi-round clarification, and G-2 chronology", () => {
  const repo = createTempGitRepo("feat/intake-governance");
  try {
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();
    // G-1 is PASSED; G-2 has NO tickets yet -> next MUST return PLAN_TICKETS (type=intake), NOT REQUEST_HITL!
    writeLedger(repo, {
      project: "demo-intake-gov",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, hitlSignoff: "chat", atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "T-001", gateId: "G-1", expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] }),
      ],
    });
    const s1 = JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out);
    assert.equal(s1.action, "PLAN_TICKETS");
    assert.equal(s1.gateId, "G-2");

    // Add G-2 type=intake ticket -> next MUST dispatch product-manager (NOT REQUEST_HITL) because intake-brief.json is missing
    const ledgerObj = JSON.parse(fs.readFileSync(path.join(repo, ".cto-memory/reports/ledger.json"), "utf8"));
    ledgerObj.tickets.push(makeTicket({
      id: "T-005",
      type: "intake",
      gateId: "G-2",
      status: "IN_PROGRESS",
      expectedArtifacts: [".cto-memory/reports/intake-brief.json", ".cto-memory/reports/intake-qa.md"],
      artifacts: [],
      handoffs: [],
    }));
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/ledger.json"), JSON.stringify(ledgerObj, null, 2));
    const s2 = JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out);
    assert.equal(s2.action, "DISPATCH_SUBAGENT");
    assert.equal(s2.role, "product-manager");
    assert.equal(s2.ticketId, "T-005");

    // Orchestrator trying to call request-hitl G-2 --kind intake WITHOUT intake-brief.json MUST FAIL
    const noBrief = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "intake", "--summary", "Improvised 3 questions", "--context-brief", "A".repeat(100), "--repo", repo], repo);
    assert.equal(noBrief.code, 1, noBrief.out);
    assert.match(noBrief.out, /requires a valid PM(?:\/Architect)?-authored/);

    // Bad intake-brief.json: authoredBy orchestrator, only 3 questions, dumps raw B-001 tech-debt ticket, marks uiUxAndAccess N/A despite hasWebUi=true -> MUST FAIL
    const briefPath = path.join(repo, ".cto-memory/reports/intake-brief.json");
    fs.writeFileSync(briefPath, JSON.stringify({
      authoredBy: "orchestrator",
      intakeTicketId: "T-005",
      round: 1,
      contextBrief: "Repo audit confirmed stack, tokens, and protocol constraints across the codebase so we can gather requirements cleanly without hidden assumptions.",
      featuresDraft: [{ id: "F-1", name: "Safety Panel", surface: "both" }],
      grayAreas: ["Streaming audio race condition requires honest reactive disconnect boundary."],
      coverageAxes: {
        scopeAndUseCases: ["Q1"],
        uiUxAndAccess: { notApplicableReason: "Skipping UI questions for now." },
        dataPrivacyRetention: ["Q2"],
        nfrSlaAndFailMode: ["Q3"],
      },
      questions: [
        { id: "Q1", axis: "scopeAndUseCases", why: "Needs scope boundary for initial release.", prompt: "Which features are in scope?", options: ["(Recommended) All", "Minimal"] },
        { id: "Q2", axis: "dataPrivacyRetention", why: "Needs data deletion policy.", prompt: "Should we include B-001 and B-005 backlog tickets?", options: ["(Recommended) Yes", "No"] },
        { id: "Q3", axis: "nfrSlaAndFailMode", why: "Needs fail-mode on timeout.", prompt: "Fail closed or open?", options: ["(Recommended) Fail closed", "Fail open"] },
      ],
      explicitAssumptions: [{ id: "A1", statement: "Reactive disconnect is accepted for MVP.", requiresConfirmation: true }],
      techDebtTriageOwner: "stakeholder",
    }, null, 2));
    const badBriefReq = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "intake", "--summary", "PM intake Round 1", "--repo", repo], repo);
    assert.equal(badBriefReq.code, 1, badBriefReq.out);
    assert.match(badBriefReq.out, /authoredBy must be "product-manager"/);
    assert.match(badBriefReq.out, /Separation of Concerns/);
    assert.match(badBriefReq.out, /uiUxAndAccess cannot be marked notApplicable/);
    assert.match(badBriefReq.out, /techDebtTriageOwner must be "product-manager"/);

    // Valid PM-authored Round 1 intake-brief.json -> next returns REQUEST_HITL, request-hitl SUCCEEDS
    const validR1 = {
      authoredBy: "product-manager",
      intakeTicketId: "T-005",
      round: 1,
      contextBrief: "G-1 audit verified zero runtime npm deps, existing dark-rack CSS tokens, direct browser-to-provider media streaming, and 29 triaged backlog items.",
      featuresDraft: [
        { id: "F-1", name: "Policy Store & API", surface: "backend" },
        { id: "F-2", name: "Settings UI", surface: "ui" },
      ],
      grayAreas: ["Direct upstream audio streaming can play 200-600ms before text transcript arrives."],
      coverageAxes: {
        scopeAndUseCases: ["Q1"],
        uiUxAndAccess: ["Q2"],
        dataPrivacyRetention: ["Q3"],
        nfrSlaAndFailMode: ["Q4"],
        constraintsAndTimebox: ["Q5"],
      },
      questions: [
        { id: "Q1", axis: "scopeAndUseCases", why: "Locks primary actors and core user journeys for UC-* design.", prompt: "Which core user flows must ship in this release?", options: ["(Recommended) Configure rules + live enforcement + alerts", "Alerts only"] },
        { id: "Q2", axis: "uiUxAndAccess", why: "Settings screen must prevent unauthorized toggling by other users.", prompt: "How should access to the settings screen be protected?", options: ["(Recommended) Local 4-digit PIN gate", "Unprotected URL route"] },
        { id: "Q3", axis: "dataPrivacyRetention", why: "Stored logs require explicit scrubbing, TTL, and erasure behavior.", prompt: "What retention TTL and scrubbing policy should apply to alerts?", options: ["(Recommended) Scrub PII, 30-day TTL, one-click Reset", "Raw text, no TTL"] },
        { id: "Q4", axis: "nfrSlaAndFailMode", why: "Async checks can time out under load; fail-mode affects safety.", prompt: "How should the system behave when an async check times out?", options: ["(Recommended) Deterministic local fail-closed fallback", "Allow through"] },
        { id: "Q5", axis: "constraintsAndTimebox", why: "Aligns scope with sprint timebox and zero-dependency policy.", prompt: "What delivery timebox and runtime dependency limit apply?", options: ["(Recommended) Single sprint, zero new runtime deps", "Multi-sprint"] },
      ],
      explicitAssumptions: [{ id: "A1", statement: "Reactive disconnect is accepted for MVP streaming boundary.", requiresConfirmation: true }],
      techDebtTriageOwner: "product-manager",
    };
    fs.writeFileSync(briefPath, JSON.stringify(validR1, null, 2));

    const s3 = JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out);
    assert.equal(s3.action, "REQUEST_HITL");
    assert.equal(s3.kind, "intake");

    const okR1Req = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "intake", "--summary", "PM Round 1 intake brief (Q1..Q5) ready for stakeholder review", "--repo", repo], repo);
    assert.equal(okR1Req.code, 0, okR1Req.out);
    const chal1 = okR1Req.out.match(/HITL-G-2-INTAKE-[0-9A-F]{4}/)?.[0];
    assert.ok(chal1, okR1Req.out);

    // Backdate requestedAt by 6s for deterministic cooldown test and record Round 1 as NEEDS_CLARIFICATION
    const hsPath = path.join(repo, ".cto-memory/reports/hitl-state.json");
    const hs1 = JSON.parse(fs.readFileSync(hsPath, "utf8"));
    hs1.checkpoints["G-2:intake"].requestedAt = new Date(Date.now() - 6000).toISOString();
    fs.writeFileSync(hsPath, JSON.stringify(hs1, null, 2));

    const r1Clarify = run("node", [CTO_FLOW, "approve-hitl", "G-2", "--kind", "intake", "--challenge", chal1, "--outcome", "needs-clarification", "--user-response", "Q1-Q5 answered, also clarify RU+EN language scope", "--repo", repo], repo);
    assert.equal(r1Clarify.code, 0, r1Clarify.out);

    // Verify signedBy is chat-mediated (not human-tty) and Round 1 preserved in rounds[]
    const hsAfterR1 = JSON.parse(fs.readFileSync(hsPath, "utf8"));
    assert.equal(hsAfterR1.checkpoints["G-2:intake"].signedBy, "chat-mediated");
    assert.equal(hsAfterR1.checkpoints["G-2:intake"].status, "NEEDS_CLARIFICATION");
    assert.equal(hsAfterR1.checkpoints["G-2:intake"].rounds.length, 1);

    // Next MUST dispatch product-manager for Round 2 (intake-brief.json still at round 1)
    const s4 = JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out);
    assert.equal(s4.action, "DISPATCH_SUBAGENT");
    assert.equal(s4.role, "product-manager");
    assert.match(s4.reason, /Round 2/);

    // Write Round 2 brief (1 focused follow-up Q6) -> request-hitl -> approve-hitl -> rounds.length === 2
    fs.writeFileSync(briefPath, JSON.stringify({
      ...validR1,
      round: 2,
      questions: [
        { id: "Q6", axis: "scopeAndUseCases", why: "Clarifies multilingual keyword matching in local filter.", prompt: "Which languages must the local filter cover in MVP?", options: ["(Recommended) Russian + English", "English only"] },
      ],
    }, null, 2));
    const okR2Req = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "intake", "--summary", "PM Round 2 follow-up (Q6 language scope)", "--repo", repo], repo);
    assert.equal(okR2Req.code, 0, okR2Req.out);
    const chal2 = okR2Req.out.match(/HITL-G-2-INTAKE-[0-9A-F]{4}/)?.[0];
    assert.ok(chal2 && chal2 !== chal1);

    const hs2 = JSON.parse(fs.readFileSync(hsPath, "utf8"));
    hs2.checkpoints["G-2:intake"].requestedAt = new Date(Date.now() - 6000).toISOString();
    fs.writeFileSync(hsPath, JSON.stringify(hs2, null, 2));

    const r2Approve = run("node", [CTO_FLOW, "approve-hitl", "G-2", "--kind", "intake", "--challenge", chal2, "--user-response", "Q6: Russian + English. Approved.", "--repo", repo], repo);
    assert.equal(r2Approve.code, 0, r2Approve.out);

    const hsFinal = JSON.parse(fs.readFileSync(hsPath, "utf8"));
    assert.equal(hsFinal.checkpoints["G-2:intake"].status, "APPROVED");
    assert.equal(hsFinal.checkpoints["G-2:intake"].rounds.length, 2);

    // Even after HITL #2a approval, T-005 (intake) is still IN_PROGRESS -> next MUST keep dispatching product-manager to close T-005 BEFORE SPEC/ARCHITECTURE!
    const s5 = JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out);
    assert.equal(s5.action, "DISPATCH_SUBAGENT");
    assert.equal(s5.ticketId, "T-005");
    assert.match(s5.reason, /mark T-005 DONE BEFORE starting SPEC\.md/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("verification-plan.mjs, cto-flow.mjs & check-gate.mjs enforce Testability by Design, block silent E2E downgrade, and support G-4 verification-waiver HITL", () => {
  const CHECK_ARTIFACTS = path.join(KIT_DIR, "scripts/check-artifacts.mjs");
  const repo = createTempGitRepo("feat/e2e-honesty");
  try {
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();
    fs.mkdirSync(path.join(repo, ".cto-memory/reports/screenshots"), { recursive: true });
    // Create a valid 68-byte minimal PNG header + padding
    const validPng = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(64, 0x00),
    ]);
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/screenshots/uc1.png"), validPng);

    // G-2 verification-plan.json declaring UC-1 (browser-fixture-replay) and UC-2 (live-sandbox)
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/verification-plan.json"),
      JSON.stringify({
        authoredBy: "architect",
        useCases: [
          {
            id: "UC-1",
            externalDeps: [],
            plannedVerificationMode: "browser-fixture-replay",
            requiresUiVisual: true,
            testabilityEnabler: "Local Node+SQLite server + Playwright browser walkthrough",
          },
          {
            id: "UC-2",
            externalDeps: ["third-party-voice-api"],
            plannedVerificationMode: "live-sandbox",
            requiresUiVisual: true,
            testabilityEnabler: "Deterministic fixture replay adapter or sandbox API key",
          },
        ],
      }, null, 2),
    );

    // 1. Silent downgrade: UC-2 planned live-sandbox, but e2e-evidence.json tries to pass it with waived-unit-only -> MUST FAIL check-artifacts.mjs!
    const evPath = path.join(repo, ".cto-memory/reports/e2e-evidence.json");
    fs.writeFileSync(
      evPath,
      JSON.stringify({
        useCases: [
          {
            id: "UC-1",
            uiVisual: { status: "PASS", screenshot: ".cto-memory/reports/screenshots/uc1.png" },
            systemE2e: { status: "PASS", actualMode: "browser-fixture-replay", command: "npm run e2e" },
            unitMocked: { status: "PASS", testFile: "src/uc1.test.tsx" },
          },
          {
            id: "UC-2",
            uiVisual: { status: "NOT_APPLICABLE" },
            systemE2e: { status: "PASS", actualMode: "waived-unit-only" },
            unitMocked: { status: "PASS", testFile: "src/uc2.test.tsx" },
          },
        ],
      }, null, 2),
    );
    const silentDowngrade = run("node", [CHECK_ARTIFACTS, "--repo", repo], repo);
    assert.equal(silentDowngrade.code, 1, silentDowngrade.out);
    assert.match(silentDowngrade.out, /uiVisual cannot be NOT_APPLICABLE/);
    assert.match(silentDowngrade.out, /actualMode="waived-unit-only" cannot claim systemE2e\.status="PASS"/);

    // 2. Claiming WAIVED without an approved G-4:verification-waiver HITL challenge -> MUST FAIL!
    fs.writeFileSync(
      evPath,
      JSON.stringify({
        useCases: [
          {
            id: "UC-1",
            uiVisual: { status: "PASS", screenshot: ".cto-memory/reports/screenshots/uc1.png" },
            systemE2e: { status: "PASS", actualMode: "browser-fixture-replay", command: "npm run e2e" },
            unitMocked: { status: "PASS", testFile: "src/uc1.test.tsx" },
          },
          {
            id: "UC-2",
            uiVisual: { status: "WAIVED", waiverChallengeId: "HITL-FAKE-0000" },
            systemE2e: { status: "WAIVED", waiverChallengeId: "HITL-FAKE-0000" },
            unitMocked: { status: "PASS", testFile: "src/uc2.test.tsx" },
          },
        ],
      }, null, 2),
    );
    const fakeWaiver = run("node", [CHECK_ARTIFACTS, "--repo", repo], repo);
    assert.equal(fakeWaiver.code, 1, fakeWaiver.out);
    assert.match(fakeWaiver.out, /requires an approved G-4:verification-waiver challengeId/);

    // 3. Escalate via cto-flow.mjs request-hitl G-4 --kind verification-waiver -> approve-hitl -> e2e-evidence.json PASSES!
    writeLedger(repo, {
      project: "demo-e2e-waiver",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, hitlSignoff: "chat", atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-05T12:00:00Z" },
        { id: "G-3", status: "PASSED" },
        { id: "G-4", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "T-001", gateId: "G-1", expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] }),
        makeTicket({ id: "T-014", type: "e2e", gateId: "G-4", status: "IN_PROGRESS", expectedArtifacts: [".cto-memory/reports/e2e-report.md"], artifacts: [], handoffs: [] }),
      ],
    });
    // Also verify G-4 next --json resolves a REAL skillPath on disk (skills/final-verify/SKILL.md, not broken skills/verification/SKILL.md)
    const g4Next = JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out);
    assert.equal(g4Next.action, "DISPATCH_SUBAGENT");
    assert.equal(g4Next.skillPath, "skills/final-verify/SKILL.md");

    // Remove English-only synthetic journal seeded by writeLedger so bilingual HITL entries pass localization parity
    fs.rmSync(path.join(repo, ".cto-memory/reports/journal.json"), { force: true });
    const reqWaiver = run("node", [
      CTO_FLOW, "request-hitl", "G-4", "--kind", "verification-waiver",
      "--summary", "UC-2 blocked on missing third-party sandbox token; requesting user decision (token vs fixture replay vs unit waiver).",
      "--context-brief", "UC-2 requires a third-party voice provider API token not present in the local environment. Options: (A) provide sandbox key, (B) build deterministic fixture replay adapter, (C) accept unit-mocked coverage with explicit G-4 waiver.",
      "--repo", repo,
    ], repo);
    assert.equal(reqWaiver.code, 0, reqWaiver.out);
    const waiverChal = reqWaiver.out.match(/HITL-G-4-VERIFICATION-WAIVER-[0-9A-F]{4}/)?.[0];
    assert.ok(waiverChal, reqWaiver.out);

    const hsPath = path.join(repo, ".cto-memory/reports/hitl-state.json");
    const hs = JSON.parse(fs.readFileSync(hsPath, "utf8"));
    hs.checkpoints["G-4:verification-waiver"].requestedAt = new Date(Date.now() - 6000).toISOString();
    fs.writeFileSync(hsPath, JSON.stringify(hs, null, 2));

    const appWaiver = run("node", [
      CTO_FLOW, "approve-hitl", "G-4", "--kind", "verification-waiver",
      "--challenge", waiverChal,
      "--user-response", "Option C: accept unit-mocked waiver for UC-2 in this sprint.",
      "--repo", repo,
    ], repo);
    assert.equal(appWaiver.code, 0, appWaiver.out);

    fs.writeFileSync(
      evPath,
      JSON.stringify({
        useCases: [
          {
            id: "UC-1",
            uiVisual: { status: "PASS", screenshot: ".cto-memory/reports/screenshots/uc1.png" },
            systemE2e: { status: "PASS", actualMode: "browser-fixture-replay", command: "npm run e2e" },
            unitMocked: { status: "PASS", testFile: "src/uc1.test.tsx" },
          },
          {
            id: "UC-2",
            uiVisual: { status: "WAIVED", waiverChallengeId: waiverChal },
            systemE2e: { status: "WAIVED", waiverChallengeId: waiverChal },
            unitMocked: { status: "PASS", testFile: "src/uc2.test.tsx" },
          },
        ],
      }, null, 2),
    );
    const okWaived = run("node", [CHECK_ARTIFACTS, "--repo", repo], repo);
    assert.equal(okWaived.code, 0, okWaived.out);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("Human-as-CTO Decision Gate (tech-decision-brief.json), Topology Accountability ticket check & cto-flow.mjs steer", () => {
  const CHECK_ARTIFACTS = path.join(KIT_DIR, "scripts/check-artifacts.mjs");
  const repo = createTempGitRepo("feat/cto-decision-gate");
  try {
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();
    writeLedger(repo, {
      project: "demo-cto-agency",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, hitlSignoff: "chat", atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "T-001", gateId: "G-1", expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] }),
        makeTicket({ id: "B-030", status: "BACKLOG", priority: "P1", title: "Reorganize flat src/lib/ into domain/adapters/routes target topology", expectedArtifacts: [], artifacts: [] }),
      ],
    });
    fs.rmSync(path.join(repo, ".cto-memory/reports/journal.json"), { force: true });

    const tdPath = path.join(repo, ".cto-memory/reports/tech-decision-brief.json");
    const baseTd = {
      authoredBy: "systems-architect",
      round: 1,
      contextBrief: "Repo audit confirmed zero runtime npm deps, flat src/lib/ directory debt, and direct streaming constraints; presenting D1..D4 for Human CTO decision before freezing contracts.",
      architectureOptions: [
        { id: "Option-A", name: "Browser-Only Storage", pros: ["Zero backend process"], cons: ["No atomic cross-tab erasure or key isolation"] },
        { id: "Option-B", name: "Hexagonal Local Node+SQLite Sidecar + Browser Fallback", pros: ["Zero new runtime deps", "Atomic erasureEpoch & clean port swap"], cons: ["Requires local sidecar in dev"] },
      ],
      recommendedOptionId: "Option-B",
      recommendationRationale: "Option-B preserves zero runtime deps while giving atomic erasure and a clean port seam to migrate to cloud later.",
      techDebtTriage: {
        nowTicketIds: ["B-001", "B-005"],
        deferredHighRiskNotes: ["B-006 (localhost CORS) deferred to Next — confirm with CTO"],
      },
      topologyAndContracts: {
        newModules: ["src/domain/safety/*", "src/adapters/*", "server/*"],
        targetTopologyChanged: true,
        targetTopologyTicketId: null,
        keyTradeoffs: ["Loopback 127.0.0.1:4174", "scryptSync PIN + exponential lockout", "8s > 6s > 4.5s timeouts"],
      },
      verificationSummary: {
        planPath: ".cto-memory/reports/verification-plan.json",
        nonLiveUseCases: [],
      },
    };

    // 1. targetTopologyChanged=true WITHOUT targetTopologyTicketId -> MUST FAIL request-hitl & check-artifacts!
    fs.writeFileSync(tdPath, JSON.stringify(baseTd, null, 2));
    const missingTopoTicket = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "tech-design", "--summary", "CTO Technical Decision Card (D1..D4)", "--repo", repo], repo);
    assert.equal(missingTopoTicket.code, 1, missingTopoTicket.out);
    assert.match(missingTopoTicket.out, /Topology Accountability/);

    // 2. Link real BACKLOG ticket B-030 -> request-hitl G-2 --kind tech-design + approve-hitl -> actor is human-cto & check-artifacts PASSES!
    baseTd.topologyAndContracts.targetTopologyTicketId = "B-030";
    fs.writeFileSync(tdPath, JSON.stringify(baseTd, null, 2));
    const okTdReq = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "tech-design", "--summary", "CTO Technical Decision Card (D1..D4 + B-030 topology ticket)", "--repo", repo], repo);
    assert.equal(okTdReq.code, 0, okTdReq.out);
    const tdChal = okTdReq.out.match(/HITL-G-2-TECH-DESIGN-[0-9A-F]{4}/)?.[0];
    assert.ok(tdChal, okTdReq.out);

    const hsPath = path.join(repo, ".cto-memory/reports/hitl-state.json");
    const hs = JSON.parse(fs.readFileSync(hsPath, "utf8"));
    hs.checkpoints["G-2:tech-design"].requestedAt = new Date(Date.now() - 6000).toISOString();
    fs.writeFileSync(hsPath, JSON.stringify(hs, null, 2));

    const okTdApp = run("node", [CTO_FLOW, "approve-hitl", "G-2", "--kind", "tech-design", "--challenge", tdChal, "--user-response", "Approved Option-B; keep B-030 in backlog.", "--repo", repo], repo);
    assert.equal(okTdApp.code, 0, okTdApp.out);

    const journal = JSON.parse(fs.readFileSync(path.join(repo, ".cto-memory/reports/journal.json"), "utf8"));
    const appEntry = journal.entries.find((e) => e.kind === "hitl-approval");
    assert.equal(appEntry.actor, "human-cto");

    // 3. Mid-execution Human CTO steering directive
    const steerRes = run("node", [CTO_FLOW, "steer", "--gate", "G-3", "--directive", "Pull B-006 into current sprint and enforce strict CORS origin check.", "--supersedes", "D2", "--repo", repo], repo);
    assert.equal(steerRes.code, 0, steerRes.out);
    const updatedLedger = JSON.parse(fs.readFileSync(path.join(repo, ".cto-memory/reports/ledger.json"), "utf8"));
    assert.equal(updatedLedger.ctoDirectives.length, 1);
    assert.equal(updatedLedger.ctoDirectives[0].actor, "human-cto");

    const artOk = run("node", [CHECK_ARTIFACTS, "--repo", repo], repo);
    assert.equal(artOk.code, 0, artOk.out);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("Multi-cycle adaptability: cycle start (hotfix/tech-debt), intakeMode=technical, amend, reopen-gate, and audited waive-gate vs silent SKIPPED", () => {
  const CHECK_ARTIFACTS = path.join(KIT_DIR, "scripts/check-artifacts.mjs");
  const repo = createTempGitRepo("feat/multi-cycle");
  try {
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();
    // Completed Track B run (all G-1..G-5 PASSED) -> next returns COMPLETE
    writeLedger(repo, {
      project: "demo-multicycle",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, hitlSignoff: "chat", atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-05T12:00:00Z" },
        { id: "G-3", status: "PASSED" },
        { id: "G-4", status: "PASSED" },
        { id: "G-5", status: "PASSED", hitlApprovedAt: "2026-12-05T13:00:00Z" },
      ],
      tickets: [
        makeTicket({ id: "T-001", gateId: "G-1", expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] }),
      ],
    });
    fs.rmSync(path.join(repo, ".cto-memory/reports/journal.json"), { force: true });
    assert.equal(JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out).action, "COMPLETE");

    // 1. Start a hotfix cycle (Track A) inside a Track B repo -> next wakes up at G-3 PLAN_TICKETS!
    const startHotfix = run("node", [CTO_FLOW, "cycle", "start", "--type", "hotfix", "--title", "Fix header button alignment", "--repo", repo], repo);
    assert.equal(startHotfix.code, 0, startHotfix.out);
    const nextAfterHotfix = JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out);
    assert.equal(nextAfterHotfix.action, "PLAN_TICKETS");
    assert.equal(nextAfterHotfix.gateId, "G-3");

    // 2. Append-only amend mid-flight
    const amendRes = run("node", [CTO_FLOW, "amend", "--summary", "Add keyboard Escape close handler for modal", "--adds-fr", "FR-9", "--adds-uc", "UC-6", "--repo", repo], repo);
    assert.equal(amendRes.code, 0, amendRes.out);

    // 3. Start a tech-debt cycle (Track T, intakeMode=technical) -> allows referencing B-001..B-005 without Catch-22!
    const startDebt = run("node", [CTO_FLOW, "cycle", "start", "--type", "tech-debt", "--title", "Fix B-001 and B-005 backlog items", "--repo", repo], repo);
    assert.equal(startDebt.code, 0, startDebt.out);
    const ledgerT = JSON.parse(fs.readFileSync(path.join(repo, ".cto-memory/reports/ledger.json"), "utf8"));
    ledgerT.tickets.push(makeTicket({ id: "T-020", type: "intake", gateId: "G-2", cycleId: ledgerT.activeCycleId, status: "IN_PROGRESS", expectedArtifacts: [".cto-memory/reports/intake-brief.json"], artifacts: [], handoffs: [] }));
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/ledger.json"), JSON.stringify(ledgerT, null, 2));

    fs.writeFileSync(path.join(repo, ".cto-memory/reports/intake-brief.json"), JSON.stringify({
      intakeMode: "technical",
      authoredBy: "systems-architect",
      intakeTicketId: "T-020",
      round: 1,
      contextBrief: "Technical backlog sprint targeting B-001 and B-005 from G-1 security audit; scoping exact rollout constraints and verification targets without unnecessary product UX ceremony.",
      featuresDraft: [{ id: "F-TD1", name: "Supply Chain & Timeout Hardening", surface: "backend" }],
      grayAreas: ["Raising Worker fetch timeout affects cold-start latency budgets."],
      questions: [
        { id: "Q1", axis: "nfrSlaAndFailMode", why: "Aligns B-001 and B-005 timeout budgets with production SLA.", prompt: "Confirm fixing B-001 and B-005 with 18s client > 15s Worker timeout budget?", options: ["(Recommended) Yes, 18s > 15s", "Use 12s > 10s"] },
      ],
      explicitAssumptions: [{ id: "A1", statement: "No UI screens are modified in this tech-debt cycle.", requiresConfirmation: true }],
      techDebtTriageOwner: "product-manager",
    }, null, 2));
    assert.equal(run("node", [CHECK_ARTIFACTS, "--repo", repo], repo).code, 0);

    // 4. reopen-gate G-2 increments epoch cleanly
    const reopenRes = run("node", [CTO_FLOW, "reopen-gate", "G-2", "--reason", "Rethinking persistence layer after CTO review", "--repo", repo], repo);
    assert.equal(reopenRes.code, 0, reopenRes.out);
    const afterReopen = JSON.parse(fs.readFileSync(path.join(repo, ".cto-memory/reports/ledger.json"), "utf8"));
    assert.ok(afterReopen.gates.find((g) => g.id === "G-2").epoch >= 3);

    // 5. Silent manual SKIPPED on Track B G-5 is BLOCKED by next; Two-Phase waive-gate G-5 succeeds cleanly!
    const startFeat = run("node", [CTO_FLOW, "cycle", "start", "--type", "feature", "--title", "Feature cycle with waived G-5", "--repo", repo], repo);
    assert.equal(startFeat.code, 0, startFeat.out);
    const lFeat = JSON.parse(fs.readFileSync(path.join(repo, ".cto-memory/reports/ledger.json"), "utf8"));
    for (const g of lFeat.gates) {
      if (["G-2", "G-3", "G-4"].includes(g.id)) g.status = "PASSED";
      if (g.id === "G-5") g.status = "SKIPPED"; // silent unauthorized skip!
    }
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/ledger.json"), JSON.stringify(lFeat, null, 2));
    const blockedSkip = JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out);
    assert.notEqual(blockedSkip.action, "COMPLETE", "Silent unwaived G-5 SKIPPED must NOT complete!");
    assert.equal(blockedSkip.gateId, "G-5");

    // Audited Two-Phase waive-gate G-5 -> COMPLETE!
    const reqGateWaive = run("node", [
      CTO_FLOW, "request-hitl", "G-5", "--kind", "waive-gate",
      "--summary", "Human CTO requests waiving G-5 Bar-Raiser for internal prototype.",
      "--context-brief", "All G-1..G-4 checks, security red-team, and E2E passed. Human CTO explicitly chooses to waive G-5 Bar-Raiser for this internal iteration.",
      "--repo", repo,
    ], repo);
    assert.equal(reqGateWaive.code, 0, reqGateWaive.out);
    const gwChal = reqGateWaive.out.match(/HITL-G-5-WAIVE-GATE-[0-9A-F]{4}/)?.[0];
    assert.ok(gwChal, reqGateWaive.out);

    const hsPath = path.join(repo, ".cto-memory/reports/hitl-state.json");
    const hs = JSON.parse(fs.readFileSync(hsPath, "utf8"));
    hs.checkpoints["G-5:waive-gate"].requestedAt = new Date(Date.now() - 6000).toISOString();
    fs.writeFileSync(hsPath, JSON.stringify(hs, null, 2));

    const okWaive = run("node", [CTO_FLOW, "waive-gate", "G-5", "--challenge", gwChal, "--reason", "Internal prototype approved by Human CTO", "--user-response", "Waive G-5 for this cycle.", "--repo", repo], repo);
    assert.equal(okWaive.code, 0, okWaive.out);
    const doneNext = JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out);
    assert.equal(doneNext.action, "COMPLETE");
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("Principal Architecture Presentation Package: Anti-Bare-Questions, 3 Mermaid views in Glass-Box, --outcome revise Round 2 & export-adrs", () => {
  const CHECK_ARTIFACTS = path.join(KIT_DIR, "scripts/check-artifacts.mjs");
  const repo = createTempGitRepo("feat/principal-arch-dialogue");
  try {
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();
    writeLedger(repo, {
      project: "demo-principal-arch",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, hitlSignoff: "chat", atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "T-001", gateId: "G-1", expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] }),
        makeTicket({ id: "B-030", status: "BACKLOG", priority: "P1", title: "Target directory topology reform", expectedArtifacts: [], artifacts: [] }),
      ],
    });
    fs.rmSync(path.join(repo, ".cto-memory/reports/journal.json"), { force: true });

    const tdPath = path.join(repo, ".cto-memory/reports/tech-decision-brief.json");
    const pkg = {
      authoredBy: "systems-architect",
      archTicketId: "T-007",
      round: 1,
      contextNarrative: {
        repoBaseline: "Repository uses Node 24 built-in test/sqlite capabilities with strict zero-new-runtime-dependency policy and flat legacy lib/ directory.",
        problemAndConstraints: "We need atomic policy/alert persistence and low-latency enforcement without introducing heavy external infrastructure in Sprint 1.",
        fitWithTargetArchitecture: "By isolating persistence behind StorePort, Sprint 1 runs locally on node:sqlite and swaps cleanly to Docker/K8s + Postgres or Edge D1 later.",
      },
      diagrams: {
        asIs: { code: "flowchart LR\n  Client[\"Browser Client\"] --> External[\"Third-Party API\"]", caption: "As-Is baseline: browser talks directly to external API with no persistence or guardrail layer." },
        proposedSprint: { code: "flowchart LR\n  Client[\"Browser Client\"] --> Sidecar[\"Local Sidecar (Node 24)\"] --> Store[\"SQLite Store\"]", caption: "Proposed Sprint: hexagonal local sidecar on Node 24 built-ins preserving zero new runtime dependencies." },
        targetScaleUp: { code: "flowchart LR\n  Client[\"Browser Client\"] --> Edge[\"Container / K8s API\"] --> Db[\"Managed Postgres + Redis\"]", caption: "Target Scale-Up: swap StorePort adapter to managed Postgres/Redis in containers with zero domain rewrites." },
      },
      architectureOptions: [
        { id: "Option-A", name: "Browser-Only IndexedDB", pros: ["Zero local process"], cons: ["No server-side key isolation or atomic cross-tab reset"] },
        { id: "Option-B", name: "Local Node 24 Sidecar + Port Seam", pros: ["Zero new runtime deps", "Atomic transactions + clean scale-up seam"], cons: ["Single-process loopback SPOF in local mode"] },
      ],
      recommendedOptionId: "Option-B",
      recommendationRationale: "Option-B satisfies zero-dep policy while exposing a clean StorePort seam for future Docker/K8s scaling.",
      techDebtTriage: { nowTicketIds: ["B-001"], deferredHighRiskNotes: ["B-006 CORS origin hardening deferred to Next — confirm with Human CTO"] },
      topologyAndContracts: {
        newModules: ["src/domain/*", "src/adapters/*", "server/*"],
        targetTopologyChanged: true,
        targetTopologyTicketId: "B-030",
        keyTradeoffs: ["Node 24 chosen over Node 20 for built-in node:sqlite (0 deps)", "Loopback 127.0.0.1:4174"],
      },
      verificationSummary: { planPath: ".cto-memory/reports/verification-plan.json", nonLiveUseCases: [] },
      entryPointsAndTrustBoundaries: [
        { entryPoint: "Local HTTP API (/api/*)", trustBoundary: "Browser -> Loopback Sidecar", weakSpot: "Cross-origin / DNS rebinding", mitigationNow: "Strict loopback CORS allowlist + 32KB cap" },
      ],
      spofsAndScaleSeams: [
        { componentNow: "Local SQLite Sidecar", knownSpofOrBottleneck: "Single-process writer lock & in-memory sessions", blastRadius: "Local device only", portOrSeam: "StorePort", targetScaleUp: "Docker/K8s stateless API + Managed Postgres/Redis", migrationTrigger: "Multi-device sync or >50 concurrent users" },
      ],
      adrDrafts: [
        { id: "ADR-001", title: "Adopt Node 24 Built-in SQLite Sidecar Behind StorePort", context: "Need zero-dep persistence with atomic reset.", options: ["Option-A: IndexedDB", "Option-B: Node 24 SQLite Sidecar"], recommendedOption: "Option-B", rationale: "Eliminates runtime npm bloat while enabling atomic transactions and key isolation.", consequences: "Single-process local SPOF accepted for Sprint 1.", reversibility: "Swap StorePort adapter to Managed Postgres/D1 with zero domain changes." },
      ],
      targetScaleUpOptions: [
        { id: "T1", tier: "conservative", name: "Edge Worker + Managed SQLite", stackAndLibraries: ["Node 24", "Cloudflare D1"], relaxedRepoConstraints: [], pros: ["Lowest migration cost"], cons: ["Retains custom orchestration glue"], migrationTrigger: "Multi-device sync requested by >100 families" },
        { id: "T2", tier: "moderate", name: "Dedicated BFF + Managed Postgres + Auth Library", stackAndLibraries: ["Fastify", "Postgres", "BetterAuth"], relaxedRepoConstraints: ["Relax zero-new-runtime-dependency rule for auth and DB driver"], pros: ["Removes custom auth/storage boilerplate"], cons: ["Adds managed DB ops"], migrationTrigger: "Concurrent writes exceed single-writer SQLite ceiling" },
        { id: "T3", tier: "transformative", name: "Dedicated Workflow Engine & Unified Orchestrator", stackAndLibraries: ["Temporal", "Managed Postgres", "OpenTelemetry"], relaxedRepoConstraints: ["Relax zero-new-runtime-dependency rule", "Replace single-runtime SPA+Worker constraint with dedicated workflow backend"], pros: ["Eliminates provider zoo with durable retries and unified observability"], cons: ["Highest upfront migration effort"], migrationTrigger: "Multi-tenant enterprise SLA or complex multi-step pipelines" },
      ],
      recommendedTargetOptionId: "T2",
      targetScaleUpBacklogEpicId: "B-030",
      ctoQuestions: [
        { id: "Q1", topic: "Node runtime version", repoContext: "Short bare context", options: ["Node 20", "Node 24"], recommendation: "Node 24", recommendationWhy: "Built-in node:sqlite avoids native addon build failures." },
      ],
    };

    // 1. Bare question (repoContext < 40 chars) MUST FAIL Anti-Bare-Questions Rule!
    fs.writeFileSync(tdPath, JSON.stringify(pkg, null, 2));
    const bareQ = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "tech-design", "--summary", "Architecture presentation R1", "--repo", repo], repo);
    assert.equal(bareQ.code, 1, bareQ.out);
    assert.match(bareQ.out, /Anti-Bare-Questions Rule/);

    // 2. Fix repoContext >= 40 chars -> request-hitl G-2 --kind tech-design compiles full Glass-Box Architecture Presentation Card (3 Mermaid views + tables + ADR drafts)!
    pkg.ctoQuestions[0].repoContext = "Repository currently runs on Node 24/26 with a strict zero-new-runtime-dependency policy; Node 20 would require external sqlite bindings.";
    fs.writeFileSync(tdPath, JSON.stringify(pkg, null, 2));
    const reqR1 = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "tech-design", "--summary", "Principal Architecture Presentation R1 (3 Mermaid views + SPOF/Seams + ADR-001)", "--repo", repo], repo);
    assert.equal(reqR1.code, 0, reqR1.out);
    const chal1 = reqR1.out.match(/HITL-G-2-TECH-DESIGN-[0-9A-F]{4}/)?.[0];
    assert.ok(chal1, reqR1.out);

    const journal1 = JSON.parse(fs.readFileSync(path.join(repo, ".cto-memory/reports/journal.json"), "utf8"));
    const card1 = journal1.entries[journal1.entries.length - 1];
    assert.equal(card1.actor, "architect");
    assert.equal(card1.skillPath, "skills/systems-architect/SKILL.md");
    assert.equal(card1.blocks.filter((b) => b.type === "mermaid").length, 3);
    assert.equal(run("node", [CHECK_ARTIFACTS, "--repo", repo], repo).code, 0);

    // 3. Human CTO requests revision (--outcome revise) -> Round 2 with revisionDelta[] -> Approved -> export-adrs creates docs/adr/ADR-001-*.md!
    const hsPath = path.join(repo, ".cto-memory/reports/hitl-state.json");
    const hs1 = JSON.parse(fs.readFileSync(hsPath, "utf8"));
    hs1.checkpoints["G-2:tech-design"].requestedAt = new Date(Date.now() - 6000).toISOString();
    fs.writeFileSync(hsPath, JSON.stringify(hs1, null, 2));

    const revRes = run("node", [CTO_FLOW, "approve-hitl", "G-2", "--kind", "tech-design", "--challenge", chal1, "--outcome", "revise", "--user-response", "Add explicit ZooKeeper/distributed-lock note for multi-node coordination.", "--repo", repo], repo);
    assert.equal(revRes.code, 0, revRes.out);
    assert.equal(JSON.parse(fs.readFileSync(hsPath, "utf8")).checkpoints["G-2:tech-design"].status, "NEEDS_REVISION");

    pkg.round = 2;
    pkg.revisionDelta = [{ ctoFeedback: "Add distributed lock note", architecturalChange: "Updated SPOF #1 Target Scale-Up to include distributed coordination / Redis lock.", affectedAdrIds: ["ADR-001"] }];
    fs.writeFileSync(tdPath, JSON.stringify(pkg, null, 2));
    const reqR2 = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "tech-design", "--summary", "Principal Architecture Presentation R2 (incorporated CTO feedback)", "--repo", repo], repo);
    assert.equal(reqR2.code, 0, reqR2.out);
    const chal2 = reqR2.out.match(/HITL-G-2-TECH-DESIGN-[0-9A-F]{4}/)?.[0];
    assert.ok(chal2 && chal2 !== chal1);

    const hs2 = JSON.parse(fs.readFileSync(hsPath, "utf8"));
    hs2.checkpoints["G-2:tech-design"].requestedAt = new Date(Date.now() - 6000).toISOString();
    fs.writeFileSync(hsPath, JSON.stringify(hs2, null, 2));

    const appR2 = run("node", [CTO_FLOW, "approve-hitl", "G-2", "--kind", "tech-design", "--challenge", chal2, "--user-response", "Approved Option-B and ADR-001.", "--repo", repo], repo);
    assert.equal(appR2.code, 0, appR2.out);

    const expAdr = run("node", [CTO_FLOW, "export-adrs", "--repo", repo], repo);
    assert.equal(expAdr.code, 0, expAdr.out);
    assert.match(expAdr.out, /Exported 1 Accepted ADR/);
    const adrFiles = fs.readdirSync(path.join(repo, "docs/adr"));
    assert.equal(adrFiles.length, 1);
    const adrContent = fs.readFileSync(path.join(repo, "docs/adr", adrFiles[0]), "utf8");
    assert.match(adrContent, /Status:\*\* `Accepted`/);
    assert.match(adrContent, new RegExp(chal2));
    assert.equal(run("node", [CHECK_ARTIFACTS, "--repo", repo], repo).code, 0);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("21. Interactive Bootstrap HITL Questionnaire auto-generates on request-hitl and approves via --from-form", () => {
  const repo = createTempGitRepo("feat/hitl-form");
  try {
    writeLedger(repo, {
      project: "hitl-form-app",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, hitlSignoff: "chat", atlPaths: ["src/architecture.test.ts"] },
      gates: [{ id: "G-1", status: "PENDING" }],
      tickets: [],
    });
    const req = run("node", [
      CTO_FLOW, "request-hitl", "G-1", "--kind", "init",
      "--summary", "Initialize ledger for hitl-form-app with Track B strict governance",
      "--context-brief", "Detected Node 22 + TypeScript repository with existing unit tests and clean git working tree; ready to initialize Track B ledger.",
      "--repo", repo,
    ], repo);
    assert.equal(req.code, 0, req.out);
    const chal = req.out.match(/HITL-G-1-INIT-[0-9A-F]{4}/)?.[0];
    assert.ok(chal, req.out);

    const htmlPath = path.join(repo, ".cto-memory/reports", `hitl-${chal}.html`);
    const activePath = path.join(repo, ".cto-memory/reports", "hitl-active.html");
    assert.ok(fs.existsSync(htmlPath), "Expected per-challenge Bootstrap HTML questionnaire");
    assert.ok(fs.existsSync(activePath), "Expected hitl-active.html alias");
    const html = fs.readFileSync(htmlPath, "utf8");
    assert.match(html, /bootstrap@5\.3\.3/);
    assert.match(html, /SpeechRecognition/);
    assert.match(html, /whisperUrl/);
    assert.match(html, new RegExp(chal));

    // Backdate requestedAt past cooldown
    const hsPath = path.join(repo, ".cto-memory/reports/hitl-state.json");
    const hs = JSON.parse(fs.readFileSync(hsPath, "utf8"));
    hs.checkpoints["G-1:init"].requestedAt = new Date(Date.now() - 6000).toISOString();
    fs.writeFileSync(hsPath, JSON.stringify(hs, null, 2));

    // 1. Missing response file must fail loudly
    const miss = run("node", [CTO_FLOW, "approve-hitl", "G-1", "--kind", "init", "--challenge", chal, "--from-form", "--repo", repo], repo);
    assert.equal(miss.code, 1, miss.out);
    assert.match(miss.out, /not found/i);

    // 2. Mismatched challengeId in response file must fail loudly
    const respPath = path.join(repo, ".cto-memory/reports", `hitl-response-${chal}.json`);
    fs.writeFileSync(respPath, JSON.stringify({ schemaVersion: 1, challengeId: "HITL-WRONG-0000", outcome: "approved", answers: [] }, null, 2));
    const mismatch = run("node", [CTO_FLOW, "approve-hitl", "G-1", "--kind", "init", "--challenge", chal, "--from-form", "--repo", repo], repo);
    assert.equal(mismatch.code, 1, mismatch.out);
    assert.match(mismatch.out, /mismatch/i);

    // 3. Valid form response JSON approves cleanly with signedBy="hitl-form"
    fs.writeFileSync(respPath, JSON.stringify({
      schemaVersion: 1,
      challengeId: chal,
      gateId: "G-1",
      kind: "init",
      round: 1,
      outcome: "approved",
      answers: [{ id: "D1", selectedOption: "A", selectedLabel: "Approve G-1 (init)", customText: "", comment: "Looks great" }],
      assumptions: [],
      overallNotes: "Proceed with Track B",
    }, null, 2));
    const ok = run("node", [CTO_FLOW, "approve-hitl", "G-1", "--kind", "init", "--challenge", chal, "--from-form", "--repo", repo], repo);
    assert.equal(ok.code, 0, ok.out);
    const hsAfter = JSON.parse(fs.readFileSync(hsPath, "utf8"));
    assert.equal(hsAfter.checkpoints["G-1:init"].status, "APPROVED");
    assert.equal(hsAfter.checkpoints["G-1:init"].signedBy, "hitl-form");
    assert.match(hsAfter.checkpoints["G-1:init"].userResponse, /D1=A/);
    assert.match(hsAfter.checkpoints["G-1:init"].userResponse, /Proceed with Track B/);

    // 4. Multi-locale artifact enforcement: preferredLocale="ru" blocks untranslated intake-brief.json and renders 100% localized RU pack when locales.ru is present
    writeLedger(repo, {
      project: "hitl-form-app",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, hitlSignoff: "chat", preferredLocale: "ru", atlPaths: ["src/architecture.test.ts"] },
      gates: [{ id: "G-1", status: "PASSED" }, { id: "G-2", status: "PENDING" }],
      tickets: [makeTicket({ id: "T-005", gateId: "G-2", type: "intake", status: "IN_PROGRESS" })],
    });
    const briefPath = path.join(repo, ".cto-memory/reports/intake-brief.json");
    const briefBase = {
      intakeMode: "technical",
      authoredBy: "architect",
      intakeTicketId: "T-005",
      round: 1,
      techDebtTriageOwner: "product-manager",
      contextBrief: "Repository uses Node 22 + TypeScript with zero runtime dependencies and requires explicit stakeholder approval on runtime boundaries before design freeze.",
      featuresDraft: [{ id: "F-1", name: "Guardrail Engine", surface: "both" }],
      grayAreas: ["Browser audio streaming races finalized text transcripts across providers."],
      questions: [{
        id: "Q1",
        axis: "scopeAndUseCases",
        why: "Language scope governs dictionary rules and fallback notices across engines.",
        prompt: "Which languages must be supported in MVP?",
        options: ["RU + EN (Recommended)", "EN only"],
      }],
      explicitAssumptions: [{ id: "A1", statement: "All checks run offline in CI without live API keys." }],
    };
    fs.writeFileSync(briefPath, JSON.stringify(briefBase, null, 2));
    const missingRu = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "intake", "--brief-file", ".cto-memory/reports/intake-brief.json", "--summary", "Intake R1 missing RU locale", "--repo", repo], repo);
    assert.equal(missingRu.code, 1, missingRu.out);
    assert.match(missingRu.out, /locales\.ru/);

    briefBase.locales = {
      ru: {
        contextBrief: "Репозиторий на Node 22 + TypeScript без новых runtime-зависимостей; перед заморозкой архитектуры нужно зафиксировать продуктовые границы.",
        featuresDraft: [{ id: "F-1", name: "Движок защитных правил" }],
        grayAreas: ["Прямой аудио-стриминг опережает финализацию текста у провайдеров."],
        questions: [{
          id: "Q1",
          why: "Языковой скоуп определяет словари правил и поведение при фоллбэке.",
          prompt: "Какие языки поддерживаем в MVP?",
          options: ["RU + EN (Рекомендуется)", "Только EN"],
        }],
        explicitAssumptions: [{ id: "A1", statement: "Все проверки запускаются офлайн в CI без живых ключей API." }],
      },
    };
    fs.writeFileSync(briefPath, JSON.stringify(briefBase, null, 2));
    const withRu = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "intake", "--brief-file", ".cto-memory/reports/intake-brief.json", "--summary", "Intake R1 with full RU locale", "--repo", repo], repo);
    assert.equal(withRu.code, 0, withRu.out);
    const chalRu = withRu.out.match(/HITL-G-2-INTAKE-[0-9A-F]{4}/)?.[0];
    assert.ok(chalRu, withRu.out);
    const htmlRu = fs.readFileSync(path.join(repo, ".cto-memory/reports", `hitl-${chalRu}.html`), "utf8");
    assert.match(htmlRu, /Какие языки поддерживаем в MVP\?/);
    assert.match(htmlRu, /Прямой аудио-стриминг опережает финализацию текста/);
    assert.match(htmlRu, /Все проверки запускаются офлайн в CI/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("22. D5 Target Scale-Up 3-Horizon Choice (Conservative/Moderate/Transformative), Challenge Repo Constraints & Backlog Epic Accountability", () => {
  const repo = createTempGitRepo("feat/d5-target-scaleup");
  try {
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();
    writeLedger(repo, {
      project: "d5-scaleup-app",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: false, hitlSignoff: "chat", atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "B-022", gateId: "G-1", status: "BACKLOG", title: "Directory topology reform" }),
        makeTicket({ id: "E-010", gateId: "G-1", type: "epic", status: "BACKLOG", title: "Target Scale-Up Architecture Evolution" }),
        makeTicket({ id: "T-007", gateId: "G-2", status: "IN_PROGRESS", title: "Architecture presentation" }),
      ],
    });

    const tdPath = path.join(repo, ".cto-memory/reports/tech-decision-brief.json");
    const basePkg = {
      authoredBy: "systems-architect",
      archTicketId: "T-007",
      round: 1,
      contextNarrative: {
        repoBaseline: "Small React + Node repo with an inherited zero-new-runtime-dependencies rule and multiple ad-hoc provider adapters.",
        problemAndConstraints: "Need lean Sprint 1 delivery while letting the Human CTO decide whether to keep or relax repo constraints for long-term scale-up.",
        fitWithTargetArchitecture: "All Sprint 1 adapters sit behind vendor-free ports so Target Scale-Up swaps cleanly.",
      },
      diagrams: {
        asIs: { code: "flowchart LR\n  UI[\"SPA\"] --> API[\"Worker\"]", caption: "As-Is baseline showing current static SPA calling single edge Worker." },
        proposedSprint: { code: "flowchart LR\n  UI[\"SPA\"] --> Port[\"DomainPort\"] --> API[\"Worker\"]", caption: "Proposed Sprint 1 adds pure domain ports without breaking existing callers." },
        targetScaleUp: { code: "flowchart LR\n  UI[\"SPA\"] --> Engine[\"Dedicated Workflow Engine\"]", caption: "Target Scale-Up swaps adapter behind DomainPort to dedicated workflow engine." },
      },
      architectureOptions: [
        { id: "Option-A", name: "Inline helpers", pros: ["Fast initial setup"], cons: ["Tightly coupled"] },
        { id: "Option-B", name: "Hexagonal domain + ports", pros: ["Clean seams"], cons: ["Extra files"] },
      ],
      recommendedOptionId: "Option-B",
      recommendationRationale: "Option-B isolates Sprint 1 logic behind swappable ports.",
      techDebtTriage: { nowTicketIds: [], deferredHighRiskNotes: [] },
      topologyAndContracts: { newModules: ["src/domain/"], targetTopologyChanged: true, targetTopologyTicketId: "B-022", keyTradeoffs: ["Pure domain ports"] },
      verificationSummary: { planPath: ".cto-memory/reports/verification-plan.json", nonLiveUseCases: [] },
      targetScaleUpOptions: [
        { id: "T1", tier: "conservative", name: "Evolution on current stack", stackAndLibraries: ["Worker", "D1"], relaxedRepoConstraints: [], pros: ["Low migration cost"], cons: ["Keeps provider zoo"], migrationTrigger: "Multi-device sync needed" },
        { id: "T2", tier: "moderate", name: "Selective libraries + BFF", stackAndLibraries: ["Fastify", "Postgres"], relaxedRepoConstraints: ["Relax zero-deps rule for auth/DB"], pros: ["Less custom glue"], cons: ["Adds DB ops"], migrationTrigger: "Concurrent writes exceed edge limits" },
        { id: "T3", tier: "transformative", name: "Dedicated Workflow Engine", stackAndLibraries: ["Temporal", "LangGraph"], relaxedRepoConstraints: [], pros: ["Unified orchestration"], cons: ["Higher migration effort"], migrationTrigger: "Complex multi-agent workflows" },
      ],
      recommendedTargetOptionId: "T2",
      targetScaleUpBacklogEpicId: "E-999",
    };

    // 1. Transformative option with empty relaxedRepoConstraints[] AND non-existent E-999 MUST FAIL!
    fs.writeFileSync(tdPath, JSON.stringify(basePkg, null, 2));
    const failRes = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "tech-design", "--summary", "D5 invalid test", "--repo", repo], repo);
    assert.equal(failRes.code, 1, failRes.out);
    assert.match(failRes.out, /relaxedRepoConstraints/);
    assert.match(failRes.out, /E-999.*does not exist/);

    // 2. Fix relaxedRepoConstraints on T3 and link real Backlog Epic E-010 -> PASS & renders D5 in journal + Bootstrap HTML!
    basePkg.targetScaleUpOptions[2].relaxedRepoConstraints = ["Relax zero-new-runtime-dependencies rule", "Replace static-only Worker constraint with dedicated workflow engine"];
    basePkg.targetScaleUpBacklogEpicId = "E-010";
    fs.writeFileSync(tdPath, JSON.stringify(basePkg, null, 2));
    const okRes = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "tech-design", "--summary", "D5 valid 3-horizon presentation with E-010 backlog epic", "--repo", repo], repo);
    assert.equal(okRes.code, 0, okRes.out);
    const chal = okRes.out.match(/HITL-G-2-TECH-DESIGN-[0-9A-F]{4}/)?.[0];
    assert.ok(chal, okRes.out);

    const html = fs.readFileSync(path.join(repo, ".cto-memory/reports", `hitl-${chal}.html`), "utf8");
    assert.match(html, /D5/);
    assert.match(html, /Relaxed repo rules:/);
    assert.match(html, /E-010/);
    assert.match(html, /Dedicated Workflow Engine/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("23. Product Brainstorm (P1..Pn + Backlog Epic), Reused Repo Capabilities & AI Pipeline Strategy (D6)", () => {
  const repo = createTempGitRepo("feat/brainstorm-and-reuse");
  try {
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();
    writeLedger(repo, {
      project: "brainstorm-reuse-app",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: true, hitlSignoff: "chat", atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "E-011", gateId: "G-1", type: "epic", status: "BACKLOG", title: "Product Expansion Ideas (Next)" }),
        makeTicket({ id: "E-012", gateId: "G-1", type: "epic", status: "BACKLOG", title: "Target Scale-Up Architecture" }),
        makeTicket({ id: "B-022", gateId: "G-1", status: "BACKLOG", title: "Directory topology reform" }),
        makeTicket({ id: "T-005", gateId: "G-2", type: "intake", status: "IN_PROGRESS", title: "Intake Q&A" }),
        makeTicket({ id: "T-007", gateId: "G-2", status: "IN_PROGRESS", title: "Architecture presentation" }),
      ],
    });

    // 1. Product Brainstorm P1..P2 + non-existent epic fails, then valid E-011 passes & renders P1..P2 in Bootstrap HTML
    const intakePath = path.join(repo, ".cto-memory/reports/intake-brief.json");
    const intake = {
      intakeMode: "technical",
      authoredBy: "architect",
      intakeTicketId: "T-005",
      round: 1,
      techDebtTriageOwner: "product-manager",
      contextBrief: "Repository exposes an existing edge LLM proxy and interactive UI; stakeholder confirms core scope and optional product extensions.",
      featuresDraft: [{ id: "F-1", name: "Core Feature", surface: "both" }],
      grayAreas: ["Async LLM review latency vs fast local rules."],
      questions: [{ id: "Q1", axis: "scopeAndUseCases", why: "Lock core scope before Sprint 1 build.", prompt: "Confirm core MVP scope?", options: ["Core MVP (Recommended)", "Extended"] }],
      explicitAssumptions: [{ id: "A1", statement: "All rules verified offline in CI." }],
      productBrainstorm: [
        { id: "P1", title: "User Interest Profile", userValue: "Personalizes session responses based on user-declared hobbies and level.", effortDelta: "+1 pt Now", recommendedDecision: "next" },
        { id: "P2", title: "Neutral Session Topic Digest", userValue: "Shows a privacy-safe high-level summary of conversation themes.", effortDelta: "Next sprint", recommendedDecision: "next" },
      ],
      productExpansionBacklogEpicId: "E-999",
    };
    fs.writeFileSync(intakePath, JSON.stringify(intake, null, 2));
    const badEpic = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "intake", "--brief-file", ".cto-memory/reports/intake-brief.json", "--summary", "Intake with bad epic", "--repo", repo], repo);
    assert.equal(badEpic.code, 1, badEpic.out);
    assert.match(badEpic.out, /E-999.*does not exist/);

    intake.productExpansionBacklogEpicId = "E-011";
    fs.writeFileSync(intakePath, JSON.stringify(intake, null, 2));
    const okIntake = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "intake", "--brief-file", ".cto-memory/reports/intake-brief.json", "--summary", "Intake with valid P1..P2 brainstorm", "--repo", repo], repo);
    assert.equal(okIntake.code, 0, okIntake.out);
    const chalIn = okIntake.out.match(/HITL-G-2-INTAKE-[0-9A-F]{4}/)?.[0];
    const htmlIn = fs.readFileSync(path.join(repo, ".cto-memory/reports", `hitl-${chalIn}.html`), "utf8");
    assert.match(htmlIn, /User Interest Profile/);
    assert.match(htmlIn, /E-011/);

    // 2. Tech decision brief: deterministic-only with empty knownSemanticGaps[] MUST FAIL; valid reusedRepoCapabilities[] + aiPipelineStrategy PASSES & renders D6!
    const tdPath = path.join(repo, ".cto-memory/reports/tech-decision-brief.json");
    const td = {
      authoredBy: "systems-architect",
      archTicketId: "T-007",
      round: 1,
      contextNarrative: {
        repoBaseline: "Existing repository already hosts a budget-capped /llm/v1/chat/completions proxy alongside static SPA.",
        problemAndConstraints: "Need fast deterministic safety checks plus an explicit decision on reusing the existing LLM proxy as an async judge.",
        fitWithTargetArchitecture: "All adapters sit behind vendor-free ports with zero dangling test-only hooks.",
      },
      diagrams: {
        asIs: { code: "flowchart LR\n  SPA[\"SPA\"] --> Proxy[\"LLM Proxy\"]", caption: "As-Is baseline with existing LLM proxy already deployed on edge." },
        proposedSprint: { code: "flowchart LR\n  SPA[\"SPA\"] --> Guard[\"Hybrid Guard\"] --> Proxy[\"LLM Proxy\"]", caption: "Proposed Sprint 1 wires fast deterministic check plus async LLM judge." },
        targetScaleUp: { code: "flowchart LR\n  SPA[\"SPA\"] --> Engine[\"Dedicated Engine\"]", caption: "Target Scale-Up consolidates pipeline into dedicated workflow engine." },
      },
      architectureOptions: [
        { id: "Option-A", name: "Deterministic only", pros: ["Sub-15ms zero network"], cons: ["Misses spoken paraphrases"] },
        { id: "Option-B", name: "Hybrid deterministic + existing LLM proxy judge", pros: ["Catches semantic paraphrases reusing existing proxy"], cons: ["Async latency on secondary check"] },
      ],
      recommendedOptionId: "Option-B",
      recommendationRationale: "Reuses existing LLM proxy so asyncSafetyCheck is wired in production with zero dangling hooks.",
      techDebtTriage: { nowTicketIds: [], deferredHighRiskNotes: [] },
      topologyAndContracts: { newModules: ["src/domain/"], targetTopologyChanged: true, targetTopologyTicketId: "B-022", keyTradeoffs: ["Hybrid guard"] },
      verificationSummary: { planPath: ".cto-memory/reports/verification-plan.json", nonLiveUseCases: [] },
      targetScaleUpOptions: [
        { id: "T1", tier: "conservative", name: "Edge evolution", stackAndLibraries: ["Edge Worker"], relaxedRepoConstraints: [], pros: ["Low migration cost"], cons: ["Custom glue"], migrationTrigger: "Multi-device sync needed" },
        { id: "T2", tier: "moderate", name: "BFF + managed DB", stackAndLibraries: ["Fastify", "Postgres"], relaxedRepoConstraints: ["Relax zero-deps for DB driver"], pros: ["Less custom glue"], cons: ["Adds DB ops"], migrationTrigger: "High write concurrency" },
        { id: "T3", tier: "transformative", name: "Dedicated Workflow Engine", stackAndLibraries: ["Temporal", "OpenTelemetry"], relaxedRepoConstraints: ["Relax zero-deps rule", "Replace edge-only constraint"], pros: ["Unified orchestration"], cons: ["Higher migration effort"], migrationTrigger: "Enterprise multi-tenant SLA" },
      ],
      recommendedTargetOptionId: "T2",
      targetScaleUpBacklogEpicId: "E-012",
      reusedRepoCapabilities: [
        { capability: "Edge LLM Proxy (/llm/v1/chat/completions)", sourcePath: "worker/llm.js", disposition: "reuse-now", rationale: "Already deployed with budget cap and model allowlist; ideal for async semantic judge." },
      ],
      aiPipelineStrategy: undefined,
    };
    // 2a. hasAiPipeline=true without aiPipelineStrategy MUST FAIL!
    fs.writeFileSync(tdPath, JSON.stringify(td, null, 2));
    const missingAi = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "tech-design", "--summary", "Tech brief missing aiPipelineStrategy", "--repo", repo], repo);
    assert.equal(missingAi.code, 1, missingAi.out);
    assert.match(missingAi.out, /D6 aiPipelineStrategy is required/);

    // 2b. deterministic-only with empty knownSemanticGaps[] and empty tokenomicsControls[] MUST FAIL!
    td.aiPipelineStrategy = {
      mode: "deterministic-only",
      rationale: "Evaluating deterministic-only baseline without secondary LLM call.",
      knownSemanticGaps: [],
      tokenomicsControls: [],
    };
    fs.writeFileSync(tdPath, JSON.stringify(td, null, 2));
    const badAi = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "tech-design", "--summary", "Tech brief missing semantic gaps & tokenomics", "--repo", repo], repo);
    assert.equal(badAi.code, 1, badAi.out);
    assert.match(badAi.out, /knownSemanticGaps/);
    assert.match(badAi.out, /tokenomicsControls/);

    td.aiPipelineStrategy = {
      mode: "hybrid-deterministic-and-llm-judge",
      rationale: "Fast <15ms deterministic pre-check plus async LLM JSON judge reusing existing worker/llm.js proxy.",
      knownSemanticGaps: [],
      tokenomicsControls: [
        "Rolling context compaction keeping last 6 turns plus top-5 topic digest",
        "Pre-send filler & noise stripping before async LLM judge invocation",
      ],
    };
    fs.writeFileSync(tdPath, JSON.stringify(td, null, 2));
    const okTd = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "tech-design", "--summary", "Tech brief with reused capabilities, hybrid AI judge & tokenomics", "--repo", repo], repo);
    assert.equal(okTd.code, 0, okTd.out);
    const chalTd = okTd.out.match(/HITL-G-2-TECH-DESIGN-[0-9A-F]{4}/)?.[0];
    const htmlTd = fs.readFileSync(path.join(repo, ".cto-memory/reports", `hitl-${chalTd}.html`), "utf8");
    assert.match(htmlTd, /Existing Repo Capabilities Disposition/);
    assert.match(htmlTd, /hybrid-deterministic-and-llm-judge/);
    assert.match(htmlTd, /Rolling context compaction/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("24. Test Architect (G-2:test-plan): next routing, HITL form & idempotent materialize-test-plan into G-3 / BACKLOG", () => {
  const repo = createTempGitRepo("feat/test-architect");
  try {
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();
    writeLedger(repo, {
      project: "test-arch-app",
      projectProfile: { track: "B", hasWebUi: true, hasAiPipeline: true, hitlSignoff: "chat", atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-05T11:50:00Z", hitlApprovedAt: "2026-12-05T11:55:00Z" },
        { id: "G-2", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "T-005", gateId: "G-2", type: "intake", status: "DONE", title: "PM Intake" }),
        makeTicket({ id: "T-006", gateId: "G-2", type: "task", status: "DONE", title: "Spec & Architecture" }),
      ],
    });
    // Minimal journal + G-2:intake / G-2:tech-design checkpoints so cto-flow next reaches G-2 HITL routing
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/journal.json"), JSON.stringify({
      project: "test-arch-app",
      entries: [{ id: "J-001", kind: "step", gateId: "G-2", actor: "architect", timestamp: "2026-12-05T12:00:00Z", title: "G-2 step", skillPath: "skills/test-architect/SKILL.md", contextBrief: "Grounded G-2 context brief for test strategy.", summary: "Completed spec & arch." }],
    }, null, 2));
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/intake-brief.json"), JSON.stringify({
      intakeMode: "product",
      authoredBy: "product-manager",
      intakeTicketId: "T-005",
      round: 1,
      techDebtTriageOwner: "product-manager",
      contextBrief: "Grounded G-2 context brief covering repository stack, runtime boundaries, and audit baseline for deterministic verification.",
      featuresDraft: [{ id: "F-1", name: "Voice Core", surface: "both" }],
      grayAreas: ["Streaming audio boundary and zero-key E2E verification."],
      questions: [
        { id: "Q1", axis: "scopeAndUseCases", why: "Scope determines voice language rules.", prompt: "Supported languages?", options: ["EN + RU (Recommended)", "EN only"] },
        { id: "Q2", axis: "uiUxAndAccess", why: "UI access control boundary.", prompt: "Access protection?", options: ["PIN gate (Recommended)", "None"] },
        { id: "Q3", axis: "dataPrivacyRetention", why: "Data retention compliance.", prompt: "Retention cap?", options: ["7 days (Recommended)", "Indefinite"] },
        { id: "Q4", axis: "nfrSlaAndFailMode", why: "Fail-mode resilience.", prompt: "Fail mode?", options: ["Fail-closed (Recommended)", "Fail-open"] },
        { id: "Q5", axis: "constraintsAndTimebox", why: "Sprint scope box.", prompt: "Delivery timebox?", options: ["1 sprint MVP (Recommended)", "Multi-sprint"] },
      ],
      coverageAxes: { scopeAndUseCases: ["Q1"], uiUxAndAccess: ["Q2"], dataPrivacyRetention: ["Q3"], nfrSlaAndFailMode: ["Q4"], constraintsAndTimebox: ["Q5"] },
      explicitAssumptions: [{ id: "A1", statement: "Offline CI tests required for all flows." }],
    }, null, 2));
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/hitl-state.json"), JSON.stringify({
      checkpoints: {
        "G-2:intake": { gateId: "G-2", kind: "intake", status: "APPROVED", requestedAt: "2026-12-05T11:56:00Z", approvedAt: "2026-12-05T11:57:00Z", challengeId: "HITL-G-2-INTAKE-0001" },
      },
    }, null, 2));

    const vpPath = path.join(repo, ".cto-memory/reports/verification-plan.json");
    const vp = {
      authoredBy: "test-architect",
      useCases: [
        {
          id: "UC-1",
          plannedVerificationMode: "browser-synthetic-media-e2e",
          externalDeps: ["Media Capture"],
          requiresUiVisual: true,
          testabilityEnabler: "Playwright with --use-fake-device-for-media-stream and generated WAV audio fixture.",
        },
      ],
      existingTestGaps: [
        {
          id: "TG-1",
          area: "Audio Pipeline",
          existingCoverage: "Unit mocks only",
          missingEdgeCase: "Corrupt or empty audio frame handling during live reconnect",
          severity: "high",
          recommendedLayer: "browser-synthetic-media-e2e",
        },
        {
          id: "TG-2",
          area: "Retry Jitter",
          existingCoverage: "Happy path only",
          missingEdgeCase: "Backoff jitter distribution under burst quota errors",
          severity: "medium",
          recommendedLayer: "unit",
        },
      ],
      syntheticHarnessProposals: [
        {
          id: "H1",
          title: "Playwright Fake-Mic Synthetic Audio E2E Harness",
          targetBoundary: "Browser getUserMedia audio capture",
          mechanism: "Generate 16kHz mono WAV fixture and feed via Chromium --use-file-for-fake-audio-capture in Playwright.",
          zeroKeyCompatible: true,
          commandOrEntrypoint: "npx playwright test e2e/synthetic-audio.spec.ts",
          artifactsProduced: [".cto-memory/reports/screenshots/uc1-audio.png"],
          effortDelta: "+1 pt Now",
          recommendedDecision: "now",
        },
        {
          id: "H2",
          title: "Long-Duration Fuzz Audio Stress Harness",
          targetBoundary: "Audio playback ring buffer",
          mechanism: "Stream 10-minute synthetic WebM audio through ring buffer and assert zero memory growth.",
          zeroKeyCompatible: true,
          commandOrEntrypoint: "npm run test:fuzz",
          artifactsProduced: [".cto-memory/reports/e2e-evidence.json"],
          effortDelta: "Next sprint",
          recommendedDecision: "next",
        },
      ],
      edgeCaseMatrix: [
        { scenario: "UC-1 live media capture + disconnect", layers: ["unit", "integration", "browser-synthetic-media-e2e"], notes: "Verifies real WebAudio graph + UI recovery" },
      ],
    };
    fs.writeFileSync(vpPath, JSON.stringify(vp, null, 2));

    // 1. next --json must prompt HITL request for G-2:test-plan before G-2:gate
    const next1 = JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out);
    assert.equal(next1.action, "REQUEST_HITL");
    assert.match(next1.command, /--kind test-plan/);

    // 2. request-hitl G-2 --kind test-plan generates Bootstrap HTML with gaps, harnesses & matrix
    const req = run("node", [CTO_FLOW, "request-hitl", "G-2", "--kind", "test-plan", "--brief-file", ".cto-memory/reports/verification-plan.json", "--summary", "Test Strategy & Synthetic E2E Harness Plan", "--repo", repo], repo);
    assert.equal(req.code, 0, req.out);
    const chal = req.out.match(/HITL-G-2-TEST-PLAN-[0-9A-F]{4}/)?.[0];
    assert.ok(chal, req.out);

    const html = fs.readFileSync(path.join(repo, ".cto-memory/reports", `hitl-${chal}.html`), "utf8");
    assert.match(html, /Existing Test Suite Gaps/);
    assert.match(html, /Playwright Fake-Mic Synthetic Audio E2E Harness/);
    assert.match(html, /Multi-Layer Edge-Case Matrix/);

    // 3. Approve G-2:test-plan -> next --json emits MATERIALIZE_TEST_PLAN
    const hsPath = path.join(repo, ".cto-memory/reports/hitl-state.json");
    const hs = JSON.parse(fs.readFileSync(hsPath, "utf8"));
    hs.checkpoints["G-2:test-plan"].requestedAt = new Date(Date.now() - 6000).toISOString();
    fs.writeFileSync(hsPath, JSON.stringify(hs, null, 2));

    const app = run("node", [CTO_FLOW, "approve-hitl", "G-2", "--kind", "test-plan", "--challenge", chal, "--user-response", "Approved H1 Now, H2 Next.", "--repo", repo], repo);
    assert.equal(app.code, 0, app.out);

    const next2 = JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out);
    assert.equal(next2.action, "MATERIALIZE_TEST_PLAN");

    // 4. materialize-test-plan converts H1 & TG-1 -> G-3 TODO tickets, H2 & TG-2 -> BACKLOG tickets
    const mat1 = run("node", [CTO_FLOW, "materialize-test-plan", "--brief-file", ".cto-memory/reports/verification-plan.json", "--repo", repo], repo);
    assert.equal(mat1.code, 0, mat1.out);
    assert.match(mat1.out, /2 G-3 ticket\(s\).*2 BACKLOG ticket\(s\)/);

    const ledgerAfter = JSON.parse(fs.readFileSync(path.join(repo, ".cto-memory/reports/ledger.json"), "utf8"));
    const refs = new Map(ledgerAfter.tickets.filter((t) => t.sourceRef).map((t) => [t.sourceRef, t]));
    assert.equal(refs.get("test-plan:H1")?.gateId, "G-3");
    assert.equal(refs.get("test-plan:H1")?.status, "TODO");
    assert.equal(refs.get("test-plan:TG-1")?.gateId, "G-3");
    assert.equal(refs.get("test-plan:TG-1")?.status, "TODO");
    assert.equal(refs.get("test-plan:H2")?.status, "BACKLOG");
    assert.equal(refs.get("test-plan:TG-2")?.status, "BACKLOG");

    // 5. Idempotency + next --json advances past test-plan to G-2:gate HITL
    const mat2 = run("node", [CTO_FLOW, "materialize-test-plan", "--brief-file", ".cto-memory/reports/verification-plan.json", "--repo", repo], repo);
    assert.equal(mat2.code, 0, mat2.out);
    assert.match(mat2.out, /0 G-3 ticket\(s\).*0 BACKLOG ticket\(s\)/);

    const jMat = JSON.parse(fs.readFileSync(path.join(repo, ".cto-memory/reports/journal.json"), "utf8"));
    const matEntry = (jMat.entries || []).find((e) => /Materialized Test Architect plan/.test(e.title || ""));
    assert.ok(matEntry, "materialize-test-plan must auto-record in Glass-Box journal.json");
    assert.ok(matEntry.ru && Array.isArray(matEntry.ru.blocks), "materialize-test-plan journal entry must have RU blocks");

    const next3 = JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out);
    assert.equal(next3.action, "REQUEST_HITL");
    assert.match(next3.command, /request-hitl G-2 --kind gate/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("25. Delivery Pack export-pack produces GitHub-native README.md + offline index.html and excludes internal agent memory", () => {
  const repo = createTempGitRepo("feat/export-pack");
  try {
    const reports = path.join(repo, ".cto-memory/reports");
    fs.mkdirSync(path.join(reports, "screenshots"), { recursive: true });
    fs.mkdirSync(path.join(reports, "mockups"), { recursive: true });
    fs.mkdirSync(path.join(repo, ".cto-memory/agents/orchestrator"), { recursive: true });
    fs.mkdirSync(path.join(repo, "docs/adr"), { recursive: true });

    fs.writeFileSync(path.join(reports, "ledger.json"), JSON.stringify({
      project: "pack-demo",
      activeCycleId: "C-001",
      projectProfile: { track: "B" },
      gates: [
        { id: "G-1", status: "PASSED", hitlApprovedAt: "2026-12-09T10:00:00Z" },
        { id: "G-5", status: "PASSED", hitlApprovedAt: "2026-12-09T12:00:00Z" },
      ],
      tickets: [
        { id: "T-001", status: "DONE" },
        { id: "T-002", status: "DONE" },
      ],
    }, null, 2));
    fs.writeFileSync(path.join(reports, "ledger-data.js"), "window.__CTO_LEDGER__ = {};\n");
    fs.writeFileSync(path.join(reports, "ledger-viewer.html"), "<html><body>Ledger</body></html>");
    fs.writeFileSync(path.join(reports, "journal.json"), JSON.stringify({ entries: [{ id: "J-001" }] }, null, 2));
    fs.writeFileSync(path.join(reports, "cto-journal.html"), "<html><body>Journal</body></html>");
    fs.writeFileSync(path.join(reports, "cto-journal-data.js"), "window.__CTO_JOURNAL__ = {};\n");
    fs.writeFileSync(path.join(reports, "cto-summary.html"), "<html><body>Summary</body></html>");
    fs.writeFileSync(path.join(reports, "cto-summary-data.js"), "window.__CTO_SUMMARY__ = {};\n");
    fs.writeFileSync(path.join(reports, "hitl-state.json"), JSON.stringify({
      checkpoints: {
        "G-2:intake": {
          challengeId: "HITL-G-2-INTAKE-1234",
          status: "APPROVED",
          approvedAt: "2026-12-09T10:30:00Z",
          userResponse: "Q1=A; Q2=B; Approved.",
        },
      },
    }, null, 2));
    fs.writeFileSync(path.join(reports, "hitl-HITL-G-2-INTAKE-1234.html"), "<html><body>HITL Form</body></html>");
    fs.writeFileSync(path.join(reports, "hitl-active.html"), "<html><body>Active Copy</body></html>");
    fs.writeFileSync(path.join(reports, "verification-receipts.json"), JSON.stringify({ receipts: [] }));
    fs.writeFileSync(path.join(reports, "review-report.md"), "# Review\nVerdict: PASS\n");
    fs.writeFileSync(path.join(reports, "bar-raiser-round-1.md"), "# Bar-Raiser\nVerdict: GO\n");
    // Valid 8-byte PNG signature + dummy bytes
    fs.writeFileSync(path.join(reports, "screenshots/uc-1.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    fs.writeFileSync(path.join(reports, "mockups/screen.html"), "<html><body>Mockup</body></html>");
    fs.writeFileSync(path.join(repo, ".cto-memory/agents/orchestrator/memory.md"), "PRIVATE MEMORY DO NOT EXPORT\n");
    fs.writeFileSync(path.join(repo, "docs/SPEC.md"), "# Spec\n");
    fs.writeFileSync(path.join(repo, "docs/ARCHITECTURE.md"), "# Architecture\n");
    fs.writeFileSync(path.join(repo, "docs/adr/ADR-001-sample.md"), "# ADR-001\n");

    const exp = run("node", [CTO_FLOW, "export-pack", "--run-id", "demo-run", "--out", "docs/cto-packs/demo-run", "--repo", repo], repo);
    assert.equal(exp.code, 0, exp.out);

    const outDir = path.join(repo, "docs/cto-packs/demo-run");
    for (const rel of [
      "index.html",
      "README.md",
      "manifest.json",
      "cto-summary.html",
      "cto-journal.html",
      "ledger-viewer.html",
      "hitl-HITL-G-2-INTAKE-1234.html",
      "review-report.md",
      "bar-raiser-round-1.md",
      "screenshots/uc-1.png",
      "mockups/screen.html",
    ]) {
      assert.equal(fs.existsSync(path.join(outDir, rel)), true, `Missing exported file ${rel}`);
    }

    for (const excluded of ["hitl-state.json", "hitl-active.html", "verification-receipts.json", "memory.md"]) {
      assert.equal(fs.existsSync(path.join(outDir, excluded)), false, `Internal file ${excluded} must not be exported`);
    }

    const readme = fs.readFileSync(path.join(outDir, "README.md"), "utf8");
    assert.match(readme, /!\[uc-1\.png\]\(screenshots\/uc-1\.png\)/);
    assert.match(readme, /docs\/SPEC\.md/);
    assert.match(readme, /\.\.\/\.\.\/SPEC\.md/);
    assert.match(readme, /bar-raiser-round-1\.md/);
    assert.match(readme, /HITL-G-2-INTAKE-1234/);

    const indexHtml = fs.readFileSync(path.join(outDir, "index.html"), "utf8");
    assert.match(indexHtml, /\.\/cto-summary\.html/);
    assert.match(indexHtml, /\.\/cto-journal\.html/);
    assert.match(indexHtml, /\.\/ledger-viewer\.html/);
    assert.match(indexHtml, /\.\/hitl-HITL-G-2-INTAKE-1234\.html/);
    assert.match(indexHtml, /\.\/screenshots\/uc-1\.png/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("26. G-4 Repo Rules Compliance Matrix enforces 100% coverage of ledger.rulesMatrix[] (R-XX) and blocks FAIL", () => {
  const repo = createTempGitRepo("feat/rules-compliance");
  try {
    fs.appendFileSync(path.join(repo, ".git/info/exclude"), "\n/.cto-memory/\n");
    fs.mkdirSync(path.join(repo, ".cto-memory/reports"), { recursive: true });
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src/architecture.test.ts"), "export const LEGACY_ALLOWLIST = [];\ntest('a', () => expect(1).toBe(1));\n");
    run("git", ["add", "src/architecture.test.ts"], repo);
    run("git", ["commit", "-m", "Add ATL baseline"], repo);
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();

    fs.writeFileSync(path.join(repo, ".cto-memory/reports/e2e-report.md"), "# E2E Report\n- UC-1: PASS verified end-to-end across core flow.\n");
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/security-report.md"), "# Security Report\nVerdict: PASS. Checked OWASP boundaries and sanitization with 0 blockers.\n");
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/retrospective.md"), "# Retrospective\nWhat went well: clean adherence. What to improve: automate rule checks.\n");
    writeLedger(repo, {
      project: "rules-demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      rulesMatrix: [
        { id: "R-01", rule: "Pure domain never imports transport adapters", source: "docs/conventions.md", enforcedInCi: true, occurrences: 0, status: "PASS", ticketId: "T-01" },
        { id: "R-02", rule: "Plain imperative commit subjects without type prefixes", source: "CLAUDE.md", enforcedInCi: false, occurrences: 0, status: "PASS", ticketId: "T-01" },
        { id: "R-03", rule: "Comments state why only (1-2 lines), no code restatement", source: "docs/conventions.md", enforcedInCi: false, occurrences: 0, status: "PASS", ticketId: "T-01" },
      ],
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-06T10:00:00Z", hitlApprovedAt: "2026-12-06T10:05:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-06T10:10:00Z" },
        { id: "G-3", status: "PASSED" },
        { id: "G-4", status: "PENDING" },
        { id: "G-5", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "T-01", type: "audit", gateId: "G-1", expectedArtifacts: ["src/architecture.test.ts"], artifacts: ["src/architecture.test.ts"] }),
        makeTicket({ id: "T-20", type: "e2e", gateId: "G-4", expectedArtifacts: [".cto-memory/reports/e2e-report.md"], artifacts: [".cto-memory/reports/e2e-report.md"] }),
        makeTicket({ id: "T-21", type: "security", gateId: "G-4", verdict: "PASS", blockers: 0, majors: 0, expectedArtifacts: [".cto-memory/reports/security-report.md"], artifacts: [".cto-memory/reports/security-report.md"] }),
        makeTicket({ id: "T-22", type: "review", gateId: "G-4", blockers: 0, majors: 0, expectedArtifacts: [".cto-memory/reports/review-report.md"], artifacts: [".cto-memory/reports/review-report.md"] }),
        makeTicket({ id: "T-23", type: "retrospective", gateId: "G-4", expectedArtifacts: [".cto-memory/reports/retrospective.md"], artifacts: [".cto-memory/reports/retrospective.md"] }),
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);

    // Case 1: Omitting R-03 from ## Repo Rules Compliance MUST FAIL
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/review-report.md"), [
      "# Independent Review",
      "Verdict: PASS. SOLID/DRY and strict contract checks clean with 0 blockers.",
      "",
      "## Repo Rules Compliance",
      "| ID | Rule | Verdict | Evidence |",
      "|---|---|---|---|",
      "| R-01 | Pure domain isolation | PASS | Clean ATL imports |",
      "| R-02 | Imperative commits | PASS | Verified git log |",
    ].join("\n"));
    const miss = run("node", [CHECK_GATE, "G-4", "--repo", repo], repo);
    assert.equal(miss.code, 1, miss.out);
    assert.match(miss.out, /\[FAIL\] G-4 Repo Rules Compliance Matrix covers 100% of ledger\.rulesMatrix\[\] \(R-XX\) with 0 FAIL/);
    assert.match(miss.out, /Missing rule ID\(s\) in review-report\.md: R-03/);

    // Case 2: Covering R-01..R-03 with FAIL on R-02 MUST FAIL
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/review-report.md"), [
      "# Independent Review",
      "Verdict: PASS. SOLID/DRY and strict contract checks clean with 0 blockers.",
      "",
      "## Repo Rules Compliance",
      "| ID | Rule | Verdict | Evidence |",
      "|---|---|---|---|",
      "| R-01 | Pure domain isolation | PASS | Clean ATL imports |",
      "| R-02 | Imperative commits | FAIL | Found feat: prefix in commit |",
      "| R-03 | Comment hygiene | N/A | No non-obvious blocks touched |",
    ].join("\n"));
    const bad = run("node", [CHECK_GATE, "G-4", "--repo", repo], repo);
    assert.equal(bad.code, 1, bad.out);
    assert.match(bad.out, /\[FAIL\] G-4 Repo Rules Compliance Matrix covers 100% of ledger\.rulesMatrix\[\] \(R-XX\) with 0 FAIL/);
    assert.match(bad.out, /Failed\/violated repo rule\(s\): R-02/);

    // Case 3: 100% PASS / N/A MUST PASS the Repo Rules Compliance Matrix check
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/review-report.md"), [
      "# Independent Review",
      "Verdict: PASS. SOLID/DRY and strict contract checks clean with 0 blockers.",
      "",
      "## Repo Rules Compliance",
      "| ID | Rule | Verdict | Evidence |",
      "|---|---|---|---|",
      "| R-01 | Pure domain isolation | PASS | Clean ATL imports |",
      "| R-02 | Imperative commits | PASS | Plain imperative subjects across branch |",
      "| R-03 | Comment hygiene | N/A | All added functions are self-explanatory |",
    ].join("\n"));
    const ok = run("node", [CHECK_GATE, "G-4", "--repo", repo], repo);
    assert.match(ok.out, /\[PASS\] G-4 Repo Rules Compliance Matrix covers 100% of ledger\.rulesMatrix\[\] \(R-XX\) with 0 FAIL/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("27. HITL #0 (G-1:init) questionnaire explicitly asks Timebox & sync-ledger validates projectProfile.timebox", () => {
  const repo = createTempGitRepo("feat/init-timebox");
  try {
    fs.appendFileSync(path.join(repo, ".git/info/exclude"), "\n/.cto-memory/\n");
    fs.mkdirSync(path.join(repo, ".cto-memory/reports"), { recursive: true });

    const next0 = JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out);
    assert.equal(next0.action, "REQUEST_HITL");
    assert.match(next0.reason, /Timebox/i);

    const req = run(
      "node",
      [
        CTO_FLOW,
        "request-hitl",
        "G-1",
        "--kind",
        "init",
        "--summary",
        "Init G-1 audit",
        "--context-brief",
        "Detected TypeScript repository with src/ root; proposing Track B, 90 min live session timebox, strict interactive mode, and chat sign-off.",
        "--repo",
        repo,
      ],
      repo,
    );
    assert.equal(req.code, 0, req.out);
    const chal = req.out.match(/HITL-G-1-INIT-[0-9A-F]{4}/)?.[0];
    assert.ok(chal, req.out);

    const html = fs.readFileSync(path.join(repo, ".cto-memory/reports", `hitl-${chal}.html`), "utf8");
    assert.match(html, /Q-INIT-1/);
    assert.match(html, /Q-INIT-2/);
    assert.match(html, /Timebox & Session Budget/);
    assert.match(html, /60–90 min/);
    assert.match(html, /Таймбокс/);

    // sync-ledger.mjs rejects empty timebox and accepts explicit non-empty string
    writeLedger(repo, {
      project: "timebox-demo",
      projectProfile: { track: "B", timebox: "", hitlSignoff: "chat", hasWebUi: false, hasAiPipeline: false },
      gates: [{ id: "G-1", status: "PENDING" }],
      tickets: [],
    });
    const badSync = run("node", [SYNC_LEDGER, "--repo", repo], repo);
    assert.equal(badSync.code, 1, badSync.out);
    assert.match(badSync.out, /projectProfile\.timebox must be a non-empty string/);

    writeLedger(repo, {
      project: "timebox-demo",
      projectProfile: { track: "B", timebox: "90 min live session", hitlSignoff: "chat", hasWebUi: false, hasAiPipeline: false },
      gates: [{ id: "G-1", status: "PENDING" }],
      tickets: [],
    });
    const goodSync = run("node", [SYNC_LEDGER, "--repo", repo], repo);
    assert.equal(goodSync.code, 0, goodSync.out);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("28. Control-plane guards block Ghost DONE backlog tickets, duplicate titles, missing contracts.md symbols, and dropped D2 nowTicketIds", () => {
  const repo = createTempGitRepo("feat/control-guards");
  try {
    fs.appendFileSync(path.join(repo, ".git/info/exclude"), "\n/.cto-memory/\n");
    fs.mkdirSync(path.join(repo, ".cto-memory/reports"), { recursive: true });
    fs.mkdirSync(path.join(repo, ".cto-memory/shared"), { recursive: true });
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src/architecture.test.ts"), "export const LEGACY_ALLOWLIST = [];\ntest('a', () => expect(1).toBe(1));\n");
    fs.writeFileSync(path.join(repo, ".cto-memory/shared/contracts.md"), "## Ports\n- `TelemetrySink` records bounded safety events.\n");
    run("git", ["add", "src/architecture.test.ts"], repo);
    run("git", ["commit", "-m", "Add ATL baseline"], repo);
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();

    const common = {
      project: "guards-demo",
      projectProfile: { track: "B", timebox: "90 min live session", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-06T10:00:00Z", hitlApprovedAt: "2026-12-06T10:05:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-06T10:10:00Z" },
        { id: "G-3", status: "PENDING" },
      ],
    };

    // 1. Ghost DONE backlog ticket (no gateId, status DONE, empty artifacts, no resolvedByTicketId) MUST FAIL sync-ledger
    writeLedger(repo, {
      ...common,
      tickets: [
        makeTicket({ id: "T-10", gateId: "G-3", frIds: ["FR-1"], ucIds: ["UC-1"], ownedFiles: ["src/telemetry.ts"], expectedArtifacts: ["src/telemetry.ts"], artifacts: ["src/telemetry.ts"] }),
        {
          id: "B-015",
          type: "task",
          status: "DONE",
          priority: "P0",
          title: "Extract PromptBuilder and TelemetrySink",
          description: "Introduce TelemetrySink and PromptBuilder across voice sessions.",
          scope: ["src/telemetry.ts"],
          acceptanceCriteria: ["TelemetrySink implemented"],
          verificationCommands: ["npm test"],
        },
      ],
    });
    const ghostFail = run("node", [SYNC_LEDGER, "--repo", repo], repo);
    assert.equal(ghostFail.code, 1, ghostFail.out);
    assert.match(ghostFail.out, /B-015: DONE ticket without gateId cannot close with empty artifacts/);

    // 2. Duplicate non-DONE ticket titles MUST FAIL sync-ledger
    writeLedger(repo, {
      ...common,
      tickets: [
        {
          id: "B-001",
          type: "task",
          status: "BACKLOG",
          priority: "P1",
          title: "Add TelemetrySink observability adapter",
          description: "Introduce TelemetrySink interface and bounded adapter.",
          scope: ["src/telemetry.ts"],
          acceptanceCriteria: ["TelemetrySink implemented"],
          verificationCommands: ["npm test"],
        },
        {
          id: "B-002",
          type: "task",
          status: "BACKLOG",
          priority: "P1",
          title: "TelemetrySink observability adapter",
          description: "Duplicate backlog ticket for observability adapter.",
          scope: ["src/telemetry.ts"],
          acceptanceCriteria: ["TelemetrySink implemented"],
          verificationCommands: ["npm test"],
        },
      ],
    });
    const dupFail = run("node", [SYNC_LEDGER, "--repo", repo], repo);
    assert.equal(dupFail.code, 1, dupFail.out);
    assert.match(dupFail.out, /Duplicate non-DONE ticket title: B-001 <-> B-002/);

    // 3 & 4. G-3 rejects missing frozen contracts.md symbol (TelemetrySink) & dropped D2 nowTicketId (B-015)
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/tech-decision-brief.json"), JSON.stringify({
      techDebtTriage: { nowTicketIds: ["B-015"] },
    }));
    fs.writeFileSync(path.join(repo, "src/telemetry.ts"), "export const noop = true;\n");
    writeLedger(repo, {
      ...common,
      tickets: [
        makeTicket({ id: "T-10", gateId: "G-3", frIds: ["FR-1"], ucIds: ["UC-1"], ownedFiles: ["src/telemetry.ts"], expectedArtifacts: ["src/telemetry.ts"], artifacts: ["src/telemetry.ts"] }),
        {
          id: "B-015",
          type: "task",
          status: "DONE",
          priority: "P0",
          title: "Implement TelemetrySink port",
          description: "Implement TelemetrySink port in production source.",
          scope: ["src/telemetry.ts"],
          acceptanceCriteria: ["TelemetrySink implemented"],
          verificationCommands: ["npm test"],
          resolvedByTicketId: "T-10",
        },
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);
    const g3Fail = run("node", [CHECK_GATE, "G-3", "--repo", repo], repo);
    assert.equal(g3Fail.code, 1, g3Fail.out);
    assert.match(g3Fail.out, /\[FAIL\] Frozen contract symbols in \.cto-memory\/shared\/contracts\.md exist in production code — Missing from prod code: TelemetrySink/);
    assert.match(g3Fail.out, /\[PASS\] G-3 Slicing Coverage: every D2 nowTicketId is traced to a G-3 ticket/);

    // 5. Drop resolvedByTicketId & add TelemetrySink in src -> G-3 catches dropped D2 nowTicketId while passing symbol check
    fs.writeFileSync(path.join(repo, "src/telemetry.ts"), "export interface TelemetrySink { record(): void; }\n");
    writeLedger(repo, {
      ...common,
      tickets: [
        makeTicket({ id: "T-10", gateId: "G-3", frIds: ["FR-1"], ucIds: ["UC-1"], ownedFiles: ["src/telemetry.ts"], expectedArtifacts: ["src/telemetry.ts"], artifacts: ["src/telemetry.ts"] }),
        {
          id: "B-015",
          type: "task",
          status: "BACKLOG",
          priority: "P0",
          title: "Implement TelemetrySink port",
          description: "Implement TelemetrySink port in production source.",
          scope: ["src/telemetry.ts"],
          acceptanceCriteria: ["TelemetrySink implemented"],
          verificationCommands: ["npm test"],
        },
      ],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);
    const g3Drop = run("node", [CHECK_GATE, "G-3", "--repo", repo], repo);
    assert.equal(g3Drop.code, 1, g3Drop.out);
    assert.match(g3Drop.out, /\[PASS\] Frozen contract symbols in \.cto-memory\/shared\/contracts\.md exist in production code/);
    assert.match(g3Drop.out, /\[FAIL\] G-3 Slicing Coverage: every D2 nowTicketId is traced to a G-3 ticket — Dropped D2 nowTicketId\(s\) not traced to any G-3 ticket: B-015/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("29. Pre-Sprint Artifact-to-Ticket Reconciliation (check-traceability) catches dropped findings, ports, D2 items, and test-plan gaps before G-3 Builders start", () => {
  const repo = createTempGitRepo("feat/pre-sprint-reconcile");
  try {
    fs.appendFileSync(path.join(repo, ".git/info/exclude"), "\n/.cto-memory/\n");
    fs.mkdirSync(path.join(repo, ".cto-memory/reports"), { recursive: true });
    fs.mkdirSync(path.join(repo, ".cto-memory/shared"), { recursive: true });
    fs.mkdirSync(path.join(repo, "docs"), { recursive: true });
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src/architecture.test.ts"), "export const LEGACY_ALLOWLIST = [];\ntest('a', () => expect(1).toBe(1));\n");
    fs.writeFileSync(path.join(repo, "docs/SPEC.md"), "# Spec\n- FR-1: Safety\n- UC-1: Guardrail flow\n");
    fs.writeFileSync(path.join(repo, ".cto-memory/shared/contracts.md"), "## Ports\n- `TelemetrySink` bounded sink\n");
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/journal.json"), JSON.stringify({
      project: "reconcile-demo",
      entries: [
        { id: "J-001", kind: "step", gateId: "G-1", actor: "auditor", timestamp: "2026-12-06T10:00:00Z", title: "G-1", skillPath: "skills/repo-audit/SKILL.md", contextBrief: "G-1 audit", summary: "G-1 done" },
        { id: "J-002", kind: "step", gateId: "G-2", actor: "architect", timestamp: "2026-12-06T10:05:00Z", title: "G-2", skillPath: "skills/spec-intake/SKILL.md", contextBrief: "G-2 lock", summary: "G-2 done" },
      ],
    }, null, 2));
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/tech-decision-brief.json"), JSON.stringify({
      techDebtTriage: { nowTicketIds: ["B-015"] },
    }, null, 2));
    fs.writeFileSync(path.join(repo, ".cto-memory/reports/verification-plan.json"), JSON.stringify({
      syntheticHarnessProposals: [{ id: "H1", recommendedDecision: "now", title: "Harness 1" }],
      existingTestGaps: [{ id: "TG-1", severity: "high", area: "Safety", missingEdgeCase: "Empty input" }],
    }, null, 2));

    run("git", ["add", "src/architecture.test.ts", "docs/SPEC.md"], repo);
    run("git", ["commit", "-m", "Add baseline"], repo);
    const baselineSha = run("git", ["rev-parse", "HEAD"], repo).out.trim();

    // Case 1: Gaps across findings (B-999 missing), D2 (B-015 dropped), test-plan (H1, TG-1 unmaterialized), contracts.md (TelemetrySink unscoped)
    writeLedger(repo, {
      project: "reconcile-demo",
      projectProfile: { track: "B", timebox: "90 min live session", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      findings: [{ id: "L-01", area: "Observability", finding: "Missing telemetry", ticketId: "B-999" }],
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-06T10:00:00Z", hitlApprovedAt: "2026-12-06T10:05:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-06T10:10:00Z" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "T-10", status: "TODO", gateId: "G-3", frIds: ["FR-1"], ucIds: ["UC-1"], ownedFiles: ["src/core.ts"], expectedArtifacts: ["src/core.ts"], handoffs: [] }),
        { id: "B-015", type: "task", status: "BACKLOG", priority: "P0", title: "Add telemetry", description: "Telemetry sink port.", scope: ["src/telemetry.ts"], acceptanceCriteria: ["TelemetrySink"], verificationCommands: ["npm test"] },
      ],
    });

    const badCheck = run("node", [CTO_FLOW, "check-traceability", "--repo", repo], repo);
    assert.equal(badCheck.code, 1, badCheck.out);
    assert.match(badCheck.out, /Unresolved finding ticketId\(s\): L-01->B-999/);
    assert.match(badCheck.out, /Dropped D2 nowTicketId\(s\): B-015/);
    assert.match(badCheck.out, /Unmaterialized test-plan item\(s\): H1, TG-1/);
    assert.match(badCheck.out, /Frozen port\(s\) missing from all G-3 ticket scopes: TelemetrySink/);

    // cto-flow next MUST block G-3 Builder dispatch and emit FIX_TRACEABILITY_GAPS
    const nextBlocked = JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out);
    assert.equal(nextBlocked.action, "FIX_TRACEABILITY_GAPS");
    assert.equal(nextBlocked.role, "project-manager");

    // Case 2: Reconcile all gaps -> check-traceability exits 0 and next --json advances to DISPATCH_SUBAGENT
    writeLedger(repo, {
      project: "reconcile-demo",
      projectProfile: { track: "B", timebox: "90 min live session", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      findings: [{ id: "L-01", area: "Observability", finding: "Missing telemetry", ticketId: "B-015" }],
      gates: [
        { id: "G-1", status: "PASSED", baselineSha, initApprovedAt: "2026-12-06T10:00:00Z", hitlApprovedAt: "2026-12-06T10:05:00Z" },
        { id: "G-2", status: "PASSED", hitlApprovedAt: "2026-12-06T10:10:00Z" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [
        makeTicket({
          id: "T-10",
          status: "TODO",
          gateId: "G-3",
          frIds: ["FR-1"],
          ucIds: ["UC-1"],
          coversBacklogIds: ["B-015"],
          description: "Implement core flow and TelemetrySink port.",
          ownedFiles: ["src/core.ts", "src/telemetry.ts"],
          expectedArtifacts: ["src/telemetry.ts"],
          handoffs: [],
        }),
        makeTicket({
          id: "T-11",
          status: "TODO",
          gateId: "G-3",
          sourceRef: "test-plan:H1",
          description: "Harness H1 synthetic replay + TG-1 regression check.",
          ownedFiles: ["src/harness.test.ts"],
          expectedArtifacts: ["src/harness.test.ts"],
          handoffs: [],
        }),
        { id: "B-015", type: "task", status: "BACKLOG", priority: "P0", title: "Add telemetry", description: "Telemetry sink port.", scope: ["src/telemetry.ts"], acceptanceCriteria: ["TelemetrySink"], verificationCommands: ["npm test"] },
      ],
    });

    const goodCheck = run("node", [CTO_FLOW, "check-traceability", "--repo", repo], repo);
    assert.equal(goodCheck.code, 0, goodCheck.out);
    assert.match(goodCheck.out, /ART?IFACT-TO-TICKET RECONCILIATION \(PASS\)/);

    const jTrace = JSON.parse(fs.readFileSync(path.join(repo, ".cto-memory/reports/journal.json"), "utf8"));
    const traceEntry = (jTrace.entries || []).find((e) => /Pre-Sprint Artifact-to-Ticket Reconciliation \(PASS\)/.test(e.title || ""));
    assert.ok(traceEntry, "check-traceability must auto-record in Glass-Box journal.json");
    assert.equal(traceEntry.blocks?.[0]?.type, "table");
    assert.ok(traceEntry.ru && traceEntry.ru.blocks?.[0]?.type === "table", "check-traceability journal entry must include RU table");

    const nextOk = JSON.parse(run("node", [CTO_FLOW, "next", "--json", "--repo", repo], repo).out);
    assert.equal(nextOk.action, "DISPATCH_SUBAGENT");
    assert.equal(nextOk.ticketId, "T-10");
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});
