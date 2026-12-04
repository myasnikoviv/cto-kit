---
name: ticket-flow
description: PM prioritization (Now/Next/Later), slicing docs/TICKETS.md from LEDGER/SPEC, and parallel TDD execution by builder agents.
---

# Ticket Flow & Parallel Execution Skill

## Goal
Convert audit findings (`docs/LEDGER.md`) and/or product specs (`docs/SPEC.md` + `docs/ARCHITECTURE.md`) into prioritized architectural and product tickets, then execute `Now` tickets rapidly via parallel workers with strict acceptance gates.

## Step-by-Step Protocol

### 1. PM Sprint Planning & Merging (`Now / Next / Later`)
- **Inputs:** existing audit tickets in `docs/ledger.json` + product `docs/SPEC.md` & `docs/ARCHITECTURE.md` + repo constraints (e.g., dependency limits) + **session goal & timebox** (e.g., 2-hour CTO interview).
- **Epic vs. Sprint:** group product features into an **Epic** (`E-*`), and assemble the timeboxed execution batch into a **Sprint** (`S-*`).
- **Cross-Reference & Merge:** identify overlaps between existing Audit tickets (e.g., AI pipeline decoupling, prompt isolation, guardrails, telemetry) and the new Product Epic — merge/link them instead of creating duplicate work.
- **CTO Abstraction Trade-Off:** when timebox or repo dependency rules forbid heavy runtime infra, satisfy the architecture via **clean abstract ports/contracts + lean POC implementation**, deferring heavy adapters to `BACKLOG` (`Next / Later`).
- **Timebox & Capacity:** assign Story Points (`1/2/3/5/8`), account for AI-assisted parallel speed, define the ordered **Sprint execution sequence** (parallel streams + dependencies), and **STOP for user approval** before launching builders.

### 2. Slice Tickets with Deterministic Story Points (`contracts/ledger-contract.md` + `templates/TICKET.md`)
All tickets (whether from `repo-audit` or `spec-intake`) **must** be created in `docs/ledger.json` using the exact schema in `contracts/ledger-contract.md` and fields from `templates/TICKET.md`.
Assign deterministic **Scrum Story Points (Fibonacci: `1, 2, 3, 5, 8`)** to every ticket based on **Occurrences + Layer Count + Contract/Schema Risk** (never estimate in hours):
- **`1 pt` (XS):** `0–2` occurrences, `1–2` files, no schema/API changes (e.g., ATL rule or strict compiler flag).
- **`2 pts` (S):** `3–10` occurrences or `2–4` files, single module/endpoint + behavioral tests.
- **`3 pts` (M):** `11–30` occurrences or `4–8` files, new port + adapter + integration/eval tests.
- **`5 pts` (L):** multi-surface feature (DB/persistence + backend + UI + AI guardrails).
- **`8 pts` (XL):** `30+` occurrences or cross-cutting refactor — **must be split** into `1–3 pt` cards before execution.

Every ticket must specify:
- **Points & Blast Radius:** deterministic Story Points + occurrence/file count.
- **Stream & Parallelism:** execution stream and which tickets can run concurrently.
- **Owned Files:** strictly disjoint set of files/directories.
- **Scope & Out of Scope:** explicit inclusion/exclusion boundaries.
- **Expected Artifacts:** exact files/docs/tests that must exist before `DONE`.
- **Contract:** reference to `docs/ARCHITECTURE.md` or `docs/ledger.json` findings.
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
