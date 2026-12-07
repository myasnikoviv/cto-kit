# AI Observability, Cost Accounting & Evals

You cannot operate an AI system in production without measuring latency, token cost, and decision quality.

## 1. Telemetry Port
All AI calls emit structured metrics through one interface (`traceId`, `operation`, `model`, `latencyMs`, `promptTokens`, `completionTokens`, `estimatedCostUsd`, `outcome`, `guardrailAction`):
- **POC (0 dependencies):** structured JSON logger (never logging raw secrets or unmasked PII) + in-memory/DB counters (calls, p95 latency, tokens, guardrail hit rate).
- **Production:** **OpenTelemetry** (end-to-end `traceId` from client → API → worker/orchestrator → LLM) + an LLM observability platform suited to the project's cloud/stack (e.g., LangFuse, Arize Phoenix, or native cloud telemetry for prompt versions, cost per model, and eval datasets).

## 2. Tokenomics, Context-Budget & Data-Volume Engineering (AI FinOps)
Audit and design every AI/conversational pipeline against 4 universal tokenomics & volume questions (independent of specific vendor):
1. **Context Growth Bound ($O(1)$ vs. $O(N^2)$):** Does payload size grow linearly with every turn? If yes, enforce **Context Compaction / Rolling Window Summarization** (keep the latest `K` turns + compact older turns into a bounded summary/topic digest) rather than re-sending unbounded raw history.
2. **Pre-Send Noise & Filler Stripping:** Strip non-informative payload before paid LLM calls or storage (spoken filler words, empty/duplicate utterances, raw HTML/boilerplate, redundant system instructions, verbose JSON fields).
3. **Tiered Model Routing & Prompt Caching:** Cascade from `<15 ms` deterministic heuristics → cheap/fast classifier model (`flash`/`mini`) for semantic classification/extraction → primary reasoning/voice model only where needed, and cache static system prompt prefixes where supported.
4. **Atomic Budget Guard & Bounded Retention:** Reserve worst-case cost before upstream calls, settle actual `usage` afterwards, and cap stored history/alerts by item count, snippet length, and TTL.

## 3. Eval Tests as CI
- Maintain a golden fixture set (`eval-cases.json`): positive, negative, edge cases, and prompt injection attempts.
- **Unit CI (0 ms, $0):** run prompt assembly and Tier-1 rules across all cases + test JSON parser/error handling with mocked LLM responses (malformed JSON, timeouts).
- **Live Eval (env-gated):** run the real model against the golden set and track precision/recall.
