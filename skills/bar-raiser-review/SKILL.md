---
name: bar-raiser-review
description: Run a strictly zero-context, read-only Pro-model CTO Bar-Raiser evaluation after all sprint gates pass, feeding any blockers/majors into a bounded self-healing loop until APPROVE.
---

# Bar-Raiser Review Skill

## Purpose
Prevent confirmation bias, "AI theater", broken out-of-the-box DX, and subtle runtime/safety bugs by invoking a **completely zero-context `bar-raiser` agent (`Model: "pro"`)** after `G-4` (or right before final handoff to the user).

## When to Run
- Mandatory after `final-verify` (`G-4`) on any milestone, epic completion, or production PR.
- Also re-run in a **fresh zero-context session** after every Bar-Raiser Self-Healing pass (max 3 rounds).

## Execution Protocol
1. **Launch Zero-Context Subagent:**
   - Spawn a brand-new, clean-context `bar-raiser` session on **`Model: "pro"`** (e.g., `invoke_subagent` with `Model: "pro"`, `Role: "Independent CTO Bar-Raiser"`).
   - Pass **ONLY**:
     - The repository path and target branch vs. base branch (detected dynamically — `main`/`master`/default).
     - The verbatim original task/stakeholder brief.
     - Explicit instruction: follow `agents/bar-raiser.md`, stay strictly read-only, DO NOT read `.cto-memory/*`, and report explicit integer `blockers` and `majors` counts.
2. **Do NOT Prime or Defend:**
   - Never explain "why we took shortcuts" or summarize our own work in the prompt. Let the Bar-Raiser discover the truth directly from `git diff`, source files, `README.md`, `docs/`, tests, and build outputs.
3. **Record Report & Run Bounded Self-Healing Loop:**
   - The **Orchestrator** saves the Bar-Raiser's verbatim report to `.cto-memory/reports/bar-raiser-report.md` and updates the `G-5` ticket (`type: "bar-raiser"`, `verdict`, `blockers`, `majors`, `expectedArtifacts: [".cto-memory/reports/bar-raiser-report.md"]`, `artifacts: [".cto-memory/reports/bar-raiser-report.md"]`) in `.cto-memory/reports/ledger.json`, then runs `node .cto-kit/scripts/sync-ledger.mjs`.
   - If `blockers > 0` or `majors > 0` (or verdict is not `APPROVE` / `PASS` / `GO`):
     - Create targeted `type: "self-healing"` tickets, execute them, re-run verification, and spawn a **brand-new** zero-context `bar-raiser` session (up to `maxRounds = 3`). If Round 3 still fails, **STOP and escalate to Human-in-the-Loop (HITL)** with the report and diff.
   - Run `node .cto-kit/scripts/check-gate.mjs G-5` — exit code `0` confirms `G-5`; mark `G-5` as `PASSED` in `.cto-memory/reports/ledger.json` and run `node .cto-kit/scripts/sync-ledger.mjs` so `ledger-data.js` stays in sync.
