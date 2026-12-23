"""What a team repeats in its drafts and early objectives, compared with the rest of the league.

Every game gives each team a set of yes-or-no facts: played on blue, banned a champion, took the
first dragon. A pattern is one of those facts, and it is a tendency only if it passes the rule in
`judge`. The rule was fixed on December 22, 2026: docs/methodology.md tells why and what changed.
"""

from collections import Counter, defaultdict
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass
from datetime import datetime
from math import comb, sqrt
from typing import Literal, NamedTuple

import duckdb

from ingest.reference import LCS_2026
from ingest.roles import ROLES

MINIMUM_GAMES = 20
"""With fewer games, nothing is called a tendency."""
MINIMUM_TIMES = 10
"""A pattern seen fewer times than this is rare, however rare it is for the league."""
MINIMUM_POINTS = 8
"""Percentage points over the league."""
ROLE_SHARE = 0.6
"""A champion belongs to a role when at least this share of its picks were played there."""
ROLE_BANS = 2
"""Bans on champions of one role in one game that count as aiming at it."""
CHANGE_POINTS = 20
"""Percentage points between both halves of the season for the screen to say that it changed."""
CHANGE_GAMES = 10
"""Games that each half needs to be compared with the other."""
SHOWN = 5
SHOWN_PER_FAMILY = 2

EARLY_OBJECTIVES = ("dragon", "void_grub", "rift_herald")

Strength = Literal["strong", "lean"]
Change = Literal["up", "down"]


class Pattern(NamedTuple):
    kind: str
    subject: str
    """A side, a role, an objective or a champion ID."""


@dataclass(frozen=True)
class TeamGame:
    """One game seen by one of its teams."""

    game_id: str
    series_id: str
    series_start: datetime
    number: int
    team_id: str
    opponent_id: str
    won: bool
    facts: dict[Pattern, bool]
    """Patterns this game says something about. Without a fact, the game does not count."""


class Count(NamedTuple):
    times: int
    games: int

    @property
    def rate(self) -> float:
        return self.times / self.games if self.games else 0.0


@dataclass(frozen=True)
class Verdict:
    strength: Strength | None
    """What the size of the difference would allow, before looking at both halves."""
    failed: tuple[str, ...]
    """Conditions of the rule that are not met. Empty for a tendency."""


@dataclass(frozen=True)
class Half:
    team: Count
    league: Count

    @property
    def above(self) -> bool:
        return self.team.times * self.league.games > self.league.times * self.team.games


@dataclass(frozen=True)
class Finding:
    """A pattern of one team, whether it is a tendency or not."""

    pattern: Pattern
    team: Count
    league: Count
    interval: tuple[float, float]
    halves: tuple[Half, Half]
    verdict: Verdict
    games: tuple[TeamGame, ...]
    """The games behind the rate, oldest first: `team.games` of them."""

    @property
    def strength(self) -> Strength | None:
        return None if self.verdict.failed else self.verdict.strength

    @property
    def margin(self) -> float:
        """How far the whole interval stays above the league."""
        return self.interval[0] - self.league.rate

    @property
    def is_comparable(self) -> bool:
        """Whether one half can be put next to the other, and both next to the league."""
        return all(
            half.team.games >= CHANGE_GAMES and half.league.games > 0 for half in self.halves
        )

    @property
    def change(self) -> Change | None:
        """Whether the team did it clearly more, or less, in the second half of its season.

        It describes the rate of the team and has no part in the label.
        """
        first, second = (half.team for half in self.halves)
        if min(first.games, second.games) < CHANGE_GAMES:
            return None
        difference = second.times * first.games - first.times * second.games
        if 100 * abs(difference) < CHANGE_POINTS * first.games * second.games:
            return None
        return "up" if difference > 0 else "down"


def wilson(times: int, games: int) -> tuple[float, float]:
    """95% Wilson interval of a rate."""
    if games == 0:
        return 0.0, 1.0
    z = 1.959964
    rate = times / games
    scale = 1 + z * z / games
    center = (rate + z * z / (2 * games)) / scale
    reach = z * sqrt(rate * (1 - rate) / games + z * z / (4 * games * games)) / scale
    return max(0.0, center - reach), min(1.0, center + reach)


def judge(team: Count, league: Count) -> Verdict:
    """The rule without its last condition, the two halves, which `with_halves` adds.

    A strong tendency has its whole interval above the league. A lean one does not. Both need
    enough games, a clear difference and a pattern that did repeat.
    """
    if league.games == 0:
        return Verdict(None, ("no league games",))
    difference = team.times * league.games - league.times * team.games
    checks = {
        f"fewer than {MINIMUM_GAMES} games": team.games >= MINIMUM_GAMES,
        f"less than {MINIMUM_POINTS} points over the league": (
            100 * difference >= MINIMUM_POINTS * team.games * league.games and team.games > 0
        ),
        f"seen fewer than {MINIMUM_TIMES} times": team.times >= MINIMUM_TIMES,
    }
    failed = tuple(reason for reason, passed in checks.items() if not passed)
    strong = wilson(*team)[0] > league.rate
    return Verdict(None if failed else "strong" if strong else "lean", failed)


def with_halves(verdict: Verdict, halves: Sequence[Half]) -> Verdict:
    if all(half.above for half in halves):
        return verdict
    return Verdict(verdict.strength, (*verdict.failed, "not above the league in both halves"))


def evaluate(everyone: Sequence[TeamGame], team_id: str) -> list[Finding]:
    """Every pattern of a team, tendency or not.

    The league is every game this team did not play, so nobody is compared with themselves or with
    what their rivals did against them. That makes it 50% wherever one team's gain is the other's
    loss: sides, draft order and first objectives.
    """
    own = sorted(
        (game for game in everyone if game.team_id == team_id),
        key=lambda game: (game.series_start, game.series_id, game.number),
    )
    if not own:
        return []
    own_ids = {game.game_id for game in own}
    league = [game for game in everyone if game.game_id not in own_ids]
    cut = halfway(own)

    findings = []
    for pattern in sorted({pattern for game in everyone for pattern in game.facts}):
        games = [game for game in own if pattern in game.facts]
        others = [game for game in league if pattern in game.facts]
        first, second = (
            Half(
                count(pattern, (game for game in games if (game.series_start <= cut) is early)),
                count(pattern, (game for game in others if (game.series_start <= cut) is early)),
            )
            for early in (True, False)
        )
        total, base = count(pattern, games), count(pattern, others)
        findings.append(
            Finding(
                pattern=pattern,
                team=total,
                league=base,
                interval=wilson(*total),
                halves=(first, second),
                verdict=with_halves(judge(total, base), (first, second)),
                games=tuple(games),
            )
        )
    return findings


def count(pattern: Pattern, games: Iterable[TeamGame]) -> Count:
    facts = [game.facts[pattern] for game in games]
    return Count(sum(facts), len(facts))


def halfway(own: Sequence[TeamGame]) -> datetime:
    """Start of the series that completes half of the games. A series is never split."""
    for played, game in enumerate(own, start=1):
        if 2 * played >= len(own):
            return game.series_start
    raise ValueError("a team without games has no halves")


def tendencies(findings: Iterable[Finding]) -> list[Finding]:
    """Strong ones first, and inside each group the interval that stays furthest from the league."""
    passed = [finding for finding in findings if finding.strength]
    return sorted(passed, key=lambda f: (f.strength != "strong", -f.margin, f.pattern))


def family(pattern: Pattern) -> str:
    """Bans on a champion and on its role are often the same habit seen twice."""
    return "bans" if pattern.kind in ("ban", "ban_role") else pattern.kind


def shown(findings: Iterable[Finding], strength: Strength) -> list[Finding]:
    """What one list of the screen has room for: strong and lean ones never share it.

    At most two of the same family, not to say the same thing five times. Never filled up.
    """
    chosen: list[Finding] = []
    taken: Counter[str] = Counter()
    for finding in tendencies(findings):
        group = family(finding.pattern)
        if finding.strength == strength and len(chosen) < SHOWN and taken[group] < SHOWN_PER_FAMILY:
            chosen.append(finding)
            taken[group] += 1
    return chosen


def expected_by_chance(findings: Iterable[Finding]) -> dict[Strength, float]:
    """How many tendencies a team without habits would show on average, by strength.

    That team does in each half exactly what the league does. The average is exact, not simulated:
    it adds the chance of each pattern to pass. Averages add up even when patterns depend on each
    other, but games are taken as independent, which those of one series are not entirely.
    """
    expected: dict[Strength, float] = {"strong": 0.0, "lean": 0.0}
    for finding in findings:
        halves = finding.halves
        if any(half.league.games == 0 for half in halves):
            continue
        first, second = ([*_passing(half)] for half in halves)
        labels = [
            judge(Count(times, finding.team.games), finding.league).strength
            for times in range(finding.team.games + 1)
        ]
        for times, chance in first:
            for more, other in second:
                if strength := labels[times + more]:
                    expected[strength] += chance * other
    return expected


def comparable(findings: Iterable[Finding]) -> list[Finding]:
    """What `changes` and `changed_by_chance` look at, and the total that the screen gives them."""
    return [finding for finding in findings if finding.is_comparable]


def changes(findings: Iterable[Finding]) -> list[Finding]:
    """Patterns whose rate changed between both halves, whatever their label.

    First the ones that moved further from the league, which has a season of its own.
    """

    def moved(finding: Finding) -> float:
        first, second = finding.halves
        own = second.team.rate - first.team.rate
        return abs(own - (second.league.rate - first.league.rate))

    return sorted(
        (finding for finding in comparable(findings) if finding.change),
        key=lambda finding: (-moved(finding), finding.pattern),
    )


def changed_by_chance(findings: Iterable[Finding]) -> float:
    """How many patterns would seem to change for a team that follows the league in each half.

    An exact average, like `expected_by_chance`, with the size that `Finding.change` asks for.
    """
    total = 0.0
    for finding in comparable(findings):
        sizes = [half.team.games for half in finding.halves]
        before, after = (_binomial(half) for half in finding.halves)
        total += sum(
            chance * other
            for times, chance in enumerate(before)
            for more, other in enumerate(after)
            if 100 * abs(more * sizes[0] - times * sizes[1]) >= CHANGE_POINTS * sizes[0] * sizes[1]
        )
    return total


def _binomial(half: Half) -> list[float]:
    """How likely each number of times is in a half, with the rate of the league."""
    games, rate = half.team.games, half.league.rate
    return [
        comb(games, times) * rate**times * (1 - rate) ** (games - times)
        for times in range(games + 1)
    ]


def _passing(half: Half) -> Iterable[tuple[int, float]]:
    """Results of a half above the league, and how likely each is with the rate of the league."""
    games, rate = half.team.games, half.league.rate
    for times in range(games + 1):
        if Half(Count(times, games), half.league).above:
            yield times, comb(games, times) * rate**times * (1 - rate) ** (games - times)


def load_team_games(con: duckdb.DuckDBPyConnection, series: str = LCS_2026) -> list[TeamGame]:
    """Both teams of every game in `series`, a query that returns series IDs."""
    drafts: dict[str, list[tuple[str, str, str]]] = defaultdict(list)
    for game_id, *action in con.execute(
        f"""
        SELECT game_id, kind, team_id, champion_id
        FROM draft_actions JOIN main_games USING (series_id, session, game_id)
        WHERE series_id IN ({series})
        ORDER BY game_id, sequence
        """
    ).fetchall():
        drafts[game_id].append(tuple(action))

    played_by = {
        (game_id, champion_id): role
        for game_id, champion_id, role in con.execute(
            f"""
            SELECT game_id, champion_id, p.role
            FROM roster_entries JOIN main_games USING (series_id, session, game_id)
            JOIN players AS p USING (player_id)
            WHERE series_id IN ({series})
            """
        ).fetchall()
    }
    first_taken: dict[str, dict[str, str]] = defaultdict(dict)
    for game_id, objective, team_id in con.execute(
        "SELECT game_id, objective, team_id FROM first_objectives"
    ).fetchall():
        first_taken[game_id][objective] = team_id

    roles = champion_roles(con)
    banned = {champion for draft in drafts.values() for kind, _, champion in draft if kind == "ban"}

    result = []
    played: dict[str, set[str]] = defaultdict(set)
    for game_id, series_id, start, number, blue, red, winner, first_pick in con.execute(
        f"""
        SELECT game_id, series_id, min(started_at) OVER (PARTITION BY series_id), game_number,
            blue_team_id, red_team_id, winner_team_id, first_pick_team_id
        FROM main_games WHERE series_id IN ({series})
        ORDER BY series_id, game_number
        """
    ).fetchall():
        draft = drafts[game_id]
        for team_id, opponent_id in ((blue, red), (red, blue)):
            facts = {
                **_two_way("side", team_id == blue, "blue", "red"),
                **_two_way("order", team_id == first_pick, "first", "second"),
                **_pick_facts(draft, team_id, lambda c, game=game_id: played_by.get((game, c))),
                **_ban_facts(draft, team_id, banned - played[series_id], roles),
                **{
                    Pattern("objective", objective): taker == team_id
                    for objective, taker in first_taken[game_id].items()
                    if objective in EARLY_OBJECTIVES
                },
            }
            result.append(
                TeamGame(
                    game_id=game_id,
                    series_id=series_id,
                    series_start=start,
                    number=number,
                    team_id=team_id,
                    opponent_id=opponent_id,
                    won=winner == team_id,
                    facts=facts,
                )
            )
        played[series_id] |= {champion for kind, _, champion in draft if kind == "pick"}
    return result


def champion_roles(con: duckdb.DuckDBPyConnection, season: int = 2026) -> dict[str, str]:
    """The role each champion is played in. Champions shared by several roles are left out."""
    picks: dict[str, Counter[str]] = defaultdict(Counter)
    for champion_id, role, games in con.execute(
        """
        SELECT champion_id, p.role, count(*)
        FROM roster_entries JOIN main_games USING (series_id, session, game_id)
        JOIN series USING (series_id) JOIN players AS p USING (player_id)
        WHERE season = ? AND p.role IS NOT NULL
        GROUP BY ALL ORDER BY ALL
        """,
        [season],
    ).fetchall():
        picks[champion_id][role] = games
    roles = {}
    for champion_id, by_role in picks.items():
        role, games = by_role.most_common(1)[0]
        if games >= ROLE_SHARE * by_role.total():
            roles[champion_id] = role
    return roles


def _two_way(kind: str, first: bool, yes: str, no: str) -> dict[Pattern, bool]:
    return {Pattern(kind, yes): first, Pattern(kind, no): not first}


def _pick_facts(
    draft: list[tuple[str, str, str]], team_id: str, role_of: Callable[[str], str | None]
) -> dict[Pattern, bool]:
    """Role of the first and the last champion the team picked, by who ended up playing it."""
    picks = [champion for kind, team, champion in draft if kind == "pick" and team == team_id]
    if len(picks) != 5:
        return {}
    return {
        Pattern(kind, role): taken == role
        for kind, taken in (("first_pick", role_of(picks[0])), ("last_pick", role_of(picks[4])))
        if taken
        for role in ROLES
    }


def _ban_facts(
    draft: list[tuple[str, str, str]], team_id: str, open_champions: set[str], roles: dict[str, str]
) -> dict[Pattern, bool]:
    """Bans, counted only where the team could make them.

    A champion played earlier in the series is locked, and one that the other team banned is gone:
    those games say nothing about whether this team wanted to ban it.
    """
    bans = [champion for kind, team, champion in draft if kind == "ban" and team == team_id]
    if not bans:
        return {}
    by_rival = {champion for kind, team, champion in draft if kind == "ban" and team != team_id}
    aimed = Counter(roles.get(champion) for champion in bans)
    return {
        **{Pattern("ban", champion): champion in bans for champion in open_champions - by_rival},
        **{Pattern("ban_role", role): aimed[role] >= ROLE_BANS for role in ROLES},
    }
