---
name: spec-intake
description: Multi-feature PM & UX intake: decompose complex briefs into features, clarify FR/NFR/User Journeys/UI specs, build interactive HTML mockups for HITL approval, compare approaches, and lock docs/SPEC.md.
---

# Spec Intake Skill

## Goal
Eliminate hidden product, UX, and architectural assumptions before coding starts: decompose complex briefs into discrete features, run per-feature intake covering **FR**, **NFR**, **User Journeys / Use Cases (`UC-*`)**, and **UI / Screen Specifications**, produce **interactive HTML mockups** (`.cto-memory/reports/mockups/<screen>.html`) for any new or changed user-facing screens, and lock a deterministic `docs/SPEC.md` + `.cto-memory/reports/ledger.json` Epic/Stories.

## Input
Product brief / stakeholder request + `.cto-memory/reports/ledger.json` + `.cto-memory/shared/project-context.md` (including the audited `UI & Design System` contract when `hasWebUi: true`).

## Step-by-Step Protocol
1. **No implementation code before the spec (and UI mockups, if applicable) are locked.**
2. **Multi-Feature Decomposition (Mandatory for Complex Briefs):**
   - Break the brief into discrete features (`F-1`, `F-2`, `F-3`, ...) and classify each as **`backend/infra`** (e.g., API server, storage, worker) or **`user-facing UI`** (e.g., dashboard, settings screen, interactive flow).
   - Run intake **per feature** so user-facing screens and cross-screen journeys are never buried inside backend tickets.
3. **Per-Feature Clarifying Questionnaire (Max 5–7 Targeted Questions Total, with `(Recommended)` Defaults):**
   - Ask **only** unresolved ambiguities across features (never spam 15+ redundant questions); pre-fill clear items with `(Recommended)` defaults:
   - **Feature Scope & Roles:** who are the actors for each feature and what is strictly `Now` vs `Out of Scope`?
   - **User Journeys & Use Cases (`UC-1..UC-n`):** for every user-facing feature, what are the end-to-end actor flows (including cross-page interactions, e.g., *configure rule on Screen A -> return to Screen B -> trigger rule -> observe block & alert on Screen A*)? Clarify any unspecified flow.
   - **UI & Screen Specification *(for `user-facing UI` features)*:** what screens/routes, layout sections, controls, and UI states (`loading`, `empty`, `error`, `offline`, `degraded`, `destructive confirm`) are required? Clarify any unspecified UI element or interaction.
   - **Data, Persistence & Privacy:** what is stored, retention/TTL, is full deletion (`Reset / Delete All`) required (GDPR/COPPA)?
   - **AI / Guardrails / Fail-Mode *(if applicable)*:** sync vs async, timeout budget, and `fail-open` vs `fail-closed` on LLM/API failure?
   - **Security, Access & NFRs:** auth/role isolation, latency/performance budgets, accessibility & theme parity.
4. **Interactive HTML Mockup & HITL Approval *(Mandatory when `hasWebUi: true` unless `projectProfile.uiScreensChanged === false`)*:**
   - Read the target repo's `## UI & Design System` section in `.cto-memory/shared/project-context.md` (existing CSS tokens, stylesheets, reference screens, component primitives).
   - Generate a **self-contained** interactive HTML mockup for each new or changed screen in `.cto-memory/reports/mockups/<screen>.html` (inlining CSS tokens/styles inside `<style>` — no broken root-relative `/...` asset paths — and including interactive `<script>` / state toggles for `default / loading / empty / error / offline / confirm` so the user can click through states directly via `file://`).
   - Hand off the technical **UI & Design-System Contract** to the **Architect** (`agents/architect.md`, Ticket 2) to freeze in `.cto-memory/shared/contracts.md` (`## UI & Design-System Contract`: token/stylesheet reuse and banning ad-hoc inline styles).
   - Present the mockup path(s) alongside `docs/SPEC.md` for **HITL approval** (record `gates[G-2].hitlApprovedAt` in `ledger.json` once approved) before `G-3` UI coding begins.
5. **Propose 2–3 Approaches & Trade-offs (CTO Step):**
   - Present 2–3 architectural options (e.g., *Lean POC with ports* vs *Heavy external infra*), compare latency/deps/timebox risk, and recommend one.
6. **Lock `docs/SPEC.md` (using `templates/SPEC.md`) & Update `.cto-memory/reports/ledger.json`:**
   - `Feature Decomposition` (`F-1..F-n` with type).
   - `FR-1..FR-n` — concrete observable behavior per feature.
   - `NFR` — repo constraints (dependencies, rendering invariants, latency, security/PII, a11y/themes, observability).
   - `UC-1..UC-n` — **User Journeys / Use Cases** (actor, preconditions, step-by-step flow, expected cross-screen outcome). Every `UC-*` will be verified end-to-end in `G-4`.
   - `UI & Screen Specification` *(when `hasWebUi: true`)* — routes, controls, UI states matrix, Design-System reuse rules, and link to `.cto-memory/reports/mockups/<screen>.html`.
   - `AC-1..AC-n` — **`Given / When / Then`** scenarios mapped to `FR-*` / `UC-*` and a behavioral test or E2E check.
   - `Out of Scope` — logged in `.cto-memory/reports/ledger.json` (`BACKLOG`, `Next / Later`).
   - Create the feature Epic (`E-*`) and Parent Stories in `.cto-memory/reports/ledger.json` (`status: "TODO"`).

## Definition of Done
- Complex brief decomposed into discrete features with per-feature FR, NFR, and User Journeys (`UC-*`).
- All ambiguities in use cases and UI screens resolved and approach agreed.
- For Web UI screens: interactive HTML mockup(s) saved in `.cto-memory/reports/mockups/*.html`, UI Design Contract frozen in `.cto-memory/shared/contracts.md`, and mockup approved at HITL.
- `docs/SPEC.md` saved with `FR-*`, `NFR`, `UC-*`, `UI / Screen Specification` (when Web UI), and `AC-*` (`Given / When / Then`).
- Feature Epic/Stories and deferred items recorded in `.cto-memory/reports/ledger.json`.
