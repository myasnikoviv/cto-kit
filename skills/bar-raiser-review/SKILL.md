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
3. **Record Immutable Per-Round Report & Run Bounded Self-Healing Loop:**
   - Each Bar-Raiser round MUST have its **own atomic `1 pt` ticket** (`type: "bar-raiser"`, `gateId: "G-5"`, `round: <N>`) and its **own immutable report file** `.cto-memory/reports/bar-raiser-round-<N>.md` (NEVER overwrite Round 1 with Round 2 — preserve the full multi-round audit trail!).
   - The **Orchestrator** saves the Bar-Raiser's verbatim report to `.cto-memory/reports/bar-raiser-round-<N>.md`, records `verdict`, `blockers`, `majors`, `expectedArtifacts`, and `artifacts` in `.cto-memory/reports/ledger.json`, and runs `node .cto-kit/scripts/sync-ledger.mjs`.
   - If `blockers > 0` or `majors > 0` (or verdict is not `APPROVE` / `PASS` / `GO`):
     - Create targeted `type: "self-healing"` child tickets (`parentId: <brTicketId>`, `gateId: "G-5"`), execute them, re-run verification, and spawn a **brand-new** zero-context `bar-raiser` session (Round `N+1`, up to `maxRounds = 3`). If Round 3 still fails, **STOP and escalate to Human-in-the-Loop (HITL)** with all round reports and diff.
   - Generate the grounded Executive Summary (`skills/cto-summary/SKILL.md`) and run `node .cto-kit/scripts/check-gate.mjs G-5` (which runs `check-summary.mjs` automatically) — exit code `0` confirms `G-5`; mark `G-5` as `PASSED` in `.cto-memory/reports/ledger.json` and run `node .cto-kit/scripts/sync-ledger.mjs`.
