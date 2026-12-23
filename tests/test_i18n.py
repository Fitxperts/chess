"""У каждой строки интерфейса есть перевод на английский и узбекский, подстановки совпадают."""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = (ROOT / 'src' / 'app.js').read_text(encoding='utf-8') + (ROOT / 'src' / 'catalog.js').read_text(encoding='utf-8') + (ROOT / 'src' / 'tg.js').read_text(encoding='utf-8') + (ROOT / 'src' / 'course.js').read_text(encoding='utf-8') + (ROOT / 'src' / 'school.js').read_text(encoding='utf-8') + (ROOT / 'src' / 'courses.js').read_text(encoding='utf-8') + (ROOT / 'src' / 'board.js').read_text(encoding='utf-8') + (ROOT / 'src' / 'analysis.js').read_text(encoding='utf-8') + (ROOT / 'src' / 'pwa.js').read_text(encoding='utf-8') + (ROOT / 'src' / 'voice.js').read_text(encoding='utf-8') + (ROOT / 'src' / 'sound.js').read_text(encoding='utf-8')
APP += (ROOT / 'src' / 'transfer.js').read_text(encoding='utf-8')
I18N = (ROOT / 'src' / 'i18n.js').read_text(encoding='utf-8')
CYR = re.compile('[А-Яа-яЁё]')


def ui_keys() -> set[str]:
    keys = set(re.findall(r"(?<![\w.])(?:t|tv)\('((?:[^'\\]|\\.)*)'", APP))
    keys |= set(re.findall(r"pl\([^,]+,'([^']*)'\)", APP))
    for m in re.finditer(r"\{k:'\w+', t:'([^']*)', d:'([^']*)'", APP):
        keys |= set(m.groups())
    keys |= set(re.findall(r"title:'([^']*)'", APP))
    keys |= set(re.findall(r"name:'([^']*)'", APP))
    keys |= set(re.findall(r"desc:'([^']*)'", APP))
    keys |= set(re.findall(r"text:'([^']*)'", APP))   # уроки курса
    keys |= set(re.findall(r"(?<![\w])q:'([^']*\?)'", APP))   # вопросы курсов
    keys |= set(re.findall(r"(?<![\w])why:'([^']*)'", APP))   # объяснения
    keys |= set(re.findall(r"\['(?:yes|no)','([^']*)'\]", APP))
    keys |= set(re.findall(r"\['([^']*\?)','[a-h][1-8]'\]", APP))   # вопросы «где стоит…»
    keys |= set(re.findall(r"(?:escape|castle|ep|promo|pawncap|mate):'([^']*)'", APP))   # задания с целью
    keys |= set(re.findall(r"\['(?:mate|stalemate|play)','([^']*)'\]", APP))   # ответы «мат / пат / игра»
    keys |= set(re.findall(r"\[(?:'(?:full|empty|list|blind)'|\d),'([^']*)'\]", APP))
    keys |= {m.group(2) for m in re.finditer(r"(full|empty|list|blind):'([^']*)'", APP)}
    keys |= set(re.findall(r"\['(?:full|empty|list|blind)','([^']*)'\]", APP))
    keys |= {m.group(2) for m in re.finditer(r"(full|empty|list|blind):'([^']*)'", APP)}
    keys |= set(re.findall(r"\['([^']*)','(?:e4|d4|c4) ", APP))
    keys |= set(re.findall(r"\['[wbr]','([^']*)'\]", APP))
    keys |= set(re.findall(r"\['(?:night|wood|green|grey)','([^']*)'\]", APP))   # цвета доски
    keys |= {m.group(2) for m in re.finditer(r"(won|drawn|lost):'([^']*)'", APP)}
    return {k for k in keys if CYR.search(k)}


def section(lang: str) -> dict[str, str]:
    body = re.search(lang + r': \{\n(.*?)\n\}', I18N, re.DOTALL)
    assert body, lang
    return dict(re.findall(r'^"((?:[^"\\]|\\.)*)": "((?:[^"\\]|\\.)*)",?$', body.group(1), re.MULTILINE))


def test_every_ui_string_translated():
    keys = ui_keys()
    assert len(keys) > 250
    for lang in ('en', 'uz'):
        d = section(lang)
        missing = sorted(keys - d.keys())
        assert not missing, f'{lang}: нет перевода {missing[:10]}'


def test_placeholders_match():
    for lang in ('en', 'uz'):
        for k, v in section(lang).items():
            assert sorted(re.findall(r'\{\w+\}', k)) == sorted(re.findall(r'\{\w+\}', v)), (lang, k, v)
            if '|' in k:
                assert v and '|' not in v or lang == 'en', (lang, k)


def test_no_russian_left_in_translations():
    for lang in ('en', 'uz'):
        for k, v in section(lang).items():
            if k in ('Русская (Кf3)', 'Слушаю… Скажи, например: «конь эф три»'):
                continue
            assert not CYR.search(v), (lang, k, v)
