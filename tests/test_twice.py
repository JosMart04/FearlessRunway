"""The folder of the second session and the run of its query. The database here is invented."""

import json
import subprocess
import sys
from collections import Counter

import duckdb
import pytest

from ingest import twice
from ingest.database import SCHEMA
from ingest.paths import DATABASE, ROOT
from ingest.twice import COLUMNS, CannotCount, count_again, inside, pack, rule_text, tables_of

TABLES = {
    "series": ["series_id", "league", "season", "scheduled_start"],
    "games": [
        "series_id",
        "session",
        "game_id",
        "game_number",
        "started_at",
        "session_valid",
        "blue_team_id",
        "red_team_id",
    ],
    "roster_entries": [
        "series_id",
        "session",
        "game_id",
        "player_id",
        "team_id",
        "champion_id",
    ],
    "draft_actions": [
        "series_id",
        "session",
        "game_id",
        "sequence",
        "kind",
        "team_id",
        "champion_id",
    ],
    "lineups_2027": ["team", "team_id", "role", "player", "player_id"],
    "players": ["player_id", "name"],
    "champions": ["champion_id", "name"],
    "teams": ["team_id", "name"],
}
EXPECTED = {
    "left": 20,
    "last_year": 16,
    "last_year_open": 80,
    "left_with": 80,
    "left_with_two": 25,
    "night_left": 5,
    "night_said": 4,
    "comfort": 5,
    "comfort_series": 1,
    "ban_lyon": 1,
    "ban_league": 1,
}


@pytest.fixture
def source(tmp_path):
    """A database like the real one, with an answer of the app in the table that must not leave."""
    path = tmp_path / "source.duckdb"
    with duckdb.connect(path) as con:
        con.execute(SCHEMA.read_text(encoding="utf-8"))
        con.execute("INSERT INTO teams VALUES ('t1', 'Harbor'), ('t2', 'Summit')")
        con.execute("INSERT INTO champions VALUES ('c1', 'Azir'), ('c2', 'Ryze')")
        con.execute("INSERT INTO players VALUES ('p1', 'Ternby', 'mid')")
        con.execute("INSERT INTO series VALUES ('s1', 'LCS', 2030, 'Cup', NULL, '2030-01-01')")
        con.execute(
            "INSERT INTO games VALUES ('s1', 1, 'g1', 1, '16.1', '2030-01-01 20:00', true, true, "
            "'t1', 't2', 't1', 't1')"
        )
        con.execute("INSERT INTO pick_context VALUES ('s1', 'g1', 'p1', 'c1', 40, true, 7, 6)")
    return path


def one(**values):
    """A query of one row with the columns of the rule."""
    given = {"figure": "'left'", "game": "1", "value": "6"} | values
    return "SELECT " + ", ".join(f"{given.get(name, 'NULL')} AS {name}" for name in COLUMNS)


def test_the_rule_names_eight_tables_and_none_of_the_app():
    assert tables_of(rule_text()) == TABLES


def test_the_folder_has_three_files_and_only_the_columns_of_the_rule(source, tmp_path):
    folder = tmp_path / "recount"
    rows = pack(folder, source)
    assert sorted(path.name for path in folder.iterdir()) == ["RULE.md", "counts.duckdb", "run.py"]
    assert inside(folder / "counts.duckdb") == TABLES
    assert rows == Counter({"teams": 2, "champions": 2, "players": 1, "series": 1, "games": 1})
    with duckdb.connect(folder / "counts.duckdb", read_only=True) as con:
        with pytest.raises(duckdb.CatalogException):
            con.execute("FROM pick_context")
        assert con.execute("SELECT name FROM champions").fetchall() == [("Azir",), ("Ryze",)]


def test_the_rule_goes_as_it_was_committed_without_what_the_page_says_of_itself(source, tmp_path):
    pack(tmp_path / "recount", source)
    packed = (tmp_path / "recount" / "RULE.md").read_bytes().decode("utf-8")
    page = twice.RULE.read_text(encoding="utf-8")
    assert page.startswith(packed)
    assert "\r" not in packed
    assert page[len(packed) :].startswith("\n## About this page")
    for word in ("FearlessRunway", "advisor", "matched", "second session", "docs/"):
        assert word not in packed


def test_the_script_of_the_folder_runs_a_query_there(source, tmp_path):
    folder = tmp_path / "recount"
    pack(folder, source)
    query = one(player="(SELECT name FROM players)")
    (folder / "count.sql").write_text(query, encoding="utf-8")
    ran = subprocess.run(
        [sys.executable, "run.py", "count.sql", "left"],
        cwd=folder,
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    assert ran.stdout.splitlines() == [
        "1 rows {'left': 1}",
        "left | None | None | 1 | 6 | None | None | Ternby | None",
    ]


def test_it_never_writes_over_something_or_inside_the_repository(source, tmp_path):
    folder = tmp_path / "recount"
    folder.mkdir()
    (folder / "count.sql").write_text("SELECT 1", encoding="utf-8")
    with pytest.raises(CannotCount, match="is not empty"):
        pack(folder, source)
    assert [path.name for path in folder.iterdir()] == ["count.sql"]
    with pytest.raises(CannotCount, match="outside the repository"):
        pack(ROOT / "derived" / "recount", source)
    assert not (ROOT / "derived" / "recount").exists()


def test_a_row_is_the_same_whatever_type_its_numbers_have(source):
    whole = one(value="6", out_of="50", day="DATE '2030-01-01'")
    other = one(value="6.0::DOUBLE", out_of="50::HUGEINT", day="TIMESTAMP '2030-01-01'")
    [row] = count_again(whole, source)
    assert row == dict.fromkeys(COLUMNS) | {
        "figure": "left",
        "game": 1,
        "value": 6,
        "out_of": 50,
        "day": "2030-01-01",
    }
    assert count_again(other + ";", source) == [row]
    # Half a champion is not rounded into a match.
    assert count_again(one(value="6.5"), source)[0]["value"] == 6.5


@pytest.mark.parametrize(
    ("sql", "reason"),
    [
        ("", "not one statement"),
        (f"{one()}; {one()}", "not one statement"),
        ("CREATE TABLE mine (a INTEGER)", "not one statement"),
        ("DELETE FROM games", "not one statement"),
        ("SELECT nothing", "failed"),
        (one(value="(SELECT max(lights_at_pick) FROM pick_context)"), "failed"),
        (one(value="(SELECT max(lights_at_pick) FROM source.pick_context)"), "failed"),
        (one(value="(SELECT count(*) FROM read_text('README.md'))"), "failed"),
        (one(value="(SELECT count(patch) FROM games)"), "failed"),
        ("SELECT 'left' AS figure", "columns are not"),
        (f"{one()} WHERE false", "no rows"),
    ],
)
def test_it_stops_with_a_query_that_is_not_what_the_rule_asks_for(source, sql, reason):
    with pytest.raises(CannotCount, match=reason):
        count_again(sql, source)


def test_when_it_cannot_count_the_rows_of_before_are_gone(source, tmp_path):
    sql, rows = tmp_path / "count.sql", tmp_path / "rows.json"
    with pytest.raises(CannotCount, match="has not delivered it"):
        twice.write_rows(source, sql, rows)
    sql.write_text(one(), encoding="utf-8")
    assert twice.write_rows(source, sql, rows) == json.loads(rows.read_text(encoding="utf-8"))
    for broken in (
        lambda: twice.write_rows(tmp_path / "nothing.duckdb", sql, rows),
        lambda: (
            sql.write_text("SELECT nothing", encoding="utf-8")
            and twice.write_rows(source, sql, rows)
        ),
    ):
        rows.write_text("[]", encoding="utf-8")
        with pytest.raises(CannotCount):
            broken()
        assert not rows.exists()


def test_the_real_database_has_every_table_of_the_rule(database, tmp_path):
    rows = pack(tmp_path / "recount", DATABASE)
    assert set(rows) == set(TABLES)
    assert all(rows.values())
    assert rows["lineups_2027"] == 40


def test_the_delivered_query_has_every_row_of_the_rule(database):
    if not twice.SQL.exists():
        pytest.skip("the second session has not delivered its query")
    rows = count_again(twice.SQL.read_text(encoding="utf-8"))
    assert Counter(row["figure"] for row in rows) == EXPECTED
