---
name: ticket-flow
description: PM-приоритизация (Now/Next/Later), нарезка docs/TICKETS.md из SPEC/LEDGER и мультиагентное параллельное исполнение по TDD.
---

# Ticket Flow & Parallel Execution Skill

## Цель
Превратить находки аудита (`docs/LEDGER.md`) и/или продуктовую спеку (`docs/SPEC.md` + `docs/ARCHITECTURE.md`) в чёткий список архитектурных и продуктовых тикетов и выполнить `Now`-тикеты максимально быстро за счёт параллельных воркеров с жёсткими критериями приёмки.

## Пошаговый протокол

### 1. PM-приоритизация (`Now / Next / Later`)
- **Источники тикетов:**
  - Если вызван сразу после `repo-audit` (до продуктовой задачи) → преобразует каждую находку из `docs/LEDGER.md` в **Architectural / Remediation Tickets** (`Now` — быстрые ATL/CI-гейты, `Next / Later` — масштабирование, auth, observability).
  - Если вызван после `spec-intake` и `ai-pipeline-architect` → объединяет продуктовые `AC` из `docs/SPEC.md` и релевантные находки из `docs/LEDGER.md` в единый план.
- **Now (Main Goal):** только тикеты, необходимые для закрытия `AC` и критичных ATL/CI-границ в текущем timebox.
- **Next / Later (Lateral Goals):** все остальные находки из `docs/LEDGER.md` — фиксируются в таблице бэклога с явным триггером (*Trigger to Start*).

### 2. Нарезка `docs/TICKETS.md` (по шаблону `templates/TICKETS.md`)
Каждый `Now`-тикет обязан содержать:
- **Stream & Parallelism:** к какому потоку относится и с какими тикетами может идти параллельно.
- **Owned Files:** строго непересекающийся набор директорий/файлов.
- **Contract:** ссылка на интерфейс из `docs/ARCHITECTURE.md`.
- **Acceptance Criteria + Verification Commands:** точные команды (`npm test`, `npm run build`, `pytest`, `mypy` и т.д.).

### 3. Параллельное исполнение (Orchestrator → Builders)
1. **Freeze Contracts First:** сначала оркестратор создаёт/фиксирует общие типы и интерфейсы (1 короткий шаг).
2. **Fan-Out (Parallel Builders):** запускает параллельных субагентов (класс **Fast Coding Model**) на непересекающиеся потоки (например: *Stream A: Server/Store*, *Stream B: AI Core / Prompt / Guardrails*, *Stream C: UI / Integration*).
3. **TDD-правило для каждого билдера:**
   - Тест на поведение (а не на внутренние моки) пишется вместе с фичей.
   - Билдер обязан убедиться, что тест падает без реализации / при откате.
   - Билдер не трогает файлы вне `Owned Files`.
4. **Sync Checkpoint:** после завершения батча оркестратор интегрирует общие точки входа, прогоняет **весь** test suite + build/type-check, обновляет статусы в `docs/TICKETS.md` и делает чистый коммит.

## Definition of Done
- Все `Now`-тикеты в `docs/TICKETS.md` имеют статус `DONE`.
- Полный test suite, ATL-тесты и build/type-check зелёные.
