"""Real data against known results. Runs only where the licensed data is available."""

import json
from pathlib import Path

import pytest

from ingest.reference import CHECKS

pytestmark = pytest.mark.real_data

# Per-pick detail of a real series, so it stays in a folder that git ignores.
REPLAY = Path(__file__).parent / "local" / "replay_3000378.json"


@pytest.mark.parametrize("check", [c for c in CHECKS if c.required], ids=lambda c: c.name)
def test_matches_the_reference(database, check):
    assert check.measure(database) == check.expected


def test_replay_series_matches_the_reference_table(database):
    if not REPLAY.exists():
        pytest.skip("local replay table is not available")
    rows = database.execute(
        """
        SELECT p.name, c.lights_before_game, c.is_comfort, ch.name
        FROM pick_context AS c
        JOIN main_games USING (series_id, game_id)
        JOIN players AS p USING (player_id)
        JOIN champions AS ch USING (champion_id)
        WHERE series_id = '3000378'
        ORDER BY game_number
        """
    ).fetchall()
    obtained = {}
    for player, *pick in rows:
        obtained.setdefault(player, []).append(pick)
    assert obtained == json.loads(REPLAY.read_text(encoding="utf-8"))


def test_starters_changing_roles_are_marked_as_manual(database):
    """If the lineups change, nobody lights a runway with champions from another role."""
    unmarked = database.execute(
        """
        SELECT l.team, l.player, l.role, p.role AS recorded_role
        FROM lineups_2027 AS l JOIN players AS p USING (player_id)
        WHERE l.role <> p.role AND NOT l.manual_pool
        """
    ).fetchall()
    assert unmarked == []
