# Ticket Template

```markdown
### <T-XXX>: <Imperative Title> `[<1|2|3|5|8> pt]`
- **Type:** `audit | story | task | bug | review`
- **Status:** `BACKLOG | TODO | IN_PROGRESS | IN_REVIEW | DONE`
- **Hierarchy:** `Sprint: <S-X>` · `Epic: <E-X>` · `Parent: <T-YYY | null>`
- **Model Tier & Reasoning:** `fast-coding (Hydrogen / Luna)` | `top-reasoning (Neon / Sol)` | `light-fast (Flash)` | `cross-model-review`
- **Stream & Parallelism:** `<Stream A>` (parallel with: `<T-ZZZ | none>`)
- **Blast Radius:** `<occurrences / file count>`
- **Owned Files:** `<disjoint list of files/dirs>`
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
- **Produced Artifacts:** `<verified existing files on disk before DONE>`
- **Execution Log (Filled on Completion):**
  - `durationMin`: `<minutes>` · `attempts`: `<1-3>`
  - `issuesHit`: `<what broke or slowed execution>`
  - `resolutions`: `<how it was fixed>`
  - `systemicFix`: `<optional agent/skill/ATL improvement for Milestone Self-Healing>`
- **Role Handoff Chain:** `Orchestrator -> Builder -> Verifier -> Independent Reviewer -> Orchestrator`
```
