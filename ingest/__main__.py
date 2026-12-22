"""Builds the database and the web app data: `uv run python -m ingest`."""

import argparse
import time

import duckdb

from ingest.database import build
from ingest.export import export
from ingest.paths import DATABASE, WEB_DATA, DataNotFoundError, data_dir


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m ingest", description=__doc__)
    parser.add_argument(
        "--workers", type=int, help="parallel readers; 1 stays in one process, for debugging"
    )
    args = parser.parse_args()

    try:
        data = data_dir()
    except DataNotFoundError as error:
        raise SystemExit(str(error)) from None

    started = time.perf_counter()
    build(data, DATABASE, args.workers)

    with duckdb.connect(DATABASE, read_only=True) as con:
        tables = con.execute(
            "SELECT table_name FROM duckdb_tables() WHERE NOT temporary ORDER BY 1"
        ).fetchall()
        for (table,) in tables:
            count = con.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
            print(f"{table:<16}{count:>10,}")
        exported = export(con)
    print(f"\n{DATABASE} ready in {time.perf_counter() - started:.0f} s")
    print(f"Web app data: {', '.join(path.name for path in exported)} in {WEB_DATA}")


if __name__ == "__main__":
    main()
