#!/usr/bin/env bash
# Единственный критерий готовности проекта.
# Зелёный = можно коммитить. Красный = проект не существует.
#
# Регрессы НЕ прописываются здесь руками: всё, что лежит в
# tests/regression/, подхватывается автоматически. Чтобы закрыть
# найденный клиентом баг, достаточно положить туда новый тест —
# это делает Claude по команде /инцидент.

set -uo pipefail
cd "$(dirname "$0")"

FAIL=0
step() { printf '\n=== %s\n' "$1"; }
check() {
  if "$@"; then echo "  OK"; else echo "  ПРОВАЛ: $*"; FAIL=1; fi
}

# ---------- 1. Стиль и очевидные ошибки ----------
if command -v ruff >/dev/null 2>&1; then
  step "Линтер"
  check ruff check --quiet .
fi

# ---------- 2. Типы: ловит несуществующие поля и методы ----------
if command -v pyright >/dev/null 2>&1; then
  step "Проверка типов"
  check pyright
fi

# ---------- 3. Тесты ----------
if [ -d tests ] && command -v pytest >/dev/null 2>&1; then
  step "Тесты"
  check pytest -q --no-header --ignore=tests/regression
fi

# ---------- 4. Регрессы: каждый закрытый инцидент ----------
# Ничего дописывать не нужно — каталог сканируется целиком.
if [ -d tests/regression ] && command -v pytest >/dev/null 2>&1; then
  N=$(find tests/regression -name 'test_*.py' | wc -l)
  step "Регрессы ($N закрытых инцидентов)"
  if [ "$N" -gt 0 ]; then
    check pytest -q --no-header tests/regression
  else
    echo "  пока пусто"
  fi
fi

# ---------- 5. Секреты ----------
step "Секреты"
if git ls-files -z 2>/dev/null | xargs -0 grep -lIE \
     '(sk-[A-Za-z0-9_-]{20,}|[0-9]{8,10}:[A-Za-z0-9_-]{35}|AKIA[0-9A-Z]{16})' \
     2>/dev/null | grep -v example; then
  echo "  ПРОВАЛ: в отслеживаемых файлах найдены ключи"
  FAIL=1
else
  echo "  OK"
fi

# ---------- 5а. Банк уроков: ошибки, которые уже случались в проектах ----------
# Ключи уроков и правила — lessons/ в Fitxperts/claude-setup. Обходить нельзя: чинится причина.
if [ -f tools/lesson_checks.py ]; then
  step "Банк уроков"
  check python3 -I tools/lesson_checks.py .
fi

# ---------- Образец: матрица функций ----------
if [ -f tools/obrazets_check.py ]; then
  step "Образец и матрица функций"
  check python3 -I tools/obrazets_check.py .
fi

# ---------- 6. Проект собирается ----------
if [ -f Dockerfile ] && command -v docker >/dev/null 2>&1; then
  step "Сборка образа"
  check docker build -q -t "verify-$(basename "$PWD")" .
fi

# ---------- 7. Комплектность ----------
step "Комплектность"
for f in .env.example README.md; do
  if [ -f "$f" ]; then echo "  OK   $f"; else echo "  НЕТ  $f"; FAIL=1; fi
done

# ---------- 8. Локальные проверки проекта ----------
# Всё исполняемое из checks/ запускается автоматически.
if [ -d checks ]; then
  for c in checks/*.sh; do
    [ -x "$c" ] || continue
    step "Проверка: $(basename "$c" .sh)"
    check bash "$c"
  done
fi

printf '\n'
if [ "$FAIL" -eq 0 ]; then
  echo "VERIFY: зелёный — можно коммитить"
  exit 0
else
  echo "VERIFY: красный — коммитить нельзя"
  exit 1
fi
