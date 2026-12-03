# cto-kit Onboarding & Orchestration Guide

> **Инструкция для агента-оркестратора.**
> Этот файл — единая точка входа для подключения `cto-kit` к любому целевому репозиторию. Не копируй весь `cto-kit` в целевой проект; читай нужные скиллы по пути и создавай в целевом проекте только рабочие артефакты (`docs/LEDGER.md`, `docs/SPEC.md`, `docs/ARCHITECTURE.md`, `docs/TICKETS.md` и ATL-тест).

---

## 1. Стандартный конвейер работы (Workflow)

Выполняй этапы последовательно, если пользователь не указал конкретный скилл напрямую:

| Этап | Скилл | Вход | Выход в целевом репо |
|---|---|---|---|
| **0. Audit (15 min)** | `skills/repo-audit/SKILL.md` → `ticket-flow` | Текущий репозиторий | Матрица аудита + `docs/LEDGER.md` + ATL-тест + **архитектурные тикеты** |
| **1. Discovery** | `skills/spec-intake/SKILL.md` | Бизнес-задача / вводная | `docs/SPEC.md` (после ответов на опросник) |
| **2. Architecture** | `skills/ai-pipeline-architect/SKILL.md` | `SPEC.md` + `LEDGER.md` | `docs/ARCHITECTURE.md` (POC + Target Prod) |
| **3. Planning & Build** | `skills/ticket-flow/SKILL.md` | `SPEC.md` + `ARCHITECTURE.md` + `LEDGER.md` | `docs/TICKETS.md` + код + тесты (TDD) |
| **4. Review** | `skills/independent-review/SKILL.md` | `git diff` + `SPEC.md` + `REVIEW_GATE.md` | Отчёт ревью (Blocker/Major/Minor) + фиксы |

---

## 2. Детект стека и подключение стандартов (Best Practices & ATL)

Перед запуском Этапа 0 определи стек целевого репозитория и **обязательно подключи** единые инженерные стандарты (`references/engineering/solid-oop-dry.md`, `references/security/privacy-compliance.md`, `recipes/atl/universal-solid-dry-checks.md`, `recipes/atl/code-quality-checks.md`), а также профильный гайд и ATL-рецепт:
- `package.json` + `tsconfig.json` / `vitest` → `references/stacks/typescript-node-react.md` + `recipes/atl/ts-vitest-boundaries.md`
- `pyproject.toml` / `pytest.ini` → `references/stacks/python.md` + `recipes/atl/python-pytest-boundaries.md`
- `pubspec.yaml` → `references/stacks/dart-flutter.md` + `recipes/atl/dart-boundaries.md`

Всегда уважай существующие правила целевого репозитория (`CLAUDE.md`, `AGENTS.md`, `docs/conventions.md`, CI-пайплайны). Если правило `cto-kit` конфликтует с правилом целевого репо — **приоритет у целевого репо**, а расхождение фиксируется в `docs/LEDGER.md`.

---

## 3. Мультимодельная маршрутизация и параллельные агенты

Используй разные классы моделей под разные типы задач (конкретную модель выбирай из доступных в текущей среде — Antigravity / Codex):

| Роль | Класс модели | Примеры | Задача |
|---|---|---|---|
| **Orchestrator / Architect** | Top Reasoning | Gemini 4 Neon / Pro, Claude Opus, GPT-Reasoning | Аудит, `SPEC.md`, `ARCHITECTURE.md`, приоритизация `TICKETS.md`, финальная сборка |
| **Scout / Researcher** | Fast / Light | Gemini Flash, Mini | Быстрое сканирование репы, поиск импортов, генерация фикстур |
| **Builders (Parallel)** | Fast Coding | Gemini 4 Hydrogen, Claude Sonnet, Codex/GPT | Параллельная реализация изолированных тикетов + TDD-тесты |
| **Independent Reviewer** | **Другая модельная семья** (Clean Context) | Любая сильная модель, **не** писавшая код | Независимое ревью `git diff` по `REVIEW_GATE.md` |

### Правила параллельного исполнения
1. **Сначала контракты, потом параллель:** не запускай параллельных воркеров, пока в `ARCHITECTURE.md` не зафиксированы общие типы/интерфейсы и в `TICKETS.md` не разведены границы владения файлами.
2. **Непересекающиеся файлы:** каждый параллельный воркер владеет строго своим списком файлов (например: Поток A — `server/`, Поток B — `src/lib/ai/`, Поток C — `src/ui/`). Общие файлы (`route.ts`, `App.tsx`) интегрирует оркестратор на точке синхронизации.
3. **Sync Checkpoint:** после каждого параллельного батча оркестратор прогоняет полный тестовый набор + type-check/build и делает один чистый коммит.

---

## 4. Команды быстрого вызова (шпаргалка для пользователя)

- *«Подключи `cto-kit` и прогони `repo-audit`»* → Этап 0 (`LEDGER.md` + ATL-тест).
- *«Запусти `spec-intake` на эту задачу: ...»* → Этап 1 (опросник → `SPEC.md`).
- *«Собери `ARCHITECTURE.md` через `ai-pipeline-architect` и нарежь `TICKETS.md` через `ticket-flow`»* → Этап 2.
- *«Запусти параллельных билдеров по тикетам `Now`»* → Этап 3.
- *«Прогони `independent-review` на другой модели по `git diff`»* → Этап 4.
