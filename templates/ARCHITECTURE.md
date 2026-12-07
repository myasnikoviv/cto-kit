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

## 5. Entry Points, Trust Boundaries & Weak Spots
| Entry Point | Protocol / Surface | Trust Boundary | Concrete Weak Spot | Mitigation (Now) |
|---|---|---|---|---|
| `<Client / API Route>` | `<HTTP / WS / Storage>` | `<Browser -> Server>` | `<CORS / XSS / Auth>` | `<strict allowlist / sanitizer>` |

## 6. SPOFs, Bottlenecks & Scale-Up Seams (Evolution Path)
| Component (Now) | Known SPOF / Bottleneck | Blast Radius | Port / Seam | Target Scale-Up | Migration Trigger |
|---|---|---|---|---|---|
| `<Local Store / Service>` | `<Single-process / lock>` | `<Local sessions>` | `<StorePort>` | `<Managed DB / K8s / Edge>` | `<Multi-device / >N RPS>` |

## 7. Architecture Evolution Diagrams (`As-Is → Proposed Sprint → Target Scale-Up`)
- Include Mermaid v11 `flowchart LR` views for **As-Is**, **Proposed Sprint**, and **Target Scale-Up** (strictly quoting node/edge labels containing parens/brackets).

## 8. Architecture Decision Records (ADR Index)
| ADR | Title | Status | Approval Ref | File |
|---|---|---|---|---|
| `ADR-001` | `<Decision title>` | `Accepted` | `<HITL challengeId>` | `docs/adr/ADR-001-<slug>.md` |
- **Deferred Production Blockers:** `<tracked in .cto-memory/reports/ledger.json>`
