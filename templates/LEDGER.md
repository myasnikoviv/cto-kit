# Engineering Ledger (Findings, Risks & Decisions)

> Living log of all findings during audit and implementation. Every item is classified by horizon:
> - **Now** — resolved in the current scope (converted to `TICKETS.md`)
> - **Next** — next sprint / pre-production
> - **Later** — scale / high-load / compliance

## 1. Rule Enforcement Matrix (Docs vs CI)

> Populated during `repo-audit`: every rule stated in documentation is checked against real automated gates in tests or CI, including exact occurrence count (blast radius).

| Rule ID | Stated Rule / Invariant | Source (`doc:line`) | Enforced in CI? | Occurrences / Scope | Action / ATL Target |
|---|---|---|---|---|---|
| R-01 | `<rule from docs>` | `<file:line>` | No | `<e.g. 0 violations / 3 files>` | Generate ATL test / add CI step |

## 2. Production Readiness Findings & Risks

| ID | Area | Finding / Risk | Occurrences / Blast Radius | Impact | Horizon | Ticket / Action |
|---|---|---|---|---|---|---|
| L-01 | Architecture | `<finding>` | `<e.g. 2 files (769 LOC)>` | High | Now | T-01 |

## 3. Architectural Decision Log (ADR-lite)

- **ADR-01:** `<Decision>` — *Context:* `<why>` — *Trade-off:* `<what was deferred and migration path>`.
