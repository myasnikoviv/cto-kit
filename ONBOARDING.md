# cto-kit Onboarding & Orchestration Guide

> **Orchestrator Instructions.**
> This file is the single entry point for applying `cto-kit` to any target repository. Do not copy `cto-kit` into the target repo; read the required skills by path and create only working artifacts in the target repo (`docs/ledger.json`, `docs/ledger-viewer.html`, `docs/SPEC.md`, `docs/ARCHITECTURE.md`, and ATL tests).

---

## 0. Top-Level Orchestrator Triage (Runs on Every Incoming Request)

Before executing any task in the target repository, the Orchestrator runs two mandatory gates:

1. **Ledger Presence Gate:**
   - Check if `docs/ledger.json` exists in the target repo.
   - **If missing:** immediately inform the user (*"No `docs/ledger.json` found — initializing the Engineering Ledger + `docs/ledger-viewer.html` and logging this request as the first ticket (`T-001`)?"*) and create it per `contracts/ledger-contract.md` before starting work.
2. **Task Complexity Triage (Simple vs. Spec-Intake):**
   - **Track A — Deterministic / Explicit Engineering Task** (e.g., *"run repo-audit"*, *"fix a single lint/bug"*, *"add ATL rule"*):
     Log/move the ticket to `IN_PROGRESS` in `docs/ledger.json` and execute directly via the matching skill (`repo-audit`, `doc-audit`, `ticket-flow`) **without** running `spec-intake`.
   - **Track B — Business / Product / Ambiguous Task** (e.g., *"build feature X"*, *"add moderation / history / new flow"*):
     Log the ticket in `docs/ledger.json`, **route to `skills/spec-intake/SKILL.md` first** (questionnaire → approaches & trade-offs → `docs/SPEC.md` with Given/When/Then), then proceed through `ai-pipeline-architect` → `ticket-flow` → `independent-review`.

---

## 1. Canonical Lifecycle & Standard Pipeline

All stages follow the **single Ticket & Ledger Lifecycle** defined in `contracts/ledger-contract.md` (do not duplicate lifecycle rules per skill). At Stage 0, if `docs/ledger.json` does not exist, initialize it with `templates/ledger-viewer.html` copied to `docs/ledger-viewer.html`, and open an `IN_PROGRESS` Audit Ticket immediately.

| Stage | Skill | Input | Output in Target Repo |
|---|---|---|---|
| **0. Audit (15 min)** | `skills/repo-audit/SKILL.md` + `skills/doc-audit/SKILL.md` | Target repository | `docs/ledger.json` (`Audit` ticket + Matrix + Context Coverage) + `docs/ledger-viewer.html` + ATL tests |
| **1. Discovery** | `skills/spec-intake/SKILL.md` | Product brief / prompt | `docs/SPEC.md` (after intake answers) |
| **2. Architecture** | `skills/ai-pipeline-architect/SKILL.md` | `SPEC.md` + `docs/ledger.json` | `docs/ARCHITECTURE.md` (POC + Target Prod) |
| **3. Planning & Build** | `skills/ticket-flow/SKILL.md` | `SPEC.md` + `ARCHITECTURE.md` + `docs/ledger.json` | Hierarchical tickets (`Sprint`/`Epic`/`Parent`/`Child`) + code + tests (TDD) |
| **4. Review** | `skills/independent-review/SKILL.md` | `git diff` + `SPEC.md` + `REVIEW_GATE.md` | Review artifact + child tickets in `docs/ledger.json` + fixes |

---

## 2. Stack Detection & Mandatory Standards

Before running Stage 0, detect the target repository stack and **load** the universal engineering standards (`references/engineering/solid-oop-dry.md`, `references/security/privacy-compliance.md`, `recipes/atl/universal-solid-dry-checks.md`, `recipes/atl/security-and-ai-checks.md`, `recipes/atl/ci-hygiene-checklist.md`, `recipes/atl/code-quality-checks.md`), plus the matching stack guide and ATL recipe:
- `package.json` + `tsconfig.json` / `vitest` → `references/stacks/typescript-node-react.md` + `recipes/atl/ts-vitest-boundaries.md`
- `pyproject.toml` / `pytest.ini` → `references/stacks/python.md` + `recipes/atl/python-pytest-boundaries.md`
- `pubspec.yaml` → `references/stacks/dart-flutter.md` + `recipes/atl/dart-boundaries.md`

Always respect the target repository's existing conventions (`CLAUDE.md`, `AGENTS.md`, `docs/conventions.md`, CI workflows). If a `cto-kit` guideline conflicts with a target repo rule, **the target repo wins** — log the conflict in `docs/LEDGER.md`.

---

## 3. Multi-Model Routing & Parallel Agents

Route tasks to model classes based on cognitive load (pick concrete models available in your current environment):

| Role | Model Class | Purpose |
|---|---|---|
| **Orchestrator / Architect** | Top Reasoning | Audit, `SPEC.md`, `ARCHITECTURE.md`, `TICKETS.md` prioritization, final integration |
| **Scout / Researcher** | Fast / Light | Codebase scanning, import discovery, fixture generation |
| **Builders (Parallel)** | Fast Coding | Parallel implementation of isolated tickets + TDD tests |
| **Independent Reviewer** | **Different Model Family** (Clean Context) | Unbiased `git diff` audit against `REVIEW_GATE.md` |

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
