"""What the web app receives. The database here is invented; one test at the end uses real data."""

import gzip
import json
from datetime import datetime, timedelta
from pathlib import Path

import duckdb
import pytest

from ingest.comfort import MINIMUM_GAMES
from ingest.database import SCHEMA, load_lineups
from ingest.export import CURVE_RANGES, ROLES, export
from ingest.reference import curve

DATE = datetime(2030, 1, 20)

# The list lives in one file, because the check before publishing the web app reads it too.
PUBLISHED = json.loads(
    (Path(__file__).parents[1] / "config" / "published-fields.json").read_text(encoding="utf-8")
)
NAMES = ("planner", "evidence", "scout", "vision")
ALLOWED = {group: set(fields) for group, fields in PUBLISHED["planner"].items()}


def assert_fields(value, allowed, group):
    """Every object has exactly the fields of its group."""
    if isinstance(value, list):
        for item in value:
            assert_fields(item, allowed, group)
    elif isinstance(value, dict):
        assert set(value) == set(allowed[group]), group
        for key, child in value.items():
            assert_fields(child, allowed, f"{group}.{key}")


def assert_only_allowed_fields(planner, evidence, scout, vision):
    assert_fields(vision, PUBLISHED["vision"], "vision")
    assert_fields(scout, PUBLISHED["scout"], "scout")
    for team in scout["teams"]:
        assert all(len(game) == len(PUBLISHED["scoutGameRow"]) for game in team["games"])
    assert set(planner) == ALLOWED["planner"]
    assert all(set(row) == ALLOWED["planner.champions"] for row in planner["champions"])
    assert all(set(row) == ALLOWED["planner.curve"] for row in planner["curve"])
    assert set(planner["baselines"]) == ALLOWED["planner.baselines"]
    assert all(set(row) == ALLOWED["planner.baselines.*"] for row in planner["baselines"].values())
    for team in planner["teams"]:
        assert set(team) == ALLOWED["planner.teams"]
        for starter in team["starters"]:
            assert set(starter) == ALLOWED["planner.teams.starters"]
            for light in starter["lights"]:
                assert set(light) == ALLOWED["planner.teams.starters.lights"]
    assert PUBLISHED["evidenceRow"] == ["day", "event", "game"]
    for champions in evidence.values():
        for games in champions.values():
            for day, event, number in games:  # three values, no more
                assert datetime.strptime(day, "%Y-%m-%d")
                assert isinstance(event, str)
                assert isinstance(number, int)


@pytest.fixture
def con(tmp_path):
    """Ana plays A, B and C; Ben has a record in another role; the mid starter has none."""
    lineup = {
        "top": {"name": "Ana", "player_id": "ana"},
        "jungle": {"name": "Cleo", "player_id": "cleo"},
        "mid": {"name": "Rookie", "player_id": None},
        "bot": {"name": None, "player_id": None},
        "support": {"name": "Ben", "player_id": "ben", "manual_pool": True},
    }
    path = tmp_path / "lineups.json"
    path.write_text(
        json.dumps({"teams": [{"name": "Alpha", "team_id": "1", "starters": lineup}]}),
        encoding="utf-8",
    )
    with duckdb.connect() as con:
        con.execute(SCHEMA.read_text(encoding="utf-8"))
        con.execute("INSERT INTO champions VALUES ('a','Ada'),('b','Bly'),('c','Cor'),('d','Dov')")
        con.execute(
            "INSERT INTO players VALUES "
            "('ana','Ana','top'), ('ben','Ben','top'), ('cleo','Cleo','jungle')"
        )
        load_lineups(con, path)
        # Newest last. C only appears once and D is older than a year.
        for number, (champion, days) in enumerate(
            [("d", 400), ("d", 399), ("a", 30), ("a", 20), ("c", 15), ("b", 10), ("b", 5)], start=1
        ):
            played_at = DATE - timedelta(days=days)
            con.execute(
                "INSERT INTO series VALUES (?, 'LEAGUE', ?, 'LEAGUE - Cup', NULL, ?)",
                [f"s{number}", played_at.year, played_at],
            )
            con.execute(
                "INSERT INTO games VALUES "
                "(?, 1, ?, 1, NULL, ?, true, true, '1', '2', '1', '1')",
                [f"s{number}", f"g{number}", played_at + timedelta(hours=1)],
            )
            for player in ("ana", "ben"):
                con.execute(
                    "INSERT INTO roster_entries VALUES "
                    "(?, 1, ?, ?, '1', 'blue', ?, 0, 0, 1234.5, 6789.0, 'top')",
                    [f"s{number}", f"g{number}", player, champion],
                )
        con.execute(
            "INSERT INTO pick_context VALUES "
            "('s1','g1','ana','a',15,true,8,7), ('s1','g1','ana','b',15,false,8,8),"
            "('s1','g1','ana','a',14,true,8,7), ('s1','g1','ana','a',40,true,30,30),"
            "('s1','g1','ana','a',40,true,3,NULL)"
        )
        yield con


def load(paths):
    return {path.name: json.loads(path.read_text(encoding="utf-8")) for path in paths}


@pytest.fixture
def files(con, tmp_path):
    return load(export(con, tmp_path / "web", DATE))


def starter(files, role):
    return next(s for s in files["planner.json"]["teams"][0]["starters"] if s["role"] == role)


def test_only_allowed_fields_are_published(files):
    assert_only_allowed_fields(*(files[f"{name}.json"] for name in NAMES))


def test_lights_are_comfort_champions_sorted_by_recent_use(files):
    assert starter(files, "top")["lights"] == [
        {"championId": "b", "games": 2, "lastPlayed": "2030-01-15"},
        {"championId": "a", "games": 2, "lastPlayed": "2029-12-31"},
    ]
    assert starter(files, "top")["windowGames"] == 5


def test_a_manual_pool_stays_dark_but_keeps_its_record(files):
    ben = starter(files, "support")
    assert ben["lights"] == []
    assert (ben["recordedGames"], ben["recordedRole"], ben["windowGames"]) == (7, "top", 5)
    assert "ben" not in files["evidence.json"]


def test_players_without_games_and_open_spots_are_exported(files):
    assert starter(files, "mid")["recordedGames"] == 0
    assert starter(files, "mid")["player"] == "Rookie"
    assert starter(files, "bot")["player"] is None
    assert starter(files, "jungle")["recordedGames"] == 0


def test_every_light_has_as_much_evidence_as_games(files):
    evidence = files["evidence.json"]["ana"]
    assert {c: len(games) for c, games in evidence.items()} == {"a": 2, "b": 2}
    assert evidence["b"][0] == ["2030-01-15", "LEAGUE - Cup", 1]


def test_the_curve_keeps_its_sample_and_leaves_out_short_records(files):
    curve_rows = {row["from"]: row for row in files["planner.json"]["curve"]}
    assert curve_rows[7] == {"from": 7, "to": 8, "picks": 2, "comfort": 1}
    assert curve_rows[11] == {"from": 11, "to": None, "picks": 1, "comfort": 1}
    assert curve_rows[3]["picks"] == 0


def test_role_baselines_need_a_real_sample(files):
    # Ana and Ben have 5 games each, below the minimum.
    assert MINIMUM_GAMES > 5
    assert files["planner.json"]["baselines"]["top"] == {"players": 0, "medianLights": None}


def test_exporting_twice_gives_identical_files(con, tmp_path):
    first = [path.read_bytes() for path in export(con, tmp_path / "one", DATE)]
    second = [path.read_bytes() for path in export(con, tmp_path / "two", DATE)]
    assert first == second


@pytest.mark.real_data
def test_real_export(database, tmp_path):
    paths = export(database, tmp_path)
    files = load(paths)
    planner = files["planner.json"]
    assert_only_allowed_fields(*(files[f"{name}.json"] for name in NAMES))

    lights = {
        (team["name"], s["role"]): len(s["lights"])
        for team in planner["teams"]
        for s in team["starters"]
    }
    expected = {
        "Cloud9": (0, 15, 7, 11, 11),
        "LYON": (7, 12, 14, 13, 0),
    }
    for team, sizes in expected.items():
        assert tuple(lights[team, role] for role in ROLES) == sizes

    total, rates = curve("lights_at_pick")(database)
    assert sum(row["picks"] for row in planner["curve"]) == total
    assert tuple(round(100 * r["comfort"] / r["picks"]) for r in planner["curve"]) == rates
    assert len(planner["curve"]) == len(CURVE_RANGES)

    assert sum(len(gzip.compress(path.read_bytes())) for path in paths) < 1_000_000
