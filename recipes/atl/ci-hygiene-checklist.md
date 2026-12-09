# Universal Git & CI/CD Governance Checklist

Evaluated during `repo-audit` against `.github/workflows/*`, `CLAUDE.md` / `CONTRIBUTING.md`, and `git log` for **any** repository:

## 1. CI/CD Hygiene & Security Checklist

1. **Test & ATL Gate:** CI runs the full test suite, including ATL boundary and AI-separation tests.
2. **Type-Check Across All Roots:** CI type-checks *all* code roots (`src/`, `worker/`, `server/`, `scripts/`), not only the primary frontend/backend folder.
3. **Linter & Formatting Gate:** CI enforces a deterministic linter/formatter (`eslint`/`biome`, `ruff`, `dart analyze --fatal-infos`).
4. **Supply-Chain Vulnerability Scan:** CI runs `npm audit --audit-level=high` / `pip-audit` / `dart pub` advisory check.
5. **CI Workflow Hardening:**
   - Default `permissions: contents: read` (least privilege).
   - Third-party actions pinned to commit SHAs (not floating `@main` / `@v4` tags where security-sensitive).
   - Install scripts disabled (`npm ci --ignore-scripts`) unless explicitly required.
6. **AI Pipeline CI Gate (if AI/LLM is used):**
   - Domain vs. orchestration separation tested in CI.
   - Unit/eval fixtures for prompt assembly & guardrails run in CI at $0 cost.

## 2. Git & PR Governance Checklist

1. **Protected Default Branch & Branching Model:** never push directly to `main`/`master`; isolate work on dedicated branches (`feat/*`, `fix/*`, `hotfix/*`, `chore/*`) or follow target repo's documented branching rules.
2. **Commit Message Convention (Repo-First):** inspect `CLAUDE.md` / `AGENTS.md` / `CONTRIBUTING.md` and `git log -n 10 --oneline` to capture the exact house style (e.g., Conventional Commits vs. plain imperative subject without type prefixes + rationale body). Target repo rules always win; if undocumented, default to clean imperative subjects with a concise *why* body.
3. **PR & Preview Etiquette:** capture PR requirements (same-PR behavioral tests, preview deployments, fork PR constraints, review checks).
4. **Clean Diffs & Excluded Tooling:** keep local governance/memory files out of PR diffs (`.git/info/exclude`); never commit secrets or local DB files.
5. **Mandatory Backlog Accountability:** if the repository has no CI workflow, or CI omits tests/ATL/all-root type-checking/linter/vulnerability audit, or Git/PR rules are undocumented, `G-1` audit MUST open an explicit `BACKLOG` (or `G-3`) ticket in `.cto-memory/reports/ledger.json` so the Human CTO triages it (`Now` vs `BACKLOG`) at `G-1` HITL #1 and `G-2:tech-design` (`D2`).
