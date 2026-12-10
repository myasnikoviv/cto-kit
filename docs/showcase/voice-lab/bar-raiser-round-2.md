# Bar-Raiser Round 2 Audit — `cto/g1-baseline` vs `main`

- **Verdict:** `CONDITIONAL`
- **Blockers:** `0`
- **Majors:** `3`
- **Minors:** `8`
- **Reviewer:** Zero-Context Principal Engineer Round 2 (`research`, `pro`)
- **Commit Audited:** `c22197c`

## Scores
- **Architecture:** `8 / 10`
- **Security / Privacy:** `6 / 10`
- **Reliability:** `7 / 10`
- **Testing:** `8 / 10`
- **Maintainability:** `7 / 10`

## Majors Found & Round 3 Self-Healing Plan
1. **Cyrillic `\b` word-boundary failure (`server/memoryService.mjs`):** JavaScript `\b` is ASCII-only (`\w`), silently failing Cyrillic PII patterns and Cyrillic negations (`нет`, `не удаляй`).
   -> Fix with Unicode word boundaries `(?<![\p{L}\p{N}_])` / `(?![\p{L}\p{N}_])` + `/u` flag and add Cyrillic PII + negation unit tests.
2. **Deepgram `notifyContext` meta-instruction TTS & 15s toast timer wiping `pendingDeleteRef`:** `DeepgramSession.injectAgentMessage` speaks the prompt string aloud, and the 15s visual toast timer erased `pendingDeleteRef` prematurely.
   -> Replace `notifyContext` with child-facing `askConfirmation?(question)` (wrapped cleanly for ElevenLabs `sendContextualUpdate` and spoken naturally for Deepgram `injectAgentMessage`), and decouple `pendingDeleteRef` onto a 60s expiry timer independent of the visual toast.
3. **`toggleConversation()` drops `queuedReconnectFactsRef` during startup overlap (`src/App.tsx`):**
   -> Drain `queuedReconnectFactsRef` via a shared `drainQueuedReconnects()` helper immediately after `await startWithFacts(...)` inside `toggleConversation()`, plus add startup/delete overlap test.
