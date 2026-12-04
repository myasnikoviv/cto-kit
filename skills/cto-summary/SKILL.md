---
name: cto-summary
description: Compose a visual, interactive CTO Executive Dashboard using the deterministic bootstrap renderer and composable widget primitives (with clickable info drill-downs and optional bilingual datasets).
---

# CTO Executive Summary Skill

## Philosophy: Deterministic Bootstrap + Context-Driven Composition
- **`templates/cto-summary.html` is a pure Bootstrap Engine:** it provides the dark executive design system, animations, SVG radar math, Mermaid 11 renderer, `ⓘ` Inspector Modal, and automatic language switcher — **with zero hardcoded project sections**.
- **The agent composes `sections[]` dynamically** in `.cto-memory/reports/cto-summary-data.js` based on what was actually built and decided in the repository. Only include sections that add genuine executive signal (e.g., omit `roadmap-phases` for a pure bugfix sprint).

## Executive Quality Rules (Non-Negotiable)
1. **Progressive Disclosure (`ⓘ` Inspector on Every Key Element):**
   - Keep the top-level surface scannable and visual (no walls of prose).
   - Attach an `info` payload (`{ eyebrow, title, summary, sections: [{ heading, items | text }], proof: [...] }`) to **every** lens pill, KPI card, radar axis, roadmap item, swimlane tile, and gate node so the CTO can click `ⓘ` to inspect *what it is, how it was scored, what changed, and which files/tests prove it*.
2. **Ban Vanity Metrics:**
   - Never present raw test counts (`+55 tests`), lines of code, or internal story points as standalone quality proof.
   - Frame KPIs around **risk reduction & verified outcomes** (e.g., *Requirements Verified*, *Defects Prevented by Review*, *Automated CI Fitness Gates*, *Dependency Policy*, *AI Safety Coverage*) and back every number with concrete evidence inside its `ⓘ` modal.
3. **Zero Cryptic Abbreviations:**
   - Spell out platform/component names clearly (e.g., `Cloudflare Workflows & Queues`, not `CF WF`; `Durable Objects (SQLite)`, not `DO`). Standard industry terms (`CORS`, `CI/CD`, `PII`, `OTel`) are fine when explained in `ⓘ`.
4. **Structured Commentary Under Every Diagram:**
   - Every `mermaid-tabs` tab must include `commentary: [{ heading, bullets }]`:
     - *Before:* architectural bottlenecks, coupling, and missing controls.
     - *After (Delivered):* key boundaries introduced and what changed.
     - *Target (Production):* **Detected Stack Gravity** (existing repo infra) + **Why** each target component was selected (per `ai-pipeline-architect`).
5. **Optional Bilingual Output (`EN` + Secondary Language):**
   - Always generate `.cto-memory/reports/cto-summary-data.js` (`window.__CTO_SUMMARY__ = { ... };`) in English.
   - When the user prefers a second language (e.g., Russian), populate `window.__CTO_SUMMARY_I18N__ = { en: window.__CTO_SUMMARY__, ru: { ... } };` **inside the same `cto-summary-data.js` file** (zero extra network requests, zero 404 console errors, 100% `file://` safe). Keep standard technical terms (`Architecture Governance`, `Guardrails`, `CORS`, `CI/CD`) in English while translating descriptions, commentary, and `ⓘ` modal explanations. The bootstrap automatically displays an `EN | RU` toggle when 2+ languages exist in `__CTO_SUMMARY_I18N__`.

## Available Composable Primitives (`sections[]`)
- `kpi-strip`: `{ type: "kpi-strip", items: [{ label, value, delta, info }] }`
- `radar-scorecard`: `{ type: "radar-scorecard", title, subtitle, badge, axes: [{ label, axis, before, after, summary, info }] }` (use full readable labels; SVG `viewBox` prevents clipping)
- `mermaid-tabs`: `{ type: "mermaid-tabs", title, subtitle, defaultTab, tabs: [{ id, label, code, commentary: [{ heading, bullets }] }] }`
- `roadmap-phases`: `{ type: "roadmap-phases", title, subtitle, badge, phases: [{ title, horizon, estimate, tone, items: [{ title, current, target, estimate, trigger, impact, info }] }] }` — always calibrate `estimate` (story points + projected time) against actual observed sprint velocity when available.
- `time-budget`: `{ type: "time-budget", title, subtitle, badge, stats: [{ label, value, sub, info }], breakdown: [{ phase, minutes, duration, points, info }] }` — derives actual time spent per phase/ticket from `git log` timestamps and `ledger.json` `executionLog.durationMin`, computes empirical `min/pt` velocity, and forecasts effort for the Target Architecture roadmap.
- `swimlanes`: `{ type: "swimlanes", title, subtitle, badge, lanes: [{ title, tone, items: [{ icon, title, tag, info }] }] }`
- `pipeline`: `{ type: "pipeline", title, subtitle, badge, steps: [{ id, name, summary, info }] }`
- `decision-log`: `{ type: "decision-log", title, subtitle, items: [{ title, summary, info }] }`

## Execution & PR Hygiene (Anti-"AI Theater" Rule)
1. **Store Outside `docs/` (`.cto-memory/reports/`):** NEVER place `cto-summary.html`, `cto-summary-data*.js`, or `ledger*` inside the repository's `docs/` folder. Always write them to **`.cto-memory/reports/`** (already git-excluded via `.git/info/exclude`), keeping `docs/` strictly limited to concise, truthful `docs/SPEC.md` and `docs/ARCHITECTURE.md` (`≤ 80 lines` for new sections; preserve any pre-existing repo documentation).
2. **Strict Truth Verification:** every route path, DB table name, LOC limit, test claim, timestamp, and architectural capability stated in `cto-summary-data.js` MUST be cross-checked against actual source files and `git log` (zero inflated self-scores or stale claims).
3. Copy `templates/cto-summary.html` to `.cto-memory/reports/cto-summary.html`, write `.cto-memory/reports/cto-summary-data.js` (including optional `window.__CTO_SUMMARY_I18N__` languages in the same file), and validate JS syntax with `node --check`.
