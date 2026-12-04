---
name: repo-audit
description: Deterministic CTO audit: extract rules from docs and CI, detect unenforced invariants (Docs vs CI), generate ATL tests, and record findings in .cto-memory/reports/ledger.json.
---

# Repo Audit Skill

## Goal
Within 3–5 minutes, deterministically extract architectural and engineering rules from the target repository's documentation, compare them against what CI actually enforces, close gaps with automated ATL tests, and log Production Readiness risks in `.cto-memory/reports/ledger.json`.

## Input
Target repository root directory.

## Step-by-Step Protocol

> Follow the canonical lifecycle in `contracts/ledger-contract.md`.

0. **Initialize Ledger & Audit Ticket (HITL Gate):**
   - Check if `.cto-memory/reports/ledger.json` exists. If missing, **ask the user** to confirm initializing `.cto-memory/reports/ledger.json` + `.cto-memory/reports/ledger-viewer.html` and opening `T-001` (`type: "audit"`, `status: "IN_PROGRESS"`).
1. **Collect repo contracts, code roots, and CI gates:**
   - Docs: `README.md`, `CLAUDE.md` / `AGENTS.md`, `docs/*`.
   - **All code roots** (never scan `src/` alone): detect `src/`, `worker/`, `server/`, `api/`, `scripts/`, `app/`, `lib/`, etc.
   - Build, Hygiene & CI: dependency manifest (`package.json` / `pyproject.toml` / `pubspec.yaml`), `.github/workflows/*`, strict compiler flags (`tsconfig.json`, `mypy`), linter/formatter config, and vulnerability audit (`npm audit` / `pip-audit`).
2. **Verify baseline build, tests, and supply-chain hygiene:**
   - Run existing tests, type-check, build, and dependency vulnerability check (`npm audit --audit-level=high` or equivalent). Record the green/red baseline.
3. **Extract the "Docs vs CI" Matrix with Exact Occurrences (Mandatory):**
   - List every rule/invariant stated in documentation (layer boundaries, forbidden imports, dependency restrictions, performance invariants, test/linter requirements).
   - For each rule, verify: **is it automatically enforced in `test` / `build` / CI?** and **count exact occurrences** (blast radius) across all code roots.
   - Record the result in `Rule Enforcement Matrix` inside `.cto-memory/reports/ledger.json`.
4. **Assess Production Readiness across 6 axes:**
   - **Module Boundaries & CI Enforcement** (gaps from Step 3 + missing linter/audit/type-check coverage on secondary roots like `worker/` or `scripts/`).
   - **Scalability & State** (where state lives, SPOF, multi-tenancy).
   - **Security & Privacy (PII / Compliance)** (auth/authz, secrets, validation, deletion, risks per `references/security/privacy-compliance.md` — EU GDPR, US CCPA, COPPA/GDPR-K for children's data).
   - **AI Pipeline Separation & Resilience** *(when any LLM / voice / AI SDK exists)*: check whether the AI pipeline is **cleanly separated or coupled/mixed** into session, transport, or business logic (orchestration port, model router, contract-driven `PromptBuilder`, multi-tier `Guardrails`, `TelemetrySink` + token/cost accounting), **AND** whether this proper AI architecture is accurately documented in architecture docs.
   - **CI/CD, Supply-Chain & Hygiene:** verify against `recipes/atl/ci-hygiene-checklist.md` (all roots type-checked, linter, `npm audit`/`pip-audit`, least-privilege CI).
   - **Documentation & Context Coverage:** run `skills/doc-audit/SKILL.md` to score the 5 context dimensions and detect docs-vs-code drift (including missing/wrong AI pipeline architecture docs).
5. **Synthesize ATL tests across ALL code roots:**
   - For every unenforced architectural rule in Step 3, generate an automated ATL test using the stack-appropriate recipe from `recipes/atl/`.
   - Include the universal checks from `recipes/atl/universal-solid-dry-checks.md` and `recipes/atl/security-and-ai-checks.md` across **all code roots** (no God-files, no circular dependencies, DRY without early `break;`, no hardcoded secrets/raw PII logs, domain-vs-orchestration AI separation, using `LEGACY_ALLOWLIST` for pre-existing tech debt).
   - Ensure the ATL test runs in the main test suite (`npm test` / `pytest` / `dart test`) and add/update a CI step if missing.
   - Verify the test **fails** when a rule is violated and **passes** on clean code.
6. **Finalize Audit Ticket, Output Scorecard & Ask to Create Tickets (HITL Gate):**
   - Link `.cto-memory/reports/ledger.json`, `.cto-memory/reports/ledger-viewer.html`, and generated ATL tests as `artifacts` on `T-001`; move `T-001` to `IN_REVIEW` → `DONE`.
   - Output the **Architecture & Engineering Scorecard** (`✅ PASS` / `⚠️ PARTIAL` / `❌ GAP`) covering OOP/SOLID/DRY, Repo Boundaries & CI, AI Pipeline Separation (coupled vs separated: orchestration, model router, `PromptBuilder`, `Guardrails`, `TelemetrySink`), **Documentation & Context Coverage (5 dimensions)**, and Security/Privacy.
   - Output the **Findings Matrix** (`ID | Area | Location | Occurrences | Enforced in CI? | Risk | Horizon`).
   - **STOP and ask:** *"Audit complete (`T-001` DONE). Should I convert these findings into child tickets (`parentId: T-001`) in `.cto-memory/reports/ledger.json` via `ticket-flow`?"* Wait for user confirmation; when approved, invoke `skills/ticket-flow/SKILL.md` (using `contracts/ledger-contract.md` and `templates/TICKET.md` with `expectedArtifacts`), then **STOP** for the next task.

## Definition of Done
- Baseline tests and build verified.
- `.cto-memory/reports/ledger.json` created with `Rule Enforcement Matrix` and `Now / Next / Later` findings.
- All unenforced architectural boundaries from docs are protected by a generated ATL test.
- Final Audit Matrix and `ticket-flow` handoff prompt delivered.
