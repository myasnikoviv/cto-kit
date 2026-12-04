# ATL Recipe: Python (pytest + stdlib `ast`, 0 Dependencies)

Generates an automated architecture boundary test from rules extracted during `repo-audit` into `.cto-memory/reports/ledger.json`.

## Generator Template `tests/test_architecture.py`

```python
import ast
from pathlib import Path

# Populated deterministically from Rule Enforcement Matrix (.cto-memory/reports/ledger.json):
# (layer_dir, forbidden_module_prefixes, reason_from_docs)
RULES: list[tuple[str, tuple[str, ...], str]] = [
    # ("<source_layer_dir>", ("<forbidden_module_prefix>",), "<rule_from_doc>"),
]


def iter_imports(py_file: Path) -> list[str]:
    tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
    found: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            found.extend(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            prefix = "." * node.level
            if node.module:
                found.append(f"{prefix}{node.module}")
            else:
                found.extend(f"{prefix}{alias.name}" for alias in node.names)
    return found


def test_module_boundaries() -> None:
    violations: list[str] = []
    for folder, forbidden, reason in RULES:
        root = Path(folder)
        if not root.exists():
            continue
        for py_file in root.rglob("*.py"):
            if py_file.name.startswith("test_"):
                continue
            for imp in iter_imports(py_file):
                if any(imp == bad or imp.startswith(f"{bad}.") for bad in forbidden):
                    violations.append(f"{py_file}: forbidden import '{imp}' ({reason})")
    assert violations == []
```

## CI Wiring
- Ensure CI runs `pytest -q`, `mypy --strict <src_dir>`, and `ruff check .`.
