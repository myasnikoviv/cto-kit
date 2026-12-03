---
name: ticket-flow
description: PM prioritization (Now/Next/Later), slicing docs/TICKETS.md from LEDGER/SPEC, and parallel TDD execution by builder agents.
---

# Ticket Flow & Parallel Execution Skill

## Goal
Convert audit findings (`docs/LEDGER.md`) and/or product specs (`docs/SPEC.md` + `docs/ARCHITECTURE.md`) into prioritized architectural and product tickets, then execute `Now` tickets rapidly via parallel workers with strict acceptance gates.

## Step-by-Step Protocol

### 1. PM Prioritization (`Now / Next / Later`)
- **Ticket Sources:**
  - If invoked right after `repo-audit` (before a product brief) → convert `docs/LEDGER.md` findings into **Architectural / Remediation Tickets** (`Now` = fast ATL/CI gates, `Next / Later` = scaling, auth, observability).
  - If invoked after `spec-intake` and `ai-pipeline-architect` → merge product `AC` from `docs/SPEC.md` and relevant `LEDGER.md` items into one plan.
- **Now (Main Goal):** only tickets required to satisfy `AC` and critical ATL/CI boundaries within the current timebox.
- **Next / Later (Lateral Goals):** remaining `LEDGER.md` items logged in the backlog table with an explicit `Trigger to Start`.

### 2. Slice `docs/TICKETS.md` (using `templates/TICKETS.md`)
Every `Now` ticket must specify:
- **Stream & Parallelism:** execution stream and which tickets can run concurrently.
- **Owned Files:** strictly disjoint set of files/directories.
- **Contract:** reference to `docs/ARCHITECTURE.md` or `docs/LEDGER.md`.
- **Acceptance Criteria + Verification Commands:** exact commands (`npm test`, `npm run build`, `pytest`, `mypy`, etc.).

### 3. Parallel Execution (Orchestrator → Builders)
1. **Freeze Contracts First:** orchestrator defines shared types/interfaces first.
2. **Fan-Out (Parallel Builders):** launch parallel subagents (**Fast Coding** model class) on disjoint streams.
3. **TDD Rule for Every Builder:**
   - Behavioral tests ship with the implementation.
   - Verify the test fails when the logic is reverted.
   - Never modify files outside `Owned Files`.
4. **Sync Checkpoint:** after each batch, orchestrator wires shared entry points, runs the **full** test suite + build/type-check, updates `docs/TICKETS.md`, and commits cleanly.

## Definition of Done
- All `Now` tickets in `docs/TICKETS.md` are `DONE`.
- Full test suite, ATL tests, and build/type-check pass.
