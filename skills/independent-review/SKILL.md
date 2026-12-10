---
name: independent-review
description: Cross-model independent diff review in a clean context against REVIEW_GATE.md, SPEC.md, SOLID/DRY, and repo conventions.
---

# Independent Review Skill

## Goal
Catch defects, blind spots, boundary violations, and weak tests before finalizing a PR using an **independent reviewer in a strictly clean context** (different model family when supported, otherwise `Model: "pro"` with zero builder conversation history).

## Input
- `git diff` (against the repository's base branch — `main`/`master`/default)
- `docs/SPEC.md`, `docs/ARCHITECTURE.md`, `.cto-memory/shared/contracts.md`, and `.cto-memory/reports/mockups/*.html` (when Web UI changed)
- Target repository conventions (`CLAUDE.md` / `docs/conventions.md`), `.cto-memory/reports/ledger.json` (`rulesMatrix[]`), and `git log <base>..HEAD` (to audit commit messages & branch etiquette alongside `git diff`)
- `templates/REVIEW_GATE.md`

## Step-by-Step Protocol
1. **Run review in a clean context** (subagent or separate session on a **different** model that did not write the code).
2. **Run deterministic quality checks** from `recipes/atl/code-quality-checks.md` (strict type-check/analyzer, file-size SRP check, ATL boundary tests).
3. **Audit against the 5 axes of `REVIEW_GATE.md` and `references/engineering/solid-oop-dry.md`:**
   - Coverage of `FR`, `UC-*` user journeys, and `AC` in `docs/SPEC.md`, plus UI & Design-System compliance (mockup parity, audited tokens/stylesheets, zero forbidden inline styles).
   - **OOP / SOLID / DRY** and stack guides (`references/stacks/`): encapsulation, SRP, DIP, zero duplicated blocks.
   - **DRY Constants, Magic Strings & DIP Hygiene (Mandatory):** flag as **Major** any duplicated enum/category/constant sets across modules, bare string literals for statuses, error codes, or operation names instead of frozen shared constants (`Object.freeze` / `as const` / `enum`), and DIP leaks where transport/HTTP/UI layers hardcode concrete storage or provider names instead of reading from injected ports.
   - **Zero Dead Abstractions & Production Reachability (Mandatory):** verify that every port, callback, or hook declared in `.cto-memory/shared/contracts.md` is actually wired in a **production** (non-test, non-replay) call path. Any optional hook (e.g., an async safety check or telemetry sink) wired *only* in tests/replay mocks while remaining `undefined` in production is an automatic **Major** finding (either wire it to a real adapter or remove the decorative hook).
   - Target repo conventions (module boundaries, runtime dependencies, performance invariants).
   - **Repo Rules Compliance Matrix (100% of `ledger.rulesMatrix[]` — Mandatory):** audit EVERY `R-01..R-nn` rule extracted at `G-1` against `git diff`, `git log <base>..HEAD`, tests, comments, and build output. Record a dedicated **`## Repo Rules Compliance`** table (`| ID | Rule | Source | Verdict (PASS / FAIL / N/A) | Evidence |`) inside `.cto-memory/reports/review-report.md`. Any `FAIL` on a target-repo rule is an automatic **Blocker or Major** that MUST be resolved before `G-4` can pass.
   - Test quality: behavioral assertions, revert-failure check.
   - Security, privacy & AI safety (`references/security/privacy-compliance.md`): no secret/PII leaks, input validation, prompt injection isolation, timeouts, fail-mode, data deletion.
4. **Return Structured Report (Single-Writer Ledger Handoff):**
   - Return explicit integer counts (`blockers`, `majors`, `minors`) and defect list (`[Blocker | Major | Minor] <file:line> — <issue> — <fix>`).
   - **Never edit `.cto-memory/reports/ledger.json` directly from the Reviewer subagent.** The **Orchestrator / Project Manager** records the review ticket, converts `Blocker`/`Major` findings into `type: "self-healing"` (`TODO`) tickets and `Minor` findings into `BACKLOG`, and runs `node .cto-kit/scripts/sync-ledger.mjs`.

## Definition of Done
- All `Blocker` and `Major` issues fixed and re-verified.
- Remaining `Minor` items logged in `.cto-memory/reports/ledger.json`.
- Final full test suite and build pass.
