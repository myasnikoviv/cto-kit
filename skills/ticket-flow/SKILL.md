---
name: ticket-flow
description: PM prioritization (Now/Next/Later), slicing .cto-memory/reports/ledger.json from LEDGER/SPEC, and parallel TDD execution by builder agents.
---

# Ticket Flow & Parallel Execution Skill

## Goal
Convert audit findings (`.cto-memory/reports/ledger.json`) and/or product specs (`docs/SPEC.md` + `docs/ARCHITECTURE.md`) into prioritized architectural and product tickets, then execute `Now` tickets rapidly via parallel workers with strict acceptance gates.

## Step-by-Step Protocol

### 1. PM Sprint Planning, Gate-First Ordering & Atomicity (`Now / Next / Later`)
- **Inputs:** existing audit tickets in `.cto-memory/reports/ledger.json` + product `docs/SPEC.md` & `docs/ARCHITECTURE.md` + repo constraints (e.g., dependency limits) + **session goal & timebox** (from `projectProfile.timebox` in `ledger.json`).
- **Epic vs. Sprint:** group product features into an **Epic** (`E-*`), and assemble the timeboxed execution batch into a **Sprint** (`S-*`).
- **Gate-First Ordering (Prerequisite Phase 0):** before launching product builders, schedule `1 pt` Foundation/CI/ATL tickets first so the repo actively catches architectural, SOLID/DRY, and security violations on every new commit (if a linter/CI fix is deferred due to timebox, log an explicit ADR).
- **Atomicity Rule (Mandatory):** every executable ticket carrying a `gateId` (`G-1`..`G-5`) must be **`1–2 pts`** (one module / one vertical slice / 1–3 files). Any **`3+ pt`** Story is a **container only** (omit `gateId` on parent container stories) and **must be split into atomic `1–2 pt` child tickets (`parentId`, `gateId`)** before execution.
- **Cross-Reference, Backlog Deduplication & Full-Scope Slicing (Mandatory):** Before creating ANY new ticket, scan existing `BACKLOG` (`status: "BACKLOG"`) tickets in `ledger.json` and reuse/merge overlaps instead of creating duplicates. Trace every item in `tech-decision-brief.json` `techDebtTriage.nowTicketIds[]` into `G-3` tickets (`coversBacklogIds[]` / `resolvedByTicketId`) so zero selected ports or capabilities drop between slicing and coding. Never close a `B-XXX` ticket as `DONE` with empty `artifacts[]` or partial scope — link `resolvedByTicketId` / `implementedByTicketIds[]` only when 100% of its `acceptanceCriteria[]` are implemented, and split any deferred remainder into a new `BACKLOG` ticket.
- **CTO Abstraction Trade-Off:** when timebox or repo dependency rules forbid heavy runtime infra, satisfy the architecture via **clean abstract ports/contracts + lean POC implementation**, deferring heavy adapters to `BACKLOG` (`Next / Later`).
- **Timebox & Capacity:** assign Story Points (`1/2/3/5/8`), define the ordered **Sprint execution sequence** (parallel streams + dependencies), and pause for user approval (either at the single consolidated `G-1 + G-2` checkpoint in **Autonomous Timebox Mode**, or at `G-2` HITL sign-off via `cto-flow.mjs` in **Strict Interactive Mode**).

### 2. Slice Tickets with Deterministic Story Points (`contracts/ledger-contract.md` + `templates/TICKET.md`)
All tickets (whether from `repo-audit` or `spec-intake`) **must** be created in `.cto-memory/reports/ledger.json` using the exact schema in `contracts/ledger-contract.md` and fields from `templates/TICKET.md`.
Assign deterministic **Scrum Story Points (Fibonacci: `1, 2, 3, 5, 8`)** to every ticket based on **Occurrences + Layer Count + Contract/Schema Risk** (never estimate in hours):
- **`1 pt` (XS):** `0–2` occurrences, `1–2` files, no schema/API changes (e.g., ATL rule or strict compiler flag).
- **`2 pts` (S):** `3–10` occurrences or `2–4` files, single module/endpoint + behavioral tests.
- **`3 pts` (M):** `11–30` occurrences or `4–8` files, new port + adapter + integration/eval tests.
- **`5 pts` (L):** multi-surface feature (DB/persistence + backend + UI + AI guardrails).
- **`8 pts` (XL):** `30+` occurrences or cross-cutting refactor — **must be split** into atomic `1–2 pt` cards before execution.

Every ticket must specify:
- **Points & Blast Radius:** deterministic Story Points + occurrence/file count.
- **Model Tier (`modelTier`):** `fast-coding` for atomic `1–2 pt` implementation tickets; `top-reasoning` for architecture/design; `cross-model-review` for review.
- **Stream & Parallelism:** execution stream and which tickets can run concurrently.
- **Owned Files:** strictly disjoint set of files/directories.
- **Scope & Out of Scope:** explicit inclusion/exclusion boundaries.
- **Expected Artifacts:** exact files/docs/tests that must exist before `DONE`.
- **Contract & Traceability:** reference `docs/ARCHITECTURE.md`, `.cto-memory/shared/contracts.md`, and exact `FR-*` / `UC-*` IDs from `docs/SPEC.md` (plus `.cto-memory/reports/mockups/<screen>.html` and the UI Design Contract for any Web UI ticket).
- **Acceptance Criteria + Verification Commands:** exact commands (`npm test`, `npm run build`, `pytest`, `mypy`, etc.) and `UC-*` flow checks.

### 3. Parallel Execution, Role Handoffs & Agent Self-Healing
Follow `contracts/agent-self-healing.md` strictly for every ticket:
1. **Freeze Contracts First:** orchestrator defines shared types/interfaces first.
2. **Fan-Out (Parallel Builders):** launch parallel subagents (**Fast Coding** model class) on disjoint streams of atomic `1–2 pt` tickets.
3. **Role Pipeline (Timebox-Optimized):** `Orchestrator/PM → Parallel Builders` (disjoint `ownedFiles`, running **only targeted unit tests** for their own files) → **Sequential Sync Checkpoint Verifier** (full test suite + ATL + `build`/`type-check` once per batch, not a separate Verifier subagent per `1 pt` ticket). **Independent Reviewer (`Pro`)** runs at `G-4`.
4. **Bounded Self-Healing (Max 3 Attempts):** on any test, ATL, SOLID/DRY, or review failure, fix root cause without weakening gates or adding new `LEGACY_ALLOWLIST` entries; escalate to HITL after 3 failed attempts.
5. **Single-Writer Sync Checkpoint:** after each parallel batch, the Orchestrator/PM collects builder `executionLog` + `artifacts`, wires shared entry points, runs the **full** test suite + ATL + build/type-check, updates `.cto-memory/reports/ledger.json`, runs `node .cto-kit/scripts/sync-ledger.mjs`, verifies `node .cto-kit/scripts/check-gate.mjs G-3`, marks `gates[G-3].status = "PASSED"`, re-runs `node .cto-kit/scripts/sync-ledger.mjs`, and commits cleanly.

## Definition of Done
- All `Now` tickets in `.cto-memory/reports/ledger.json` are `DONE`.
- Full test suite, ATL tests, and build/type-check pass.
