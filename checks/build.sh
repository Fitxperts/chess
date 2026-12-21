#!/usr/bin/env bash
# index.html, public/sw.js и public/builtin.js в репозитории совпадают со сборкой — иначе на сервер уедет старая страница
# или старый список файлов для работы без сети.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cp -r src lib public build.py serve.py "$tmp/"
python3 -I "$tmp/build.py" >/dev/null
for f in index.html public/sw.js public/builtin.js; do
  if ! cmp -s "$tmp/$f" "$f"; then
    echo "  $f устарел: запусти python3 build.py и закоммить"; exit 1
  fi
done
