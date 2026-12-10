# Zero-Context CTO Bar-Raiser Report — Cycle C-001 (Round 3)

- Verdict: APPROVE
- Blockers: 0
- Majors: 0
- Minors: 6
- Target Branch / Commit: `cto/g1-baseline` (`a04d19f`)

## 1. Independent Verification Checks Observed
- `git diff --stat main..a04d19f`: 42 files changed, 5802 insertions(+), 19 deletions(-); zero files tracked under `server/data/`.
- `git diff main..a04d19f -- worker/ src/scene/ package.json`: Zero diffs in `worker/` and `src/scene/`; `package.json` only adds `"server": "node server/index.mjs"` in `scripts`, keeping runtime `dependencies` strictly `["@elevenlabs/client", "react", "react-dom"]`.
- `git log main..a04d19f --oneline`: 11 commits (`035d0b1` .. `a04d19f`), plain imperative English commit subjects without prefixes or scopes.
- Module sizes: `server/index.mjs` (315), `server/llm.mjs` (130), `server/memoryService.mjs` (169), `server/promptBuilder.mjs` (113), `server/store.mjs` (325), `server/telemetry.mjs` (107), `server/textPolicy.mjs` (112), `server/locales/en.mjs` (41), `server/locales/ru.mjs` (40), `src/Parent.tsx` (319), `src/lib/persona.ts` (48), `src/lib/parentFacts.ts` (98), `src/lib/memoryClient.ts` (123), `src/lib/useMemorySync.ts` (208) — all new/edited production modules `<= 325 LOC <= 350 LOC`.
- `npm test` (`vitest run`): **33 passed (33) test files, 348 passed (348) tests**.
- `npm run build` (`tsc -b && vite build`): Exit `0`, `108` modules built in `1.03s`.
- `node --test server/*.test.mjs`: **30 passed, 0 failed** across 4 suites.

## 2. Detailed Findings

- **Blockers:** None.
- **Majors:** None.

### Minors (Follow-Up Backlog Candidates)
1. **`server/textPolicy.mjs:68-70, 97-101` — Minor:** Strip zero-width characters and apply `.normalize("NFKC")` inside `normalizeFact`/`isSafeFact` as defense-in-depth if an external LLM stub emits zero-width-split PII.
2. **`src/lib/parentFacts.ts:18-23`, `src/Parent.tsx:226` — Minor:** Format header storage health strings dynamically from `storageKind` when a second `FactStore` backend is introduced.
3. **`src/Parent.tsx:178-181` — Minor:** Pass `pending?.facts` as `restoreFacts` in `clearAllNow()` after `takePending()` on `503`/offline failure.
4. **`src/App.tsx:131-136` — Minor:** Sanitize candidate strings via `normalizeUntrustedText` when building `onAmbiguousDelete` confirmation prompts, and localize framing beyond English.
5. **`server/promptBuilder.mjs:39`, `src/lib/persona.ts:36` — Minor:** Slice Unicode code points (`Array.from`) instead of UTF-16 code units before truncation on emoji boundaries.
6. **`docs/adr/ADR-003-*.md:11`, `docs/SPEC.md:67-74`, `docs/ARCHITECTURE.md:81` — Minor:** Update pre-SQLite line references in `ADR-003:11` / `ARCHITECTURE.md:81` and check verified `SPEC.md` acceptance boxes.

## 3. Top 5 Risks / Watchlist
1. **[P0] Unverified live OpenRouter structured output & multilingual extraction (`server/llm.mjs:78-92`, `server/promptBuilder.mjs:43-70`):** Verify live RU + EN utterances against deployed Worker (`openai/gpt-4o-mini`) with active interview token before demo.
2. **[P1] `src/App.tsx` growth inside `LEGACY_LOC_ALLOWLIST` (`src/App.tsx:121-292`):** Extract reconnect queueing into a dedicated hook in future cleanup.
3. **[P1] Narrow headroom below 350 LOC ceiling (`server/store.mjs` 325, `src/Parent.tsx` 319, `server/index.mjs` 315):** Split helpers/subcomponents before adding v2 PIN/multi-child scope.
4. **[P2] Direct unit coverage for `server/llm.mjs` branches & deep-frozen `EXTRACTION_RESPONSE_FORMAT`.**
5. **[P2] Cross-process `FACT_CATEGORIES` parity test (`server/textPolicy.mjs` <-> `src/lib/parentFacts.ts`) & localized `onAmbiguousDelete` prompt.**
