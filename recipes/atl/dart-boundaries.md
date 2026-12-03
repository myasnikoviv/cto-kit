# ATL Recipe: Dart / Flutter (`dart test` + `dart:io`, 0 Dependencies)

Проверяет границы слоёв (например, `lib/domain/` не импортирует `package:flutter/` или `lib/infra/`) встроенными средствами `dart:io`.

## Шаблон `test/architecture_test.dart`

```dart
import 'dart:io';
import 'package:test/test.dart';

final _importRe = RegExp(r'''^\s*(?:import|export)\s+['"]([^'"]+)['"]''', multiLine: true);

void main() {
  test('enforces module boundaries (ATL)', () {
    final rules = <({String dir, RegExp forbid, String reason})>[
      (
        dir: 'lib/domain',
        forbid: RegExp(r'^package:flutter/|/infra/|/ui/'),
        reason: 'domain layer must not depend on Flutter, UI or infra',
      ),
      (
        dir: 'lib/ui',
        forbid: RegExp(r'/infra/'),
        reason: 'UI layer must talk to domain/application ports, not infra',
      ),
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

## Рекомендуемые гейты в CI
- `dart analyze --fatal-infos`
- `dart test` (или `flutter test`)
