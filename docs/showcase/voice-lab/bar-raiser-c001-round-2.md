# Zero-Context CTO Bar-Raiser Report — Cycle C-001 (Round 2)

- Verdict: APPROVE
- Blockers: 0
- Majors: 0
- Minors: 5
- Target Branch / Commit: `cto/g1-baseline` (`1b3068a`)

## 1. Independent Verification Checks Observed
- `git diff --stat main..1b3068a`: 39 files changed, 5488 insertions(+), 19 deletions(-); working tree clean.
- `git diff main..1b3068a -- worker/ src/scene/ package.json`: Zero changes in `worker/` and `src/scene/`; `package.json` only adds `"server": "node server/index.mjs"` in `scripts`, keeping `dependencies` strictly `["@elevenlabs/client", "react", "react-dom"]`.
- `git log main..1b3068a --oneline`: 9 commits (`035d0b1` .. `1b3068a`), plain imperative subjects without `feat:`/`fix:` prefixes or scopes.
- Module sizes: `server/index.mjs` (316), `server/llm.mjs` (155), `server/memoryService.mjs` (158), `server/store.mjs` (328), `server/telemetry.mjs` (104), `server/textPolicy.mjs` (110), `server/locales/en.mjs` (41), `server/locales/ru.mjs` (40), `src/Parent.tsx` (319), `src/lib/parentFacts.ts` (98), `src/lib/memoryClient.ts` (124), `src/lib/useMemorySync.ts` (208) — all production JS/TS modules `<= 328 LOC`.
- `npm test` (`vitest run`): **31 passed (31) files, 339 passed (339) tests** (`3.99s`), including `src/architecture.test.ts` (6/6), `src/scene/render-count.test.tsx` (2/2), `src/parent.test.tsx` (9/9), `src/memory-session.test.tsx` (8/8), `server/memoryService.test.mjs` (10/10), `server/persistence.test.mjs` (7/7), `server/server.test.mjs` (8/8).
- `npm run build` (`tsc -b && vite build`): Exit `0`, `108` modules transformed (`dist/assets/index-CMa_Dr8I.js 740.34 kB`), built in `1.08s`.
- `node --test server/*.test.mjs`: **25 passed, 0 failed** across 3 suites (`346.68ms`).

## 2. Detailed Findings

- **Blockers:** None.
- **Majors:** None.

### Minors (Optional Follow-ups)
1. **`docs/adr/ADR-003-*.md:11`, `docs/ARCHITECTURE.md:59`, `docs/SPEC.md:67-74` — Minor:** Update stale pre-SQLite/pre-`TextPolicy` wording in `ADR-003:11` / `ARCHITECTURE.md:59` and check verified `SPEC.md` acceptance criteria checkboxes.
2. **`server/index.mjs:90-97` — Minor:** Forward optional `textPolicy` in `createMemoryServer` options into `createMemoryService({ store, llm, textPolicy })`.
3. **`src/Parent.tsx:178-181` — Minor:** Preserve or reload staged `pending` restore list if `Delete all` fails (`503`/offline) immediately after `takePending()`.
4. **`server/locales/ru.mjs:34-35` & `server/locales/en.mjs:37` — Minor:** Support dot-without-space (`"ул.Ленина"`), `"лицеем"`, `"переулков"`, and narrow capitalized `High`/`Middle` school lookalikes.
5. **`server/llm.mjs:129-149` — Minor:** Map `SyntaxError` on malformed HTTP-200 JSON responses to `"invalid_json"` instead of `"network_error"`.

## 3. Top 5 Risks / Watchlist
1. **[P2] Post-LLM `erasureEpoch` check-then-write microtask gap (`server/memoryService.mjs:93-148`, `server/store.mjs:204-235`):** Add optional `expectedEpoch` check directly inside `FactStore.addMany` transaction for multi-writer/concurrent resolution safety.
2. **[P2] Oversized request stream draining after `413` (`server/index.mjs:39-49`):** Destroy/close oversized streams promptly if exposed beyond localhost.
3. **[P2] Stateful custom-locale `RegExp` flags (`server/textPolicy.mjs:16-28`):** Strip `g`/`y` flags when accepting external third-party locale packs.
4. **[P2] `deriveLoadState` mapping non-503 `/api/health` errors (`src/lib/parentFacts.ts:68-87`):** Distinguish `503` degraded vs `404` stale-server mismatch.
5. **[P2] `store.close()` draining queued tasks (`server/store.mjs:306-311`):** Await queued operations before closing `DatabaseSync` on `SIGTERM`.
