# Orchestration Selection Matrix

Главный принцип CTO: **бизнес-логика (доменные правила, промпты, классификаторы) никогда не зависит от оркестратора**. Оркестратор вызывается через тонкий порт (`WorkflowOrchestrator`), который легко подменить при росте нагрузки.

## Как выбрать инструмент оркестрации

| Сценарий / Требования | Рекомендованный инструмент | Почему | Когда переходить на следующий уровень |
|---|---|---|---|
| **POC / 2h live-coding / < 10 RPS**, короткие шаги (< 10s), без распределённых транзакций | **In-process Runner + Idempotent Store** (SQLite/Postgres + retry/timeout) | 0 лишней инфры, мгновенный локальный запуск, 100% детерминированные unit-тесты | Когда процессы должны переживать рестарты, нужны длинные паузы или горизонтальное масштабирование воркеров |
| **Фоновая обработка / буферизация пиков** (анализ реплик, вебхуки, алерты, без сложного графа) | **Message Queue** (BullMQ / Redis, SQS, Cloudflare Queues) | Декаплинг от hot path (не тормозит голос/UI), DLQ, простые ретраи | Когда появляются многошаговые саги, compensation logic, human-in-the-loop ожидания на часы/дни |
| **Сложные stateful AI-графы** (циклы, ветвления, tool-calling агенты, human-in-the-loop) | **LangGraph** (или явный State Machine + Durable storage) | Явный контроль графа состояний и чекпоинтов без «магии» цепочек | Когда критична жёсткая durability на уровне распределённой системы, SLA на миллионы воркфлоу и строгий replay |
| **Mission-critical durable workflows** (биллинг, multi-step AI pipelines, SLA, долгие ожидания, саги) | **Temporal** (или Cloudflare/Vercel Workflows для serverless) | Crash-proof execution, детерминированный replay, версионирование воркфлоу, встроенные таймауты/ретраи/таймеры | — (production-стандарт для high-reliability orchestration) |

## Контракт порта (пример на TypeScript)

```ts
export interface WorkflowJob<TPayload> {
  idempotencyKey: string;
  type: string;
  payload: TPayload;
}

export interface WorkflowOrchestrator {
  enqueue<TPayload>(job: WorkflowJob<TPayload>): Promise<void>;
}
```

- В POC: `InProcessOrchestrator` выполняет задачу асинхронно с таймаутом, retry и проверкой `idempotencyKey` в БД.
- В Prod: `TemporalOrchestrator` вызывает `client.workflow.start(...)` с тем же `workflowId = idempotencyKey`. Бизнес-код не меняется ни на строку.
