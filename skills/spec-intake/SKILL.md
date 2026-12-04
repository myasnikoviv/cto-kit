---
name: spec-intake
description: Distilled Superpowers + OpenSpec intake: clarify FR/NFR/Security, compare 2-3 approaches with trade-offs, and lock docs/SPEC.md with Given/When/Then criteria.
---

# Spec Intake Skill

## Goal
Eliminate hidden assumptions and rework: turn a product prompt into a deterministic `docs/SPEC.md` with `Given / When / Then` acceptance criteria and create the corresponding feature Epic/Story in `.cto-memory/reports/ledger.json` (per `contracts/ledger-contract.md`).

## Input
Product brief / stakeholder request + context from `.cto-memory/reports/ledger.json`.

## Step-by-Step Protocol
1. **No implementation code before the spec is locked.**
2. **Clarifying Questionnaire (5–7 questions max, with `(Recommended)` defaults):**
   - **Roles & Happy Path:** who are the users and what is the core E2E demo flow?
   - **Data, Persistence & Privacy:** what is stored, retention/TTL, is full deletion (`Reset / Delete All`) required (GDPR/COPPA)?
   - **AI / Guardrails / Fail-Mode:** sync vs async, timeout budget, and `fail-open` vs `fail-closed` on LLM/API failure?
   - **Security & Access:** is auth/role isolation in scope now or explicitly deferred to `Next`?
   - **Timebox & Scope:** what is strictly `Now` vs `Out of Scope`?
3. **Propose 2–3 Approaches & Trade-offs (CTO Step):**
   - Present 2–3 architectural options (e.g., *Lean POC with ports* vs *Heavy external infra*), compare latency/deps/timebox risk, and recommend one.
4. **Lock `docs/SPEC.md` (using `templates/SPEC.md`) & Update `.cto-memory/reports/ledger.json`:**
   - `FR-1..FR-n` — concrete observable behavior.
   - `NFR` — repo constraints (dependencies, rendering invariants, latency, security/PII, observability).
   - `AC-1..AC-n` — **`Given / When / Then`** scenarios, each mapped to a behavioral test or CLI command.
   - `Out of Scope` — logged in `.cto-memory/reports/ledger.json` (`BACKLOG`, `Next / Later`).
   - Create the feature Epic (`E-*`) and Parent Story in `.cto-memory/reports/ledger.json` (`status: "TODO"`).

## Definition of Done
- Ambiguities resolved and approach agreed.
- `docs/SPEC.md` saved with `Given / When / Then` criteria.
- Feature Epic/Story and deferred items recorded in `.cto-memory/reports/ledger.json`.
