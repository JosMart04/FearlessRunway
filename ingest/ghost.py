"""Ghost Draft: five likely champions for the next pick of a team, and how often one is right.

THE RULE, written on December 22, 2026, before running this test. An earlier trial of the developer
had already measured something like it on the same season. It knew every ban of a game from its
start, so it was discarded. None of the numbers here comes from it: they were chosen on 2025 alone.

- The question. At each pick of a draft: is the champion that was picked in the list of five?
  The same list cut at three is the second measure. The five are different champions: one that fits
  two roles takes one place, and its score is the sum of both.
- A hit is the right champion, whatever role it ended up in. How often the role that the list says
  first is right too is reported apart.
- What it may know: games that started before the series, and the turns already made. A draft does
  not record who will play each champion, so the roles still to pick are inferred from the picks
  made. How often that is right is reported.
- What it leaves out: champions played earlier in the series, or already picked or banned.
- History: the comfort champions of each player, the lights of the runway. Each weighs its games in
  the last 365 days x 0.5 ^ (days since the last one / half-life).
- League: how often the role picked each champion in the last games of the data, in any league.
- Three ways to score a champion for a role: history alone, league alone, and the mix
  (history + weight x league share) / (sum of the history + weight).
- The numbers of each way are the ones with most hits among five in the series from July 23 to
  September 28, 2025. With a tie, the first of the grid. The best base, history or league, is
  also chosen there.
- The test runs once, on every complete draft of the LCS 2026. The intervals are 95%, from drawing
  whole series again 10,000 times, because the picks of a series depend on each other.
- The mix is used only if it has more hits among five than the best base and the whole interval of
  the difference is above zero. If not, the app uses the base. Nothing changes after the test.
- Also reported, whatever it says: the first split of 2026 alone. Its first games came after months
  without data, like the first games of 2027 will.

Added after the test, and it changed nothing: how often five champions drawn at random, among the
ones still there, would have had the right one.

`python -m ingest.ghost tune` chooses the numbers, and `python -m ingest.ghost test` runs the test.
"""

import argparse
import json
import random
from collections import Counter, defaultdict
from collections.abc import Iterable, Sequence
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from datetime import datetime
from itertools import permutations, product
from math import log

import duckdb

from ingest.comfort import COMFORT_GAMES, WINDOW
from ingest.paths import CHAMPIONS, DATABASE
from ingest.record import every_champion
from ingest.roles import ROLES, usual_role

SHOWN = 5
SHORT = 3
TUNING = (datetime(2025, 7, 23), datetime(2025, 9, 29))
"""From the first day to the one after the last."""
HALF_LIVES = (30, 60, 120, 240, None)
"""Days for a game to weigh half. None: it always weighs the same."""
LEAGUE_GAMES = (50, 100, 200, 400)
WEIGHTS = (2, 4, 8, 16, 32, 64)
ROLE_GAMES = 400
"""Games that tell in which roles a champion is played, to infer who a pick was for."""
DOUBT = 0.01
"""Keeps a role that nobody has seen for a champion possible, and unlikely."""
SAME = 9
"""Decimals to compare scores with: beyond them, a difference is rounding."""
SECOND_ROLE = 0.25
"""A second role is said when it gives at least this share of what the first one gives."""
DRAWS = 10_000
SEED = 20261222


@dataclass(frozen=True)
class Model:
    kind: str
    """'history', 'league' or 'mix'."""
    half_life: int | None = None
    games: int = 0
    weight: int = 0


@dataclass(frozen=True)
class Known:
    """What was known before a series: picks of each role in the last games, by number of games."""

    league: dict[int, dict[str, Counter[str]]]


@dataclass(frozen=True)
class Turn:
    """One pick of a real draft, as it could be seen just before it."""

    series_id: str
    event: str
    game_id: str
    turn: int
    champion: str
    role: str
    open: tuple[str, ...]
    """Roles still to pick, inferred from the picks made."""
    inferred: bool
    """Those are really the ones."""
    gone: frozenset[str]
    pools: dict[str, tuple[tuple[str, int, int], ...]]
    """Comfort champions of the player of each role: champion, games and days since the last."""


@dataclass(frozen=True)
class Candidate:
    champion: str
    score: float
    roles: tuple[str, ...]
    """The likeliest first. A second one only if it counts."""


def recency(days: int, half_life: int | None) -> float:
    return 1.0 if half_life is None else 0.5 ** (days / half_life)


def role_scores(
    pool: Iterable[tuple[str, int, int]], league: Counter[str], model: Model
) -> dict[str, float]:
    """How likely each champion is for one role, from 0 to 1."""
    history = {c: games * recency(days, model.half_life) for c, games, days in pool}
    total = sum(history.values())
    picks = league.total()
    if model.kind == "history":
        return {c: weight / total for c, weight in history.items()} if total else {}
    shares = {c: count / picks for c, count in league.items()} if picks else {}
    if model.kind == "league":
        return shares
    return {
        c: (history.get(c, 0) + model.weight * shares.get(c, 0)) / (total + model.weight)
        for c in history.keys() | shares.keys()
    }


def candidates(turn: Turn, known: Known, model: Model, shown: int = SHOWN) -> list[Candidate]:
    """The likeliest champions for a pick, each one once."""
    by_champion: dict[str, dict[str, float]] = defaultdict(dict)
    for role in turn.open:
        league = known.league[model.games][role] if model.games else Counter()
        for champion, score in role_scores(turn.pools[role], league, model).items():
            if champion not in turn.gone and score > 0:
                by_champion[champion][role] = score
    ranked = sorted(
        ((round(sum(roles.values()), SAME), champion) for champion, roles in by_champion.items()),
        key=lambda one: (-one[0], one[1]),
    )
    return [
        Candidate(champion, score, said_roles(by_champion[champion]))
        for score, champion in ranked[:shown]
    ]


def said_roles(scores: dict[str, float]) -> tuple[str, ...]:
    order = sorted(scores, key=lambda role: (-round(scores[role], SAME), ROLES.index(role)))
    main, *others = order
    return (main, *(r for r in others[:1] if scores[r] >= SECOND_ROLE * scores[main]))


def infer_roles(
    picks: Sequence[str], players: dict[str, Counter[str]], league: dict[str, Counter[str]]
) -> dict[str, str]:
    """Who each pick of a team is probably for: role, then champion.

    A champion points to the roles where the league plays it, and to those of the five players who
    have played it. The best way to hand out all the picks wins; ties go in the order of the roles.
    """

    def shares(counts: dict[str, Counter[str]], champion: str) -> dict[str, float]:
        total = sum(counts[role][champion] for role in ROLES)
        return {role: counts[role][champion] / total if total else 0.0 for role in ROLES}

    fits = [
        {
            role: log(DOUBT + there + here)
            for role, there, here in zip(
                ROLES,
                shares(league, champion).values(),
                shares(players, champion).values(),
                strict=True,
            )
        }
        for champion in picks
    ]
    best = max(
        permutations(ROLES, len(picks)),
        key=lambda roles: round(sum(fit[r] for fit, r in zip(fits, roles, strict=True)), SAME),
    )
    return dict(zip(best, picks, strict=True))


def load_turns(
    con: duckdb.DuckDBPyConnection, where: str, params: dict | None = None
) -> tuple[list[Turn], dict[str, Known]]:
    """Every pick of the complete drafts of some series, and what was known before each series."""
    games = con.execute(
        """
        SELECT game_id, series_id, started_at, game_number,
            coalesce(scheduled_start, started_at)::DATE AS day, event
        FROM main_games JOIN series USING (series_id)
        WHERE started_at IS NOT NULL ORDER BY started_at, game_id
        """
    ).fetchall()
    place = {game_id: index for index, (game_id, *_) in enumerate(games)}
    lineups: dict[str, list[tuple]] = defaultdict(list)
    appearances: dict[str, list[tuple]] = defaultdict(list)
    for game_id, *row in con.execute(
        """
        SELECT game_id, player_id, team_id, champion_id, game_role FROM roster_entries
        JOIN main_games USING (series_id, session, game_id) ORDER BY game_id, player_id
        """
    ).fetchall():
        if game_id in place:
            lineups[game_id].append(tuple(row))
            appearances[row[0]].append((place[game_id], row[2], row[3]))
    drafts: dict[str, list[tuple]] = defaultdict(list)
    for game_id, *action in con.execute(
        """
        SELECT game_id, kind, team_id, champion_id FROM draft_actions
        JOIN main_games USING (series_id, session, game_id) ORDER BY game_id, sequence
        """
    ).fetchall():
        drafts[game_id].append(tuple(action))

    chosen = defaultdict(list)
    wanted = {
        row[0]
        for row in con.execute(
            f"SELECT series_id FROM main_games JOIN series USING (series_id) WHERE {where}",
            params or {},
        ).fetchall()
    }
    for game in games:
        if game[1] in wanted:
            chosen[game[1]].append(game)

    turns, known = [], {}
    for series_id, own in chosen.items():
        start, day, event = own[0][2], own[0][4], own[0][5]
        before = [g for g in games if g[2] < start and g[1] != series_id]
        league = {n: _league(before[-n:], lineups) for n in {*LEAGUE_GAMES, ROLE_GAMES}}
        known[series_id] = Known(league)
        played: set[str] = set()
        for game_id, *_ in own:
            five = _teams(lineups[game_id])
            if five and len(drafts[game_id]) == 20:
                turns += _turns_of(
                    (series_id, event, game_id),
                    drafts[game_id],
                    five,
                    {
                        team: {
                            role: _record(appearances[player], games, series_id, start, day, role)
                            for role, (player, _) in seats.items()
                        }
                        for team, seats in five.items()
                    },
                    league[ROLE_GAMES],
                    played,
                )
            played |= {champion for _, _, champion, _ in lineups[game_id]}
    return turns, known


def _league(games: Iterable[tuple], lineups: dict[str, list[tuple]]) -> dict[str, Counter[str]]:
    picks: dict[str, Counter[str]] = {role: Counter() for role in ROLES}
    for game_id, *_ in games:
        for _, _, champion, role in lineups[game_id]:
            if role:
                picks[role][champion] += 1
    return picks


def _teams(lineup: list[tuple]) -> dict[str, dict[str, tuple[str, str]]] | None:
    """Player and champion of each role of both teams. None if a role is not clear."""
    teams: dict[str, dict[str, tuple[str, str]]] = defaultdict(dict)
    for player, team, champion, role in lineup:
        teams[team][role] = (player, champion)
    whole = len(teams) == 2 and all(set(seats) == set(ROLES) for seats in teams.values())
    return dict(teams) if whole else None


def _record(appearances, games, series_id, start, day, role) -> tuple[Counter[str], tuple]:
    """Games of the year on each champion, and the lights that they give in this role."""
    year: Counter[str] = Counter()
    last: dict[str, int] = {}
    roles = []
    for index, champion, played_role in appearances:
        _, other, started, _, played_on, _ = games[index]
        if started >= start or other == series_id:
            continue
        if played_role:
            roles.append(played_role)
        if started >= start - WINDOW:
            year[champion] += 1
            last[champion] = min(last.get(champion, 10_000), (day - played_on).days)
    # What somebody plays in another role says nothing of this one: the runway starts empty.
    lights = (
        tuple((c, n, max(0, last[c])) for c, n in sorted(year.items()) if n >= COMFORT_GAMES)
        if usual_role(roles) == role
        else ()
    )
    return year, lights


def _turns_of(where, draft, five, records, league, played) -> list[Turn]:
    turns = []
    gone = set(played)
    made: dict[str, list[str]] = {team: [] for team in five}
    for number, (kind, team, champion) in enumerate(draft, start=1):
        if kind == "pick":
            seats = five[team]
            role = next((r for r, (_, picked) in seats.items() if picked == champion), None)
            years = {r: records[team][r][0] for r in ROLES}
            taken = infer_roles(made[team], years, league)
            left = tuple(r for r in ROLES if r not in taken)
            really = {r for r in ROLES if seats[r][1] not in made[team]}
            if role is not None:
                pools = {r: records[team][r][1] for r in ROLES}
                turns.append(
                    Turn(
                        *where,
                        number,
                        champion,
                        role,
                        left,
                        set(left) == really,
                        frozenset(gone),
                        pools,
                    )
                )
            made[team].append(champion)
        gone.add(champion)
    return turns


@dataclass(frozen=True)
class Outcome:
    """Of one pick: whether it was in the list, and whether its first role was right too."""

    series_id: str
    event: str
    five: bool
    three: bool
    role: bool


def outcomes(turns: Iterable[Turn], known: dict[str, Known], model: Model) -> list[Outcome]:
    rows = []
    for turn in turns:
        listed = candidates(turn, known[turn.series_id], model)
        place = next((i for i, one in enumerate(listed) if one.champion == turn.champion), None)
        rows.append(
            Outcome(
                turn.series_id,
                turn.event,
                place is not None,
                place is not None and place < SHORT,
                place is not None and listed[place].roles[0] == turn.role,
            )
        )
    return rows


def interval(rows: Sequence[tuple[str, int]]) -> tuple[float, float]:
    """95% interval of an average, drawing whole series again. Same seed, same answer."""
    by_series: dict[str, list[int]] = defaultdict(list)
    for series_id, value in rows:
        by_series[series_id].append(value)
    sums = [(sum(values), len(values)) for _, values in sorted(by_series.items())]
    draw = random.Random(SEED)
    means = []
    for _ in range(DRAWS):
        sample = draw.choices(sums, k=len(sums))
        means.append(sum(s for s, _ in sample) / sum(n for _, n in sample))
    means.sort()
    return means[int(0.025 * DRAWS)], means[int(0.975 * DRAWS) - 1]


def grid() -> list[Model]:
    return [
        *(Model("history", half_life=h) for h in HALF_LIVES),
        *(Model("league", games=n) for n in LEAGUE_GAMES),
        *(Model("mix", h, n, w) for h, n, w in product(HALF_LIVES, LEAGUE_GAMES, WEIGHTS)),
    ]


_shared: tuple = ()


def _share(*data) -> None:
    global _shared
    _shared = data


def _hits(model: Model) -> int:
    return sum(row.five for row in outcomes(*_shared, model))


def tune(con: duckdb.DuckDBPyConnection) -> tuple[int, list[tuple[Model, int]]]:
    """Hits among five of every model of the grid, in the months before the test."""
    turns, known = load_turns(
        con,
        "series_id IN (SELECT series_id FROM main_games GROUP BY ALL "
        "HAVING min(started_at) >= $first AND min(started_at) < $last)",
        {"first": TUNING[0], "last": TUNING[1]},
    )
    with ProcessPoolExecutor(8, initializer=_share, initargs=(turns, known)) as pool:
        return len(turns), list(zip(grid(), pool.map(_hits, grid()), strict=True))


def best(results: list[tuple[Model, int]], kind: str) -> tuple[Model, int]:
    return max((one for one in results if one[0].kind == kind), key=lambda one: one[1])


CHOSEN = {
    "history": Model("history", half_life=30),
    "league": Model("league", games=100),
    "mix": Model("mix", half_life=30, games=100, weight=64),
}
"""The numbers of each way, from the tuning months: 1,560, 1,990 and 2,008 hits in 4,430 picks."""
BASE = "league"
"""The base with more hits in the tuning months."""


@dataclass(frozen=True)
class Rate:
    hits: int
    turns: int
    low: float
    high: float


def _rate(rows: Sequence[Outcome], measure: str) -> Rate:
    values = [(row.series_id, int(getattr(row, measure))) for row in rows]
    return Rate(sum(value for _, value in values), len(values), *interval(values))


@dataclass(frozen=True)
class Report:
    turns: int
    series: int
    inferred: int
    """Turns where the roles still to pick were the real ones."""
    five: dict[str, Rate]
    three: dict[str, Rate]
    role: dict[str, Rate]
    opening: dict[str, Rate]
    """Among five, in the first split of the season alone."""
    gain: tuple[float, float, float]
    """Mix minus the best base, among five: the difference and its interval."""
    chance: float
    """Share of hits of five champions drawn at random. Counted after the test."""

    @property
    def used(self) -> str:
        return "mix" if self.gain[1] > 0 else BASE


def test(con: duckdb.DuckDBPyConnection) -> Report | None:
    """The one run on the LCS 2026. None without a draft of that season."""
    turns, known = load_turns(con, "league = 'LCS' AND season = 2026")
    if not turns:
        return None
    rows = {kind: outcomes(turns, known, model) for kind, model in CHOSEN.items()}
    pairs = zip(rows["mix"], rows[BASE], strict=True)
    gains = [(mix.series_id, mix.five - base.five) for mix, base in pairs]
    opening = {
        kind: [row for row in found if "Split 1" in row.event] for kind, found in rows.items()
    }
    return Report(
        turns=len(turns),
        series=len({turn.series_id for turn in turns}),
        inferred=sum(turn.inferred for turn in turns),
        five={kind: _rate(found, "five") for kind, found in rows.items()},
        three={kind: _rate(found, "three") for kind, found in rows.items()},
        role={kind: _rate(found, "role") for kind, found in rows.items()},
        opening={kind: _rate(found, "five") for kind, found in opening.items()},
        gain=(sum(value for _, value in gains) / len(gains), *interval(gains)),
        chance=chance_of(turns, champions_of_the_game(con)),
    )


def champions_of_the_game(con: duckdb.DuckDBPyConnection) -> int:
    """All of them, also the ones without a single game in the data."""
    names = json.loads(CHAMPIONS.read_text(encoding="utf-8"))["names"]
    return len(
        every_champion(con.execute("SELECT champion_id, name FROM champions").fetchall(), names)
    )


def chance_of(turns: Sequence[Turn], champions: int) -> float:
    """What five champions drawn at random among the ones still there would get right."""
    return sum(SHOWN / (champions - len(turn.gone)) for turn in turns) / len(turns)


def build_ghost(con: duckdb.DuckDBPyConnection, date: datetime) -> dict:
    """What the app needs for the list on `date`, and how the same list did on the LCS 2026.

    By the rule the list uses the league alone, so it is the same against any opponent. The games of
    the players travel only to be shown next to each champion: they have no part in the order.
    """
    before = [
        game
        for game in con.execute(
            """
            SELECT game_id, coalesce(scheduled_start, started_at)::DATE, league || ' ' || season
            FROM main_games JOIN series USING (series_id)
            WHERE started_at < ? ORDER BY started_at, game_id
            """,
            [date],
        ).fetchall()
    ][-CHOSEN[BASE].games :]
    lineups = defaultdict(list)
    for game_id, *row in con.execute(
        """
        SELECT game_id, player_id, team_id, champion_id, game_role FROM roster_entries
        JOIN main_games USING (series_id, session, game_id)
        """
    ).fetchall():
        lineups[game_id].append(tuple(row))
    picks = _league(before, lineups)
    return {
        "schema": 1,
        "games": len(before),
        "days": [f"{day:%Y-%m-%d}" for day in (before[0][1], before[-1][1])] if before else [],
        "leagues": sorted({league for *_, league in before}),
        "roles": {
            role: {
                "picks": counts.total(),
                "champions": sorted(counts.items(), key=lambda one: (-one[1], one[0])),
            }
            for role, counts in picks.items()
        },
        "once": _played_once(con, date),
        "measured": _measured(con),
    }


def _played_once(con: duckdb.DuckDBPyConnection, date: datetime) -> dict[str, list[str]]:
    """Champions that each projected starter used in a single game of the year: not a comfort pick,
    and not "no games" either."""
    once = defaultdict(list)
    for player, champion in con.execute(
        """
        SELECT player_id, champion_id FROM roster_entries
        JOIN main_games USING (series_id, session, game_id)
        WHERE started_at >= $first AND started_at < $date
        AND player_id IN (SELECT player_id FROM lineups_2027 WHERE NOT manual_pool)
        GROUP BY ALL HAVING count(*) < $comfort ORDER BY ALL
        """,
        {"first": date - WINDOW, "date": date, "comfort": COMFORT_GAMES},
    ).fetchall():
        once[player].append(champion)
    return dict(once)


def _measured(con: duckdb.DuckDBPyConnection) -> dict | None:
    """The result of the test, in whole percentages. None where there is nothing to test on."""
    report = test(con)
    if report is None:
        return None

    def rate(one: Rate) -> dict:
        low, high = round(100 * one.low), round(100 * one.high)
        return {"hits": one.hits, "picks": one.turns, "low": low, "high": high}

    return {
        "season": "LCS 2026",
        "series": report.series,
        "five": rate(report.five[BASE]),
        "three": rate(report.three[BASE]),
        "role": report.role[BASE].hits,
        "opening": rate(report.opening[BASE]),
        "chance": round(1000 * report.chance),
    }


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m ingest.ghost")
    parser.add_argument("step", choices=("tune", "test"))
    step = parser.parse_args().step
    if not DATABASE.exists():
        raise SystemExit("No database yet. Run: uv run python -m ingest")
    with duckdb.connect(DATABASE, read_only=True) as con:
        if step == "tune":
            turns, results = tune(con)
            print(f"{turns:,} picks from {TUNING[0]:%Y-%m-%d} on, before the test")
            for kind in ("history", "league", "mix"):
                model, hits = best(results, kind)
                print(f"  {kind:<8}{hits:>6} hits, {100 * hits / turns:.1f}%  {model}")
            return
        report = test(con)
    if report is None:
        raise SystemExit("There is no complete draft of the LCS 2026 to test on.")
    print(f"{report.turns:,} picks in {report.series} series of the LCS 2026")
    print(f"Roles still to pick, inferred right: {report.inferred} of {report.turns}")
    for title in ("five", "three", "role", "opening"):
        print(title)
        for kind, rate in getattr(report, title).items():
            print(
                f"  {kind:<8}{rate.hits:>5} of {rate.turns}, {100 * rate.hits / rate.turns:.1f}% "
                f"({100 * rate.low:.1f} to {100 * rate.high:.1f})"
            )
    gain, low, high = (100 * value for value in report.gain)
    print(f"five at random: {100 * report.chance:.2f}%")
    print(f"mix minus {BASE}: {gain:+.1f} points ({low:+.1f} to {high:+.1f}). Used: {report.used}")


if __name__ == "__main__":
    main()
