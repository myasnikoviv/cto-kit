# Universal ATL Recipes: OOP, SOLID, DRY & AI/Infra Boundaries (0 Dependencies)

Эти проверки основаны не на жёстко зашитых именах классов, а на **универсальных архитектурных принципах**, которые адаптируются под директории конкретного репозитория из `docs/LEDGER.md` / `docs/ARCHITECTURE.md`:

1. **No God-Files (SRP):** source-файл не превышает порог строк (например, `350` строк).
2. **No Circular Dependencies (DIP / Acyclic Graph):** граф локальных импортов не содержит циклов (`A → B → A`).
3. **No Copy-Paste Blocks (DRY):** одинаковые нормализованные блоки (`>= 8` строк) не дублируются между файлами.
4. **External AI & Infra Isolation (Port/Adapter Boundary):** прямые вызовы внешних AI SDK / HTTP-эндпоинтов / БД разрешены только в слое адаптеров (`ADAPTER_DIRS`), а не в UI или чистом домене.

> Для исторического легаси используй `LEGACY_ALLOWLIST` со ссылкой на `LEDGER.md`, чтобы новые и изменённые файлы проверялись на 100% строго.

---

## Вариант 1: TypeScript / Node (Vitest, 0 Dependencies)

```ts
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const SRC_ROOT = path.resolve("src");
const MAX_FILE_LINES = 350;
const DRY_WINDOW = 8;
const LEGACY_ALLOWLIST = new Set<string>([]);
// Настраивается по итогам repo-audit: директории адаптеров, где разрешены прямые внешние AI/HTTP вызовы
const ADAPTER_DIRS = ["adapters", "infra", "transport", "server"];
const EXTERNAL_AI_PATTERN = /fetch\(|openai|anthropic|@elevenlabs|deepgram/i;

function listSourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory() && e.name !== "node_modules" && e.name !== "dist") {
      out.push(...listSourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx)$/.test(e.name) && !/\.test\.|\.spec\.|\.d\.ts$/.test(e.name)) {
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
    const base = path.resolve(dir, m[1]);
    for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, path.join(base, "index.ts")]) {
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
        resolved.push(cand);
        break;
      }
    }
  }
  return resolved;
}

describe("universal engineering ATL (SRP / Cycles / DRY / AI Isolation)", () => {
  const files = listSourceFiles(SRC_ROOT);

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
          dupes.push(`${rel} duplicates ${DRY_WINDOW}-line block from ${prev}`);
          break;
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

## Вариант 2: Python (pytest + stdlib `ast`, 0 Dependencies)

```python
import ast
from pathlib import Path

SRC_ROOT = Path("src")
MAX_FILE_LINES = 350
DRY_WINDOW = 8
LEGACY_ALLOWLIST: set[str] = set()
ADAPTER_DIRS = ("adapters", "infra", "clients")
FORBIDDEN_OUTSIDE_ADAPTERS = ("httpx", "requests", "openai", "anthropic", "boto3")


def iter_py_files() -> list[Path]:
    if not SRC_ROOT.exists():
        return []
    return [p for p in SRC_ROOT.rglob("*.py") if not p.name.startswith("test_")]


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
                dupes.append(f"{p} duplicates {DRY_WINDOW}-line block from {seen[chunk]}")
                break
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
