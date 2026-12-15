"""Бот: задача дня строится из базы задач, команды отвечают кнопкой Mini App, чужие чаты игнорируются."""

import datetime as dt
from pathlib import Path

import tgbot

ROOT = Path(__file__).resolve().parent.parent
PZ = ROOT / 'public' / 'puzzles'


def test_apply_uci_special_moves():
    b, _ = tgbot.parse_fen('r3k2r/8/8/3pP3/8/8/8/R3K2R w KQkq d6')
    tgbot.apply_uci(b, 'e1g1')
    assert b['g1'] == ('w', 'k') and b['f1'] == ('w', 'r') and 'h1' not in b
    tgbot.apply_uci(b, 'e5d6')
    assert b['d6'] == ('w', 'p') and 'd5' not in b
    b2, _ = tgbot.parse_fen('8/P7/8/8/8/8/8/k6K w - -')
    tgbot.apply_uci(b2, 'a7a8q')
    assert b2['a8'] == ('w', 'q')


def test_daily_is_stable_and_has_spoiler():
    day = dt.date(2026, 12, 15)
    a = tgbot.daily_message(PZ, 'https://x.test', 'ru', day)
    b = tgbot.daily_message(PZ, 'https://x.test', 'ru', day)
    assert a and a == b
    text, kb = a
    assert 'Белые:' in text and '<tg-spoiler>' in text and 'Кр' in text
    url = kb['inline_keyboard'][0][0]['web_app']['url']
    assert url.startswith('https://x.test/?open=pz.tactics.')
    en = tgbot.daily_message(PZ, 'https://x.test', 'en', day)
    assert en and 'White:' in en[0]


def test_daily_changes_with_date():
    days = {tgbot.daily_message(PZ, 'l', 'ru', dt.date(2026, 12, d))[0] for d in range(1, 8)}  # type: ignore[index]
    assert len(days) >= 6


def test_commands_and_private_only():
    sent = []
    bot = tgbot.Bot('T', 'https://x.test', PZ, call=lambda m, p: sent.append((m, p)) or [])
    bot.handle({'message': {'chat': {'id': 1, 'type': 'private'}, 'from': {'language_code': 'uz'}, 'text': '/start'}})
    assert sent[-1][0] == 'sendMessage' and 'Taxtasiz' in sent[-1][1]['text']
    assert sent[-1][1]['reply_markup']['inline_keyboard'][0][0]['web_app']['url'] == 'https://x.test/?lang=uz'
    bot.handle({'message': {'chat': {'id': 1, 'type': 'private'}, 'from': {'language_code': 'ru'}, 'text': '/storm'}})
    assert 'open=storm' in sent[-1][1]['reply_markup']['inline_keyboard'][0][0]['web_app']['url']
    bot.handle({'message': {'chat': {'id': 1, 'type': 'private'}, 'from': {}, 'text': '/daily@vslepuyu_bot'}})
    assert sent[-1][1]['parse_mode'] == 'HTML'
    n = len(sent)
    bot.handle({'message': {'chat': {'id': -5, 'type': 'group'}, 'text': '/start'}})
    bot.handle({'message': {'chat': {'id': 1, 'type': 'private'}, 'text': 'привет'}})
    assert len(sent) == n


def test_setup_sets_menu_button():
    calls = []
    tgbot.Bot('T', 'https://x.test/', PZ, call=lambda m, p: calls.append((m, p))).setup()
    menu = next(p for m, p in calls if m == 'setChatMenuButton')
    assert menu['menu_button']['web_app']['url'] == 'https://x.test/'
    assert sum(1 for m, _ in calls if m == 'setMyCommands') == 3
    descs = [p for m, p in calls if m == 'setMyDescription']
    assert len(descs) == 3 and all(len(p['description']) <= 512 for p in descs)
    assert all(len(p['name']) <= 64 for m, p in calls if m == 'setMyName')
    assert all(len(p['short_description']) <= 120 for m, p in calls if m == 'setMyShortDescription')


def test_setup_survives_name_rate_limit():
    def call(m, p):
        if m == 'setMyName':
            raise RuntimeError('Too Many Requests')
    tgbot.Bot('T', 'https://x.test', PZ, call=call).setup()


def test_poll_survives_bad_update():
    bot = tgbot.Bot('T', 'l', PZ)
    bot.call = lambda m, p: [{'update_id': 7, 'message': {'chat': {'id': 1, 'type': 'private'}, 'text': '/start'}}] if m == 'getUpdates' else (_ for _ in ()).throw(RuntimeError('x'))
    bot.poll_once()
    assert bot.offset == 8
