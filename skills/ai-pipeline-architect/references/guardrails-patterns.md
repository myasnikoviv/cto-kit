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
3. **Tier 3 — Managed / Edge Production Guardrails (Target Architecture):**
   - Swap or layer a dedicated safety classifier aligned with the repository's target platform (e.g., edge-hosted safety model, cloud-native guardrails, or self-hosted policy engine) behind the same port.

### Explicit Fail-Mode & Safety Invariants (Non-Negotiable)
- **Single Trust-Boundary Sanitizer (`normalize → safety → scrubPii`):** define ONE shared `normalizeUntrustedText` (stripping `[<>]`, control chars, and collapsing whitespace) and run it **BEFORE** any crisis/regex check or `scrubPii` at **every** boundary (profile fields, topic lists, recent turns, Tier-1 guardrail, persistence, and telemetry). Never re-implement partial regex stripping in multiple files.
- **External JSON Schema Compatibility:** when using OpenAI/OpenRouter `response_format: { type: "json_schema", strict: true }`, NEVER include unsupported JSON Schema keywords (`minLength`, `minItems`, `pattern`, etc.) — validate non-empty strings in the application parser instead. Ensure the outer guardrail timeout exceeds the sum of inner fallback model timeouts.
- **Fail-Safe Default Policy:** if profile/rules storage fails to load at session start, fall back to a **safe restrictive default policy**, NEVER an unrestricted default prompt.
- **Infra Failure ≠ Safety Red Flag:** when the LLM judge times out, returns `503`, hits HTTP `402` (budget exhausted), or returns malformed JSON, emit a **`system_degraded` telemetry/status event** — **NEVER** create a user-facing Safety Red Flag alert from an infrastructure error.
- **Scrub PII BEFORE Persistence & Prompting:** scrub PII (`scrubPii(normalize(text))`) **before** writing user/child turns to any database or log, and exclude high-severity/blocked turns from `<recent_turns>` on subsequent sessions.
- **No Short-Circuit Masking:** a low/medium Tier-1 match (e.g., PII detection) must not silently skip Tier-2 evaluation if the same utterance could contain a higher-severity safety or policy violation.
- **Honest Action Semantics:** if the contract defines `action: "block"`, wire a **real runtime intervention** (stop session, inject safe fallback message, or block UI delivery). Never ship a no-op `"block"` that behaves identically to `"flag"`.
- **Chronological Ordering:** assign turn sequence / canonical UTC timestamp *before* awaiting async LLM moderation, and serialize persistence so slow LLM calls never invert conversation order.
