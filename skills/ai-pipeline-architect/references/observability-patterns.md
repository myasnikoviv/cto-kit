# AI Observability, Cost Accounting & Evals

Нельзя управлять AI-системой в продакшене, если не измерять задержку, стоимость и качество решений.

## 1. Порт `TelemetrySink`

Вся телеметрия AI-вызовов проходит через единый интерфейс — бизнес-код не знает про конкретный бэкенд мониторинга:

```ts
export interface LlmCallMetric {
  traceId: string;
  operation: string; // e.g. "guardrail.classify", "summary.generate"
  model: string;
  latencyMs: number;
  promptTokens?: number;
  completionTokens?: number;
  estimatedCostUsd?: number;
  outcome: "ok" | "timeout" | "error" | "parse_error";
  guardrailAction?: "allow" | "flag" | "block";
}

export interface TelemetrySink {
  recordLlmCall(metric: LlmCallMetric): void;
}
```

### POC vs Production адаптеры
- **POC (0 зависимостей):** `StructuredLogTelemetrySink` — пишет компактные JSON-строки (никогда не логирует сырые секреты или PII!) + агрегирует счётчики в памяти/БД (общее число вызовов, p95 latency, потраченные токены, % срабатываний guardrails).
- **Production:**
  - **LangFuse** / **Arize Phoenix** — трассировка промптов, версий `PROMPT_VERSION`, стоимости по моделям и датасетов для evals.
  - **OpenTelemetry (OTel)** — сквозной `traceId` от клиента (голос/UI) → API → Worker/Temporal → LLM-провайдер → Prometheus/Grafana/Datadog.

---

## 2. Контроль бюджета и токенов
1. **Hard caps на входе:** лимит размера тела запроса, лимит истории контекста (окно последних N реплик или rolling summary), `max_tokens` на каждый вызов.
2. **Atomic Budget Guard:** на уровне прокси/бэкенда — резервирование бюджета перед вызовом и перерасчёт по фактическому `usage` после ответа.
3. **Model Tiering:** дешёвые быстрые модели (`flash` / `mini`) для классификации и экстракции, тяжёлые — только там, где реально нужен reasoning.

---

## 3. Eval-тесты (качество AI как часть CI)
- Держи небольшой золотой набор фикстур (`eval-cases.json`): позитивные, негативные, пограничные (edge cases) и попытки prompt injection.
- В unit CI: прогоняй `PromptBuilder` и Tier-1 детерминированные правила на всём наборе (0 мс, 0 денег) + тестируй парсер/валидатор ответов LLM на моках (включая битый JSON и таймаут).
- В live/eval прогоне (по флагу окружения): прогоняй реальную модель по золотому датасету и считай precision/recall.
