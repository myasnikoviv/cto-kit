# Stack Architecture Best Practices: Python (FastAPI / Async / AI)

## 1. Layers & Boundaries
- **Clean / Hexagonal Layout:**
  - `domain/` — pure models (`dataclass` / Pydantic), business invariants, and `typing.Protocol` ports. **Zero** imports of web frameworks, ORMs, or HTTP clients.
  - `application/` — use-cases / orchestration services receiving ports via DI.
  - `adapters/` (`api/`, `db/`, `llm/`) — FastAPI routers, SQLAlchemy/SQLite repositories, LLM providers.
- **Structural Typing (`typing.Protocol`):** prefer `Protocol` over deep `ABC` hierarchies for clean, type-safe test doubles.

## 2. Typing, Validation & Errors
- **Parse, Don't Validate:** validate untrusted inputs (HTTP, config, LLM outputs) at boundaries with Pydantic v2 `BaseModel` / `TypeAdapter`.
- **Strict Static Checks:** `mypy --strict` + `ruff` (complexity, imports, bugbear rules).
- **Typed Domain Exceptions:** domain raises typed errors; HTTP adapters translate them to 400/403/404/422/503.

## 3. Async & AI Pipelines
- **Never Block the Event Loop:** no sync I/O (`requests`, blocking DB calls) inside `async def`.
- **Timeouts & Structured Concurrency:** explicit `httpx.Timeout` on all clients and `asyncio.TaskGroup` for concurrent tasks.
- **Resource Lifecycle:** manage pools/clients via `lifespan` / `async with`, never lazy global connections.
