---
name: ai-pipeline-architect
description: Design AI pipelines separating domain logic from orchestration, with clean ports and a POC -> Production migration path.
---

# AI Pipeline Architect Skill

## Goal
Design an architecture that **runs lean without heavy dependencies in a POC**, while exposing clean ports and adapters that swap cleanly into **one cohesive production stack** (AWS-Native, Cloud-Agnostic, or Edge/Serverless — see `references/ports-catalog.md`).

## Input
`docs/SPEC.md` + `docs/LEDGER.md` + target repository conventions.

## Reference Guides (Read as Needed)
- `references/ports-catalog.md` — Temporal & Bedrock-inspired ports (`Workflow/Activity`, self-healing loop, `TokenBudgetPort`, `ModelRouter`, `GuardrailEngine`, `RetrieverPort`, `TelemetrySink`).
- `references/orchestration-matrix.md` — choosing the right orchestration tool by workload and SLA.
- `references/guardrails-patterns.md` — structured prompt building and multi-tier guardrails.
- `references/observability-patterns.md` — telemetry port, token/cost accounting, and evals.

## Architectural Invariants (Non-Negotiable)
1. **Separate Domain Logic from Orchestration (Workflow vs. Activity):** domain rules, prompt assembly, and evaluation are pure functions/services decoupled from HTTP, UI, or a specific orchestrator.
2. **Self-Healing & Resilience by Design:** every external AI activity defines `timeoutMs`, bounded `RetryPolicy`, structured-output repair or fallback model routing, and explicit fail-mode (`fail-open` vs `fail-closed`).
3. **Contract-Driven Prompt Assembly:** never concatenate raw untrusted fields into template strings across random files. Build prompts from a typed contract and versioned templates/fixtures, isolating *system policy* from *untrusted user data*.
4. **Explicit Ports (Interfaces) & Cohesive Target Stack:**
   - **Orchestration & Self-Healing port:** in-process runner + idempotent store in POC → pick **one** cohesive target (Temporal, AWS Step Functions, or Edge Workflows).
   - **Model Router & Token Budget ports:** priority fallback + atomic reserve/settle → Bedrock Converse / LiteLLM / AI Gateway + durable budget meter.
   - **Guardrail & Retrieval ports:** fast deterministic pre-check + LLM JSON judge (+ optional local retriever) → matching stack guardrails (Bedrock Guardrails for AWS, NeMo/Llama Guard for Cloud-Agnostic).
   - **Telemetry port:** structured PII-scrubbed events → LangFuse / OpenTelemetry in prod.
4. **Minimal Runtime Dependencies in POC:** do not pull heavy frameworks (Temporal, LangChain, ORMs) into a 2-hour POC when the repo values minimalism — implement ports cleanly and document the production swap in Target Architecture.

## Output (`docs/ARCHITECTURE.md`)
1. **POC Architecture (Now):** module diagram, port interfaces, and disjoint file ownership.
2. **Target Production Architecture (Next / Later):** orchestration, guardrails, observability, multi-tenancy, compliance (GDPR/COPPA), and concrete migration triggers.
3. Update `docs/LEDGER.md` with ADRs and risks.
