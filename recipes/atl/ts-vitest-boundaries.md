# ATL Recipe: TypeScript / Node (Vitest, 0 Dependencies)

Механизм генерации архитектурного фитнес-теста по правилам, извлечённым на этапе `repo-audit` из документации и CI-конфига целевого репозитория. Не требует установки `dependency-cruiser` или других пакетов.

## Входные данные для генерации
Перед созданием теста возьми из `docs/LEDGER.md` (раздел `Rule Enforcement Matrix`) все правила со статусом `Enforced in CI? = No`:
- пары `(sourceDir, forbiddenImportPattern, reason)` для границ слоёв;
- белый список `allowedDependencies`, если документация запрещает новые runtime-зависимости;
- при необходимости — проверку наличия/шага в `.github/workflows/*`.

## Генераторный шаблон `architecture.test.ts`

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
  it("enforces layer boundaries derived from repo docs", () => {
    const rules: Array<{ fromDir: string; forbidPattern: RegExp; reason: string }> = [
      // Заполняется детерминированно из Rule Enforcement Matrix (docs/LEDGER.md):
      // { fromDir: path.resolve("<source_layer_dir>"), forbidPattern: /<forbidden_pattern>/, reason: "<rule_from_doc>" },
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

  it("enforces dependency policy derived from repo docs", () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve("package.json"), "utf8"));
    // Заполняется из текущего baseline package.json, если политика репо запрещает новые runtime-зависимости:
    const allowed = new Set<string>([/* "<dep_1>", "<dep_2>" */]);
    if (allowed.size === 0) return;
    const unexpected = Object.keys(pkg.dependencies ?? {}).filter((d) => !allowed.has(d));
    expect(unexpected).toEqual([]);
  });
});
```

## Интеграция в CI
1. Помести сгенерированный тест туда, где его подхватывает основной раннер (`npm test`).
2. Проверь CI-воркфлоу (`.github/workflows/*`): если `npm test` уже там есть — правило автоматически защищено; если нет — добавь шаг запуска тестов и type-check.
3. Проверь ложноотрицательный кейс: временно вставь запрещённый импорт, убедись что тест падает, и откати.
