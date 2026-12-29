"""Runs a query of this folder on counts.duckdb: python run.py count.sql [figure]

Prints how many rows each figure has and, with the name of one, its rows.
"""

import sys
from collections import Counter
from pathlib import Path

import duckdb

here = Path(__file__).parent
sys.stdout.reconfigure(encoding="utf-8")
with duckdb.connect(here / "counts.duckdb", read_only=True) as con:
    rows = con.execute((here / sys.argv[1]).read_text(encoding="utf-8")).fetchall()
print(len(rows), "rows", dict(Counter(row[0] for row in rows)))
for row in rows:
    if len(sys.argv) > 2 and row[0] == sys.argv[2]:
        print(*row, sep=" | ")
