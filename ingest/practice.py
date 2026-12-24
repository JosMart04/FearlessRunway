"""What to practice: the champions that the panel of a player lists, and what that order is worth.

THE RULE OF THE LIST, written on December 24, 2026, before this code measured anything. The web app
applies it in `web/src/engine/practice.ts`, for the five players of our own team.

- Candidate: pros picked it 10 times or more in the role of the player, in the 365 days before the
  date. The role of a pick is the usual one of who made it, as in the rest of the app. 10 is the
  number that a tendency already asks for. A champion of the pool is no candidate: a comfort pick,
  one that the coach added, or one that the coach took out.
- Open in a game: nobody has picked it in an earlier game of the plan, and in that one neither team
  bans it and nobody else picks it. A planned ban closes its own game and no other. If the plan has
  the player picking it, that game counts as open, and the ones after it do not.
- Order: open in more games of the plan, then not a comfort pick of the direct opponent, then
  picked more by pros in that role, then by name. When the opponent of that role has fewer than 15
  games in the year, or comes from another role, nobody knows, and that step orders nothing.
- Five are in view and the rest are folded, in the same order. In between, "Why not X?" is about
  the most picked of the ones left out. It is there only if pros pick it more than each of the
  five, it is not open in every game, and it is open in fewer games than the fifth. The reason is a
  fact of the plan: who picks it and in which game, or else who bans it first.
- What the coach marks to practice changes neither the list nor its order.

The agent had seen the lists of Cloud9 and LYON with that 10 before it was fixed.

THE MEASUREMENT asks how many comfort picks the other team had already taken before Games 4 and 5,
and whether the ones shared with the direct opponent went more often. The advisor of the developer
had seen a trial count of it when this was written. The agent that wrote this file had not.

- Series: every one that reached Game 4, and then every one that reached Game 5. The second ones
  are part of the first, so both results are not independent. A game without a valid result spends
  its champions all the same.
- Known: only games of days before a cut. Two cuts: the day of the series, and 100 days before it,
  because in January the last game will be that old.
- Players: the ones who played that Game 4, or that Game 5. The usual role of each one comes from
  the known games alone. The direct opponent is the player of the other team with the same usual
  role. If a role has nobody, or two players, in one of the teams, that pair is left out and
  counted.
- Both have 15 known games or more in the 365 days before the series. A comfort pick is a champion
  with two of those games or more.
- Taken: any player of the other team picked it in an earlier game of the series.
- First table, the comfort picks of each player: the ones that the direct opponent shares, and the
  others.
- Second table, the candidates of the list above, counted on that day, with the same split. Only
  this one is about the order of the list: the first one is about champions that the player already
  has.
- Rate: all the taken ones out of all of them, over every player together. Also the mean per
  player.
- Difference: shared minus not shared, with a 95% interval that draws whole series again.
- Popularity: a shared champion is often one that everybody picks. So the same difference is
  counted inside three groups of champions, by how often they were spent in the last 100 known
  games while they were open: under 10%, from 10 to 20%, and 20% or more. They are put together
  with the weight of the shared champions of each group. As in Look ahead, with fewer than 20 open
  games the average speaks for a champion.

How it will be read, fixed here:

- All the leagues together decide. 2025, 2026 and the LCS 2026 are only reported, and under 20
  series without an interval. So is the count with 40 games or more instead of 15.
- "Shared ones went more often" is said only if the whole interval is above zero before Game 4 and
  before Game 5, with both cuts.
- If it is, and the interval inside the groups of popularity reaches zero in any of the four, then
  how often everybody picks them can account for it, and that is said too.
- The second table says in the same way whether the second step of the order has something behind.
- The result is published whatever it is, and the rule of the list does not change with it.

`python -m ingest.practice test` prints both tables.

WHAT HAPPENED, on December 24, 2026, the only time that it was run before being written down here:

- Comfort picks: shared ones went more often, in the four counts. Between champions as popular as
  each other, the interval reaches zero before Game 5 with games of 100 days before (-0.7 to +7.6).
  So how often everybody picks them can account for it.
- Candidates: shared ones went more often in the four, and also between champions as popular as each
  other. The second step of the order has something behind.
- The rule of the list did not change. The main numbers were counted again apart, in SQL.
"""

import argparse
import random
from collections import Counter, defaultdict
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from functools import cached_property

import duckdb

from ingest.comfort import COMFORT_GAMES, MINIMUM_GAMES, WINDOW
from ingest.ghost import DRAWS, SEED, champions_of_the_game
from ingest.lookahead import GAP, Played, Spending, load_games, played_before, spending_of
from ingest.paths import DATABASE
from ingest.roles import ROLES, usual_role

MINIMUM_PICKS = 10
"""Picks of the pros in the role, in the year, for a champion to be in the list."""
LONG_RECORD = 40
"""Games of the control with players who have a longer record."""
FEWEST_SERIES = 20
"""With fewer, there is no interval."""
BANDS = (0.1, 0.2)
"""Where the groups of popularity are cut."""
CUTS = {"day before": timedelta(0), "100 days before": GAP}
GROUPS = {
    "all": lambda game: True,
    "2025": lambda game: game.season == 2025,
    "2026": lambda game: game.season == 2026,
    "LCS 2026": lambda game: (game.league, game.season) == ("LCS", 2026),
}
TABLES = ("comfort picks", "candidates")


@dataclass(frozen=True)
class Known:
    """What the games before a cut say of every player, for a series of a day."""

    year: dict[str, Counter[str]]
    """Games on each champion in the 365 days before the series, up to the cut."""
    roles: dict[str, str | None]
    """The usual role of each player, over every game before the cut."""
    spending: Spending

    @cached_property
    def picks(self) -> dict[str, Counter[str]]:
        """Picks of the pros in each role, in the same days."""
        picks: dict[str, Counter[str]] = {role: Counter() for role in ROLES}
        for player, champions in self.year.items():
            if role := self.roles[player]:
                picks[role].update(champions)
        return picks

    def pool(self, player: str) -> frozenset[str]:
        year = self.year.get(player, Counter())
        return frozenset(c for c, times in year.items() if times >= COMFORT_GAMES)

    def candidates(self, player: str) -> frozenset[str]:
        role = self.roles[player]
        often = {c for c, times in self.picks[role].items() if times >= MINIMUM_PICKS}
        return frozenset(often - self.pool(player))


def known_before(games: Sequence[Played], day: date, gap: timedelta, champions: int) -> Known:
    before = played_before(games, day - gap)
    year: dict[str, Counter[str]] = defaultdict(Counter)
    roles: dict[str, list[str]] = defaultdict(list)
    for game in before:
        for pick in game.picks:
            if pick.role:
                roles[pick.player].append(pick.role)
            if game.day >= day - WINDOW:
                year[pick.player][pick.champion] += 1
    return Known(
        dict(year),
        {player: usual_role(roles[player]) for player in year.keys() | roles.keys()},
        spending_of(before, champions),
    )


@dataclass(frozen=True)
class Held:
    """One champion of one player before one game of a series."""

    series_id: str
    player: str
    shared: bool
    """The direct opponent has it as a comfort pick."""
    taken: bool
    """The other team had picked it in an earlier game of the series."""
    band: int


@dataclass(frozen=True)
class Count:
    """Everything of one table, before one game."""

    held: list[Held]
    left_out: int
    """Pairs of players without a clear direct opponent."""
    short: int
    """Pairs where somebody has too few games."""

    @property
    def series(self) -> int:
        return len({one.series_id for one in self.held})

    @property
    def players(self) -> int:
        return len({(one.series_id, one.player) for one in self.held})


def band_of(rate: float) -> int:
    return sum(rate >= cut for cut in BANDS)


def pairs_of(
    game: Played, teams: dict[str, str], roles: dict[str, str | None]
) -> tuple[list[tuple[str, str]], int]:
    """Each player of a game with the direct opponent, and how many roles have no clear pair."""
    seats: dict[str, dict[str, list[str]]] = defaultdict(lambda: defaultdict(list))
    for pick in game.picks:
        seats[teams[pick.player]][roles.get(pick.player)].append(pick.player)
    if len(seats) != 2:
        return [], len(ROLES)
    first, second = seats.values()
    pairs, unclear = [], 0
    for role in ROLES:
        if len(first[role]) == len(second[role]) == 1:
            pairs += [(first[role][0], second[role][0]), (second[role][0], first[role][0])]
        else:
            unclear += 1
    return pairs, unclear


def count(
    games: Sequence[Played],
    teams: dict[tuple[str, str], str],
    champions: int,
    number: int,
    gap: timedelta = timedelta(0),
    minimum: int = MINIMUM_GAMES,
    wanted: Callable[[Played], bool] = GROUPS["all"],
) -> dict[str, Count]:
    """Both tables before Game `number` of the series that reached it.

    `teams` has the team of each player in each series.
    """
    series: dict[str, list[Played]] = defaultdict(list)
    for game in games:
        series[game.series_id].append(game)
    held: dict[str, list[Held]] = {table: [] for table in TABLES}
    left_out = short = 0
    for series_id, played in series.items():
        if len(played) < number or not wanted(played[0]):
            continue
        known = known_before(games, played[0].day, gap, champions)
        of = {player: team for (one, player), team in teams.items() if one == series_id}
        taken: dict[str, set[str]] = defaultdict(set)
        for game in played[: number - 1]:
            for pick in game.picks:
                taken[of[pick.player]].add(pick.champion)
        pairs, unclear = pairs_of(played[number - 1], of, known.roles)
        left_out += unclear
        for player, opponent in pairs:
            if any(known.year.get(one, Counter()).total() < minimum for one in (player, opponent)):
                short += 1
                continue
            theirs, gone = known.pool(opponent), taken[of[opponent]]
            for table, champions_of in (
                ("comfort picks", known.pool(player)),
                ("candidates", known.candidates(player)),
            ):
                held[table] += [
                    Held(
                        series_id,
                        player,
                        champion in theirs,
                        champion in gone,
                        band_of(known.spending.rate(champion)),
                    )
                    for champion in sorted(champions_of)
                ]
    return {table: Count(rows, left_out, short) for table, rows in held.items()}


@dataclass(frozen=True)
class Difference:
    value: float
    low: float | None = None
    """None with too few series for an interval."""
    high: float | None = None

    @property
    def is_above_zero(self) -> bool:
        return self.low is not None and self.low > 0


Totals = Sequence[int]
"""For each band: shared, shared and taken, not shared, not shared and taken."""


def totals_by_series(held: Iterable[Held]) -> dict[str, list[int]]:
    found: dict[str, list[int]] = defaultdict(lambda: [0] * 4 * (len(BANDS) + 1))
    for one in held:
        at = 4 * one.band + (0 if one.shared else 2)
        found[one.series_id][at] += 1
        found[one.series_id][at + 1] += one.taken
    return dict(found)


def plain(totals: Totals) -> float | None:
    """Shared minus not shared. None when one of the two is empty."""
    shared, shared_taken, other, other_taken = (sum(totals[at::4]) for at in range(4))
    return shared_taken / shared - other_taken / other if shared and other else None


def inside_bands(totals: Totals) -> float | None:
    """The same between champions of the same band, with the weight of the shared ones of each.

    A band without champions of both kinds has nothing to compare, and is left out.
    """
    bands = [totals[at : at + 4] for at in range(0, len(totals), 4)]
    both = [band for band in bands if band[0] and band[2]]
    weight = sum(band[0] for band in both)
    if not weight:
        return None
    return sum(band[0] * (band[1] / band[0] - band[3] / band[2]) for band in both) / weight


def difference(
    held: Sequence[Held], measure: Callable[[Totals], float | None] = plain
) -> Difference | None:
    """With its 95% interval, drawing whole series again. Same seed, same answer."""
    by_series = totals_by_series(held)
    rows = [by_series[series_id] for series_id in sorted(by_series)]
    if not rows:
        return None
    value = measure([sum(column) for column in zip(*rows, strict=True)])
    if value is None:
        return None
    if len(rows) < FEWEST_SERIES:
        return Difference(value)
    draw = random.Random(SEED)
    drawn = []
    for _ in range(DRAWS):
        sample = draw.choices(rows, k=len(rows))
        one = measure([sum(column) for column in zip(*sample, strict=True)])
        # A draw without one of the two kinds has nothing to compare.
        if one is not None:
            drawn.append(one)
    drawn.sort()
    return Difference(value, drawn[int(0.025 * len(drawn))], drawn[int(0.975 * len(drawn)) - 1])


def team_of_each(con: duckdb.DuckDBPyConnection) -> dict[tuple[str, str], str]:
    """By series and player. Nobody changes team in the middle of a series."""
    return {
        (series_id, player): team
        for series_id, player, team in con.execute(
            """
            SELECT DISTINCT series_id, player_id, team_id FROM roster_entries
            JOIN main_games USING (series_id, session, game_id)
            """
        ).fetchall()
    }


NUMBERS = (4, 5)


def print_count(title: str, found: Count) -> tuple[Difference | None, Difference | None]:
    """One table with its two differences: of all the champions, and inside the bands."""
    held = found.held
    whole, banded = difference(held), difference(held, inside_bands)
    print(f"  {title}: {found.series} series, {found.players} players")
    for name, some in (
        ("shared", [one for one in held if one.shared]),
        ("not shared", [one for one in held if not one.shared]),
    ):
        taken = sum(one.taken for one in some)
        rate = f"{100 * taken / len(some):5.1f}%" if some else "     –"
        each = f"{taken / found.players:.2f} of {len(some) / found.players:.2f}" if held else "–"
        print(f"    {name:<11}{rate}  {taken:>5} of {len(some):>5}   per player {each}")
    for name, one in (("difference", whole), ("same popularity", banded)):
        if one is None:
            print(f"    {name:<16} nothing to compare")
        elif one.low is None:
            print(f"    {name:<16} {100 * one.value:+5.1f} points, too few series for an interval")
        else:
            print(
                f"    {name:<16} {100 * one.value:+5.1f} points "
                f"({100 * one.low:+.1f} to {100 * one.high:+.1f})"
            )
    return whole, banded


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m ingest.practice")
    parser.add_argument("step", choices=("test",))
    parser.parse_args()
    if not DATABASE.exists():
        raise SystemExit("No database yet. Run: uv run python -m ingest")
    with duckdb.connect(DATABASE, read_only=True) as con:
        games, champions, teams = load_games(con), champions_of_the_game(con), team_of_each(con)

    decides: dict[str, list[tuple[Difference | None, Difference | None]]] = defaultdict(list)
    for cut, gap in CUTS.items():
        for number in NUMBERS:
            for group, wanted in GROUPS.items():
                tables = count(games, teams, champions, number, gap, wanted=wanted)
                first = tables[TABLES[0]]
                print(f"\nBefore Game {number}, until the {cut}, {group}")
                print(
                    f"  Without a clear pair: {first.left_out} roles. "
                    f"With too few games: {first.short} players."
                )
                for table, found in tables.items():
                    result = print_count(table, found)
                    if group == "all":
                        decides[table].append(result)
            print(f"\nBefore Game {number}, until the {cut}, all, {LONG_RECORD} games or more")
            for table, found in count(
                games, teams, champions, number, gap, minimum=LONG_RECORD
            ).items():
                print_count(table, found)

    print("\nBy the reading that was fixed before:")
    for table, results in decides.items():
        more = all(whole is not None and whole.is_above_zero for whole, _ in results)
        apart = all(banded is not None and banded.is_above_zero for _, banded in results)
        print(f"  {table}: shared ones went more often: {'yes' if more else 'NO'}")
        if more:
            print(f"    also between champions as popular: {'yes' if apart else 'NO'}")


if __name__ == "__main__":
    main()
