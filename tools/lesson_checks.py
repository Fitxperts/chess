#!/usr/bin/env python3
"""Банк уроков машиной: ищет в проекте ошибки, которые уже стоили времени (lessons/ в Fitxperts/claude-setup).

Запуск: python3 -I tools/lesson_checks.py [каталог]   — код выхода 3, если что-то нашлось (1 — сама проверка упала).
Код не выполняется: Python разбирается через ast, остальное — построчно. Каталоги tests/, .venv/ и т. п. пропускаются.
Каждая находка — ключ урока: подробности и правило в lessons/<область>.md.
"""

import ast
import re
import sys
from pathlib import Path

SKIP_DIRS = {".git", ".venv", "venv", "node_modules", "__pycache__", "tests", "test", "dist", "build", ".mypy_cache",
             ".ruff_cache", ".pytest_cache", "site-packages", "upstream", ".claude"}
MAX_FILE = 1_000_000
NET_PY = {  # вызов -> нужен аргумент timeout
    "urlopen", "urllib.request.urlopen", "request.urlopen",
    "requests.get", "requests.post", "requests.put", "requests.patch", "requests.delete", "requests.head", "requests.request",
    "subprocess.run", "subprocess.check_output", "subprocess.check_call", "subprocess.call",
    "http.client.HTTPConnection", "http.client.HTTPSConnection",
}
NO_TIMEOUT_PY = {"os.system", "os.popen"}   # таймаут не задать вообще — только subprocess с timeout
FOUND = 3
LESSON = {
    "external-call-without-timeout": "python.md / external-call-without-timeout — внешний вызов без таймаута",
    "silent-except": "python.md / silent-except — ошибка проглатывается молча",
    "root-python-without-I": "security.md / root-python-without-I — python3 -c / python3 - без -I в shell",
    "env-overrides-port": "deploy.md / env-overrides-port — PORT/HOST в .env.example перебивают порт сервиса",
    "template-replace-injection": "security.md / template-replace-injection — цепочка .replace() с {{…}}",
}


def dotted(node: ast.AST) -> str:
    parts = []
    while isinstance(node, ast.Attribute):
        parts.append(node.attr)
        node = node.value
    if isinstance(node, ast.Name):
        parts.append(node.id)
    return ".".join(reversed(parts))


def is_replace_with_braces(node: ast.AST) -> bool:
    return (isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr == "replace"
            and bool(node.args) and isinstance(node.args[0], ast.Constant) and isinstance(node.args[0].value, str)
            and "{{" in node.args[0].value)


def aliases(tree: ast.AST) -> dict[str, str]:
    """`import subprocess as sp`, `from subprocess import run` -> полное имя, чтобы псевдоним не прятал вызов."""
    out: dict[str, str] = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for a in node.names:
                if a.asname:
                    out[a.asname] = a.name
        elif isinstance(node, ast.ImportFrom) and node.module and not node.level:
            for a in node.names:
                out[a.asname or a.name] = f"{node.module}.{a.name}"
    return out


def has_timeout(call: ast.Call) -> bool:
    for k in call.keywords:
        if k.arg is None:   # **kwargs — таймаут может прийти в нём
            return True
        if k.arg == "timeout":
            return not (isinstance(k.value, ast.Constant) and k.value.value is None)
    return False


def check_python(path: Path, text: str) -> list[tuple[int, str]]:
    try:
        tree = ast.parse(text, filename=str(path))
    except (SyntaxError, ValueError):
        return []
    except (MemoryError, RecursionError) as e:   # слишком сложный файл не должен ронять проверку остальных
        print(f"  {path}: не разобран ({type(e).__name__}), пропущен", file=sys.stderr)
        return []
    out = []
    names = aliases(tree)
    inner: set[int] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Call):
            name = dotted(node.func)
            head, _, rest = name.partition(".")
            if head in names:
                name = names[head] + ("." + rest if rest else "")
            if (name in NET_PY and not has_timeout(node)) or name in NO_TIMEOUT_PY:
                out.append((node.lineno, "external-call-without-timeout"))
            if (id(node) not in inner and is_replace_with_braces(node) and isinstance(node.func, ast.Attribute)
                    and is_replace_with_braces(node.func.value)):
                out.append((node.lineno, "template-replace-injection"))   # вся цепочка — одна находка
                link = node.func.value
                while isinstance(link, ast.Call) and isinstance(link.func, ast.Attribute) and is_replace_with_braces(link):
                    inner.add(id(link))
                    link = link.func.value
        elif isinstance(node, ast.ExceptHandler):
            silent = all(isinstance(s, ast.Pass) or (isinstance(s, ast.Expr) and isinstance(s.value, ast.Constant)
                                                     and s.value.value is Ellipsis) for s in node.body)
            if node.type is None or silent:
                out.append((node.lineno, "silent-except"))
    return out


PY_INLINE = re.compile(r"(?<![\w.-])(?:[\w./$\"{}-]*/)?python3?(?:\.\d+)?(?:\s+(?:-[WX]\s+\S+|-[A-Za-z]+))*\s+(?:-c\b|-(?=\s|$))")
CMD_POS = r"(?:^|[;&|(`{]\s*|\b(?:then|do|else|if|while|until|!)\s+)"   # слово в позиции команды, а не в тексте
CURL = re.compile(CMD_POS + r"(?:timeout\s+\S+\s+)?curl\s")
CURL_TIMEOUT = re.compile(r"\btimeout\s+\S+\s+curl\b|\s(-[A-Za-z]*m(?=[\s\d\"'$])|--max-time\b)")   # --connect-timeout не ограничивает загрузку
HEREDOC = re.compile(r"(?<!<)<<(?!<)-?\s*\\?(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\1")
ARITH = re.compile(r"\$\(\(.*?\)\)")
QUOTED = re.compile(r"'[^']*'|\"(?:[^\"\\$]|\\.)*\"")   # строки без $(…) — это текст, не команды


def strip_quoted(code: str) -> str:
    """Текст в кавычках — не команда (echo "запусти python3 -c …"); кавычки маркера heredoc сохраняются."""
    def keep(m: re.Match) -> str:
        return m.group(0) if code[:m.start()].rstrip(" -\\").endswith("<<") else m.group(0)[0] * 2
    return QUOTED.sub(keep, code)


def check_shell(text: str) -> list[tuple[int, str]]:
    out, end, buf, start = [], None, "", 0
    for i, line in enumerate(text.splitlines(), 1):
        if end is not None:   # тело heredoc — это данные или код другого языка, не shell
            if line.strip() == end:
                end = None
            continue
        if line.lstrip().startswith("#") and not buf:
            continue
        if not buf:
            start = i
        if line.endswith("\\"):   # перенос: флаг таймаута часто стоит на следующей строке
            buf += line[:-1] + " "
            continue
        code, buf = strip_quoted(ARITH.sub(" ", buf + line)), ""
        code = code.split(" #", 1)[0]
        for m in PY_INLINE.finditer(code):
            if not re.search(r"\s-[A-Za-z]*I", m.group(0)):
                out.append((start, "root-python-without-I"))
        if CURL.search(code) and not CURL_TIMEOUT.search(code):
            out.append((start, "external-call-without-timeout"))
        h = HEREDOC.search(code)
        if h:
            end = h.group(2)
    return out


def shebang(text: str) -> str:
    """`#!/usr/bin/bash`, `#!/usr/bin/env -S python3 -u` -> имя интерпретатора."""
    if not text.startswith("#!"):
        return ""
    words = text[2:].split("\n", 1)[0].split()
    if words and Path(words[0]).name == "env":
        words = [w for w in words[1:] if not w.startswith("-") and "=" not in w]
    return Path(words[0]).name if words else ""


def interpreter(path: Path, text: str) -> str:
    name = shebang(text)
    if path.suffix == ".py" or re.fullmatch(r"python[\d.]*", name):
        return "python"
    if path.suffix in (".sh", ".bash") or name in ("bash", "sh", "dash"):
        return "shell"
    return ""


ENV_EXAMPLE = re.compile(r"(?:.*\.)?env\.(?:example|sample)|example\.env")


def scan(root: Path) -> list[tuple[str, int, str]]:
    found = []
    for path in sorted(root.rglob("*")):
        rel = path.relative_to(root)
        if any(p in SKIP_DIRS for p in rel.parts[:-1]) or not path.is_file() or path.is_symlink():
            continue
        try:
            if path.stat().st_size > MAX_FILE:
                continue
            text = path.read_text(encoding="utf-8").removeprefix("\ufeff")
        except (OSError, UnicodeDecodeError):
            continue
        hits: list[tuple[int, str]] = []
        kind = interpreter(path, text)
        if kind == "python":
            hits = check_python(rel, text)
        elif kind == "shell":
            hits = check_shell(text)
        elif ENV_EXAMPLE.fullmatch(path.name.lstrip(".")):
            hits = [(i, "env-overrides-port") for i, ln in enumerate(text.splitlines(), 1)
                    if re.match(r"\s*(export\s+)?(PORT|HOST)\s*=", ln)]
        found += [(str(rel), ln, key) for ln, key in hits]
    return found


def main() -> int:
    root = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
    found = scan(root)
    for rel, ln, key in found:
        print(f"  {rel}:{ln}  {LESSON[key]}")
    if found:
        print(f"  уроков нарушено: {len(found)} — правило в lessons/ репозитория Fitxperts/claude-setup")
    return FOUND if found else 0


if __name__ == "__main__":
    sys.exit(main())
