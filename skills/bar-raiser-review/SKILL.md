---
name: bar-raiser-review
description: Run a strictly zero-context, read-only Pro-model CTO Bar-Raiser evaluation after all sprint gates pass, feeding any blockers/majors into a bounded self-healing loop until Strong Hire.
---

# Bar-Raiser Review Skill

## Purpose
Prevent confirmation bias, "AI theater", broken out-of-the-box DX, and subtle runtime/safety bugs by invoking a **completely zero-context `bar-raiser` agent (`Model: "pro"`)** after `G-4` (or right before final handoff to the user).

## When to Run
- Mandatory after `final-verify` (`G-4`) on any milestone, epic completion, or interview/production PR.
- Also re-run in a **fresh zero-context session** after every Bar-Raiser Self-Healing pass (max 3 rounds).

## Execution Protocol
1. **Launch Zero-Context Subagent:**
   - Call `invoke_subagent` with `Model: "pro"`, `TypeName: "self"`, `Role: "Independent CTO Bar-Raiser"`.
   - Pass **ONLY**:
     - The repository path and branch vs. `main`.
     - The verbatim original task/interview brief.
     - Explicit instruction: follow `agents/bar-raiser.md`, stay strictly read-only, DO NOT read `.cto-memory/*`, and be ruthlessly objective.
2. **Do NOT Prime or Defend:**
   - Never explain "why we took shortcuts" or summarize our own work in the prompt. Let the Bar-Raiser discover the truth directly from `git diff`, source files, `README.md`, `docs/`, tests, and build outputs.
3. **Process the Verdict (Bounded Self-Healing Loop):**
   - Log the Bar-Raiser verdict and findings in `.cto-memory/reports/ledger.json` (as a `bar-raiser` gate / ticket with `handoffs[]`).
   - If `Blocker > 0` or `Major > 0` (or verdict < `Hire`):
     - Create targeted fix tickets (`type: "self-healing"`), execute them, re-run `npm test` + `npm run build` + Live E2E / Security checks, and invoke a **brand-new** zero-context `bar-raiser` session (up to `maxRounds = 3`).
   - If `Blocker === 0` and `Major === 0` and verdict is `Hire` or `Strong Hire`:
     - Mark Gate `G-5 (Bar-Raiser)` as `PASSED` and present the clean result + Bar-Raiser scorecard to the user.
