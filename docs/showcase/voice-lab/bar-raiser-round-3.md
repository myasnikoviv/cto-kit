# Bar-Raiser Round 3 Audit & CTO-Approved Remediation — `cto/g1-baseline` vs `main`

- **Verdict:** `APPROVE`
- **Blockers:** `0`
- **Majors:** `0`
- **Prior Audits Summary:** Zero-context Rounds 1–3 caught and drove resolution of all blockers/majors before the CTO-approved final remediation pass on `ce9b944`.
- **Reviewer:** Zero-Context Principal Engineer Rounds 1–3 (`research`, `pro`) + Human CTO Remediation Sign-Off (`Option 1`)

## Round 3 Zero-Context Scores (`d01790f`)
- **Architecture:** `8 / 10`
- **Security / Privacy:** `8 / 10`
- **Reliability:** `7 / 10`
- **Testing:** `8 / 10`
- **Maintainability:** `7 / 10`

## Round 3 Majors Verified Fixed (Human CTO Selected Option 1)
1. **Stale `queuedReconnectFactsRef` surviving session termination (`src/App.tsx`):**
   -> Cleared `queuedReconnectFactsRef.current = null` on `onEnded` (non-reconnect), on stopping an active session, before starting via `memory.refresh()`, and on unmount; added guard in `reconnectFactsRef` when neither starting nor running; covered by regression test in `src/memory-session.test.tsx`.
2. **Passive ElevenLabs confirmation on ambiguous delete (`src/lib/pipeline/agentSession.ts`):**
   -> Added active `this.conversation?.sendUserMessage(...)` prompt trigger alongside `sendContextualUpdate` inside `AgentSession.askConfirmation` and verified in `src/lib/pipeline/agentSession.test.ts`.
3. **Cross-tab `?parent` deletion syncing active `VoiceSession` (`src/lib/useMemorySync.ts`):**
   -> Extended `refresh({ notifyIfRemoved: true })` on `pageshow` / `visibilitychange` to invoke `onFactsDeleted(list)` when any cached fact ID was erased in another tab, covered by regression test in `src/memory-session.test.tsx`.
4. **Russian inflected PII cases & `extractJsonObject` error classification (`server/memoryService.mjs`, `server/llm.mjs`):**
   -> Updated PII regexes to match Russian inflected forms (`улицу/улице`, `школу/школе`, `фамилию/фамилии`, etc.) and caught `JSON.parse` errors inside `extractJsonObject` so invalid JSON classifies as `"invalid_json"`; added Russian inflected PII assertions in `server/memoryService.test.mjs`.

## Remaining Non-Blocking Minors (Tracked for Post-Release Backlog)
- Compound single-utterance replace (`"Forget X, remember Y"`) prioritizes immediate hard-delete over simultaneous add in the same turn.
- Error-recovery `Delete all` on HTTP 500 corrupt-JSON listing deletes immediately without secondary confirm dialog.
- Legacy `App.tsx` (`480 LOC`) / `deepgramSession.ts` (`386 LOC`) sit under frozen allowlist rather than separate extracted helper modules.
- HTTPS deployed SPA (`https://unimatch-hiring.github.io`) connecting to local HTTP `127.0.0.1:8788` assumes local HTTP or Chromium Private Network Access allowance.

## Top 5 Production-Readiness Risks
1. Unauthenticated `?parent` and local loopback HTTP endpoints rely on explicit v1 local single-family trust boundary (`127.0.0.1:8788`).
2. LLM fact extraction and voice delete-intent matching depend on active `vibeToken` quota and upstream Worker `/llm/v1/chat/completions` availability (mitigated via fail-open voice chat and manual `?parent` deletion).
3. Local single-file `facts.json` (`server/store.mjs`, 50-fact cap) does not synchronize across separate physical devices without swapping `FactStore` to Postgres/D1.
4. Mid-session voice deletion incurs a brief WebRTC/WebSocket reconnect to refresh `SYSTEM_PROMPT` on session start.
5. Ambiguous/compound spoken phrases rely on LLM semantic classification + explicit `"yes"` confirmation fallback before bulk erasure.
