# AI Pipeline Ports Catalog (Cohesive Stack Presets)

Design domain logic around provider-agnostic ports so a lean POC swaps cleanly to **one cohesive production stack** without mixing incompatible cloud ecosystems arbitrarily.

## 0. Choose ONE Cohesive Production Stack (Never Mix Without Rationale)

| Production Stack Preset | Orchestration | Guardrails | Model Routing | Observability | When to Pick |
|---|---|---|---|---|---|
| **A. AWS-Native** | AWS Step Functions / Bedrock Flows | Amazon Bedrock Guardrails (`ApplyGuardrail`) | Bedrock `Converse` + Cross-Region | CloudWatch + LangFuse / OTel | Team is already on AWS / needs single-vendor IAM & compliance |
| **B. Cloud-Agnostic / Multi-Cloud** | **Temporal** Workflows & Activities | NeMo Guardrails / Llama Guard / Policy Engine | OpenRouter / LiteLLM | LangFuse + OpenTelemetry | Multi-provider LLM strategy, complex durable sagas, zero cloud lock-in |
| **C. Edge / Serverless** | Cloudflare Workflows / Vercel Workflows | Lightweight Edge Policy + LLM JSON Judge | AI Gateway / OpenRouter | OTel + Workers Logs / LangFuse | Existing Cloudflare/Vercel edge stack, low-latency web/voice apps |

*(Only combine across presets — e.g., Temporal + Bedrock `ApplyGuardrail` — if an explicit ADR justifies why both are needed.)*

---

## 1. Orchestration & Self-Healing (Temporal-Inspired)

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

## 3. Managed AI Capabilities (Bedrock-Inspired Ports)

| Capability | Bedrock Concept | Provider-Agnostic Port | POC Implementation | Production Swap |
|---|---|---|---|---|
| **Unified Model Call & Routing** | `Converse` + Cross-Region / Routing | `ModelRouter` (`invoke(taskClass, messages, schema)`) | Priority list + timeout + fallback | Bedrock Converse / OpenRouter / LiteLLM |
| **Prompt Management** | Prompt Management (versioned templates) | `PromptBuilder` (`build(typedInput)` + `PROMPT_VERSION`) | Pure TS/Py template + delimiter isolation | Bedrock Prompts / LangFuse Prompts |
| **Content & PII Safety** | `ApplyGuardrail` (Topics, PII, Prompt Attack, Grounding) | `GuardrailEngine` (`evaluate()` → `allow \| flag \| block`) | Tier-1 regex/PII + Tier-2 LLM JSON judge | Amazon Bedrock Guardrails / NeMo |
| **Knowledge / RAG** | Knowledge Bases (`Retrieve` + citations) | `RetrieverPort` (`retrieve(query, topK)` → chunks + citations) | In-memory / SQLite FTS / local fixtures | Bedrock KB / pgvector / Qdrant |
| **Observability** | Model Invocation Logs + Traces | `TelemetrySink` (`recordLlmCall(...)`) | Structured JSON logs (PII-scrubbed) | LangFuse + OpenTelemetry |
