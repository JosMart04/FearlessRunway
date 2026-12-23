"""Real series for the Replay screen, with only what was known on the day each one started.

Pools, league medians and the runway curve are counted again for every series, with the games that
had been played by then. Nothing here explains a result: it holds a public draft record, who won
each game, and counts.
"""

import json
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

import duckdb

from ingest.comfort import COMFORT_GAMES, MINIMUM_GAMES, WINDOW, History, comfort_pool
from ingest.ghost import champions_of_the_game
from ingest.lookahead import Played, load_games, night_before
from ingest.paths import REPLAYS
from ingest.record import baselines, curve_rows, games_behind, last_used, leagues_before
from ingest.roles import ROLES, usual_role

SIDES = ("us", "them")
# F is the team with first pick, S the other one.
TURNS = tuple(
    (kind, first == "F")
    for kind, teams in (("ban", "FSFSFS"), ("pick", "FSSFFS"), ("ban", "SFSF"), ("pick", "SFFS"))
    for first in teams
)
LONG_SERIES_GAMES = 40
"""Games before the series for a player to count in the reference of the five-game series."""


class ReplayError(Exception):
    """A chosen series cannot be shown without inventing something."""


def load_replays(path: Path | None = None) -> list[dict]:
    return json.loads((path or REPLAYS).read_text(encoding="utf-8"))["series"]


def build_replays(con: duckdb.DuckDBPyConnection, history: History) -> tuple[dict, list[dict]]:
    """The series of `config/replays.json`, and the games behind every light of each one."""
    reference, counted = _five_games(con)
    played, champions = load_games(con), champions_of_the_game(con)
    series, evidence = [], []
    for chosen in load_replays():
        series_id = chosen["series_id"]
        replay, games = _replay(con, history, series_id, chosen["us"])
        night = _night_before(played, champions, series_id, replay)
        series.append(replay | {"inFiveGames": series_id in counted, "nightBefore": night})
        evidence.append(games)
    return {"schema": 1, "fiveGames": reference, "series": series}, evidence


def _replay(con, history: History, series_id: str, us: str) -> tuple[dict, dict]:
    def stop(why: str):
        raise ReplayError(f"Series {series_id} of config/replays.json {why}.")

    games = con.execute(
        """
        SELECT game_id, started_at, first_pick_team_id,
            CASE WHEN session_valid THEN winner_team_id END, blue_team_id, red_team_id
        FROM main_games WHERE series_id = ? ORDER BY game_number
        """,
        [series_id],
    ).fetchall()
    if not games:
        stop("is not in the data")
    start = games[0][1]
    pair = set(games[0][4:])
    if us not in pair or len(pair) != 2:
        stop(f"has no team {us}")
    side_of = {team: "us" if team == us else "them" for team in pair}

    seats = _seats(con, series_id, side_of) or stop("changes players, or a role is not clear")
    drafts = _drafts(con, series_id)
    role_of = {player: role for (_, role), player in seats.items()}
    played = []
    for game_id, _, first_pick, winner, *_ in games:
        actions = drafts[game_id]
        order = [(kind, team == first_pick) for kind, team, *_ in actions]
        if tuple(order) != TURNS or any(kind == "pick" and not who for kind, _, _, who in actions):
            stop("has an incomplete draft")
        if winner is None:
            stop("has a game without a valid result")
        played.append(
            {
                "firstPick": side_of[first_pick],
                "winner": side_of[winner],
                "turns": [
                    [champion, role_of[player] if kind == "pick" else None]
                    for kind, _, champion, player in actions
                ],
            }
        )

    last = last_used(con, start)
    lit, starters = set(), {side: [] for side in SIDES}
    names = dict(con.execute("SELECT player_id, trim(name) FROM players").fetchall())
    recorded = dict(
        con.execute(
            """
            SELECT player_id, count(*) FROM roster_entries
            JOIN main_games USING (series_id, session, game_id)
            WHERE started_at < ? GROUP BY player_id
            """,
            [start],
        ).fetchall()
    )
    for side in SIDES:
        for role in ROLES:
            player = seats[side, role]
            used = history.champion_games(player, start, series_id)
            if used.total() < MINIMUM_GAMES:
                stop(f"has a player with fewer than {MINIMUM_GAMES} games before it")
            pool = sorted(
                comfort_pool(used), key=lambda one, who=player: last[who, one][0], reverse=True
            )
            lit |= {(player, champion) for champion in pool}
            starters[side].append(
                {
                    "role": role,
                    "player": names[player],
                    "playerId": player,
                    "manualPool": False,
                    "recordedGames": recorded[player],
                    "recordedRole": role,
                    "windowGames": used.total(),
                    "lights": [
                        {
                            "championId": champion,
                            "games": used[champion],
                            "lastPlayed": f"{last[player, champion][1]:%Y-%m-%d}",
                        }
                        for champion in pool
                    ],
                }
            )

    evidence = defaultdict(dict)
    for player, champion, *game in games_behind(con, start):
        if (player, champion) in lit:
            evidence[player].setdefault(champion, []).append(game)

    day, event, stage = con.execute(
        "SELECT coalesce(scheduled_start, ?)::DATE, event, stage FROM series WHERE series_id = ?",
        [start, series_id],
    ).fetchone()
    wins = max(Counter(game["winner"] for game in played).values())
    replay = {
        "day": f"{day:%Y-%m-%d}",
        "event": event,
        "stage": stage,
        "format": "bo5" if wins == 3 else "bo3",
        "leagues": leagues_before(con, start),
        "curve": curve_rows(con, start),
        "baselines": baselines(_roles_before(con, start), history, start),
        "teams": [
            {"name": _team_name(con, team), "starters": starters[side]}
            for side in SIDES
            for team in pair
            if side_of[team] == side
        ],
        "games": played,
        "lineups": [_lineup(con, team) for side in SIDES for team in pair if side_of[team] == side],
    }
    return replay, dict(evidence)


def _night_before(games: list[Played], champions: int, series_id: str, replay: dict) -> dict:
    """What the rule of Look ahead knew the night before: only games of earlier days.

    The runways of a replay know every game that had started before it. If one of that same day had
    changed a pool, the night before would be about other champions, so the export stops.
    """
    day = next(game.day for game in games if game.series_id == series_id)
    pools = set()
    for team in replay["teams"]:
        for starter in team["starters"]:
            year = Counter(
                pick.champion
                for game in games
                if day - WINDOW <= game.day < day
                for pick in game.picks
                if pick.player == starter["playerId"]
            )
            pool = {champion for champion, times in year.items() if times >= COMFORT_GAMES}
            if pool != {light["championId"] for light in starter["lights"]}:
                raise ReplayError(
                    f"Series {series_id} of config/replays.json: the pool of {starter['player']} "
                    "changed on the very day of the series."
                )
            pools |= pool
    return night_before(games, champions, day, pools)


def _seats(con, series_id: str, side_of: dict[str, str]) -> dict[tuple[str, str], str] | None:
    """Who played each role of each team. None if anybody changes during the series."""
    seats: dict[tuple[str, str], set[str]] = defaultdict(set)
    for player, team, role in con.execute(
        """
        SELECT DISTINCT player_id, team_id, game_role FROM roster_entries
        JOIN main_games USING (series_id, session, game_id) WHERE series_id = ?
        """,
        [series_id],
    ).fetchall():
        seats[side_of[team], role].add(player)
    expected = {(side, role) for side in SIDES for role in ROLES}
    if set(seats) != expected or any(len(players) != 1 for players in seats.values()):
        return None
    return {seat: next(iter(players)) for seat, players in seats.items()}


def _drafts(con, series_id: str) -> dict[str, list[tuple]]:
    """Kind, team, champion and player of every turn. A ban has no player."""
    drafts = defaultdict(list)
    for game_id, *action in con.execute(
        """
        SELECT d.game_id, kind, d.team_id, d.champion_id, r.player_id
        FROM draft_actions AS d
        JOIN main_games USING (series_id, session, game_id)
        LEFT JOIN roster_entries AS r ON r.session = d.session AND r.game_id = d.game_id
            AND r.team_id = d.team_id AND r.champion_id = d.champion_id AND d.kind = 'pick'
        WHERE series_id = ? ORDER BY d.game_id, sequence
        """,
        [series_id],
    ).fetchall():
        drafts[game_id].append(tuple(action))
    return drafts


def _roles_before(con, date: datetime) -> list[tuple[str, str]]:
    """The most frequent role of each player so far: later games may have changed it."""
    roles = defaultdict(list)
    for player, role in con.execute(
        """
        SELECT player_id, game_role FROM roster_entries
        JOIN main_games USING (series_id, session, game_id)
        WHERE started_at < ? AND game_role IS NOT NULL ORDER BY player_id, game_id
        """,
        [date],
    ).fetchall():
        roles[player].append(role)
    return [(player, usual_role(played)) for player, played in roles.items()]


def _team_name(con, team_id: str) -> str:
    """The short name of the app, or the one of the data for a team that is not in it."""
    return con.execute(
        """
        SELECT coalesce(any_value(l.team), trim(any_value(t.name)))
        FROM teams AS t LEFT JOIN lineups_2027 AS l USING (team_id) WHERE team_id = ?
        """,
        [team_id],
    ).fetchone()[0]


def _lineup(con, team_id: str) -> int | None:
    """Position of a team in the lineups of 2027, by its ID. None if it is not there."""
    teams = con.execute(
        "SELECT any_value(team_id) FROM lineups_2027 GROUP BY team ORDER BY min(rowid)"
    ).fetchall()
    return next((index for index, (one,) in enumerate(teams) if one == team_id), None)


def _five_games(con) -> tuple[dict, set[str]]:
    """Comfort picks from Game 1 to 5 in the series that got there, and which series those are.

    The same players in the five games, as in the reference numbers. It uses everything in the data,
    also what came after the series on the screen, so the screen has to say it.
    """
    rows = con.execute(
        """
        WITH regulars AS (
            SELECT series_id, player_id FROM pick_context
            WHERE prior_games >= $minimum
            AND series_id IN (
                SELECT series_id FROM main_games GROUP BY ALL HAVING max(game_number) = 5
            )
            GROUP BY ALL HAVING count(*) = 5
        )
        SELECT game_number, count(*), count(*) FILTER (is_comfort), list(DISTINCT series_id)
        FROM pick_context
        JOIN regulars USING (series_id, player_id)
        JOIN main_games USING (series_id, game_id)
        GROUP BY game_number ORDER BY game_number
        """,
        {"minimum": LONG_SERIES_GAMES},
    ).fetchall()
    series = {series_id for *_, found in rows for series_id in found}
    return {
        "series": len(series),
        "minimumGames": LONG_SERIES_GAMES,
        "picks": rows[0][1] if rows else 0,
        "comfort": [comfort for _, _, comfort, _ in rows],
        "days": _span(con),
    }, series


def _span(con) -> list[str]:
    first, last = con.execute(
        "SELECT min(started_at)::DATE, max(started_at)::DATE FROM main_games"
    ).fetchone()
    return [f"{first:%Y-%m-%d}", f"{last:%Y-%m-%d}"]
