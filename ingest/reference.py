"""Known results that the database must reproduce.

The expected values come from a separate analysis of the same data, written before this
pipeline. If one does not match, find out why: never edit the expected value to make a
check pass. Only aggregates live here; per-game detail stays out of the repository.
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime

import duckdb

from ingest.comfort import comfort_pool
from ingest.database import load_history, starting_pools

LOCK_IN = datetime(2027, 1, 23)
"""Reference date for 2027 planning: the first tournament of the season."""

BLABER, LOKI, COREJJ, IMPACT = "24165", "21565", "24153", "26791"
LYON, TEAM_LIQUID, CLOUD9 = "54198", "47363", "47351"

CURVE_BUCKETS = ("0", "1", "2", "3", "4", "5", "6", "7-8", "9-10", "11+")


@dataclass(frozen=True)
class Check:
    name: str
    expected: object
    measure: Callable[[duckdb.DuckDBPyConnection], object]
    required: bool = True
    """Required checks gate the phase. The rest are reported for context."""


def _one(sql: str, *params) -> Callable:
    """A measure that returns a single value or a single row."""

    def measure(con):
        row = con.execute(sql, list(params)).fetchone()
        return row[0] if len(row) == 1 else row

    return measure


def _player(player_id: str) -> Callable:
    """Games played and usual role."""
    return _one(
        """
        SELECT count(*), any_value(p.role)
        FROM roster_entries JOIN main_games USING (series_id, session, game_id)
        JOIN players AS p USING (player_id)
        WHERE player_id = ?
        """,
        player_id,
    )


def _always(player_id: str, role: str) -> Callable:
    return _one(
        """
        SELECT bool_and(game_role = ?)
        FROM roster_entries JOIN main_games USING (series_id, session, game_id)
        WHERE player_id = ?
        """,
        role,
        player_id,
    )


def depletion(minimum_games: int, first: str = "2025-01-01", last: str = "2026-12-31") -> Callable:
    """Comfort rate from Game 1 to Game 5, for the same players in series that went to Game 5.

    Returns (series, picks per game, comfort % per game, mean comfort champions left per game).
    """

    def measure(con):
        rows = con.execute(
            """
            WITH full_series AS (
                SELECT series_id FROM main_games GROUP BY series_id
                HAVING max(game_number) = 5 AND min(started_at) BETWEEN $first AND $last
            ), regulars AS (
                SELECT series_id, player_id
                FROM pick_context JOIN full_series USING (series_id)
                WHERE prior_games >= $minimum
                GROUP BY ALL HAVING count(*) = 5
            )
            SELECT
                count(DISTINCT series_id),
                count(*),
                round(100 * avg(is_comfort::INTEGER))::INTEGER,
                round(avg(lights_before_game), 1)
            FROM pick_context
            JOIN regulars USING (series_id, player_id)
            JOIN main_games USING (series_id, game_id)
            GROUP BY game_number ORDER BY game_number
            """,
            {"minimum": minimum_games, "first": first, "last": f"{last} 23:59:59"},
        ).fetchall()
        series, picks, comfort, lights = zip(*rows, strict=True)
        return max(series), max(picks), comfort, lights

    return measure


def curve(column: str) -> Callable:
    """Chance of a comfort pick by comfort champions left: (picks, % per bucket)."""

    def measure(con):
        rows = con.execute(
            f"""
            SELECT
                CASE
                    WHEN {column} <= 6 THEN {column}::VARCHAR
                    WHEN {column} <= 8 THEN '7-8'
                    WHEN {column} <= 10 THEN '9-10'
                    ELSE '11+'
                END AS bucket,
                count(*),
                round(100 * avg(is_comfort::INTEGER))::INTEGER
            FROM pick_context
            WHERE prior_games >= 15 AND {column} IS NOT NULL
            GROUP BY bucket
            """
        ).fetchall()
        rates = {bucket: rate for bucket, _, rate in rows}
        return sum(count for _, count, _ in rows), tuple(rates[b] for b in CURVE_BUCKETS)

    return measure


def pool_sizes(team: str) -> Callable:
    """Comfort champions on record per starter, in whatever role they were played."""

    def measure(con):
        history = load_history(con)
        starters = con.execute(
            "SELECT role, player_id FROM lineups_2027 WHERE team = ?", [team]
        ).fetchall()
        return {
            role: len(comfort_pool(history.champion_games(player_id, LOCK_IN)))
            for role, player_id in starters
            if player_id
        }

    return measure


def starting_lights(team: str) -> Callable:
    """Lights each runway starts the 2027 season with. Manual runways start empty."""
    return lambda con: {
        role: len(pool) for role, pool in starting_pools(con, team, LOCK_IN).items()
    }


LCS_2026 = "SELECT series_id FROM series WHERE league = 'LCS' AND season = 2026"

CHECKS = [
    Check("Series", 745, _one("SELECT count(*) FROM series")),
    Check("Games", 1741, _one("SELECT count(*) FROM games")),
    Check("Draft actions", 34723, _one("SELECT count(*) FROM draft_actions")),
    Check(
        "Draft actions of games in the official index",
        34703,
        _one("SELECT count(*) FROM draft_actions SEMI JOIN games USING (session, game_id)"),
    ),
    Check(
        # Counts picks in the draft records. One Game 3 has players but no recorded draft,
        # so counting players instead gives 9,940, also without a single repeat.
        "Champions repeated within a series (repeats, recorded picks in games 2+)",
        (0, 9930),
        _one(
            """
            WITH picks AS (
                SELECT series_id, game_number, champion_id
                FROM draft_actions JOIN main_games USING (series_id, session, game_id)
                WHERE kind = 'pick'
            )
            SELECT
                count(*) FILTER (EXISTS (
                    SELECT 1 FROM picks AS earlier
                    WHERE earlier.series_id = p.series_id
                    AND earlier.champion_id = p.champion_id
                    AND earlier.game_number < p.game_number
                )),
                count(*)
            FROM picks AS p WHERE game_number > 1
            """
        ),
    ),
    Check("Blaber: games and role", (142, "jungle"), _player(BLABER)),
    Check("Blaber is the jungler in every game", True, _always(BLABER, "jungle")),
    Check("Loki: games and role", (96, "mid"), _player(LOKI)),
    Check("CoreJJ: games and role", (113, "support"), _player(COREJJ)),
    Check("CoreJJ is the support in every game", True, _always(COREJJ, "support")),
    Check(
        "Headline: comfort rate Game 1 to 5, players with 40+ prior games",
        (22, 187, (85, 83, 78, 69, 63), (12.4, 10.6, 8.8, 7.2, 5.7)),
        depletion(40),
    ),
    Check(
        "Control: same table with 15+ prior games",
        (30, 276, (78, 72, 71, 60, 52), (10.4, 8.8, 7.3, 5.9, 4.6)),
        depletion(15),
    ),
    Check(
        "Runway curve at the moment of the pick",
        (13270, (0, 25, 49, 57, 64, 72, 75, 81, 86, 90)),
        curve("lights_at_pick"),
    ),
    Check(
        "Control: runway curve before the draft",
        # Corrected after review, not to make the check pass: with 4 left, the exact value is
        # 481 of 914 = 52.63%, which the reference had shortened to 52.
        (13298, (0, 16, 35, 42, 53, 59, 64, 74, 79, 87)),
        curve("lights_before_game"),
    ),
    Check(
        "LYON on blue side, LCS 2026",
        (42, 61),
        _one(
            f"""
            SELECT count(*) FILTER (blue_team_id = $team), count(*)
            FROM main_games
            WHERE $team IN (blue_team_id, red_team_id) AND series_id IN ({LCS_2026})
            """.replace("$team", f"'{LYON}'")
        ),
    ),
    Check(
        # Out of the games where a Herald was taken: Liquid played one more without any.
        "Team Liquid takes first Rift Herald, LCS 2026 (games with a Herald)",
        (42, 56),
        _one(
            f"""
            SELECT count(*) FILTER (h.team_id = $team), count(*)
            FROM main_games AS g
            JOIN first_objectives AS h
                ON h.game_id = g.game_id AND h.objective = 'rift_herald'
            WHERE $team IN (blue_team_id, red_team_id) AND series_id IN ({LCS_2026})
            """.replace("$team", f"'{TEAM_LIQUID}'")
        ),
    ),
    Check("Impact: games and role on record", (99, "top"), _player(IMPACT)),
    Check(
        "LYON's starting runways for 2027: support is manual",
        {"top": 7, "jungle": 12, "mid": 14, "bot": 13, "support": 0},
        starting_lights("LYON"),
    ),
    # Context: reported, but they do not gate the phase.
    Check(
        "Games in session 1 and games marked valid",
        (1740, 1697),
        _one("SELECT count(*) FILTER (session = 1), count(*) FILTER (session_valid) FROM games"),
        required=False,
    ),
    Check(
        "Games by draft actions recorded",
        {20: 1723, 19: 8, 18: 5, 1: 1, 0: 4},
        lambda con: dict(
            con.execute(
                """
                SELECT actions, count(*) FROM (
                    SELECT count(sequence) AS actions
                    FROM games LEFT JOIN draft_actions USING (session, game_id)
                    GROUP BY session, game_id
                ) GROUP BY actions ORDER BY actions DESC
                """
            ).fetchall()
        ),
        required=False,
    ),
    Check(
        "LCS 2026: series, games in session 1, all games",
        (75, 212, 213),
        _one(
            f"""
            SELECT count(DISTINCT series_id), count(*) FILTER (session = 1), count(*)
            FROM games WHERE series_id IN ({LCS_2026})
            """
        ),
        required=False,
    ),
    Check(
        "Control Wards placed, with position",
        123950,
        _one("SELECT count(x) FROM control_wards"),
        required=False,
    ),
    Check(
        "15+ games, five-game series, Jan to Jun 2025",
        (11, 99, (71, 54, 55, 51, 30)),
        lambda con: depletion(15, "2025-01-01", "2025-06-30")(con)[:3],
        required=False,
    ),
    Check(
        "15+ games, five-game series, Jul to Dec 2025",
        (12, 111, (84, 81, 85, 58, 64)),
        lambda con: depletion(15, "2025-07-01", "2025-12-31")(con)[:3],
        required=False,
    ),
    Check(
        "15+ games, five-game series, 2026",
        (7, 66, (77, 83, 74, 79, 64)),
        lambda con: depletion(15, "2026-01-01", "2026-12-31")(con)[:3],
        required=False,
    ),
    Check(
        "Win rate 2026, valid games: comfort pick (%, n) and other pick (%, n)",
        (53.3, 2887, 47.5, 952),
        _one(
            """
            SELECT
                round(100 * avg(won::INTEGER) FILTER (is_comfort), 1),
                count(*) FILTER (is_comfort),
                round(100 * avg(won::INTEGER) FILTER (NOT is_comfort), 1),
                count(*) FILTER (NOT is_comfort)
            FROM (
                SELECT is_comfort, r.team_id = g.winner_team_id AS won
                FROM pick_context AS c
                JOIN main_games AS g USING (series_id, game_id)
                JOIN roster_entries AS r USING (series_id, session, game_id, player_id)
                JOIN series USING (series_id)
                WHERE season = 2026 AND prior_games >= 15 AND session_valid
            )
            """
        ),
        required=False,
    ),
    Check(
        "Comfort pools for the 2027 season, Cloud9",
        {"jungle": 15, "mid": 7, "bot": 11, "support": 11},
        pool_sizes("Cloud9"),
        required=False,
    ),
    Check(
        "Comfort pools for the 2027 season, LYON",
        {"top": 7, "jungle": 12, "mid": 14, "bot": 13, "support": 10},
        pool_sizes("LYON"),
        required=False,
    ),
    Check(
        "Blue side and first pick win rate, LCS 2026 (%, %, n)",
        (58.5, 47.6, 212),
        _one(
            f"""
            SELECT
                round(100 * avg((winner_team_id = blue_team_id)::INTEGER), 1),
                round(100 * avg((winner_team_id = first_pick_team_id)::INTEGER), 1),
                count(*)
            FROM main_games WHERE series_id IN ({LCS_2026})
            """
        ),
        required=False,
    ),
    Check(
        "LYON picks second when on blue, LCS 2026; same for the league",
        (31, 42, 143, 212),
        _one(
            f"""
            SELECT
                count(*) FILTER (blue_team_id = '{LYON}' AND first_pick_team_id = red_team_id),
                count(*) FILTER (blue_team_id = '{LYON}'),
                count(*) FILTER (first_pick_team_id = red_team_id),
                count(*)
            FROM main_games WHERE series_id IN ({LCS_2026})
            """
        ),
        required=False,
    ),
    Check(
        "Cloud9 against LYON, LCS 2026: series, wins for LYON, wins for Cloud9",
        (7, 13, 9),
        _one(
            f"""
            SELECT
                count(DISTINCT series_id),
                count(*) FILTER (winner_team_id = '{LYON}'),
                count(*) FILTER (winner_team_id = '{CLOUD9}')
            FROM main_games
            WHERE '{LYON}' IN (blue_team_id, red_team_id)
            AND '{CLOUD9}' IN (blue_team_id, red_team_id)
            AND series_id IN ({LCS_2026})
            """
        ),
        required=False,
    ),
]
