# Sequential Stage-Gate Pipeline & Governance Matrix

To prevent LLM instruction drift and skipped checks, `cto-kit` enforces a **5-stage sequential pipeline (`G-1 → G-2 → G-3 → G-4 → G-5`)** where **every stage is decomposed into atomic `1–2 pt` tickets in `.cto-memory/reports/ledger.json`** and verified by the deterministic CLI script `node .cto-kit/scripts/check-gate.mjs <GATE_ID>`.

## 1. Atomic Stage Breakdown (No Monolithic Research or Architecture Tickets)

| Gate | Stage Goal | Model Tier | Atomic Tickets (`1–2 pts` each, `gateId` set) | Deterministic Gate Command |
|---|---|---|---|---|
| **`G-1`** | Audit & Baseline | `Pro` (synthesis) + parallel scouts | 1. `Audit: Code, CI & ATL` (`1 pt`)<br>2. `Audit: Docs, DX, Ports & Deploy` (`1 pt`)<br>3. `Audit: Security, Privacy & AI` (`1 pt`) | `node .cto-kit/scripts/check-gate.mjs G-1` |
| **`G-2`** | Spec & Architecture Matrix Lock | **`Pro`** | 1. `Spec Freeze: Scope, Non-Goals & Fail-Modes` (`1 pt`)<br>2. `Architecture Matrix Lock` (`1 pt` — writes 5-row matrix in `contracts.md`) | `node .cto-kit/scripts/check-gate.mjs G-2` |
| **`G-3`** | Sprint Implementation | `Fast Coding` (parallel on disjoint files) | Atomic `1–2 pt` build & integration tickets (`handoffs[]` + `executionLog` + entry-point wiring tests) | `node .cto-kit/scripts/check-gate.mjs G-3` |
| **`G-4`** | Live Acceptance & Clean Git | `Browser` + **`Pro`** (`security-tester`, `reviewer`) | 1. `Live E2E & Visual Screenshots` (`1 pt`, `type: "e2e"`)<br>2. `Security & AI Red-Team` (`1 pt`, `type: "security"`, `verdict: "PASS"`)<br>3. `Cross-Model Review & Retro` (`1 pt`, `type: "review"`) | `node .cto-kit/scripts/check-gate.mjs G-4` |
| **`G-5`** | Zero-Context CTO Bar-Raiser | **`Pro`** (zero context, no `.cto-memory/`) | 1. `Zero-Context CTO Bar-Raiser` (`1 pt`, `type: "bar-raiser"`, `verdict: "Hire" \| "Strong Hire"`, `0 Blocker/Major`) | `node .cto-kit/scripts/check-gate.mjs G-5` |

## 2. The 5-Row Architecture Governance Matrix (Frozen at `G-2` in `.cto-memory/shared/contracts.md`)

Every `G-2` architecture ticket MUST explicitly fill these 5 rows before `G-3` builders start:
1. **Protocol & Event-Lifecycle Trace:** exact event/API order (TTFB vs. end-of-turn, disconnect/abort, external LLM schema limits, timeout budgets).
2. **DX, Ports & Deploy Matrix:** `README.md` single boot command, non-colliding ports, `tsconfig` roots, `.gitignore` DB rules, static preview fallback.
3. **Single Trust-Boundary Sanitizer:** ONE shared `normalize → safety check → scrubPii` pipeline across all fields/lists/DB/telemetry + fail-safe default policy.
4. **Zero Dead Abstractions:** every port/orchestrator/telemetry sink has a real, bounded runtime role (no unused retry loops or unconsumed arrays).
5. **Honest Domain vs. Adapter Boundaries:** pure domain vs. concrete HTTP/DB/LLM adapters explicitly separated in ATL.

## 3. Hard Rule: No Gate Passes Without Exit Code `0`
An agent MUST NEVER declare `G-1`..`G-5` passed in prose or in `ledger.json` until `node .cto-kit/scripts/check-gate.mjs <GATE_ID>` exits `0`.
