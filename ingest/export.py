"""Writes the JSON files the web app reads: `uv run python -m ingest.export`.

The demo is public, so only counts and draft records leave the database: never raw events or
coordinates, and no timing but the average minute of three early objectives.
`config/published-fields.json` holds the full list of allowed fields.
"""

import json
import re
from collections.abc import Iterable
from datetime import datetime
from pathlib import Path
from statistics import median

import duckdb

from ingest.comfort import COMFORT_GAMES, MINIMUM_GAMES, WINDOW, History, comfort_pool
from ingest.database import load_history, starting_pools
from ingest.paths import CHAMPIONS, DATABASE, WEB_DATA
from ingest.players import build_players
from ingest.reference import LOCK_IN
from ingest.roles import ROLES
from ingest.scout_report import build_scout
from ingest.vision import build_vision

CURVE_RANGES = ((0, 0), (1, 1), (2, 2), (3, 3), (4, 4), (5, 5), (6, 6), (7, 8), (9, 10), (11, None))
"""Comfort champions left, from and to. The last range has no upper end."""
NO_GAMES = "no-games:"
"""Starts the ID of a champion without games in the data. GRID IDs are UUIDs: they have no colon."""


def export(con: duckdb.DuckDBPyConnection, target: Path = WEB_DATA, date: datetime = LOCK_IN):
    """Write every file into `target` and return their paths."""
    history = load_history(con)
    planner = build_planner(con, history, date)
    players = build_players(con, date)
    evidence, others = build_evidence(con, planner, players, date)
    files = {
        "planner.json": planner,
        "evidence.json": evidence,
        "players.json": players,
        "players-evidence.json": others,
        "scout.json": build_scout(con, date),
        "vision.json": build_vision(con, date),
    }

    target.mkdir(parents=True, exist_ok=True)
    paths = []
    for name, content in files.items():
        path = target / name
        text = json.dumps(content, ensure_ascii=False, separators=(",", ":"))
        path.write_text(text + "\n", encoding="utf-8", newline="\n")
        paths.append(path)
    return paths


def build_planner(con: duckdb.DuckDBPyConnection, history: History, date: datetime) -> dict:
    return {
        "schema": 1,
        "referenceDate": f"{date:%Y-%m-%d}",
        "windowDays": WINDOW.days,
        "comfortGames": COMFORT_GAMES,
        "minimumGames": MINIMUM_GAMES,
        "leagues": _leagues(con, date),
        "champions": every_champion(
            con.execute("SELECT champion_id, name FROM champions").fetchall(),
            json.loads(CHAMPIONS.read_text(encoding="utf-8"))["names"],
        ),
        "curve": _curve(con),
        "baselines": _baselines(con, history, date),
        "teams": _teams(con, history, date),
    }


def slug(name: str) -> str:
    """What two spellings of the same champion share."""
    return re.sub("[^a-z]", "", name.lower())


def every_champion(recorded: Iterable[tuple[str, str]], names: Iterable[str]) -> list[dict]:
    """The champions of the data, and after them by name the ones it has no games of.

    Those get an ID of our own, with a prefix that no GRID ID has. A champion that is in the data is
    never listed twice, however its name is written.
    """
    known = [{"id": champion_id, "name": name.strip()} for champion_id, name in recorded]
    taken = {slug(champion["name"]) for champion in known}
    own = [{"id": NO_GAMES + slug(name), "name": name} for name in names if slug(name) not in taken]
    return sorted(known + own, key=lambda champion: (champion["name"], champion["id"]))


def _leagues(con: duckdb.DuckDBPyConnection, date: datetime) -> list[str]:
    """Where the games inside the window come from."""
    return [
        f"{league} {season}"
        for league, season in con.execute(
            """
            SELECT DISTINCT league, season FROM series JOIN main_games USING (series_id)
            WHERE started_at >= $first AND started_at < $date
            ORDER BY ALL
            """,
            {"first": date - WINDOW, "date": date},
        ).fetchall()
    ]


def _curve(con: duckdb.DuckDBPyConnection) -> list[dict]:
    """How often a comfort champion was picked, by comfort champions left at that moment."""
    rows = con.execute(
        """
        SELECT lights_at_pick, count(*), count(*) FILTER (is_comfort)
        FROM pick_context
        WHERE prior_games >= ? AND lights_at_pick IS NOT NULL
        GROUP BY lights_at_pick
        """,
        [MINIMUM_GAMES],
    ).fetchall()
    curve = []
    for first, last in CURVE_RANGES:
        inside = [row for row in rows if first <= row[0] and (last is None or row[0] <= last)]
        curve.append(
            {
                "from": first,
                "to": last,
                "picks": sum(picks for _, picks, _ in inside),
                "comfort": sum(comfort for *_, comfort in inside),
            }
        )
    return curve


def _baselines(con: duckdb.DuckDBPyConnection, history: History, date: datetime) -> dict:
    """The usual number of comfort champions per role, to compare each player with."""
    sizes = {role: [] for role in ROLES}
    for player_id, role in con.execute(
        "SELECT player_id, role FROM players WHERE role IS NOT NULL ORDER BY player_id"
    ).fetchall():
        used = history.champion_games(player_id, date)
        if used.total() >= MINIMUM_GAMES:
            sizes[role].append(len(comfort_pool(used)))
    return {
        role: {"players": len(pools), "medianLights": median(pools) if pools else None}
        for role, pools in sizes.items()
    }


def _teams(con: duckdb.DuckDBPyConnection, history: History, date: datetime) -> list[dict]:
    recorded = {
        player_id: (games, role)
        for player_id, games, role in con.execute(
            """
            SELECT player_id, count(*), any_value(p.role)
            FROM roster_entries JOIN main_games USING (series_id, session, game_id)
            JOIN players AS p USING (player_id)
            GROUP BY player_id
            """
        ).fetchall()
    }
    last_used = _last_used(con, date)

    teams = {}
    for team, role, player, player_id, manual in con.execute(
        "SELECT team, role, player, player_id, manual_pool FROM lineups_2027 ORDER BY rowid"
    ).fetchall():
        if team not in teams:
            # The only place that decides which champions light a runway.
            teams[team] = {"pools": starting_pools(con, team, date), "starters": {}}
        used = history.champion_games(player_id, date) if player_id else {}
        lights = sorted(
            teams[team]["pools"][role],
            key=lambda champion, player=player_id: last_used[player, champion][0],
            reverse=True,
        )
        games, recorded_role = recorded.get(player_id, (0, None))
        teams[team]["starters"][role] = {
            "role": role,
            "player": player,
            "playerId": player_id,
            "manualPool": manual,
            "recordedGames": games,
            "recordedRole": recorded_role,
            "windowGames": sum(used.values()),
            "lights": [
                {
                    "championId": champion,
                    "games": used[champion],
                    "lastPlayed": f"{last_used[player_id, champion][1]:%Y-%m-%d}",
                }
                for champion in lights
            ],
        }
    return [
        {"name": name, "starters": [team["starters"][role] for role in ROLES]}
        for name, team in teams.items()
    ]


def _last_used(con: duckdb.DuckDBPyConnection, date: datetime) -> dict:
    """Last game of each player on each champion: exact moment to sort by, and day to show."""
    return {
        (player_id, champion_id): (moment, day)
        for player_id, champion_id, moment, day in con.execute(
            """
            SELECT player_id, champion_id, max(started_at),
                arg_max(coalesce(scheduled_start, started_at)::DATE, started_at)
            FROM roster_entries
            JOIN main_games USING (series_id, session, game_id)
            JOIN series USING (series_id)
            WHERE started_at < ?
            GROUP BY player_id, champion_id
            """,
            [date],
        ).fetchall()
    }


def build_evidence(
    con: duckdb.DuckDBPyConnection, planner: dict, players: dict, date: datetime
) -> tuple[dict, dict]:
    """The games behind each light, newest first: player, champion, then [day, event, game].

    First those of the 2027 runways. Then the rest of the comfort champions, which only a coach who
    changes a lineup or reads a record in another role asks for.
    """
    lit = {
        (starter["playerId"], light["championId"])
        for team in planner["teams"]
        for starter in team["starters"]
        for light in starter["lights"]
    }
    known = {(p["id"], one["championId"]) for p in players["players"] for one in p["champions"]}
    evidence, others = {}, {}
    # The series date keeps games played past midnight UTC next to the rest of their series.
    for player_id, champion_id, day, event, number in con.execute(
        """
        SELECT player_id, champion_id,
            coalesce(scheduled_start, started_at)::DATE, event, game_number
        FROM roster_entries
        JOIN main_games USING (series_id, session, game_id)
        JOIN series USING (series_id)
        WHERE started_at >= $first AND started_at < $date
        ORDER BY player_id, champion_id, started_at DESC
        """,
        {"first": date - WINDOW, "date": date},
    ).fetchall():
        pair = player_id, champion_id
        target = evidence if pair in lit else others if pair in known else None
        if target is not None:
            games = target.setdefault(player_id, {}).setdefault(champion_id, [])
            games.append([f"{day:%Y-%m-%d}", event, number])
    return evidence, others


def main() -> None:
    if not DATABASE.exists():
        raise SystemExit("No database yet. Run: uv run python -m ingest")
    with duckdb.connect(DATABASE, read_only=True) as con:
        for path in export(con):
            print(f"{path} ({path.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
