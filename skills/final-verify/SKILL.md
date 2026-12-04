---
name: final-verify
description: Final Milestone Gate (G-4): verify 100% stakeholder spec compliance, target repo invariants, zero unauthorized deps, ATL, tests, and build before CTO summary.
---

# Final Compliance & Verification Gate Skill

## Goal
Run a deterministic final check at the end of an Epic/Sprint before demo or PR to guarantee nothing drifted from the stakeholder brief, target repository rules, or `cto-kit` engineering standards.

## Verification Protocol (Mandatory 5-Point Gate)
1. **Stakeholder & `SPEC.md` Coverage:** verify every `FR` and `Given / When / Then` `AC` has concrete code + passing behavioral tests.
2. **Target Repo Invariants (`CLAUDE.md` / `conventions.md`):**
   - Check dependency manifest (`package.json` / `pyproject.toml` / `pubspec.yaml`) — confirm **zero unauthorized runtime dependencies** were added.
   - Confirm all documented architectural and performance invariants (e.g., layer boundaries, render counts) are verified by automated tests.
3. **Full Test, ATL & Build Execution:** run full test suite, ATL tests, strict type-check, and production build; verify exit code `0`.
4. **Ledger & Artifact Integrity:** verify every `DONE` ticket in `docs/ledger.json` has all `expectedArtifacts` present on disk and populated `executionLog`.
5. **Milestone Self-Healing Check:** aggregate `executionLog` entries from the Sprint into a `retrospective` ticket if any systemic issues occurred, then mark Gate `G-4` as `PASSED` in `docs/ledger.json`.

## Self-Healing on Failure
If any check fails, fix it via `contracts/agent-self-healing.md` (max 3 attempts) and re-run the entire 5-point gate before passing `G-4`.
