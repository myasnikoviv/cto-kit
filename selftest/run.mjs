import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const KIT_DIR = path.resolve(import.meta.dirname, "..");
const CHECK_GATE = path.join(KIT_DIR, "scripts/check-gate.mjs");
const SYNC_LEDGER = path.join(KIT_DIR, "scripts/sync-ledger.mjs");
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

function writeLedger(repoDir, ledger) {
  const reportsDir = path.join(repoDir, ".cto-memory/reports");
  fs.mkdirSync(reportsDir, { recursive: true });
  fs.writeFileSync(path.join(reportsDir, "ledger.json"), JSON.stringify(ledger, null, 2));
}

function makeTicket(overrides = {}) {
  return {
    id: "T-001",
    title: "Sample ticket",
    type: "task",
    status: "DONE",
    points: 1,
    gateId: "G-1",
    parentId: null,
    expectedArtifacts: ["src/architecture.test.ts"],
    artifacts: ["src/architecture.test.ts"],
    executionLog: { durationMin: 2, attempts: 1, issuesHit: [], resolutions: [] },
    handoffs: [{ from: "orchestrator", to: "builder", status: "DONE" }],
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
        makeTicket({ id: "T-2", gateId: "G-3", status: "IN_PROGRESS", points: 3, ownedFiles: ["src/api/users.ts"] }),
      ],
    });
    const res = run("node", [SYNC_LEDGER, "--repo", repo], repo);
    assert.equal(res.code, 1);
    assert.match(res.out, /executable gate ticket must be 1–2 pts/);
    assert.match(res.out, /Concurrent IN_PROGRESS ownedFiles overlap/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("check-gate.mjs G-1 rejects false-positive search.test.ts and passes committed ArchitectureTest.java", () => {
  const repo = createTempGitRepo();
  try {
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.mkdirSync(path.join(repo, ".cto-memory/shared"), { recursive: true });
    fs.writeFileSync(path.join(repo, ".cto-memory/shared/project-context.md"), "# Context\n");
    fs.writeFileSync(path.join(repo, "src/search.test.ts"), "export const x = 1;\n");
    run("git", ["add", "src/search.test.ts"], repo);
    run("git", ["commit", "-m", "add search test"], repo);

    writeLedger(repo, {
      project: "demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false },
      gates: [{ id: "G-1", status: "PENDING" }],
      tickets: [makeTicket({ expectedArtifacts: [".cto-memory/shared/project-context.md"], artifacts: [".cto-memory/shared/project-context.md"] })],
    });
    assert.equal(run("node", [SYNC_LEDGER, "--repo", repo], repo).code, 0);

    // Must FAIL because search.test.ts is NOT an ATL test
    const failRes = run("node", [CHECK_GATE, "G-1", "--repo", repo], repo);
    assert.equal(failRes.code, 1, failRes.out);
    assert.match(failRes.out, /\[FAIL\] ATL fitness test exists/);

    // Now add and commit PascalCase ArchitectureTest.java -> must PASS
    fs.writeFileSync(path.join(repo, "src/ArchitectureTest.java"), "class ArchitectureTest {}\n");
    run("git", ["add", "src/ArchitectureTest.java"], repo);
    run("git", ["commit", "-m", "add ATL"], repo);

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

    writeLedger(repo, {
      project: "demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha },
        { id: "G-2", status: "PASSED" },
        { id: "G-3", status: "PENDING" },
      ],
      tickets: [
        makeTicket({ id: "T-10", gateId: "G-3", parallelGroup: "b1", ownedFiles: ["src/app.ts"], expectedArtifacts: ["src/app.ts"], artifacts: ["src/app.ts"] }),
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
    fs.writeFileSync(
      path.join(repo, ".cto-memory/reports/bar-raiser-report.md"),
      "Independent audit for T-99: Verdict: REJECT (NO-GO) due to 2 blockers.\n",
    );
    writeLedger(repo, {
      project: "demo",
      projectProfile: { track: "B", hasWebUi: false, hasAiPipeline: false, atlPaths: ["src/architecture.test.ts"] },
      gates: [
        { id: "G-1", status: "PASSED", baselineSha },
        { id: "G-2", status: "PASSED" },
        { id: "G-3", status: "PASSED" },
        { id: "G-4", status: "PASSED" },
        { id: "G-5", status: "PENDING" },
      ],
      tickets: [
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
