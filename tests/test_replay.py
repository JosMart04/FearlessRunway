"""Replays know nothing that happened after the day of their series."""

import json
from datetime import datetime, timedelta
from pathlib import Path

import duckdb
import pytest

from ingest.comfort import MINIMUM_GAMES
from ingest.database import SCHEMA, add_first_pick, add_pick_context, load_history
from ingest.replay import SIDES, TURNS, ReplayError, build_replays
from ingest.roles import ROLES

START = datetime(2030, 6, 1, 18, 0)
LOCAL = Path(__file__).parent / "local" / "replay_3000378.json"


def add_series(con, series_id, start, games=1):
    con.execute(
        "INSERT INTO series VALUES (?, 'LEAGUE', 2030, 'LEAGUE - Cup', 'Final', ?)",
        [series_id, start],
    )
    for number in range(1, games + 1):
        con.execute(
            "INSERT INTO games VALUES (?, 1, ?, ?, NULL, ?, true, true, 'home', 'away', ?, NULL)",
            [
                series_id,
                f"{series_id}-{number}",
                number,
                start + timedelta(hours=number - 1),
                "home" if number % 2 else "away",
            ],
        )


def add_player(con, series_id, number, team, role, champion):
    con.execute(
        "INSERT INTO roster_entries VALUES (?, 1, ?, ?, ?, 'blue', ?, 0, 0, 0, 0, ?)",
        [series_id, f"{series_id}-{number}", f"{team}-{role}", team, champion, role],
    )


def add_draft(con, series_id, number, first="home"):
    """The 20 turns in order. Each role picks in the order of the roles."""
    other = "away" if first == "home" else "home"
    picks = {team: iter(ROLES) for team in (first, other)}
    for turn, (kind, is_first) in enumerate(TURNS, start=1):
        team = first if is_first else other
        champion = f"g{number}-ban-{turn}"
        if kind == "pick":
            role = next(picks[team])
            champion = f"{team}-{role}-{number}"
            add_player(con, series_id, number, team, role, champion)
        con.execute(
            "INSERT INTO draft_actions VALUES (?, 1, ?, ?, ?, ?, ?)",
            [series_id, f"{series_id}-{number}", turn, kind, team, champion],
        )


@pytest.fixture
def con(tmp_path, monkeypatch):
    """Home against Away, three games. Everybody has played 16 games before: 8 on each champion."""
    replays = tmp_path / "replays.json"
    replays.write_text(json.dumps({"series": [{"series_id": "final", "us": "away"}]}), "utf-8")
    monkeypatch.setattr("ingest.replay.REPLAYS", replays)
    with duckdb.connect() as con:
        con.execute(SCHEMA.read_text(encoding="utf-8"))
        con.execute("INSERT INTO teams VALUES ('home', 'Home '), ('away', 'Away')")
        for team in ("home", "away"):
            for role in ROLES:
                con.execute(
                    "INSERT INTO players VALUES (?, ?, ?)", [f"{team}-{role}", f" {role} ", role]
                )
        for number in range(MINIMUM_GAMES + 1):
            old = f"old-{number}"
            add_series(con, old, START - timedelta(days=100 - number))
            for team in ("home", "away"):
                for role in ROLES:
                    add_player(con, old, 1, team, role, f"{team}-{role}-{1 + number % 2}")
        add_series(con, "final", START, games=3)
        for number in (1, 2, 3):
            add_draft(con, "final", number, first="home" if number % 2 else "away")
        add_first_pick(con)
        add_pick_context(con)
        yield con


def build(con):
    replays, (evidence, *_) = build_replays(con, load_history(con))
    return replays["series"][0], evidence


def test_teams_games_and_turns_are_the_ones_of_the_series(con):
    replay, _ = build(con)
    assert [team["name"] for team in replay["teams"]] == ["Away", "Home"]
    assert [game["firstPick"] for game in replay["games"]] == ["them", "us", "them"]
    assert [game["winner"] for game in replay["games"]] == ["them", "us", "them"]
    assert (replay["day"], replay["event"], replay["format"]) == (
        "2030-06-01",
        "LEAGUE - Cup",
        "bo3",
    )
    first = replay["games"][0]["turns"]
    assert len(first) == len(TURNS)
    assert first[0] == ["g1-ban-1", None]
    assert first[6] == ["home-top-1", "top"]
    assert [s["player"] for s in replay["teams"][0]["starters"]] == list(ROLES)


def test_what_happened_later_changes_nothing_but_the_reference(con):
    before = build(con)
    add_series(con, "later", START + timedelta(days=2), games=5)
    for number in range(1, 6):
        add_draft(con, "later", number)
    con.execute("DELETE FROM pick_context")
    add_pick_context(con)
    assert build(con) == before


def test_every_light_is_backed_by_games_of_before(con):
    replay, evidence = build(con)
    for team in replay["teams"]:
        for starter in team["starters"]:
            assert starter["windowGames"] == starter["recordedGames"] == MINIMUM_GAMES + 1
            for light in starter["lights"]:
                games = evidence[starter["playerId"]][light["championId"]]
                assert len(games) == light["games"]
                assert games[0][0] == light["lastPlayed"] < replay["day"]
    assert sum(row["picks"] for row in replay["curve"]) < 30  # none of its own three games
    assert replay["baselines"]["mid"] == {"players": 2, "medianLights": 2}


@pytest.mark.parametrize(
    ("change", "why"),
    [
        ("DELETE FROM draft_actions WHERE sequence = 20 AND game_id = 'final-2'", "draft"),
        ("UPDATE games SET session_valid = false WHERE game_id = 'final-2'", "valid result"),
        ("DELETE FROM roster_entries WHERE player_id = 'home-mid' AND series_id = 'old-3'", None),
        (
            "DELETE FROM roster_entries WHERE player_id = 'home-mid' "
            "AND series_id IN ('old-3', 'old-4')",
            "fewer than 15 games",
        ),
        (
            "UPDATE roster_entries SET player_id = 'home-top' WHERE game_id = 'final-3' "
            "AND player_id = 'home-mid'",
            None,
        ),
        ("DELETE FROM games WHERE series_id = 'final'", "not in the data"),
    ],
)
def test_a_series_that_cannot_be_told_whole_stops_the_export(con, change, why):
    if "'home-top'" in change:
        con.execute(
            "DELETE FROM roster_entries WHERE game_id = 'final-3' AND player_id = 'home-top'"
        )
        why = "changes players"
    con.execute(change)
    if why is None:
        build(con)
        return
    with pytest.raises(ReplayError, match=why):
        build(con)


def table_of(replay, names):
    """Comfort champions left before each game and whether the pick was one, as in the reference."""
    played, table = set(), {}
    for game in replay["games"]:
        picks = {}
        sides = [game["firstPick"], next(s for s in SIDES if s != game["firstPick"])]
        for (kind, first), (champion, role) in zip(TURNS, game["turns"], strict=True):
            if kind == "pick":
                picks[sides[0 if first else 1], role] = champion
        for side, team in zip(SIDES, replay["teams"], strict=True):
            for starter in team["starters"]:
                pool = {light["championId"] for light in starter["lights"]}
                champion = picks[side, starter["role"]]
                table.setdefault(starter["player"], []).append(
                    [len(pool - played), champion in pool, names[champion]]
                )
        played |= set(picks.values())
    return table


@pytest.mark.real_data
def test_the_published_file_gives_the_reference_table(database):
    if not LOCAL.exists():
        pytest.skip("local replay table is not available")
    replays, _ = build_replays(database, load_history(database))
    names = dict(database.execute("SELECT champion_id, name FROM champions").fetchall())
    replay = next(one for one in replays["series"] if one["day"] == "2026-10-03")
    assert table_of(replay, names) == json.loads(LOCAL.read_text(encoding="utf-8"))


@pytest.mark.real_data
def test_the_reference_of_five_games_is_the_headline(database):
    replays, _ = build_replays(database, load_history(database))
    reference = replays["fiveGames"]
    rates = [round(100 * comfort / reference["picks"]) for comfort in reference["comfort"]]
    assert (reference["series"], reference["picks"], rates) == (22, 187, [85, 83, 78, 69, 63])
    assert [one["inFiveGames"] for one in replays["series"]] == [True, False, False]
