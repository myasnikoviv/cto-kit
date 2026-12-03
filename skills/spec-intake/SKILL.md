---
name: spec-intake
description: Translate a product brief into a deterministic docs/SPEC.md (FR, NFR, Security, Acceptance Criteria, Out-of-Scope) via a short structured questionnaire.
---

# Spec Intake Skill

## Goal
Eliminate hidden assumptions and rework: quickly convert a product prompt into a deterministic specification with testable acceptance criteria.

## Input
Product brief / interviewer prompt + context from `docs/LEDGER.md`.

## Step-by-Step Protocol
1. **Do not write implementation code before locking the spec.**
2. **Ask a concise questionnaire (5–7 questions max)** covering:
   - **Roles & Happy Path:** who are the users and what is the core E2E demo flow?
   - **Data & Persistence:** what is persisted, retention rules, and is full reset/deletion required (PII)?
   - **AI / Policy / Fail-Mode:** if moderation or LLM calls exist, what happens on timeout/error (`fail-open` vs `fail-closed`), sync vs async?
   - **Security & Access:** is auth required in this timebox or explicitly deferred to `Next`?
   - **Timebox & Scope:** what is strictly `Now` vs `Out of Scope`?
   *Provide a sensible default `(Recommended)` for each question to speed up alignment.*
3. **Write `docs/SPEC.md`** using `templates/SPEC.md`:
   - `FR-1..FR-n` — concrete observable behavior.
   - `NFR` — repo constraints (dependencies, rendering invariants, latency, security, observability).
   - `AC-1..AC-n` — each criterion tied to a specific test or verification command.
   - `Out of Scope` — logged in `docs/LEDGER.md` as `Next / Later`.

## Definition of Done
- All critical ambiguities resolved.
- `docs/SPEC.md` saved and agreed.
- Deferred items and risks logged in `docs/LEDGER.md`.
