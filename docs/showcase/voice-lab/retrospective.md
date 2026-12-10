# Milestone Retrospective (`G-4`, Cycle `C-001`)

## What Went Well
- Using Node's built-in `node:sqlite` (`DatabaseSync` on Node 24/26) eliminated any external native addon build steps or runtime dependencies while delivering genuine `WAL` durability, `PRAGMA secure_delete = ON` byte-zeroing, and `UNIQUE COLLATE NOCASE`.
- Modelling `erasureEpoch` strictly inside `FactStore` + `memoryService.mjs` closed the in-flight LLM vs parent-delete race cleanly without complex distributed locks.
- Implementing P1 (category filter chips), P2 (live SQLite health pill), and P3 (30s client-side deferred-commit Undo banner) purely on top of existing endpoints kept `worker/`, `src/scene/*`, and SQLite tombstone-free semantics 100% intact.

## Friction & Lessons Learned
- `server/*.test.mjs` needed to run cleanly under BOTH Vitest (jsdom default in `vite.config.ts`) and `node --test`; standardizing on `// @vitest-environment node` at line 1 plus conditional `vitest`/`node:test` import resolved runner divergence cleanly.
- Keeping `src/Parent.tsx` under 350 LOC alongside P1/P2/P3 UI controls benefited immediately from extracting pure presentation helpers into `src/lib/parentFacts.ts` (98 LOC).

## Carried Forward to Backlog
- `B-001`, `B-004..B-008`, `B-009` remain intentionally deferred; `B-003`, `B-010`, and `B-011` (`TG-3`) are closed in `C-001`.
