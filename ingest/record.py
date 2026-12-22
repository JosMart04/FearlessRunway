"""What the record holds on a given day: pools, medians, the runway curve and the games behind them.

The planner asks for the reference date of 2027, and Replay for the day of each series.
"""

import re
from collections.abc import Iterable
from datetime import datetime
from statistics import median

import duckdb

from ingest.comfort import MINIMUM_GAMES, WINDOW, History, comfort_pool
from ingest.roles import ROLES

CURVE_RANGES = ((0, 0), (1, 1), (2, 2), (3, 3), (4, 4), (5, 5), (6, 6), (7, 8), (9, 10), (11, None))
"""Comfort champions left, from and to. The last range has no upper end."""
NO_GAMES = "no-games:"
"""Starts the ID of a champion without games in the data. GRID IDs are UUIDs: they have no colon."""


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


def leagues_before(con: duckdb.DuckDBPyConnection, date: datetime) -> list[str]:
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


def curve_rows(con: duckdb.DuckDBPyConnection, date: datetime | None = None) -> list[dict]:
    """How often a comfort champion was picked, by comfort champions left at that moment.

    With a date, only the picks of the games that had started before it.
    """
    rows = con.execute(
        """
        SELECT lights_at_pick, count(*), count(*) FILTER (is_comfort)
        FROM pick_context
        WHERE prior_games >= $minimum AND lights_at_pick IS NOT NULL
        AND ($date IS NULL OR game_id IN (
            SELECT game_id FROM main_games WHERE started_at < $date
        ))
        GROUP BY lights_at_pick
        """,
        {"minimum": MINIMUM_GAMES, "date": date},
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


def baselines(roles: Iterable[tuple[str, str]], history: History, date: datetime) -> dict:
    """The usual number of comfort champions per role, to compare each player with."""
    sizes = {role: [] for role in ROLES}
    for player_id, role in roles:
        used = history.champion_games(player_id, date)
        if used.total() >= MINIMUM_GAMES:
            sizes[role].append(len(comfort_pool(used)))
    return {
        role: {"players": len(pools), "medianLights": median(pools) if pools else None}
        for role, pools in sizes.items()
    }


def last_used(con: duckdb.DuckDBPyConnection, date: datetime) -> dict:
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


def games_behind(con: duckdb.DuckDBPyConnection, date: datetime) -> Iterable[tuple]:
    """Every game of the year before `date`: player, champion, day, event and game number."""
    # The series date keeps games played past midnight UTC next to the rest of their series.
    rows = con.execute(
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
    ).fetchall()
    return [(player, one, f"{day:%Y-%m-%d}", *where) for player, one, day, *where in rows]
