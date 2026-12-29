"""The counts that are made twice, by the rule of `docs/counted-twice.md`: the second of the two.

`uv run python -m ingest.twice pack <folder>` writes the folder of the second session, outside the
repository: the rule, the source tables that it names and a script to run a query. Nothing else.

`uv run python -m ingest.twice` runs the query that the second session delivered, and writes its
rows to `derived/twice/sql.json`. `npm run deploy:check` compares them with the files of the app.

The query never sees more than the second session did: in both cases the tables are a copy with the
columns of the rule. What the app worked out for itself, like `pick_context`, is not among them.
"""

import argparse
import json
import re
from collections import Counter
from datetime import date, datetime
from pathlib import Path

import duckdb

from ingest.database import STORAGE
from ingest.paths import DATABASE, ROOT

RULE = ROOT / "docs" / "counted-twice.md"
SQL = ROOT / "ingest" / "counted_twice.sql"
"""The query of the second session, as it was delivered."""
ROWS = ROOT / "derived" / "twice" / "sql.json"
RUN = Path(__file__).with_name("twice_run.py")

COLUMNS = (
    "figure",
    "player_id",
    "champion_id",
    "game",
    "value",
    "out_of",
    "day",
    "player",
    "champion",
)
NOT_RULE = "\n## About this page\n"
"""From here on, the page speaks of itself and of the app. The second session does not get it."""

Tables = dict[str, list[str]]


class CannotCount(Exception):
    """The second count could not be made. Whoever asked for it has to stop, and never to go on."""


def rule_text() -> str:
    text, _, about = RULE.read_text(encoding="utf-8").partition(NOT_RULE)
    if not about:
        raise CannotCount(f"{RULE.name} has no section 'About this page' to leave out")
    return text


def tables_of(rule: str) -> Tables:
    """The tables and columns that the rule lists at its end. They are written nowhere else."""
    _, _, listed = rule.partition("\n## The tables\n")
    found = re.findall(r"`(\w+)` \((\w+(?:, \w+)*)\)", listed)
    return {table: columns.split(", ") for table, columns in found}


def copy_tables(con: duckdb.DuckDBPyConnection, source: Path, tables: Tables) -> None:
    """Copy only those columns. After it, the source is not within reach of the connection."""
    if not source.exists():
        raise CannotCount(f"{source.name} is not here: build it with uv run python -m ingest")
    path = source.as_posix().replace("'", "''")
    try:
        con.execute(f"ATTACH '{path}' AS source (READ_ONLY)")
    except duckdb.IOException as error:
        raise CannotCount(
            f"cannot open {source.name}: disconnect the data source in PyCharm"
        ) from error
    for table, columns in tables.items():
        # In an order of its own, so that nothing can be read in the order of the source.
        con.execute(
            f"CREATE TABLE {table} AS SELECT {', '.join(columns)} FROM source.{table} ORDER BY ALL"
        )
    con.execute("DETACH source")


def inside(database: Path) -> Tables:
    """Every table and view of a file, with its columns."""
    found: Tables = {}
    with duckdb.connect(database, read_only=True) as con:
        for table, column in con.execute(
            "SELECT table_name, column_name FROM duckdb_columns() "
            "WHERE NOT internal ORDER BY table_name, column_index"
        ).fetchall():
            found.setdefault(table, []).append(column)
    return found


def pack(folder: Path, source: Path = DATABASE) -> Counter[str]:
    """Write the folder of the second session, look at what is in it, and return its rows."""
    folder = folder.resolve()
    if folder.is_relative_to(ROOT):
        raise CannotCount("the folder has to be outside the repository, which has the answers")
    if folder.exists() and (not folder.is_dir() or any(folder.iterdir())):
        raise CannotCount(f"{folder} is not empty")
    rule = rule_text()
    tables = tables_of(rule)

    folder.mkdir(parents=True, exist_ok=True)
    (folder / "RULE.md").write_text(rule, encoding="utf-8", newline="\n")
    (folder / "run.py").write_text(RUN.read_text(encoding="utf-8"), encoding="utf-8", newline="\n")
    database = folder / "counts.duckdb"
    with duckdb.connect(database, config=STORAGE) as con:
        copy_tables(con, source, tables)
        rows = Counter({t: con.execute(f"SELECT count(*) FROM {t}").fetchone()[0] for t in tables})

    names = sorted(path.name for path in folder.iterdir())
    if names != ["RULE.md", "counts.duckdb", "run.py"]:
        raise CannotCount(f"the folder has something else: {', '.join(names)}")
    if inside(database) != tables:
        raise CannotCount("the copy does not have the tables and columns of the rule")
    return rows


def count_again(sql: str, source: Path = DATABASE) -> list[dict]:
    """The rows of the query, on a copy in memory with nothing but the tables of the rule."""
    with duckdb.connect() as con:
        copy_tables(con, source, tables_of(rule_text()))
        con.execute("SET enable_external_access = false")
        try:
            statements = con.extract_statements(sql)
            if len(statements) != 1 or statements[0].type != duckdb.StatementType.SELECT:
                raise CannotCount("the query is not one statement that only reads")
            result = con.execute(statements[0])
            names = tuple(column[0] for column in result.description)
            rows = result.fetchall()
        except duckdb.Error as error:
            raise CannotCount(f"the query failed, {str(error).splitlines()[0]}") from error
    if names != COLUMNS:
        raise CannotCount(f"the columns are not {', '.join(COLUMNS)}")
    if not rows:
        raise CannotCount("the query returned no rows")
    return [dict(zip(COLUMNS, map(plain, row), strict=True)) for row in rows]


def plain(value):
    """What JSON can hold. A whole number is the same one whatever type DuckDB gives it."""
    if isinstance(value, datetime):
        return value.date().isoformat() if value.time() == datetime.min.time() else str(value)
    if isinstance(value, date):
        return value.isoformat()
    if value is None or isinstance(value, str | int):
        return value
    return int(value) if value == int(value) else float(value)


def write_rows(source: Path = DATABASE, sql: Path = SQL, target: Path = ROWS) -> list[dict]:
    """Run the delivered query. The rows of another day are gone before anything can fail."""
    target.unlink(missing_ok=True)
    if not sql.exists():
        raise CannotCount(f"{sql.name} is not here: the second session has not delivered it")
    rows = count_again(sql.read_text(encoding="utf-8"), source)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(rows, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    return rows


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m ingest.twice", description=__doc__)
    commands = parser.add_subparsers(dest="command")
    packed = commands.add_parser("pack", help="write the folder of the second session")
    packed.add_argument("folder", type=Path, help="outside the repository, new or empty")
    args = parser.parse_args()
    try:
        if args.command == "pack":
            rows = pack(args.folder)
            print(f"{args.folder.resolve()} has RULE.md, run.py and counts.duckdb, with only:")
            for table, columns in tables_of(rule_text()).items():
                print(f"  {table:<16}{rows[table]:>8,} rows  ({', '.join(columns)})")
            print("It has licensed match data: it stays on this computer.")
        else:
            rows = Counter(row["figure"] for row in write_rows())
            print(f"{rows.total()} rows: {', '.join(f'{n} {name}' for name, n in rows.items())}")
    except CannotCount as error:
        raise SystemExit(str(error)) from None


if __name__ == "__main__":
    main()
