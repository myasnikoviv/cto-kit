# Engineering Ledger (Findings, Risks & Decisions)

> Living log of all findings during audit and implementation. Every item is classified by horizon:
> - **Now** — resolved in the current scope (converted to `TICKETS.md`)
> - **Next** — next sprint / pre-production
> - **Later** — scale / high-load / compliance

## 1. Rule Enforcement Matrix (Docs vs CI)

> Populated during `repo-audit`: every rule stated in documentation is checked against real automated gates in tests or CI.

| Rule ID | Stated Rule / Invariant | Source (`doc:line`) | Enforced in CI? | Action / ATL Target |
|---|---|---|---|---|
| R-01 | `<rule from docs>` | `<file:line>` | No | Generate ATL test / add CI step |

## 2. Production Readiness Findings & Risks

| ID | Area | Finding / Risk | Impact | Horizon | Ticket / Action |
|---|---|---|---|---|---|
| L-01 | Architecture | `<finding>` | High | Now | T-01 |

## 3. Architectural Decision Log (ADR-lite)

- **ADR-01:** `<Decision>` — *Context:* `<why>` — *Trade-off:* `<what was deferred and migration path>`.
