# cto-kit Onboarding & Orchestration Guide

> **Orchestrator Instructions.**
> This file is the single entry point for applying `cto-kit` to any target repository. If `.cto-kit/` is not yet mounted, run `<path-to-cto-kit>/install.sh` from the repo root (mounts `.cto-kit/`, registers `.agents/skills/*`, initializes `.cto-memory/` + `.cto-memory/reports/`, and hides them via `.git/info/exclude` without touching `.gitignore`). Keep `docs/` in git strictly lean (`docs/SPEC.md` and `docs/ARCHITECTURE.md` only); store local dashboards/ledgers in `.cto-memory/reports/`.

---

## 0. Execution Modes, Triage & HITL Gates

Choose the operating mode based on the user's prompt:
- **Autonomous Timebox Mode (Default for 2-hour interviews / explicit end-to-end briefs):**
  - Auto-initialize `.cto-memory/reports/ledger.json` if missing, run `G-1` audit + `G-2` Spec/Architecture, present **one consolidated approval checkpoint** (Spec + Architecture + Sprint Plan), and once approved execute `G-3 → G-4 → G-5` autonomously with deterministic `check-gate.mjs` checks.
- **Strict Interactive Mode (When the user asks for step-by-step approval):**
  - Pause at explicit HITL gates: **#1** Ledger init, **#2** Post-Audit backlog, **#3** Spec & Epic lock, **#4** Sprint start.

### Task Complexity Triage
- **Track A — Scoped Engineering Task** (single bugfix, refactor, or audit-only):
  - Lightweight path: `G-1` (audit/repro) → `G-3` (atomic `1–2 pt` fix + behavioral test) → `G-4` (verify + clean commit). Skip `G-2` (`spec-intake` / `ai-pipeline-architect`) and `G-5` unless architectural boundaries change.
- **Track B — Feature / System Delivery** (new capability, multi-module or AI feature):
  - Full sequential pipeline: `G-1 → G-2 → G-3 → G-4 → G-5` (invoke `ai-pipeline-architect` at `G-2` only if the task involves LLM/AI components; otherwise use standard Clean Architecture / Ports & Adapters).

---

## 1. Canonical Stage-Gated Lifecycle (`G-1 → G-2 → G-3 → G-4 → G-5`)

All stages follow `contracts/governance-matrix.md` (atomic `1–2 pt` tickets per stage + deterministic CLI gate `node .cto-kit/scripts/check-gate.mjs <GATE_ID>`), `contracts/ledger-contract.md`, `contracts/agent-self-healing.md`, and `contracts/agent-runtime.md`. Never advance past a gate until `check-gate.mjs` exits `0`.

| Gate / Stage | Skill | Atomic Tickets (`1–2 pts`) | Deterministic Gate Command |
|---|---|---|---|
| **`G-1` · Audit & Baseline** | `repo-audit` + `doc-audit` | Code/CI/ATL (`1 pt`), Docs/DX/Ports/Deploy (`1 pt`), Security/AI (`1 pt`) | `node .cto-kit/scripts/check-gate.mjs G-1` |
| **`G-2` · Spec & Arch Matrix (`Pro`)** | `spec-intake` + `ai-pipeline-architect` | Spec Freeze (`1 pt`), Architecture Matrix Lock (`1 pt` in `contracts.md`) | `node .cto-kit/scripts/check-gate.mjs G-2` |
| **`G-3` · Sprint Build** | `ticket-flow` | Parallel `1–2 pt` builders (`handoffs[]` + `executionLog` + wiring tests) | `node .cto-kit/scripts/check-gate.mjs G-3` |
| **`G-4` · Live Acceptance** | `final-verify` + `independent-review` | Live E2E (`1 pt`, screenshots in `.cto-memory/reports/screenshots/` if Web UI), Security Red-Team (`1 pt`, `Pro`), Cross-Model Review (`1 pt`, `Pro`), Milestone Retrospective (`1 pt`) | `node .cto-kit/scripts/check-gate.mjs G-4` |
| **`G-5` · Zero-Context Bar-Raiser** | `bar-raiser-review` | Zero-Context CTO Bar-Raiser (`1 pt`, `Pro`, no `.cto-memory/`, max 3 rounds; Orchestrator saves `.cto-memory/reports/bar-raiser-report.md`) | `node .cto-kit/scripts/check-gate.mjs G-5` |
| **Post-`G-5` · Executive Export *(Optional)*** | `cto-summary` | Generate `.cto-memory/reports/cto-summary.html` + `cto-summary-data.js` (never in `docs/`) | `node --check .cto-memory/reports/cto-summary-data.js` |

---

## 2. Stack Detection & Mandatory Standards

Before running Stage 0, detect the target repository stack and **load** the universal engineering standards (`references/engineering/cto-framework.md`, `references/engineering/solid-oop-dry.md`, `references/security/privacy-compliance.md`, `recipes/atl/universal-solid-dry-checks.md`, `recipes/atl/security-and-ai-checks.md`, `recipes/atl/ci-hygiene-checklist.md`, `recipes/atl/code-quality-checks.md`), plus the matching stack guide and ATL recipe:
- `package.json` + `tsconfig.json` / `vitest` → `references/stacks/typescript-node-react.md` + `recipes/atl/ts-vitest-boundaries.md`
- `pyproject.toml` / `pytest.ini` → `references/stacks/python.md` + `recipes/atl/python-pytest-boundaries.md`
- `pubspec.yaml` → `references/stacks/dart-flutter.md` + `recipes/atl/dart-boundaries.md`

Always respect the target repository's existing conventions (`CLAUDE.md`, `AGENTS.md`, `docs/conventions.md`, CI workflows). If a `cto-kit` guideline conflicts with a target repo rule, **the target repo wins** — log the conflict in `.cto-memory/reports/ledger.json`.

---

## 3. Agent Roles, Multi-Model Routing & Parallelism

All 9 roles are defined in `agents/` (`orchestrator.md`, `product-manager.md`, `project-manager.md`, `architect.md`, `builder.md`, `verifier.md`, `security-tester.md`, `reviewer.md`, `bar-raiser.md`). Route tasks to model classes based on cognitive load:

| Role | Profile | Model Class | Purpose |
|---|---|---|---|
| **Orchestrator** | `agents/orchestrator.md` | Top Reasoning (`Top Reasoning`) | Initial Triage, HITL #1–#2 gates, audit coordination |
| **Product Manager** | `agents/product-manager.md` | Top Reasoning (`Top Reasoning`) | What & Why: `SPEC.md`, Epic scope, tech debt trade-offs (**HITL #3**) |
| **Architect** | `agents/architect.md` | Top Reasoning (`Top Reasoning`) | POC ports + Target Production Architecture (`ARCHITECTURE.md`) |
| **Project Manager** | `agents/project-manager.md` | Top Reasoning (`Top Reasoning`) | **Sprint Orchestrator:** atomic `1–2 pt` slicing, `modelTier`, parallel DAG (**HITL #4**), Sprint execution |
| **Builders (Parallel)** | `agents/builder.md` | Fast Coding (`Fast Coding`) | Atomic `1–2 pt` TDD tickets strictly inside disjoint `Owned Files` |
| **Verifier (QA & Live E2E)** | `agents/verifier.md` | `Flash` + Browser/Playwright | Unit/ATL verification + Live Browser E2E screenshots (live token or mock provider) |
| **Security & AI Red-Team** | `agents/security-tester.md` | **Top Reasoning (`Pro`)** | OWASP/CORS, PII scrubbing, Prompt Injection, infra-degraded vs Red-Flag checks |
| **Independent Reviewer** | `agents/reviewer.md` | **Top Reasoning (`Pro`)** (Clean Context) | Unbiased `git diff` audit against `REVIEW_GATE.md` |
| **Zero-Context Bar-Raiser** | `agents/bar-raiser.md` | **Top Reasoning (`Pro`)** (Zero Context) | External CTO Hiring-Committee evaluation (`G-5`, no `.cto-memory/` access) |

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
