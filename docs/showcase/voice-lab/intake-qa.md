# Intake Q&A — Cycle C-001 (HITL-G-2-INTAKE-9192)

- **Ticket:** `T-022` (Epic `E-3`, Cycle `C-001`, Gate `G-2`)
- **Challenge:** `HITL-G-2-INTAKE-9192`
- **Brief Artifact:** `.cto-memory/reports/intake-brief.json` (Round 1, `authoredBy: "product-manager"`)
- **Stakeholder Verbatim Reply:** `[HITL-G-2-INTAKE-9192 · APPROVED]; Q1=A; Q2=A; Q3=A; Q4=A; Q5=A; P1=A; P2=A; P3=A; Assumptions: all 5 confirmed`

## Pre-Intake Context

- **Context:** In Cycle `C-001`, `voice-lab` hardens its local child-memory backend (`server/`) and polishes the parent control UI (`?parent`) ahead of final PR submission. Code inspection confirms `server/store.mjs` currently uses atomic JSON rewriting (`facts.json`), `server/memoryService.mjs` re-reads `store.list()` after `await llm.analyzeUtterance(...)` without guarding against mid-utterance erasures (so stale `add` facts can still be written right after a parent clicks `Delete all`), `server/index.mjs` returns a static `200 { ok: true }` on `GET /api/health` with no structured `TelemetrySink` / `ErrorReporter` port, and `ChildFact` (`src/lib/types.ts`) plus `src/Parent.tsx` render only plain text without category badges or timestamps. All changes must preserve `worker/` untouched, add zero new npm runtime dependencies, avoid mass refactors of legacy modules, and keep zero inline `style={{...}}` attributes outside `tokens.css` / `memory.css`.
- **Decomposed Features (`F-1..F-5`):**
  - `F-1` (`backend`): SQLite `FactStore` Persistence & Physical Erasure (`node:sqlite` WAL, `secure_delete`, `UNIQUE COLLATE NOCASE`, ACID transactions, `.gitignore` `*.db*`)
  - `F-2` (`backend`): Monotonic `erasureEpoch` Counter Preventing Stale In-Flight Utterance Writes After Concurrent Erasure
  - `F-3` (`backend`): Live SQLite Ping on `GET /api/health` (`SELECT 1`, `503` on outage) & PII-Free Server `TelemetrySink` / `ErrorReporter` Port
  - `F-4` (`ui`): Parent UI (`?parent`) Category Badges & Readable Timestamps Using `memory.css` / `tokens.css` Variables
  - `F-5` (`backend`): Expanded Edge-Case Verification Suite for LLM Extraction, RU/EN Boundary PII & Ambiguous Voice Deletion

## 1. Stakeholder Questions & Decisions (`Q1..Q5`)

- **Q1 (`uiUxAndAccess` — `?parent` category badge taxonomy, fallback, and readable timestamp format):**
  - *Rationale:* `ChildFact` in `src/lib/types.ts` currently stores only `id`, `text`, and `createdAt`, and `src/Parent.tsx` renders plain text rows using `src/memory.css` and `tokens.css` (zero inline `style={{...}}`). Category taxonomy, fallback behavior, and timestamp formatting affect both data shape and `?parent` layout.
  - *Question:* For the `?parent` screen polish, which category badge taxonomy, uncategorized fallback, and readable timestamp format should we adopt?
  - *Options Considered:*
    - `A (Recommended)`: Fixed 5-category badge set (`Pets`, `Hobbies`, `Family`, `Favorites`, plus `General` fallback) stored/classified with deterministic fallback, paired with localized short date/time `<time>` stamps (full ISO timestamp on hover) styled via `tokens.css` variables.
    - `B`: Dynamic free-form category labels from the LLM (falling back to `General`) paired with relative timestamps (e.g., `2m ago`) and full ISO timestamp on hover.
    - `C`: Client-side keyword-only category badge inference in `Parent.tsx` (keeping `ChildFact` and SQLite schema unchanged) paired with localized short date/time stamps.
  - Answer: A — Fixed 5-category badge set (`Pets`, `Hobbies`, `Family`, `Favorites`, plus `General` fallback) stored/classified with deterministic fallback, paired with localized short date/time `<time>` stamps (full ISO timestamp on hover) styled via `tokens.css` variables.

- **Q2 (`scopeAndUseCases` — Legacy `facts.json` migration & fact display order):**
  - *Rationale:* Replacing `facts.json` in `server/store.mjs` with built-in `node:sqlite` (`DatabaseSync`, WAL, `PRAGMA secure_delete = ON`, `UNIQUE COLLATE NOCASE`) changes disk persistence while keeping `FactStore` encapsulated from `memoryService.mjs` and `src/`.
  - *Question:* How should `server/` handle an existing `facts.json` when booting with SQLite, and in what order should `?parent` display stored facts?
  - *Options Considered:*
    - `A (Recommended)`: Perform a one-time idempotent import from `facts.json` if the SQLite table is empty and `facts.json` exists (marking/renaming the imported file so deleted facts never return on restart), and list facts oldest-first.
    - `B`: Initialize a fresh SQLite database (ignoring any legacy `facts.json`), and list facts newest-first so recent child facts appear at the top of `?parent`.
    - `C`: Initialize a fresh SQLite database (ignoring any legacy `facts.json`) while keeping oldest-first append order.
  - Answer: A — Perform a one-time idempotent import from `facts.json` if the SQLite table is empty and `facts.json` exists (marking/renaming the imported file so deleted facts never return on restart), and list facts oldest-first.

- **Q3 (`dataPrivacyRetention` — `erasureEpoch` concurrent write-guard rule):**
  - *Rationale:* In `server/memoryService.mjs`, `await llm.analyzeUtterance(...)` runs asynchronously while a parent may click `Delete all` or delete single facts on `?parent`, creating a race that could write stale `add` facts immediately after erasure.
  - *Question:* When `erasureEpoch` increments during an in-flight `llm.analyzeUtterance(...)` call, what exact write-guard rule should apply?
  - *Options Considered:*
    - `A (Recommended)`: Increment monotonic `erasureEpoch` on every `clear` and every `deleteIds` that removes at least one fact; if `erasureEpoch` changes before the post-LLM write, drop all stale `add` facts (return `noop`) and skip stale delete matches for already-erased rows.
    - `B`: Drop stale in-flight `add` facts only when `clear` (`Delete all`) incremented `erasureEpoch`, still allowing new facts if the parent only deleted a single unrelated fact.
    - `C`: Increment `erasureEpoch` on both `deleteIds` and `clear` to block stale `add` facts, while still applying non-erased voice-delete matches.
  - Answer: A — Increment monotonic `erasureEpoch` on every `clear` and every `deleteIds` that removes at least one fact; if `erasureEpoch` changes before the post-LLM write, drop all stale `add` facts (return `noop`) and skip stale delete matches for already-erased rows.

- **Q4 (`nfrSlaAndFailMode` — `GET /api/health` readiness contract & `TelemetrySink` / `ErrorReporter` scope):**
  - *Rationale:* `GET /api/health` currently returns static `200 { ok: true }` without probing SQLite, and `server/index.mjs` lacks a vendor-free, PII-free `TelemetrySink` / `ErrorReporter` port for structured observability.
  - *Question:* How should `GET /api/health` behave on SQLite ping failure, and what event scope should the `server/` `TelemetrySink` / `ErrorReporter` port emit?
  - *Options Considered:*
    - `A (Recommended)`: `GET /api/health` runs `SELECT 1` via `FactStore` and returns `200 { ok: true, storage: "sqlite" }` or `503 { ok: false, storage: "sqlite" }` (child voice UI stays fail-open without memory); `TelemetrySink` emits structured JSON (`requestId`, `op`, `status`, `latencyMs`, `addedCount`, `deletedCount`) for every `/api/*` request and `ErrorReporter` logs scrubbed failures with zero child text, facts, or tokens.
    - `B`: Same `200`/`503` `SELECT 1` health check, but `TelemetrySink` emits structured JSON only for memory mutations/utterances (`/api/facts*`, `/api/memory/utterance`) and errors, omitting routine `/api/health` pings.
    - `C`: Same `200`/`503` `SELECT 1` health check, with `TelemetrySink` recording errors and degraded health checks only.
  - Answer: A — `GET /api/health` runs `SELECT 1` via `FactStore` and returns `200 { ok: true, storage: "sqlite" }` or `503 { ok: false, storage: "sqlite" }` (child voice UI stays fail-open without memory); `TelemetrySink` emits structured JSON (`requestId`, `op`, `status`, `latencyMs`, `addedCount`, `deletedCount`) for every `/api/*` request and `ErrorReporter` logs scrubbed failures with zero child text, facts, or tokens.

- **Q5 (`constraintsAndTimebox` — Edge-case verification depth for `C-001`):**
  - *Rationale:* Cycle `C-001` must stay compact before final PR submission: `worker/` untouched, zero new npm runtime deps (built-in `node:sqlite` on Node 24/26), zero legacy refactors, and no multi-child profiles or parent PIN.
  - *Question:* What edge-case verification depth should we lock for LLM extraction, RU/EN boundary PII, and ambiguous voice deletion within this cycle?
  - *Options Considered:*
    - `A (Recommended)`: Full deterministic Vitest coverage across SQLite WAL/`secure_delete`/`UNIQUE COLLATE NOCASE`, `erasureEpoch` mid-turn races, `/api/health` `503` & PII-free telemetry, RU/EN boundary PII, inflected RU/EN ambiguous voice-delete confirm/cancel flows, LLM `429`/`500`/malformed JSON degradation, and `?parent` badge/timestamp UI tests.
    - `B`: Targeted unit tests for the new SQLite store, `erasureEpoch` race, health `503`, and basic PII/voice-delete cases alongside `npm test` and `npm run build`.
    - `C`: Full Vitest suite from Option A plus an updated live Playwright smoke run and fresh `?parent` screenshot verification.
  - Answer: A — Full deterministic Vitest coverage across SQLite WAL/`secure_delete`/`UNIQUE COLLATE NOCASE`, `erasureEpoch` mid-turn races, `/api/health` `503` & PII-free telemetry, RU/EN boundary PII, inflected RU/EN ambiguous voice-delete confirm/cancel flows, LLM `429`/`500`/malformed JSON degradation, and `?parent` badge/timestamp UI tests.

## 2. Product Brainstorm Decisions (`P1..P3`)

Initial HITL #2a stakeholder response (`P1=A; P2=A; P3=A`) confirmed PM's initial recommendations (`next` / `next` / `drop`). **Updated per Human CTO Directive:** all three brainstorm items (`P1`, `P2`, `P3`) are explicitly included in **`Now` (Pulled into Cycle `C-001` Sprint per Human CTO directive)** alongside `F-1..F-5`:

- **`P1` — Category Filter Chips on `?parent` (`+1 pt`):**
  - Decision: **`Now` (Pulled into Cycle `C-001` Sprint per Human CTO directive)** *(originally `next` under `B-008`)*. Adds filter chips (`All`, `Pets`, `Hobbies`, `Family`, `Favorites`, `General`) on `?parent` to filter displayed facts cleanly (`Select all` applies to visible filtered facts; batch delete and single delete operate cleanly on those).
- **`P2` — Live Storage Health Pill in `?parent` Header (`+0.5 pt`):**
  - Decision: **`Now` (Pulled into Cycle `C-001` Sprint per Human CTO directive)** *(originally `next` under `B-008`)*. Surfaces a subtle status pill in the `?parent` header backed by `GET /api/health` (`200 { ok: true, storage: "sqlite" }` vs `503` / offline).
- **`P3` — 30-Second Deferred-Commit Undo Grace Window:**
  - Decision: **`Now` (Pulled into Cycle `C-001` Sprint per Human CTO directive)** *(originally `drop` as server-side soft-delete)*. Implemented via a **client-side 30-second deferred-commit grace window (zero SQLite tombstones)**: for single-fact or batch (`Delete selected`) deletions on `?parent`, the UI queues a 30-second client-side grace window toast with `"Undo"` and `"Erase now"` buttons before sending the physical `DELETE /api/facts/:id` or `POST /api/facts/delete-batch` request to SQLite. Clicking `"Undo"` cancels the timer and restores the row(s) with zero SQLite requests; clicking `"Erase now"` or waiting 30s executes physical SQLite erasure immediately (and staging a new deletion flushes any prior pending undo item cleanly). `Delete all` (after the explicit `"Yes, erase all"` confirm dialog) cancels any pending undo timer and still executes physical erasure immediately.

## 3. Gray Areas Resolved

Per `Q1=A..Q5=A`, all six protocol, schema, and UI gray areas identified during scouting are locked:

1. **JSON-to-SQLite Transition & Ordering (`server/store.mjs`, per `Q2=A`):** Built-in `node:sqlite` (`DatabaseSync` with `PRAGMA journal_mode = WAL`, `PRAGMA secure_delete = ON`, `UNIQUE COLLATE NOCASE`, and `*.db*` gitignored) replaces `facts.json`. On boot, if the SQLite table is empty and a legacy `facts.json` exists, `FactStore` performs a one-time idempotent import in an ACID transaction and renames/marks the legacy file so physically deleted facts can never resurrect on restart. Reads return facts oldest-first.
2. **Mid-Utterance `erasureEpoch` Race (`server/memoryService.mjs`, per `Q3=A`):** A monotonic `erasureEpoch` counter increments on every `clear()` and every `deleteIds()` that physically deletes `>= 1` row. If `erasureEpoch` advances while `await llm.analyzeUtterance(...)` is in flight, all stale post-LLM `add` operations are dropped (`noop`) and stale delete matches for already-erased rows are skipped.
3. **Health Readiness vs. Fail-Open Child UX (`server/index.mjs`, per `Q4=A`):** `GET /api/health` executes `SELECT 1` through the `FactStore` port (`200 { ok: true, storage: "sqlite" }` vs `503 { ok: false, storage: "sqlite" }`). Memory APIs fail closed on SQLite outage, while the child voice session stays fail-open (voice chat works with the non-blocking offline banner).
4. **PII-Free `TelemetrySink` / `ErrorReporter` Granularity (`server/index.mjs`, per `Q4=A`):** `TelemetrySink` emits structured JSON (`requestId`, `op`, `status`, `latencyMs`, `addedCount`, `deletedCount`) for every `/api/*` request, and `ErrorReporter` logs scrubbed failure metadata only—strictly excluding child utterances, fact strings, emails, and `x-vibe-token` credentials.
5. **Category Taxonomy & Timestamp Presentation on `?parent` (`src/lib/types.ts`, `src/Parent.tsx`, `src/memory.css`, per `Q1=A`):** `ChildFact` carries a deterministic 5-category taxonomy (`Pets`, `Hobbies`, `Family`, `Favorites`, with `General` fallback for unclassified or migrated rows). Each row renders its category badge plus a localized short date/time `<time>` element (full ISO timestamp in `title` on hover), styled exclusively via `tokens.css` / `memory.css` variables (zero inline `style={{...}}`), preserving light/dark themes and keyboard focus indicators.
6. **Ambiguous Voice Deletion & RU/EN Boundary PII Verification (`server/memoryService.mjs`, per `Q5=A`):** Deterministic Vitest coverage verifies inflected RU/EN deletion phrasing, mixed confirm/cancel replies, boundary PII lookalikes (partial address/school/phone/surname vs safe facts), `<4`-char filler utterance filtering, and LLM `429`/`500`/malformed JSON degradation without modifying `worker/` or adding runtime dependencies.

## 4. Explicit Assumptions (`A1..A5` Confirmed)

- **A1:** SQLite implementation details (`node:sqlite` `DatabaseSync`, `PRAGMA` statements, SQL queries) stay strictly inside `server/store.mjs` behind the `FactStore` port and never leak into `server/memoryService.mjs` or `src/`.
- **A2:** The Cloudflare Worker (`worker/`) remains completely unmodified and zero new npm runtime dependencies are added to `package.json`.
- **A3:** Legacy modules outside the five `C-001` target areas are not refactored, and multi-child profiles, parent PIN protection, and CI/bundle overhauls remain strictly out of scope.
- **A4:** Parent UI enhancements in `src/Parent.tsx` and `src/memory.css` reuse existing `tokens.css` / `memory.css` custom properties with zero static inline `style={{...}}` attributes, preserving light/dark themes and keyboard focus visibility.
- **A5:** Server telemetry, error logs, and git history never expose plaintext child utterances, fact contents, or auth tokens, and `.gitignore` ignores `*.db*` (including `-wal` and `-shm` sidecar files).

## Autonomous PM Tech-Debt Triage

### Merged into Cycle `C-001` (`Now`)

- **`B-003` (`L-03` — Vendor-free `ErrorReporter` & `TelemetrySink` port, `2 pts`):** Synergistic with `F-3`. Delivered in `C-001` as a vendor-free, PII-free `TelemetrySink` / `ErrorReporter` port covering every `/api/*` route and scrubbed error capture alongside the live `SELECT 1` SQLite check on `GET /api/health`.
- **`B-010` (Product Expansion — Fact category badges & timestamps on `?parent`, `1 pt`):** Synergistic with `F-4`. Delivered in `C-001` using the locked 5-category taxonomy (`Pets`, `Hobbies`, `Family`, `Favorites`, `General` fallback) and localized `<time>` timestamps (full ISO on hover) via `tokens.css` / `memory.css`.
- **`B-011` (`TG-3` — LLM Fact Extraction, PII Filtering & Ambiguous Voice Delete tests, `1 pt`):** Synergistic with `F-5`. Delivered in `C-001` with full deterministic Vitest coverage for LLM extraction, RU/EN boundary PII, `<4`-char filler utterances, inflected RU/EN ambiguous voice-delete confirm/cancel cases, and LLM `429`/`500`/malformed JSON degradation.
- **`P1` (Product Expansion — Category Filter Chips on `?parent`, `+1 pt`):** **`Now` (Pulled into Cycle `C-001` Sprint per Human CTO directive)** — interactive filter chips (`All`, `Pets`, `Hobbies`, `Family`, `Favorites`, `General`) on `?parent`, scoping `Select all` and batch/single delete to visible filtered items.
- **`P2` (Product Expansion — Live Storage Health Pill in `?parent` Header, `+0.5 pt`):** **`Now` (Pulled into Cycle `C-001` Sprint per Human CTO directive)** — subtle header pill backed by `GET /api/health` (`200 { ok: true, storage: "sqlite" }` vs `503` / offline).
- **`P3` (Product Expansion — 30-Second Deferred-Commit Undo Grace Window):** **`Now` (Pulled into Cycle `C-001` Sprint per Human CTO directive)** — client-side 30s deferred-commit grace window toast (`"Undo"` / `"Erase now"`) for single-fact and `Delete selected` actions before physical `DELETE /api/facts/:id` or `POST /api/facts/delete-batch` (zero SQLite tombstones; `"Undo"` restores locally with zero API calls, `"Erase now"` or 30s expiry commits physically, and `Delete all` stays immediate after `"Yes, erase all"`).

### Kept Deferred in `BACKLOG` (`Next / Later` — Explicitly Excluded from PR Diff)

- **`B-001` (`L-01`, `1 pt`, `Next`):** `ws` dev/tooling advisory & CI `npm audit --audit-level=high` gate — orthogonal supply-chain task excluded from `C-001` PR diff.
- **`B-002` (`L-02`, `1 pt`, `Next`):** Reconciling pre-existing `docs/conventions.md` / `README.md` / `docs/pipeline.md` baseline drift unrelated to `C-001` memory features.
- **`B-004` (`L-04`, `2 pts`, `Later`):** Splitting legacy `>350 LOC` modules (`src/App.tsx`, `src/lib/pipeline/deepgramSession.ts`, `worker/index.js`) — excluded to avoid mass legacy refactors and keep `worker/` untouched.
- **`B-005` (`L-05`, `1 pt`, `Later`):** Adding JSDoc `checkJs` for `worker/` & `scripts/` and enabling `noUnusedLocals`/`noUnusedParameters` in `tsconfig.json` — orthogonal repo-wide tooling sweep.
- **`B-006` (`L-06`, `1 pt`, `Next`):** Scrubbing/hashing admin email & IP in `worker/signin.js:139` — excluded because `worker/` must remain completely untouched in `C-001`.
- **`B-007` (`L-07`, `1 pt`, `Later`):** Code-splitting `Admin` and `LipSyncBench` routes below Vite's `500 kB` chunk threshold — orthogonal bundle refactor outside `C-001`.
- **`B-008` (`3 pts`, `Next`):** Multi-child profiles & optional parent PIN protection — explicitly out of scope for `C-001` (`P1` and `P2`, originally anchored under `B-008`, were pulled into `Now` alongside `P3` per Human CTO directive).
- **`B-009` (`5 pts`, `Later`):** Target scale-up migration from local `FactStore` to managed Postgres / Cloudflare D1 and authenticated BFF — deferred beyond `C-001` local SQLite hardening.
