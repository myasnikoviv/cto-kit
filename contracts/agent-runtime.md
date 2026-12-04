# Platform-Agnostic Agent Runtime & Memory Contract

Enables deterministic, zero-manual-selection multi-agent execution across **any** platform (Antigravity, Claude Code, Codex / OpenAI CLI) by using the filesystem as a shared/private memory bus.

---

## 1. Memory Layout (`.cto-memory/` in Target Repo)

At `G-1`, `install.sh` creates `.cto-memory/` (including `.cto-memory/reports/`) and excludes it via local `git info/exclude` — never modifying the target repository's `.gitignore` and keeping PR diffs 100% clean (`docs/` holds only concise `docs/SPEC.md` and `docs/ARCHITECTURE.md`):

```text
.cto-memory/
├── reports/                      # Local CTO governance & executive dashboards (excluded from PR diffs)
│   ├── ledger.json               # Machine-readable sprint/ticket/gate ledger
│   ├── ledger-data.js            # Zero-click file:// companion for ledger-viewer.html
│   ├── ledger-viewer.html        # Interactive Scrum / Linear / Audit board
│   ├── cto-summary.html          # Interactive CTO Executive Dashboard
│   └── cto-summary-data.js       # Dashboard dataset (+ optional window.__CTO_SUMMARY_I18N__ languages)
├── shared/                       # Read by ALL agents (Shared Memory Bus)
│   ├── project-context.md        # Repo stack, CLAUDE.md invariants, test/build commands
│   ├── contracts.md              # Frozen shared types & port interfaces (Architect)
│   └── handoff.md                # Current Sprint state, active ticket & handoff notes
└── agents/                       # Private per-agent memory (persists across clean contexts)
    ├── orchestrator/memory.md
    ├── product-manager/memory.md
    ├── architect/memory.md
    ├── project-manager/memory.md
    ├── builder-<stream>/memory.md
    ├── verifier/memory.md
    ├── security-tester/memory.md
    └── reviewer/memory.md
```

> **Zero-Context Exception (`bar-raiser`):** The `bar-raiser` agent MUST NEVER read `.cto-memory/*` and MUST NEVER persist memory there. It evaluates strictly from the repository, `git diff`, and the original brief.

---

## 2. Mandatory Bootstrap & Exit Protocol (Every Agent)

Every agent — whether freshly spawned as a clean-context subagent or invoked sequentially — executes this deterministic loop:

1. **On Startup (Load Context):**
   - Read own role profile (`cto-kit/agents/<role>.md`).
   - Read Shared Memory (`.cto-memory/shared/project-context.md`, `contracts.md`, `handoff.md`) + `.cto-memory/reports/ledger.json`.
   - Read own Private Memory (`.cto-memory/agents/<role>/memory.md`) if it exists.
2. **Execute Assigned Ticket / Stage.**
3. **On Exit (Persist State — Single-Writer Ledger Rule):**
   - Update own Private Memory (`.cto-memory/agents/<role>/memory.md`) with concise bullets (decisions made, pitfalls hit, `executionLog` metrics, max 50 lines).
   - **NEVER write `.cto-memory/reports/ledger.json` from parallel Builder subagents** (prevents lost-update races). Parallel Builders return their `executionLog`, verified `artifacts`, and handoff summary to the **Orchestrator / Project Manager**, who is the **single writer** of `.cto-memory/reports/ledger.json` and runs `node .cto-kit/scripts/sync-ledger.mjs` after every update.

---

## 3. Platform-Agnostic Subagent Dispatch (Zero Manual Model Selection)

The Orchestrator / Project Manager automatically maps each ticket's `modelTier` to the host platform without asking the user to pick models:

| Ticket `modelTier` | Native Subagent Platform (Antigravity `invoke_subagent` / Claude Code) | Single-Session Platform (OpenAI / Codex CLI) |
|---|---|---|
| `top-reasoning` *(Stage 0 Audit synthesis, Spec/Architecture Freeze G-1/G-2, Inter-Ticket Gates, Security Red-Team)* | `Model: "pro"` (strongest reasoning model — **mandatory** for early architecture decisions, security auditing, and milestone gates) | Run in primary reasoning session with role-switch header |
| `fast-coding` *(Bounded `1–2 pt` implementation tickets after contracts are frozen)* | `Model: "inherit"` when parent is fast-coding, otherwise `"flash"` (parallel `builder-<stream>` on disjoint `Owned Files`) | Execute atomic `1–2 pt` tickets sequentially in strict role-isolated turns |
| `light-fast` *(Quick scouts / unit-test runners)* | `Model: "flash"` (or `"flash_lite"` for trivial file lookups) | Run verification commands & artifact gate directly |
| `cross-model-review` *(Independent Review & Zero-Context Bar-Raiser)* | `Model: "pro"` in **strict clean / zero context** (never share builder conversation history; `bar-raiser` never reads `.cto-memory/`) | Run clean-context review pass reading only `git diff` + brief |

### Subagent Spawn Prompt Template (Deterministic — Always Use `Workspace: "inherit"`)
> **Workspace & Parallel Test Safety Rule:** Spawn subagents with `Workspace: "inherit"` (never isolated `"branch"` clones) so git-excluded `.cto-kit/` and `.cto-memory/` remain accessible; enforce isolation via disjoint `ownedFiles`. **Parallel Builders MUST ONLY run targeted unit tests for their own `ownedFiles`** (e.g., `npx vitest run <own-test>` or `pytest <own-test>`) — full-repo `build`, `tsc`, `ATL`, DB integration, and shared-lock toolchains (e.g., `cargo test` locking `target/` or shared test ports/SQLite files) execute **sequentially at the Sync Checkpoint** to prevent cache/lock/build/port collisions.
> **Model Independence Note:** On platforms supporting multiple model families, select a different family for `reviewer`; on single-family platforms, run `reviewer` on `Model: "pro"` in a **strictly clean context** (never sharing builder history).
>
> *"You are `<role>`. Read `.cto-kit/agents/<role>.md` and `contracts/agent-runtime.md`. Load `.cto-memory/shared/*`, `.cto-memory/agents/<role>/memory.md`, and ticket `<T-XXX>` from `.cto-memory/reports/ledger.json` (except `bar-raiser`, which MUST NEVER read `.cto-memory/*`). Execute strictly within `ownedFiles`, persist your private memory, and return your `executionLog` and verified `artifacts` to the Orchestrator."*
