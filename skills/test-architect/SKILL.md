---
name: test-architect
description: Dedicated QA & Test Strategy Architect skill: audit existing test suites for blind spots and edge-case gaps, design zero-key synthetic media/API E2E harnesses (e.g. fake mic/camera streams, synthetic audio/file generators, local contract-stub servers), build a multi-layer edge-case matrix, and lock verification-plan.json before G-3 or as a standalone audit.
---

# Test Strategy & QA Architecture Skill (`test-architect`)

## Goal
Prevent shallow "happy-path mocked unit tests" and unverified external boundaries by running a **dedicated, focused Test Strategy & Edge-Case Audit pass** — either inside `G-2` (after `docs/SPEC.md` and `docs/ARCHITECTURE.md` are drafted, before `G-3` builders start) **or standalone** on an existing codebase/branch to uncover test gaps and design realistic E2E harnesses.

## Input
- `docs/SPEC.md` (`F-*`, `FR-*`, `NFR-*`, `UC-*`, `AC-*`), `docs/ARCHITECTURE.md`, `.cto-memory/shared/contracts.md`, `.cto-memory/shared/project-context.md`
- Existing test files (`*.test.*`, `*.spec.*`, `e2e/`, `tests/`), CI workflows (`.github/workflows/*`), and runtime entry points (`src/`, `server/`, `worker/`, `scripts/`).

## Four Mandatory QA Architecture Audits

### 1. Existing Test Suite Gap Audit (`existingTestGaps[]`)
Inspect the repository's existing tests (both unit and integration/E2E) and identify concrete blind spots:
- Uncovered negative paths, boundary values, race conditions, concurrency/double-submit bugs, storage corruption/quota limits, timeout/abort handling, and reload/cross-tab state drift.
- Over-mocked tests that mock away the exact contract or lifecycle they claim to verify (e.g., mocking a full session wrapper or HTTP client without asserting wire payloads or error propagation).
- Flaky wall-clock or nondeterministic assertions.
- Record each gap with `id` (`TG-1..N`), `area`, `existingCoverage`, `missingEdgeCase`, `severity` (`high` | `medium` | `low`), and `recommendedLayer` (`unit` | `component` | `integration` | `visual` | `browser-synthetic-media-e2e` | `adversarial`).

### 2. Boundary & Synthetic Input Harness Discovery (`syntheticHarnessProposals[]`)
Inventory every real-world external or hardware boundary the application touches — **especially when paid third-party API keys or physical hardware are unavailable in CI/local runs** — and design concrete, zero-key, offline-capable E2E harnesses:
- **Microphone / Audio / Speech Input:** Chromium/Playwright fake media stream flags (`--use-fake-device-for-media-stream`, `--use-file-for-fake-audio-capture=<wav>`), paired with deterministic local synthetic audio fixture generation (e.g., OS TTS / local speech generator + `ffmpeg` PCM/WAV encoding) and optional local STT/transcript round-trip verification.
- **Camera / Video / File Upload:** fake video capture (`--use-file-for-fake-video-capture=<y4m>`) or generated binary fixtures.
- **External APIs / WebSockets / WebRTC / LLMs:** local loopback contract-stub HTTP/WebSocket server validating real wire payloads, timeouts (`504`), rate limits (`429`), and malformed JSON responses — NOT silent downgrade to unit mocks.
- **Timers / Clocks / Schedules:** deterministic accelerated clock or Playwright `page.clock` fast-forward.
- **Network / Storage Faults:** Playwright route interception (`503`, offline, latency injection) and corrupted/full `localStorage`/`IndexedDB` seeds.
- Record each proposal with `id` (`H1..Hn`), `title`, `targetBoundary`, `mechanism`, `zeroKeyCompatible` (`boolean`), `commandOrEntrypoint`, `artifactsProduced[]` (screenshots, videos, JSON evidence), `effortDelta`, and `recommendedDecision` (`now` | `next` | `drop`).

### 3. Multi-Layer Edge-Case Matrix (`edgeCaseMatrix[]`)
Map every `UC-*` and critical system invariant across the testing pyramid (`unit`, `component`, `integration`, `visual`, `e2e`, `adversarial`) so each layer verifies what it is best suited for:
- **Unit:** pure domain logic, parsers, normalizers, state machines, boundary math (`<15 ms`).
- **Component / Widget:** UI state transitions, keyboard navigation, a11y, error banners.
- **Integration:** adapter wiring, crypto/storage persistence, timeout propagation, entry-point mounting.
- **Visual:** dark/light theme contrast, responsive layout, zero broken overlays (screenshots).
- **Real Browser / Synthetic-Media E2E:** end-to-end user journeys (`live-sandbox`, `browser-synthetic-media-e2e`, `browser-fixture-replay`, `local-contract-stub`) with 0 console errors and real PNG screenshots.
- **Adversarial / Negative:** injection, homoglyphs, malformed payloads, brute-force lockouts, double-click races.

### 4. Ticket & Evidence Accountability (Never Hang in Mid-Air)
- Write or update `.cto-memory/reports/verification-plan.json` (`authoredBy: "test-architect"`) validated by `scripts/verification-plan.mjs`.
- Optionally pause for stakeholder / Human CTO sign-off via:
  ```bash
  node .cto-kit/scripts/cto-flow.mjs request-hitl G-2 --kind test-plan --brief-file .cto-memory/reports/verification-plan.json --summary "..." --context-brief "..."
  ```
- Immediately materialize approved `Now` harnesses & `high`-severity test gaps into `G-3` (`TODO`) tickets and deferred `Next` / `medium`/`low` items into `BACKLOG` tickets via:
  ```bash
  node .cto-kit/scripts/cto-flow.mjs materialize-test-plan --brief-file .cto-memory/reports/verification-plan.json
  ```
  *(Pass `--standalone` when running a standalone audit outside an active `G-2` flow.)*
- Every `G-3` builder ticket implements its assigned harness/gap tests, and at `G-4`, every `UC-*` result and real screenshot MUST be recorded in `.cto-memory/reports/e2e-evidence.json` and `.cto-memory/reports/e2e-report.md` (zero silent downgrade).
