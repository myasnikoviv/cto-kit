# Universal ATL Recipes: OOP, SOLID, DRY & AI/Infra Boundaries (0 Dependencies)

Principle-driven checks adapted to the target repository's directory structure from `.cto-memory/reports/ledger.json` / `docs/ARCHITECTURE.md` (never tied to hardcoded class names):

1. **No God-Files (SRP):** source files stay below the line ceiling (e.g. `350` lines).
2. **No Circular Dependencies (DIP / Acyclic Graph):** local module imports contain zero cycles (`A → B → A`).
3. **No Copy-Paste Blocks (DRY):** normalized blocks (`>= 8` lines) do not duplicate across files.
4. **External AI & Infra Isolation (Port/Adapter Boundary):** direct external AI SDK / HTTP / DB calls are restricted to designated adapter directories (`ADAPTER_DIRS`), never UI or pure domain modules.

> For pre-existing legacy debt, record items in `LEGACY_ALLOWLIST` linked to `.cto-memory/reports/ledger.json` so all new and modified files are enforced at 100%.

---

## Option 1: TypeScript / Node (Vitest, 0 Dependencies)

```ts
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

// Configured during repo-audit: include ALL source roots (e.g. ["src", "worker", "server", "scripts"])
const CODE_ROOTS = ["src"];
const MAX_FILE_LINES = 350;
const DRY_WINDOW = 8;
const LEGACY_ALLOWLIST = new Set<string>([]);
// Configured during repo-audit: adapter subdirectories allowed to import external AI/Voice/Orchestration SDKs (works with vitest, jest, or node:test; keep whole "server" root out so backend domain stays protected)
const ADAPTER_DIRS = ["adapters", "infra", "transport", "clients"];
// Comprehensive external AI, Voice & Orchestration SDK import pattern (never allowed in UI/domain directly; add \bfetch\s*\( only if repo docs explicitly ban fetch outside adapters)
const EXTERNAL_AI_PATTERN =
  /(?:from|require\s*\()\s*['"](?:openai|anthropic|@anthropic-ai|@google\/genai|@google\/generative-ai|@aws-sdk\/client-bedrock|@azure\/openai|@ai-sdk|langchain|@langchain|langgraph|llamaindex|cohere|mistralai|groq-sdk|replicate|@huggingface|@elevenlabs|deepgram|assemblyai|cartesia|livekit|temporalio|bullmq)(?:\/|['"])/i;

const IGNORE_DIRS = new Set(["node_modules", "dist", "build", ".next", ".svelte-kit", ".wrangler", "coverage"]);
function listSourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory() && !IGNORE_DIRS.has(e.name)) {
      out.push(...listSourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs|mts|cjs)$/.test(e.name) && !/\.test\.|\.spec\.|\.d\.ts$/.test(e.name)) {
      out.push(full);
    }
  }
  return out;
}

function extractRelativeImports(file: string, content: string): string[] {
  const re = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
  const dir = path.dirname(file);
  const resolved: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(content)) !== null) {
    const raw = m[1];
    const base = path.resolve(dir, raw);
    const noExt = raw.endsWith(".js") || raw.endsWith(".mjs") ? base.replace(/\.(?:m?js)$/, "") : base;
    for (const cand of [base, `${noExt}.ts`, `${noExt}.tsx`, `${noExt}.js`, `${noExt}.mjs`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
        resolved.push(cand);
        break;
      }
    }
  }
  return resolved;
}

describe("universal engineering ATL (SRP / Cycles / DRY / AI Isolation)", () => {
  const files = CODE_ROOTS.flatMap((r) => listSourceFiles(path.resolve(r)));

  it("enforces SRP file-size ceiling on non-legacy modules", () => {
    const oversized = files
      .map((f) => ({ f: path.relative(process.cwd(), f), lines: fs.readFileSync(f, "utf8").split("\n").length }))
      .filter((x) => !LEGACY_ALLOWLIST.has(x.f) && x.lines > MAX_FILE_LINES);
    expect(oversized).toEqual([]);
  });

  it("prevents circular module dependencies", () => {
    const graph = new Map<string, string[]>();
    for (const f of files) graph.set(f, extractRelativeImports(f, fs.readFileSync(f, "utf8")));

    const state = new Map<string, "visiting" | "done">();
    const cycles: string[] = [];
    function dfs(node: string, stack: string[]) {
      state.set(node, "visiting");
      for (const next of graph.get(node) ?? []) {
        if (state.get(next) === "visiting") {
          const idx = stack.indexOf(next);
          cycles.push([...stack.slice(idx), next].map((p) => path.relative(process.cwd(), p)).join(" -> "));
        } else if (!state.has(next)) {
          dfs(next, [...stack, next]);
        }
      }
      state.set(node, "done");
    }
    for (const f of files) if (!state.has(f)) dfs(f, [f]);
    expect(cycles).toEqual([]);
  });

  it("catches duplicated logic blocks across files (DRY)", () => {
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const f of files) {
      const rel = path.relative(process.cwd(), f);
      if (LEGACY_ALLOWLIST.has(rel)) continue;
      const lines = fs
        .readFileSync(f, "utf8")
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.startsWith("import ") && !l.startsWith("//") && l !== "{" && l !== "}");
      for (let i = 0; i <= lines.length - DRY_WINDOW; i++) {
        const chunk = lines.slice(i, i + DRY_WINDOW).join("\n");
        const prev = seen.get(chunk);
        if (prev && prev !== rel) {
          dupes.push(`${rel}:${i + 1} duplicates ${DRY_WINDOW}-line block from ${prev}`);
        }
        if (!prev) seen.set(chunk, rel);
      }
    }
    expect(dupes).toEqual([]);
  });

  it("isolates external AI/HTTP calls to adapter directories", () => {
    const violations = files
      .map((f) => path.relative(process.cwd(), f))
      .filter((rel) => !LEGACY_ALLOWLIST.has(rel))
      .filter((rel) => !ADAPTER_DIRS.some((d) => rel.includes(`/${d}/`) || rel.startsWith(`${d}/`)))
      .filter((rel) => EXTERNAL_AI_PATTERN.test(fs.readFileSync(rel, "utf8")));
    expect(violations).toEqual([]);
  });
});
```

---

## Option 2: Python (pytest + stdlib `ast`, 0 Dependencies)

```python
import ast
from pathlib import Path

CODE_ROOTS = [Path("src")]  # add all roots e.g. Path("worker"), Path("server"), Path("scripts")
MAX_FILE_LINES = 350
DRY_WINDOW = 8
LEGACY_ALLOWLIST: set[str] = set()
ADAPTER_DIRS = ("adapters", "infra", "clients", "worker", "server")
FORBIDDEN_OUTSIDE_ADAPTERS = (
    "httpx", "requests", "aiohttp", "urllib3",
    "openai", "anthropic", "google.genai", "google.generativeai", "vertexai", "boto3",
    "cohere", "mistralai", "groq", "replicate", "huggingface_hub",
    "langchain", "langgraph", "llama_index",
    "elevenlabs", "deepgram", "assemblyai", "livekit",
    "temporalio", "celery",
)


def iter_py_files() -> list[Path]:
    return [
        p
        for root in CODE_ROOTS
        if root.exists()
        for p in root.rglob("*.py")
        if not p.name.startswith("test_")
    ]


def test_srp_file_size_ceiling() -> None:
    oversized = [
        f"{p} ({len(p.read_text(encoding='utf-8').splitlines())} lines)"
        for p in iter_py_files()
        if str(p) not in LEGACY_ALLOWLIST and len(p.read_text(encoding="utf-8").splitlines()) > MAX_FILE_LINES
    ]
    assert oversized == []


def test_dry_no_duplicated_blocks() -> None:
    seen: dict[str, str] = {}
    dupes: list[str] = []
    for p in iter_py_files():
        if str(p) in LEGACY_ALLOWLIST:
            continue
        lines = [
            ln.strip()
            for ln in p.read_text(encoding="utf-8").splitlines()
            if ln.strip() and not ln.strip().startswith(("#", "import ", "from "))
        ]
        for i in range(max(0, len(lines) - DRY_WINDOW + 1)):
            chunk = "\n".join(lines[i : i + DRY_WINDOW])
            if chunk in seen and seen[chunk] != str(p):
                dupes.append(f"{p}:{i + 1} duplicates {DRY_WINDOW}-line block from {seen[chunk]}")
            seen.setdefault(chunk, str(p))
    assert dupes == []


def test_ai_and_http_isolated_to_adapters() -> None:
    violations: list[str] = []
    for p in iter_py_files():
        if str(p) in LEGACY_ALLOWLIST or any(d in p.parts for d in ADAPTER_DIRS):
            continue
        tree = ast.parse(p.read_text(encoding="utf-8"), filename=str(p))
        for node in ast.walk(tree):
            mods = (
                [a.name for a in node.names]
                if isinstance(node, ast.Import)
                else ([node.module] if isinstance(node, ast.ImportFrom) and node.module else [])
            )
            for m in mods:
                if any(m == bad or m.startswith(f"{bad}.") for bad in FORBIDDEN_OUTSIDE_ADAPTERS):
                    violations.append(f"{p} imports '{m}' outside adapter layer")
    assert violations == []
```
