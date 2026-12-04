"""Находки ревью проверки «Банк уроков»: падение на сложном файле, слепота после `<<`, псевдонимы, ложные срабатывания."""

import importlib.util
import subprocess
import sys
from pathlib import Path

TOOL = Path(__file__).resolve().parents[2] / "tools" / "lesson_checks.py"
spec = importlib.util.spec_from_file_location("lesson_checks", TOOL)
assert spec and spec.loader
lc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lc)


def keys(tmp_path: Path, name: str, text: str) -> list[str]:
    (tmp_path / name).parent.mkdir(parents=True, exist_ok=True)
    (tmp_path / name).write_text(text, encoding="utf-8")
    return [k for _, _, k in lc.scan(tmp_path)]


def test_too_complex_file_does_not_hide_other_findings(tmp_path):
    (tmp_path / "app").mkdir()
    (tmp_path / "app" / "huge.py").write_text("x = " + "-" * 200_000 + "1\n", encoding="utf-8")
    (tmp_path / "app" / "a.py").write_text("import subprocess\nsubprocess.run(['ls'])\n", encoding="utf-8")
    r = subprocess.run([sys.executable, "-I", str(TOOL), str(tmp_path)], capture_output=True, text=True, timeout=120, check=False)
    assert r.returncode == lc.FOUND, r.stderr
    assert "a.py:2" in r.stdout


def test_findings_exit_code_differs_from_crash(tmp_path):
    clean = subprocess.run([sys.executable, "-I", str(TOOL), str(tmp_path)], capture_output=True, timeout=60, check=False)
    assert clean.returncode == 0
    assert lc.FOUND not in (0, 1)


def test_shift_and_here_string_do_not_start_heredoc(tmp_path):
    sh = "#!/bin/bash\nx=$((1<<FOO))\ntr a b <<< hello\npython3 -c 'print(1)'\ncurl -s https://x\n"
    assert sorted(keys(tmp_path, "run.sh", sh)) == ["external-call-without-timeout", "root-python-without-I"]


def test_escaped_heredoc_body_is_skipped(tmp_path):
    assert keys(tmp_path, "run.sh", "cat <<\\EOF\npython3 -c x\nEOF\n") == []


def test_aliases_and_timeout_none_are_caught(tmp_path):
    py = (
        "import subprocess as sp\n"
        "from subprocess import run\n"
        "from urllib.request import urlopen as uo\n"
        "import os\n"
        "sp.run(['ls'])\n"
        "run(['ls'])\n"
        "uo('https://x')\n"
        "sp.run(['ls'], timeout=None)\n"
        "os.system('ls')\n"
        "sp.run(['ls'], timeout=5)\n"
    )
    assert keys(tmp_path, "app/x.py", py) == ["external-call-without-timeout"] * 5


def test_correct_curl_and_quoted_text_are_not_flagged(tmp_path):
    sh = (
        "#!/usr/bin/env bash\n"
        "curl -fsSm 10 https://x\n"
        "curl -m \"$T\" https://x\n"
        "curl -s \\\n  --max-time 10 https://x\n"
        "echo \"запусти: python3 -c \\\"import x\\\"\"\n"
        "echo \"a #b\"; python3 -I -c x\n"
    )
    assert keys(tmp_path, "run.sh", sh) == []


def test_connect_timeout_alone_is_not_enough(tmp_path):
    assert keys(tmp_path, "run.sh", "curl --connect-timeout 5 https://x\n") == ["external-call-without-timeout"]


def test_more_file_kinds_are_checked(tmp_path):
    assert keys(tmp_path, "bin/tool", "#!/usr/bin/env python3\nimport subprocess\nsubprocess.run(['ls'])\n") == [
        "external-call-without-timeout"]
    (tmp_path / "bin" / "tool").unlink()
    assert keys(tmp_path, "bin/x", "﻿#!/usr/bin/bash\n/usr/bin/python3.11 -W ignore -c x\n") == ["root-python-without-I"]
    (tmp_path / "bin" / "x").unlink()
    assert keys(tmp_path, ".env.sample", "PORT=1\n") == ["env-overrides-port"]


def test_replace_chain_is_one_finding(tmp_path):
    py = "p = t.replace('{{A}}', a).replace('{{B}}', b).replace('{{C}}', c).replace('{{D}}', d)\n"
    assert keys(tmp_path, "app/x.py", py) == ["template-replace-injection"]
