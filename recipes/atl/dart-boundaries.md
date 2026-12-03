# ATL Recipe: Dart / Flutter (`dart test` + `dart:io`, 0 Dependencies)

Механизм генерации архитектурного теста из правил, извлечённых на этапе `repo-audit` в `docs/LEDGER.md`.

## Генераторный шаблон `test/architecture_test.dart`

```dart
import 'dart:io';
import 'package:test/test.dart';

final _importRe = RegExp(r'''^\s*(?:import|export)\s+['"]([^'"]+)['"]''', multiLine: true);

void main() {
  test('enforces module boundaries derived from repo docs (ATL)', () {
    // Заполняется детерминированно из Rule Enforcement Matrix (docs/LEDGER.md):
    final rules = <({String dir, RegExp forbid, String reason})>[
      // (dir: '<source_layer_dir>', forbid: RegExp(r'<forbidden_pattern>'), reason: '<rule_from_doc>'),
    ];

    final violations = <String>[];
    for (final rule in rules) {
      final root = Directory(rule.dir);
      if (!root.existsSync()) continue;
      for (final entity in root.listSync(recursive: true)) {
        if (entity is! File || !entity.path.endsWith('.dart')) continue;
        final content = entity.readAsStringSync();
        for (final match in _importRe.allMatches(content)) {
          final uri = match.group(1)!;
          if (rule.forbid.hasMatch(uri)) {
            violations.add('${entity.path} imports "$uri" (${rule.reason})');
          }
        }
      }
    }
    expect(violations, isEmpty);
  });
}
```

## Интеграция в CI
- Проверить наличие в CI: `dart analyze --fatal-infos` и `dart test` (или `flutter test`).
