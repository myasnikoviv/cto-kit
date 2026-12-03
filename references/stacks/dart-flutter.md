# Stack Architecture Best Practices: Dart / Flutter

## 1. Слои и границы
- **Feature-first + Layered Separation:**
  - `domain/` — чистые Dart-сущности (immutable), value objects и абстрактные репозитории/порты (`abstract interface class`). **Запрещён** импорт `package:flutter/*`.
  - `application/` — state management / use-cases (BLoC / Riverpod / ChangeNotifier), координирующие домен.
  - `infrastructure/` — реализация портов (HTTP/Dio, local DB, platform channels) с маппингом DTO ↔ Domain Entity.
  - `presentation/` — только виджеты и view-логика.

## 2. OOP, Иммутабельность и Типизация
- **Sealed Classes & Exhaustive Switch (Dart 3):** используй `sealed class` для состояний и результатов (`Result<T, E>` / `AsyncState`), чтобы компилятор проверял обработку всех веток.
- **Encapsulation & `final`/`interface`:** используй `final class` для реализаций и `abstract interface class` для портов. Не выставляй мутабельные `List`/`Map` наружу (отдавай `UnmodifiableListView` или копию).
- **Strict Analyzer:** `dart analyze --fatal-infos` — никаких предупреждений, неиспользуемых импортов или неявных `dynamic`.

## 3. Flutter & Lifecycle
- **Widget Composition over Inheritance:** маленькие `const`-виджеты вместо монолитных `build()`-методов.
- **Resource Disposal:** все `StreamSubscription`, `AnimationController`, `TextEditingController`, `Timer` и `FocusNode` обязательно освобождаются в `dispose()`.
- **Async Safety:** проверка `if (!mounted) return;` (или `ref.mounted`) после `await` перед обращением к `BuildContext` или `setState`.
