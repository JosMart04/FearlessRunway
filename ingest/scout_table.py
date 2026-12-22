"""Writes every pattern that was checked for some teams: `uv run python -m ingest.scout_table`.

For review only. It goes to derived/scout, which git ignores and the web app never copies.
"""

from collections import Counter
from math import floor
from pathlib import Path

import duckdb

from ingest.paths import DATABASE, SCOUT_TABLE
from ingest.reference import CLOUD9, LCS_2026, LYON, TEAM_LIQUID
from ingest.scout import (
    ROLE_BANS,
    Count,
    Finding,
    Pattern,
    evaluate,
    expected_by_chance,
    halfway,
    load_team_games,
    shown,
    tendencies,
)

TEAMS = {"LYON": LYON, "Team Liquid": TEAM_LIQUID, "Cloud9": CLOUD9}
WITHOUT_PROMOTION = f"{LCS_2026} AND event NOT LIKE '%Promotion%'"

OBJECTIVES = {"dragon": "dragon", "void_grub": "Void Grubs", "rift_herald": "Rift Herald"}

HEADER = (
    "| Pattern | Rate | Team | League | Points | 95% interval | First half (league) "
    "| Second half (league) | Change | Label | Conditions not met |\n"
    "|---|--:|--:|--:|--:|--:|--:|--:|---|---|---|"
)


def describe(pattern: Pattern, champions: dict[str, str]) -> str:
    kind, subject = pattern
    return {
        "side": f"Ends up on {subject} side",
        "order": f"Ends up picking {subject}",
        "first_pick": f"First pick of the team goes to {subject}",
        "last_pick": f"Last pick of the team goes to {subject}",
        "ban": f"Bans {champions.get(subject)}",
        "ban_role": f"{ROLE_BANS}+ bans on {subject} champions",
        "objective": f"Takes the first {OBJECTIVES.get(subject)}",
    }[kind]


def percent(rate: float) -> str:
    """Halves go up, as on the screen: Python alone would send 62.5 to 62."""
    return f"{floor(100 * rate + 0.5)}%"


def fraction(count: Count) -> str:
    return f"{count.times}/{count.games}"


def row(finding: Finding, champions: dict[str, str]) -> str:
    team, league = finding.team, finding.league
    halves = [
        f"{fraction(h.team)} {percent(h.team.rate)} ({percent(h.league.rate)})"
        for h in finding.halves
    ]
    cells = [
        describe(finding.pattern, champions),
        percent(team.rate) if team.games else "-",
        fraction(team),
        f"{percent(league.rate)} ({fraction(league)})",
        f"{100 * (team.rate - league.rate):+.0f}" if team.games else "-",
        f"{percent(finding.interval[0])} to {percent(finding.interval[1])}" if team.games else "-",
        *halves,
        finding.change or "-",
        (finding.strength or "none").capitalize(),
        "; ".join(finding.verdict.failed),
    ]
    return f"| {' | '.join(cells)} |"


def write_table(con: duckdb.DuckDBPyConnection, target: Path = SCOUT_TABLE) -> str:
    """Write the full table and return its summary."""
    champions = dict(con.execute("SELECT champion_id, name FROM champions").fetchall())
    everyone = load_team_games(con)
    regular = load_team_games(con, WITHOUT_PROMOTION)

    report, summary = ["# Patterns checked, LCS 2026"], []
    for name, team_id in TEAMS.items():
        findings = evaluate(everyone, team_id)
        own = [game for game in everyone if game.team_id == team_id]
        passed = tendencies(findings)
        strong, lean = shown(findings, "strong"), shown(findings, "lean")
        rejected = sorted(
            (finding for finding in findings if not finding.strength),
            key=lambda f: (f.league.rate - f.team.rate, f.pattern),
        )
        chance = expected_by_chance(findings)
        labels = Counter(finding.strength for finding in passed)
        first_reason = Counter(finding.verdict.failed[0] for finding in rejected)
        cut = halfway(sorted(own, key=lambda game: game.series_start))

        without = {finding.pattern: finding.strength for finding in evaluate(regular, team_id)}
        changes = [
            f"{describe(f.pattern, champions)}: {f.strength or 'none'} to "
            f"{without.get(f.pattern) or 'none'}"
            for f in findings
            if f.strength != without.get(f.pattern)
        ]
        facts = [
            f"{len(own)} games, {len({game.series_id for game in own})} series. "
            f"The first half ends with the series of {cut:%Y-%m-%d}.",
            f"{len(findings)} patterns checked: {labels['strong']} strong, {labels['lean']} lean, "
            f"{len(rejected)} rejected.",
            f"By chance alone, on average: {chance['strong']:.1f} strong and "
            f"{chance['lean']:.1f} lean.",
            "First condition not met: "
            + "; ".join(f"{reason}, {count}" for reason, count in first_reason.most_common())
            + ".",
            f"Without the promotion tournament: {'; '.join(changes) or 'the same labels'}.",
        ]
        parts = {
            "Strong, on the screen": strong,
            "Weaker signals, on the screen": lean,
            "Pass too, not on the screen": [f for f in passed if f not in strong + lean],
            "Rejected, from the largest difference to the smallest": rejected,
        }
        report += [f"## {name}", *(f"- {fact}" for fact in facts)]
        summary += [f"\n{name}", *(f"  {fact}" for fact in facts)]
        for title, group in parts.items():
            if group:
                rows = "\n".join(row(finding, champions) for finding in group)
                report.append(f"### {title}\n\n{HEADER}\n{rows}")
        summary += [f"  {row(finding, champions)}" for finding in passed]

    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text("\n\n".join(report).replace("\n\n- ", "\n- ") + "\n", encoding="utf-8")
    return "\n".join(summary)


def main() -> None:
    if not DATABASE.exists():
        raise SystemExit("No database yet. Run: uv run python -m ingest")
    with duckdb.connect(DATABASE, read_only=True) as con:
        print(write_table(con))
    print(f"\nFull table: {SCOUT_TABLE}")


if __name__ == "__main__":
    main()
