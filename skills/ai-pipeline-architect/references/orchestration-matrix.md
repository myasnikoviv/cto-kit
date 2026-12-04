# Orchestration Selection Matrix

Core CTO principle: **domain logic (rules, prompts, classifiers) never depends on the orchestrator**. Orchestration sits behind a thin port so it can be swapped as scale, platform, and SLA evolve. Pick the **archetype** first, then select a concrete implementation aligned with the repository's existing infrastructure (or research current ecosystem options).

| Workload / Requirements | Orchestration Archetype | Why | Trigger to Upgrade |
|---|---|---|---|
| **POC / 2h live-coding / low RPS**, short steps (< 10s), no distributed sagas | **In-Process Runner + Idempotent Store** (local DB + retry/timeout) | Zero extra infra, instant local run, 100% deterministic unit tests | Processes must survive restarts, long pauses, or horizontal worker scaling |
| **Background jobs / traffic buffering** (async analysis, webhooks, alerts) | **Managed Message Queue + Worker** (platform-native queue or broker) | Decouples hot path from UI/voice latency, DLQ, simple retries | Multi-step sagas, compensations, or multi-hour human-in-the-loop waits |
| **Complex stateful AI graphs** (cycles, branching, tool-calling, HITL) | **Explicit State Machine / Agent Graph + Checkpoint Store** | Transparent state transitions and checkpointing without opaque magic | Mission-critical durability, strict replay, high-concurrency workflows |
| **Mission-critical durable workflows** (billing, multi-step AI pipelines, strict SLAs) | **Durable Execution / Serverless Workflow Engine** (native to target cloud/edge or self-hosted durable runtime) | Crash-proof execution, deterministic replay, versioning, built-in timers/retries | — (production tier for high-reliability orchestration) |

## Port Pattern
- **POC:** in-process async runner with `AbortSignal.timeout`, bounded retries, and `idempotencyKey` checked in the local store.
- **Prod:** durable workflow or queue adapter matched to the target platform, keyed by `idempotencyKey` — zero changes to domain code.
