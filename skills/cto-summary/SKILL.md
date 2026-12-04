---
name: cto-summary
description: Generate a visual, low-text CTO Executive Summary HTML dashboard (animated 6-axis SVG Radar Chart, interactive Before/After/Target Mermaid architecture diagrams, KPI strip).
---

# CTO Executive Summary Skill

## Goal
After `final-verify` (`G-4 PASSED`), generate a **visual, presentation-ready** HTML dashboard (`docs/cto-summary.html` + `docs/cto-summary-data.js`) tailored for a 5-minute **CTO / Architect** demo.

## Visualization Stack & Anti-Wall-of-Text Rules
- **Inline Animated SVG 6-Axis Radar Chart:** plots Baseline vs. Post-Sprint scores across the 6 pillars in `references/engineering/cto-framework.md` (zero CDN dependency, guaranteed `file://` rendering).
- **Interactive Mermaid.js Architecture Switcher (`mermaid@11` ESM CDN):** 3 visual tabs — **Before (Baseline)**, **After (Delivered POC Ports)**, and **Target (Cloud / High-Load)** — showing exactly how decoupling unlocks scale.
- **Anti-Wall-of-Text Rule:** every card bullet must be **≤ 12–15 words** (headline + short metric/evidence chip). No prose paragraphs.

## Required Data (`docs/cto-summary-data.js`)
Populate `window.__CTO_SUMMARY__` strictly from verified outputs and `docs/ledger.json`:
1. `kpis[]` — 6 quantitative cards (`Tests`, `Runtime Deps`, `ATL Gates`, `Review Defects`, `Story Points`, `Model Tiering`).
2. `maturity[]` — exact 6 pillars from `references/engineering/cto-framework.md` (`before`, `after`, short `delta` tag).
3. `diagrams` — `{ before, after, target }` valid Mermaid `flowchart LR` definitions + 3 short visual takeaway chips per tab.
4. `delivered[]` & `aboveAndBeyond[]` — crisp visual chips (icon + title + 1-line impact).
5. `roadmap[]` — Port-Swap table (`Layer | POC | Cloud Target | Swap Cost`).
6. `gates[]` & `retrospective[]` — `G-1..G-4` pipeline strip + Self-Healing learnings.

## Execution
1. Copy `templates/cto-summary.html` to `docs/cto-summary.html`.
2. Write `docs/cto-summary-data.js` (`window.__CTO_SUMMARY__ = { ... };`).
