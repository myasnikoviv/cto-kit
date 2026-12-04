# Deterministic Code Quality & SOLID/DRY Checks (0 Dependencies)

Companion to ATL boundary tests: fast deterministic structural quality checks executed in CI and during `independent-review`.

## 1. Mandatory Compiler & Linter Gates by Stack
- **TypeScript / Node:** `tsc --noEmit` (`strict: true`, ban `any` in public contracts) + ESLint/Biome if configured.
- **Python:** `mypy --strict <src>` (or `pyright`) + `ruff check .` (complexity `C901`, unused imports, bugbear `B`).
- **Dart / Flutter:** `dart analyze --fatal-infos` + `dart format --output=none --set-exit-if-changed .`.
- **Other stacks (Go, Rust, Java, Ruby, C#):** run the repository's native strict compiler/type-checker and linter (e.g., `go vet`, `cargo clippy`, `golangci-lint`).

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

## 3. DRY / SOLID Diff Review Checklist
During `independent-review`, explicitly verify:
1. Are there duplicated blocks (> 5–8 lines) in validation, HTTP handling, SQL queries, or LLM parsing that should be extracted?
2. Does any domain service import HTTP/UI/DB drivers directly instead of a port (DIP violation)?
3. Does any module mix UI/HTTP parsing, business rules, and SQL in one file (SRP violation)?
4. Is encapsulation preserved (no public mutable fields or leaked internal collections)?
