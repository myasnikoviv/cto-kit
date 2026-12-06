# Architecture — <Feature / System Increment>

> **Rule for Brownfield Repos:** If `docs/ARCHITECTURE.md` already exists in the repository, **preserve its existing content** and append a dated ADR / increment section (or write `docs/ARCHITECTURE.<feature>.md` and link it) rather than overwriting existing documentation. Keep new sections concise (`≤ 80 lines`).

## 1. Context & Current-State Integration
- **Repository Stack & Runtime:** `<detected language, framework, persistence, deployment target>`
- **Mode:** `<Brownfield Production Increment | Scoped MVP / Spike>` (from `projectProfile.timebox`)
- **Reuse First:** `<existing DB, queue, auth, logging, and CI primitives reused directly>`

## 2. Module Boundaries & Ports (Hexagonal / Clean Architecture)
```
Transport / UI  ──▶  Application / Domain Services  ──▶  Ports (Interfaces)
                                                               │
                                         ┌─────────────────────┴─────────────────────┐
                                         ▼                                           ▼
                                  Concrete Adapter A                         Concrete Adapter B
```
- **Pure Domain / Core (`<dir>`):** zero imports of HTTP frameworks, DB drivers, or third-party vendor SDKs.
- **Adapters (`<dir>`):** concrete persistence, HTTP, external API, and telemetry implementations.

## 3. Data Flow, Failure Modes & Resilience
| Step / Dependency | Timeout / Retry | Failure Mode (Fail-Closed vs. Fallback) | Idempotency / Consistency |
|---|---|---|---|
| `<External API / DB>` | `<e.g., 5s timeout, 1 retry>` | `<explicit behavior>` | `<idempotencyKey / tx>` |

- **Order-of-Arrival & Enforcement Boundary:** `<state whether checks run pre-delivery (blocking buffer/proxy) or reactively post-event, and list any streaming/chunking races>`

## 4. Security, Privacy & Observability
- **Auth & Access Control:** `<current boundary + production gap if deferred>`
- **PII & Secrets:** `<scrubbing before logs/telemetry/external calls>`
- **Telemetry:** `<structured latency, error, and cost/usage signals>`

## 5. Production Scale-Up Path (If Scoped MVP)
- **Zero-Rewrite Port Swaps:** `<Adapter A -> Managed Service X when trigger Y is reached>`
- **Deferred Production Blockers:** `<tracked in .cto-memory/reports/ledger.json>`
