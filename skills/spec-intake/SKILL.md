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
1. **No implementation code, `docs/SPEC.md`, or UI mockups before the `product-owner` / user answers the Intake Q&A.**
   - Open an atomic `1 pt` `type: "intake"` ticket in `.cto-memory/reports/ledger.json` (`gateId: "G-2"`, `expectedArtifacts: [".cto-memory/reports/intake-qa.md"]`).
2. **Multi-Feature Decomposition & Protocol Scouting (Mandatory for Complex Briefs):**
   - Break the brief into discrete features (`F-1`, `F-2`, `F-3`, ...) and classify each as **`backend/infra`** (e.g., API server, storage, worker) or **`user-facing UI`** (e.g., dashboard, settings screen, interactive flow).
   - Run intake **per feature** so user-facing screens and cross-screen journeys are never buried inside backend tickets.
   - **Codebase Protocol Scouting → Gray Areas:** Before drafting questions, inspect the target repo's actual runtime lifecycle and protocol boundaries (streaming/chunked delivery, order-of-arrival between media/actions and policy checks, async races, caching, auth, storage limits) and surface the concrete **Gray Areas**, **Edge Cases**, and **Anti-Goals** (what MUST NOT degrade, e.g., latency or reliability).
3. **Pre-Intake Context Brief & Interactive Clarifying Questionnaire (`product-owner` Handoff, Max 5–7 Targeted Questions):**
   - **Mandatory Pre-Intake Context Brief (BEFORE asking Q1):** Never open with context-free questions. First present a concise **Pre-Intake Context Brief** (recorded in both `.cto-memory/reports/intake-qa.md` under `## Pre-Intake Context Brief` and `.cto-memory/reports/journal.json` via `cto-flow.mjs record-step`) summarizing: (a) what was audited in the target repository (architecture, CI, UI tokens, constraints), (b) which specific gaps or protocol/streaming realities were uncovered, and (c) *why* the upcoming questions are being asked and how each option affects trade-offs.
   - **Never** dump a giant unstructured wall of text, pre-fill unconfirmed answers from memory, or send **context-free questions**: every question (in `ask_question` or ticket comment) MUST briefly state *why* it is being asked and what repo constraints/trade-offs drive the options.
   - **Interactive Sessions:** use the host's structured multiple-choice question UI (`ask_question` tool — one clear topic/question group at a time with `(Recommended)` options) so the user can select answers directly.
   - **Async / Production Issue Trackers:** post the structured questions as a comment on the `type: "intake"` ticket and reassign the ticket to `product-owner` (`status: "IN_REVIEW"`).
   - Cover unresolved items across:
     - **Feature Scope & Roles:** who are the actors for each feature and what is strictly `Now` vs `Out of Scope`?
     - **User Journeys & Use Cases (`UC-1..UC-n`):** end-to-end actor flows (including cross-page interactions, e.g., *configure rule on Screen A -> return to Screen B -> trigger rule -> observe block & alert on Screen A*).
     - **UI & Screen Specification *(for `user-facing UI` features)*:** routes, layout sections, controls, and UI states (`loading`, `empty`, `error`, `offline`, `degraded`, `confirm-delete`).
     - **Data, Persistence & Privacy:** retention/TTL and full deletion (`Reset / Delete All`) requirements (GDPR/COPPA).
     - **AI / Guardrails / Fail-Mode *(if applicable)*:** sync vs async, timeout budget, `fail-open` vs `fail-closed`.
     - **Edge Cases, Anti-Goals & Honest Guarantees (Limits):** partial/chunked delivery, order-of-arrival races (e.g., if an upstream provider streams output directly, a post-event filter cannot guarantee pre-delivery blocking), degraded/offline recovery, and explicit trade-off between *hard guarantees* vs *best-effort reactive enforcement*.
     - **Security, Access & NFRs:** auth/role isolation, latency budgets, accessibility & theme parity.
   - Save all questions, options, final answers, **Gray Areas**, and an **Explicit Assumptions (`A1..An`)** section (every default/unasked assumption confirmed by the `product-owner` / user) in `.cto-memory/reports/intake-qa.md`, and record `handoffs[]` (`product-manager -> product-owner -> product-manager`, `status: "ANSWERED"`) on the `type: "intake"` ticket **before** Step 4.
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
- `type: "intake"` ticket `DONE` with `.cto-memory/reports/intake-qa.md` recording all questions, `product-owner` / user answers, and `product-manager -> product-owner -> product-manager` handoff.
- Complex brief decomposed into discrete features with per-feature FR, NFR, and User Journeys (`UC-*`).
- For Web UI screens: interactive HTML mockup(s) saved in `.cto-memory/reports/mockups/*.html`, UI Design Contract frozen in `.cto-memory/shared/contracts.md`, and `gates[G-2].hitlApprovedAt` recorded after user/PO approval.
- `docs/SPEC.md` saved with `FR-*`, `NFR`, `UC-*`, `UI / Screen Specification` (when Web UI), and `AC-*` (`Given / When / Then`).
- Feature Epic/Stories and deferred items recorded in `.cto-memory/reports/ledger.json`.
