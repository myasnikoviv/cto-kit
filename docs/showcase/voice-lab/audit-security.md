# Security, Privacy & AI Boundaries Audit — voice-lab

## 1. Executive Summary
- **Baseline:** All 26 Vitest files (294 tests, including Worker security & origin isolation tests) and `tsc -b && vite build` pass.
- **Supply Chain:** `npm audit --audit-level=high` flags 1 high-severity advisory in `ws` (`8.0.0 - 8.22.2`, `GHSA-37g9-w4hg-h9qr`, fix available via `npm audit fix`).
- **Architecture & Trust Boundaries:** Worker separation of `ALLOWED_ORIGINS` vs `PREVIEW_ORIGINS` (blocking `/admin/*` on previews), non-extractable WebCrypto keys in IndexedDB, atomic `AddressGuard` & `LlmBudget` Durable Objects, and `zizmor`/`harden-runner` CI hardening are strong. Key gaps are supply-chain audit gating, Worker JS type-checking, client observability/error-reporting ports, and documentation of AI proxy tokenomics/guardrails.

## 2. Authentication, Origin Isolation & Secret Containment
- **Worker Secrets (`worker/wrangler.toml`, `worker/index.js`):**
  - Provider secrets (`ELEVENLABS_API_KEY`, `DEEPGRAM_API_KEY`, `OPENROUTER_API_KEY`, `ADMIN_TOKEN`, `SLACK_BOT_TOKEN`) are bound via `wrangler secret put` and never pass through GitHub Actions or client bundles.
  - Candidate keys (`vibe_<48-hex>`) live in `KEYS` KV with mandatory TTL (`MIN_TTL_SECONDS = 60`, `DEFAULT_TTL_HOURS = 4`, `MAX_TTL_HOURS = 24`) and per-key `engine` + `budgetUsd`.
  - Admin endpoints (`/admin/*`) strictly require `ALLOWED_ORIGINS` (excluding `PREVIEW_ORIGINS`, `localhost` arbitrary ports, and `Origin: null`) plus Slack 8-digit code verification (`AddressGuard` DO: `MAX_TRIES = 5`, `CODE_TTL_MS = 10m`, `CODES_PER_DAY = 10`, `KEYS_PER_HOUR = 30`).
- **Client Storage (`src/lib/tokenStore.ts`):**
  - Stores candidate and admin tokens encrypted via AES-GCM with a non-extractable `CryptoKey` handle in IndexedDB (`voice-lab`). Mitigates offline DB theft; XSS containment relies on static hosting and preview isolation on a separate Public Suffix origin (`unimatch-screening.github.io`).
- **Gap (`worker/index.js` & `scripts/`):**
  - `ALLOWED_ORIGINS` and `DEFAULT_WORKER_URL` hardcode upstream org domains (`unimatch-hiring.github.io`, `voice-lab-token-minter.shupilkin.workers.dev`), which is expected for upstream but requires explicit configuration when deploying a fork.

## 3. Privacy & Data Handling
- **Voice & Transcripts:** Live audio flows directly from browser to ElevenLabs or Deepgram using short-lived tokens; no audio passes through `worker/`. Transcripts stay in client memory unless `?record` is explicitly enabled to download a local JSON fixture.
- **Worker Logging (`worker/index.js`, `worker/signin.js`):**
  - `logRefusal` logs only `{ reason, path (masked /admin/keys/:id), origin, method }` without tokens or IPs.
  - Note: `signin.js:139` logs `{ email, ip, reason }` via `console.warn("signin code refused", ...)` on rate-limited/capped admin sign-in attempts — admin email/IP appears in Cloudflare Workers Logs (PII consideration if logs are exported broadly).

## 4. AI Pipeline Separation, Resilience & Tokenomics
- **Frontend Pipeline (`src/lib/pipeline/`):**
  - `VoiceSession` interface (`session.ts`) cleanly decouples `App.tsx` and `src/scene/*` from `@elevenlabs/client` (`AgentSession`) and Deepgram WebSocket (`DeepgramSession`).
  - `src/architecture.test.ts` now deterministically enforces that `src/scene/*` never imports `src/lib/pipeline/*`.
- **LLM Proxy & Tokenomics (`worker/llm.js`):**
  - Restricts `LLM_MODELS` to 5 cheap models, caps `LLM_MAX_TOKENS = 1024` and `MAX_BODY_BYTES = 64_000`, strips unapproved fields (`models`, `plugins`, `web_search_options`, `stream`), reserves worst-case cost at `CEILING_USD_PER_TOKEN = 10 / 1_000_000` in `LlmBudget` DO, and settles actual spend afterward.
  - **Gap:** While `worker/llm.js` implements strong proxy-level budget & field filtering, there is no shared client/server telemetry or structured error-reporting port (`ErrorReporter` / `TelemetrySink`), and `docs/pipeline.md` does not yet document the LLM proxy tokenomics and model-routing contract.

## 5. Findings Summary (Linked to `ledger.json`)
- `L-01` (Medium, `Supply Chain & CI`): `ws` high-severity advisory (`GHSA-37g9-w4hg-h9qr`) and lack of `npm audit` gate in `ci.yml` → `B-001`.
- `L-02` (Medium, `Documentation & Context`): `docs/conventions.md` vs `Mouth.tsx` `mouth*` import drift, missing `src/bench/` & `scripts/` in `README.md`, and undocumented `/llm/v1/*` proxy architecture in `docs/pipeline.md` → `B-002`.
- `L-03` (Medium, `Observability & Error Reporting`): No vendor-free `ErrorReporter` / `TelemetrySink` port for runtime/session failures → `B-003`.
- `L-04` (Low, `Architecture & SRP`): 3 pre-existing production modules exceed 350 LOC (`src/App.tsx`, `src/lib/pipeline/deepgramSession.ts`, `worker/index.js`) → `B-004`.
- `L-05` (Low, `Type Safety & Tooling`): `worker/` and `scripts/` have no static type/JSDoc check in `tsc -b`, and `tsconfig.json` has `noUnusedLocals`/`noUnusedParameters: false` → `B-005`.
- `L-06` (Low, `Privacy & Logging`): `worker/signin.js:139` logs raw admin `email` and `ip` in `console.warn` on refused sign-in codes → `B-006`.
- `L-07` (Low, `Performance & Bundle`): `vite build` emits a `724.46 kB` main JS chunk (> 500 kB Vite warning) → `B-007`.
