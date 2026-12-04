# CTO Engineering Evaluation Framework (6 Pillars)

Used consistently at **Stage 0 (`repo-audit` — Baseline Score)** and **Stage 5 (`cto-summary` — Post-Delivery Score)** so progress is quantified objectively in executive CTO terminology.

| # | CTO Pillar | Core Executive Dimensions | 0–100 Scoring Signals |
|---|---|---|---|
| **1** | **Architecture Governance** | Fitness Functions (ATL), acyclic module graph, Ports & Adapters, ADRs, dependency policy | Prose-only rules (30) → Automated ATL in CI + 0 cycles + 0 unapproved deps (85–95) |
| **2** | **AI Governance & Safety** | Domain vs. Orchestration split, `PromptBuilder` injection isolation, multi-tier `Guardrails`, GDPR/CCPA/COPPA | Static prompt + no moderation (20) → Typed builder + injection tests + 2-tier guardrails + PII scrub (85–95) |
| **3** | **Quality Engineering & Gates** | Behavioral tests, Revert-Failure discipline, Cross-Model Independent Review, CI supply-chain (`audit`) | Basic unit tests only (45) → Full behavioral + ATL + cross-model review + milestone gates `G-1..G-4` (85–95) |
| **4** | **AI-Native SDLC & DevEx** | Golden Path (`CLAUDE.md`, context maps), Ledger/Tickets, atomic `1–2 pt` slicing, parallel agents, model tiering, self-healing | Ad-hoc prompting (30) → Spec-driven, parallel builders, 80% fast-model tiering, self-healing retro (85–95) |
| **5** | **Cloud Readiness & Scalability** | Stateless domain boundaries, `idempotencyKey`, timeouts/circuit breakers, zero-rewrite port-swap to managed cloud persistence/orchestration | Monolithic/local state (35) → Idempotent ports + explicit cloud migration path (80–90) |
| **6** | **Observability & FinOps** | Structured PII-scrubbed telemetry (`TelemetrySink`), latency + resource/cost accounting, OpenTelemetry-ready tracing | Proxy-only logs or blind spend (35) → End-to-end latency/cost/guardrail metrics + budget caps (80–90) |
