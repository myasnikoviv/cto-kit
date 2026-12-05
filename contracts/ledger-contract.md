# Ledger & Ticket Lifecycle Contract

This contract is the **single source of truth** for task tracking, audit findings, and handoffs across all `cto-kit` skills. Skills reference this contract rather than duplicating workflow rules.

## 1. Storage Format (`.cto-memory/reports/ledger.json` + `.cto-memory/reports/ledger-data.js`)

To keep the target repository's `docs/` directory 100% pure (containing ONLY concise `docs/SPEC.md` and `docs/ARCHITECTURE.md` for PRs), all local governance dashboards and ledgers live under **`.cto-memory/reports/`** (automatically excluded from git via `.git/info/exclude`):
- `.cto-memory/reports/ledger.json` (machine-readable source of truth)
- `.cto-memory/reports/ledger-data.js` (`window.__LEDGER_DATA__ = <json>;` for zero-click `file://` reload)
- `.cto-memory/reports/ledger-viewer.html` (copied from `templates/ledger-viewer.html`)

```json
{
  "version": "1.1",
  "project": "<repo-name>",
  "projectProfile": {
    "track": "B",
    "timebox": "open",
    "baseBranch": "main",
    "ignoreTsRoots": [],
    "hasWebUi": true,
    "uiScreensChanged": true,
    "hasAiPipeline": true,
    "atlPaths": ["src/architecture.test.ts"]
  },
  "updatedAt": "2026-12-03T20:00:00Z",
  "sprints": [
    { "id": "S-1", "name": "Brownfield Audit & Feature Delivery", "goal": "...", "status": "ACTIVE" }
  ],
  "epics": [
    { "id": "E-1", "title": "Engineering Audit & Guardrails", "sprintId": "S-1", "status": "IN_PROGRESS" }
  ],
  "tickets": [
    {
      "id": "T-001",
      "title": "Repository Audit & ATL Baseline",
      "type": "audit",
      "status": "IN_PROGRESS",
      "points": 1,
      "epicId": "E-1",
      "sprintId": "S-1",
      "gateId": "G-1",
      "parentId": null,
      "verdict": null,
      "blockers": 0,
      "majors": 0,
      "modelTier": "fast-coding",
      "stream": "Orchestrator",
      "parallelGroup": "batch-1",
      "description": "...",
      "frIds": ["FR-1"],
      "ucIds": ["UC-1"],
      "mockupPath": ".cto-memory/reports/mockups/dashboard.html",
      "ownedFiles": ["src/architecture.test.ts"],
      "scope": ["..."],
      "outOfScope": ["..."],
      "acceptanceCriteria": ["..."],
      "mandatoryGates": [
        "Target repo invariants respected",
        "OOP / SOLID / DRY & ATL boundary/security checks pass (no new LEGACY_ALLOWLIST)",
        "Behavioral tests fail when core logic is reverted"
      ],
      "verificationCommands": ["npm test", "npm run build"],
      "expectedArtifacts": ["src/architecture.test.ts"],
      "artifacts": ["src/architecture.test.ts"],
      "executionLog": {
        "durationMin": 4,
        "attempts": 1,
        "issuesHit": [],
        "resolutions": [],
        "systemicFix": null
      },
      "handoffs": [
        { "from": "orchestrator", "to": "builder", "at": "2026-12-03T20:01:00Z", "status": "ASSIGNED", "evidence": "Owned Files frozen" },
        { "from": "builder", "to": "verifier", "at": "2026-12-03T20:05:00Z", "status": "READY", "evidence": "npm test green" },
        { "from": "verifier", "to": "reviewer", "at": "2026-12-03T20:07:00Z", "status": "VERIFIED", "evidence": "Live E2E + screenshot" },
        { "from": "reviewer", "to": "orchestrator", "at": "2026-12-03T20:09:00Z", "status": "APPROVED", "evidence": "0 Blockers/Majors" }
      ],
      "findingIds": ["L-01", "L-02"]
    }
  ],
  "gates": [
    {
      "id": "G-1",
      "name": "Stage 0 Audit & ATL Gate",
      "milestone": "Onboarding",
      "status": "PASSED",
      "baselineSha": "<git-sha-of-G-1-ATL-commit>",
      "hitlApprovedAt": "2026-12-03T20:10:00Z",
      "checkedAt": "2026-12-03T20:10:00Z",
      "ticketIds": ["T-001"],
      "selfHealingTicketId": null,
      "evidence": "9/9 ATL tests, baseline build & tests green"
    }
  ],
  "rulesMatrix": [
    {
      "id": "R-01",
      "rule": "UI layer never imports low-level transport/DB modules directly",
      "source": "docs/conventions.md",
      "enforcedInCi": true,
      "occurrences": 0,
      "status": "PASS",
      "ticketId": "T-001"
    }
  ],
  "findings": [
    {
      "id": "L-01",
      "area": "Architecture",
      "finding": "Domain logic is coupled directly inside transport/handler module",
      "location": "src/service/handler.ts",
      "occurrences": "2 handlers",
      "impact": "High",
      "horizon": "Next",
      "status": "GAP",
      "ticketId": "T-003"
    }
  ]
}
```

## 2. Ticket Hierarchy & Types
- **Hierarchy:** `Sprint` → `Epic` (`E-*`) → `Parent Ticket` (`T-*`, `parentId: null`) → `Child Tickets` (`T-*`, `parentId: "T-001"`).
- **Allowed `type`:** `"audit" | "intake" | "epic" | "story" | "task" | "bug" | "review" | "security" | "e2e" | "retrospective" | "self-healing" | "bar-raiser"`.
- **Allowed `status`:** `"BACKLOG" | "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE"`.
- **Atomic Rule (All Stages):** Every executable ticket carrying a `gateId` (`"G-1" | "G-2" | "G-3" | "G-4" | "G-5"`) MUST be **`1–2 pts`**. Parent container `epic` / `story` items (`3–8 pts`) MUST omit `gateId` and be split into `1–2 pt` child tickets (`parentId`).
- **Deterministic Gate Enforcement:** Every active gate is verified by `node .cto-kit/scripts/check-gate.mjs <GATE_ID>` (pass `--track A` for Track A, which skips `G-2` and `G-5`). Always run `node .cto-kit/scripts/sync-ledger.mjs` after updating `ledger.json`.

## 3. Canonical Workflow & Handoffs (Enforced for Every Stage)
1. **Onboarding / Start (`repo-audit` — `G-1`):**
   - Initialize `.cto-memory/reports/ledger.json` with explicit `projectProfile` (`track`, `timebox`, `hasWebUi`, `hasAiPipeline`, `atlPaths`).
   - Record all `rulesMatrix` and `findings`, link artifacts, move `G-1` tickets to `DONE`, and spawn **child remediation tickets** (`parentId: <auditTicketId>`, `gateId: "G-3"` if `Now` or `gateId: null` if `BACKLOG`).
2. **Execution (`ticket-flow` — `G-3`):**
   - For strictly typed repos, run a **Batch-0 contract ticket** first to create & type-check shared types/ports before parallel builders fan out.
   - Move active ticket `TODO` → `IN_PROGRESS`; when tests pass, Orchestrator/PM records `artifacts`, `executionLog`, `handoffs[]` and runs `sync-ledger.mjs`.
3. **Review & Self-Healing (`G-4`):**
   - Any `Blocker` / `Major` finding becomes a `type: "self-healing"` child ticket (`gateId: "G-4"`, `status: "TODO"`); `Minor` → `BACKLOG` (`gateId: null`). `check-gate.mjs G-4` blocks until zero open `self-healing` tickets remain.
   - **Artifact, Handoff & Verification Gate:** move a ticket to `DONE` **only** after verifying:
     1. Every file in `expectedArtifacts` exists on disk (recorded in `artifacts`),
     2. `executionLog` is populated (`durationMin`, `attempts`, `issuesHit`, `resolutions`),
     3. `handoffs[]` records every actual role transition (`from`, `to`, `at`, `status`, `evidence`),
     4. All `verificationCommands` pass and all `Now` child tickets within the same `gateId` are `DONE`.
4. **Milestone Acceptance & Bar-Raiser (`G-4` → `G-5`):**
   - **Track B** sprints close with `Live E2E`, `Security Red-Team` (`PASS`), `Cross-Model Review` (`0 Blocker/Major`), `Milestone Retrospective` (`G-4`), and **Zero-Context Bar-Raiser (`G-5`, `Model: "pro"`)**.
   - **Track A** scoped bugfixes/refactors close at `G-4` (`Cross-Model Review`, `Retrospective`, clean git) with `G-2` and `G-5` marked `SKIPPED`.
