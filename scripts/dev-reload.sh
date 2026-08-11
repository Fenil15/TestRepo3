#!/usr/bin/env bash
# Minimal dev runner without external dependencies.
# Restarts the server on file changes if entr(1) is available; otherwise runs once.
set -euo pipefail
if command -v entr >/dev/null 2>&1; then
  printf "%s\n" server.js src/**/*.js | entr -r node server.js
else
  echo "entr not found; running once. Install entr for auto-reload."
  node server.js
fi
