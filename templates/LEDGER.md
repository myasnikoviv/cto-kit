# Engineering Ledger (Findings, Risks & Decisions)

> Живой журнал всех находок в ходе аудита и реализации. Каждая находка классифицируется по горизонту:
> - **Now** — закрывается в текущем скоупе (переносится в `TICKETS.md`)
> - **Next** — ближайший спринт / pre-production
> - **Later** — масштабирование / high-load / compliance

## 1. Rule Enforcement Matrix (Docs vs CI)

> Заполняется на этапе `repo-audit`: каждое правило из документации проверяется на наличие реального автоматического гейта в тестах или CI.

| Rule ID | Stated Rule / Invariant | Source (`doc:line`) | Enforced in CI? | Action / ATL Target |
|---|---|---|---|---|
| R-01 | `<правило из документации>` | `<file:line>` | No | Generate ATL test / add CI check |

## 2. Production Readiness Findings & Risks

| ID | Area | Finding / Risk | Impact | Horizon | Ticket / Action |
|---|---|---|---|---|---|
| L-01 | Architecture | `<находка>` | High | Now | T-01 |

## 3. Architectural Decision Log (ADR-lite)

- **ADR-01:** `<Решение>` — *Контекст:* `<почему>` — *Компромисс:* `<что отложили и как мигрировать>`.
