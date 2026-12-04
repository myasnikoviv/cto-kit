#!/usr/bin/env sh
# Attach cto-kit to the current target git repository (including worktrees) without polluting git status or PR diffs.
# Usage: sh /path/to/cto-kit/install.sh [--copy]
# Prerequisite: Git + Node.js >= 20 (used by scripts/check-gate.mjs & scripts/sync-ledger.mjs).
set -eu

COPY_MODE=0
for arg in "$@"; do
  case "$arg" in
    --copy) COPY_MODE=1 ;;
    *) echo "Unknown option: $arg (supported: --copy)" >&2; exit 1 ;;
  esac
done

KIT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"

if ! TARGET_DIR="$(git rev-parse --show-toplevel 2>/dev/null)"; then
  echo "Error: run install.sh from inside a git repository." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js (>= 20) is required to run cto-kit governance scripts (check-gate.mjs, sync-ledger.mjs)." >&2
  exit 1
fi

NODE_MAJOR="$(node -p "parseInt(process.versions.node.split('.')[0], 10)" 2>/dev/null || echo 0)"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Error: Node.js >= 20 is required (found v$(node -v))." >&2
  exit 1
fi

# 1. Mount or copy cto-kit locally at .cto-kit (guard against existing non-symlink file or directory)
if [ -e "$TARGET_DIR/.cto-kit" ] && [ ! -L "$TARGET_DIR/.cto-kit" ]; then
  if [ "$COPY_MODE" -eq 0 ]; then
    echo "Error: $TARGET_DIR/.cto-kit exists as a real file/directory; remove it or pass --copy." >&2
    exit 1
  fi
fi

if [ "$COPY_MODE" -eq 1 ]; then
  rm -rf "$TARGET_DIR/.cto-kit"
  cp -R "$KIT_DIR" "$TARGET_DIR/.cto-kit"
  rm -rf "$TARGET_DIR/.cto-kit/.git"
else
  ln -sfn "$KIT_DIR" "$TARGET_DIR/.cto-kit"
fi

# 2. Register all skills natively in .agents/skills/ (and .claude/skills/ + .claude/agents/ if .claude exists), never clobbering real files/dirs
mkdir -p "$TARGET_DIR/.agents/skills"
for skill_dir in "$KIT_DIR"/skills/*; do
  [ -d "$skill_dir" ] || continue
  skill_name="$(basename "$skill_dir")"
  target_skill="$TARGET_DIR/.agents/skills/$skill_name"
  if [ -e "$target_skill" ] && [ ! -L "$target_skill" ]; then
    echo "Warning: skipping $target_skill (existing non-symlink file/directory)." >&2
  else
    ln -sfn "$skill_dir" "$target_skill"
  fi
  if [ -d "$TARGET_DIR/.claude" ]; then
    mkdir -p "$TARGET_DIR/.claude/skills"
    claude_skill="$TARGET_DIR/.claude/skills/$skill_name"
    if [ ! -e "$claude_skill" ] || [ -L "$claude_skill" ]; then
      ln -sfn "$skill_dir" "$claude_skill"
    fi
  fi
done

if [ -d "$TARGET_DIR/.claude" ] && [ -d "$KIT_DIR/agents" ]; then
  mkdir -p "$TARGET_DIR/.claude/agents"
  for agent_file in "$KIT_DIR"/agents/*.md; do
    [ -f "$agent_file" ] || continue
    agent_name="$(basename "$agent_file")"
    claude_agent="$TARGET_DIR/.claude/agents/$agent_name"
    if [ ! -e "$claude_agent" ] || [ -L "$claude_agent" ]; then
      ln -sfn "$agent_file" "$claude_agent"
    fi
  done
fi

# 3. Initialize shared, private agent memory bus, and local reports/screenshots dirs (.cto-memory/)
mkdir -p "$TARGET_DIR/.cto-memory/reports/screenshots" \
  "$TARGET_DIR/.cto-memory/shared" \
  "$TARGET_DIR/.cto-memory/agents/orchestrator" \
  "$TARGET_DIR/.cto-memory/agents/product-manager" \
  "$TARGET_DIR/.cto-memory/agents/project-manager" \
  "$TARGET_DIR/.cto-memory/agents/architect" \
  "$TARGET_DIR/.cto-memory/agents/builder" \
  "$TARGET_DIR/.cto-memory/agents/verifier" \
  "$TARGET_DIR/.cto-memory/agents/security-tester" \
  "$TARGET_DIR/.cto-memory/agents/reviewer"

if [ -f "$KIT_DIR/templates/ledger-viewer.html" ]; then
  cp "$KIT_DIR/templates/ledger-viewer.html" "$TARGET_DIR/.cto-memory/reports/ledger-viewer.html"
fi

# 4. Exclude mounted tooling via local git info/exclude (supports standard repos & worktrees; ensures trailing newline)
EXCLUDE_PATH="$(git -C "$TARGET_DIR" rev-parse --git-path info/exclude)"
case "$EXCLUDE_PATH" in
  /*) EXCLUDE_FILE="$EXCLUDE_PATH" ;;
  *) EXCLUDE_FILE="$TARGET_DIR/$EXCLUDE_PATH" ;;
esac
mkdir -p "$(dirname "$EXCLUDE_FILE")"
touch "$EXCLUDE_FILE"

append_exclude() {
  if ! grep -qxF "$1" "$EXCLUDE_FILE"; then
    if [ -s "$EXCLUDE_FILE" ] && [ "$(tail -c 1 "$EXCLUDE_FILE" | wc -l)" -eq 0 ]; then
      printf "\n" >> "$EXCLUDE_FILE"
    fi
    printf "%s\n" "$1" >> "$EXCLUDE_FILE"
  fi
}

append_exclude ".cto-kit"
append_exclude ".cto-memory/"
for skill_dir in "$KIT_DIR"/skills/*; do
  [ -d "$skill_dir" ] || continue
  skill_name="$(basename "$skill_dir")"
  append_exclude ".agents/skills/$skill_name"
  if [ -d "$TARGET_DIR/.claude/skills" ]; then
    append_exclude ".claude/skills/$skill_name"
  fi
done
if [ -d "$TARGET_DIR/.claude/agents" ] && [ -d "$KIT_DIR/agents" ]; then
  for agent_file in "$KIT_DIR"/agents/*.md; do
    [ -f "$agent_file" ] || continue
    append_exclude ".claude/agents/$(basename "$agent_file")"
  done
fi

echo "cto-kit attached to $TARGET_DIR (Node v$(node -v))"
if [ "$COPY_MODE" -eq 1 ]; then
  echo "  - Copied: .cto-kit (container/sandbox-safe)"
else
  echo "  - Mounted: .cto-kit -> $KIT_DIR (use --copy for Docker/isolated sandboxes)"
fi
echo "  - Local reports & viewer ready: .cto-memory/reports/ledger-viewer.html"
echo "  - Local git exclude updated ($EXCLUDE_FILE) — working tree stays clean."
echo "  - Note: if ESLint/Docker scans hidden directories, ignore .cto-kit/ and .cto-memory/ in your tool config."
echo ""
echo "Next prompt for your agent:"
echo '  "Read .cto-kit/ONBOARDING.md and run G-1 onboarding."'
