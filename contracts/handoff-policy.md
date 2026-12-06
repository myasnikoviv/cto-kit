# Mandatory Role Handoff Policy (`requiredChain[]`)

Every executable ticket in `.cto-memory/reports/ledger.json` MUST declare `requiredChain: string[]` at ticket creation time. The **Project Manager** (`agents/project-manager.md`) owns assigning `requiredChain` according to the deterministic rules below — an agent may **extend** a chain for higher risk, but may **never shorten** it below the mandatory floor.

## 1. Mandatory Minimum Role Chains

| Ticket Category | Match Rule | Mandatory Minimum `requiredChain` | Optional / Conditional Extensions |
|---|---|---|---|
| **G-1 Audit** | `gateId: "G-1"`, `type: "audit"` | `["auditor", "cto"]` | Add `"architect"` for brownfield structural audits |
| **G-2 Intake Q&A** | `gateId: "G-2"`, `type: "intake"` | `["product-manager", "product-owner", "product-manager"]` | Add `"architect"` when protocol scouting uncovers major technical trade-offs |
| **G-2 Spec / Design / Architecture** | `gateId: "G-2"`, `type` in `["story", "task"]` | `["product-manager", "architect", "product-owner"]` | Add `"independent-reviewer"` (zero-context) before `"product-owner"` for high-risk architecture or security boundaries |
| **G-3 Code Delivery (Full Chain)** | `gateId: "G-3"`, `type` in `["task", "bug", "self-healing"]` | `["project-manager", "builder", "reviewer", "verifier", "project-manager"]` | Add `"architect"` before `"builder"` for port/interface changes; add `"security-tester"` before `"verifier"` for auth/PII/AI trust boundaries |
| **G-4 Verification (`e2e`, `security`, `review`)** | `gateId: "G-4"`, `type` in `["e2e", "security", "review"]` | `["<specialist>", "project-manager", "cto"]` (`verifier` / `security-tester` / `reviewer`) | — |
| **G-4 Retrospective** | `gateId: "G-4"`, `type: "retrospective"` | `["project-manager", "cto"]` | — |
| **G-5 Bar-Raiser** | `gateId: "G-5"`, `type: "bar-raiser"` | `["bar-raiser", "cto"]` | Zero-context independent audit mandatory |

## 2. Deterministic Enforcement Rules

1. **Assigned at Creation (`sync-ledger.mjs`):**
   - Every non-`BACKLOG` executable ticket MUST declare `requiredChain` (`Array<string>`, length >= 2).
   - `sync-ledger.mjs` rejects any ticket whose `requiredChain` omits mandatory roles for its `(gateId, type)` — e.g., a `G-3` code ticket cannot omit `builder`, `reviewer`, `verifier`, or `project-manager`.
2. **Verified at Execution (`cto-flow.mjs handoff` & `check-gate.mjs`):**
   - Each consecutive pair `(requiredChain[i] -> requiredChain[i+1])` MUST be recorded in `ticket.handoffs[]` with a non-empty `status`, `evidence`, and ISO timestamp `at` before the ticket can close (`DONE`) and pass its gate.
   - Use the canonical command:
     ```bash
     node .cto-kit/scripts/cto-flow.mjs handoff <TICKET_ID> --from <roleA> --to <roleB> --status DONE --evidence "<artifact or verification proof>"
     ```
