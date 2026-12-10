# Bar-Raiser Round 1 Audit — `cto/g1-baseline` vs `main`

- **Verdict:** `REJECT`
- **Blockers:** `3`
- **Majors:** `4`
- **Minors:** `4`
- **Reviewer:** Zero-Context Principal Engineer (`research`, `pro`)
- **Commit Audited:** `4c9a169`

## Scores
- **Architecture:** `7 / 10`
- **Security / Privacy:** `5 / 10`
- **Reliability:** `5 / 10`
- **Testing:** `6 / 10`
- **Maintainability:** `7 / 10`

## Blockers Found & Remediation Planned
1. **Stale facts cache in `App.tsx` & pre-LLM snapshot in `memoryService.mjs`:** `toggleConversation` starts sessions from initial-mount `factsRef` without refreshing, and `memoryService.mjs` returns pre-LLM `existingFacts` after async LLM calls, risking resurrection of facts hard-deleted via `?parent`.
   -> Fix: await `memory.refresh()` before `startWithFacts` (with fail-open fallback) + refresh on `pageshow`/`visibilitychange`; re-read `await store.list()` after `llm.analyzeUtterance`.
2. **`?parent` light-mode contrast failure:** `Parent.tsx` used `.panel` (`--rack` `#151b24` + `--rack-ink` `#e6edf3`) while `.parent-row`, `.parent-confirm`, `.parent-select-all`, and `.parent-muted` used theme-adaptive `--field` (`#eef1f6` in light mode) and `--ink` (`#10151c`).
   -> Fix: use theme-adaptive `.parent-card` (`--panel`, `--edge`, `--ink`) instead of `.panel` and set explicit `color: var(--ink)` on `.parent-row` and `.parent-confirm`.
3. **Ambiguous voice delete (`FR-3` / `UC-4`) never notifies active assistant & `pendingDeleteRef` never expires with loose `AFFIRMATIVE_RE`:** Toast vanished in 5s without expiring `pendingDeleteRef`, and loose `/\bok\b/i` or missing `not` caused accidental bulk erasures.
   -> Fix: add optional `notifyContext?(text)` on `VoiceSession` (`sendContextualUpdate` / `injectAgentMessage`), expire `pendingDeleteRef` alongside 15s confirm toast & clear on non-ambiguous outcomes, tighten `AFFIRMATIVE_RE`/`NEGATIVE_RE`, and forward `pendingDeleteIds` to LLM for partial disambiguation (`"delete X, not Y"`).

## Majors Found & Remediation Planned
4. **Reconnect drops concurrent deletes, keeps `reconnectingRef` armed across `startWithFacts`, lacks `setStarting(true)`, and `useMemorySync` lacks serialization.**
5. **`Parent.tsx` shows `"No stored facts about the child."` while offline and does not auto-refresh on 404 delete races.**
6. **`server/index.mjs` parses `req.url` outside `try/catch` and `store.clear()` fails on corrupted `facts.json` or leaves orphaned `.tmp` files.**
7. **Deterministic PII guard in `server/memoryService.mjs` misses multi-word streets, named schools, and full surnames.**

## Minors Found & Remediation Planned
8. **Docs drift & `.cto-memory/` path references in `docs/adr/*`, `docs/SPEC.md`, `docs/ARCHITECTURE.md`, `README.md`; `WORKER_URL=""` handling; double `GET /api/facts` on mount.**
9. **Remove `https://unimatch-screening.github.io` from `DEFAULT_PUBLIC_ORIGINS`.**
10. **Include `server/*.mjs` in `src/architecture.test.ts` static checks.**
11. **Add missing edge-path tests across `server/`, `parent.test.tsx`, `memory-session.test.tsx`, and pipeline session tests.**

## Top 5 Production-Readiness Risks
1. Legal non-compliance via stale fact recall across open/bfcache tabs or concurrent `?parent` deletions.
2. Unreadable `?parent` management UI in default Light Mode.
3. Unintended child-data wipe on casual `"ok"` / `"sure"` when pending confirmation stays armed.
4. Silent stale prompt on rapid consecutive voice deletions or early reconnect drop.
5. Local `server/` crash on malformed `req.url` or failed clear on corrupted `facts.json`.
