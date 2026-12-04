# Coding Agent Role Pipeline & Self-Healing Protocol

This contract defines **who executes each stage of a ticket**, how handoffs happen, and how the coding agent **self-heals** on test, ATL, build, or review failures without looping endlessly or cheating gates.

---

## 1. Strict Ticket Role Pipeline & Handoffs

Every executable ticket (`1–2 pts`) moves through four explicit roles (each transition updates `.cto-memory/reports/ledger.json`):

1. **Orchestrator (`TODO → IN_PROGRESS`):**
   - Verifies prerequisites (Foundation/ATL gates green, contracts frozen, `Owned Files` disjoint).
   - Assigns ticket to a Builder with its exact `Scope`, `Out of Scope`, `Expected Artifacts`, and `Mandatory Quality Gates`.
2. **Builder / Developer (`IN_PROGRESS`):**
   - Implements behavior + behavioral tests strictly inside `Owned Files`.
   - Respects target repo invariants (`CLAUDE.md` / `conventions.md`), OOP/SOLID/DRY, and stack guides.
3. **Verifier / Tester (`IN_PROGRESS → DONE` for `G-3` batch tickets, or `IN_REVIEW` at Sync Checkpoint):**
   - Runs every `verificationCommand` (unit/integration tests, ATL tests, strict type-check, build, linter) and confirms every path in `expectedArtifacts` exists on disk and is recorded in `artifacts`.
   - At the **Batch Sync Checkpoint / `G-4`**, confirms **Revert-Failure** on core behavioral tests and runs Live E2E (browser screenshots for Web UI, or live HTTP/CLI integration for non-UI).
4. **Independent Reviewer (`G-4` / Batch Checkpoint — Clean Context on `Pro`):**
   - Runs **once per parallel batch or at `G-4`** (not per `1 pt` ticket, avoiding excessive review overhead) against `templates/REVIEW_GATE.md`.
   - `0 Blocker/Major` → Orchestrator marks `review` ticket `DONE` in `G-4`.
   - `Blocker/Major` found → spawns `type: "self-healing"` child ticket(s) (`parentId`) and routes back to Builder (`status: "IN_PROGRESS"`) via the **Self-Healing Loop**.

---

## 2. Coding Agent Self-Healing Loop (Bounded Error Recovery)

Whenever Verifier or Independent Reviewer detects a failure (failing test, ATL boundary/SRP/DRY violation, type error, build error, or review defect):

1. **Classify Root Cause:**
   - *Implementation bug* → fix logic in `Owned Files`.
   - *SOLID / DRY / ATL violation* → refactor/extract helper or respect layer boundary.
   - *Contract / Spec ambiguity* → pause and escalate to Orchestrator / User (HITL).
2. **Anti-Cheat Rule (Non-Negotiable):**
   - **NEVER** silence a failing check by adding newly written files or new DTO duplication to `LEGACY_ALLOWLIST` (or `LEGACY_DRY_ALLOWLIST`), obfuscating vendor strings (`"open" + "ai"`), disabling tests, loosening compiler flags, or weakening assertions.
   - **NEVER** leave newly created backend/worker directories excluded from `tsconfig.json` / type-checking.
3. **Bounded Repair (Circuit Breaker = max 2–3 attempts):**
   - Apply minimal targeted fix → re-run targeted `Owned Files` unit tests if running as a parallel Builder (per `contracts/agent-runtime.md`), or re-run **all** `verificationCommands` + ATL suite sequentially at the Sync Checkpoint / Verifier pass.
   - If still failing after **3 attempts**, **STOP immediately**: record the failure reason as a `Blocker` in `.cto-memory/reports/ledger.json` and escalate to the user (HITL) to avoid wasting timebox/context.
4. **Milestone Self-Healing Ticket (Gate-Level Retrospective):**
   - Every completed ticket MUST record its `executionLog` (`durationMin`, `attempts`, `issuesHit`, `resolutions`, `systemicFix`) and structured `handoffs[]` before transitioning to `DONE`.
   - At each **Milestone Gate** (`gates[]` in `.cto-memory/reports/ledger.json`), the Orchestrator/Project Manager creates a dedicated **`retrospective` ticket** (`type: "retrospective"`, linked via `gate.selfHealingTicketId`) that aggregates all `executionLog` entries across completed tickets and applies systemic improvements.
5. **Zero-Context Bar-Raiser Loop (`G-5`, Bounded max 3 rounds):**
   - After `G-4` passes (including Live E2E screenshots, Security Red-Team, and Independent Review), invoke `bar-raiser` (`Model: "pro"`, strictly zero context — no `.cto-memory/`).
   - If the Bar-Raiser reports any `Blocker`, `Major`, or verdict other than `APPROVE`/`PASS`/`GO`, run a targeted Self-Healing pass, re-verify, and spawn a **brand-new** zero-context `bar-raiser` session (max 3 rounds). If Round 3 still fails, **STOP immediately and escalate to Human-in-the-Loop (HITL)** with the full report and diff.
