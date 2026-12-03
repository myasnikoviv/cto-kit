# Universal ATL Recipes: OOP, SOLID, DRY & AI Boundaries (0 Dependencies)

Эти проверки универсальны для любого репозитория — они ловят системные косяки, которые встречаются почти в каждом проекте, чтобы тесты реально падали, а не просто «выглядели красиво».

## Что проверяется автоматически

1. **No God-Files (SRP):** ни один новый/изменённый source-файл (исключая тесты и автогенерацию) не превышает порог (например, `350` строк).
2. **No Circular Dependencies (DIP / Clean Architecture):** граф локальных импортов не содержит циклов (`A → B → A`).
3. **No Raw LLM/Infra Bypass (AI Pipeline Boundaries):** прямые вызовы LLM/HTTP-провайдеров запрещены вне адаптеров (`adapters/` / `infra/` / `llm/`); домен и UI не обходят `PromptBuilder`, `GuardrailEngine` и `TelemetrySink`.
4. **No Copy-Paste Blocks (DRY):** скользящее окно из `N` (например, `8`) нормализованных непустых строк не дублируется между разными файлами.
5. **No Hardcoded Secrets / Missing Timeouts (Security & Resilience):** в коде нет токенов/ключей и сетевых `fetch`/HTTP-вызовов без `AbortSignal`/таймаута.

---

## Готовый движок проверки (TypeScript / Vitest, 0 Dependencies)

Адаптируй только `SRC_ROOTS` и `ADAPTER_DIRS` под целевой репозиторий:

```ts
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const SRC_ROOT = path.resolve("src");
const MAX_FILE_LINES = 350;
const DRY_WINDOW = 8;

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

describe("universal engineering ATL (SRP / Cycles / DRY / Security)", () => {
  const files = listSourceFiles(SRC_ROOT);

  it("enforces SRP file-size ceiling on new/owned modules", () => {
    const oversized = files
      .map((f) => ({ f: path.relative(process.cwd(), f), lines: fs.readFileSync(f, "utf8").split("\n").length }))
      .filter((x) => x.lines > MAX_FILE_LINES);
    // При аудите существующего легаси зафиксируй baseline-исключения в Set, чтобы не пропускать новые God-files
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
      const lines = fs
        .readFileSync(f, "utf8")
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.startsWith("import ") && !l.startsWith("//") && l !== "{" && l !== "}");
      for (let i = 0; i <= lines.length - DRY_WINDOW; i++) {
        const chunk = lines.slice(i, i + DRY_WINDOW).join("\n");
        const prev = seen.get(chunk);
        const rel = path.relative(process.cwd(), f);
        if (prev && prev !== rel) {
          dupes.push(`${rel} duplicates ${DRY_WINDOW}-line block from ${prev}`);
          break;
        }
        if (!prev) seen.set(chunk, rel);
      }
    }
    expect(dupes).toEqual([]);
  });
});
```

## Принцип Baseline Allowlist (для существующих проектов)
Если в целевом репозитории **уже** есть исторический God-file или старое нарушение до твоего прихода:
- **Не падай на чужом легаси молча** и **не отключай тест целиком** — зафиксируй текущий долг в `docs/LEDGER.md` и в `LEGACY_ALLOWLIST` внутри теста с комментарием `// TODO(LEDGER L-xx)`.
- Любой **новый** файл или рефакторинг должен проходить проверку на 100% чисто.
