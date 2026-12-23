"""Look ahead: how many comfort picks are usually left in each game of a series, and which go first.

THE RULE, written on December 23, 2026, before this code measured anything. The developer and the
advisor fixed it. The advisor had already seen results of 2025 and 2026 when they did, so neither
season is new to the rule. The agent that wrote this file had not. The numbers of the advisor are
kept apart, to compare them with these.

- Reference: the last 100 valid games before the date, whatever the league.
- Spending of a champion: games where either team picked it / games where it was still open in its
  series, which is every game before which nobody had picked it there. A banned champion counts as
  open, because a ban lasts one game. With fewer than 20 open games, the average of every champion
  of the game: all the picks / all the open games.
- Chance of being still open: each earlier game without planned picks multiplies it by
  (1 - spending). What is planned is certain, and nothing is estimated for it.
- A game that is planned in part: (1 - spending) to the power of the part of the spending that is
  still open, which is 1 minus the sum of the slots already planned in that game. Each slot (team
  and role) weighs half of the share of the champion's picks in that role, in the same 100 games.
  With no slot planned it is the rule above, and with the ten nothing is estimated. Without picks
  in the reference, the role is the one of the player who has it in the pool.
- What is usually left: the sum of those chances over the pool of the player.
- Usually gone by a game: the first one where that chance is under 50%, with the rule alone and no
  plan. If there is none, it is usually still there in the last game of the format.

The number can go up a little when a champion that nearly always goes early is planned. That is
right, since spending it costs little. It is not corrected, and nothing promises otherwise.

THE TEST goes forward in time. Each series knows only the games of earlier days, and then only the
ones of 100 days or more before, because the first games of 2027 will come after such a gap. The
pool of each player has the same cut.

- Who: players with 15 games or more in the 365 days before, in Games 2 to 5. Game 1 is always
  right.
- 1. The mean error of the count per game of the series, against the number that the app had, which
  is the whole pool, and against "one spent a game". Also rounded, as it goes on the screen.
- 2. Whether each champion is still open, against the average of the same estimates in the same
  game: the mean squared error. It says if knowing which champion adds anything.
- 3. One player planned: their real picks of the earlier games are the plan. By role, as in the
  rule, against (empty slots / 10), against a game that is not estimated once it has a pick, and
  against a game that is estimated whole until it is complete. The advisor had measured the four
  before choosing the first.
- 2025, 2026 and the LCS 2026 apart. The intervals are 95%, drawing whole series again.

The work stops if, with the gap, the rule is not better than "one spent a game" in the three
groups, or if the plan by role is not better than (empty / 10) and than not estimating, in the three
groups and with both cuts. Each champion "beats the average" only if the whole interval of the
difference is above zero in 2026, with the gap. If not, the screen says so.

`python -m ingest.lookahead test` prints the three tables. Nothing in the rule changes after them.

WHAT HAPPENED, on December 23, 2026. With the gap the rule was worse than "one spent a game" in
2026 and in the LCS 2026, so the work stopped. The rule was not touched. What changed is where it is
used:

- With data of 30 days or less, the rule. With older data, "one spent a game", which is a
  subtraction and says nothing of any champion.
- The advisor chose the limit after measuring gaps of 0, 14, 30, 45, 60 and 100 days, so it was seen
  before it was set. `python -m ingest.lookahead ages` repeats that count apart.
- What it had to show: up to 30 days, the rule has a smaller mean error than "one spent a game" in
  2025, in 2026 and in the LCS 2026. If not, the limit fell, and no other one was looked for. It
  does. At 45 days it is already behind in the LCS 2026.
"""

import argparse
from collections import Counter, defaultdict
from collections.abc import Iterable, Sequence
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from math import floor

import duckdb

from ingest.comfort import COMFORT_GAMES, MINIMUM_GAMES, WINDOW
from ingest.ghost import champions_of_the_game, interval
from ingest.paths import DATABASE
from ingest.roles import ROLES, usual_role

REFERENCE_GAMES = 100
MINIMUM_OPEN = 20
"""With fewer games where a champion was open, the average of all of them speaks for it."""
GAP = timedelta(days=100)
FRESH = timedelta(days=30)
"""Until this age of the last game, the rule. From there on, one spent a game."""
AGES = tuple(timedelta(days=days) for days in (0, 14, 30, 45, 60, 100))
SLOTS = 10
"""Picks of a game, of both teams."""


@dataclass(frozen=True)
class Pick:
    player: str
    champion: str
    role: str | None


@dataclass(frozen=True)
class Played:
    """One game, with what was already gone in its series when it started."""

    game_id: str
    series_id: str
    day: date
    """Of the series: a game after midnight goes with the rest of its series."""
    league: str
    season: int
    is_valid: bool
    picks: tuple[Pick, ...]
    gone: frozenset[str] = frozenset()


@dataclass(frozen=True)
class Spent:
    """What happened to a champion in the reference."""

    picks: int
    open: int
    roles: Counter[str]


@dataclass(frozen=True)
class Spending:
    """The reference on a day."""

    games: int
    champions: dict[str, Spent]
    """Only the ones that somebody picked there, or earlier in one of those series."""
    everybody: tuple[int, int]
    """Picks and open games of every champion of the game, also the ones that nobody picked."""
    days: tuple[date, date] | None = None
    """First and last day of those games."""

    @property
    def average(self) -> float:
        picks, open_games = self.everybody
        return picks / open_games if open_games else 0.0

    def of(self, champion: str) -> Spent:
        return self.champions.get(champion) or Spent(0, self.games, Counter())

    def rate(self, champion: str) -> float:
        spent = self.of(champion)
        return spent.picks / spent.open if spent.open >= MINIMUM_OPEN else self.average

    def still_open(
        self, champion: str, owner_role: str | None, planned: Iterable[Sequence[str]]
    ) -> float:
        """Chance of being there after some games. Of each one, the roles of its planned slots."""
        part = sum(self.open_part(champion, owner_role, slots) for slots in planned)
        return (1 - self.rate(champion)) ** part

    def open_part(self, champion: str, owner_role: str | None, slots: Sequence[str]) -> float:
        """The part of its spending in one game that the planned slots leave open."""
        roles = self.of(champion).roles
        if not roles:
            roles = Counter([owner_role])
        return max(0.0, 1 - sum(roles[role] for role in slots) / (2 * roles.total()))


def with_gone(games: Iterable[Played]) -> list[Played]:
    """The same games, each with the champions picked earlier in its series. Oldest first."""
    gone: dict[str, frozenset[str]] = defaultdict(frozenset)
    found = []
    for game in games:
        found.append(
            Played(**{**game.__dict__, "gone": gone[game.series_id]}),
        )
        gone[game.series_id] |= {pick.champion for pick in game.picks}
    return found


def load_games(con: duckdb.DuckDBPyConnection) -> list[Played]:
    picks = defaultdict(list)
    for game_id, *pick in con.execute(
        """
        SELECT game_id, player_id, champion_id, game_role FROM roster_entries
        JOIN main_games USING (series_id, session, game_id) ORDER BY game_id, player_id
        """
    ).fetchall():
        picks[game_id].append(Pick(*pick))
    rows = con.execute(
        """
        SELECT game_id, series_id,
            min(coalesce(scheduled_start, started_at)::DATE) OVER (PARTITION BY series_id),
            league, season, session_valid
        FROM main_games JOIN series USING (series_id)
        WHERE started_at IS NOT NULL ORDER BY started_at, game_id
        """
    ).fetchall()
    return with_gone(Played(*row, tuple(picks[row[0]])) for row in rows)


def spending_of(before: Sequence[Played], champions: int) -> Spending:
    """The reference: the last valid games of some that go from the oldest to the newest."""
    reference = [game for game in before if game.is_valid][-REFERENCE_GAMES:]
    picks: Counter[str] = Counter()
    taken: Counter[str] = Counter()
    roles: dict[str, Counter[str]] = defaultdict(Counter)
    for game in reference:
        taken.update(game.gone)
        for pick in game.picks:
            if pick.champion not in game.gone:
                picks[pick.champion] += 1
                if pick.role:
                    roles[pick.champion][pick.role] += 1
    games = len(reference)
    open_games = champions * games - taken.total()
    return Spending(
        games,
        {c: Spent(picks[c], games - taken[c], roles[c]) for c in picks.keys() | taken.keys()},
        (picks.total(), open_games),
        (min(one.day for one in reference), max(one.day for one in reference))
        if reference
        else None,
    )


def usually_gone_by(rate: float, games: int) -> int | None:
    """The first game where the chance of being still open is under 50%. None if there is none."""
    return next((game for game in range(2, games + 1) if (1 - rate) ** (game - 1) < 0.5), None)


def played_before(games: Iterable[Played], day: date) -> list[Played]:
    """What was known the night before a day: nothing of the day itself."""
    return [game for game in games if game.day < day]


@dataclass(frozen=True)
class Estimate:
    """One player before one game of a series: what each way says, and what there really was."""

    series_id: str
    game: int
    left: int
    """Comfort picks that were really still open."""
    pool: int
    ahead: float
    planned: dict[str, float]
    """With the real picks of the player as the plan, by way of counting the other nine."""
    champions: tuple[tuple[float, bool], ...]
    """Of each one in the pool: its chance of being still open, and whether it was."""

    @property
    def one_a_game(self) -> int:
        return max(0, self.pool - (self.game - 1))


@dataclass(frozen=True)
class Walk:
    """Every estimate of some series with one cut."""

    estimates: list[Estimate]
    averaged: int
    """Champions estimated with the average, because they were open in too few games."""
    short: int
    """Series with fewer than 100 games to look at."""


def rounded(value: float) -> int:
    """Half goes up, as on the screen."""
    return floor(value + 0.5)


@dataclass(frozen=True)
class Seen:
    """One player before a series: the usual role, the comfort picks and what each way says."""

    player: str
    role: str | None
    pool: list[str]
    estimates: list[Estimate]


def look_at(
    games: Sequence[Played], champions: int, gap: timedelta, wanted
) -> Iterable[tuple[list[Played], Spending, list[Seen]]]:
    """The series that `wanted` chooses, each with what was known `gap` before its day."""
    series: dict[str, list[Played]] = defaultdict(list)
    history: dict[str, list[tuple[date, Pick]]] = defaultdict(list)
    for game in games:
        series[game.series_id].append(game)
        for pick in game.picks:
            history[pick.player].append((game.day, pick))

    for played in series.values():
        if len(played) < 2 or not wanted(played[0]):
            continue
        day = played[0].day
        cut = day - gap
        spending = spending_of(played_before(games, cut), champions)
        found = []
        players = {pick.player for game in played[1:] for pick in game.picks}
        for player in sorted(players):
            known = [(on, pick) for on, pick in history[player] if on < cut]
            year = Counter(pick.champion for on, pick in known if on >= day - WINDOW)
            if year.total() < MINIMUM_GAMES:
                continue
            pool = sorted(c for c, times in year.items() if times >= COMFORT_GAMES)
            role = usual_role(pick.role for _, pick in known if pick.role)
            estimates = list(_estimates_of(player, role, pool, played, spending))
            found.append(Seen(player, role, pool, estimates))
        yield played, spending, found


def walk(games: Sequence[Played], champions: int, gap: timedelta, wanted) -> Walk:
    estimates: list[Estimate] = []
    averaged = short = 0
    for _, spending, players in look_at(games, champions, gap, wanted):
        for one in players:
            averaged += sum(spending.of(c).open < MINIMUM_OPEN for c in one.pool)
            estimates += one.estimates
        short += bool(players) and spending.games < REFERENCE_GAMES
    return Walk(estimates, averaged, short)


def _estimates_of(player, role, pool, played, spending) -> Iterable[Estimate]:
    own: list[str | None] = []
    for index, game in enumerate(played):
        theirs = next((p.champion for p in game.picks if p.player == player), None)
        if index > 0 and theirs is not None:
            earlier = len(own)
            left = [c for c in pool if c not in game.gone]
            chances = {c: spending.still_open(c, role, [()] * earlier) for c in pool}
            planned = [(role,) if pick else () for pick in own]
            others = [c for c in pool if c not in own]
            by_part = {
                "role": lambda c, slots: spending.open_part(c, role, slots),
                "empty": lambda c, slots: 1 - len(slots) / SLOTS,
                "literal": lambda c, slots: 0 if slots else 1,
                "whole": lambda c, slots: 1,
            }
            yield Estimate(
                game.series_id,
                index + 1,
                len(left),
                len(pool),
                sum(chances.values()),
                {
                    way: sum(
                        (1 - spending.rate(c)) ** sum(part(c, slots) for slots in planned)
                        for c in others
                    )
                    for way, part in by_part.items()
                },
                tuple((chance, c not in game.gone) for c, chance in chances.items()),
            )
        own.append(theirs)


WAYS = {
    "ahead": lambda one: one.ahead,
    "rounded": lambda one: rounded(one.ahead),
    "pool": lambda one: one.pool,
    "one a game": lambda one: one.one_a_game,
    "plan by role": lambda one: one.planned["role"],
    "plan, empty / 10": lambda one: one.planned["empty"],
    "plan, literal": lambda one: one.planned["literal"],
    "plan, whole": lambda one: one.planned["whole"],
}
GROUPS = {
    "2025": lambda game: game.season == 2025,
    "2026": lambda game: game.season == 2026,
    "LCS 2026": lambda game: (game.league, game.season) == ("LCS", 2026),
}
CUTS = {"day before": timedelta(0), "100 days before": GAP}


def error_of(estimates: Sequence[Estimate], way: str) -> float:
    """Mean distance between what one way says and what there was."""
    return sum(abs(WAYS[way](one) - one.left) for one in estimates) / len(estimates)


@dataclass(frozen=True)
class Gain:
    """How much smaller an error is than another one. Above zero, the first is better."""

    value: float
    low: float
    high: float


def _gain(rows: Sequence[tuple[str, float]]) -> Gain:
    return Gain(sum(value for _, value in rows) / len(rows), *interval(rows))


def gain_over(estimates: Sequence[Estimate], way: str, other: str) -> Gain:
    return _gain(
        [
            (one.series_id, abs(WAYS[other](one) - one.left) - abs(WAYS[way](one) - one.left))
            for one in estimates
        ]
    )


@dataclass(frozen=True)
class ByChampion:
    """Whether each champion was still open: squared errors of its chance, and of the average."""

    champions: int
    error: float
    average_error: float
    gain: Gain


def by_champion(estimates: Sequence[Estimate]) -> ByChampion:
    games: dict[tuple[str, int], list[tuple[float, bool]]] = defaultdict(list)
    for one in estimates:
        games[one.series_id, one.game] += one.champions
    rows, own, average = [], 0.0, 0.0
    for (series_id, _), champions in games.items():
        if not champions:
            continue
        mean = sum(chance for chance, _ in champions) / len(champions)
        for chance, is_open in champions:
            ours, theirs = (chance - is_open) ** 2, (mean - is_open) ** 2
            own += ours
            average += theirs
            rows.append((series_id, theirs - ours))
    return ByChampion(len(rows), own / len(rows), average / len(rows), _gain(rows))


def _says(spending: Spending) -> dict:
    """Where the numbers of a reference come from."""
    return {
        "games": spending.games,
        "days": [f"{day:%Y-%m-%d}" for day in spending.days or ()],
        "minimumOpen": MINIMUM_OPEN,
        "everybody": list(spending.everybody),
    }


def build_look_ahead(
    con: duckdb.DuckDBPyConnection, date: datetime, ids: Iterable[str]
) -> tuple[dict, dict[str, dict]]:
    """For the app on a date: the reference and what the test measured, and then each champion."""
    ids = list(ids)
    games = load_games(con)
    before = played_before(games, date.date())
    spending = spending_of(before, len(ids))
    look = _says(spending) | {
        # From the last game that the app uses to the day that the comfort picks are counted for.
        "age": (date.date() - max(game.day for game in before)).days if before else None,
        "freshDays": FRESH.days,
        "measured": measured(games, len(ids)),
    }
    return look, {
        champion: {
            "spent": [spending.of(champion).picks, spending.of(champion).open],
            "spentAs": [spending.of(champion).roles[role] for role in ROLES],
        }
        for champion in ids
    }


def measured(games: Sequence[Played], champions: int) -> dict | None:
    """The mean errors that go on the screen, in hundredths, of the whole numbers that it shows."""
    group = "LCS 2026"
    found = {
        name: walk(games, champions, gap, GROUPS[group]).estimates
        for name, gap in (("eve", timedelta(0)), ("fresh", FRESH), ("old", GAP))
    }
    if not all(found.values()):
        return None

    def error(name: str, way: str) -> int:
        return round(100 * error_of(found[name], way))

    return {
        "season": group,
        "series": len({one.series_id for one in found["eve"]}),
        "eve": error("eve", "rounded"),
        "eveOneAGame": error("eve", "one a game"),
        "fresh": error("fresh", "rounded"),
        "old": {
            "days": GAP.days,
            "oneAGame": error("old", "one a game"),
            "rule": error("old", "rounded"),
        },
    }


def night_before(games: Sequence[Played], champions: int, day: date, pool: Iterable[str]) -> dict:
    """What the rule knew the night before a series, of the champions of its ten players."""
    spending = spending_of(played_before(games, day), champions)
    return _says(spending) | {
        # The champion, the games where somebody picked it, and the ones where it was open.
        "champions": [
            [champion, spending.of(champion).picks, spending.of(champion).open]
            for champion in sorted(set(pool))
        ]
    }


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m ingest.lookahead")
    parser.add_argument("step", choices=("test", "ages"))
    step = parser.parse_args().step
    if not DATABASE.exists():
        raise SystemExit("No database yet. Run: uv run python -m ingest")
    with duckdb.connect(DATABASE, read_only=True) as con:
        games, champions = load_games(con), champions_of_the_game(con)
    if step == "ages":
        return print_ages(ages(games, champions))
    for cut, gap in CUTS.items():
        for group, wanted in GROUPS.items():
            walked = walk(games, champions, gap, wanted)
            print_tables(f"{group}, with games until the {cut}", walked)


@dataclass(frozen=True)
class Age:
    """The rule next to "one spent a game", with some days without games."""

    group: str
    days: int
    series: int
    players: int
    ahead: float
    one_a_game: float
    gain: Gain
    champions: Gain
    """Of each champion, over the average of its game."""


_shared: tuple = ()


def _share(*data) -> None:
    global _shared
    _shared = data


def _age(task: tuple[str, timedelta]) -> Age:
    group, gap = task
    estimates = walk(*_shared, gap, GROUPS[group]).estimates
    return Age(
        group,
        gap.days,
        len({one.series_id for one in estimates}),
        len(estimates),
        error_of(estimates, "ahead"),
        error_of(estimates, "one a game"),
        gain_over(estimates, "ahead", "one a game"),
        by_champion(estimates).gain,
    )


def ages(games: Sequence[Played], champions: int) -> list[Age]:
    tasks = [(group, gap) for group in GROUPS for gap in AGES]
    with ProcessPoolExecutor(6, initializer=_share, initargs=(games, champions)) as pool:
        return list(pool.map(_age, tasks))


def print_ages(rows: Sequence[Age]) -> None:
    print("Mean error, Games 2 to 5. A gain above zero is of the rule.")
    print(
        "group     days series players   rule  one a game  gain                       by champion"
    )
    for one in rows:
        print(
            f"{one.group:<9}{one.days:>5}{one.series:>7}{one.players:>8}{one.ahead:7.3f}"
            f"{one.one_a_game:12.3f}  {one.gain.value:+.3f} "
            f"({one.gain.low:+.3f} to {one.gain.high:+.3f})  {one.champions.value:+.4f} "
            f"({one.champions.low:+.4f} to {one.champions.high:+.4f})"
        )
    holds = all(one.ahead < one.one_a_game for one in rows if one.days <= FRESH.days)
    print(f"Up to {FRESH.days} days the rule is ahead in every group: {'yes' if holds else 'NO'}")


def print_tables(title: str, walked: Walk) -> None:
    estimates = walked.estimates
    if not estimates:
        print(f"\n{title}: nobody with {MINIMUM_GAMES} games.")
        return
    numbers = sorted({one.game for one in estimates})
    by_game = [[one for one in estimates if one.game == number] for number in numbers]
    print(f"\n{title}")
    print(
        f"  {len({one.series_id for one in estimates})} series, {len(estimates):,} players before "
        f"a game. Averaged champions: {walked.averaged}. "
        f"Series with under {REFERENCE_GAMES} games to look at: {walked.short}."
    )
    print(f"  {'mean error':<18}" + "".join(f"   G{n}" for n in numbers) + "    all")
    for way in WAYS:
        errors = "".join(f"{error_of(some, way):5.2f}" for some in by_game)
        print(f"  {way:<18}{errors}  {error_of(estimates, way):5.3f}")
    print(f"  {'players':<18}" + "".join(f"{len(some):5}" for some in by_game))
    left = [sum(one.left for one in some) / len(some) for some in by_game]
    print(f"  {'really left':<18}" + "".join(f"{one:5.1f}" for one in left))
    for way, other in (
        ("ahead", "pool"),
        ("ahead", "one a game"),
        ("plan by role", "plan, empty / 10"),
        ("plan by role", "plan, literal"),
        ("plan by role", "plan, whole"),
    ):
        gain = gain_over(estimates, way, other)
        print(f"  {way} over {other}: {gain.value:+.3f} ({gain.low:+.3f} to {gain.high:+.3f})")
    each = by_champion(estimates)
    print(
        f"  each champion: squared error {each.error:.4f}, the average of the game "
        f"{each.average_error:.4f}, gain {each.gain.value:+.5f} "
        f"({each.gain.low:+.5f} to {each.gain.high:+.5f}), {each.champions:,} champions"
    )


if __name__ == "__main__":
    main()
