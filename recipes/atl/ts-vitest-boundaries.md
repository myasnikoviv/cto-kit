# ATL Recipe: TypeScript / Node / React (Vitest, 0 Dependencies)

Проверяет архитектурные границы (запрещённые импорты между слоями и список разрешённых runtime-зависимостей) за < 50 ms без установки `dependency-cruiser` или других пакетов.

## Шаблон `src/architecture.test.ts`

```ts
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

function walk(dir: string, exts = [".ts", ".tsx", ".js", ".jsx"]): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, exts));
    else if (exts.some((e) => entry.name.endsWith(e)) && !entry.name.includes(".test.")) {
      out.push(full);
    }
  }
  return out;
}

function extractImports(source: string): string[] {
  const re = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
  const result: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    result.push(m[1] ?? m[2]);
  }
  return result;
}

describe("architecture boundaries (ATL)", () => {
  it("enforces forbidden layer imports", () => {
    const rules: Array<{ fromDir: string; forbidPattern: RegExp; reason: string }> = [
      // Пример: UI/presentation слой не импортирует инфраструктуру/пайплайн напрямую
      {
        fromDir: path.resolve("src/scene"),
        forbidPattern: /(?:^|\/)pipeline(?:\/|$)|(?:^|\/)server(?:\/|$)/,
        reason: "presentation layer must not import pipeline or server modules directly",
      },
      // Пример: доменный слой не импортирует React/UI
      {
        fromDir: path.resolve("src/domain"),
        forbidPattern: /^react(?:-dom)?$|(?:^|\/)scene(?:\/|$)/,
        reason: "domain logic must stay framework-agnostic",
      },
    ];

    const violations: string[] = [];
    for (const rule of rules) {
      for (const file of walk(rule.fromDir)) {
        const imports = extractImports(fs.readFileSync(file, "utf8"));
        for (const spec of imports) {
          if (rule.forbidPattern.test(spec)) {
            violations.push(`${path.relative(process.cwd(), file)} imports "${spec}" (${rule.reason})`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("prevents unapproved runtime dependencies in package.json", () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve("package.json"), "utf8"));
    const allowed = new Set<string>(Object.keys(pkg.dependencies ?? {}));
    // Зафиксируй белый список проекта, например: new Set(["react", "react-dom", ...])
    const unexpected = Object.keys(pkg.dependencies ?? {}).filter((d) => !allowed.has(d));
    expect(unexpected).toEqual([]);
  });
});
```

## Как адаптировать под целевой репо
1. Подставь реальные директории слоёв из `CLAUDE.md` / `ARCHITECTURE.md`.
2. В тесте зависимостей зафиксируй явный `allowed` список из исходного `package.json`.
3. Проверь, что тест **падает**, если временно добавить запрещённый импорт.
