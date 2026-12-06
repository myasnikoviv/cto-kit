# Independent Review Gate

Executed by an independent agent (ideally from a different model family in a clean context) against `git diff`:

## 1. Spec & Scope
- [ ] All `FR`, `UC-*` user journeys, and `AC` in `docs/SPEC.md` (excluding `Out of Scope`) are covered and traced to tickets/tests.
- [ ] No unrequested over-engineering or unauthorized runtime dependencies.

## 2. Architecture, OOP / SOLID / DRY & Repo Conventions
- [ ] All target repository conventions (`CLAUDE.md` / `conventions.md`) are respected.
- [ ] **SRP & Encapsulation:** classes/modules have a single responsibility, internal state is hidden, no God-files (> 350 lines) or deep nesting (> 3 levels).
- [ ] **DIP & OCP:** domain/business logic depends on ports/interfaces, not HTTP/UI/DB drivers; orchestration is separated from domain logic.
- [ ] **DRY:** no duplicated logic blocks (> 5–8 lines) across validation, mapping, parsing, or HTTP handlers.
- [ ] **Strict Contracts, Exhaustiveness & Design Patterns (Anti-Pattern Guard):** zero newly added `any` / `as any` / `@ts-ignore` / untyped boundary payloads (use explicit strict DTOs/models); no magic string literals where `enum` / discriminated unions belong; no sprawling `if / else if` chains over modes/states (use exhaustive `switch` with `never` guard, dispatch maps, or **Factory / Strategy / Adapter** patterns).
- [ ] ATL boundary tests, strict type-check/analyzer (`tsc --noEmit` / `mypy --strict` / `dart analyze --fatal-infos`), and linters pass.
- [ ] **UI & Design-System Compliance *(when Web UI changed)*:** matches approved `.cto-memory/reports/mockups/*.html` & required UI states, reuses audited CSS tokens/stylesheets, and introduces zero forbidden ad-hoc inline `style={{ ... }}` objects.

## 3. Tests & Verification
- [ ] Every behavior change is covered by a behavioral test (not tautological mock assertions).
- [ ] Tests actually fail if the key logic is reverted.
- [ ] Full test suite + type-check + build pass.

## 4. Security, Privacy & Legal Compliance (EU / US / Children's Data)
- [ ] Checked against `references/security/privacy-compliance.md`: no hardcoded secrets, tokens, or raw PII/transcript leaks in logs.
- [ ] Inputs are validated; prompts are built with clear separation between system policy and untrusted user data.
- [ ] External LLM calls have explicit timeouts, `max_tokens`, strict output schemas, and defined fail-modes.
- [ ] All external HTTP/LLM calls enforce `max_tokens` and `client timeout > server outer timeout > sum(inner model timeouts)`; async writes guard against concurrent `DELETE/Reset` (`erasureEpoch`) and stale sessions (`disposed` / `sessionGeneration`); UI health banners reflect the latest probe (non-sticky).
- [ ] Where sensitive user / PII data exists: full deletion (`Reset / Delete All`), role isolation (privileged/admin vs unprivileged/public), and prod gaps (GDPR / CCPA / COPPA as applicable) are logged in `.cto-memory/reports/ledger.json`.

## 5. Output Format
Report **only real defects**: `[Blocker | Major | Minor] <file:line> — <issue> — <fix>`.
