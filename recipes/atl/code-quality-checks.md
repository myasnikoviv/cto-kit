# Deterministic Code Quality & SOLID/DRY Checks (0 Dependencies)

Companion to ATL boundary tests: fast deterministic structural quality checks executed in CI and during `independent-review`.

## 1. Mandatory Compiler Strictness & Linter Gates by Stack (Dynamic Discovery)
Always inspect the target repository's compiler/analyzer strictness settings during `G-1` and enforce strict contracts across all production roots:
- **TypeScript / JavaScript:** `tsc --noEmit` — audit `tsconfig.json` strictness (`strict: true`, `noImplicitAny`, `strictNullChecks`, `noFallthroughCasesInSwitch`, `noUncheckedIndexedAccess`); ban `: any`, `as any`, `@ts-ignore`, `@ts-nocheck`, and unvalidated boundary payloads in new/modified prod code; run ESLint/Biome if configured.
- **Python:** `mypy --strict <src>` (or `pyright`) + `ruff check .` (complexity `C901`, unused imports, bugbear `B`); ban untargeted `# type: ignore` and untyped boundary dicts where strict models/DTOs (Pydantic/dataclasses/TypedDict) belong.
- **Dart / Flutter:** `dart analyze --fatal-infos` (audit `strict-casts`, `strict-inference`, `strict-raw-types` in `analysis_options.yaml`) + `dart format --output=none --set-exit-if-changed .`.
- **Other stacks (Go, Rust, Java, Ruby, C#):** run the repository's native strict compiler/type-checker and linter (`go vet`, `cargo clippy -- -D warnings`, `golangci-lint`, etc.) and verify strict contract types and exhaustive pattern matching.

## 2. God-File & SRP Size Check
Run against new/modified files during review or CI (thresholds adapt to repo baseline):

```sh
RAW_BASE=$(git symbolic-ref --short refs/remotes/origin/HEAD 2>/dev/null || true)
BASE="${RAW_BASE#origin/}"
if [ -z "$BASE" ] || ! git rev-parse --verify "$BASE" >/dev/null 2>&1; then
  for cand in main master develop trunk; do
    if git rev-parse --verify "$cand" >/dev/null 2>&1; then BASE="$cand"; break; fi
  done
fi
[ -n "$BASE" ] || { echo "Set BASE=<base-branch> (e.g. BASE=production) and re-run."; exit 1; }
git diff -z --name-only "${BASE}...HEAD" | xargs -0 -I{} sh -c '
  f="$1"
  case "$f" in
    *lock*|*.d.ts|*.g.dart|*.freezed.dart|*.test.*|*.spec.*|*_test.*|*/test_*.py|test_*.py) exit 0 ;;
    *.ts|*.tsx|*.js|*.jsx|*.mjs|*.cjs|*.py|*.go|*.rs|*.dart|*.java|*.kt|*.cs|*.rb) test -f "$f" && wc -l "$f" ;;
  esac
' _ {} | awk '$1 > 350 {print "WARN SRP/size:", $0}'
```

## 3. DRY / SOLID / Anti-Pattern & Design-Pattern Diff Review Checklist
During `independent-review`, explicitly verify:
1. **DRY:** Are there duplicated blocks (> 5–8 lines), duplicated category/enum lists across modules, or copy-pasted validation/SQL/LLM parsing logic that should live in one shared helper/constant?
2. **DIP:** Does any domain, HTTP router, or UI layer import concrete HTTP/UI/DB drivers OR hardcode concrete storage/provider names (e.g., `"sqlite"`, vendor names) instead of reading via an injected port?
3. **SRP:** Does any module mix UI/HTTP parsing, business rules, and SQL in one file?
4. **Encapsulation:** Is encapsulation preserved (no public mutable fields or leaked internal collections)?
5. **Strict Contracts & Type Safety:** Zero newly introduced `any` / `as any` / `@ts-ignore` / unvalidated boundary payloads — all external inputs, API payloads, and domain events use explicit strict models/DTOs and runtime boundary validation.
6. **Enums & Exhaustiveness vs. Magic Literals / `if-else` Chains:** No stringly-typed magic literals scattered across conditionals (use `enum`, `as const` discriminated unions, or typed constants), and no sprawling `if / else if` chains over modes/states/types (use exhaustive `switch` with compile-time `never`/exhaustiveness guard, dispatch maps, or **Strategy / Factory**).
7. **Idiomatic Design Patterns:** Verify that recurring creation, dispatch, adaptation, and state-transition problems use appropriate classic patterns (**Factory**, **Strategy**, **Adapter/Port**, **Repository**, **State Machine**, or **Singleton** only when justified for a single shared resource/registry) rather than procedural shortcuts.
