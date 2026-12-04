#!/usr/bin/env sh
# Attach cto-kit to the current target git repository (including worktrees) without polluting git status or PR diffs.
set -eu

KIT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
TARGET_DIR="$(pwd)"

if ! git -C "$TARGET_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "Error: run install.sh from inside a git repository." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Warning: Node.js (>=20) not found on PATH; scripts/check-gate.mjs requires Node 20+." >&2
fi

# 1. Mount cto-kit locally at .cto-kit
ln -sfn "$KIT_DIR" "$TARGET_DIR/.cto-kit"

# 2. Register all skills natively in .agents/skills/ (and .claude/skills/ if .claude exists)
mkdir -p "$TARGET_DIR/.agents/skills"
for skill_dir in "$KIT_DIR"/skills/*; do
  [ -d "$skill_dir" ] || continue
  skill_name="$(basename "$skill_dir")"
  ln -sfn "$skill_dir" "$TARGET_DIR/.agents/skills/$skill_name"
  if [ -d "$TARGET_DIR/.claude" ]; then
    mkdir -p "$TARGET_DIR/.claude/skills"
    ln -sfn "$skill_dir" "$TARGET_DIR/.claude/skills/$skill_name"
  fi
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

# 4. Exclude mounted tooling via local git info/exclude (supports standard repos & worktrees; never dirties .gitignore)
EXCLUDE_PATH="$(git -C "$TARGET_DIR" rev-parse --git-path info/exclude)"
case "$EXCLUDE_PATH" in
  /*) EXCLUDE_FILE="$EXCLUDE_PATH" ;;
  *) EXCLUDE_FILE="$TARGET_DIR/$EXCLUDE_PATH" ;;
esac
mkdir -p "$(dirname "$EXCLUDE_FILE")"
touch "$EXCLUDE_FILE"
for entry in ".cto-kit" ".cto-memory/" ".agents/skills/" ".claude/skills/"; do
  grep -qxF "$entry" "$EXCLUDE_FILE" || printf "%s\n" "$entry" >> "$EXCLUDE_FILE"
done

echo "cto-kit attached to $TARGET_DIR"
echo "  - Mounted: .cto-kit -> $KIT_DIR"
echo "  - Skills registered in .agents/skills/: $(ls "$TARGET_DIR/.agents/skills" | tr '\n' ' ')"
echo "  - Memory bus & local reports ready: .cto-memory/reports/"
echo "  - Local git exclude updated ($EXCLUDE_FILE) — working tree stays clean."
echo ""
echo "Next prompt for your agent:"
echo '  "Read .cto-kit/ONBOARDING.md and run G-1 onboarding."'
