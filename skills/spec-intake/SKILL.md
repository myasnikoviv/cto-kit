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
1. **No implementation code, `docs/SPEC.md`, `docs/ARCHITECTURE.md`, or UI mockups before the `product-owner` / user completes Intake Q&A (HITL #2a) and the `type: "intake"` ticket is `DONE`.**
   - Open an atomic `1 pt` `type: "intake"` ticket in `.cto-memory/reports/ledger.json` (`gateId: "G-2"`, `expectedArtifacts: [".cto-memory/reports/intake-brief.json", ".cto-memory/reports/intake-qa.md"]`). Do **NOT** create `SPEC.md` or `ARCHITECTURE.md` tickets yet.
2. **Multi-Feature Decomposition & Protocol Scouting (Mandatory for Complex Briefs):**
   - Break the brief into discrete features (`F-1`, `F-2`, `F-3`, ...) and classify each as **`backend/infra`** (e.g., API server, storage, worker) or **`user-facing UI`** (e.g., dashboard, settings screen, interactive flow).
   - Run intake **per feature** so user-facing screens and cross-screen journeys are never buried inside backend tickets.
   - **Codebase Protocol Scouting → Gray Areas:** Before drafting questions, inspect the target repo's actual runtime lifecycle and protocol boundaries (streaming/chunked delivery, order-of-arrival between media/actions and policy checks, async races, caching, auth, storage limits) and surface the concrete **Gray Areas**, **Edge Cases**, and **Anti-Goals** (what MUST NOT degrade, e.g., latency or reliability).
3. **PM-Authored `.cto-memory/reports/intake-brief.json` & Multi-Round Clarifying Questionnaire (HITL #2a — 5–7 Targeted Questions in Round 1):**
   - **Deterministic Intake Brief Artifact (Mandatory BEFORE `request-hitl G-2 --kind intake`):** The `Product Manager` (NEVER the orchestrator) authors `.cto-memory/reports/intake-brief.json` with:
     - `authoredBy: "product-manager"`, `intakeTicketId`, `round` (`1`, or `2+` for follow-up clarification rounds), `techDebtTriageOwner: "product-manager"`.
     - `contextBrief` (`>= 120` chars grounded in `G-1` `project-context.md` & audit findings), `featuresDraft[]`, `grayAreas[]`, `explicitAssumptions[]`.
     - `questions[]`: **5–7 targeted product/UX/NFR/privacy/access/constraint questions in Round 1** (`1–5` in Round `2+`), each with `id` (`Q1..Qn`), `axis`, `why` (`>= 25` chars explaining repo constraints/trade-offs), `prompt`, and `options` (`>= 2` concrete choices).
     - `productBrainstorm[]` *(recommended in Round 1 for new screens/features)*: **2–4 high-value product extensions** (`P1..Pn`) beyond the literal prompt (focused strictly on user value — e.g. personalization profile, neutral summaries, proactive UX cues — never raw tech-debt dumps), each with `id`, `title`, `userValue` (`>= 20` chars), `effortDelta`, and `recommendedDecision` (`now` | `next` | `drop`). Anchor any `Next`-deferred brainstorm ideas to a tracked `BACKLOG` Epic (`productExpansionBacklogEpicId`) + child tickets in `ledger.json` so good ideas never hang in mid-air.
     - `coverageAxes`: Round 1 MUST cover all **5 mandatory axes** (`scopeAndUseCases`, `uiUxAndAccess`, `dataPrivacyRetention`, `nfrSlaAndFailMode`, `constraintsAndTimebox`) via question IDs or an explicit `notApplicableReason` (`uiUxAndAccess` cannot be skipped when `hasWebUi: true`).
   - **Strict Separation of Concerns:** Ask the stakeholder **product, UX, access/auth, privacy/retention, NFR, and business/timebox** questions. NEVER dump raw `BACKLOG` ticket IDs (`B-XXX`) or tech-debt triage onto the stakeholder (`cto-flow.mjs` and `check-gate.mjs` deterministically reject it). PM triages tech debt autonomously in `intake-qa.md` (`## Autonomous PM Tech-Debt Triage`) and presents the resulting `Now` vs `Next/Later` scope at **HITL #2b**.
   - **Multi-Round Clarification & HITL #2a vs HITL #2b Contract:**
     - **HITL #2a (`G-2:intake`):** Collects all inputs required to design `UC-*` journeys and UI screens. If stakeholder answers reveal new gray areas, record `--outcome needs-clarification` and run Round 2 (`round: 2` in `intake-brief.json`).
     - **HITL #2b (`G-2:gate`):** Freezes and approves the resulting `docs/SPEC.md` (with `F-*`, `FR-*`, `NFR`, `UC-1..UC-n`, `AC-*`), interactive HTML mockups, PM tech-debt triage (`Now` vs `Next/Later`), and `docs/ARCHITECTURE.md`.
   - After **HITL #2a** is approved, save all questions (`Q1..Qn`), verbatim answers, **Gray Areas**, **Explicit Assumptions (`A1..An`)**, and **Autonomous PM Tech-Debt Triage** in `.cto-memory/reports/intake-qa.md`, record `handoffs[]` (`product-manager -> product-owner -> product-manager`, `status: "ANSWERED"`), and mark the `type: "intake"` ticket `DONE` **before** Step 4.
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
   - `UI & Screen Specification` *(when `hasWebUi: true`)* — routes, controls, UI states matrix, Design-System reuse rules, and link to `.cto-memory/reports/mockups/<screen>.html` (also linked in the corresponding `G-2` ticket's `expectedArtifacts` / `artifacts` / `mockupPath` so reviewers can open it directly from the Ledger Viewer).
   - `AC-1..AC-n` — **`Given / When / Then`** scenarios mapped to `FR-*` / `UC-*` and a behavioral test or E2E check.
   - `Edge Cases, Anti-Goals & Known Non-Guarantees (Limits)` — explicit anti-goals, protocol/streaming edge cases, and an honest boundary between *Hard Guarantees* vs *Best-Effort / Reactive Non-Guarantees*.
   - `Out of Scope` — logged in `.cto-memory/reports/ledger.json` (`BACKLOG`, `Next / Later`).
   - Create the feature Epic (`E-*`) and Parent Stories in `.cto-memory/reports/ledger.json` (`status: "TODO"`).

## Definition of Done
- `intake-brief.json` includes full `locales.<preferredLocale>` translations (`contextBrief`, `featuresDraft`, `grayAreas`, `questions`, `explicitAssumptions`) whenever `projectProfile.preferredLocale` is non-English (e.g. `"ru"`), so the auto-generated Bootstrap HITL questionnaire (`hitl-<CHALLENGE_ID>.html`) renders 100% localized in both EN and the stakeholder's language.
- `type: "intake"` ticket `DONE` with `.cto-memory/reports/intake-qa.md` recording all questions, `product-owner` / user answers, and `product-manager -> product-owner -> product-manager` handoff.
- Complex brief decomposed into discrete features with per-feature FR, NFR, and User Journeys (`UC-*`).
- For Web UI screens: interactive HTML mockup(s) saved in `.cto-memory/reports/mockups/*.html`, UI Design Contract frozen in `.cto-memory/shared/contracts.md`, and `gates[G-2].hitlApprovedAt` recorded after user/PO approval.
- `docs/SPEC.md` saved with `FR-*`, `NFR`, `UC-*`, `UI / Screen Specification` (when Web UI), and `AC-*` (`Given / When / Then`).
- Feature Epic/Stories and deferred items recorded in `.cto-memory/reports/ledger.json`.
