# AI Pipeline Ports Catalog (Context-Derived & Vendor-Free)

Design domain logic around **vendor-free capability ports** so a lean POC swaps cleanly into a production architecture derived from the repository's real infrastructure, constraints, and current ecosystem — never from a frozen vendor menu.

## 0. Target Selection Framework (No Hardcoded Presets)

Before naming any concrete production technology, run this 4-step decision lens:

1. **Inventory Existing Stack Gravity:** inspect repo manifests (`wrangler.toml`, `vercel.json`, `Dockerfile`, `terraform/`, `cdk/`, `k8s/`, CI workflows, `package.json` / `pyproject.toml`) to identify the *incumbent platform, runtime, language, and data plane*.
2. **Evaluate Against Workload Constraints:**

| Decision Criterion | Questions to Answer Before Picking a Concrete Component |
|---|---|
| **Ecosystem Cohesion (Default Bias)** | Does the incumbent platform already offer a first-class service that avoids extra IAM, billing, and cross-cloud egress latency? |
| **Latency & Real-Time SLA** | Is this on a synchronous hot path (e.g., voice/streaming `< 300ms`) or an async background path? |
| **Durability & Statefulness** | Do tasks need crash-proof replay, multi-hour waits, or compensating sagas — or just simple queued retries? |
| **Model Strategy & Lock-In** | Does the product require multi-provider model routing/fallbacks, or is single-cloud managed inference preferred? |
| **Compliance & Data Residency** | Are there PII, GDPR/CCPA, COPPA/children, SOC2, or regional residency boundaries restricting where prompts/logs can flow? |
| **Operational Surface** | Can the team operate self-hosted/cluster infrastructure, or should managed/serverless primitives be prioritized? |

3. **Justify Exceptions Explicitly (ADR Rule):** mixing across cloud ecosystems or adding a specialized third-party tool is valid **only** when a concrete constraint above requires it — and every non-native choice must carry a 1-line **Why** in `docs/ARCHITECTURE.md` and `.cto-memory/reports/ledger.json`.
4. **Stay Current:** treat any specific product/library names as time-sensitive; research or verify current capabilities of the target ecosystem rather than assuming yesterday's defaults.

---

## 1. Orchestration & Self-Healing Patterns

- **Workflow vs. Activity Separation:**
  - **Workflow (Orchestrator):** pure deterministic control flow (step ordering, branching, compensating actions). Never calls `fetch`, `Date.now()`, or random directly.
  - **Activity (Side-Effect Unit):** isolated, idempotent step (LLM call, guardrail check, DB write) with its own `RetryPolicy` and `timeoutMs`.
- **Self-Healing & Error Recovery Loop:**
  1. **Transient Retry Policy:** bounded retries (`maxAttempts`, exponential backoff + jitter) with explicit `nonRetryableErrors` (e.g. `400 Bad Request`, `401 Unauthorized`, `BudgetExceeded`).
  2. **Structured-Output Repair Loop:** if an LLM returns malformed JSON or fails schema validation, feed the exact validation error back into a bounded repair attempt (`maxRepairs <= 1–2`) or fall back to a stronger model before failing.
  3. **Model Fallback & Circuit Breaker:** primary fast model → secondary backup model → deterministic safe fallback (`tier: "fallback"`).
  4. **DLQ / Compensation:** unrecoverable jobs land in a Dead-Letter table/queue with `idempotencyKey` and failure reason for replay or manual triage.

---

## 2. Token & Budget Service (`TokenBudgetPort`)

Separate token/cost governance from both HTTP proxies and business logic:
- **Pre-Flight Check & Atomic Reservation:** estimate worst-case tokens (`input + max_tokens`), reserve atomically before calling the upstream model.
- **Post-Call Settlement:** reconcile actual `promptTokens` + `completionTokens` (refund unused reservation).
- **Hard Controls:** per-key / per-tenant daily & session caps, `max_tokens` ceiling, and context-window trimming before dispatch.

---

## 3. Core Vendor-Free Capability Ports

| Capability | Provider-Agnostic Port | Lean POC Adapter | Production Swap Selection Criteria |
|---|---|---|---|
| **Durable Orchestration** | `WorkflowRunner` (`run(idempotencyKey, steps)`) | In-process async runner + idempotent local store | Match durability & latency SLA (managed queue, serverless workflows, or durable execution engine native to the target platform) |
| **Model Routing** | `ModelRouter` (`invoke(taskClass, messages, schema)`) | Priority list + timeout + fallback over existing proxy/API | Unified multi-model gateway or cloud-native inference router supporting failover, structured output, and cost caps |
| **Prompt Management** | `PromptBuilder` (`build(typedInput)` + `PROMPT_VERSION`) | Pure typed template + untrusted-data delimiter isolation | Versioned prompt registry with rollback, eval hooks, and zero raw string concatenation |
| **Safety & Guardrails** | `GuardrailEngine` (`evaluate()` → `allow \| flag \| block`) | Tier-1 deterministic/PII pre-check + Tier-2 LLM JSON judge | Low-latency policy/PII/prompt-injection engine aligned with compliance boundary and fail-closed requirements |
| **Knowledge / RAG** | `RetrieverPort` (`retrieve(query, topK)` → chunks + citations) | In-memory / local FTS / fixture index | Managed vector/hybrid search store co-located with existing data plane and tenant ACLs |
| **Observability** | `TelemetrySink` (`recordLlmCall(...)`) | Structured JSON logs (PII-scrubbed) | OpenTelemetry-compatible tracing, token/cost FinOps metering, and offline/online eval pipeline |
