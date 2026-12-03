---
name: repo-audit
description: Deterministic CTO audit: extract rules from docs and CI, detect unenforced invariants (Docs vs CI), generate ATL tests, and produce LEDGER.md.
---

# Repo Audit Skill

## Goal
Within 3–5 minutes, deterministically extract architectural and engineering rules from the target repository's documentation, compare them against what CI actually enforces, close gaps with automated ATL tests, and log Production Readiness risks in `docs/LEDGER.md`.

## Input
Target repository root directory.

## Step-by-Step Protocol

1. **Collect repo contracts, code roots, and CI gates:**
   - Docs: `README.md`, `CLAUDE.md` / `AGENTS.md`, `docs/*`.
   - **All code roots** (never scan `src/` alone): detect `src/`, `worker/`, `server/`, `api/`, `scripts/`, `app/`, `lib/`, etc.
   - Build, Hygiene & CI: dependency manifest (`package.json` / `pyproject.toml` / `pubspec.yaml`), `.github/workflows/*`, strict compiler flags (`tsconfig.json`, `mypy`), linter/formatter config, and vulnerability audit (`npm audit` / `pip-audit`).
2. **Verify baseline build, tests, and supply-chain hygiene:**
   - Run existing tests, type-check, build, and dependency vulnerability check (`npm audit --audit-level=high` or equivalent). Record the green/red baseline.
3. **Extract the "Docs vs CI" Matrix with Exact Occurrences (Mandatory):**
   - List every rule/invariant stated in documentation (layer boundaries, forbidden imports, dependency restrictions, performance invariants, test/linter requirements).
   - For each rule, verify: **is it automatically enforced in `test` / `build` / CI?** and **count exact occurrences** (blast radius) across all code roots.
   - Record the result in `Rule Enforcement Matrix` inside `docs/LEDGER.md`.
4. **Assess Production Readiness across 6 axes:**
   - **Module Boundaries & CI Enforcement** (gaps from Step 3 + missing linter/audit/type-check coverage on secondary roots like `worker/` or `scripts/`).
   - **Scalability & State** (where state lives, SPOF, multi-tenancy).
   - **Security & Privacy (PII / Compliance)** (auth/authz, secrets, validation, deletion, risks per `references/security/privacy-compliance.md` — EU GDPR, US CCPA, COPPA/GDPR-K for children's data).
   - **AI / External Resilience** (timeouts, retries, rate limits, fallbacks, prompt injection).
   - **Observability & Cost** (logs, metrics, tracing, token/cost accounting).
   - **CI/CD & Testing** (behavioral test quality, revert-failure checks).
5. **Synthesize ATL tests across ALL code roots:**
   - For every unenforced architectural rule in Step 3, generate an automated ATL test using the stack-appropriate recipe from `recipes/atl/`.
   - Include the universal checks from `recipes/atl/universal-solid-dry-checks.md` across **all code roots** (no God-files, no circular dependencies, DRY without early `break;` so counts are exact, external AI/HTTP isolation, using `LEGACY_ALLOWLIST` for pre-existing tech debt).
   - Ensure the ATL test runs in the main test suite (`npm test` / `pytest` / `dart test`) and add/update a CI step if missing.
   - Verify the test **fails** when a rule is violated and **passes** on clean code.
6. **Output the Visual Compliance Scorecard, Audit Matrix & Ticket Handoff:**
   - **Architecture & Engineering Scorecard** (status `✅ PASS` / `⚠️ PARTIAL` / `❌ GAP` for every pillar):
     - **OOP / SOLID / DRY:** SRP file-size ceiling, acyclic imports, zero duplicated blocks, port/adapter DIP.
     - **Repo Boundaries & CI:** documented rules enforced in CI, strict compiler flags, linter, dependency audit (`npm audit` / `pip-audit`).
     - **AI Pipeline Architecture** *(if AI/LLM exists or is planned)*:
       1. Domain logic separated from orchestration (`WorkflowOrchestrator` port)
       2. Abstract Model Router (no hardcoded single model/provider in domain)
       3. Contract-driven `PromptBuilder` (policy vs untrusted data isolation)
       4. Multi-tier `Guardrails` (deterministic pre-check + structured LLM judge + fail-mode)
       5. `TelemetrySink` + token/cost accounting
     - **Security & Privacy:** secrets hygiene, auth/role isolation, GDPR/CCPA/COPPA readiness.
   - **Findings Matrix:** `ID | Area | Location (file:line) | Occurrences | Enforced in CI? | Risk | Horizon (Now/Next/Later)`.
   - Immediately propose the next step:
     > "Audit complete and logged in `docs/LEDGER.md`. Convert these findings and gaps into Story-Point-sized architectural tickets (`docs/TICKETS.md`) via `ticket-flow`?"

## Definition of Done
- Baseline tests and build verified.
- `docs/LEDGER.md` created with `Rule Enforcement Matrix` and `Now / Next / Later` findings.
- All unenforced architectural boundaries from docs are protected by a generated ATL test.
- Final Audit Matrix and `ticket-flow` handoff prompt delivered.
