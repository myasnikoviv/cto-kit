# AI Observability, Cost Accounting & Evals

You cannot operate an AI system in production without measuring latency, token cost, and decision quality.

## 1. Telemetry Port
All AI calls emit structured metrics through one interface (`traceId`, `operation`, `model`, `latencyMs`, `promptTokens`, `completionTokens`, `estimatedCostUsd`, `outcome`, `guardrailAction`):
- **POC (0 dependencies):** structured JSON logger (never logging raw secrets or unmasked PII) + in-memory/DB counters (calls, p95 latency, tokens, guardrail hit rate).
- **Production:** **OpenTelemetry** (end-to-end `traceId` from client → API → worker/orchestrator → LLM) + an LLM observability platform suited to the project's cloud/stack (e.g., LangFuse, Arize Phoenix, or native cloud telemetry for prompt versions, cost per model, and eval datasets).

## 2. Token & Budget Controls
1. **Hard Input Caps:** max body size, bounded conversation window (last N turns or rolling summary), `max_tokens` per call.
2. **Atomic Budget Guard:** reserve worst-case cost before the upstream call and settle actual `usage` afterwards.
3. **Model Tiering:** fast/cheap models (`flash` / `mini`) for classification and extraction; reasoning models only where needed.

## 3. Eval Tests as CI
- Maintain a golden fixture set (`eval-cases.json`): positive, negative, edge cases, and prompt injection attempts.
- **Unit CI (0 ms, $0):** run prompt assembly and Tier-1 rules across all cases + test JSON parser/error handling with mocked LLM responses (malformed JSON, timeouts).
- **Live Eval (env-gated):** run the real model against the golden set and track precision/recall.
