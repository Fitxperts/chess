# Вслепую — тренажёр шахмат без доски

Веб-приложение (один HTML-файл + маленький сервер на стандартной библиотеке Python), которое шаг за шагом учит играть в шахматы вслепую: от цвета полей до партии с движком голосом. Для любителей, шахматных школ и тренеров. Адрес — https://chess.fitxperts.online.

Общие правила работы (коммиты, verify.sh, ревью, сервер) — `CLAUDE.md` репозитория `Fitxperts/claude-setup`.

## Устройство

- `src/app.html` — весь интерфейс (HTML, CSS, JS без фреймворков). `lib/chess.js` — правила (BSD-2), встраивается сборкой.
- `python3 build.py` → `index.html`. **index.html коммитится**: `checks/build.sh` в verify.sh падает, если он устарел.
- `serve.py` — отдаёт страницу со строгим CSP (хеши встроенных скриптов считаются при старте), `/health`, `/metrics`, `POST /api/hit`, статику из `public/`.
- Stockfish 10 (asm.js, GPL-3) грузится с cdn.jsdelivr.net в Web Worker; без него играет встроенный движок.
- `docs/PRODUCT.md` — сценарии и сравнение с рынком, `docs/QA.md` — что проверено, `docs/ROADMAP.md` — что дальше.

## Проверка

`./verify.sh` — ruff, pytest (`tests/`), регрессы, банк уроков, `checks/build.sh`, `checks/browser.sh` (Playwright: все режимы через serve.py с CSP, телефон 390×844).
Локально: `npm install` (playwright 1.63.0, stockfish.js 10.0.2) — в облачной сессии playwright уже есть глобально.

## Правила

- Новый встроенный `<script>` — только без атрибутов (`<script>`), иначе CSP его не пропустит; тест `test_every_inline_script_is_allowed_by_csp`.
- Пользовательские строки в HTML — через `esc()`. Словари по ключам из ввода — `Map`/`Object.create(null)`.
- Счётчики — только числа, без id, IP и текстов (`tests/test_server.py`). Новый тип события — в `EVENTS` serve.py.
- `deploy/project.conf` не менять; сервис пишет только в `data/`.
