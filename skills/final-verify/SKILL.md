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
2. **Live E2E Acceptance (`verifier`, `type: "e2e"`):**
   - For Web UI repos (`hasWebUi: true`): real browser walkthrough with zero console/network errors and verified screenshots attached to `artifacts[]`.
   - For Non-UI repos: real HTTP/CLI end-to-end smoke run attached to `artifacts[]`.
3. **Security & Red-Team Acceptance (`security-tester`, `type: "security"`, `Model: "pro"`):**
   - Confirm `verdict: "PASS"` (`0 Blockers, 0 Majors`).
4. **Cross-Model Independent Review (`reviewer`, `type: "review"`, `Model: "pro"`):**
   - Confirm `0 Blockers, 0 Majors` on the full branch diff.
5. **Full Test, ATL, Type-Check & Build + Clean Git:**
   - Run full test suite, ATL tests, strict type-check across all code roots, and production build; verify exit code `0`.
   - Confirm clean atomic commits (`git status --porcelain` empty), zero unauthorized runtime dependencies, and `docs/` contains ONLY concise, fact-checked `docs/SPEC.md` and `docs/ARCHITECTURE.md`.
6. **Milestone Retrospective (`type: "retrospective"`):**
   - Aggregate `executionLog` entries across completed tickets and record systemic improvements.
7. **Deterministic Gate Execution (Non-Negotiable):**
   - Run `node .cto-kit/scripts/check-gate.mjs G-4` and confirm **exit code `0`** before marking `G-4` `PASSED` in `.cto-memory/reports/ledger.json`.

## Next Step (Mandatory for Track B)
Immediately invoke `skills/bar-raiser-review/SKILL.md` (`G-5`, `Model: "pro"`, zero context).
