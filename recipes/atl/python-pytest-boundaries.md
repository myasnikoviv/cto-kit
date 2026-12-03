# ATL Recipe: Python (pytest + stdlib `ast`, 0 Dependencies)

Проверяет границы модулей с помощью встроенного `ast` в `pytest` (в дополнение к `mypy --strict` / `ruff`).

## Шаблон `tests/test_architecture.py`

```python
import ast
from pathlib import Path

RULES = [
    # (директория, запрещённые префиксы модулей, причина)
    ("src/domain", ("fastapi", "sqlalchemy", "src.infra", "src.api"), "domain must not depend on infra/api"),
    ("src/api", ("src.infra.db",), "api layer must go through services/ports"),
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

## Рекомендуемые гейты в CI
- `pytest -q` (включая `tests/test_architecture.py`)
- `mypy --strict src/`
- `ruff check .`
