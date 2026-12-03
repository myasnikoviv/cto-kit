# Stack Architecture Best Practices: Dart / Flutter

## 1. Layers & Boundaries
- **Feature-First + Layered Separation:**
  - `domain/` — immutable Dart entities, value objects, and `abstract interface class` ports. **Zero** `package:flutter/*` imports.
  - `application/` — state management / use-cases (BLoC / Riverpod / ChangeNotifier).
  - `infrastructure/` — port implementations (Dio/HTTP, local DB, platform channels) with DTO ↔ Entity mapping.
  - `presentation/` — widgets and view logic only.

## 2. OOP, Immutability & Typing
- **Sealed Classes & Exhaustive Switch (Dart 3):** use `sealed class` for states and `Result<T, E>` so the compiler enforces exhaustive handling.
- **Encapsulation & `final`/`interface`:** use `final class` for implementations and `abstract interface class` for ports. Never expose mutable collections directly (`UnmodifiableListView` or copies).
- **Strict Analyzer:** `dart analyze --fatal-infos` — zero warnings, unused imports, or implicit `dynamic`.

## 3. Flutter & Lifecycle
- **Composition over Inheritance:** small `const` widgets over monolithic `build()` methods.
- **Resource Disposal:** always dispose `StreamSubscription`, `AnimationController`, `TextEditingController`, `Timer`, and `FocusNode` in `dispose()`.
- **Async Safety:** check `if (!mounted) return;` (or `ref.mounted`) after `await` before touching `BuildContext` or `setState`.
