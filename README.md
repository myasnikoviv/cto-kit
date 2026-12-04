# cto-kit — Universal CTO Engineering Toolkit

A **100% stack-agnostic, portable** engineering governance, architecture, and multi-agent delivery toolkit. Attach it to **any** brownfield or greenfield git repository in one command without polluting `.gitignore` or PR diffs.

## Quick Attach (1 Command)

From the root of any target git repository (including git worktrees):

```bash
/path/to/cto-kit/install.sh
```

What `install.sh` does:
1. Symlinks `.cto-kit/` to this toolkit and registers all skills in `.agents/skills/` (and `.claude/skills/` if `.claude/` exists).
2. Initializes `.cto-memory/` (`reports/`, `shared/`, `agents/*`).
3. Excludes mounted tooling via local `git info/exclude` — keeping `git status`, `.gitignore`, and PR diffs 100% clean.

## Deterministic Stage-Gate Pipeline (`G-1 → G-5`)

Every stage is decomposed into atomic `1–2 pt` tickets in `.cto-memory/reports/ledger.json` and enforced by `node .cto-kit/scripts/check-gate.mjs <G-1|G-2|G-3|G-4|G-5>`:

- **Entry & Orchestration:** `ONBOARDING.md` (Autonomous Timebox Mode & Strict Interactive Mode; Track A & Track B).
- **Contracts (`contracts/`):** `governance-matrix.md`, `ledger-contract.md`, `agent-runtime.md`, `agent-self-healing.md`.
- **Deterministic CLI (`scripts/`):** `check-gate.mjs` (zero-dep Node 20+ ESM, stack-agnostic).
- **9 Agent Profiles (`agents/`):** `orchestrator`, `product-manager`, `project-manager`, `architect`, `builder`, `verifier`, `security-tester`, `reviewer`, `bar-raiser`.
- **9 Skills (`skills/`):** `repo-audit`, `doc-audit`, `spec-intake`, `ai-pipeline-architect`, `ticket-flow`, `independent-review`, `final-verify`, `bar-raiser-review`, `cto-summary`.
- **Standards & ATL (`references/`, `recipes/atl/`):** CTO 6-pillar framework, SOLID/OOP/DRY, AppSec/privacy, stack guides (TypeScript, Python, Dart), and automated architecture boundary/security recipes.
- **Templates (`templates/`):** `SPEC.md`, `TICKET.md`, `REVIEW_GATE.md`, `ledger-viewer.html`, `cto-summary.html`.
