# cto-kit — Universal CTO Engineering Toolkit

A **stack-agnostic, portable** engineering governance, architecture, and multi-agent delivery toolkit for **any** repository and **any** timebox (from short technical sessions to multi-week sprints). Attach it in one command without polluting `.gitignore` or PR diffs.

## Prerequisites
- **Git** + **Node.js >= 20** (used solely to run the zero-dependency governance scripts `scripts/cto-flow.mjs`, `scripts/check-gate.mjs`, and `scripts/sync-ledger.mjs`; target repositories may be in any language).

## Quick Attach (1 Command)

From inside any target git repository (including git worktrees):

```bash
/path/to/cto-kit/install.sh
```

What `install.sh` does:
1. Symlinks `.cto-kit/` to this toolkit and registers all skills in `.agents/skills/` (and `.claude/skills/` if `.claude/` exists).
2. Initializes `.cto-memory/` (`reports/`, `shared/`, `agents/*`) and copies `.cto-memory/reports/ledger-viewer.html`.
3. Excludes mounted tooling via local `git info/exclude` — keeping `git status`, `.gitignore`, and PR diffs 100% clean.

## Deterministic Stage-Gate Pipeline (`G-1 → G-5`)

Every stage is decomposed into atomic `1–2 pt` tickets in `.cto-memory/reports/ledger.json` and enforced by `node .cto-kit/scripts/check-gate.mjs <G-1|G-2|G-3|G-4|G-5>`:

- **Single Entrypoint & Control Plane:** `agents/orchestrator.md` + `node .cto-kit/scripts/cto-flow.mjs next` (thin deterministic state machine driving Track A / Track B / Track T, Strict Interactive Mode & Autonomous Mode, and multi-cycle / amend / steer / reopen / waive commands).
- **Contracts (`contracts/`, 6):** `governance-matrix.md`, `ledger-contract.md`, `handoff-policy.md`, `glassbox-contract.md`, `agent-runtime.md`, `agent-self-healing.md`.
- **Deterministic CLI (`scripts/`, 12):** `cto-flow.mjs`, `check-gate.mjs`, `sync-ledger.mjs`, `check-traceability.mjs`, `check-artifacts.mjs`, `check-summary.mjs`, `chain-policy.mjs`, `intake-brief.mjs`, `tech-decision-brief.mjs`, `verification-plan.mjs`, `hitl-questionnaire.mjs`, `export-pack.mjs` (zero-dep Node 20+ ESM; self-tested via `node --test selftest/run.mjs`).
- **9 Agent Profiles (`agents/`):** `orchestrator`, `product-manager`, `project-manager`, `architect`, `builder`, `verifier`, `security-tester`, `reviewer`, `bar-raiser`.
- **12 Skills (`skills/`):** `repo-audit`, `doc-audit`, `spec-intake`, `systems-architect`, `ai-pipeline-architect`, `test-architect`, `hitl-questionnaire`, `ticket-flow`, `independent-review`, `final-verify`, `bar-raiser-review`, `cto-summary`.
- **Standards & Principle-Driven ATL (`references/`, `recipes/atl/`):** CTO 6-pillar framework, SOLID/OOP/DRY, AppSec/privacy, stack guides, and `recipes/atl/atl-invariants.md` (synthesizes idiomatic ATL tests natively in the target repo's own language and test runner).
- **Templates (`templates/`):** `SPEC.md`, `ARCHITECTURE.md`, `ADR.md`, `TICKET.md`, `REVIEW_GATE.md`, `ledger-viewer.html`, `cto-journal.html`, `hitl-questionnaire.html`, `cto-summary.html`.
