#!/usr/bin/env bash
# Прогон всех режимов в Chromium через serve.py (с CSP). Без Playwright — провал, а не «пропущено».
set -euo pipefail
cd "$(dirname "$0")/.."
NODE_PATH="$(pwd)/node_modules:$(npm root -g 2>/dev/null || true)"; export NODE_PATH
if ! node -e "require('playwright')" 2>/dev/null; then
  echo "  нет playwright: npm ci && npx playwright install chromium"; exit 1
fi
timeout 300 node tests/browser/e2e.cjs
timeout 300 node tests/browser/catalog.cjs
timeout 300 node tests/browser/pwa.cjs
timeout 300 node tests/browser/analysis.cjs
timeout 200 node tests/browser/guards.cjs
timeout 240 node tests/browser/narrow.cjs
timeout 100 node tests/browser/transfer.cjs
