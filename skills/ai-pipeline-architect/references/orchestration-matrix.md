# Orchestration Selection Matrix

Core CTO principle: **domain logic (rules, prompts, classifiers) never depends on the orchestrator**. Orchestration sits behind a thin port so it can be swapped as scale and SLA evolve.

| Workload / Requirements | Recommended Tool | Why | Trigger to Upgrade |
|---|---|---|---|
| **POC / 2h live-coding / < 10 RPS**, short steps (< 10s), no distributed sagas | **In-process Runner + Idempotent Store** (SQLite/Postgres + retry/timeout) | Zero extra infra, instant local run, 100% deterministic unit tests | Processes must survive restarts, long pauses, or horizontal worker scaling |
| **Background jobs / traffic buffering** (async analysis, webhooks, alerts) | **Message Queue** (BullMQ/Redis, SQS, Cloudflare Queues) | Decouples hot path from voice/UI latency, DLQ, simple retries | Multi-step sagas, compensations, or multi-hour human-in-the-loop waits |
| **Complex stateful AI graphs** (cycles, branching, tool-calling, HITL) | **LangGraph** (or explicit State Machine + Durable storage) | Explicit state graph and checkpointing without opaque chain magic | Mission-critical durability, strict replay, millions of concurrent workflows |
| **Mission-critical durable workflows** (billing, multi-step AI pipelines, SLAs) | **Temporal** (or Cloudflare/Vercel Workflows for serverless) | Crash-proof execution, deterministic replay, workflow versioning, built-in timers/retries | — (production standard for high-reliability orchestration) |

## Port Pattern
- **POC:** in-process async runner with `AbortSignal.timeout`, bounded retries, and `idempotencyKey` checked in DB.
- **Prod:** Temporal adapter starting a workflow with `workflowId = idempotencyKey` — zero changes to domain code.
