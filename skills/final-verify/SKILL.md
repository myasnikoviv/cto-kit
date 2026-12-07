---
name: final-verify
description: Final Milestone Gate (G-4): verify spec compliance, out-of-the-box live E2E, Security Red-Team PASS, Cross-Model Review, doc-vs-code truth, clean git, and deterministic check-gate.mjs G-4 before Bar-Raiser (G-5).
---

# Final Compliance & Verification Gate Skill (`G-4`)

## Goal
Run a deterministic, zero-excuse acceptance gate (`G-4`) before invoking the Zero-Context Bar-Raiser (`G-5`).

## Verification Protocol (Mandatory Gate Checklist)
1. **Out-of-the-Box DX & Deployment Reality:**
   - Verify the startup command documented in `README.md` boots cleanly with zero manual workarounds and zero port collisions.
   - Verify documented deployment/preview modes degrade gracefully (never silent unsafe fallback or unhandled network crash).
2. **Live E2E, Honest Multi-Tier Evidence & Visual Acceptance (`verifier`, `type: "e2e"`):**
   - Execute every `UC-*` at or above its `plannedVerificationMode` locked in `.cto-memory/reports/verification-plan.json` (at `G-2`).
   - Record `.cto-memory/reports/e2e-evidence.json` (separating `uiVisual` with per-UC screenshot, `systemE2e` with `actualMode`, and `unitMocked`) alongside `.cto-memory/reports/e2e-report.md` and `.cto-memory/reports/screenshots/*.png`.
   - **No Silent Downgrade:** If a missing external token/credential or sandbox prevents executing any `UC-*` at its planned mode, **STOP** and run `node .cto-kit/scripts/cto-flow.mjs request-hitl G-4 --kind verification-waiver --context-brief "<blocker & options>" --summary "<summary>"` so the user chooses between providing credentials, using a deterministic fixture-replay / local contract-stub, or signing an explicit waiver. `check-gate.mjs G-4` blocks any unwaived downgrade to mocked unit tests.
3. **Security & Red-Team Acceptance (`security-tester`, `type: "security"`, `Model: "pro"`):**
   - Orchestrator saves report to `.cto-memory/reports/security-report.md` and confirms `verdict: "PASS"`, `blockers: 0`, `majors: 0`.
4. **Independent Review (`reviewer`, `type: "review"`, `Model: "pro"`):**
   - Orchestrator saves report to `.cto-memory/reports/review-report.md` and confirms `blockers: 0`, `majors: 0` on the full branch diff.
5. **Full Test, ATL, Type-Check & Build + Clean Git:**
   - Run full test suite, ATL tests, strict type-check across all code roots, and production build; verify exit code `0`.
   - Confirm clean atomic commits (`git status --porcelain` empty), zero unauthorized runtime dependencies, and `docs/` contains no local dashboards/ledgers.
6. **Milestone Retrospective (`type: "retrospective"`):**
   - Aggregate `executionLog` entries into `.cto-memory/reports/retrospective.md` and record systemic improvements.
7. **Deterministic Gate Execution (Non-Negotiable):**
   - Run `node .cto-kit/scripts/sync-ledger.mjs` and `node .cto-kit/scripts/check-gate.mjs G-4` (confirm **exit code `0`**), mark `G-4` `PASSED`, and re-run `node .cto-kit/scripts/sync-ledger.mjs`.

## Next Step (Mandatory for Track B)
Immediately invoke `skills/bar-raiser-review/SKILL.md` (`G-5`, `Model: "pro"`, zero context).
