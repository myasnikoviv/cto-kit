# Engineering Ledger (Findings, Risks & Decisions)

> Живой журнал всех находок в ходе аудита и реализации. Каждая находка классифицируется по горизонту:
> - **Now** — закрывается в текущем скоупе (переносится в `TICKETS.md`)
> - **Next** — ближайший спринт / pre-production
> - **Later** — масштабирование / high-load / compliance

| ID | Area | Finding / Risk | Impact | Horizon | Ticket / Action |
|---|---|---|---|---|---|
| L-01 | Architecture | _Пример: границы модулей описаны в доках, но не проверяются CI_ | High | Now | T-01 (ATL test) |
| L-02 | Security | _Пример: нет auth / multi-tenancy для prod_ | High | Next | Documented in Target Arch |

## Architectural Decision Log (ADR-lite)

- **ADR-01:** `<Решение>` — *Контекст:* `<почему>` — *Компромисс:* `<что отложили и как мигрировать>`.
