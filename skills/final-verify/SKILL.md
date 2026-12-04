---
name: final-verify
description: Final Milestone Gate (G-4): verify 100% stakeholder spec compliance, out-of-the-box live E2E + browser screenshots, Security Red-Team PASS, doc-vs-code truth, zero unauthorized deps, and clean git commits before Bar-Raiser (G-5).
---

# Final Compliance & Verification Gate Skill (`G-4`)

## Goal
Run a deterministic, zero-excuse verification gate at the end of an Epic/Sprint before invoking the Zero-Context Bar-Raiser (`G-5`).

## Verification Protocol (Mandatory 7-Point Gate)
1. **Out-of-the-Box DX & Deployment Reality:**
   - Verify the exact startup command in `README.md` (`npm run dev`, etc.) boots cleanly with zero manual workarounds and zero port collisions (e.g. `wrangler dev`).
   - Verify static/preview deployment behavior documented in `docs/deploy.md` degrades gracefully (e.g. browser fallback or clear status banner — never silent failure or raw `"Failed to fetch"`).
2. **Live E2E & Visual Proof (Browser / Playwright):**
   - Confirm `Live E2E & Visual Acceptance` (`verifier`) passed in a real browser with zero console/network errors, using live tokens or a local mock provider, and **screenshots are attached in `docs/ledger.json`**.
3. **Security & AI Red-Team Acceptance (`security-tester`):**
   - Confirm `Security Acceptance Report` verdict is `PASS` (0 Blockers, 0 Majors): CORS `403`, PII scrubbed *before* DB persistence, no raw PII re-injected into prompts, infra fallback separated from Red Flag alerts, and honest `action: "block"` semantics.
4. **Target Repo Invariants & Anti-Cheat (`CLAUDE.md` / `conventions.md`):**
   - Confirm **zero unauthorized runtime dependencies** in manifests.
   - Confirm **all** code roots (including newly created `server/` or `worker/` folders) are type-checked by `tsconfig.json` / build.
   - Confirm zero new code/DTO duplication was smuggled into `LEGACY_ALLOWLIST` and zero ATL-bypass hacks (`"open" + "ai"`) exist.
5. **Full Test, ATL & Build Execution + Clean Git Commits:**
   - Run full test suite, ATL tests, strict type-check, and production build; verify exit code `0`.
   - Confirm work is committed cleanly in atomic commits (no dirty working tree, no `*.db*` untracked files, and `.cto-kit`/`.cto-memory`/local dashboards excluded from PR diffs).
6. **Doc-vs-Code Truth Check:**
   - Cross-check `docs/SPEC.md`, `docs/ARCHITECTURE.md`, and any summary data against actual code (exact API route paths, DB tables, LOC thresholds, and verified tests). Zero exaggerated or stale claims.
7. **Ledger Handoffs, `executionLog` & Retrospective:**
   - Confirm every `DONE` ticket has populated `handoffs[]`, `executionLog`, and verified `artifacts`, aggregate into `retrospective` ticket, and mark Gate `G-4` as `PASSED`.

## Next Step (Mandatory)
Immediately invoke `skills/bar-raiser-review/SKILL.md` (`G-5`, `Model: "pro"`, zero context).
