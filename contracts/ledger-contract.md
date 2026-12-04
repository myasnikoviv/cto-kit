# Ledger & Ticket Lifecycle Contract

This contract is the **single source of truth** for task tracking, audit findings, and handoffs across all `cto-kit` skills. Skills reference this contract rather than duplicating workflow rules.

## 1. Storage Format (`.cto-memory/reports/ledger.json` + `.cto-memory/reports/ledger-data.js`)

To keep the target repository's `docs/` directory 100% pure (containing ONLY concise `docs/SPEC.md` and `docs/ARCHITECTURE.md` for PRs), all local governance dashboards and ledgers live under **`.cto-memory/reports/`** (automatically excluded from git via `.git/info/exclude`):
- `.cto-memory/reports/ledger.json` (machine-readable source of truth)
- `.cto-memory/reports/ledger-data.js` (`window.__LEDGER_DATA__ = <json>;` for zero-click `file://` reload)
- `.cto-memory/reports/ledger-viewer.html` (copied from `templates/ledger-viewer.html`)

```json
{
  "version": "1.0",
  "project": "<repo-name>",
  "updatedAt": "2026-12-03T20:00:00Z",
  "sprints": [
    { "id": "S-1", "name": "Interview / Audit & MVP", "goal": "...", "status": "ACTIVE" }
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
      "modelTier": "fast-coding (Hydrogen / Luna)",
      "stream": "Orchestrator",
      "description": "...",
      "scope": ["..."],
      "outOfScope": ["..."],
      "acceptanceCriteria": ["..."],
      "mandatoryGates": [
        "Target repo invariants (CLAUDE.md / conventions.md) respected",
        "OOP / SOLID / DRY & ATL boundary/security checks pass (no new LEGACY_ALLOWLIST)",
        "Behavioral tests fail when core logic is reverted"
      ],
      "verificationCommands": ["npm test", "npm run build"],
      "expectedArtifacts": ["docs/LEDGER.md", "src/architecture.test.ts"],
      "artifacts": ["docs/LEDGER.md", "src/architecture.test.ts"],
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
      "checkedAt": "2026-12-03T20:10:00Z",
      "ticketIds": ["T-001"],
      "selfHealingTicketId": null,
      "evidence": "9/9 ATL tests, baseline build & tests green"
    }
  ],
  "rulesMatrix": [
    {
      "id": "R-01",
      "rule": "src/scene/* never imports src/lib/pipeline/*",
      "source": "CLAUDE.md:52",
      "enforcedInCi": true,
      "occurrences": 0,
      "status": "PASS",
      "ticketId": "T-001"
    }
  ],
  "findings": [
    {
      "id": "L-01",
      "area": "AI Pipeline",
      "finding": "AI pipeline exists but is coupled/unstructured inside session logic",
      "location": "src/lib/pipeline/agentSession.ts",
      "occurrences": "2 sessions + 1 static prompt",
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
- **Allowed `type`:** `"audit" | "epic" | "story" | "task" | "bug" | "review" | "security" | "e2e" | "retrospective" | "bar-raiser"`.
- **Allowed `status`:** `"BACKLOG" | "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE"`.
- **Atomic Rule (All Stages):** Research, Audit, Spec, Architecture, Build, Acceptance, and Bar-Raiser tickets MUST all be atomic **`1–2 pts`** and carry `gateId` (`"G-1" | "G-2" | "G-3" | "G-4" | "G-5"`). Never collapse an entire stage into one monolithic ticket.
- **Deterministic Gate Enforcement:** Every gate (`G-1`..`G-5`) is verified by running `node .cto-kit/scripts/check-gate.mjs <GATE_ID>` (per `contracts/governance-matrix.md`); exit code `0` is required before advancing.

## 3. Canonical Workflow & Handoffs (Enforced for Every Stage)
1. **Onboarding / Start (`repo-audit`):**
   - If `docs/ledger.json` does not exist, initialize it immediately.
   - Create an **Audit Ticket** (`type: "audit"`, `status: "IN_PROGRESS"`) before running checks.
   - Record all `rulesMatrix` and `findings`, link artifacts, move Audit Ticket to `IN_REVIEW` → `DONE`, and spawn **child remediation tickets** (`parentId: <auditTicketId>`) for gaps.
2. **Execution (`ticket-flow`):**
   - Move active ticket `TODO` → `IN_PROGRESS`.
   - When implementation + behavioral tests pass, attach `artifacts` and `handoff` note, then move to `IN_REVIEW`.
3. **Review (`independent-review`):**
   - Attach the review artifact to the reviewed ticket.
   - Any `Blocker` / `Major` / `Minor` review finding **must** become a **child ticket** (`parentId: <reviewedTicketId>`) in `docs/ledger.json`: `Blocker`/`Major` → `TODO` in current Sprint (`Now`); `Minor` → `BACKLOG` (`Next/Later`).
   - **Artifact, Handoff & Verification Gate:** move a ticket to `DONE` **only** after verifying:
     1. Every file in `expectedArtifacts` exists on disk (recorded in `artifacts`),
     2. `executionLog` is populated (`durationMin`, `attempts`, `issuesHit`, `resolutions`),
     3. `handoffs[]` records every actual role transition (`from`, `to`, `at`, `status`, `evidence`),
     4. All `verificationCommands` pass and all `Now` child tickets are `DONE`.
4. **Milestone Acceptance & Bar-Raiser (`G-4` → `G-5`):**
   - Every sprint MUST close with `Live E2E & Visual Acceptance` (with browser screenshots), `Security & AI Red-Team` (`security-tester`), `Cross-Model Review` (`pro`), `Milestone Retrospective`, and finally **Zero-Context Bar-Raiser (`G-5`, `Model: "pro"`)**.
