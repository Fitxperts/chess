#!/usr/bin/env python3
"""Проверка «Образец»: у продукта объявлен образец — должна быть матрица функций.

В CLAUDE.md продукта строка «Образец: <ссылка>» (или «Образец: нет»). Если образец объявлен:
  - нет replica/features.csv — ПРОВАЛ (разбор образца не сделан, правило «Образец» в claude-setup);
  - есть — печатает счёт: сколько must сделано. Незакрытые must сборку не валят (работа идёт срезами),
    но «готово» при них говорить нельзя: вердикт только «ДОВОДИТЬ».
Только стандартная библиотека.
"""

import csv
import re
import sys
from pathlib import Path

LINE = re.compile(r"^\s*(?:[-*]\s*)?\**Образец\**\s*:\s*(.+?)\s*$", re.MULTILINE | re.IGNORECASE)
NONE = {"нет", "-", "—", "no", "none", ""}
DONE = {"yes": 1.0, "partial": 0.5}


def declared(root: Path) -> str | None:
    f = root / "CLAUDE.md"
    if not f.is_file():
        return None
    m = LINE.search(f.read_text(encoding="utf-8", errors="replace"))
    if not m:
        return None
    value = m.group(1).strip().strip("`<>")
    return None if value.lower() in NONE else value


def main(argv: list[str]) -> int:
    root = Path(argv[1] if len(argv) > 1 else ".")
    sample = declared(root)
    if sample is None:
        print("  образец не объявлен (строка «Образец:» в CLAUDE.md)")
        return 0
    matrix = root / "replica" / "features.csv"
    if not matrix.is_file():
        print(f"  ПРОВАЛ: образец объявлен ({sample}), а матрицы функций replica/features.csv нет.")
        print("  Сделай разбор навыком replica-recon и сравнение replica-diff (правило «Образец»).")
        return 1
    with matrix.open(encoding="utf-8", newline="") as fh:
        rows = [r for r in csv.DictReader(fh) if (r.get("feature") or "").strip()]
    if not rows:
        print("  ПРОВАЛ: replica/features.csv пуст.")
        return 1
    bad = [r["feature"] for r in rows if (r.get("clone") or "").strip().lower() not in {"yes", "partial", "no", "skip"}]
    if bad:
        print("  ПРОВАЛ: в столбце clone допустимы yes, partial, no, skip. Строки: " + "; ".join(bad[:5]))
        return 1
    must = [r for r in rows if (r.get("priority") or "").strip().lower() in {"must", "p0"}
            and (r.get("original") or "yes").strip().lower() != "no" and (r.get("clone") or "").strip().lower() != "skip"]
    done = sum(DONE.get(r["clone"].strip().lower(), 0.0) for r in must)
    left = [r["feature"] for r in must if r["clone"].strip().lower() != "yes"]
    print(f"  образец: {sample}; обязательных функций сделано {done:g} из {len(must)}")
    if left:
        print("  ДОВОДИТЬ (говорить «готово» нельзя): " + "; ".join(left[:8]) + (" …" if len(left) > 8 else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
