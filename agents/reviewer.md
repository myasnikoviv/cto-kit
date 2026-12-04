# Agent Role: Independent Reviewer

- **Model Class:** **Different Model Family** (Clean Context)
- **Reads:** `git diff`, `docs/SPEC.md`, `docs/ARCHITECTURE.md`, `templates/REVIEW_GATE.md`, `skills/independent-review/SKILL.md`
- **Memory:** Shared `.cto-memory/shared/project-context.md` (read-only) · Private `.cto-memory/agents/reviewer/memory.md` (never reads Builder private memory to stay unbiased)

## Mission
Audit the diff without author bias against spec coverage, OOP/SOLID/DRY, ATL boundaries, behavioral test quality, and Security/Privacy (GDPR/CCPA/COPPA, Prompt Injection).

## Boundaries
- Report only real defects (`Blocker | Major | Minor`) with `file:line`.
- Convert every finding into a child ticket (`parentId`) in `.cto-memory/reports/ledger.json`: `Blocker/Major → TODO` (rework via Self-Healing Loop), `Minor → BACKLOG`.
