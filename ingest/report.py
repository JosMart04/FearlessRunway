"""Compares the database with the reference numbers: `uv run python -m ingest.report`."""

import sys

import duckdb

from ingest.paths import DATABASE
from ingest.reference import CHECKS


def main() -> int:
    if not DATABASE.exists():
        raise SystemExit("No database yet. Run: uv run python -m ingest")

    failed = 0
    with duckdb.connect(DATABASE, read_only=True) as con:
        for title, required in (("Reference numbers", True), ("Context", False)):
            print(f"\n{title}")
            for check in (c for c in CHECKS if c.required is required):
                obtained = check.measure(con)
                matches = obtained == check.expected
                failed += required and not matches
                print(f"  [{'ok' if matches else 'DIFFERENT'}] {check.name}")
                print(f"       obtained {obtained}")
                if not matches:
                    print(f"       expected {check.expected}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
