# Sequential Stage-Gate Pipeline & Governance Matrix

To prevent LLM instruction drift and skipped checks, `cto-kit` enforces a **5-stage sequential pipeline (`G-1 → G-2 → G-3 → G-4 → G-5`)** where **every stage is decomposed into atomic `1–2 pt` tickets in `.cto-memory/reports/ledger.json`** and verified by the deterministic CLI script `node .cto-kit/scripts/check-gate.mjs <GATE_ID>`.

## 1. Atomic Stage Breakdown (Track B Full vs. Track A Lightweight)

- **Track B (Feature / System Delivery):** runs `G-1 → G-2 → G-3 → G-4 → G-5`.
- **Track A (Scoped Bugfix / Refactor):** runs `G-1 → G-3 → G-4` (`G-2` & `G-5` marked `SKIPPED`, verified via `--track A`).
- **Post-`G-5` Optional Executive Export:** `skills/cto-summary/SKILL.md` writes `.cto-memory/reports/cto-summary.html` + `cto-summary-data.js` (never inside `docs/`).

| Gate | Stage Goal | Model Tier | Atomic Tickets (`1–2 pts` each, `gateId` set) | Deterministic Gate Command |
|---|---|---|---|---|
| **`G-1`** | Audit & Baseline | `Pro` (synthesis) + scouts | 1. `Audit: Code, CI & ATL` (`1 pt`)<br>2. `Audit: Docs, DX, Ports & Deploy` (`1 pt`)<br>3. `Audit: Security & Boundaries` (`1 pt`) | `node .cto-kit/scripts/check-gate.mjs G-1` |
| **`G-2`** | Spec & Architecture Lock *(Track B)* | **`Pro`** | 1. `Spec Freeze: Requirements, Non-Goals & Fail-Modes` (`1 pt`)<br>2. `Architecture Contracts Lock` (`1 pt` — writes `.cto-memory/shared/contracts.md`) | `node .cto-kit/scripts/check-gate.mjs G-2` |
| **`G-3`** | Sprint Implementation | `Fast Coding` (parallel on disjoint files) | Atomic `1–2 pt` build & integration tickets (`handoffs[]` + `executionLog` + entry-point wiring tests) | `node .cto-kit/scripts/check-gate.mjs G-3` |
| **`G-4`** | Live Acceptance & Clean Git | `Browser`/CLI + **`Pro`** | 1. `Live E2E Acceptance` (`1 pt`, `type: "e2e"`, screenshots in `.cto-memory/reports/screenshots/` if Web UI)<br>2. `Security & Red-Team` (`1 pt`, `type: "security"`, `verdict: "PASS"`)<br>3. `Cross-Model Review` (`1 pt`, `type: "review"`, `blockers: 0, majors: 0`)<br>4. `Milestone Retrospective` (`1 pt`, `type: "retrospective"`) | `node .cto-kit/scripts/check-gate.mjs G-4` |
| **`G-5`** | Zero-Context CTO Bar-Raiser *(Track B)* | **`Pro`** (zero context, read-only) | 1. `Zero-Context CTO Bar-Raiser` (`1 pt`, `type: "bar-raiser"`, `verdict: "Hire" \| "Strong Hire"`, `blockers: 0, majors: 0`, Orchestrator saves report to `.cto-memory/reports/bar-raiser-report.md`) | `node .cto-kit/scripts/check-gate.mjs G-5` |

## 2. Architecture Contracts Checklist (Frozen at `G-2` in `.cto-memory/shared/contracts.md`)

Every `G-2` architecture ticket documents the relevant dimensions for the target repo before `G-3` builders start:
1. **Protocol & Lifecycle Contracts:** exact API/event/lifecycle order (including disconnects, errors, and external API schema/timeout constraints).
2. **DX, Ports & Deploy Matrix:** documented local boot command, non-colliding ports, type-check roots, `.gitignore` rules, and preview/deploy behavior.
3. **Trust-Boundary Sanitization (if handling untrusted/AI inputs):** ONE shared `normalize → validate/safety → scrub` helper across all boundaries + fail-safe default policy.
4. **Zero Dead Abstractions:** every port, runner, or telemetry sink has a real, bounded runtime role (no unused retry loops or unconsumed arrays).
5. **Honest Domain vs. Adapter Boundaries:** pure domain vs. concrete HTTP/DB/external adapters explicitly separated in ATL.

## 3. Single-Writer Ledger & Hard Gate Rule
- Only the **Orchestrator / Project Manager** writes `.cto-memory/reports/ledger.json` and runs `node .cto-kit/scripts/sync-ledger.mjs` (parallel builders never write `ledger.json` concurrently).
- An agent MUST NEVER declare `G-1`..`G-5` passed until `node .cto-kit/scripts/check-gate.mjs <GATE_ID>` exits `0`.
