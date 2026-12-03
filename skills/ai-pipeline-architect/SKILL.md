---
name: ai-pipeline-architect
description: Design AI pipelines separating domain logic from orchestration, with clean ports and a POC -> Production migration path.
---

# AI Pipeline Architect Skill

## Goal
Design an architecture that **runs lean without heavy dependencies in a POC**, while exposing clean ports and adapters ready for production scale (Temporal / Queues / Managed Guardrails / LangFuse / OTel).

## Input
`docs/SPEC.md` + `docs/LEDGER.md` + target repository conventions.

## Reference Guides (Read as Needed)
- `references/orchestration-matrix.md` — choosing the right orchestration tool by workload and SLA.
- `references/guardrails-patterns.md` — structured prompt building and multi-tier guardrails.
- `references/observability-patterns.md` — telemetry port, token/cost accounting, and evals.

## Architectural Invariants (Non-Negotiable)
1. **Separate Domain Logic from Orchestration:** domain rules, prompt assembly, and evaluation are pure functions/services decoupled from HTTP, UI, or a specific orchestrator.
2. **Contract-Driven Prompt Assembly:** never concatenate raw untrusted fields into template strings across random files. Build prompts from a typed contract and versioned templates/fixtures, isolating *system policy* from *untrusted user data*.
3. **Explicit Ports (Interfaces):**
   - **Orchestration port:** in-process + idempotent store in POC → Temporal / Queues / Workflows in prod.
   - **Guardrail port:** fast deterministic pre-check + LLM structured output (`response_format`) + explicit fail-mode → Bedrock / NeMo Guardrails in prod.
   - **Telemetry port:** structured events (latency, tokens, cost, guardrail hits) → LangFuse / OpenTelemetry in prod.
4. **Minimal Runtime Dependencies in POC:** do not pull heavy frameworks (Temporal, LangChain, ORMs) into a 2-hour POC when the repo values minimalism — implement ports cleanly and document the production swap in Target Architecture.

## Output (`docs/ARCHITECTURE.md`)
1. **POC Architecture (Now):** module diagram, port interfaces, and disjoint file ownership.
2. **Target Production Architecture (Next / Later):** orchestration, guardrails, observability, multi-tenancy, compliance (GDPR/COPPA), and concrete migration triggers.
3. Update `docs/LEDGER.md` with ADRs and risks.
