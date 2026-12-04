# Coding Agent Role Pipeline & Self-Healing Protocol

This contract defines **who executes each stage of a ticket**, how handoffs happen, and how the coding agent **self-heals** on test, ATL, build, or review failures without looping endlessly or cheating gates.

---

## 1. Strict Ticket Role Pipeline & Handoffs

Every executable ticket (`1–2 pts`) moves through four explicit roles (each transition updates `docs/ledger.json`):

1. **Orchestrator (`TODO → IN_PROGRESS`):**
   - Verifies prerequisites (Foundation/ATL gates green, contracts frozen, `Owned Files` disjoint).
   - Assigns ticket to a Builder with its exact `Scope`, `Out of Scope`, `Expected Artifacts`, and `Mandatory Quality Gates`.
2. **Builder / Developer (`IN_PROGRESS`):**
   - Implements behavior + behavioral tests strictly inside `Owned Files`.
   - Respects target repo invariants (`CLAUDE.md` / `conventions.md`), OOP/SOLID/DRY, and stack guides.
3. **Verifier / Tester (`IN_PROGRESS → IN_REVIEW`):**
   - Runs every `verificationCommand` (unit/integration tests, ATL tests, strict type-check, build, linter).
   - Verifies **Revert-Failure**: confirms new behavioral tests would fail if core logic is reverted.
   - Verifies **Artifact Gate**: confirms every file in `expectedArtifacts` exists on disk and copies verified paths into `artifacts`.
4. **Independent Reviewer (`IN_REVIEW → DONE` or `REWORK`):**
   - Runs in a **clean context on a different model family** against `templates/REVIEW_GATE.md` (SOLID/DRY/OOP, security/PII, spec compliance).
   - `0 Blocker/Major` → Orchestrator marks `DONE` and commits.
   - `Blocker/Major` found → spawns child ticket(s) (`parentId`) or routes back to Builder via the **Self-Healing Loop**.

---

## 2. Coding Agent Self-Healing Loop (Bounded Error Recovery)

Whenever Verifier or Independent Reviewer detects a failure (failing test, ATL boundary/SRP/DRY violation, type error, build error, or review defect):

1. **Classify Root Cause:**
   - *Implementation bug* → fix logic in `Owned Files`.
   - *SOLID / DRY / ATL violation* → refactor/extract helper or respect layer boundary.
   - *Contract / Spec ambiguity* → pause and escalate to Orchestrator / User (HITL).
2. **Anti-Cheat Rule (Non-Negotiable):**
   - **NEVER** silence a failing check by adding new files to `LEGACY_ALLOWLIST`, disabling tests, loosening compiler flags, or weakening assertions.
3. **Bounded Repair (Circuit Breaker = max 2–3 attempts):**
   - Apply minimal targeted fix → re-run **all** `verificationCommands` + ATL suite.
   - If still failing after **3 attempts**, **STOP immediately**: record the failure reason as a `Blocker` in `docs/ledger.json` and escalate to the user (HITL) to avoid wasting timebox/context.
4. **Milestone Self-Healing Ticket (Gate-Level Retrospective):**
   - Every completed ticket records its `executionLog` (`durationMin`, `attempts`, `issuesHit`, `resolutions`, `systemicFix`).
   - At each **Milestone Gate** (`gates[]` in `docs/ledger.json`, e.g., end of Batch / Sprint / Epic), the Orchestrator/Project Manager creates a dedicated **`retrospective` ticket** (`type: "retrospective"`, linked via `gate.selfHealingTicketId`) that aggregates all `executionLog` entries across completed tickets and applies systemic improvements to agent instructions, ATL checks, or repo docs so recurring issues are eliminated permanently.
