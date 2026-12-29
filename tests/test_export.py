"""What the web app receives. The database here is invented; one test at the end uses real data."""

import gzip
import json
import re
from datetime import datetime, timedelta
from pathlib import Path

import duckdb
import pytest

from ingest.comfort import MINIMUM_GAMES, WINDOW, Appearance, History
from ingest.database import SCHEMA, load_lineups
from ingest.export import export
from ingest.players import DUO_GAMES
from ingest.record import CURVE_RANGES, NO_GAMES, every_champion, median_games
from ingest.reference import curve
from ingest.roles import ROLES

DATE = datetime(2030, 1, 20)

# The list lives in one file, because the check before publishing the web app reads it too.
PUBLISHED = json.loads(
    (Path(__file__).parents[1] / "config" / "published-fields.json").read_text(encoding="utf-8")
)
NAMES = (
    "planner",
    "evidence",
    "players",
    "players-evidence",
    "rest-evidence",
    "scout",
    "vision",
    "replay",
    "replay-evidence",
    "ghost",
)
GHOST = PUBLISHED["ghost"] | {
    "ghost": [field for field in PUBLISHED["ghost"]["ghost"] if field != "once"]
}
ALLOWED = {group: set(fields) for group, fields in PUBLISHED["planner"].items()}


def assert_fields(value, allowed, group):
    """Every object has exactly the fields of its group."""
    if isinstance(value, list):
        for item in value:
            assert_fields(item, allowed, group)
    elif isinstance(value, dict):
        fields = allowed.get(group) or allowed[f"{group.rpartition('.')[0]}.*"]
        assert set(value) == set(fields), group
        for key, child in value.items():
            assert_fields(child, allowed, f"{group}.{key}")


def assert_only_allowed_fields(
    planner, evidence, players, others, rest, scout, vision, replay, replay_evidence, ghost
):
    once = ghost["once"]
    assert_fields({key: value for key, value in ghost.items() if key != "once"}, GHOST, "ghost")
    # By player, and only the ID of a champion.
    assert all(isinstance(one, str) for champions in once.values() for one in champions)
    assert_fields(replay, PUBLISHED["replay"], "replay")
    for one in replay["series"]:
        for game in one["games"]:
            assert all(len(turn) == len(PUBLISHED["replayTurn"]) for turn in game["turns"])
        night = one["nightBefore"]["champions"]
        assert all(len(row) == len(PUBLISHED["replayNightRow"]) for row in night)
    assert_fields(players, PUBLISHED["players"], "players")
    assert_fields(vision, PUBLISHED["vision"], "vision")
    assert_fields(scout, PUBLISHED["scout"], "scout")
    for team in scout["teams"]:
        assert all(len(game) == len(PUBLISHED["scoutGameRow"]) for game in team["games"])
    assert all(len(game) == len(PUBLISHED["scoutSelectionRow"]) for game in scout["selection"])
    assert set(planner) == ALLOWED["planner"]
    assert all(set(row) == ALLOWED["planner.champions"] for row in planner["champions"])
    assert all(set(row) == ALLOWED["planner.curve"] for row in planner["curve"])
    assert_fields(planner["coverage"], PUBLISHED["planner"], "planner.coverage")
    assert set(planner["baselines"]) == ALLOWED["planner.baselines"]
    assert all(set(row) == ALLOWED["planner.baselines.*"] for row in planner["baselines"].values())
    for team in planner["teams"]:
        assert set(team) == ALLOWED["planner.teams"]
        for starter in team["starters"]:
            assert set(starter) == ALLOWED["planner.teams.starters"]
            for light in starter["lights"]:
                assert set(light) == ALLOWED["planner.teams.starters.lights"]
    assert PUBLISHED["evidenceRow"] == PUBLISHED["restEvidenceRow"] == ["day", "event", "game"]
    # Every other game, only of the players of the lineups.
    assert set(rest) <= {s["playerId"] for team in planner["teams"] for s in team["starters"]}
    replayed = (champions for one in replay_evidence for champions in one.values())
    for champions in (*evidence.values(), *others.values(), *rest.values(), *replayed):
        for games in champions.values():
            for day, event, number in games:  # three values, no more
                assert datetime.strptime(day, "%Y-%m-%d")
                assert isinstance(event, str)
                assert isinstance(number, int)


@pytest.fixture
def con(tmp_path, monkeypatch):
    """Ana plays A, B and C; Ben has a record in another role; the mid starter has none."""
    # The real series of the replays are not in an invented database.
    replays = tmp_path / "replays.json"
    replays.write_text('{"series": []}', encoding="utf-8")
    monkeypatch.setattr("ingest.replay.REPLAYS", replays)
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
        con.execute("INSERT INTO teams VALUES ('1', 'Alpha '), ('2', 'Beta')")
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
                "INSERT INTO games VALUES (?, 1, ?, 1, NULL, ?, true, true, '1', '2', '1', '1')",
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
        {"championId": "b", "games": 2, "wins": [2, 2], "lastPlayed": "2030-01-15"},
        {"championId": "a", "games": 2, "wins": [2, 2], "lastPlayed": "2029-12-31"},
    ]
    assert starter(files, "top")["windowGames"] == 5


def test_the_wins_of_a_light_leave_out_games_without_a_valid_result(con, tmp_path):
    con.execute("UPDATE games SET session_valid = false WHERE game_id = 'g7'")
    con.execute("UPDATE games SET winner_team_id = '2' WHERE game_id = 'g6'")
    files = load(export(con, tmp_path / "web", DATE))
    light = starter(files, "top")["lights"][0]
    assert (light["championId"], light["games"], light["wins"]) == ("b", 2, [0, 1])


def test_every_starter_has_the_last_day_with_a_game_whatever_the_champion_and_the_role(files, con):
    assert starter(files, "top")["lastPlayed"] == "2030-01-15"
    # Ben lights nothing as support, and his last game is known all the same.
    assert starter(files, "support")["lastPlayed"] == "2030-01-15"
    assert starter(files, "mid")["lastPlayed"] is None


def test_champions_say_in_which_role_pros_pick_them(files):
    champions = {one["name"]: one for one in files["planner.json"]["champions"]}
    # Both players are top by their usual role. Dov was only played more than a year ago.
    assert champions["Ada"]["picks"] == [4, 0, 0, 0, 0]
    assert champions["Dov"]["picks"] == [0, 0, 0, 0, 0]
    assert champions["Dov"]["allPicks"] == [4, 0, 0, 0, 0]
    assert champions["Kayle"]["allPicks"] == [0, 0, 0, 0, 0]


def test_the_coverage_is_counted_by_league_and_season(files, con, tmp_path):
    coverage = files["planner.json"]["coverage"]
    assert coverage["days"] == ["2028-12-16", "2030-01-15"]
    rows = [tuple(one.values()) for one in coverage["leagues"]]
    assert rows == [
        ("LEAGUE", 2028, 2, 2, "2028-12-16", "2028-12-17"),
        ("LEAGUE", 2029, 2, 2, "2029-12-21", "2029-12-31"),
        ("LEAGUE", 2030, 3, 3, "2030-01-05", "2030-01-15"),
    ]
    # Nothing after the day of the plan: it was not known then.
    before = load(export(con, tmp_path / "before", DATE - timedelta(days=19)))["planner.json"]
    assert before["coverage"]["days"][1] == "2029-12-31"


def test_a_game_after_midnight_goes_with_the_day_of_its_series_in_every_file(con, tmp_path):
    """The last real series ends after midnight in UTC, and Replay gave it another day."""
    scheduled = datetime(2030, 1, 18, 23, 0)
    con.execute(
        "INSERT INTO series VALUES ('late', 'LEAGUE', 2030, 'LEAGUE - Cup', NULL, ?)", [scheduled]
    )
    for number, minutes in ((1, 10), (2, 90)):
        con.execute(
            "INSERT INTO games VALUES ('late', 1, ?, ?, NULL, ?, true, true, '1', '2', '1', '1')",
            [f"late-{number}", number, scheduled + timedelta(minutes=minutes)],
        )
        con.execute(
            "INSERT INTO roster_entries VALUES "
            "('late', 1, ?, 'ana', '1', 'blue', ?, 0, 0, 1.0, 1.0, 'top')",
            [f"late-{number}", "ab"[number - 1]],
        )
    files = load(export(con, tmp_path / "web", DATE))
    assert files["planner.json"]["coverage"]["days"][1] == "2030-01-18"
    plan = files["planner.json"].pop("referenceDate")
    days = set(re.findall(r"\d{4}-\d\d-\d\d", json.dumps(files)))
    assert max(days - {plan}) == "2030-01-18"


def test_what_the_data_is_said_not_to_have_goes_away_once_it_has_it(files, con, tmp_path):
    said = ["the LCK 2026", "the LPL", "international events"]
    assert files["planner.json"]["coverage"]["missing"] == said
    con.execute("UPDATE series SET league = 'LPL' WHERE series_id = 's7'")
    con.execute("UPDATE series SET league = 'LCK', season = 2026 WHERE series_id = 's6'")
    now = load(export(con, tmp_path / "now", DATE))["planner.json"]
    assert now["coverage"]["missing"] == ["international events"]
    con.execute("UPDATE series SET event = 'World Championship 2030' WHERE series_id = 's5'")
    now = load(export(con, tmp_path / "worlds", DATE))["planner.json"]
    assert now["coverage"]["missing"] == []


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


def player(files, player_id):
    return next(p for p in files["players.json"]["players"] if p["id"] == player_id)


def test_players_have_their_pool_with_wins_day_and_league(files):
    ana = player(files, "ana")
    assert (ana["name"], ana["role"]) == ("Ana", "top")
    assert (ana["recordedGames"], ana["windowGames"]) == (7, 5)
    # C is not there: once is not a comfort pick. Neither is D, older than a year.
    keys = ("championId", "games", "wins", "lastPlayed")
    assert [tuple(one[key] for key in keys) for one in ana["champions"]] == [
        ("b", 2, [2, 2], "2030-01-15"),
        ("a", 2, [2, 2], "2029-12-31"),
    ]
    leagues = files["players.json"]["leagues"]
    assert [[leagues[i] for i in one["leagues"]] for one in ana["champions"]] == [
        ["LEAGUE 2030"],
        ["LEAGUE 2029"],
    ]
    assert files["players.json"]["teams"] == ["Alpha"]


def test_a_team_of_2027_has_its_short_name_joined_by_id(con, tmp_path):
    con.execute("UPDATE teams SET name = 'Alpha Sponsor' WHERE team_id = '1'")
    assert load(export(con, tmp_path / "web", DATE))["players.json"]["teams"] == ["Alpha"]
    # Another ID is another team, whatever its name looks like.
    con.execute("UPDATE lineups_2027 SET team_id = '2'")
    assert load(export(con, tmp_path / "other", DATE))["players.json"]["teams"] == ["Alpha Sponsor"]


def test_champions_without_games_are_there_with_an_id_of_our_own(files):
    champions = files["planner.json"]["champions"]
    own = [champion for champion in champions if champion["id"].startswith(NO_GAMES)]
    assert {("no-games:kayle", "Kayle"), ("no-games:nunuwillump", "Nunu & Willump")} <= {
        (champion["id"], champion["name"]) for champion in own
    }
    assert champions == sorted(champions, key=lambda champion: champion["name"])
    assert len({champion["id"] for champion in champions}) == len(champions)


def test_a_champion_that_appears_in_the_data_is_not_there_twice():
    names = ["Kai'Sa", "Kayle", "Teemo"]
    before = every_champion([("uuid-1", "Kai'Sa")], names)
    assert [champion["id"] for champion in before] == ["uuid-1", "no-games:kayle", "no-games:teemo"]
    after = every_champion([("uuid-1", "KaiSa"), ("uuid-2", " kayle ")], names)
    assert sorted(champion["id"] for champion in after) == ["no-games:teemo", "uuid-1", "uuid-2"]


def test_a_game_without_a_valid_result_is_played_but_not_won_or_lost(con, tmp_path):
    con.execute("UPDATE games SET session_valid = false WHERE game_id = 'g7'")
    con.execute("UPDATE games SET winner_team_id = '2' WHERE game_id = 'g6'")
    champion = player(load(export(con, tmp_path / "web", DATE)), "ana")["champions"][0]
    assert (champion["championId"], champion["games"], champion["wins"]) == ("b", 2, [0, 1])


def test_the_record_in_another_role_can_be_read_with_its_games(files):
    """Ben lights no runway, so his games are in the file that only a coach asks for."""
    assert [one["championId"] for one in player(files, "ben")["champions"]] == ["b", "a"]
    assert files["players-evidence.json"]["ben"]["b"][0] == ["2030-01-15", "LEAGUE - Cup", 1]
    assert "ana" not in files["players-evidence.json"]


def test_the_games_that_are_left_of_a_starter_are_in_a_file_of_their_own(files, con, tmp_path):
    """C once in the year, and D from more than a year ago: neither is a comfort pick of Ana."""
    rest = files["rest-evidence.json"]
    assert rest["ana"] == {
        "c": [["2030-01-05", "LEAGUE - Cup", 1]],
        "d": [["2028-12-17", "LEAGUE - Cup", 1], ["2028-12-16", "LEAGUE - Cup", 1]],
    }
    # Ben has them too: he is in the lineups, in another role. Somebody who is not has nothing here.
    assert set(rest) == {"ana", "ben"}
    con.execute("UPDATE lineups_2027 SET player_id = NULL WHERE player_id = 'ben'")
    assert set(load(export(con, tmp_path / "one", DATE))["rest-evidence.json"]) == {"ana"}


def test_an_old_game_on_a_comfort_pick_is_not_among_the_ones_that_its_light_counts(con, tmp_path):
    con.execute("UPDATE roster_entries SET champion_id = 'a' WHERE game_id = 'g2'")
    files = load(export(con, tmp_path / "web", DATE))
    assert len(files["evidence.json"]["ana"]["a"]) == 2
    assert files["rest-evidence.json"]["ana"]["a"] == [["2028-12-17", "LEAGUE - Cup", 1]]


def test_a_history_together_takes_twenty_games(con, tmp_path):
    assert load(export(con, tmp_path / "few", DATE))["players.json"]["duos"] == []
    for number in range(8, DUO_GAMES + 1):
        played_at = DATE - timedelta(days=100 + number)
        con.execute(
            "INSERT INTO series VALUES (?, 'LEAGUE', 2029, 'LEAGUE - Cup', NULL, ?)",
            [f"s{number}", played_at],
        )
        con.execute(
            "INSERT INTO games VALUES (?, 1, ?, 1, NULL, ?, true, true, '1', '2', '2', '1')",
            [f"s{number}", f"g{number}", played_at],
        )
        for one in ("ana", "ben"):
            con.execute(
                "INSERT INTO roster_entries VALUES "
                "(?, 1, ?, ?, '1', 'blue', 'a', 0, 0, 1.0, 1.0, 'top')",
                [f"s{number}", f"g{number}", one],
            )
    (duo,) = load(export(con, tmp_path / "enough", DATE))["players.json"]["duos"]
    assert duo == {
        "players": [0, 1],
        "games": DUO_GAMES,
        "wins": [7, DUO_GAMES],
        "teams": [0],
        "lastPlayed": "2030-01-15",
    }


def test_the_curve_keeps_its_sample_and_leaves_out_short_records(files):
    curve_rows = {row["from"]: row for row in files["planner.json"]["curve"]}
    assert curve_rows[7] == {"from": 7, "to": 8, "picks": 2, "comfort": 1}
    assert curve_rows[11] == {"from": 11, "to": None, "picks": 1, "comfort": 1}
    assert curve_rows[3]["picks"] == 0


def test_role_baselines_need_a_real_sample(files):
    # Ana and Ben have 5 games each, below the minimum.
    assert MINIMUM_GAMES > 5
    assert files["planner.json"]["baselines"]["top"] == {
        "players": 0,
        "medianLights": None,
        "medianGames": None,
    }


def test_the_median_of_games_is_of_the_players_behind_the_median_of_the_pools():
    def played(player, games, days):
        return [
            Appearance(player, "a", f"{player}{number}", DATE - timedelta(days=days))
            for number in range(games)
        ]

    history = History(
        played("few", MINIMUM_GAMES - 1, 10)
        + played("one", MINIMUM_GAMES, 10)
        # What is from before the year does not count, for this player either.
        + played("one", 50, 400)
        + played("two", 21, 10)
        + played("three", 40, 10)
        + played("top", 20, 10)
    )
    mids = [(player, "mid") for player in ("few", "one", "two", "three")]
    assert median_games(mids, history, DATE)["mid"] == 21
    medians = median_games([*mids[:3], ("top", "top")], history, DATE)
    assert medians == {
        "top": 20,
        "jungle": None,
        "mid": (MINIMUM_GAMES + 21) / 2,
        "bot": None,
        "support": None,
    }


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

    assert {role: one["medianGames"] for role, one in planner["baselines"].items()} == {
        "top": 43,
        "jungle": 43.5,
        "mid": 44,
        "bot": 44,
        "support": 44,
    }
    assert all(
        "medianGames" not in b
        for r in files["replay.json"]["series"]
        for b in r["baselines"].values()
    )

    # "This data has no games of Impact as Support." The app says it of who starts in a new role.
    moved = [
        (s["playerId"], s["role"])
        for team in planner["teams"]
        for s in team["starters"]
        if s["playerId"] and s["manualPool"] and s["recordedGames"] > 0
    ]
    assert len(moved) == 1
    for player, role in moved:
        played = database.execute(
            "SELECT count(*) FROM roster_entries WHERE player_id = ? AND game_role = ?",
            [player, role],
        ).fetchone()
        assert played == (0,)

    # A runway says the same from the lineup and from the file of the players.
    people = {p["id"]: p for p in files["players.json"]["players"]}
    for team in planner["teams"]:
        for s in team["starters"]:
            if s["playerId"] is None or s["manualPool"]:
                continue
            person = people[s["playerId"]]
            assert (person["role"], person["windowGames"]) == (s["role"], s["windowGames"])
            assert [
                {key: one[key] for key in ("championId", "games", "wins", "lastPlayed")}
                for one in person["champions"]
            ] == s["lights"]
            assert person["lastPlayed"] == s["lastPlayed"]
    games_of = files["evidence.json"], files["players-evidence.json"]
    for person in people.values():
        for one in person["champions"]:
            found = [e.get(person["id"], {}).get(one["championId"], []) for e in games_of]
            assert sum(len(games) for games in found) == one["games"]
    # The three files of games together are every game of the 33 starters with a record: none is
    # lost and none is there twice. The last year is told by the day, the same as by the hour.
    starters = {s["playerId"] for team in planner["teams"] for s in team["starters"]} - {None}
    published = {
        (person, champion): sorted(
            tuple(game)
            for name in ("evidence", "players-evidence", "rest-evidence")
            for game in files[f"{name}.json"].get(person, {}).get(champion, [])
        )
        for person in starters
        for champion in (c["id"] for c in planner["champions"])
    }
    first = f"{datetime.fromisoformat(planner['referenceDate']) - WINDOW:%Y-%m-%d}"
    played = {}
    for person, champion, recent, *game in database.execute(
        """
        SELECT player_id, champion_id, started_at >= $first,
            coalesce(scheduled_start, started_at)::DATE::VARCHAR, event, game_number
        FROM roster_entries JOIN main_games USING (series_id, session, game_id)
        JOIN series USING (series_id)
        """,
        {"first": datetime.fromisoformat(first)},
    ).fetchall():
        assert (game[0] >= first) == recent
        if person in starters:
            played.setdefault((person, champion), []).append(tuple(game))
    assert {pair: games for pair, games in published.items() if games} == {
        pair: sorted(games) for pair, games in played.items()
    }
    assert set(files["rest-evidence.json"]) <= starters
    assert len(files["rest-evidence.json"]) == 33
    assert not {"Cloud9 Kia", "Team Liquid Alienware"} & set(files["players.json"]["teams"])
    assert {team["name"] for team in planner["teams"]} - {"OpTic Gaming"} <= set(
        files["players.json"]["teams"]
    )
    uuid = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")
    own = [c for c in planner["champions"] if c["id"].startswith(NO_GAMES)]
    recorded = [c for c in planner["champions"] if uuid.fullmatch(c["id"])]
    assert (len(recorded), len(own)) == (155, 18)
    assert len(planner["champions"]) == 173
    assert {"Kayle", "Illaoi", "Teemo"} <= {c["name"] for c in own}

    # What the app says that the data has, and what it says that is not there.
    covered = planner["coverage"]
    assert covered["days"] == ["2025-01-15", "2026-10-12"]
    assert covered["missing"] == ["the LCK 2026", "the LPL", "international events"]
    last = {(one["league"], one["season"]): one["last"] for one in covered["leagues"]}
    assert last["LEC", 2026] == "2026-06-07"
    # One of the 1,740 games of the index never started: no hour, no players and no draft.
    assert sum(one["games"] for one in covered["leagues"]) == 1739
    assert files["ghost.json"]["days"][1] == covered["days"][1]
    # One last day in every file: Replay said the 13th, and the rest of the app the 12th.
    text = json.dumps(files).replace(planner["referenceDate"], "")
    assert max(re.findall(r"\d{4}-\d\d-\d\d", text)) == covered["days"][1]
    seraphine = next(c for c in planner["champions"] if c["name"] == "Seraphine")
    assert seraphine["picks"] == [0, 0, 0, 2, 79]

    duos = {
        frozenset(files["players.json"]["players"][i]["name"] for i in duo["players"]): duo
        for duo in files["players.json"]["duos"]
    }
    assert duos[frozenset({"Yeon", "CoreJJ"})]["games"] == 113
    assert duos[frozenset({"Blaber", "Loki"})]["games"] == 96

    total, rates = curve("lights_at_pick")(database)
    assert sum(row["picks"] for row in planner["curve"]) == total
    assert tuple(round(100 * r["comfort"] / r["picks"]) for r in planner["curve"]) == rates
    assert len(planner["curve"]) == len(CURVE_RANGES)

    assert sum(len(gzip.compress(path.read_bytes())) for path in paths) < 1_000_000
