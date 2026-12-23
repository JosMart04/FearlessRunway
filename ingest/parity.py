"""Writes what the web engine is compared with: `uv run python -m ingest.parity`.

The file holds real drafts for a local test only. It goes to derived/parity, which git
ignores and the web app never copies.
"""

import json
from collections import defaultdict
from datetime import timedelta
from pathlib import Path

import duckdb

from ingest.comfort import comfort_pool
from ingest.database import load_history
from ingest.ghost import BASE, CHOSEN, candidates, champions_of_the_game, load_turns
from ingest.lookahead import GROUPS, MINIMUM_OPEN, load_games, look_at
from ingest.paths import DATABASE, GHOST_PARITY, LOOK_AHEAD_PARITY, PARITY
from ingest.reference import LCS_2026
from ingest.roles import ROLES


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


def write_ghost(con: duckdb.DuckDBPyConnection, target: Path = GHOST_PARITY) -> Path:
    """Every pick of the season with what was known then, and the five candidates that it gives."""
    model = CHOSEN[BASE]
    turns, known = load_turns(con, "league = 'LCS' AND season = 2026")
    content = {
        "series": {
            series_id: {
                role: {"picks": counts.total(), "champions": list(counts.items())}
                for role, counts in before.league[model.games].items()
            }
            for series_id, before in known.items()
        },
        "turns": [
            {
                "series": turn.series_id,
                "open": turn.open,
                "gone": sorted(turn.gone),
                "champion": turn.champion,
                "listed": [
                    [one.champion, list(one.roles)]
                    for one in candidates(turn, known[turn.series_id], model)
                ],
            }
            for turn in turns
        ],
    }
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(content), encoding="utf-8")
    return target


def write_look_ahead(con: duckdb.DuckDBPyConnection, target: Path = LOOK_AHEAD_PARITY) -> Path:
    """What was known before each series of the season, and what is left by the rule: of each player
    before each game, without any plan and with their real picks as the plan."""
    games, champions = load_games(con), champions_of_the_game(con)
    content = []
    for played, spending, players in look_at(games, champions, timedelta(0), GROUPS["LCS 2026"]):
        content.append(
            {
                "series": played[0].series_id,
                "minimumOpen": MINIMUM_OPEN,
                "everybody": spending.everybody,
                "champions": [
                    {
                        "id": champion,
                        "spent": [spending.of(champion).picks, spending.of(champion).open],
                        "spentAs": [spending.of(champion).roles[role] for role in ROLES],
                    }
                    for champion in sorted({c for one in players for c in one.pool})
                ],
                "players": [
                    {
                        "role": one.role,
                        "pool": one.pool,
                        "picks": [
                            next((p.champion for p in game.picks if p.player == one.player), None)
                            for game in played
                        ],
                        "estimates": [[e.game, e.ahead, e.planned["role"]] for e in one.estimates],
                    }
                    for one in players
                ],
            }
        )
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(content), encoding="utf-8")
    return target


def main() -> None:
    if not DATABASE.exists():
        raise SystemExit("No database yet. Run: uv run python -m ingest")
    with duckdb.connect(DATABASE, read_only=True) as con:
        print(f"{write_parity(con)}\n{write_ghost(con)}\n{write_look_ahead(con)}")
        print("Now run the web tests: npm --prefix web test")


if __name__ == "__main__":
    main()
