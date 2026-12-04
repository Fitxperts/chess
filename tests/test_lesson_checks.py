"""Банк уроков в verify.sh: проверки ловят ошибки из lessons/ и не трогают правильный код."""

import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location("lesson_checks", Path(__file__).resolve().parents[1] / "tools" / "lesson_checks.py")
assert spec and spec.loader
lc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lc)


def keys(tmp_path: Path, name: str, text: str) -> list[str]:
    (tmp_path / name).parent.mkdir(parents=True, exist_ok=True)
    (tmp_path / name).write_text(text, encoding="utf-8")
    return [k for _, _, k in lc.scan(tmp_path)]


def test_python_bad(tmp_path):
    bad = (
        "import subprocess, urllib.request, requests\n"
        "urllib.request.urlopen('https://x')\n"
        "requests.get('https://x')\n"
        "subprocess.run(['ls'])\n"
        "try:\n    x = 1\nexcept ValueError:\n    pass\n"
        "try:\n    x = 1\nexcept:\n    raise\n"
        "p = tpl.replace('{{A}}', a).replace('{{B}}', b)\n"
    )
    assert sorted(keys(tmp_path, "app/x.py", bad)) == sorted(
        ["external-call-without-timeout"] * 3 + ["silent-except", "silent-except", "template-replace-injection"])


def test_python_good(tmp_path):
    good = (
        "import subprocess, urllib.request, re\n"
        "urllib.request.urlopen('https://x', timeout=10)\n"
        "subprocess.run(['ls'], timeout=5, check=True)\n"
        "try:\n    x = 1\nexcept ValueError as e:\n    log.warning('x %s', e)\n"
        "p = re.sub(r'{{(\\w+)}}', f, tpl)\n"
        "s = name.replace('-', '_').replace(' ', '')\n"
    )
    assert keys(tmp_path, "app/x.py", good) == []


def test_shell(tmp_path):
    sh = (
        "#!/usr/bin/env bash\n"
        "python3 -c 'import json'\n"
        "python3 -I -c 'import json'\n"
        "if python3 - \"$F\" <<'PY'\nprint(1)\ncurl https://inside-heredoc\nPY\n"
        "curl -s https://x\n"
        "curl -s -m 10 https://x\n"
        "timeout 30 curl -s https://x\n"
        "command -v curl >/dev/null || apt-get install -y curl\n"
        "echo \"проверка: curl https://x\"\n"
    )
    assert sorted(keys(tmp_path, "deploy/install.sh", sh)) == sorted(
        ["root-python-without-I", "root-python-without-I", "external-call-without-timeout"])


def test_env_example_and_skipped_dirs(tmp_path):
    assert keys(tmp_path, ".env.example", "# PORT задаётся в project.conf\nLOG_LEVEL=INFO\nPORT=8000\n") == ["env-overrides-port"]
    (tmp_path / ".env.example").unlink()
    assert keys(tmp_path, "tests/test_x.py", "import subprocess\nsubprocess.run(['ls'])\n") == []
