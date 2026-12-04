---
name: cto-summary
description: Generate a visual, zero-wall-of-text CTO Executive HTML dashboard (CTO Methodology strip, animated 6-axis SVG Radar, interactive Mermaid architecture tabs, visual Port-Swap flow, Horizon swimlanes).
---

# CTO Executive Summary Skill

## Goal
After `final-verify` (`G-4 PASSED`), generate a **visual, infographic-first** HTML dashboard (`docs/cto-summary.html` + `docs/cto-summary-data.js`) tailored for a 5-minute **CTO / Architect** executive presentation.

## Visualization Stack & Strict Anti-Text Rules
1. **CTO Methodology Header Strip (Top):** immediately establishes executive evaluation lenses (*Architecture Governance / ATL*, *AI Governance & Safety*, *Shift-Left Quality Gates*, *AI-Native SDLC / DevEx*, *Cloud-Native Hexagonal*, *FinOps & OTel*).
2. **Inline Animated SVG 6-Axis Radar Chart:** plots Baseline vs. Post-Sprint maturity across `references/engineering/cto-framework.md` (100% offline/file:// safe).
3. **Interactive Mermaid 11 Architecture Switcher (`Before` | `After (POC)` | `Target (Cohesive Cloud Stack)`):** must use **one cohesive target stack** from `ports-catalog.md` (AWS-Native OR Cloud-Agnostic OR Edge/Serverless — never mix without an explicit ADR).
4. **Infographic Lower Half (ZERO Prose Paragraphs):**
   - **Port-Swap Visual Flow:** `POC Adapter ──▶ Cloud Target` connector cards (no dense tables).
   - **Scope & Value-Add Metric Tiles:** icon + 3–6 word title + short metric pill (**max 8 words per tile**).
   - **Connected Gate Pipeline:** `G-1 ──▶ G-2 ──▶ G-3 ──▶ G-4` horizontal stepper.
   - **Horizon Swimlanes:** 3 visual columns (`NOW ✓` | `NEXT ◐` | `LATER ○`) showing delivered vs. deliberately deferred items with 3–6 word labels.

## Execution
1. Copy `templates/cto-summary.html` to `docs/cto-summary.html`.
2. Write `docs/cto-summary-data.js` (`window.__CTO_SUMMARY__ = { ... };`) populated strictly from verified repo outputs and `docs/ledger.json`.
