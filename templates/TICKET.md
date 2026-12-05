# Ticket Template

```markdown
### <T-XXX>: <Imperative Title> `[<1|2> pt]`
- **Type:** `audit | intake | epic | story | task | bug | review | security | e2e | retrospective | self-healing | bar-raiser`
- **Gate:** `G-1 | G-2 | G-3 | G-4 | G-5`
- **Status:** `BACKLOG | TODO | IN_PROGRESS | IN_REVIEW | DONE`
- **Hierarchy:** `Sprint: <S-X>` · `Epic: <E-X>` · `Parent: <T-YYY | null>`
- **Model Tier:** `top-reasoning` | `fast-coding` | `light-fast` | `cross-model-review`
- **Verdict (for security/bar-raiser tickets):** `PASS | APPROVE | CONDITIONAL | REJECT | BLOCK` (`blockers: 0, majors: 0`)
- **Stream & Parallel Batch:** `<Stream A>` · `parallelGroup: <batch-1 | null>` (disjoint `ownedFiles` enforced by `check-gate.mjs G-3` & `sync-ledger.mjs`)
- **Blast Radius:** `<occurrences / file count>`
- **Owned Files:** `<disjoint list of files/dirs>`
- **Spec Traceability:** `FR: [<FR-1>]` · `Use Cases: [<UC-1>]` · `Mockup: <.cto-memory/reports/mockups/<screen>.html | N/A>`
- **Description:** `<what and why>`
- **Scope:** `<explicitly included>`
- **Out of Scope:** `<explicitly excluded>`
- **Acceptance Criteria:**
  - [ ] `<observable behavior or invariant>`
  - [ ] Test fails when key logic is reverted
- **Mandatory Quality Gates (Inherited by Every Ticket):**
  - [ ] Target repo invariants respected (`CLAUDE.md` / `conventions.md`, e.g., behavior proven by tests, dependency policy, perf invariants)
  - [ ] OOP / SOLID / DRY (`references/engineering/solid-oop-dry.md`) verified — no new God-files, cycles, or duplicated blocks
  - [ ] ATL boundary, security & AI-separation checks pass without adding new `LEGACY_ALLOWLIST` entries
  - [ ] Strict type-check / linter / build pass
- **Verification Commands:** `<exact CLI commands>`
- **Expected Artifacts:** `<files/docs/tests that MUST be produced>`
- **Produced Artifacts (`artifacts[]`):** `<verified existing files on disk before DONE>`
- **Execution Log (Filled on Completion):**
  - `durationMin`: `<minutes>` · `attempts`: `<1-3>`
  - `issuesHit`: `<what broke or slowed execution>`
  - `resolutions`: `<how it was fixed>`
  - `systemicFix`: `<optional agent/skill/ATL improvement for Milestone Self-Healing>`
- **Role Handoff Chain:** `Orchestrator -> Builder -> Verifier -> Independent Reviewer -> Orchestrator`
```
