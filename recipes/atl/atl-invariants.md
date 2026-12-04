# Universal Architecture Testing Layer (ATL) — Principle-Driven Specification

Instead of copy-pasting brittle hardcoded snippets that break across frameworks (`vitest` vs `jest` vs `node:test`, `flutter_test` vs `test`, `pytest` vs `unittest`, Go, Rust, Java), **synthesize native, idiomatic ATL tests directly from the target repository's detected language, test runner, and already-installed analyzers during `G-1`**.

## Synthesis Protocol (`G-1` Atomic `1 pt` Ticket)
1. **Detect Stack, Runner & Existing Analyzers:** inspect the repo's manifest (`package.json`, `pyproject.toml`, `pubspec.yaml`, `go.mod`, `Cargo.toml`, etc.) and existing test files to match the exact test framework (`vitest`, `jest`, `node:test`, `pytest`, `flutter_test`, `go test`, `cargo test`) with **zero new dependencies**.
   - **Prefer Existing Ecosystem Tools Over Hand-Rolled Regexes:** if the repo already has an AST/dependency analyzer configured (e.g., `eslint-plugin-import`, `dependency-cruiser`, `madge`, `dpdm`, `ruff`, `import-linter`, `go vet`, `cargo clippy`, `dart analyze`), invoke or assert against those tools inside the ATL test rather than re-implementing a custom import parser from scratch.
2. **Scope All Production Code Roots:** include all real source directories (e.g. `src/`, `server/`, `worker/`, `app/`, `lib/`, `pkg/`), while explicitly excluding vendor/build/generated/test directories (`node_modules`, `dist`, `build`, `.next`, `.svelte-kit`, `.wrangler`, `venv`, `.dart_tool`, `htmlcov`, `*.g.dart`, `*.freezed.dart`, `*.d.ts`, `*.test.*`, `test_*.py`, `conftest.py`).
3. **Freeze Pre-Existing Debt Honestly:** if the brownfield repo already has legacy violations, record ONLY pre-existing items in a clearly named `LEGACY_ALLOWLIST` and **commit the `G-1` ATL baseline immediately** on the feature branch so `check-gate.mjs G-3` prevents any new debt from sneaking in.
4. **Verify Revert-Failure:** confirm every synthesized ATL rule actually fails when violated and passes on clean code.

## The 7 Universal ATL Invariants (Implement What Applies to the Repo)

| # | Invariant | What the Synthesized Native Test Must Enforce |
|---|---|---|
| **1** | **Documented Layer Boundaries** | Enforce every architectural import boundary stated in `README.md` / `CLAUDE.md` / `docs/` (preferring existing repo analyzers or native AST parsing in Python/Go/Rust, or clean import/require parsing in TS/JS/Dart). |
| **2** | **Dependency Policy** | When repo docs restrict runtime dependencies, assert the manifest's runtime dependencies stay strictly within the approved baseline set. |
| **3** | **SRP / File-Size Ceiling** | Cap new/non-legacy production modules at a reasonable ceiling (default **350 LOC**, excluding tests, generated files, and lockfiles). |
| **4** | **Acyclic Dependencies (DIP)** | Prevent new circular runtime imports across production modules (using existing analyzers if available, or a lightweight relative-import graph ignoring `import type`). |
| **5** | **Secret & Sensitive-Logging Hygiene** | Scan production code for hardcoded credentials (`sk-`, `sk-proj-`, `sk-ant-`, `ghp_`, `github_pat_`, `AKIA`, `AIza`, `PRIVATE KEY`) and interpolated/variable logging of sensitive fields (`token`, `secret`, `password`, `apiKey`/`api_key`) — without false-flagging static error messages like `"Invalid password format"`. |
| **6** | **Domain vs. External SDK Isolation** | Pure domain modules (`domain/`, `core/`, `policies/`, `rules/`) MUST NOT import external HTTP, persistence, or third-party vendor SDKs (parsed from actual import/require statements, never raw regex over comments/docstrings). Concrete external clients belong in explicit adapter subdirectories (`adapters/`, `infra/`, `transport/`, `clients/` — never exempt an entire `server/` root). |
| **7** | **CI Execution** | Confirm the ATL test executes automatically as part of the repository's primary test command (`npm test`, `pytest`, `flutter test`, `go test ./...`, etc.). |
