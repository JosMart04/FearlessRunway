"""Whether the side or the draft order goes with winning: `uv run python -m ingest.selection`.

The team with First Selection chooses the side or the order, and the data does not say who had it.
What it does have is a trap: from Game 2 on, the side depends on who won the game before. So every
rate is counted three times: over all games, over Game 1 alone, where nothing in the series came
before, and over the series where the two teams changed places.
"""

from collections import defaultdict
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass
from datetime import date

import duckdb

from ingest.paths import DATABASE
from ingest.reference import CLOUD9, LCS_2026, LYON, TEAM_LIQUID
from ingest.scout import Count, wilson

HALF = 0.5
EDGE_GAMES = 10
"""Game 1s that a team needs on each side to be compared with itself."""


@dataclass(frozen=True)
class SideGame:
    series_id: str
    number: int
    blue: str
    red: str
    winner: str
    first: str
    """The team that picked first."""
    day: date | None = None


def load_side_games(con: duckdb.DuckDBPyConnection, series: str = LCS_2026) -> list[SideGame]:
    return [
        SideGame(*row)
        for row in con.execute(
            f"""
            SELECT series_id, game_number, blue_team_id, red_team_id, winner_team_id,
                first_pick_team_id, coalesce(scheduled_start, started_at)::DATE
            FROM main_games JOIN series USING (series_id)
            WHERE series_id IN ({series}) AND session_valid AND winner_team_id IS NOT NULL
                AND first_pick_team_id IS NOT NULL
            ORDER BY min(started_at) OVER (PARTITION BY series_id), series_id, game_number
            """
        ).fetchall()
    ]


def build_selection(con: duckdb.DuckDBPyConnection, opponents: Sequence[str]) -> list[list]:
    """Every game of the league once, oldest first: the app counts all its rates from this list."""
    games = load_side_games(con)
    position = {
        series_id: i for i, series_id in enumerate(dict.fromkeys(g.series_id for g in games))
    }
    return [
        [
            f"{game.day:%Y-%m-%d}",
            opponents.index(game.blue),
            opponents.index(game.red),
            game.number,
            game.winner == game.blue,
            game.first == game.blue,
            position[game.series_id],
        ]
        for game in games
    ]


Holder = Callable[[SideGame], str]
"""The team that had something in a game: blue side, or the first pick."""

HOLDERS: dict[str, Holder] = {"blue": lambda g: g.blue, "first": lambda g: g.first}


def won(games: Iterable[SideGame], holder: Holder) -> Count:
    """How often the team that had it won."""
    results = [game.winner == holder(game) for game in games]
    return Count(sum(results), len(results))


def by_series(games: Sequence[SideGame]) -> list[list[SideGame]]:
    groups = defaultdict(list)
    for game in games:
        groups[game.series_id].append(game)
    return list(groups.values())


def changed(games: Sequence[SideGame], holder: Holder) -> list[SideGame]:
    """Games of the series where both teams had it at some point."""
    return [
        game
        for series in by_series(games)
        if len({holder(one) for one in series}) == 2
        for game in series
    ]


def next_games(games: Sequence[SideGame]) -> list[tuple[SideGame, SideGame]]:
    """Each game with the one after it in the same series."""
    return [pair for series in by_series(games) for pair in zip(series, series[1:], strict=False)]


def winner_next(games: Sequence[SideGame], holder: Holder) -> Count:
    """How often the winner of a game had it in the next one."""
    pairs = next_games(games)
    return Count(sum(holder(after) == before.winner for before, after in pairs), len(pairs))


def above(count: Count) -> int:
    """1 when the whole interval is over half, -1 when it is under, 0 when it cannot be told."""
    low, high = wilson(*count)
    return 1 if low > HALF else -1 if high < HALF else 0


def edge(total: Count, first_game: Count, within: Count) -> int:
    """Clear only if the three counts of the league agree, and the first two leave no doubt."""
    side = above(total)
    if side == 0 or above(first_game) != side or within.games == 0:
        return 0
    return side if (within.rate - HALF) * side > 0 else 0


def team_edge(having: Count, other: Count, first_having: Count, first_other: Count) -> int:
    """The same for one team, against itself: rates whose intervals do not touch, also in Game 1."""
    if min(first_having.games, first_other.games) < EDGE_GAMES:
        return 0
    side = 1 if having.rate > other.rate else -1
    (low, high) = (having, other) if side < 0 else (other, having)
    if wilson(*low)[1] >= wilson(*high)[0]:
        return 0
    return side if (first_having.rate - first_other.rate) * side > 0 else 0


def cell(count: Count) -> str:
    if count.games == 0:
        return "-"
    low, high = wilson(*count)
    return (
        f"{100 * count.rate:.0f}% ({count.times}/{count.games}) [{100 * low:.0f}-{100 * high:.0f}]"
    )


def team_count(
    games: Iterable[SideGame], team: str, *conditions: Callable[[SideGame], bool]
) -> Count:
    own = [g for g in games if team in (g.blue, g.red) and all(test(g) for test in conditions)]
    return Count(sum(game.winner == team for game in own), len(own))


def table(games: Sequence[SideGame]) -> str:
    """Rates, samples and 95% intervals of the league and of three teams."""
    lines = [f"LCS 2026: {len(games)} games, {len(by_series(games))} series", ""]
    lines += ["| League | Blue side wins | First pick wins |", "|---|---|---|"]
    game_one = [game for game in games if game.number == 1]
    rows = {
        "All games": [won(games, holder) for holder in HOLDERS.values()],
        "Game 1 only": [won(game_one, holder) for holder in HOLDERS.values()],
        "Series where it changed": [won(changed(games, h), h) for h in HOLDERS.values()],
    }
    lines += [f"| {name} | {' | '.join(map(cell, counts))} |" for name, counts in rows.items()]
    blue, first = (edge(*(rows[name][index] for name in rows)) for index in (0, 1))
    answer = {0: "no clear edge", 1: "clear edge", -1: "clear edge against"}
    lines += [f"| Answer | {answer[blue]} | {answer[first]} |", ""]
    lines += [
        f"The winner of a game had blue in the next one: "
        f"{cell(winner_next(games, HOLDERS['blue']))}",
        f"The winner of a game picked first in the next one: "
        f"{cell(winner_next(games, HOLDERS['first']))}",
        "",
        "| Wins | LYON | Team Liquid | Cloud9 | League |",
        "|---|---|---|---|---|",
    ]
    teams = (LYON, TEAM_LIQUID, CLOUD9)

    def is_blue(team):
        return lambda game: game.blue == team

    def is_first(team):
        return lambda game: game.first == team

    def negate(test):
        return lambda game: not test(game)

    combinations = {
        "On blue": lambda t: [is_blue(t)],
        "On red": lambda t: [negate(is_blue(t))],
        "Picking first": lambda t: [is_first(t)],
        "Picking second": lambda t: [negate(is_first(t))],
        "Blue, first": lambda t: [is_blue(t), is_first(t)],
        "Blue, second": lambda t: [is_blue(t), negate(is_first(t))],
        "Red, first": lambda t: [negate(is_blue(t)), is_first(t)],
        "Red, second": lambda t: [negate(is_blue(t)), negate(is_first(t))],
        "Game 1, on blue": lambda t: [is_blue(t), lambda g: g.number == 1],
        "Game 1, on red": lambda t: [negate(is_blue(t)), lambda g: g.number == 1],
        "Game 1, picking first": lambda t: [is_first(t), lambda g: g.number == 1],
        "Game 1, picking second": lambda t: [negate(is_first(t)), lambda g: g.number == 1],
    }
    everyone = sorted({team for game in games for team in (game.blue, game.red)})
    for name, tests in combinations.items():
        counts = [team_count(games, team, *tests(team)) for team in teams]
        league = [team_count(games, team, *tests(team)) for team in everyone]
        total = Count(sum(c.times for c in league), sum(c.games for c in league))
        lines.append(f"| {name} | {' | '.join(map(cell, [*counts, total]))} |")
    for name, test in (("side", is_blue), ("order", is_first)):
        answers = []
        for team in teams:
            having, other = [test(team)], [negate(test(team))]
            answers.append(
                answer[
                    team_edge(
                        team_count(games, team, *having),
                        team_count(games, team, *other),
                        team_count(game_one, team, *having),
                        team_count(game_one, team, *other),
                    )
                ]
            )
        lines.append(f"| Answer, {name} | {' | '.join(answers)} | |")
    return "\n".join(lines)


def main() -> None:
    if not DATABASE.exists():
        raise SystemExit("No database yet. Run: uv run python -m ingest")
    with duckdb.connect(DATABASE, read_only=True) as con:
        print(table(load_side_games(con)))


if __name__ == "__main__":
    main()
