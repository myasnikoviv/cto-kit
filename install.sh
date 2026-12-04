#!/usr/bin/env sh
# Attach cto-kit to the current target repository without polluting git status or PR diffs.
set -eu

KIT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
TARGET_DIR="$(pwd)"

if [ ! -d "$TARGET_DIR/.git" ]; then
  echo "Error: run install.sh from the root of a git repository." >&2
  exit 1
fi

# 1. Mount cto-kit locally at .cto-kit
ln -sfn "$KIT_DIR" "$TARGET_DIR/.cto-kit"

# 2. Register all skills natively in .agents/skills/ (Antigravity / Codex / Claude Code)
mkdir -p "$TARGET_DIR/.agents/skills"
for skill_dir in "$KIT_DIR"/skills/*; do
  [ -d "$skill_dir" ] || continue
  skill_name="$(basename "$skill_dir")"
  ln -sfn "$skill_dir" "$TARGET_DIR/.agents/skills/$skill_name"
done

# 3. Initialize shared, private agent memory bus, and local reports dir (.cto-memory/)
mkdir -p "$TARGET_DIR/.cto-memory/reports" \
  "$TARGET_DIR/.cto-memory/shared" \
  "$TARGET_DIR/.cto-memory/agents/orchestrator" \
  "$TARGET_DIR/.cto-memory/agents/product-manager" \
  "$TARGET_DIR/.cto-memory/agents/project-manager" \
  "$TARGET_DIR/.cto-memory/agents/architect" \
  "$TARGET_DIR/.cto-memory/agents/verifier" \
  "$TARGET_DIR/.cto-memory/agents/security-tester" \
  "$TARGET_DIR/.cto-memory/agents/reviewer"

# 4. Exclude mounted tooling via local .git/info/exclude (never dirties repo .gitignore)
EXCLUDE_FILE="$TARGET_DIR/.git/info/exclude"
mkdir -p "$(dirname "$EXCLUDE_FILE")"
touch "$EXCLUDE_FILE"
for entry in ".cto-kit" ".cto-memory/" ".agents/skills/"; do
  grep -qxF "$entry" "$EXCLUDE_FILE" || printf "%s\n" "$entry" >> "$EXCLUDE_FILE"
done

echo "cto-kit attached to $TARGET_DIR"
echo "  - Mounted: .cto-kit -> $KIT_DIR"
echo "  - Skills registered in .agents/skills/: $(ls "$TARGET_DIR/.agents/skills" | tr '\n' ' ')"
echo "  - Memory bus ready: .cto-memory/"
echo "  - Local git exclude updated (.git/info/exclude) — working tree stays clean."
echo ""
echo "Next prompt for your agent:"
echo '  "Read .cto-kit/ONBOARDING.md and run Stage 0 onboarding."'
