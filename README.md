# cto-kit

Универсальный стек-агностичный набор инженерных скиллов, архитектурных рецептов и шаблонов для быстрого входа в любой репозиторий, декомпозиции продуктовых задач, проектирования AI-пайплайнов и мультиагентной разработки.

## Быстрый старт (единая точка входа)

В любой рабочей сессии просто скажи агенту-оркестратору:

> «Прочитай `/Users/myasnikoviv/development/cto-kit/ONBOARDING.md` и подключи нужный workflow к текущему репозиторию.»

## Структура

- [`ONBOARDING.md`](./ONBOARDING.md) — **единая точка входа**: пошаговый walkthrough подключения, выбор стека, схема мультимодельной и мультиагентной оркестрации.
- `skills/` — короткие детерминированные скиллы (40–80 строк каждый, чтобы не раздувать контекст):
  - [`repo-audit`](./skills/repo-audit/SKILL.md) — аудит репозитория, Production Readiness, первичный `LEDGER.md` и ATL-тесты границ.
  - [`spec-intake`](./skills/spec-intake/SKILL.md) — опросник для перевода бизнес-задачи в `SPEC.md` (FR/NFR/Security/Acceptance Criteria).
  - [`ai-pipeline-architect`](./skills/ai-pipeline-architect/SKILL.md) — разделение бизнес-логики и оркестрации, матрица выбора оркестратора, порты `PromptBuilder`, `GuardrailEngine`, `TelemetrySink` (`references/`).
  - [`ticket-flow`](./skills/ticket-flow/SKILL.md) — PM-приоритизация (`Now / Next / Later`), нарезка `TICKETS.md` и параллельное исполнение воркерами.
  - [`independent-review`](./skills/independent-review/SKILL.md) — кросс-модельное ревью diff'а в чистом контексте по `REVIEW_GATE.md`.
- `recipes/atl/` — zero-dependency рецепты архитектурных фитнес-тестов для TypeScript/Vitest, Python/pytest и Dart.
- `templates/` — шаблоны `LEDGER.md`, `SPEC.md`, `TICKETS.md`, `REVIEW_GATE.md`.
