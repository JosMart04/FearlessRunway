"""Where teams and players place Control Wards, as counts in coarse squares.

The data has the position of the player who places the ward, not that of the ward, so the map uses
10 by 10 squares and three wide stretches of the game. Red side is mirrored across the river: every
team starts at the bottom left, and top, bottom, dragon and Baron stay where they are. Turning the
map around instead would put the top lane at the bottom.
"""

from collections import Counter, defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import datetime
from math import sqrt

import duckdb

from ingest.comfort import WINDOW
from ingest.reference import LCS_2026
from ingest.roles import ROLES

SIZE = 10
SQUARE = 1500
"""Side of a square in units of the game. The whole map has about 15,000."""
BANDS = ((0, 10), (10, 20), (20, None))
"""Minutes of the game, from and to."""
SIDES = ("blue", "red")
BASE = 0
"""The square of the own base. About 5% of the wards say it, which cannot be where they went."""

MINIMUM_WARDS = 10
"""Wards that a square needs to be compared, placed or expected at the rate of the league."""
CLEAR = 2.576
"""Standard errors of a 99% interval: with a hundred squares, 95% would mark five by luck."""

SIDE_CHOICES = (SIDES, ("blue",), ("red",))
BAND_CHOICES = ((0, 1, 2), (0,), (1,), (2,))


@dataclass
class Wards:
    """Wards of some games of a team or a player. Sums, so that one can be taken from another."""

    games: Counter[str] = field(default_factory=Counter)
    """Games on each side, also those without wards."""
    placed: Counter[tuple[str, int, int]] = field(default_factory=Counter)
    """Wards by side, band and square."""
    squares: Counter[tuple[int, str, int]] = field(default_factory=Counter)
    """Sum of the squares of the wards per game, by choice of bands: gives the variance."""

    def add(self, side: str, wards: Counter[tuple[int, int]]) -> None:
        """One more game, with its wards by band and square."""
        self.games[side] += 1
        for (band, square), count in wards.items():
            self.placed[side, band, square] += count
        for choice, bands in enumerate(BAND_CHOICES):
            total: Counter[int] = Counter()
            for (band, square), count in wards.items():
                if band in bands:
                    total[square] += count
            for square, count in total.items():
                self.squares[choice, side, square] += count * count

    def without(self, other: Wards) -> Wards:
        return Wards(
            Counter({key: n - other.games[key] for key, n in self.games.items()}),
            Counter({key: n - other.placed[key] for key, n in self.placed.items()}),
            Counter({key: n - other.squares[key] for key, n in self.squares.items()}),
        )

    def rate(self, sides: Iterable[str], choice: int, square: int) -> tuple[int, int, float]:
        """Games, wards in the square, and variance of the wards per game."""
        games = sum(self.games[side] for side in sides)
        wards = sum(self.placed[side, b, square] for side in sides for b in BAND_CHOICES[choice])
        if games < 2:
            return games, wards, 0.0
        total = sum(self.squares[choice, side, square] for side in sides)
        return games, wards, (total - wards * wards / games) / (games - 1)


def square_of(x: float, y: float, side: str) -> int:
    """From 0, the own base, to 99. Red side is mirrored across the river."""
    column, row = (min(SIZE - 1, max(0, int(value // SQUARE))) for value in (x, y))
    if side == "red":
        column, row = SIZE - 1 - row, SIZE - 1 - column
    return row * SIZE + column


def band_of(second: int) -> int:
    return next(i for i, (_, end) in enumerate(BANDS) if end is None or second < end * 60)


def differences(own: Wards, league: Wards) -> tuple[list[list[int]], list[list[int]]]:
    """Squares with clearly more wards per game than the league, and with fewer.

    One list per choice of side and stretch, in the order of SIDE_CHOICES and BAND_CHOICES.
    """
    more, fewer = [], []
    for sides in SIDE_CHOICES:
        for choice in range(len(BAND_CHOICES)):
            marked: dict[bool, list[int]] = {True: [], False: []}
            for square in range(SIZE * SIZE):
                games, wards, variance = own.rate(sides, choice, square)
                others, their_wards, their_variance = league.rate(sides, choice, square)
                if square == BASE or games < 2 or others < 2:
                    continue
                expected = games * their_wards / others
                if max(wards, expected) < MINIMUM_WARDS:
                    continue
                error = sqrt(variance / games + their_variance / others)
                difference = (wards - expected) / games
                if abs(difference) > CLEAR * error:
                    marked[difference > 0].append(square)
            more.append(marked[True])
            fewer.append(marked[False])
    return more, fewer


def load_wards(con: duckdb.DuckDBPyConnection, where: str) -> list[tuple]:
    """Game, team, player, and [side, wards by band and square] of every player of `where`."""
    placed: dict[tuple[str, str], Counter[tuple[int, int]]] = defaultdict(Counter)
    players = con.execute(
        f"""
        SELECT game_id, player_id, r.team_id, if(r.team_id = blue_team_id, 'blue', 'red')
        FROM roster_entries AS r JOIN main_games USING (series_id, session, game_id)
        WHERE {where} ORDER BY game_id, player_id
        """
    ).fetchall()
    sides = {(game_id, player_id): side for game_id, player_id, _, side in players}
    for game_id, player_id, second, x, y in con.execute(
        f"""
        SELECT game_id, player_id, second, x, y
        FROM control_wards JOIN main_games USING (series_id, session, game_id)
        WHERE {where} AND x IS NOT NULL AND second IS NOT NULL
        """
    ).fetchall():
        side = sides[game_id, player_id]
        placed[game_id, player_id][band_of(second), square_of(x, y, side)] += 1
    return [
        (game_id, team_id, player_id, (side, placed[game_id, player_id]))
        for game_id, player_id, team_id, side in players
    ]


def team_wards(con: duckdb.DuckDBPyConnection) -> dict[str, tuple[Wards, Wards]]:
    """Every LCS 2026 team, and the league without the games it played."""
    games: dict[str, dict[str, tuple[str, Counter]]] = defaultdict(dict)
    for game_id, team_id, _, (side, wards) in load_wards(con, f"series_id IN ({LCS_2026})"):
        _, total = games[game_id].setdefault(team_id, (side, Counter()))
        total.update(wards)

    everybody = Wards()
    own: dict[str, Wards] = defaultdict(Wards)
    in_their_games: dict[str, Wards] = defaultdict(Wards)
    for teams in games.values():
        for team_id, (side, wards) in teams.items():
            everybody.add(side, wards)
            own[team_id].add(side, wards)
            for present in teams:
                in_their_games[present].add(side, wards)
    return {team_id: (own[team_id], everybody.without(in_their_games[team_id])) for team_id in own}


def player_wards(
    con: duckdb.DuckDBPyConnection, date: datetime
) -> tuple[dict[str, Wards], dict[str, Wards], dict[str, str]]:
    """The last year of every player on any team, every usual role, and the role of each player."""
    roles = dict(
        con.execute("SELECT player_id, role FROM players WHERE role IS NOT NULL").fetchall()
    )
    first, last = (f"TIMESTAMP '{moment:%Y-%m-%d %H:%M:%S}'" for moment in (date - WINDOW, date))
    own: dict[str, Wards] = defaultdict(Wards)
    by_role: dict[str, Wards] = {role: Wards() for role in ROLES}
    for _, _, player_id, (side, wards) in load_wards(
        con, f"started_at >= {first} AND started_at < {last}"
    ):
        if role := roles.get(player_id):
            own[player_id].add(side, wards)
            by_role[role].add(side, wards)
    return own, by_role, roles


def _published(wards: Wards) -> dict:
    grids = [
        [0 if square == BASE else wards.placed[side, band, square] for square in range(SIZE * SIZE)]
        for side in SIDES
        for band in range(len(BANDS))
    ]
    return {
        "games": [wards.games[side] for side in SIDES],
        "wards": sum(map(sum, grids)),
        "atBase": sum(wards.placed[side, b, BASE] for side in SIDES for b in range(len(BANDS))),
        "squares": grids,
    }


def _compared(own: Wards, league: Wards) -> dict:
    more, fewer = differences(own, league)
    return {**_published(own), "more": more, "fewer": fewer}


def build_vision(con: duckdb.DuckDBPyConnection, date: datetime) -> dict:
    """Contents of vision.json. The league of a player is the role without that player."""
    teams = team_wards(con)
    players, by_role, roles = player_wards(con, date)
    lineups: dict[str, tuple[str | None, dict[str, str | None]]] = {}
    for team, team_id, role, player_id in con.execute(
        "SELECT team, team_id, role, player_id FROM lineups_2027 ORDER BY rowid"
    ).fetchall():
        lineups.setdefault(team, (team_id, {}))[1][role] = player_id
    return {
        "schema": 1,
        "bands": [list(band) for band in BANDS],
        "minimumWards": MINIMUM_WARDS,
        "roles": [{"role": role, **_published(by_role[role])} for role in ROLES],
        "teams": [
            {
                "name": team,
                "team": {**_compared(*teams[team_id]), "league": _published(teams[team_id][1])}
                if team_id in teams
                else None,
                "players": [
                    {
                        "role": roles[player_id],
                        **_compared(
                            players[player_id],
                            by_role[roles[player_id]].without(players[player_id]),
                        ),
                    }
                    if (player_id := starters[role]) in players
                    else None
                    for role in ROLES
                ],
            }
            for team, (team_id, starters) in lineups.items()
        ],
    }


def summary(own: Wards, league: Wards) -> dict:
    """One line for the closed map: the square that stands out most over the league, if any does."""
    more, _ = differences(own, league)
    every = (SIDES, 0)

    def ratio(square: int) -> float:
        games, wards, _ = own.rate(*every, square)
        others, their_wards, _ = league.rate(*every, square)
        return wards / games - their_wards / others

    square = max(more[0], key=ratio, default=None)
    published = _published(own)
    return {
        "wards": published["wards"],
        "games": sum(published["games"]),
        "square": square,
        "seen": None if square is None else own.rate(*every, square)[1],
        "league": None
        if square is None
        else [league.rate(*every, square)[1], league.rate(*every, square)[0]],
    }
