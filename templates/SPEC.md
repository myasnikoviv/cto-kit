# Product & Technical Specification

## 1. Goal & Context
- **Problem:** `<business problem>`
- **Primary Users:** `<user roles>`
- **Timebox / Mode:** `<configurable from projectProfile.timebox — e.g., Single-Session Spike / Sprint MVP / Production Release>`

## 2. Feature Decomposition
| Feature ID | Name | Surface (`backend/infra` \| `user-facing UI`) | Scope (`Now` \| `Next`) |
|---|---|---|---|
| **F-1** | `<core backend / API / domain feature>` | `backend/infra` | `Now` |
| **F-2** | `<user-facing screen / interaction feature>` | `user-facing UI` | `Now` |

## 3. Functional Requirements
- **FR-1 (`F-1`):** `<concrete observable behavior>`
- **FR-2 (`F-2`):** `<concrete observable behavior>`

## 4. Non-Functional Requirements (NFR)
- **Architecture & Deps:** `<module boundaries, runtime dependency constraints>`
- **Performance / Latency:** `<latency budgets, rendering invariants>`
- **Security & Privacy (PII):** `<validation, injection defense, data deletion/retention>`
- **Reliability & Fail-Mode:** `<fail-open / fail-closed, retry, timeout, idempotency>`
- **Accessibility & Themes *(Web UI)*:** `<keyboard focus, ARIA labels, light/dark token parity>`
- **Observability:** `<metrics, structured logs, token/cost tracking>`

## 5. User Journeys & Use Cases
- **UC-1 (`F-2` · Happy Path):**
  - **Actor:** `<user role>`
  - **Preconditions:** `<starting state>`
  - **Flow:** `<step 1 -> step 2 -> step 3>`
  - **Expected Outcome:** `<observable cross-screen / persisted result>`
- **UC-2 (`F-2` · Edge / Safety / Error Flow):**
  - **Actor:** `<user role>`
  - **Preconditions:** `<starting state>`
  - **Flow:** `<step 1 -> step 2>`
  - **Expected Outcome:** `<observable recovery / block / alert>`

## 6. UI & Screen Specification *(Required when `hasWebUi: true` and `uiScreensChanged !== false`)*
| Screen ID | Route / Entry | Interactive HTML Mockup (HITL Approved) | Key Controls & Layout Sections | Required UI States | Design-System Reuse Contract |
|---|---|---|---|---|---|
| **S-1** | `<route or query param, e.g., ?settings>` | `.cto-memory/reports/mockups/<screen-1>.html` | `<header, form inputs, primary/secondary actions, lists, confirm>` | `default`, `loading`, `empty`, `error`, `offline`, `degraded`, `confirm-delete` | `<existing CSS tokens/stylesheets to reuse; dedicated stylesheet, no ad-hoc inline styles>` |

## 7. Acceptance Criteria (Given / When / Then)
- [ ] **AC-1 (`FR-1`, `UC-1`):** **Given** `<precondition>`, **When** `<action>`, **Then** `<observable outcome>` → `<test/command>`
- [ ] **AC-2 (`FR-2`, `UC-2`):** **Given** `<...>`, **When** `<...>`, **Then** `<...>` → `<test/command>`

## 8. Edge Cases, Anti-Goals & Known Non-Guarantees (Limits)
- **Anti-Goals:** `<invariants, latency budgets, or UX behaviors that MUST NOT degrade>`
- **Edge Cases & Protocol/Streaming Realities:** `<partial/chunked delivery, order-of-arrival races, concurrent writes/resets, offline/degraded transitions>`
- **Hard Guarantees vs. Best-Effort Non-Guarantees:** `<explicitly name what is strictly guaranteed vs. reactive/best-effort — never present reactive checks as pre-delivery hard blocks>`

## 9. Out of Scope (Explicitly Deferred to Next / Later)
- `<what is intentionally deferred and why>`
