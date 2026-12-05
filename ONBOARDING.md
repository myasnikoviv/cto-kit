# cto-kit Onboarding & Orchestration Guide

> **Orchestrator Instructions.**
> This file is the single entry point for applying `cto-kit` to any target repository. If `.cto-kit/` is not yet mounted, run `<path-to-cto-kit>/install.sh` from inside the repo (mounts `.cto-kit/`, registers skills, initializes `.cto-memory/reports/`, and excludes them via local `git info/exclude`). **Always create/switch to a feature branch (never work directly on `main`/`master`) and commit the `G-1` ATL baseline.** Never add local dashboards/ledgers into `docs/` (preserve pre-existing repo docs; if `docs/ARCHITECTURE.md` already exists, append a dated ADR/increment section or create `docs/ARCHITECTURE.<feature>.md` per `templates/ARCHITECTURE.md`).

---

## 0. Execution Modes, Triage & HITL Gates

Choose the operating mode based on the user's prompt:
- **Autonomous Mode (Default for timeboxed sessions & explicit end-to-end briefs):**
  - Orchestrator + PM run in the **same primary session** (no extra planning subagent overhead). Auto-initialize `.cto-memory/reports/ledger.json` (with explicit `projectProfile`: `track`, `timebox`, `hasWebUi`, `uiScreensChanged`, `hasAiPipeline`, `atlPaths`), run `G-1` audit (and commit the ATL baseline on a feature branch), draft `G-2` Spec + Interactive HTML Mockups + Architecture/UI Contracts + Sprint Plan using `(Recommended)` defaults where the brief is clear, present **one consolidated approval checkpoint** (recording `gates[G-2].hitlApprovedAt` on approval), then run `check-gate.mjs G-2` and execute `G-3` (Batch-0 shared types/ports → parallel builders + batch Sync Checkpoint Verifier) → `G-4` → `G-5` autonomously.
- **Strict Interactive Mode (When the user asks for step-by-step approval):**
  - Pause at explicit HITL gates: **#1** Ledger init, **#2** Post-Audit backlog, **#3** Spec, Epic & Interactive HTML Mockups lock (`gates[G-2].hitlApprovedAt`), **#4** Sprint start.

### Task Complexity Triage
- **Track A — Scoped Engineering Task** (single bugfix or refactor):
  - Lightweight path: `G-1` (audit/repro) → `G-3` (atomic `1–2 pt` fix + behavioral test) → `G-4` (`review` + `retrospective` + clean commit, `--track A`). Skip `G-2` and `G-5` (`SKIPPED`).
- **Track B — Feature / System Delivery** (new capability, multi-module or AI feature):
  - Full sequential pipeline: `G-1 → G-2 → G-3 → G-4 → G-5` (invoke `ai-pipeline-architect` at `G-2` only if the task involves LLM/AI components; otherwise use standard Clean Architecture / Ports & Adapters).

---

## 1. Canonical Stage-Gated Lifecycle (`G-1 → G-2 → G-3 → G-4 → G-5`)

All stages follow `contracts/governance-matrix.md` (atomic `1–2 pt` tickets per stage + deterministic CLI gate `node .cto-kit/scripts/check-gate.mjs <GATE_ID>`), `contracts/ledger-contract.md`, `contracts/agent-self-healing.md`, and `contracts/agent-runtime.md`. Never advance past a gate until `check-gate.mjs` exits `0`.

| Gate / Stage | Skill | Atomic Tickets (`1–2 pts`) | Deterministic Gate Command |
|---|---|---|---|
| **`G-1` · Audit & Baseline** | `repo-audit` + `doc-audit` | Code/CI/ATL (`1 pt`), Docs/DX/UI System/Deploy (`1 pt`), Security/AI (`1 pt`) | `node .cto-kit/scripts/check-gate.mjs G-1` |
| **`G-2` · Spec, Mockups & Arch (`Pro`)** | `spec-intake` + `ai-pipeline-architect` | Multi-Feature Spec + `UC-*` + Interactive HTML Mockups (`1 pt` → `.cto-memory/reports/mockups/*.html`), Architecture & UI Contract Lock (`1 pt` in `contracts.md`) | `node .cto-kit/scripts/check-gate.mjs G-2` |
| **`G-3` · Sprint Build** | `ticket-flow` | Parallel `1–2 pt` builders linked to `FR-*`/`UC-*` (`handoffs[]` + `executionLog` + wiring tests) | `node .cto-kit/scripts/check-gate.mjs G-3` |
| **`G-4` · Live Acceptance** | `final-verify` + `independent-review` | Live E2E (`1 pt`, all `UC-*` flows + Visual Acceptance in `e2e-report.md` + screenshots if Web UI), Security Red-Team (`1 pt`, `Pro`), Cross-Model Review (`1 pt`, `Pro`), Milestone Retrospective (`1 pt`) | `node .cto-kit/scripts/check-gate.mjs G-4` |
| **`G-5` · Zero-Context Bar-Raiser** | `bar-raiser-review` | Zero-Context CTO Bar-Raiser (`1 pt`, `Pro`, no `.cto-memory/`, max 3 rounds; Orchestrator saves `.cto-memory/reports/bar-raiser-report.md`) | `node .cto-kit/scripts/check-gate.mjs G-5` |
| **Post-`G-5` · Executive Export *(Optional)*** | `cto-summary` | Generate `.cto-memory/reports/cto-summary.html` + `cto-summary-data.js` (never in `docs/`) | `node --check .cto-memory/reports/cto-summary-data.js` |

---

## 2. Stack Detection & Mandatory Standards

Before running `G-1`, detect the target repository stack and load `references/engineering/cto-framework.md`, `references/engineering/solid-oop-dry.md`, `references/security/privacy-compliance.md`, `recipes/atl/atl-invariants.md` (principle-driven native ATL synthesis), `recipes/atl/ci-hygiene-checklist.md`, and `recipes/atl/code-quality-checks.md`, plus the matching stack guide (if present):
- TypeScript / Node / React (`package.json`) → `references/stacks/typescript-node-react.md`
- Python (`pyproject.toml` / `requirements.txt` / `setup.py` / `Pipfile`) → `references/stacks/python.md`
- Dart / Flutter (`pubspec.yaml`) → `references/stacks/dart-flutter.md`
- Any other language (Go, Rust, Java, Ruby, C#) → apply `recipes/atl/atl-invariants.md` using the repo's native test runner.

Always respect the target repository's existing conventions (`CLAUDE.md`, `AGENTS.md`, `docs/conventions.md`, CI workflows). If a `cto-kit` guideline conflicts with a target repo rule, **the target repo wins** — log the conflict in `.cto-memory/reports/ledger.json`.

---

## 3. Agent Roles, Multi-Model Routing & Parallelism

All 9 roles are defined in `agents/` (`orchestrator.md`, `product-manager.md`, `project-manager.md`, `architect.md`, `builder.md`, `verifier.md`, `security-tester.md`, `reviewer.md`, `bar-raiser.md`). Route tasks to model classes based on cognitive load:

| Role | Profile | Model Class | Purpose |
|---|---|---|---|
| **Orchestrator** | `agents/orchestrator.md` | Top Reasoning (`Pro`) | Initial Triage, execution mode, single-writer ledger |
| **Product Manager** | `agents/product-manager.md` | Top Reasoning (`Pro`) | What & Why: `SPEC.md`, Epic scope, tech debt trade-offs |
| **Architect** | `agents/architect.md` | Top Reasoning (`Pro`) | POC ports + Target Production Architecture (`ARCHITECTURE.md` + `contracts.md`) |
| **Project Manager** | `agents/project-manager.md` | Top Reasoning (`Pro`) | **Sprint Orchestrator:** atomic `1–2 pt` slicing, `modelTier`, parallel DAG, Sync Checkpoints |
| **Builders (Parallel)** | `agents/builder.md` | Fast Coding | Atomic `1–2 pt` TDD tickets strictly inside disjoint `ownedFiles` |
| **Verifier (QA & Live E2E)** | `agents/verifier.md` | `Flash` (`G-3`) · `Pro` + Browser/CLI (`G-4`) | Unit/ATL verification + Live E2E (screenshots in `.cto-memory/reports/screenshots/` for Web UI) |
| **Security & AI Red-Team** | `agents/security-tester.md` | **Top Reasoning (`Pro`)** | OWASP/CORS, PII scrubbing, Prompt Injection, infra-degraded vs Red-Flag checks |
| **Independent Reviewer** | `agents/reviewer.md` | **Top Reasoning (`Pro`)** (Clean Context) | Unbiased `git diff` audit against `REVIEW_GATE.md` |
| **Zero-Context Bar-Raiser** | `agents/bar-raiser.md` | **Top Reasoning (`Pro`)** (Zero Context) | External Principal/Staff CTO Bar-Raiser evaluation (`G-5`, no `.cto-memory/` access) |

### Parallel Execution Rules
1. **Contracts First, Then Fan-Out:** never launch parallel builders until shared types/interfaces are frozen in `ARCHITECTURE.md` and file ownership is disjoint in `.cto-memory/reports/ledger.json`.
2. **Disjoint File Ownership:** each builder owns strictly its assigned files/directories. Shared entry points are wired by the orchestrator at sync checkpoints.
3. **Sync Checkpoint:** after each parallel batch, the orchestrator integrates entry points, runs the full test suite + type-check/build, and creates a clean commit.

---

## 4. Quick User Prompts

- *"Attach `cto-kit` and run `G-1` onboarding"* → Audit + ATL tests + `.cto-memory/reports/ledger.json` + `check-gate.mjs G-1`.
- *"Run `G-2` spec & architecture lock for this task: ..."* → `docs/SPEC.md` + `docs/ARCHITECTURE.md` + `.cto-memory/shared/contracts.md` + `check-gate.mjs G-2`.
- *"Execute `G-3` parallel build sprint"* → Parallel `1–2 pt` builders on disjoint files + `check-gate.mjs G-3`.
- *"Run `G-4` live acceptance & `G-5` Bar-Raiser"* → Live E2E + Security Red-Team + Independent Review (`G-4`) → Zero-Context Bar-Raiser (`G-5`).
