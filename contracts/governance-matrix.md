# Sequential Stage-Gate Pipeline & Governance Matrix

To prevent LLM instruction drift and skipped checks, `cto-kit` enforces a **5-stage sequential pipeline (`G-1 → G-2 → G-3 → G-4 → G-5`)** where **every stage is decomposed into atomic `1–2 pt` tickets in `.cto-memory/reports/ledger.json`** and verified by the deterministic CLI script `node .cto-kit/scripts/check-gate.mjs <GATE_ID>`.

## 1. Atomic Stage Breakdown (Track B Full vs. Track A Lightweight)

- **Track B (Feature / System Delivery):** runs `G-1 → G-2 → G-3 → G-4 → G-5` (including multi-round Bar-Raiser tickets + grounded Executive Summary validated by `check-summary.mjs`).
- **Track A (Scoped Bugfix / Refactor):** runs `G-1 → G-3 → G-4` (`G-2` & `G-5` marked `SKIPPED`, verified via `--track A`).

| Gate | Stage Goal | Model Tier | Atomic Tickets (`1–2 pts` each, `gateId` set) & Canonical Artifacts | Deterministic Gate Command |
|---|---|---|---|---|
| **`G-1`** | Audit & Baseline *(commit ATL on feature branch; record `baselineSha` & `hitlApprovedAt` in `gates[G-1]`)* | `Pro` (synthesis) | 1. `Audit: Code, CI & ATL` (`1 pt` → ATL test file)<br>2. `Audit: Docs, DX, UI System & Deploy` (`1 pt` → `.cto-memory/shared/project-context.md`, incl. `UI & Design System` when `hasWebUi: true`)<br>3. `Audit: Security & Boundaries` (`1 pt` → `.cto-memory/reports/audit-security.md`) | `node .cto-kit/scripts/check-gate.mjs G-1` |
| **`G-2`** | Intake Q&A, Spec, UI Mockups, Architecture & Test Strategy Lock *(Track B; mandatory `product-owner` Q&A + HITL approval)* | **`Pro`** | 1. `PM Intake Q&A` (`1 pt`, `type: "intake"` → `.cto-memory/reports/intake-qa.md` with `product-owner` answers & handoff)<br>2. `Spec Freeze & UI Mockups` (`1 pt` → `docs/SPEC.md` with `F-*`/`FR-*`/`NFR`/`UC-*`/`AC-*` + `.cto-memory/reports/mockups/*.html` for Web UI screens)<br>3. `Architecture & UI Contracts Lock` (`1 pt` → `docs/ARCHITECTURE.md`, `.cto-memory/shared/contracts.md`)<br>4. `Test Strategy & Edge-Case Audit` (`1 pt` → `.cto-memory/reports/verification-plan.json` via `skills/test-architect/SKILL.md` + `G-2:test-plan` HITL → `materialize-test-plan`) | `node .cto-kit/scripts/check-gate.mjs G-2` |
| **`G-3`** | Sprint Implementation *(Orchestrator + PM in 1 session; batch Verifier at Sync Checkpoint)* | `Fast Coding` (parallel on disjoint files) | Atomic `1–2 pt` build & integration tickets linked to `FR-*`/`UC-*` (`handoffs[]` + `executionLog` + entry-point wiring tests) | `node .cto-kit/scripts/check-gate.mjs G-3` |
| **`G-4`** | Live Acceptance & Clean Git | `Browser`/CLI + **`Pro`** | 1. `Live E2E & Visual Acceptance` (`1 pt`, `type: "e2e"` → `.cto-memory/reports/e2e-report.md` covering all `UC-*` + Visual Acceptance + `.cto-memory/reports/screenshots/*.png` if Web UI)<br>2. `Security & Red-Team` (`1 pt`, `type: "security"`, `verdict: "PASS"`, `B:0, M:0` → `.cto-memory/reports/security-report.md`)<br>3. `Independent Review` (`1 pt`, `type: "review"`, `B:0, M:0` → `.cto-memory/reports/review-report.md`)<br>4. `Milestone Retrospective` (`1 pt`, `type: "retrospective"` → `.cto-memory/reports/retrospective.md`) | `node .cto-kit/scripts/check-gate.mjs G-4` |
| **`G-5`** | Zero-Context CTO Bar-Raiser & Executive Summary *(Track B)* | **`Pro`** (zero context, read-only) | 1. `Zero-Context CTO Bar-Raiser (Round N)` (`1 pt` per round, `type: "bar-raiser"`, immutable `.cto-memory/reports/bar-raiser-round-<N>.md`; latest `verdict: "APPROVE" \| "PASS" \| "GO"`, `B:0, M:0`)<br>2. `CTO Executive Summary Export` (`1 pt` → `.cto-memory/reports/cto-summary.html` + `cto-summary-data.js`, grounded in `ledger.json` + `docs/ARCHITECTURE.md`, verified by `check-summary.mjs`) | `node .cto-kit/scripts/check-gate.mjs G-5` |

## 2. Architecture Contracts Checklist (Frozen at `G-2` in `.cto-memory/shared/contracts.md`)

Every `G-2` architecture ticket documents the relevant dimensions for the target repo before `G-3` builders start:
1. **Protocol & Lifecycle Contracts:** exact API/event/lifecycle order (including disconnects, errors, and external API schema/timeout constraints).
2. **DX, Ports & Deploy Matrix:** documented local boot command, non-colliding ports, type-check roots, `.gitignore` rules, and preview/deploy behavior.
3. **Trust-Boundary Sanitization (if handling untrusted/AI inputs):** ONE shared `normalize → validate/safety → scrub` helper across all boundaries + fail-safe default policy.
4. **Zero Dead Abstractions:** every port, runner, or telemetry sink has a real, bounded runtime role (no unused retry loops or unconsumed arrays).
5. **Honest Domain vs. Adapter Boundaries:** pure domain vs. concrete HTTP/DB/external adapters explicitly separated in ATL.
6. **UI & Design-System Contract *(when `hasWebUi: true`)*:** reuse existing CSS tokens/stylesheets/primitives from `project-context.md`, match approved `.cto-memory/reports/mockups/*.html`, and ban ad-hoc inline styles where a stylesheet/token system exists.

## 3. Single-Writer Ledger & Hard Gate Rule
- Only the **Orchestrator / Project Manager** writes `.cto-memory/reports/ledger.json` and runs `node .cto-kit/scripts/sync-ledger.mjs` (parallel builders never write `ledger.json` concurrently).
- An agent MUST NEVER declare `G-1`..`G-5` passed until `node .cto-kit/scripts/check-gate.mjs <GATE_ID>` exits `0`.

## 4. Dual-Channel HITL Approval & Artifact-First Localization
- **All HITL context briefs, decision briefs, and interactive questionnaires are immutable tracked artifacts** under `.cto-memory/reports/` (`intake-brief.json`, `tech-decision-brief.json`, `hitl-<CHALLENGE_ID>.html`, `hitl-response-<CHALLENGE_ID>.json`) — never ephemeral chat-only prompts.
- **Built-in Multi-Locale Support (`locales.<lang>`):** When `projectProfile.preferredLocale` is set in `ledger.json` (e.g. `"ru"`), or when the user communicates in a non-English language, every brief (`intake-brief.json`, `tech-decision-brief.json`) MUST include complete translated content under `locales.<lang>` (context, gray areas, features, questions/options, assumptions, diagram captions, ADR drafts) alongside canonical English. Validators (`intake-brief.mjs`, `tech-decision-brief.mjs`) deterministically block untranslated or missing `locales.<preferredLocale>` sections.
- Every `node .cto-kit/scripts/cto-flow.mjs request-hitl ...` call automatically generates an interactive Bootstrap 5 questionnaire at `.cto-memory/reports/hitl-<CHALLENGE_ID>.html` (and updates `.cto-memory/reports/hitl-active.html`) with full `EN | <locale>` switching (preserving form inputs on toggle), pre-selected recommended defaults, clickable ticket/file links, Mermaid diagrams, image Lightbox, and built-in voice dictation (Web Speech API + optional local Whisper endpoint). See `skills/hitl-questionnaire/SKILL.md`.
- On every HITL stop, the Orchestrator MUST present the full grounded context and questions in chat **and** provide a clickable link to `.cto-memory/reports/hitl-<CHALLENGE_ID>.html`.
- The stakeholder / Human CTO may respond via **either** channel:
  1. **Chat:** reply directly in chat → Orchestrator runs `approve-hitl ... --user-response "<verbatim>"`.
  2. **Interactive Form:** fill/submit the Bootstrap questionnaire (`hitl-response-<CHALLENGE_ID>.json`) and notify the agent in chat → Orchestrator runs `approve-hitl ... --from-form` (or `--response-file <path>`).
