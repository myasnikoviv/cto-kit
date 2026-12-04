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
- **Single Trust-Boundary Sanitizer (`NFKC → strip zero-width to "" → strip brackets/control → policy/safety → scrubPii`):** define ONE shared `normalizeUntrustedText` that applies `NFKC`, removes zero-width characters (`[\u200B-\u200D\uFEFF]`) to `""` (**NEVER** `" "`, which splits words and bypasses regexes), strips `[<>]` and control chars, and collapses whitespace. Run it **BEFORE** any deterministic policy/safety check or `scrubPii` at **every** boundary. Never use naive suffix stemmers (e.g., `endsWith("s")` turning `"news"` into `"new"`).
- **Separate Authoritative Policy Tags from Untrusted Data:** never place authoritative policy rules (`allowed/blocked topics`, `strictness`) inside an `<untrusted_data>` tag that the system prompt instructs the model to ignore as instructions; separate `<policy_rules>` from `<untrusted_history>`.
- **Rule Precedence & No Short-Circuit Masking:** always evaluate higher-severity `action: "block"` rules before `action: "flag"` rules (e.g., blocked topics before balanced-mode flags), and never let a low/medium Tier-1 match (such as PII redaction) silently skip Tier-2 evaluation.
- **External JSON Schema Compatibility & Timeout Hierarchy:** verify provider-specific structured-output JSON Schema constraints before freezing schemas, enforce `max_tokens`, and maintain `client HTTP timeout > server outer timeout > sum(inner model fallback timeouts)`.
- **Fail-Safe Default Policy:** if policy/rules storage fails to load at session start, fall back to a **safe restrictive default policy**, NEVER an unrestricted default prompt.
- **Infra Failure ≠ Policy Violation Alert:** when the LLM judge times out, rejects, returns `503`, hits HTTP `402` (budget exhausted), or returns malformed JSON, emit a **`system_degraded` telemetry/status event** — **NEVER** create a false-positive security/policy alert from an infrastructure error.
- **Scrub PII BEFORE Logs & External Prompting:** scrub PII (`scrubPii(normalize(text))`) **before** writing user turns to logs, telemetry, or external LLM prompts, and exclude high-severity/blocked turns from subsequent context windows.
- **Honest Action Semantics:** if the contract defines `action: "block"`, wire a **real runtime intervention** (stop session, inject safe fallback message, or block UI delivery). Never ship a no-op `"block"` that behaves identically to `"flag"`.
- **Chronological Ordering:** assign turn sequence / canonical UTC timestamp *before* awaiting async LLM moderation, and serialize persistence so slow LLM calls never invert conversation order.
