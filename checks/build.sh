#!/usr/bin/env bash
# index.html в репозитории совпадает со сборкой из src/ и lib/ — иначе на сервер уедет старая страница.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cp -r src lib public build.py "$tmp/"
python3 -I "$tmp/build.py" >/dev/null
if ! cmp -s "$tmp/index.html" index.html || ! cmp -s "$tmp/public/sw.js" public/sw.js; then
  echo "  index.html или версия кэша в public/sw.js устарели: запусти python3 build.py и закоммить"; exit 1
fi
