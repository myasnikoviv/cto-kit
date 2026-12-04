# cto-kit

Universal, stack-agnostic engineering skills, architecture recipes, and templates for rapid repository onboarding, product-to-spec decomposition, AI pipeline design, and multi-agent execution.

## Quick Start (1-Command Zero-Pollution Integration)

Run from the root of **any** target git repository:

```sh
/Users/myasnikoviv/development/cto-kit/install.sh
```

This mounts `.cto-kit/`, registers all skills natively in `.agents/skills/` (Antigravity / Codex / Claude Code), initializes `.cto-memory/`, and excludes them via `.git/info/exclude` (never dirtying the repo's `.gitignore` or PR diff).

Then tell your agent:

> "Read `.cto-kit/ONBOARDING.md` and run Stage 0 onboarding."

## Structure

- [`ONBOARDING.md`](./ONBOARDING.md) — **single entry point**: walkthrough, stack detection, multi-model routing, and parallel execution rules.
- `agents/` — lean role profiles: [`orchestrator`](./agents/orchestrator.md), [`product-manager`](./agents/product-manager.md), [`project-manager`](./agents/project-manager.md), [`architect`](./agents/architect.md), [`builder`](./agents/builder.md), [`verifier`](./agents/verifier.md), [`reviewer`](./agents/reviewer.md).
- `contracts/` — canonical [`ledger-contract.md`](./contracts/ledger-contract.md), [`agent-self-healing.md`](./contracts/agent-self-healing.md), and [`agent-runtime.md`](./contracts/agent-runtime.md).
- `skills/` — concise, deterministic skills (40–80 lines each to keep context lean):
  - [`repo-audit`](./skills/repo-audit/SKILL.md) — repository audit, Docs-vs-CI matrix, Production Readiness, `LEDGER.md`, and ATL boundary tests.
  - [`doc-audit`](./skills/doc-audit/SKILL.md) — documentation & AI-agent context coverage audit across 5 dimensions.
  - [`spec-intake`](./skills/spec-intake/SKILL.md) — structured intake questionnaire (FR/NFR/Security/Acceptance Criteria) → `SPEC.md`.
  - [`ai-pipeline-architect`](./skills/ai-pipeline-architect/SKILL.md) — domain vs. orchestration separation, ports, and `references/` (orchestration matrix, guardrails, observability).
  - [`ticket-flow`](./skills/ticket-flow/SKILL.md) — PM prioritization (`Now / Next / Later`), `TICKETS.md`, parallel builders, and TDD sync checkpoints.
  - [`independent-review`](./skills/independent-review/SKILL.md) — cross-model diff review in a clean context against `REVIEW_GATE.md`.
  - [`final-verify`](./skills/final-verify/SKILL.md) — Final Milestone Gate (`G-4`): spec, repo invariants, deps, ATL, tests, build & retrospective.
  - [`cto-summary`](./skills/cto-summary/SKILL.md) — executive CTO HTML dashboard (`docs/cto-summary.html`) with Before/After maturity & scalability roadmap.
- `recipes/atl/` — zero-dependency Architecture Test Layer (ATL) recipes for TypeScript, Python, and Dart.
- `references/` — engineering standards (OOP/SOLID/DRY), stack guides (TS, Python, Dart), and privacy/compliance (GDPR, CCPA, COPPA).
- `templates/` — `LEDGER.md`, `SPEC.md`, `TICKETS.md`, `REVIEW_GATE.md`.
