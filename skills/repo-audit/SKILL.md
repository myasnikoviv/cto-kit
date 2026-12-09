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

0. **Initialize Ledger, `projectProfile` & `G-1` Atomic Audit Tickets:**
   - Ensure you are on a feature branch (never `main`/`master`).
   - **In Strict Interactive Mode (Default):** if `.cto-memory/reports/ledger.json` does not exist yet, **STOP first** — scan the detected stack/roots, present a plain-language **HITL #0 Context Brief** explaining (a) detected stack & code roots, (b) what `Track A` (fast deterministic fix: `G-1 → G-3 → G-4`) vs `Track B` (full product lifecycle: `G-1 → G-2 Spec/Mockups → G-3 → G-4 → G-5 Bar-Raiser & Executive Summary`) means, (c) what `strict` (pause at every HITL gate) vs `autonomous` (consolidated checkpoint) means, (d) what `chat` vs `human-cli` HITL sign-off means, and (e) explicit `projectProfile.timebox` (e.g., `~60–90 min live session`, `2–4 hours`, `1–2 days`, `1–2 week sprint`, or `open`) so PM, Architect, and Project Manager scope `Now` vs `BACKLOG` deterministically. Then run `node .cto-kit/scripts/cto-flow.mjs request-hitl G-1 --kind init --summary "..."` and wait for explicit user approval before creating `.cto-memory/reports/ledger.json` and running `cto-flow.mjs approve-hitl G-1 --kind init --challenge <ID> --user-response "<verbatim reply>"`.
   - Populate `projectProfile` (`track`, `timebox`, `hasWebUi`, `uiScreensChanged`, `hasAiPipeline`, `atlPaths[]`) explicitly in `.cto-memory/reports/ledger.json`.
   - Open the 3 atomic `1 pt` `G-1` tickets per `contracts/governance-matrix.md` with canonical `expectedArtifacts` (ATL test file, `.cto-memory/shared/project-context.md`, `.cto-memory/reports/audit-security.md`), commit the ATL baseline on the feature branch, and run `node .cto-kit/scripts/sync-ledger.mjs`.
1. **Collect repo contracts, code roots, and CI gates:**
   - Docs: `README.md`, `CLAUDE.md` / `AGENTS.md` / `CONTRIBUTING.md`, `docs/*`, `.github/PULL_REQUEST_TEMPLATE*`, and `git log -n 10 --oneline` (to extract Git branching, commit-message, and PR conventions).
   - **All code roots** (never scan `src/` alone): detect `src/`, `worker/`, `server/`, `api/`, `scripts/`, `app/`, `lib/`, etc.
   - Build, Hygiene & CI: dependency manifest (`package.json` / `pyproject.toml` / `pubspec.yaml`), `.github/workflows/*`, strict compiler flags (`tsconfig.json`, `mypy`), linter/formatter config, and vulnerability audit (`npm audit` / `pip-audit`).
2. **Verify baseline build, tests, and supply-chain hygiene:**
   - Run existing tests, type-check, build, and dependency vulnerability check (`npm audit --audit-level=high` or equivalent). Record the green/red baseline.
3. **Extract 100% "Docs vs CI" Rules Matrix (`R-01..R-nn`) with Exact Occurrences (Mandatory):**
   - Extract **every** explicit repository rule and convention from `CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`, `README.md`, `docs/*`, and CI configs — covering architecture/module boundaries, dependency limits, testing discipline (e.g., behavioral assertions, revert-to-red), code & comment style, Git branching/commit-message/PR etiquette, and runtime/performance/security invariants.
   - For each rule, verify: **is it automatically enforced in `test` / `build` / CI?** and **count exact occurrences** (blast radius) across all code roots.
   - Assign each entry in `.cto-memory/reports/ledger.json` `rulesMatrix[]` a unique sequential `id` (`R-01`, `R-02`, ...), exact `source` (`file#section`), `rule`, `enforcedInCi`, `occurrences`, and `status` so `G-3` builders and `G-4` reviewers verify 100% compliance against every rule.
4. **Assess Production Readiness across 9 axes:**
   - **Directory Layout, Architectural Pattern, Design Patterns & Strict Contracts:** evaluate how directories and modules are organized (clean/hexagonal vs. feature-sliced vs. flat), whether domain logic is isolated from UI/transport/SDKs, whether compiler strictness flags (`tsconfig.json` `strict`, `noImplicitAny`, `noFallthroughCasesInSwitch`, `mypy --strict`, etc.) are enabled, and flag AI-agent shortcut debt (oversized `> 350 LOC` files, loose `any`/untyped contracts, missing DTOs, magic string literals instead of `enum`/discriminated unions, sprawling `if / else if` chains instead of exhaustive `switch` / **Factory** / **Strategy**). Record an interactive `fileTree[]` map alongside the As-Is Mermaid diagram in `.cto-memory/reports/journal.json` (with per-file ATL status badges and clickable rule violations).
   - **Module Boundaries & CI Enforcement** (gaps from Step 3 + missing linter/audit/type-check coverage on secondary roots like `worker/` or `scripts/`).
   - **Scalability & State** (where state lives, SPOF, multi-tenancy).
   - **Security & Privacy (PII / Compliance)** (auth/authz, secrets, validation, deletion, risks per `references/security/privacy-compliance.md` — EU GDPR, US CCPA, COPPA/GDPR-K for children's data).
   - **Application Observability, Error Reporting & Analytics** *(applies to every product, AI or non-AI)*: inspect how runtime errors, unhandled rejections, structured logs, health checks, and operational/product metrics are captured across all code roots; check whether vendor-free ports (`ErrorReporter`, `TelemetrySink` / `MetricsSink` ready for Sentry, OpenTelemetry, Prometheus/Grafana) and PII-safe scrubbing exist. **Log every observability/error-capture gap in `findings[]` and materialize it as a tracked `BACKLOG` (or `G-3`) ticket in `ledger.json`** so it is explicitly triaged with the Human CTO at `G-1` HITL #1 and `G-2:tech-design` (`D2`).
   - **AI Pipeline Separation, Resilience & Tokenomics** *(when any LLM / voice / AI SDK exists)*: check whether the AI pipeline is **cleanly separated or coupled/mixed** into session, transport, or business logic (orchestration port, model router, contract-driven `PromptBuilder`, multi-tier `Guardrails`, `TelemetrySink` + token/cost accounting), **whether context growth / dialog compaction, pre-send filler/noise stripping, and model tiering are addressed (AI FinOps / Tokenomics)**, **AND** whether this proper AI architecture is accurately documented in architecture docs.
   - **UI & Design-System Architecture** *(mandatory when `projectProfile.hasWebUi: true`)*: inspect the existing frontend framework, styling strategy (CSS tokens/variables, route stylesheets, CSS Modules, Tailwind, component primitives), reference screens/pages, theme & accessibility (`:focus-visible`, light/dark) conventions, and any pre-existing inline-style debt. Record a dedicated **`## UI & Design System`** section in `.cto-memory/shared/project-context.md` so `G-2` and `G-3` reuse existing tokens/stylesheets instead of introducing ad-hoc inline styles.
   - **Git Governance, CI/CD, Supply-Chain & Hygiene:** evaluate against `recipes/atl/ci-hygiene-checklist.md` (branching, commit-message house style, PR/preview etiquette, all-root type-check, ATL/test gate, linter, vulnerability audit, least-privilege CI). Record a dedicated **`## Git & CI/CD Governance`** section in `.cto-memory/shared/project-context.md` (with canonical `cto-kit` defaults wherever the repo is silent), and **open an explicit `BACKLOG` (or `G-3`) ticket in `ledger.json` for every missing CI/CD gate or Git governance gap** so it is explicitly triaged with the Human CTO at `G-1` HITL #1 and `G-2:tech-design` (`D2`).
   - **Documentation & Context Coverage:** run `skills/doc-audit/SKILL.md` to score the 5 context dimensions and detect docs-vs-code drift (including missing/wrong AI pipeline architecture docs).
   - **Reusable Repo Capabilities Inventory (Mandatory in `project-context.md`):** record a dedicated `## Reusable Repo Capabilities` table listing every active endpoint, LLM/API proxy, worker route, DB/KV/DO store, auth flow, queue, and test/fixture harness already in the repo — NOT just as debt/drift, so `G-2` Architects explicitly evaluate reusing them instead of rebuilding or ignoring them.
5. **Synthesize native ATL tests across ALL production code roots (`Track B` mandatory; `Track A` optional — per `recipes/atl/atl-invariants.md`):**
   - Detect the repository's exact language and test runner (`vitest`, `jest`, `node:test`, `pytest`, `flutter_test`, `go test`, `cargo test`, etc.) — **zero new dependencies**.
   - Implement the applicable Universal ATL Invariants from `recipes/atl/atl-invariants.md` natively (boundaries, dependency policy, SRP, acyclic imports, secrets/logging, domain vs. external SDK isolation, **contract strictness / exhaustiveness / anti-pattern hygiene**), freezing pre-existing debt in `LEGACY_ALLOWLIST`.
   - Commit the `G-1` ATL baseline on the feature branch and verify the test **fails** when a rule is violated and **passes** on clean code.
6. **Finalize `G-1` Tickets, Run Gate & Handoff:**
   - If the pre-existing baseline build/test suite on `main` is already red, log a dedicated Phase-0 remediation ticket (`gateId: "G-3"`, `status: "TODO"`) so pre-existing failures are tracked honestly.
   - Record verified `artifacts`, `executionLog`, and `handoffs[]` on each `G-1` ticket, run `node .cto-kit/scripts/sync-ledger.mjs`, and verify `node .cto-kit/scripts/check-gate.mjs G-1` exits `0`.
   - Once `G-1` exits `0`, mark `gates[G-1].status = "PASSED"`, record `gates[G-1].baselineSha = "<git rev-parse HEAD>"`, and re-run `node .cto-kit/scripts/sync-ledger.mjs`.
   - Output the **Architecture & Engineering Scorecard**, **Findings Matrix**, and clickable links to `.cto-memory/shared/project-context.md`, `.cto-memory/reports/audit-security.md`, the ATL test file, and `.cto-memory/reports/ledger-viewer.html` **before** requesting HITL #1 approval (`gates[G-1].hitlApprovedAt`).
   - In **Strict Interactive Mode**: **STOP** after presenting the scorecard and links, wait for user/`product-owner` sign-off (`gates[G-1].hitlApprovedAt`), then run `check-gate.mjs G-1`. In **Autonomous Timebox Mode**: proceed directly into `G-2` (for Track B) or `G-3` (for Track A).

## Definition of Done
- Baseline tests and build verified.
- `.cto-memory/reports/ledger.json` created with `Rule Enforcement Matrix` and `Now / Next / Later` findings.
- All unenforced architectural boundaries from docs are protected by a generated ATL test.
- Final Audit Matrix and `ticket-flow` handoff prompt delivered.
