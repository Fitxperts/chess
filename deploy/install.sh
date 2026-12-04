#!/usr/bin/env bash
# =====================================================================
#  Установка и обновление «Вслепую» на сервере.
#  Запускается от root и НИКОГДА ничего не спрашивает: всё берётся из
#  deploy/project.conf. Повторный запуск безопасен.
#
#  Вручную:      sudo bash deploy/install.sh
#  Агентом VPS:  sudo ops install chess   (и автоматически при автодеплое)
#
#  Прокси на сервере — Nginx Proxy Manager в Docker. Здесь веб-серверы
#  не ставятся и порты 80/443 не занимаются.
# =====================================================================
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"

# shellcheck source=project.conf
. deploy/project.conf
UNIT="${UNIT:-$NAME}"; RUN_USER="${RUN_USER:-$NAME}"; ENTRY="${ENTRY:-python serve.py}"; PORT="${PORT:-}"

say() { printf '  %s\n' "$1"; }
die() { printf 'ОШИБКА: %s\n' "$1" >&2; exit 1; }

[ "$(id -u)" = 0 ] || die "запускать от root"
[[ "$NAME" =~ ^[a-z0-9-]{2,40}$ ]] || die "NAME в deploy/project.conf: латиница, цифры, дефис"
[[ "$UNIT" =~ ^[a-z0-9-]{2,40}$ ]] || die "UNIT в deploy/project.conf: латиница, цифры, дефис"
[[ "$RUN_USER" =~ ^[a-z][a-z0-9-]{1,31}$ ]] || die "RUN_USER в deploy/project.conf"
[[ "$PORT" =~ ^[0-9]{4,5}$ ]] || die "PORT в deploy/project.conf: число 1024–65535"
[ "$RUN_USER" != root ] || die "сервис не должен работать от root"
[ -f index.html ] || die "нет index.html — соберите: python3 build.py"

echo "Установка $NAME ($ROOT)"

# 1. Пользователь сервиса: без пароля и входа
id "$RUN_USER" >/dev/null 2>&1 || { useradd --system --no-create-home --shell /usr/sbin/nologin "$RUN_USER"; say "создан пользователь $RUN_USER"; }

# 2. Python-окружение (сторонних зависимостей нет)
python3 -I -c 'import venv, ensurepip' 2>/dev/null || { say "ставлю python3-venv"; DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3-venv >/dev/null; }
[ -x .venv/bin/python ] || python3 -m venv .venv
.venv/bin/pip install -q --disable-pip-version-check -r requirements.txt
say "окружение готово"

# 3. .env (секретов нет; файл нужен для EnvironmentFile)
if [ ! -f .env ]; then cp .env.example .env; say "создан .env из .env.example"; fi
chown root:"$RUN_USER" .env; chmod 640 .env

# 4. Данные (анонимные счётчики): пишет только сервис
install -d -o "$RUN_USER" -g "$RUN_USER" -m 750 "$ROOT/data"
say "каталог данных $ROOT/data"

# 5. systemd-сервис
cat > "/etc/systemd/system/$UNIT.service" <<UNIT_EOF
[Unit]
Description=$NAME — тренажёр слепых шахмат
After=network-online.target docker.service
Wants=network-online.target

[Service]
User=$RUN_USER
Group=$RUN_USER
WorkingDirectory=$ROOT
EnvironmentFile=$ROOT/.env
# порт из deploy/project.conf главнее .env
ExecStart=/usr/bin/env PORT=$PORT $ROOT/.venv/bin/$ENTRY
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ProtectHome=true
ReadWritePaths=$ROOT/data

[Install]
WantedBy=multi-user.target
UNIT_EOF
systemctl daemon-reload
systemctl enable -q "$UNIT"
systemctl restart "$UNIT"

# 6. Проверка: сервис жив и слушает порт
for _ in $(seq 1 15); do
  sleep 1
  systemctl is-active --quiet "$UNIT" || continue
  ss -ltn "( sport = :$PORT )" | grep -q LISTEN && break
done
if ! systemctl is-active --quiet "$UNIT"; then
  journalctl -u "$UNIT" -n 30 --no-pager; die "сервис $UNIT не запустился"
fi
if ! ss -ltn "( sport = :$PORT )" | grep -q LISTEN; then
  journalctl -u "$UNIT" -n 30 --no-pager; die "сервис запущен, но порт $PORT не слушается"
fi
say "сервис $UNIT работает, порт $PORT"
echo "Готово."
