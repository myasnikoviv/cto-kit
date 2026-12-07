# ADR-NNN: <Concise Decision Title>

- **Status:** `Proposed` | `Accepted` | `Superseded`
- **Date:** `YYYY-MM-DD`
- **Deciders:** Human CTO + Systems Architect
- **Approval Reference:** `<HITL challengeId or N/A>`
- **Related Tickets:** `<T-XXX, B-XXX>`

## 1. Context & Repo Grounding
- **Current Repo Facts (`G-1`):** <what already exists in the codebase, runtime constraints, dependency rules>
- **Problem & Drivers:** <why this decision is required now and how it connects to the Target Long-Term Architecture>

## 2. Options Considered & Trade-offs
| Option | Pros | Cons | Operational Cost | Fit with Target Architecture |
|---|---|---|---|---|
| **Option A:** `<name>` | `<pros>` | `<cons>` | `<cost>` | `<fit>` |
| **Option B (Recommended):** `<name>` | `<pros>` | `<cons>` | `<cost>` | `<fit>` |

## 3. Decision & Rationale
- **Chosen Option:** `<Option B>`
- **Why:** <concrete technical rationale grounded in constraints, latency/reliability budgets, and maintainability>

## 4. Consequences, SPOFs & Reversibility
- **Positive Consequences:** <what becomes simpler, safer, or faster>
- **Known SPOFs / Trade-offs Accepted:** <new limit or operational trade-off introduced>
- **Reversibility & Scale-Up Seam:** <exact Port/Interface allowing future swap without rewriting domain logic, plus concrete migration trigger>
