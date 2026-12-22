"""Starting runways for the 2027 lineups, with invented players."""

import json
from datetime import datetime, timedelta

import duckdb
import pytest

from ingest.database import SCHEMA, load_history, load_lineups, starting_pools

DATE = datetime(2030, 1, 20)


@pytest.fixture
def con(tmp_path):
    lineup = {
        "top": {"name": "Ana", "player_id": "ana"},
        "support": {"name": "Ben", "player_id": "ben", "manual_pool": True},
        "mid": {"name": "Rookie", "player_id": None},
    }
    path = tmp_path / "lineups.json"
    path.write_text(
        json.dumps({"teams": [{"name": "Alpha", "team_id": "1", "starters": lineup}]}),
        encoding="utf-8",
    )
    with duckdb.connect() as con:
        con.execute(SCHEMA.read_text(encoding="utf-8"))
        load_lineups(con, path)
        for number in (1, 2):
            played_at = DATE - timedelta(days=number)
            con.execute(
                "INSERT INTO games VALUES "
                "('old', 1, ?, ?, NULL, ?, true, true, '1', '2', '1', '1')",
                [f"g{number}", number, played_at],
            )
            for player in ("ana", "ben"):
                con.execute(
                    "INSERT INTO roster_entries VALUES "
                    "('old', 1, ?, ?, '1', 'blue', ?, 0, 0, NULL, NULL, 'top')",
                    [f"g{number}", player, f"{player}-main"],
                )
        yield con


def test_a_player_changing_roles_starts_with_an_empty_runway(con):
    pools = starting_pools(con, "Alpha", DATE)
    assert pools["top"] == {"ana-main"}
    assert pools["support"] == frozenset()


def test_their_history_is_kept(con):
    assert load_history(con).champion_games("ben", DATE) == {"ben-main": 2}


def test_a_player_without_games_starts_with_an_empty_runway(con):
    assert starting_pools(con, "Alpha", DATE)["mid"] == frozenset()
