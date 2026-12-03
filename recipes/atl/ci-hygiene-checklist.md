# Universal CI Hygiene & Security Checklist

Evaluated during `repo-audit` against `.github/workflows/*` (or equivalent CI config) for **any** repository:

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
