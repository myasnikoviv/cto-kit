# cto-kit Onboarding & Orchestration Guide

> **Orchestrator Instructions.**
> This file is the single entry point for applying `cto-kit` to any target repository. If `.cto-kit/` is not yet mounted, run `<path-to-cto-kit>/install.sh` from inside the repo (mounts `.cto-kit/`, registers skills, initializes `.cto-memory/reports/`, and excludes them via local `git info/exclude`). **Always create/switch to a feature branch (never work directly on `main`/`master`) and commit the `G-1` ATL baseline.** Never add local dashboards/ledgers into `docs/` (preserve pre-existing repo docs; if `docs/ARCHITECTURE.md` already exists, append a dated ADR/increment section or create `docs/ARCHITECTURE.<feature>.md` per `templates/ARCHITECTURE.md`).

---

## 0. Execution Modes, Triage & Mandatory HITL Stops

Choose the operating mode based on the user's prompt (**Strict Interactive Mode is the default**; never assume prior-branch context or skip HITL stops in A/B or simulated runs):
- **Strict Interactive Mode (Default — Mandatory HITL Stops):**
  - Never guess requirements, never copy answers from prior runs, and **never ask for HITL approval without first showing a concise summary and clickable links to every artifact/ticket/mockup under review**. Record every approval in `ledger.json` (`initApprovedAt` / `hitlApprovedAt` + `intake-qa.md`):
    0. **HITL #0 (`G-1` Ledger Init & Research Tickets):** When `.cto-memory/reports/ledger.json` does not exist yet, report the detected stack/profile and **STOP** to ask the user for permission to initialize `ledger.json` and open the `G-1` research/audit tickets (`gates[G-1].initApprovedAt`) **before** running the audit.
    1. **HITL #1 (`G-1` Audit & Backlog Sign-off):** After `repo-audit` + `doc-audit`, present the findings summary, ATL baseline, `UI & Design System` audit, and clickable artifact links; **STOP** for user / `product-owner` confirmation and record `gates[G-1].hitlApprovedAt` before closing `G-1`.
    2. **HITL #2 (`G-2` Interactive Intake Q&A):** Decompose the brief into features (`F-*`) and run the **interactive multiple-choice questionnaire** (`ask_question` UI in chat, or ticket comment + reassign to `product-owner` in async trackers). **STOP** until the user / `product-owner` answers, save `.cto-memory/reports/intake-qa.md`, and close the `type: "intake"` ticket (`product-manager -> product-owner -> product-manager` handoff) **before** drafting `docs/SPEC.md` or mockups.
    3. **HITL #3 (`G-2` Spec, Interactive HTML Mockups & Architecture Lock):** Present `docs/SPEC.md`, `.cto-memory/reports/mockups/*.html`, `docs/ARCHITECTURE.md`, `.cto-memory/shared/contracts.md`, and the sliced `G-3` Sprint Plan; **STOP** for approval and record `gates[G-2].hitlApprovedAt` before running `check-gate.mjs G-2` or starting `G-3`.
- **Autonomous Mode (ONLY when the user explicitly requests unattended end-to-end execution):**
  - Still runs `G-1 -> G-2 -> G-3 -> G-4 -> G-5` with all deterministic checks (`intake-qa.md`, `SPEC.md`, HTML mockups, `contracts.md`, `check-gate.mjs`), pausing for the consolidated `G-2` approval checkpoint before `G-3` unless explicitly waived.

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
| **`G-1` · Audit & Baseline** | `repo-audit` + `doc-audit` | Code/CI/ATL (`1 pt`), Docs/DX/UI System/Deploy (`1 pt`), Security/AI (`1 pt`) + `G-1` HITL sign-off | `node .cto-kit/scripts/check-gate.mjs G-1` |
| **`G-2` · Intake Q&A, Spec, Mockups & Arch (`Pro`)** | `spec-intake` + `ai-pipeline-architect` | Interactive Intake Q&A (`1 pt`, `type: "intake"` → `.cto-memory/reports/intake-qa.md`), Multi-Feature Spec + `UC-*` + Interactive HTML Mockups (`1 pt` → `docs/SPEC.md` + `.cto-memory/reports/mockups/*.html`), Architecture & UI Contract Lock (`1 pt` → `docs/ARCHITECTURE.md` + `contracts.md`) + `G-2` HITL sign-off | `node .cto-kit/scripts/check-gate.mjs G-2` |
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
