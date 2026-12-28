#!/usr/bin/env bash
# PostToolUse hook: after Claude edits or writes a file, fix its lint and formatting in place, so
# problems never pile up for the pre-push check. It only fixes: whatever eslint can't fix is left
# for Claude to see at push time. Never blocks the edit.
# Prettier and eslint run from client/, with the same config `make format` and `make lint-fix` use.
cd "$CLAUDE_PROJECT_DIR" || exit 0
file=$(jq -r '.tool_input.file_path // empty')
[ -f "$file" ] || exit 0
file=$(cd "$(dirname "$file")" && pwd)/$(basename "$file")
client="$CLAUDE_PROJECT_DIR/client"
prettier() { (cd "$client" && node_modules/.bin/prettier --config .prettierrc --write --ignore-unknown "$file") >/dev/null 2>&1; }

case "$file" in
  */node_modules/* | */dist/* | */gen/*) exit 0 ;;
  "$client"/*.ts | "$client"/*.tsx)
    (cd "$client" && node_modules/.bin/eslint --fix --no-warn-ignored "$file") >/dev/null 2>&1
    prettier
    ;;
  *.ts | *.tsx | *.json | *.md) prettier ;;
  *.go) gofmt -w "$file" >/dev/null 2>&1 ;;
esac
exit 0
