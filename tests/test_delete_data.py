"""Страница «Удаление данных»: отдаётся, на ru/uz/en, без заглушек, говорит то же, что делает код."""

import re
import threading
import urllib.request
from pathlib import Path

import serve

ROOT = Path(__file__).resolve().parent.parent
PAGE = (ROOT / 'public' / 'delete-data.html').read_text(encoding='utf-8')
I18N = (ROOT / 'src' / 'i18n.js').read_text(encoding='utf-8')
APP = (ROOT / 'src' / 'app.js').read_text(encoding='utf-8')


def test_served_as_html(tmp_path):
    server = serve.make_server('127.0.0.1', 0, serve.App(ROOT, tmp_path))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        url = f'http://127.0.0.1:{server.server_address[1]}/delete-data'
        with urllib.request.urlopen(url, timeout=5) as r:
            assert r.status == 200 and r.headers['Content-Type'].startswith('text/html')
            assert 'chess.fitxperts.online' in r.read().decode('utf-8')
    finally:
        server.shutdown()
        server.server_close()


def test_three_languages_no_placeholders():
    for lang in ('ru', 'uz', 'en'):
        assert f'<section id="{lang}" lang="{lang}">' in PAGE
    assert '⚠' not in PAGE and 'заполнить' not in PAGE


def test_local_links_exist():
    for href in re.findall(r'href="(/[^"#]*)"', PAGE):
        assert href == '/' or href in serve.STATIC, href


def test_button_names_match_interface():
    for ru in ('Настройки', 'Сбросить прогресс', 'Удалить', 'Сохранить файл'):
        assert ru in PAGE, ru
        for lang in ('en', 'uz'):
            block = I18N.split(f'\n{lang}: {{', 1)[1]
            found = re.search(rf'^"{re.escape(ru)}": "([^"]+)"', block, re.MULTILINE)
            assert found and found.group(1) in PAGE, f'{lang}: перевод «{ru}» не совпадает со страницей'


def test_claims_match_code():
    days = re.search(r'^KEEP_UID_DAYS = (\d+)', (ROOT / 'serve.py').read_text(encoding='utf-8'), re.MULTILINE)
    assert days, 'нет KEEP_UID_DAYS в serve.py'
    for lang in ('ru', 'uz', 'en'):
        section = PAGE.split(f'<section id="{lang}"', 1)[1].split('</section>', 1)[0]
        assert re.findall(r'(\d+) (?:дней|kun|days)', section) == [days.group(1)] * 2, f'{lang}: срок отпечатка не совпадает с кодом'
    assert "localStorage.setItem('vslepuyu_uid'" in APP
    assert 'SpeechRecognition' in APP and "'/stockfish/stockfish.wasm.js'" in APP and 'jsdelivr' not in APP + PAGE


def test_settings_link_and_offline_copy():
    assert 'href="/delete-data#${LANG}"' in APP
    assert '"Как удалить данные":' in I18N.split('\nen: {', 1)[1]
    assert '"Как удалить данные":' in I18N.split('\nuz: {', 1)[1]
    assert "'/delete-data'" in (ROOT / 'public' / 'sw.js').read_text(encoding='utf-8')
