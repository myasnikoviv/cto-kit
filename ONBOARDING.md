# cto-kit Onboarding & Orchestration Guide

> **Orchestrator Instructions.**
> This file is the single entry point for applying `cto-kit` to any target repository. If `.cto-kit/` is not yet mounted, run `<path-to-cto-kit>/install.sh` from the repo root (mounts `.cto-kit/`, registers `.agents/skills/*`, initializes `.cto-memory/` + `.cto-memory/reports/`, and hides them via `.git/info/exclude` without touching `.gitignore`). Keep `docs/` in git strictly lean (`docs/SPEC.md` and `docs/ARCHITECTURE.md` only); store local dashboards/ledgers in `.cto-memory/reports/`.

---

## 0. Top-Level Orchestrator Triage & HITL Gates (Runs on Every Request)

Before executing any task in the target repository, the Orchestrator runs two mandatory gates and **never skips human-in-the-loop (HITL) confirmation**:

1. **Ledger Presence Gate (HITL Stop #1):**
   - Check if `docs/ledger.json` exists in the target repo.
   - **If missing:** **STOP and ask the user** (*"No `docs/ledger.json` found. Should I initialize `docs/ledger.json` + `docs/ledger-viewer.html` and create the first Audit ticket (`T-001`)?"*). Only proceed after confirmation.
2. **Task Complexity Triage:**
   - **Track A — Deterministic / Explicit Engineering Task** (e.g., *"run repo-audit"*, *"fix a single lint/bug"*):
     Log/move the ticket to `IN_PROGRESS` in `docs/ledger.json` and run the matching skill (`repo-audit` + `doc-audit`). After presenting the Audit Report, **STOP and ask** whether to convert findings into child tickets, then **STOP** and wait for the next instruction.
   - **Track B — Business / Product / Ambiguous Task** (e.g., *"build feature X"*):
     1. **Product Manager** (`agents/product-manager.md`) creates an **Epic** (`E-*`), runs `skills/spec-intake/SKILL.md`, balances feature scope vs. overlapping tech debt, and **STOPS (HITL #3)** for Epic & `SPEC.md` approval.
     2. **Architect** (`agents/architect.md`) produces `docs/ARCHITECTURE.md` (POC ports + Target Prod).
     3. **Project Manager** (`agents/project-manager.md`) slices atomic `1–2 pt` tickets with `modelTier` & parallel DAG, and **STOPS (HITL #4)** until the user says *"Project Manager, start the sprint"*.

---

## 1. Canonical Stage-Gated Lifecycle (`G-1 → G-2 → G-3 → G-4 → G-5`)

All stages follow `contracts/governance-matrix.md` (atomic `1–2 pt` tickets per stage + deterministic CLI gate `node .cto-kit/scripts/check-gate.mjs <GATE_ID>`), `contracts/ledger-contract.md`, `contracts/agent-self-healing.md`, and `contracts/agent-runtime.md`. Never advance past a gate until `check-gate.mjs` exits `0`.

| Gate / Stage | Skill | Atomic Tickets (`1–2 pts`) | Deterministic Gate Command |
|---|---|---|---|
| **`G-1` · Audit & Baseline** | `repo-audit` + `doc-audit` | Code/CI/ATL (`1 pt`), Docs/DX/Ports/Deploy (`1 pt`), Security/AI (`1 pt`) | `node .cto-kit/scripts/check-gate.mjs G-1` |
| **`G-2` · Spec & Arch Matrix (`Pro`)** | `spec-intake` + `ai-pipeline-architect` | Spec Freeze (`1 pt`), Architecture Matrix Lock (`1 pt` in `contracts.md`) | `node .cto-kit/scripts/check-gate.mjs G-2` |
| **`G-3` · Sprint Build** | `ticket-flow` | Parallel `1–2 pt` builders (`handoffs[]` + `executionLog` + wiring tests) | `node .cto-kit/scripts/check-gate.mjs G-3` |
| **`G-4` · Live Acceptance** | `final-verify` + `independent-review` | Live Browser E2E + Screenshots (`1 pt`), Security Red-Team (`1 pt`, `Pro`), Cross-Model Review (`1 pt`, `Pro`) | `node .cto-kit/scripts/check-gate.mjs G-4` |
| **`G-5` · Zero-Context Bar-Raiser** | `bar-raiser-review` | Zero-Context CTO Bar-Raiser (`1 pt`, `Pro`, no `.cto-memory/`, max 3 rounds) | `node .cto-kit/scripts/check-gate.mjs G-5` |

---

## 2. Stack Detection & Mandatory Standards

Before running Stage 0, detect the target repository stack and **load** the universal engineering standards (`references/engineering/cto-framework.md`, `references/engineering/solid-oop-dry.md`, `references/security/privacy-compliance.md`, `recipes/atl/universal-solid-dry-checks.md`, `recipes/atl/security-and-ai-checks.md`, `recipes/atl/ci-hygiene-checklist.md`, `recipes/atl/code-quality-checks.md`), plus the matching stack guide and ATL recipe:
- `package.json` + `tsconfig.json` / `vitest` → `references/stacks/typescript-node-react.md` + `recipes/atl/ts-vitest-boundaries.md`
- `pyproject.toml` / `pytest.ini` → `references/stacks/python.md` + `recipes/atl/python-pytest-boundaries.md`
- `pubspec.yaml` → `references/stacks/dart-flutter.md` + `recipes/atl/dart-boundaries.md`

Always respect the target repository's existing conventions (`CLAUDE.md`, `AGENTS.md`, `docs/conventions.md`, CI workflows). If a `cto-kit` guideline conflicts with a target repo rule, **the target repo wins** — log the conflict in `docs/LEDGER.md`.

---

## 3. Agent Roles, Multi-Model Routing & Parallelism

Each role is defined in `agents/` (`orchestrator.md`, `product-manager.md`, `project-manager.md`, `architect.md`, `builder.md`, `verifier.md`, `reviewer.md`). Route tasks to model classes based on cognitive load:

| Role | Profile | Model Class | Purpose |
|---|---|---|---|
| **Orchestrator** | `agents/orchestrator.md` | Top Reasoning (`Neon / Sol`) | Initial Triage, HITL #1–#2 gates, audit coordination |
| **Product Manager** | `agents/product-manager.md` | Top Reasoning (`Neon / Sol`) | What & Why: `SPEC.md`, Epic scope, tech debt trade-offs (**HITL #3**) |
| **Architect** | `agents/architect.md` | Top Reasoning (`Neon / Sol`) | POC ports + Target Production Architecture (`ARCHITECTURE.md`) |
| **Project Manager** | `agents/project-manager.md` | Top Reasoning (`Neon / Sol`) | **Sprint Orchestrator:** atomic `1–2 pt` slicing, `modelTier`, parallel DAG (**HITL #4**), Sprint execution |
| **Builders (Parallel)** | `agents/builder.md` | Fast Coding (`Hydrogen / Luna`) | Atomic `1–2 pt` TDD tickets strictly inside disjoint `Owned Files` |
| **Verifier (QA & Live E2E)** | `agents/verifier.md` | `Flash` + Browser/Playwright | Unit/ATL verification + Live Browser E2E screenshots (live token or mock provider) |
| **Security & AI Red-Team** | `agents/security-tester.md` | **Top Reasoning (`Pro`)** | OWASP/CORS, PII scrubbing, Prompt Injection, infra-degraded vs Red-Flag checks |
| **Independent Reviewer** | `agents/reviewer.md` | **Top Reasoning (`Pro`)** (Clean Context) | Unbiased `git diff` audit against `REVIEW_GATE.md` |
| **Zero-Context Bar-Raiser** | `agents/bar-raiser.md` | **Top Reasoning (`Pro`)** (Zero Context) | External CTO Hiring-Committee evaluation (`G-5`, no `.cto-memory/` access) |

### Parallel Execution Rules
1. **Contracts First, Then Fan-Out:** never launch parallel builders until shared types/interfaces are frozen in `ARCHITECTURE.md` and file ownership is disjoint in `TICKETS.md`.
2. **Disjoint File Ownership:** each builder owns strictly its assigned files/directories. Shared entry points are wired by the orchestrator at sync checkpoints.
3. **Sync Checkpoint:** after each parallel batch, the orchestrator integrates entry points, runs the full test suite + type-check/build, and creates a clean commit.

---

## 4. Quick User Prompts

- *"Attach `cto-kit` and run `repo-audit`"* → Stage 0 (Audit Matrix + `LEDGER.md` + ATL tests).
- *"Convert `LEDGER.md` into architectural tickets via `ticket-flow`"* → Architectural backlog in `TICKETS.md`.
- *"Run `spec-intake` for this task: ..."* → Stage 1 (questionnaire → `SPEC.md`).
- *"Design `ARCHITECTURE.md` via `ai-pipeline-architect` and slice `TICKETS.md` via `ticket-flow`"* → Stage 2.
- *"Launch parallel builders for `Now` tickets"* → Stage 3.
- *"Run `independent-review` on another model against `git diff`"* → Stage 4.
