#!/usr/bin/env bash
# Каждая задача «мат в 2» решается заявленным ключом, и он единственный.
set -euo pipefail
cd "$(dirname "$0")/.."
timeout 300 node tests/browser/mate2.cjs
