"""What the Scout screen shows of every opponent, ready for `scout.json`.

Each rate of a team travels as the games behind it, by position in `games`: the app counts them, so
a number and its list cannot disagree. The league travels as counts. Everything here is yes or no
per game, except the average minute of an objective, which is rounded to half a minute.
"""

from collections import Counter, defaultdict
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from datetime import datetime
from math import comb
from statistics import mean

import duckdb

from ingest.comfort import MINIMUM_GAMES as KNOWN_GAMES
from ingest.comfort import WINDOW
from ingest.reference import LCS_2026
from ingest.roles import ROLES
from ingest.scout import (
    CHANGE_GAMES,
    CHANGE_POINTS,
    EARLY_OBJECTIVES,
    MINIMUM_GAMES,
    MINIMUM_POINTS,
    MINIMUM_TIMES,
    Finding,
    Pattern,
    TeamGame,
    changed_by_chance,
    changes,
    comparable,
    evaluate,
    expected_by_chance,
    halfway,
    load_team_games,
    shown,
    tendencies,
)
from ingest.selection import build_selection
from ingest.vision import summary, team_wards

STAGES = (1, 2, 3)
"""Game 1, Game 2, and Games 3 to 5 together: too few series get to Game 4."""
CHAMPION_GAMES = 10
"""Champions are compared over this many games: more games always bring more champions."""
TIMED_GAMES = 20
"""Games that an average minute needs."""
MINUTES = (3, 30)
"""An average outside of this is not an early objective."""


@dataclass
class Tally:
    """Picks of some games of the same stage."""

    comfort: int = 0
    picks: int = 0
    """Only those of players with enough games to know what they are comfortable on."""
    games: list[frozenset[str]] = field(default_factory=list)
    """Champions of each game."""

    def add(self, comfort: int, picks: int, champions: Iterable[str]) -> None:
        self.comfort += comfort
        self.picks += picks
        self.games.append(frozenset(champions))


def stage_of(number: int) -> int:
    return min(number, STAGES[-1])


def distinct_champions(games: Sequence[frozenset[str]], sample: int = CHAMPION_GAMES):
    """Average number of champions in any `sample` of these games. None with fewer games.

    Exact, over every possible sample: a champion of `times` games is missing from a sample only if
    all of it comes from the other games.
    """
    if len(games) < sample:
        return None
    seen = Counter(champion for game in games for champion in game)
    ways = comb(len(games), sample)
    return sum(1 - comb(len(games) - times, sample) / ways for times in seen.values())


def halves_of_one(value: float | None) -> float | int | None:
    """Rounded to steps of 0.5, the finest that may be published."""
    if value is None:
        return None
    rounded = round(value * 2) / 2
    return int(rounded) if rounded.is_integer() else rounded


def build_scout(con: duckdb.DuckDBPyConnection, date: datetime) -> dict:
    lineups = _lineups(con)
    everyone = sorted(load_team_games(con), key=lambda g: (g.series_start, g.series_id, g.number))
    opponents = _opponents(con, everyone, lineups)
    shared = everyone, list(opponents), _details(con), _first_minutes(con), _players(con, date)
    wards = team_wards(con)
    return {
        "schema": 1,
        "league": "LCS 2026",
        "patterns": len({pattern for game in everyone for pattern in game.facts}),
        "rule": {
            "games": MINIMUM_GAMES,
            "times": MINIMUM_TIMES,
            "points": MINIMUM_POINTS,
            "changePoints": CHANGE_POINTS,
            "changeGames": CHANGE_GAMES,
            "championGames": CHAMPION_GAMES,
        },
        "opponents": [{"name": name, "lineup": index} for name, index in opponents.values()],
        "selection": build_selection(con, list(opponents)),
        "teams": [
            _team(con, name, team_id, starters, *shared)
            | {"vision": summary(*wards[team_id]) if team_id in wards else None}
            for name, (team_id, starters) in lineups.items()
        ],
    }


def _team(con, name, team_id, starters, everyone, opponents, details, minutes, players) -> dict:
    own = [game for game in everyone if game.team_id == team_id]
    report = {
        "name": name,
        "games": [],
        "firstHalf": 0,
        "strong": {"passed": 0, "byChance": 0},
        "lean": {"passed": 0, "byChance": 0},
        "tendencies": [],
        "bans": [],
        "changes": [],
        "changesByChance": 0,
        "changesCompared": 0,
        "objectives": [],
        "stages": [],
        "starters": [_starter(player_id, own, con, players) for _, player_id in starters],
    }
    if not own:
        return report

    findings = evaluate(everyone, team_id)
    chance = expected_by_chance(findings)
    labels = Counter(finding.strength for finding in tendencies(findings))
    own_ids = {game.game_id for game in own}
    league = [game for game in everyone if game.game_id not in own_ids]
    position = {game.game_id: index for index, game in enumerate(own)}
    series = {series_id: i for i, series_id in enumerate(dict.fromkeys(g.series_id for g in own))}
    cut = halfway(own)
    return report | {
        "games": [
            [
                f"{details[game.game_id, team_id].day:%Y-%m-%d}",
                opponents.index(game.opponent_id),
                game.number,
                game.won,
                series[game.series_id],
                details[game.game_id, team_id].comfort,
                details[game.game_id, team_id].picks,
                _role(game, "first_pick"),
                _role(game, "last_pick"),
            ]
            for game in own
        ],
        "firstHalf": sum(game.series_start <= cut for game in own),
        "strong": {"passed": labels["strong"], "byChance": round(chance["strong"])},
        "lean": {"passed": labels["lean"], "byChance": round(chance["lean"])},
        "tendencies": [
            _pattern(finding, position)
            for strength in ("strong", "lean")
            for finding in shown(findings, strength)
        ],
        # Bans that pass the rule except for the halves, so they may be recent: the screen says when
        # they changed. All of them: a coach can add any of these champions to a pool.
        "bans": [
            _pattern(finding, position)
            for finding in sorted(findings, key=lambda f: f.league.rate - f.team.rate)
            if finding.pattern.kind == "ban" and finding.verdict.strength
        ],
        # About as many as luck would give, so the screen says both numbers before the list. The
        # three numbers are of the same patterns.
        "changes": [_pattern(finding, position) for finding in changes(findings)],
        "changesByChance": round(changed_by_chance(findings)),
        "changesCompared": len(comparable(findings)),
        "objectives": [
            {
                "objective": finding.pattern.subject,
                **_counted(finding, position),
                "averageMinute": _average_minute(
                    minutes[game.game_id][finding.pattern.subject]
                    for game in finding.games
                    if game.facts[finding.pattern]
                ),
                "leagueAverageMinute": _average_minute(
                    minutes[game_id][finding.pattern.subject]
                    for game_id in {game.game_id for game in league}
                    if finding.pattern.subject in minutes[game_id]
                ),
            }
            for objective in EARLY_OBJECTIVES
            for finding in findings
            if finding.pattern == Pattern("objective", objective)
        ],
        "stages": [_stage(stage, own, league, details) for stage in STAGES],
    }


def _pattern(finding: Finding, position: dict[str, int]) -> dict:
    return {
        "kind": finding.pattern.kind,
        "subject": finding.pattern.subject,
        "strength": finding.strength,
        "change": finding.change,
        **_counted(finding, position),
        "leagueHalves": [list(half.league) for half in finding.halves],
        "interval": [round(100 * end) for end in finding.interval],
    }


def _counted(finding: Finding, position: dict[str, int]) -> dict:
    """The games where it happened, the rest of those that count, and the league."""
    return {
        "seen": [position[g.game_id] for g in finding.games if g.facts[finding.pattern]],
        "rest": [position[g.game_id] for g in finding.games if not g.facts[finding.pattern]],
        "league": list(finding.league),
    }


def _role(game: TeamGame, kind: str) -> str | None:
    return next((role for role in ROLES if game.facts.get(Pattern(kind, role))), None)


def _average_minute(seconds: Iterable[int]) -> float | int | None:
    values = list(seconds)
    if len(values) < TIMED_GAMES:
        return None
    average = halves_of_one(mean(values) / 60)
    if not MINUTES[0] <= average <= MINUTES[1]:
        raise ValueError("The average minute of an early objective is out of range")
    return average


def _stage(stage: int, own: list[TeamGame], league: list[TeamGame], details: dict) -> dict:
    """The league next to a stage of the team. Of the team, only what `games` cannot tell."""

    def tally(games: Iterable[TeamGame]) -> Tally:
        result = Tally()
        for game in games:
            detail = details[game.game_id, game.team_id]
            result.add(detail.comfort, detail.picks, detail.champions)
        return result

    here = [game for game in league if stage_of(game.number) == stage]
    reached = {game.series_id for game in league if game.number == STAGES[-1]}
    total = tally(here)
    long = tally(game for game in here if game.series_id in reached)
    by_team = defaultdict(list)
    for game in here:
        by_team[game.team_id].append(game)
    pools = [
        pool
        for games in by_team.values()
        if (pool := distinct_champions(tally(games).games)) is not None
    ]
    roles = {
        kind: Counter(role for game in here if (role := _role(game, kind)))
        for kind in ("first_pick", "last_pick")
    }
    return {
        "champions": halves_of_one(
            distinct_champions(tally(g for g in own if stage_of(g.number) == stage).games)
        ),
        "leagueChampions": halves_of_one(mean(pools)) if pools else None,
        "leagueTeams": len(pools),
        "leagueComfort": [total.comfort, total.picks],
        "leagueReached": [long.comfort, long.picks],
        "leagueFirstPick": [roles["first_pick"][role] for role in ROLES],
        "leagueLastPick": [roles["last_pick"][role] for role in ROLES],
    }


def _starter(player_id: str | None, own: list[TeamGame], con, players: dict) -> dict:
    """What the 2027 starter did for this team in 2026, apart from their own record anywhere."""
    here, stays = 0, False
    if player_id and own:
        team_id = own[0].team_id
        here = con.execute(
            f"""
            SELECT count(*) FROM roster_entries JOIN main_games USING (series_id, session, game_id)
            WHERE player_id = ? AND team_id = ? AND series_id IN ({LCS_2026})
            """,
            [player_id, team_id],
        ).fetchone()[0]
        # The roster that finished the season, not everybody who played in it.
        last = con.execute(
            """
            SELECT game_id FROM main_games JOIN series USING (series_id)
            WHERE season = 2026 AND ? IN (blue_team_id, red_team_id)
            ORDER BY started_at DESC LIMIT 1
            """,
            [team_id],
        ).fetchone()[0]
        stays = bool(
            con.execute(
                """
                SELECT count(*) FROM roster_entries
                JOIN main_games USING (series_id, session, game_id)
                WHERE game_id = ? AND team_id = ? AND player_id = ?
                """,
                [last, team_id, player_id],
            ).fetchone()[0]
        )
    return {"stays": stays, "games": here, "record": players.get(player_id)}


def _players(con: duckdb.DuckDBPyConnection, date: datetime) -> dict[str, dict]:
    """The last year of every player in any team, next to the others of the same usual role."""
    tallies: dict[str, dict[int, Tally]] = defaultdict(lambda: {s: Tally() for s in STAGES})
    roles = {}
    for player_id, role, number, champion_id, known, comfort in con.execute(
        """
        SELECT player_id, p.role, game_number, champion_id, prior_games >= $known, is_comfort
        FROM pick_context JOIN main_games USING (series_id, game_id)
        JOIN players AS p USING (player_id)
        WHERE started_at >= $first AND started_at < $date AND p.role IS NOT NULL
        ORDER BY started_at, player_id
        """,
        {"known": KNOWN_GAMES, "first": date - WINDOW, "date": date},
    ).fetchall():
        roles[player_id] = role
        tallies[player_id][stage_of(number)].add(known and comfort, known, [champion_id])

    records = {}
    for player_id, stages in tallies.items():
        others = [
            tallies[other]
            for other, role in roles.items()
            if role == roles[player_id] and other != player_id
        ]
        records[player_id] = {
            "role": roles[player_id],
            "comfort": [[stages[s].comfort, stages[s].picks] for s in STAGES],
            "roleComfort": [
                [sum(o[s].comfort for o in others), sum(o[s].picks for o in others)] for s in STAGES
            ],
        }
    return records


@dataclass(frozen=True)
class Detail:
    day: datetime
    comfort: int
    picks: int
    champions: tuple[str, ...]


def _details(con: duckdb.DuckDBPyConnection) -> dict[tuple[str, str], Detail]:
    return {
        (game_id, team_id): Detail(day, comfort, picks, tuple(champions))
        for game_id, team_id, day, comfort, picks, champions in con.execute(
            f"""
            SELECT game_id, team_id, any_value(coalesce(scheduled_start, started_at)::DATE),
                count(*) FILTER (prior_games >= $known AND is_comfort),
                count(*) FILTER (prior_games >= $known),
                list(champion_id ORDER BY champion_id)
            FROM roster_entries JOIN main_games USING (series_id, session, game_id)
            JOIN series USING (series_id)
            JOIN pick_context USING (series_id, game_id, player_id, champion_id)
            WHERE series_id IN ({LCS_2026})
            GROUP BY game_id, team_id
            """,
            {"known": KNOWN_GAMES},
        ).fetchall()
    }


def _first_minutes(con: duckdb.DuckDBPyConnection) -> dict[str, dict[str, int]]:
    """Second of each first objective. Only averages of these leave this module."""
    seconds: dict[str, dict[str, int]] = defaultdict(dict)
    for game_id, objective, second in con.execute(
        "SELECT game_id, objective, second FROM first_objectives WHERE second IS NOT NULL"
    ).fetchall():
        seconds[game_id][objective] = second
    return seconds


def _lineups(con: duckdb.DuckDBPyConnection) -> dict[str, tuple[str | None, list]]:
    """Team ID and [role, player ID] of every 2027 lineup, in the order of the app."""
    lineups: dict[str, tuple[str | None, list]] = {}
    for team, team_id, role, player_id in con.execute(
        "SELECT team, team_id, role, player_id FROM lineups_2027 ORDER BY rowid"
    ).fetchall():
        lineups.setdefault(team, (team_id, []))[1].append((role, player_id))
    for _, starters in lineups.values():
        starters.sort(key=lambda starter: ROLES.index(starter[0]))
    return lineups


def _opponents(con, everyone: list[TeamGame], lineups: dict) -> dict[str, tuple[str, int | None]]:
    """Name of every 2026 team, and which 2027 lineup it is. Joined by ID: sponsors change names."""
    known = {
        team_id: (name, index)
        for index, (name, (team_id, _)) in enumerate(lineups.items())
        if team_id
    }
    names = dict(con.execute("SELECT team_id, trim(name) FROM teams").fetchall())
    ids = sorted({game.team_id for game in everyone}, key=lambda team_id: (names[team_id], team_id))
    return {team_id: known.get(team_id, (names[team_id], None)) for team_id in ids}
