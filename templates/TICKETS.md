# Execution Tickets

> **Deterministic Sizing Rubric (Story Points — Fibonacci):**
> - **1 pt (XS):** 0–2 occurrences, 1–2 files, no schema/API changes (e.g., ATL rule, config flag).
> - **2 pts (S):** 3–10 occurrences or 2–4 files, single module/endpoint + behavioral tests.
> - **3 pts (M):** 11–30 occurrences or 4–8 files, new port + adapter + integration/eval tests.
> - **5 pts (L):** multi-surface feature (DB/persistence + backend + UI + AI guardrails).
> - **8 pts (XL):** 30+ occurrences or cross-cutting refactor — **must be split** into 1–3 pt cards before starting.

## Now (In Scope)

### T-01: `<Ticket Title>` `[1 pt]`
- **Stream:** `Stream A` (can run in parallel with: `T-02`)
- **Blast Radius:** `<e.g. 2 files, 0 schema changes>`
- **Owned Files:** `<exact list of directories/files>`
- **Contract / Inputs:** `<reference to interface in ARCHITECTURE.md or LEDGER.md>`
- **Acceptance Criteria:**
  - [ ] `<criterion 1>`
  - [ ] Test fails when the change is reverted
- **Verification Commands:**
  - `<e.g., npm test -- path/to/test && npm run build>`
- **Status:** `TODO` | `IN_PROGRESS` | `DONE`

---

## Next / Later (Backlog from LEDGER.md)

| Ticket | Source | Points | Blast Radius | Summary | Trigger to Start |
|---|---|---|---|---|---|
| N-01 | L-02 | 2 pts | 2 files (769 LOC) | `<summary>` | `<when to promote to Now>` |
