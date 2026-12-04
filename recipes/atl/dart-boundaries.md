# ATL Recipe: Dart / Flutter (`dart test` + `dart:io`, 0 Dependencies)

Generates an automated architecture boundary test from rules extracted during `repo-audit` into `.cto-memory/reports/ledger.json`.

## Generator Template `test/architecture_test.dart`

```dart
// Use `package:flutter_test/flutter_test.dart` in Flutter projects, or `package:test/test.dart` in pure Dart packages.
import 'dart:io';
import 'package:flutter_test/flutter_test.dart'; // or 'package:test/test.dart' for pure Dart

final _importRe = RegExp(r'''^\s*(?:import|export)\s+['"]([^'"]+)['"]''', multiLine: true);

void main() {
  test('enforces module boundaries derived from repo docs (ATL)', () {
    // Populated deterministically from Rule Enforcement Matrix (.cto-memory/reports/ledger.json):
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

## CI Wiring
- Ensure CI runs `dart analyze --fatal-infos` and `dart test` (or `flutter test`).
