# Live E2E & Visual Acceptance Report (`G-4`, Cycle `C-001`)

## Verification Summary
- **Head Commit:** `a04d19f` (`cto/g1-baseline`)
- **Automated Suites:**
  - `npm test`: **33 / 33** test files (**348 / 348** tests) passed (`vitest run`).
  - `npm run build`: `tsc -b && vite build` passed (`✓ built in 1.08s`).
  - `node --test server/*.test.mjs`: **30 / 30** tests across **4 / 4** suites passed directly under Node (`server/persistence.test.mjs` 7, `server/memoryService.test.mjs` 10, `server/promptBuilder.test.mjs` 5, `server/server.test.mjs` 8).

## Use-Case Coverage (`UC-1..UC-5`)
- **UC-1 — PASS:** `server/persistence.test.mjs` (`H1`) and `server/server.test.mjs` (`H2` loopback Worker `/llm/v1/chat/completions` stub) verified `node:sqlite` (`WAL`, `PRAGMA secure_delete = ON`, `UNIQUE COLLATE NOCASE`), categorized fact persistence (`pets`, `hobbies`, `family`, `favorites`, `general`), one-time idempotent `facts.json -> facts.json.migrated` import, and oldest-first ordering across server restart.
- **UC-2 — PASS:** Playwright Chromium on `http://localhost:5173/voice-lab/?parent` against live Vite (`:5173`) and live SQLite `server/` (`:8788`) verified:
  - All 5 category pills (`Family`, `Pets`, `Hobbies`, `Favorites`, `General`) and `<time>` stamps (`B-010`, [parent-facts.png](screenshots/parent-facts.png));
  - Category filter chip `Pets (1)` narrowed rows and updated `Select all (0/1)`, then `All (5)` restored the full list (`P1`);
  - Clicking row `Delete` opened the 30s Undo banner (`Erasing 1 fact permanently in 30s.`), clicking `Undo` restored all 5 items with zero deletion, and clicking `Delete` -> `Erase now` physically erased `"Wants to be an astronaut"` leaving `All (4)` (`P3`, [parent-facts-dark.png](screenshots/parent-facts-dark.png));
  - `H1` unit tests verified monotonic `erasureEpoch` discards stale post-LLM `add` writes after concurrent `clear()`/`deleteIds()` (`server/memoryService.test.mjs`).
- **UC-3 — PASS:** `server/server.test.mjs` (`H2`) verified exact voice delete command via Worker LLM stub physically erases the SQLite row and increments `erasureEpoch`; `src/memory-session.test.tsx` verified `VoiceSession.stop()` -> `start()` reconnect with updated `systemPrompt`.
- **UC-4 — PASS:** `TG-3` (`B-011`) tests in `server/memoryService.test.mjs` and `server/server.test.mjs` verified inflected RU/EN ambiguous voice deletion, affirmative confirm vs cancel vs mixed negation conflict (`"да, не удаляй"` / `"yes, do not delete"`), partial disambiguation, RU/EN boundary PII filtering, and LLM `429`/`500`/malformed JSON/timeout degradation.
- **UC-5 — PASS:** `server/server.test.mjs` (`H2`) verified live `SELECT 1` `GET /api/health` (`200 { ok: true, storage: "sqlite" }` vs `503 { ok: false, storage: "sqlite" }`), fail-closed `503` on `/api/facts*`, and structured PII-free `TelemetrySink`/`ErrorReporter` JSON logs (`B-003`/`L-03`). Playwright verified live `SQLite: ready` header pill (`P2`, [parent-facts.png](screenshots/parent-facts.png)) and non-blocking Child offline banner ([child-offline.png](screenshots/child-offline.png)), with zero console errors.

## Visual Acceptance
- **Verdict:** **PASS** — Inspected [parent-facts.png](screenshots/parent-facts.png) (light mode) and [parent-facts-dark.png](screenshots/parent-facts-dark.png) (dark mode). Category pills, filter chips, `SQLite: ready` header badge, checkboxes, `<time>` stamps, and buttons align cleanly with `src/scene/tokens.css` variables and zero inline `style={{...}}`.
