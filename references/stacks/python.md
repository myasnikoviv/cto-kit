# Stack Architecture Best Practices: Python (FastAPI / Async / AI)

## 1. Слои и границы
- **Clean / Hexagonal Layout:**
  - `domain/` — чистые модели (`dataclass` / Pydantic), бизнес-инварианты и протоколы (`typing.Protocol`). **Ноль** импортов веб-фреймворков, ORM и HTTP-клиентов.
  - `application/` — use-cases / сервисы оркестрации, принимающие порты через DI.
  - `adapters/` (`api/`, `db/`, `llm/`) — FastAPI роутеры, SQLAlchemy/SQLite репозитории, провайдеры LLM.
- **Explicit Protocols (`typing.Protocol`):** предпочитай структурную типизацию (`Protocol`) тяжёлым иерархиям `ABC`, чтобы моки в тестах были простыми и типобезопасными.

## 2. Типизация, валидация и ошибки
- **Parse, Don't Validate:** на границах системы (HTTP, конфиг, ответы LLM) валидируй через Pydantic v2 `BaseModel` / `TypeAdapter`; внутри домена работай уже с валидными типами.
- **Strict Static Checks:** `mypy --strict` + `ruff` (включая complexity/import/bugbear rules).
- **Явные доменные исключения:** домен бросает свои типизированные ошибки, а HTTP-адаптер переводит их в статус-коды (400/403/404/422/503).

## 3. Async & AI Pipelines
- **Never Block the Event Loop:** никакой синхронный I/O (`requests`, тяжёлый sync SQLite без threadpool) внутри `async def`.
- **Timeouts & Structured Concurrency:** обязательные таймауты на внешние клиенты (`httpx.Timeout`), `asyncio.TaskGroup` для параллельных вызовов.
- **Resource Lifecycle:** управление клиентами/пулами через `lifespan` / `async with`, без глобальных ленивых соединений.
