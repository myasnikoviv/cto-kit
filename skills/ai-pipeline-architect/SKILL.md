---
name: ai-pipeline-architect
description: Проектирование AI-пайплайна с разделением бизнес-логики и оркестрации, портами (PromptBuilder, Guardrails, Telemetry, Workflow) и планом POC -> Production.
---

# AI Pipeline Architect Skill

## Цель
Спроектировать архитектуру, которая **работает просто и без лишних зависимостей в POC**, но через чистые порты и адаптеры готова к production-масштабированию (Temporal / Queues / Bedrock Guardrails / LangFuse / OTel).

## Вход
`docs/SPEC.md` + `docs/LEDGER.md` + правила целевого репозитория.

## Обязательные справочники (читай по необходимости)
- `references/orchestration-matrix.md` — выбор инструмента оркестрации от задачи и нагрузки.
- `references/guardrails-patterns.md` — `PromptBuilder` и multi-tier `GuardrailEngine`.
- `references/observability-patterns.md` — `TelemetrySink`, учёт токенов/стоимости и eval-тесты.

## Архитектурные инварианты (Non-Negotiable)
1. **Разделение бизнес-логики и оркестрации:** доменные правила, сборка промптов и оценка ответов — чистые функции/сервисы без привязки к HTTP, UI или конкретному оркестратору.
2. **Контрактный `PromptBuilder`:** запрещена склейка сырых строк в случайных местах. Промпт собирается из типизированного контракта + версионируемых шаблонов/фикстур с явным разделением *system policy* и *untrusted user data*.
3. **Обязательные порты (Interfaces):**
   - `WorkflowOrchestrator` — в POC in-process + идемпотентный стор; в prod → Temporal / Queues / Workflows.
   - `GuardrailEngine` — fast deterministic pre-check + LLM structured output (`response_format`) + явный fail-mode; в prod → Bedrock/NeMo Guardrails.
   - `TelemetrySink` — structured events (latency, tokens, cost, guardrail hits); в prod → LangFuse / OpenTelemetry.
4. **Минимализм зависимостей в POC:** не тяни тяжёлые фреймворки (Temporal, LangChain, ORM) в 2-часовой POC, если репо требует лёгкости — реализуй порты минимально, а миграцию опиши в Target Architecture.

## Выход (`docs/ARCHITECTURE.md`)
1. **POC Architecture (Now):** схема модулей, контракты портов (TS/Python/Dart интерфейсы), границы владения файлами.
2. **Target Production Architecture (Next / Later):** таблица выбора оркестратора, guardrails, observability, multi-tenancy и конкретные триггеры перехода.
3. Обновление `docs/LEDGER.md` (новые ADR и риски).
