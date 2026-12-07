---
name: ai-pipeline-architect
description: Design AI pipelines separating domain logic from orchestration behind clean vendor-free ports, integrating with brownfield production infrastructure or providing a scoped MVP scale-up path.
---

# AI Pipeline Architect Skill

## Goal
Design a **clean, testable AI architecture** that integrates directly into existing brownfield production infrastructure (or runs lean when constrained by `projectProfile.timebox`), exposing vendor-free ports and adapters whose target architecture is **derived from the repository's actual stack gravity, workload constraints, and current ecosystem** — never forced into a hardcoded vendor preset.

## Input
`docs/SPEC.md` + `.cto-memory/reports/ledger.json` + target repository conventions & infrastructure manifests (`package.json`, `pyproject.toml`, `wrangler.toml`, `vercel.json`, `Dockerfile`, IaC, CI workflows).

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
1. **Zero Dead Abstractions & Zero Test-Only Hooks:** every port, callback, and adapter MUST perform a real, reachable runtime role in **production** code (not wired exclusively in unit tests or replay/mock harnesses while remaining `undefined` in production). If an existing repo LLM proxy/endpoint can power an async judge (`fast deterministic pre-check + LLM JSON judge`), explicitly evaluate reusing it in `tech-decision-brief.json` (`reusedRepoCapabilities[]` + `aiPipelineStrategy`) instead of leaving an unwired optional hook.
2. **Separate Domain Logic from Adapters & Orchestration:** pure domain (`domain/`, `core/`, `policies/`, `types.ts`) never imports UI/DOM, HTTP clients, or vendor SDKs. Concrete HTTP/LLM/DB clients are explicitly **adapters**, never misclassified as pure domain in ATL.
3. **Upstream Protocol & Schema Verification:** verify exact external LLM API constraints before freezing schemas (outer timeout budget MUST exceed sum of inner model fallback timeouts) and trace exact repo event lifecycles (request/response, streaming, disconnect/abort).
4. **Single Trust-Boundary Sanitizer & Contract-Driven Prompts:** define ONE shared `normalizeUntrustedText` (`<>` + control chars + whitespace) + `scrubPii` helper and enforce `normalize → policy/safety check → scrubPii` consistently across every field, list, Tier-1 guardrail, and persistence boundary. On storage failure, fall back to a **fail-safe default policy**, never an unrestricted fallback.
5. **Explicit Ports & Context-Derived Swap Path:**
   - **Orchestration & Resilience port:** reuse existing repo queue/worker or minimal active runner → durable execution / queue / workflow adapter matched to the repo's platform and SLA.
   - **Model Router & Token Budget ports:** priority fallback + fast-fail (`401/402/403`) → unified gateway/router + durable budget meter fit for the target runtime.
   - **Guardrail & Retrieval ports (Semantic vs. Lexical Boundary Rule):** Whenever a feature must classify, moderate, route, or extract meaning from unconstrained natural language (text or speech) — **even if no LLM proxy exists in the repo yet** — explicitly evaluate the **Lexical vs. Semantic boundary**: fast `<15 ms` deterministic rules (`RegExp`/keywords) cannot understand paraphrases, indirect distress, or spoken STT transcription artifacts (`"at example dot com"`). Propose **Hybrid (`<15 ms` deterministic pre-check + async small LLM JSON judge)** vs **Deterministic-only** (disclosing explicit `knownSemanticGaps[]`) in `tech-decision-brief.json` (`aiPipelineStrategy`).
   - **Tokenomics & Context-Budget Engineering (`aiPipelineStrategy.tokenomicsControls[]`):** For every AI/conversational pipeline, explicitly address context compaction / rolling history summarization ($O(1)$ vs $O(N^2)$ token growth), pre-send filler/noise stripping, tiered model routing + prompt caching, and bounded storage retention (see `references/observability-patterns.md`).
   - **Telemetry port:** bounded PII-scrubbed sink wired to active output/UI → OpenTelemetry / tracing & eval backend fit for the team's observability stack.
6. **Minimal Runtime Dependencies:** do not pull heavy orchestration or AI frameworks when the repo values minimalism or is constrained by `projectProfile.timebox` — implement lean, real adapters cleanly and document the context-derived production swap in Target Architecture.

## Output (`docs/ARCHITECTURE.md` + `.cto-memory/shared/contracts.md`)
1. **`docs/ARCHITECTURE.md` (using `templates/ARCHITECTURE.md`, `≤ 80` lines for new sections; preserve any pre-existing repo documentation):**
   - **Implemented Architecture (Now):** module diagram, port interfaces, brownfield integration points, and disjoint file ownership.
   - **Scale-Up Path (Next / Later, if scoped MVP):** detected stack gravity, chosen production adapters with 1-line rationale per swap, compliance, and concrete migration triggers.
2. **`.cto-memory/shared/contracts.md` (Required for `G-2` `check-gate.mjs`):**
   - Frozen shared types/interfaces + the **5-row Architecture Governance Matrix** (`Protocol & Event-Lifecycle Trace`, `DX, Ports & Deploy Matrix`, `Single Trust-Boundary Sanitizer`, `Zero Dead Abstractions`, `Domain vs. Adapter Boundaries`).
3. Record `G-2` architectural decisions and risks in `.cto-memory/reports/ledger.json`.
