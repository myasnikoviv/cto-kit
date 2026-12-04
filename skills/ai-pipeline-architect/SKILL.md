---
name: ai-pipeline-architect
description: Design AI pipelines separating domain logic from orchestration, with clean ports and a POC -> Production migration path.
---

# AI Pipeline Architect Skill

## Goal
Design an architecture that **runs lean without heavy dependencies in a POC**, while exposing vendor-free ports and adapters whose target production implementation is **derived from the repository's actual stack gravity, workload constraints, and current ecosystem** — never forced into a hardcoded vendor preset.

## Input
`docs/SPEC.md` + `docs/LEDGER.md` + target repository conventions & infrastructure manifests (`package.json`, `pyproject.toml`, `wrangler.toml`, `vercel.json`, `Dockerfile`, IaC, CI workflows).

## Reference Guides (Read as Needed)
- `references/ports-catalog.md` — Context-Derived Target Selection Framework and vendor-free capability ports (`Orchestration`, `TokenBudgetPort`, `ModelRouter`, `PromptBuilder`, `GuardrailEngine`, `RetrieverPort`, `TelemetrySink`).
- `references/orchestration-matrix.md` — choosing the right orchestration archetype by workload, latency, and durability SLA.
- `references/guardrails-patterns.md` — structured prompt building and multi-tier guardrails.
- `references/observability-patterns.md` — telemetry port, token/cost accounting, and evals.

## Target Stack Selection Protocol (No Hardcoded Presets)
1. **Detect Stack Gravity First:** inspect the repository's existing runtime, cloud/edge platform, hosting config, data store, and deployment pipeline before proposing any production component.
2. **Design Vendor-Free Capability Ports:** define domain contracts around abstract capabilities (durable execution, model routing, safety/policy evaluation, retrieval, telemetry, budget metering), never around a single vendor's SDK.
3. **Cohesion-by-Default, Exceptions via ADR:** prefer native or first-class services of the *incumbent platform* to minimize operational surface, IAM sprawl, and cross-cloud egress latency. Introduce a specialized or cross-ecosystem component only when a concrete constraint (e.g., real-time voice latency, multi-provider failover, long-running sagas, data residency, lock-in avoidance) demands it — and state the **1-line Why** explicitly.
4. **Evaluate Current Ecosystem Dynamically:** AI and cloud tooling evolve rapidly; verify or research current capabilities when selecting concrete target technologies instead of picking from a frozen menu.

## Architectural Invariants (Non-Negotiable)
1. **Separate Domain Logic from Orchestration (Workflow vs. Activity):** domain rules, prompt assembly, and evaluation are pure functions/services decoupled from HTTP, UI, or any specific orchestrator.
2. **Self-Healing & Resilience by Design:** every external AI activity defines `timeoutMs`, bounded `RetryPolicy`, structured-output repair or fallback model routing, and explicit fail-mode (`fail-open` vs `fail-closed`).
3. **Contract-Driven Prompt Assembly:** never concatenate raw untrusted fields into template strings across random files. Build prompts from a typed contract and versioned templates/fixtures, isolating *system policy* from *untrusted user data*.
4. **Explicit Ports & Context-Derived Swap Path:**
   - **Orchestration & Self-Healing port:** in-process runner + idempotent store in POC → durable execution / queue / workflow adapter matched to the repo's platform and SLA.
   - **Model Router & Token Budget ports:** priority fallback + atomic reserve/settle → unified gateway/router + durable budget meter fit for the target runtime.
   - **Guardrail & Retrieval ports:** fast deterministic pre-check + LLM JSON judge (+ optional local retriever) → policy/safety engine and vector/search store aligned with latency and compliance boundaries.
   - **Telemetry port:** structured PII-scrubbed events → OpenTelemetry / tracing & eval backend fit for the team's observability stack.
5. **Minimal Runtime Dependencies in POC:** do not pull heavy orchestration or AI frameworks into a 2-hour POC when the repo values minimalism — implement ports cleanly and document the context-derived production swap in Target Architecture.

## Output (`docs/ARCHITECTURE.md`)
1. **POC Architecture (Now):** module diagram, port interfaces, and disjoint file ownership.
2. **Target Production Architecture (Next / Later):** detected stack gravity, chosen production adapters with 1-line rationale per swap, multi-tenancy, compliance (GDPR/CCPA/COPPA), and concrete migration triggers.
3. Update `docs/LEDGER.md` with ADRs and risks.
