# ATL Recipe: Python (pytest + stdlib `ast`, 0 Dependencies)

Механизм генерации архитектурного теста из правил, извлечённых на этапе `repo-audit` в `docs/LEDGER.md`.

## Генераторный шаблон `tests/test_architecture.py`

```python
import ast
from pathlib import Path

# Заполняется детерминированно из Rule Enforcement Matrix (docs/LEDGER.md):
# (директория_слоя, кортеж_запрещённых_префиксов, причина_из_документации)
RULES: list[tuple[str, tuple[str, ...], str]] = [
    # ("<source_layer_dir>", ("<forbidden_module_prefix>",), "<rule_from_doc>"),
]


def iter_imports(py_file: Path) -> list[str]:
    tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
    found: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            found.extend(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            found.append(node.module)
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

## Интеграция в CI
- Проверить наличие в CI: `pytest -q`, `mypy --strict <src_dir>`, `ruff check .`. Если чего-то из заявленного в доках нет в `.github/workflows/*` — добавить.
