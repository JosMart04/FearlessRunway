"""Writes what the web engine is compared with: `uv run python -m ingest.parity`.

The file holds real drafts for a local test only. It goes to derived/parity, which git
ignores and the web app never copies.
"""

import json
from collections import defaultdict
from pathlib import Path

import duckdb

from ingest.comfort import comfort_pool
from ingest.database import load_history
from ingest.paths import DATABASE, PARITY
from ingest.reference import LCS_2026


def write_parity(con: duckdb.DuckDBPyConnection, target: Path = PARITY) -> Path:
    history = load_history(con)
    drafts, picks = defaultdict(list), defaultdict(list)
    # "us" is the team with first pick, which fixes the turn of every action.
    for game_id, kind, side, champion_id in con.execute(
        f"""
        SELECT game_id, kind, if(team_id = first_pick_team_id, 'us', 'them'), champion_id
        FROM draft_actions JOIN main_games USING (series_id, session, game_id)
        WHERE series_id IN ({LCS_2026})
        ORDER BY game_id, sequence
        """
    ).fetchall():
        drafts[game_id].append([kind, side, champion_id])
    for game_id, side, player_id, champion_id, before, at_pick in con.execute(
        f"""
        SELECT game_id, if(r.team_id = g.first_pick_team_id, 'us', 'them'),
            player_id, c.champion_id, lights_before_game, lights_at_pick
        FROM pick_context AS c
        JOIN main_games AS g USING (series_id, game_id)
        JOIN roster_entries AS r USING (series_id, session, game_id, player_id)
        WHERE series_id IN ({LCS_2026})
        ORDER BY game_id, player_id
        """
    ).fetchall():
        picks[game_id].append(
            {
                "side": side,
                "player": player_id,
                "championId": champion_id,
                "before": before,
                "atPick": at_pick,
            }
        )

    games = defaultdict(list)
    for series_id, game_id, started_at in con.execute(
        "SELECT series_id, game_id, started_at FROM main_games "
        f"WHERE series_id IN ({LCS_2026}) ORDER BY series_id, game_number"
    ).fetchall():
        games[series_id].append((game_id, started_at))

    series = []
    for series_id, played in games.items():
        start = played[0][1]
        players = sorted({pick["player"] for game_id, _ in played for pick in picks[game_id]})
        series.append(
            {
                "id": series_id,
                "pools": {
                    player: sorted(comfort_pool(history.champion_games(player, start, series_id)))
                    for player in players
                },
                "games": [
                    {"draft": drafts[game_id], "picks": picks[game_id]} for game_id, _ in played
                ],
            }
        )

    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(series), encoding="utf-8")
    return target


def main() -> None:
    if not DATABASE.exists():
        raise SystemExit("No database yet. Run: uv run python -m ingest")
    with duckdb.connect(DATABASE, read_only=True) as con:
        print(f"{write_parity(con)}. Now run the web tests: npm --prefix web test")


if __name__ == "__main__":
    main()
