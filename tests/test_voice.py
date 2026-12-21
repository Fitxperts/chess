"""Голос → ход (src/voice.js): фразы с типичными ошибками распознавателя дают нужный ход."""

import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def test_voice_phrases_map_to_legal_moves():
    assert shutil.which('node'), 'нужен node'
    r = subprocess.run(['node', str(ROOT / 'tests' / 'js' / 'voice_check.cjs')], capture_output=True, text=True, timeout=60, check=False)
    assert r.returncode == 0, r.stdout + r.stderr
