# Engineering Standards: OOP, SOLID & DRY

Mandatory for all new and modified code. Enforced at design time (`ai-pipeline-architect`) and at the final review gate (`independent-review` + `code-quality-checks`).

## 1. OOP & Encapsulation
- **Hide internals, expose behavior:** encapsulate internal state (DB handles, sockets, caches, buffers, timers) behind a narrow public API. Never mutate internal structures from outside.
- **Tell, Don't Ask:** state-based decisions belong inside the owning object/service rather than pulling getters into callers.
- **Explicit Lifecycle:** stateful resources (connections, streams, subscriptions) expose explicit `start()` / `stop()` / `dispose()` methods and clean up deterministically.

## 2. SOLID in Practice
- **S (Single Responsibility):** one module/class = one reason to change. Separate *Transport/HTTP* ≠ *Orchestration* ≠ *Domain Logic* ≠ *Persistence* ≠ *UI Presentation*.
  - Target ceiling: function ≤ 40–50 lines, file ≤ 350 lines (aligned with ATL & review gates), nesting ≤ 3 levels (use early returns).
- **O (Open/Closed):** add new providers, channels, guardrail rules, or strategies by implementing a shared interface or handler table rather than editing `if/else` chains everywhere.
- **L (Liskov Substitution):** every implementation of a port honors the exact same error, timeout, and boundary-value contract (`null` vs throwing).
- **I (Interface Segregation):** prefer narrow role-specific interfaces over one fat `GodService`. Inject only what the consumer needs.
- **D (Dependency Inversion):** domain and business services depend on abstractions (ports), never directly on concrete SDKs (`fetch`, `sqlite`, external LLM SDKs, message brokers, or workflow engines). Inject dependencies via constructor/parameters.

## 3. DRY (Don't Repeat Yourself)
- **Rule of Three (or 2+ for business rules):** extract repeated validation, mapping, retry, or formatting logic into one shared helper, base class, or parameterized table.
- **Single Source of Truth:** schemas, types, and domain constants live in one place and are shared across server, client, and tests.
- **Avoid False DRY:** do not prematurely merge two superficially similar pieces from *different* domains with different reasons to change.
