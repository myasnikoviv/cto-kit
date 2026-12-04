---
name: doc-audit
description: Evaluate repository documentation and AI-agent context coverage across 5 dimensions, log gaps in .cto-memory/reports/ledger.json, and optionally generate a lean context map.
---

# Documentation & Context Audit Skill

## Goal
Assess how well the target repository's documentation equips both engineers and AI agents to work safely without guessing, log context gaps in `.cto-memory/reports/ledger.json` (per `contracts/ledger-contract.md`), and include a **Context Coverage** block in the final Stage 0 report.

## Evaluation Dimensions (5 Axes)

| Dimension | What Must Be Documented | Status Criteria |
|---|---|---|
| **1. System Architecture** | High-level components, data/event flow, external dependencies, POC vs prod constraints | `PASS` / `PARTIAL` / `GAP` |
| **2. Modules & Code Roots** | Every code root (`src/`, `worker/`, `server/`, `scripts/`) mapped to its role and ownership | `PASS` / `PARTIAL` / `GAP` |
| **3. Domain Entities & Contracts** | Core types, event schemas, API/DB contracts, state lifecycles | `PASS` / `PARTIAL` / `GAP` |
| **4. Features, Routes & Flows** | User-facing pages, query routes/flags, dev/bench/admin modes | `PASS` / `PARTIAL` / `GAP` |
| **5. Agentic Readiness** | `CLAUDE.md` / `AGENTS.md`, exact test/build commands, non-negotiable invariants, gotchas | `PASS` / `PARTIAL` / `GAP` |

## Step-by-Step Protocol
1. **Inventory existing docs & DX/Deploy reality:** scan `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/*` (including `deploy.md`, `pipeline.md`), `tsconfig.json`, `.gitignore`, and platform configs (`wrangler.toml`, `vercel.json`). Explicitly capture:
   - Exact documented startup command (`npm run dev`, `npm run preview`) and **all ports already used** (to prevent port collisions).
   - Target deployment model (e.g., static GitHub Pages / PR previews vs. serverful) so new features never break previews.
   - Real event/protocol lifecycles documented in the repo (e.g., request/response, streaming, or disconnect semantics).
2. **Score each of the 5 dimensions** (`PASS` / `PARTIAL` / `GAP`) with concrete missing modules, undocumented routes, or stale claims (`docs` vs `code` drift).
3. **Log gaps into `.cto-memory/reports/ledger.json`:**
   - Add each documentation/context gap to `findings` (`area: "Documentation & Context"`).
   - Explicitly flag if an existing **AI pipeline is undocumented or documented without domain-vs-orchestration separation, guardrails, routing, and telemetry**.
   - Spawn child tickets (`parentId: <docsAuditTicketId>`, typically `1–2 pts`) for: (a) fixing/rewriting architecture documentation when missing or misleading, and (b) adding a review/refactor ticket when code violates documented architecture.
4. **Optional Fast Remediation (if `Now`):** generate a lean `.cto-memory/shared/context-map.md` for internal agent memory (**NEVER** link git-excluded `.cto-memory/*` paths from tracked `CLAUDE.md` or `README.md`!).
5. **Emit Context Coverage Summary** in the Stage 0 Audit Report.

## Definition of Done
- All 5 documentation dimensions scored with concrete file/module evidence.
- Gaps recorded in `.cto-memory/reports/ledger.json` and included in the Stage 0 report.
