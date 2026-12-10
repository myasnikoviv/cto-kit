# Security & Red-Team Audit Report (`G-4`, Cycle `C-001`)

- **Verdict:** **PASS** (`Blockers: 0`, `Majors: 0`)
- **Target Branch / Commit:** `cto/g1-baseline` (`a04d19f`)

## Checks Performed
1. **Worker & Scene Isolation (`worker/` & `src/scene/` untouched):**
   - `git diff main -- worker/ src/scene/` is 0 lines — no Worker secrets, CORS rules, Durable Object limits, or rendering modules were altered.
   - `src/architecture.test.ts` confirmed boundary rules and zero hardcoded credentials or token logging across `src/`, `worker/`, and `scripts/`.
2. **Physical SQLite Disk Erasure & File Permissions (`TG-1`, `node:sqlite`):**
   - `server/store.mjs` configures `PRAGMA journal_mode = WAL`, `PRAGMA secure_delete = ON`, restricts directories to `0o700` and DB files to `0o600`, executes `PRAGMA wal_checkpoint(TRUNCATE)` on `deleteIds`/`clear` so deleted child facts are overwritten rather than retained in free pages/WAL frames, and renames any imported `facts.json` to `facts.json.migrated` inside an ACID transaction so erased facts never resurrect across restarts.
   - Client-side 30s Undo (`P3`) keeps facts visually pending only in browser memory; physical erasure still uses zero-tombstone `DELETE /api/facts/:id`, `POST /api/facts/delete-batch`, or immediate `DELETE /api/facts`.
3. **`erasureEpoch` Race Protection:**
   - Monotonic `erasure_epoch` persisted in SQLite `meta` increments on `clear()` and non-empty `deleteIds()`.
   - `server/memoryService.mjs` captures `epochBefore` prior to `await llm.analyzeUtterance(...)` and checks it before writing: if `store.erasureEpoch() !== epochBefore`, stale post-LLM `add` mutations return `status: "noop"` and already-erased delete targets are skipped (`server/memoryService.test.mjs`).
4. **PII-Free `TelemetrySink` / `ErrorReporter` (`B-003`, `L-03`):**
   - `server/telemetry.mjs` and `server/index.mjs` emit bounded JSON telemetry (`requestId`, `op`, `status`, `latencyMs`, `addedCount`, `deletedCount`, `errorCode`) and explicitly verify in `server/server.test.mjs` and `server/persistence.test.mjs` that child utterances, stored facts, emails, and `x-vibe-token` never appear in stdout/stderr logs or error payloads.
5. **RU/EN Boundary PII & LLM Degradation Boundaries (`B-011` / `TG-3`):**
   - `server/memoryService.mjs` filters RU/EN boundary PII (`улице`/`проспекте`/`школе №`/`фамилия`, street/email/phone/surname/full-name) while preserving benign preferences (`"Likes school"`, `"Likes Sesame Street"`, `"Name is Leo"`), safely handles mixed confirm/cancel negations (`"да, не удаляй"`), and rejects hallucinated `deleteIds`.
6. **HTTP Input, CORS & Health Fail-Closed Boundaries:**
   - `server/index.mjs` enforces `32_768`-byte request caps (`413`), strict JSON validation (`400`), localhost/Pages origin allowlisting (`403`), live `SELECT 1` `/api/health` (`200` vs `503`), and `503` on storage failure for `/api/facts*`.
7. **Prompt-Injection Isolation & Untrusted Data Sanitization (`T-039`):**
   - `server/promptBuilder.mjs` (`PROMPT_VERSION = "memory-extract-v2"`) and `src/lib/persona.ts` (`PROMPT_VERSION = "voice-persona-v2"`) sanitize untrusted facts and child utterances via `normalizeUntrustedText` (`NFKC` -> zero-width `[\u200B-\u200D\uFEFF]` to `""` -> strip `<>` -> replace ASCII controls with spaces -> collapse whitespace) and wrap untrusted data in `<untrusted_input>` / `<child_memory_facts>` delimiters while enforcing strict `json_schema` `response_format` (`server/promptBuilder.test.mjs`, `src/lib/persona.test.ts`).
