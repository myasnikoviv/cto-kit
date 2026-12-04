# Stack Architecture Best Practices: TypeScript / Node.js / React

## 1. TypeScript & Domain Design
- **Strict Type Safety:** `strict: true`, ban `any` in public contracts (use `unknown` + type guards / boundary parsers).
- **Discriminated Unions:** model state machines with tagged unions (`{ status: "idle" } | { status: "ready"; data: T } | { status: "error"; error: string }`) instead of boolean flag bags.
- **Ports & DI:** inject dependencies (Repository, LLMClient, TelemetrySink) via constructors/factories; avoid hidden-I/O singletons.

## 2. Node.js Backend
- **Thin HTTP/Transport Layer:** routers parse/validate input, call a domain/application service, and map results to HTTP status codes. No business rules or SQL inside route handlers.
- **Minimal Dependencies:** Node 20+ provides built-in `node:http`, `node:test`, and (in Node 22+) `node:sqlite` — reuse existing repo frameworks or built-ins instead of adding unnecessary ORMs/middleware.
- **Resilience:** enforce `AbortSignal.timeout(...)` on all external HTTP/LLM calls, handle `SIGINT`/`SIGTERM` graceful shutdown, and close connections cleanly.

## 3. React / Frontend
- **Presentation ≠ Logic ≠ Transport:** UI components do not couple to raw API/WebSocket/SDK internals; communicate via hooks, adapters, or an `EventBus`.
- **High-Frequency State:** 60–100 Hz data (canvas streams, animations, progress bars) lives in `useRef` + `requestAnimationFrame`, **never** in `useState` (zero renders per frame).
- **Stale Async Guard:** guard against unmount and double-clicks using generation counters / abort controllers.
