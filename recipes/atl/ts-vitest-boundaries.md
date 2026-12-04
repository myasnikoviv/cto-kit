# ATL Recipe: TypeScript / Node (Vitest, 0 Dependencies)

Generates an automated architecture fitness test from rules extracted during `repo-audit` into `.cto-memory/reports/ledger.json`. Requires zero extra packages.

## Inputs for Generation
Pull every rule marked `Enforced in CI? = No` from `.cto-memory/reports/ledger.json` (`Rule Enforcement Matrix`):
- `(sourceDir, forbiddenImportPattern, reason)` pairs for layer boundaries;
- `allowedDependencies` allowlist if docs forbid new runtime dependencies;
- CI workflow verification in `.github/workflows/*` if missing.

## Generator Template `architecture.test.ts`

```ts
// Works with Vitest (`import { describe, expect, it } from "vitest"`), Jest (globals), or Node built-in `node:test` + `node:assert/strict`.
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
      // Populated deterministically from Rule Enforcement Matrix (.cto-memory/reports/ledger.json):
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
    // Set ENFORCE_DEP_FREEZE = true and populate baseline deps when repo docs forbid new runtime deps (supports empty Set for 0-dep repos):
    const ENFORCE_DEP_FREEZE = false;
    const allowed = new Set<string>([/* "<dep_1>", "<dep_2>" */]);
    if (!ENFORCE_DEP_FREEZE) return;
    const unexpected = Object.keys(pkg.dependencies ?? {}).filter((d) => !allowed.has(d));
    expect(unexpected).toEqual([]);
  });
});
```

## CI Wiring
1. Place the generated test where the main test runner (`npm test`) executes it.
2. Verify `.github/workflows/*` runs `npm test` and type-checking; add a step if absent.
3. Verify the test **fails** when a forbidden import is temporarily introduced, then revert.
