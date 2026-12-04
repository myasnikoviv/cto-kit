# Security, Data Privacy & Legal Compliance Standard

Mandatory standards for code security and data protection (covering **EU GDPR**, **US CCPA/CPRA**, and optional domain add-ons such as **minors' data — COPPA / GDPR-K** when applicable). Applied in `repo-audit`, `spec-intake`, `ai-pipeline-architect`, and `independent-review`.

---

## 1. Application Security (AppSec)
- **Secrets Hygiene:** no API keys, tokens, or passwords in client bundles, source files, or logs. Provider secrets stay server-side behind short-lived client tokens and budget caps.
- **AuthN / AuthZ & Isolation:** separate roles and surfaces (e.g., privileged/admin vs. unprivileged/public client; separate origins or strict API authorization).
- **Input Validation & Injection Defense:** strict schema validation at boundaries; parameterized SQL queries; XSS protection; **Prompt Injection isolation** (separate system policy from untrusted user input).
- **Rate Limits & Timeouts:** every external call (especially LLMs) enforces a hard timeout (`AbortSignal`), payload size limit, and request/budget cap.

---

## 2. Data Privacy & Legal Compliance (EU & US)

### EU GDPR
- **Data Minimization & Purpose Limitation:** collect and store only the minimum fields needed for the stated feature.
- **Retention & Right to Erasure (Art. 17):** explicit TTL / retention policy and a working full-deletion path (`Reset / Delete All`) removing profiles, history, and alerts.
- **PII Redaction before Logs & External AI:** mask phone numbers, emails, addresses, and IDs before writing logs/telemetry or sending context to external LLMs.
- **Data Residency / DPA:** document regional endpoint selection (EU) and zero-data-retention / no-training agreements in `Target Architecture`.

### US Privacy (CCPA / CPRA)
- Right to access, right to delete, and strict prohibition on selling or leaking PII to third-party analytics/ad networks.

### Optional Domain Add-On: Minors' Data (COPPA — US, GDPR-K Art. 8 — EU)
Apply **only** when the product handles children or family profiles:
1. **Verifiable Parental Consent & Role Separation:**
   - Adults/parents control rules, profiles, and deletion; children cannot access policy settings, system prompts, or admin controls.
   - If full auth/consent is deferred within the current `projectProfile.timebox`, log it explicitly in `SPEC.md` and `.cto-memory/reports/ledger.json` as a **Production Blocker**.
2. **Strict Data Minimization:**
   - Do not collect unnecessary child PII (last name, exact location, contacts). Keep only minimal personalization fields with one-click deletion.
   - Prohibit behavioral profiling and training external LLMs on child transcripts (Zero Data Retention).
3. **Safety-First Guardrails (Fail-Safe):**
   - Multi-tier moderation: fast deterministic pre-check (PII / critical patterns) + structured LLM classifier.
   - Critical safety categories (self-harm, abuse, PII solicitation) require `fail-closed` or immediate parent alert + safe canned fallback.
4. **Transparency & Auditability:**
   - Parents can inspect alerts/history and the reason a guardrail triggered, and wipe all child data in one action.

---

## 3. Automated & Review Verification
- No hardcoded secrets or raw `console.log(userText / transcript / token)` in production code.
- All external LLM/HTTP calls enforce `timeout` and `max_tokens`.
- Full `Delete / Reset` removes all linked records without orphans.
- `docs/ARCHITECTURE.md` and `.cto-memory/reports/ledger.json` explicitly document production compliance gaps (auth, encryption at rest, EU residency, DPA/ZDR).
