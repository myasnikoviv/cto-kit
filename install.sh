#!/usr/bin/env sh
# Attach cto-kit to the current target git repository (including worktrees) without polluting git status or PR diffs.
# Prerequisite: Git + Node.js >= 20 (used by scripts/check-gate.mjs & scripts/sync-ledger.mjs).
set -eu

KIT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"

if ! TARGET_DIR="$(git rev-parse --show-toplevel 2>/dev/null)"; then
  echo "Error: run install.sh from inside a git repository." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js (>= 20) is required to run cto-kit governance scripts (check-gate.mjs, sync-ledger.mjs)." >&2
  exit 1
fi

# 1. Mount cto-kit locally at .cto-kit (guard against non-symlink directory)
if [ -d "$TARGET_DIR/.cto-kit" ] && [ ! -L "$TARGET_DIR/.cto-kit" ]; then
  echo "Error: $TARGET_DIR/.cto-kit exists as a real directory; remove or rename it first." >&2
  exit 1
fi
ln -sfn "$KIT_DIR" "$TARGET_DIR/.cto-kit"

# 2. Register all skills natively in .agents/skills/ (and .claude/skills/ if .claude exists), skipping existing real dirs
mkdir -p "$TARGET_DIR/.agents/skills"
for skill_dir in "$KIT_DIR"/skills/*; do
  [ -d "$skill_dir" ] || continue
  skill_name="$(basename "$skill_dir")"
  target_skill="$TARGET_DIR/.agents/skills/$skill_name"
  if [ -d "$target_skill" ] && [ ! -L "$target_skill" ]; then
    echo "Warning: skipping $target_skill (existing non-symlink directory)." >&2
  else
    ln -sfn "$skill_dir" "$target_skill"
  fi
  if [ -d "$TARGET_DIR/.claude" ]; then
    mkdir -p "$TARGET_DIR/.claude/skills"
    claude_skill="$TARGET_DIR/.claude/skills/$skill_name"
    if [ ! -d "$claude_skill" ] || [ -L "$claude_skill" ]; then
      ln -sfn "$skill_dir" "$claude_skill"
    fi
  fi
done

# 3. Initialize shared, private agent memory bus, and local reports/screenshots dirs (.cto-memory/)
mkdir -p "$TARGET_DIR/.cto-memory/reports/screenshots" \
  "$TARGET_DIR/.cto-memory/shared" \
  "$TARGET_DIR/.cto-memory/agents/orchestrator" \
  "$TARGET_DIR/.cto-memory/agents/product-manager" \
  "$TARGET_DIR/.cto-memory/agents/project-manager" \
  "$TARGET_DIR/.cto-memory/agents/architect" \
  "$TARGET_DIR/.cto-memory/agents/verifier" \
  "$TARGET_DIR/.cto-memory/agents/security-tester" \
  "$TARGET_DIR/.cto-memory/agents/reviewer"

if [ -f "$KIT_DIR/templates/ledger-viewer.html" ]; then
  cp "$KIT_DIR/templates/ledger-viewer.html" "$TARGET_DIR/.cto-memory/reports/ledger-viewer.html"
fi

# 4. Exclude mounted tooling via local git info/exclude (supports standard repos & worktrees; never dirties .gitignore)
EXCLUDE_PATH="$(git -C "$TARGET_DIR" rev-parse --git-path info/exclude)"
case "$EXCLUDE_PATH" in
  /*) EXCLUDE_FILE="$EXCLUDE_PATH" ;;
  *) EXCLUDE_FILE="$TARGET_DIR/$EXCLUDE_PATH" ;;
esac
mkdir -p "$(dirname "$EXCLUDE_FILE")"
touch "$EXCLUDE_FILE"
for entry in ".cto-kit" ".cto-memory/"; do
  grep -qxF "$entry" "$EXCLUDE_FILE" || printf "%s\n" "$entry" >> "$EXCLUDE_FILE"
done
for skill_dir in "$KIT_DIR"/skills/*; do
  [ -d "$skill_dir" ] || continue
  skill_name="$(basename "$skill_dir")"
  entry=".agents/skills/$skill_name"
  grep -qxF "$entry" "$EXCLUDE_FILE" || printf "%s\n" "$entry" >> "$EXCLUDE_FILE"
  if [ -d "$TARGET_DIR/.claude/skills" ]; then
    c_entry=".claude/skills/$skill_name"
    grep -qxF "$c_entry" "$EXCLUDE_FILE" || printf "%s\n" "$c_entry" >> "$EXCLUDE_FILE"
  fi
done

echo "cto-kit attached to $TARGET_DIR"
echo "  - Mounted: .cto-kit -> $KIT_DIR"
echo "  - Local reports & viewer ready: .cto-memory/reports/ledger-viewer.html"
echo "  - Local git exclude updated ($EXCLUDE_FILE) — working tree stays clean."
echo ""
echo "Next prompt for your agent:"
echo '  "Read .cto-kit/ONBOARDING.md and run G-1 onboarding."'
