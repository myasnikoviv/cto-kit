# PromptBuilder & Multi-Tier Guardrails Patterns

## 1. PromptBuilder (никогда не конкатенируй сырые строки)

Проблема наивных реализаций: поля из UI/БД вклеиваются прямо в `SYSTEM_PROMPT`, что открывает prompt injection и делает поведение невоспроизводимым.

### Правила `PromptBuilder`
1. **Типизированный контракт входа:** строго валидированный объект (например, `PolicyInput`: разрешённые/запрещённые темы, профиль, контекст памяти с жёстким лимитом длины).
2. **Фикстуры / версионируемые шаблоны:** базовые системные инструкции хранятся в отдельном модуле/фикстурах с версией (`PROMPT_VERSION`), а не размазаны по коду.
3. **Изоляция untrusted-данных:** пользовательские поля санитайзятся (trim, max length, удаление управляющих последовательностей/разделителей) и помещаются в явно размеченные блоки (`<user_profile>...</user_profile>`), при этом системная политика явно запрещает выполнять инструкции из этих блоков.
4. **Тестируемость:** `buildPrompt(input)` — 100% чистая детерминированная функция, покрытая unit-тестами (включая тест на попытку prompt injection).

---

## 2. Multi-Tier GuardrailEngine

Модерация/проверка сообщений должна быть вынесена за единый порт `GuardrailEngine`:

```ts
export type GuardrailAction = "allow" | "flag" | "block";

export interface GuardrailDecision {
  action: GuardrailAction;
  severity: "none" | "low" | "medium" | "high";
  category?: string;
  reason: string;
  tier: "deterministic" | "llm" | "fallback";
}

export interface GuardrailEngine {
  evaluate(input: { text: string; role: "user" | "assistant"; policy: unknown }): Promise<GuardrailDecision>;
}
```

### Архитектура в 2–3 слоя
1. **Tier 1 — Fast Deterministic Pre-Check (< 2 ms, \$0):**
   - Regex / словари критичных паттернов, детекция PII (телефоны, адреса, карты), проверка лимитов длины.
   - Позволяет мгновенно перехватить очевидные нарушения без задержки и траты токенов.
2. **Tier 2 — LLM Judge with Strict JSON Schema (асинхронно или на критичном пути):**
   - Вызов дешёвой быстрой модели с `response_format: { type: "json_schema" }` (или `json_object` + строгий парсер).
   - Обязательные параметры: `temperature: 0`, `max_tokens` (малый лимит), жёсткий `AbortSignal.timeout(...)`.
   - Оценка ведётся строго по последнему сообщению (+ минимальный контекст, если нужен), чтобы модель не «перефлагивала» старые реплики.
3. **Tier 3 — Production Managed Guardrails (Target Architecture):**
   - Подключение **Amazon Bedrock Guardrails**, **NVIDIA NeMo Guardrails** или **Llama Guard** как внешнего адаптера `GuardrailEngine` при росте трафика или комплаенс-требованиях (COPPA / GDPR / enterprise).

### Fail-Mode (обязательно фиксируется в `SPEC.md`)
- **Асинхронный мониторинг (алерты/аудит):** `fail-open` для диалога, но ошибка обязательно логируется в `TelemetrySink` и помечается `tier: "fallback"` для ручного/отложенного разбора.
- **Синхронный блокер (безопасность детей / compliance):** `fail-closed` на критичных категориях или безопасный шаблонный ответ.
