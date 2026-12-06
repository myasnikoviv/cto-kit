# Glass-Box Journal & Subagent Wrapper Contract

## 1. Principle: Pipeline-Agnostic Renderer Over Composable Primitives
`templates/cto-journal.html` MUST NOT hardcode stage names (`G-1..G-5`) or ad-hoc per-stage report schemas. Instead:
- The header stage strip is rendered dynamically from `ledger.gates[]` (or unique `gateId`s present in `journal.json`).
- Every journal card — whether emitted by the Orchestrator, a HITL pause, or a **specialist subagent wrapper** — uses one uniform **Event Envelope** with composable UI `blocks[]`.

## 2. Canonical Event Envelope (`journal.json` -> `entries[]`)
```json
{
  "id": "J-003",
  "kind": "subagent-run | reasoning-step | hitl-request | hitl-approval",
  "gateId": "G-1",
  "actor": "auditor | project-manager | architect | builder | reviewer | security-tester | bar-raiser | orchestrator | product-owner",
  "timestamp": "2026-12-06T17:00:00Z",
  "title": "Concise step headline",
  "skillPath": "skills/repo-audit/SKILL.md#L18-L52",
  "command": "optional CLI command executed",
  "summary": "1–2 sentence executive summary",
  "blocks": [ ... ],
  "artifacts": [".cto-memory/shared/project-context.md"],
  "ticketIds": ["T-001", "B-001"],
  "ru": { "title": "...", "summary": "...", "blocks": [ ... ] }
}
```

## 3. Standard Composable UI Primitives (`blocks[]`)
Every agent composes its output from these 7 standard primitives (zero custom HTML, zero ad-hoc fields). Every ticket ID (`T-XXX`, `B-XXX`, `E-XXX`) mentioned anywhere inside `callout`, `table`, `pros-cons`, `mermaid.caption`, `decisions`, or `summary` is automatically rendered as a clickable link opening that ticket in the modal — **never abbreviate ticket lists with ranges like `B-006..009`; always enumerate explicit ticket IDs**:
1. `callout`: `{ "type": "callout", "tone": "info|pass|warn|gap", "badge": "PARTIAL", "title": "...", "body": "...", "items": ["..."], "ticketIds": ["B-001"] }`
2. `table`: `{ "type": "table", "title": "...", "columns": ["Area", "Status", "Observation", "Rule", "Tickets"], "rows": [["..."]] }` (`columns[]` + non-empty `rows[][]` required; status pills `PASS|PARTIAL|GAP`, clickable `#Lstart-Lend` file/skill links, and clickable `B-0XX`/`T-0XX`/`E-0XX` ticket links are rendered automatically)
3. `pros-cons`: `{ "type": "pros-cons", "title": "...", "pros": ["..."], "cons": ["..."] }`
4. `mermaid`: `{ "type": "mermaid", "title": "...", "code": "flowchart LR\n...", "caption": ">= 40 chars explaining WHY this architecture was chosen and its key trade-offs" }` (**`caption` is mandatory** and enforced by `check-artifacts.mjs` — never emit a bare diagram without rationale)
5. `file-tree`: `{ "type": "file-tree", "title": "...", "dirs": [{ "dir": "src/", "layer": "...", "files": [{ "path": "...", "role": "...", "loc": 100, "issues": [...] }] }], "caption": "optional summary" }` **OR** `{ "type": "file-tree", "title": "...", "tree": "project/\n├── src/...", "caption": "optional summary" }` (must have non-empty `dirs[]` or non-empty `tree` string — empty `file-tree` blocks fail `check-artifacts.mjs`)
6. `decisions`: `{ "type": "decisions", "title": "...", "items": [{ "decision": "...", "rationale": "..." }] }`
7. `ticket-groups`: `{ "type": "ticket-groups", "title": "...", "ticketIds": ["E-001", "B-001"] }` (automatically groups tickets by parent `epic` from `ledger.json`)

## 4. Subagent Execution Wrapper Rule
Whenever the Orchestrator dispatches any specialist subagent (`auditor`, `project-manager`, `product-manager`, `architect`, `builder`, `reviewer`, `security-tester`, `verifier`, `bar-raiser`), it wraps completion by recording a `kind: "subagent-run"` (or `"reasoning-step"`) envelope via `node .cto-kit/scripts/cto-flow.mjs record-step --actor <role> --blocks-file <path> ...`, followed by `cto-flow.mjs sync` (which automatically runs `check-artifacts.mjs` to verify JSON/JS/HTML/Mermaid compilation and `EN | RU` localization parity).
