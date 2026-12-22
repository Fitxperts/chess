# Вслепую — тренажёр шахмат без доски

Веб-приложение (один HTML-файл + маленький сервер на стандартной библиотеке Python), которое шаг за шагом учит играть в шахматы вслепую: от цвета полей до партии с движком голосом. Для любителей, шахматных школ и тренеров. Адрес — https://chess.fitxperts.online.

Образец: https://unichess.ru (разбор — `replica/recon.md`, матрица — `replica/features.csv`)

Общие правила работы (коммиты, verify.sh, ревью, сервер) — `CLAUDE.md` репозитория `Fitxperts/claude-setup`.

Образец: https://unichess.ru

## Устройство

- `src/app.html` — весь интерфейс (HTML, CSS, JS без фреймворков); логика — `src/app.js`, задачи по темам и штурм — `src/catalog.js`. `lib/chess.js` — правила (BSD-2), встраивается сборкой.
- `python3 build.py` → `index.html`. **index.html коммитится**: `checks/build.sh` в verify.sh падает, если он устарел.
- Сборка пишет ещё `public/sw.js` (из `src/sw.js`) и `public/builtin.js` (движок для потока) — тоже коммитятся. Новый файл, нужный без сети, — в `CORE` или `HEAVY` в `build.py`; правка `serve.py` тоже требует пересборки.
- `src/voice.js` — голос, `src/sound.js` — звук, `src/pwa.js` — установка и офлайн, `src/school.js` — уровни, `src/board.js` — фигуры, цвета, стрелки, перетаскивание, `src/analysis.js` — доска анализа (свой поток Stockfish).
- `serve.py` — отдаёт страницу со строгим CSP (хеши встроенных скриптов считаются при старте), `/health`, `/metrics`, `POST /api/hit`, статику из `public/`.
- Stockfish 10 (GPL-3) — `public/stockfish/`, свой сервер, Web Worker (WASM или asm.js); без него играет встроенный движок.
- Задачи по темам — `public/puzzles/<раздел>.json` из базы Lichess (CC0): `python3 -I tools/build_puzzles.py lichess_db_puzzle.csv.zst`. Темы в `CATALOG` (src/catalog.js) и `SECTIONS` (tools/build_puzzles.py) должны совпадать — `tests/test_puzzles.py`.
- Telegram: `src/tg.js` — мост Mini App и ссылки `?open=…`; `tgbot.py` — бот (запускается из serve.py, если есть `BOT_TOKEN`).
- `docs/HANDOFF.md` — как продолжить с места остановки, чек-лист телефона. `docs/PRODUCT.md` — сценарии и сравнение с рынком, `docs/QA.md` — что проверено, `docs/ROADMAP.md` — что дальше.

## Проверка

`./verify.sh` — ruff, pytest (`tests/`), регрессы, банк уроков, `checks/build.sh`, `checks/browser.sh` (Playwright: все режимы через serve.py с CSP, телефон 390×844).
Локально: `npm install` (playwright 1.63.0) — в облачной сессии playwright уже есть глобально.

## Правила

- Новый встроенный `<script>` — только без атрибутов (`<script>`), иначе CSP его не пропустит; тест `test_every_inline_script_is_allowed_by_csp`.
- Пользовательские строки в HTML — через `esc()`. Словари по ключам из ввода — `Map`/`Object.create(null)`.
- Счётчики — только числа, без id, IP и текстов (`tests/test_server.py`). Новый тип события — в `EVENTS` serve.py.
- `deploy/project.conf` не менять; сервис пишет только в `data/`.
