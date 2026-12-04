# Platform-Agnostic Agent Runtime & Memory Contract

Enables deterministic, zero-manual-selection multi-agent execution across **any** platform (Antigravity, Claude Code, Codex / OpenAI CLI) by using the filesystem as a shared/private memory bus.

---

## 1. Memory Layout (`.cto-memory/` in Target Repo)

At Stage 0, the Orchestrator creates `.cto-memory/` and adds `.cto-memory/` to `.gitignore` (keeping scratch memory out of PR diffs while `docs/ledger.json` remains committed):

```text
.cto-memory/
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
    └── reviewer/memory.md
```

---

## 2. Mandatory Bootstrap & Exit Protocol (Every Agent)

Every agent — whether freshly spawned as a clean-context subagent or invoked sequentially — executes this deterministic loop:

1. **On Startup (Load Context):**
   - Read own role profile (`cto-kit/agents/<role>.md`).
   - Read Shared Memory (`.cto-memory/shared/project-context.md`, `contracts.md`, `handoff.md`) + `docs/ledger.json`.
   - Read own Private Memory (`.cto-memory/agents/<role>/memory.md`) if it exists.
2. **Execute Assigned Ticket / Stage.**
3. **On Exit (Persist State):**
   - Update own Private Memory (`.cto-memory/agents/<role>/memory.md`) with concise bullets (decisions made, pitfalls hit, max 50 lines).
   - Update `.cto-memory/shared/handoff.md` and `docs/ledger.json` + `docs/ledger-data.js` for the next role.

---

## 3. Platform-Agnostic Subagent Dispatch (Zero Manual Model Selection)

The Orchestrator / Project Manager automatically maps each ticket's `modelTier` to the host platform without asking the user to pick models:

| Ticket `modelTier` | Native Subagent Platform (Antigravity `invoke_subagent` / Claude Code) | Single-Session Platform (OpenAI / Codex CLI) |
|---|---|---|
| `top-reasoning` | `Model: "pro"` (or `"inherit"` if parent is already Neon/Pro) | Run in primary reasoning session with role-switch header |
| `fast-coding` | `Model: "inherit"` when parent is Hydrogen/fast-coding, otherwise `"flash"` (parallel `builder-<stream>` on disjoint `Owned Files`) | Execute atomic `1–2 pt` tickets sequentially in strict role-isolated turns |
| `light-fast` | `Model: "flash"` or `"flash_lite"` (`verifier` / scout) | Run verification commands & artifact gate directly |
| `cross-model-review` | `Model: "pro"` in clean context (different model tier/family from `fast-coding` Builders) | Run clean-context review pass reading only `git diff` + `REVIEW_GATE.md` |

### Subagent Spawn Prompt Template (Deterministic)
> "You are `<role>`. Read `/Users/myasnikoviv/development/cto-kit/agents/<role>.md` and `contracts/agent-runtime.md`. Load `.cto-memory/shared/*`, `.cto-memory/agents/<role>/memory.md`, and ticket `<T-XXX>` from `docs/ledger.json`. Execute strictly within `Owned Files`, persist your memory and handoff on exit, and return your verification output."
