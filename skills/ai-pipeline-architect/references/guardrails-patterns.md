# Prompt Assembly & Multi-Tier Guardrails Patterns

## 1. Contract-Driven Prompt Assembly
Never concatenate raw UI/DB fields into template strings across random files — that invites prompt injection and breaks reproducibility.

### Rules
1. **Typed Input Contract:** strictly validated input object (allowed/forbidden topics, bounded context window).
2. **Versioned Templates / Fixtures:** base system instructions live in one dedicated module with a `PROMPT_VERSION`.
3. **Untrusted Data Isolation:** sanitize user fields (trim, max length, strip delimiter tags) and wrap them in explicit delimiters (`<user_profile>...</user_profile>`), instructing the system policy to treat them as data, never instructions.
4. **Pure & Testable:** prompt assembly is a pure deterministic function covered by unit tests (including prompt-injection test cases).

---

## 2. Multi-Tier Guardrails

Design moderation behind a single port (`evaluate(input) -> { action: "allow" | "flag" | "block", severity, category, reason, tier }`):

1. **Tier 1 — Fast Deterministic Pre-Check (< 2 ms, $0):**
   - Regex / keyword policies, PII detection (phones, emails, addresses), length caps.
   - Catches obvious violations instantly without latency or token spend.
2. **Tier 2 — LLM Judge with Strict JSON Schema:**
   - Fast, cheap model with `response_format: { type: "json_schema" }` (or strict JSON parser).
   - Enforce `temperature: 0`, small `max_tokens`, and `AbortSignal.timeout(...)`.
   - Judge only the latest utterance (+ minimal context) so old turns are not re-flagged.
3. **Tier 3 — Managed Production Guardrails (Target Architecture):**
   - Swap or layer **Amazon Bedrock Guardrails**, **NVIDIA NeMo Guardrails**, or **Llama Guard** behind the same port for enterprise compliance.

### Explicit Fail-Mode (Locked in `SPEC.md`)
- **Async monitoring / alerts:** `fail-open` for the conversation, but log error/timeout to telemetry with `tier: "fallback"`.
- **Sync safety blocker (e.g., child safety):** `fail-closed` on critical categories or return a safe canned response.
