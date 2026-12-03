# Stack Architecture Best Practices: TypeScript / Node.js / React

## 1. TypeScript & Domain Design
- **Strict Type Safety:** `strict: true`, запрет `any` в публичных контрактах (используй `unknown` + type guards / парсеры на границах).
- **Discriminated Unions для событий и состояний:** вместо флагов `isLoading / isError / data` используй строгие tagged unions (`{ status: "idle" } | { status: "ready"; data: T } | { status: "error"; error: string }`).
- **Ports & DI:** сервисы получают зависимости (Repository, LLMClient, TelemetrySink) через конструктор/фабрику; никаких глобальных синглтонов с скрытым I/O.

## 2. Node.js Backend
- **Тонкий HTTP/Transport слой:** роутер/контроллер только парсит/валидирует вход, вызывает Application/Domain сервис и маппит результат в HTTP-статус. Никакой бизнес-логики и SQL в хендлерах.
- **Zero-bloat в POC:** в Node 22+/24 встроенный `node:http`, `node:sqlite`, `node:test` и нативный запуск `.ts` — не тащи Express/Prisma/ORM без явной необходимости.
- **Resilience:** обязательный `AbortSignal.timeout(...)` на все внешние HTTP/LLM-вызовы, graceful shutdown (`SIGINT`/`SIGTERM`), закрытие соединений.

## 3. React / Frontend
- **Presentation ≠ Business Logic ≠ Transport:** UI-компоненты не знают про детали API/WebSocket/SDK; общение через хуки/адаптеры или `EventBus`.
- **High-Frequency State:** анимации, аудиопотоки, прогресс-бары на 60–100 Hz живут в `useRef` + `requestAnimationFrame`, **никогда** в `useState` (zero renders per frame).
- **Stale Async Guard:** отмена/проверка актуальности при unmount и повторных кликах (race-condition guard / generation counter).
