# Ticket Template

```markdown
### <T-XXX>: <Imperative Title> `[<1|2|3|5|8> pt]`
- **Type:** `audit | story | task | bug | review`
- **Status:** `BACKLOG | TODO | IN_PROGRESS | IN_REVIEW | DONE`
- **Hierarchy:** `Sprint: <S-X>` · `Epic: <E-X>` · `Parent: <T-YYY | null>`
- **Stream & Parallelism:** `<Stream A>` (parallel with: `<T-ZZZ | none>`)
- **Blast Radius:** `<occurrences / file count>`
- **Owned Files:** `<disjoint list of files/dirs>`
- **Description:** `<what and why>`
- **Scope:** `<explicitly included>`
- **Out of Scope:** `<explicitly excluded>`
- **Acceptance Criteria:**
  - [ ] `<observable behavior or invariant>`
  - [ ] Test fails when key logic is reverted
- **Verification Commands:** `<exact CLI commands>`
- **Expected Artifacts:** `<files/docs/tests that MUST be produced>`
- **Produced Artifacts:** `<verified existing files on disk before DONE>`
- **Handoff:** `<from -> to + context>`
```
