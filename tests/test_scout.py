"""Tendencies of a team. Teams, champions and results are invented, except in the last tests."""

import random
from dataclasses import replace
from datetime import datetime, timedelta

import duckdb
import pytest

from ingest.database import SCHEMA, add_first_pick
from ingest.reference import CLOUD9, LCS_2026, LYON, TEAM_LIQUID
from ingest.roles import ROLES
from ingest.scout import (
    Count,
    Finding,
    Half,
    Pattern,
    TeamGame,
    changed_by_chance,
    changes,
    comparable,
    evaluate,
    expected_by_chance,
    halfway,
    judge,
    load_team_games,
    shown,
    wilson,
    with_halves,
)

START = datetime(2030, 1, 1)
DRAGON = Pattern("objective", "dragon")


@pytest.mark.parametrize(
    ("team", "league", "strength", "failed"),
    [
        (Count(42, 61), Count(151, 302), "strong", ()),
        (Count(38, 61), Count(151, 302), "lean", ()),
        # Exactly 8 points over the league is enough, and one game less is not.
        (Count(29, 50), Count(50, 100), "lean", ()),
        (Count(28, 50), Count(50, 100), None, ("less than 8 points over the league",)),
        (Count(19, 19), Count(50, 100), None, ("fewer than 20 games",)),
        (Count(9, 20), Count(0, 100), None, ("seen fewer than 10 times",)),
        (Count(10, 20), Count(0, 100), "strong", ()),
        # Rare for the league and rare for the team: its interval stays above zero all the same.
        (
            Count(1, 57),
            Count(0, 300),
            None,
            ("less than 8 points over the league", "seen fewer than 10 times"),
        ),
        (Count(20, 20), Count(0, 0), None, ("no league games",)),
    ],
)
def test_the_rule(team, league, strength, failed):
    verdict = judge(team, league)
    assert (verdict.strength, verdict.failed) == (strength, failed)


def test_wilson_matches_a_published_value():
    # 81 of 263, from Newcombe (1998), table I.
    assert wilson(81, 263) == pytest.approx((0.2553, 0.3662), abs=0.0001)


@pytest.mark.parametrize("second", [Count(5, 10), Count(4, 10), Count(0, 0)])
def test_both_halves_must_be_above_the_league(second):
    halves = [Half(Count(9, 10), Count(5, 10)), Half(second, Count(5, 10))]
    verdict = with_halves(judge(Count(30, 40), Count(50, 100)), halves)
    assert verdict.failed == ("not above the league in both halves",)


def played(series: int, number: int, team: str, rival: str, dragon: bool) -> list[TeamGame]:
    """One game, seen by both teams."""
    return [
        TeamGame(
            game_id=f"s{series}g{number}",
            series_id=f"s{series}",
            series_start=START + timedelta(days=series),
            number=number,
            team_id=one,
            opponent_id=other,
            won=took,
            facts={DRAGON: took},
        )
        for one, other, took in ((team, rival, dragon), (rival, team, not dragon))
    ]


def test_the_league_leaves_out_every_game_of_the_team():
    games = [
        *played(1, 1, "a", "b", True),
        *played(2, 1, "a", "c", True),
        *played(3, 1, "b", "c", True),
    ]
    [finding] = evaluate(games, "a")
    assert finding.team == Count(2, 2)
    assert finding.league == Count(1, 2)  # 50%, although the rivals of A always lost it
    assert evaluate(games, "nobody") == []


def test_the_halves_never_split_a_series():
    games = [
        side
        for series, length in ((1, 1), (2, 3), (3, 2))
        for number in range(1, length + 1)
        for side in played(series, number, "a", "b", True)
        if side.team_id == "a"
    ]
    # The third of six games falls inside the second series, which stays whole in the first half.
    assert halfway(games) == START + timedelta(days=2)
    [finding] = evaluate(games, "a")
    assert [half.team.games for half in finding.halves] == [4, 2]


def finding(kind: str, subject: str, times: int, games: int = 40) -> Finding:
    league = Count(20, 100)
    half = Half(Count(times // 2, games // 2), Count(10, 50))
    return Finding(
        pattern=Pattern(kind, subject),
        team=Count(times, games),
        league=league,
        interval=wilson(times, games),
        halves=(half, half),
        verdict=with_halves(judge(Count(times, games), league), (half, half)),
        games=(),
    )


def test_the_screen_never_repeats_itself_nor_fills_up():
    bans = [finding("ban", str(times), times) for times in (30, 28, 26)]
    aimed = finding("ban_role", "mid", 32)
    lean = finding("side", "blue", 12)
    rejected = finding("order", "first", 9)
    assert lean.strength == "lean"
    everything = [rejected, lean, *bans, aimed]
    assert [f.pattern.subject for f in shown(everything, "strong")] == ["mid", "30"]
    assert [f.pattern.subject for f in shown(everything, "lean")] == ["blue"]
    assert shown([rejected], "strong") == []


@pytest.mark.parametrize(
    ("first", "second", "change"),
    [
        (Count(5, 25), Count(10, 25), "up"),  # exactly 20 points
        (Count(5, 25), Count(9, 25), None),
        (Count(10, 16), Count(6, 24), "down"),
        (Count(0, 9), Count(20, 20), None),  # too few games in one half
    ],
)
def test_a_change_between_halves_has_a_fixed_size_and_no_part_in_the_label(first, second, change):
    halves = Half(first, Count(1, 50)), Half(second, Count(1, 50))
    changed = replace(finding("ban", "a", 20), halves=halves)
    assert changed.change == change
    assert changed.strength == finding("ban", "a", 20).strength


def test_the_average_by_chance_agrees_with_playing_it_out():
    halves = (Half(Count(0, 30), Count(40, 100)), Half(Count(0, 28), Count(60, 120)))
    league = Count(100, 220)
    one = Finding(Pattern("side", "blue"), Count(0, 58), league, (0, 1), halves, None, ())
    dice, seen, rounds = random.Random(7), {"strong": 0, "lean": 0}, 30_000
    for _ in range(rounds):
        drawn = [
            Half(
                Count(
                    sum(dice.random() < h.league.rate for _ in range(h.team.games)), h.team.games
                ),
                h.league,
            )
            for h in halves
        ]
        total = Count(sum(h.team.times for h in drawn), 58)
        verdict = with_halves(judge(total, league), drawn)
        if not verdict.failed:
            seen[verdict.strength] += 1
    expected = expected_by_chance([one])
    assert expected["strong"] == pytest.approx(seen["strong"] / rounds, abs=0.004)
    assert expected["lean"] == pytest.approx(seen["lean"] / rounds, abs=0.004)
    # Averages add up, one pattern after another.
    assert expected_by_chance([one, one])["strong"] == pytest.approx(2 * expected["strong"])


def test_changes_by_chance_agree_with_playing_them_out():
    """The team does in each half what the league does, and still seems to change now and then."""
    rng = random.Random(7)
    halves = (Half(Count(6, 14), Count(30, 100)), Half(Count(5, 12), Count(45, 100)))
    one = replace(finding("ban", "x", 11, 26), halves=halves)
    rounds, seen = 40_000, 0
    for _ in range(rounds):
        first, second = (
            sum(rng.random() < half.league.rate for _ in range(half.team.games)) / half.team.games
            for half in halves
        )
        seen += abs(second - first) >= 0.2 - 1e-9
    assert changed_by_chance([one]) == pytest.approx(seen / rounds, abs=0.01)
    assert changed_by_chance([one, one]) == pytest.approx(2 * changed_by_chance([one]))
    # A half with few games never says that it changed, so luck cannot either.
    short = replace(one, halves=(halves[0], Half(Count(4, 9), Count(45, 100))))
    assert changed_by_chance([short]) == 0


def test_what_changed_luck_and_the_total_count_the_same_patterns():
    """Ten games of the team in each half, and something of the league to compare both with."""
    moved = Half(Count(0, 20), Count(30, 100)), Half(Count(10, 20), Count(45, 100))
    whole = replace(finding("ban", "a", 10, 40), halves=moved)
    without_league = [
        replace(whole, halves=(moved[0], Half(Count(10, 20), Count(0, 0)))),
        replace(whole, halves=(Half(Count(0, 20), Count(0, 0)), moved[1])),
    ]
    short = replace(whole, halves=(moved[0], Half(Count(9, 9), Count(45, 100))))
    findings = [whole, *without_league, short]
    assert comparable(findings) == [whole]
    assert changes(findings) == [whole]
    assert changed_by_chance(findings) == changed_by_chance([whole]) > 0


@pytest.fixture
def con():
    """One series of two games between Reds and Blues. Each player has their role as an ID."""
    drafts = {
        1: (
            ["ban1", "ban2", "ban3", "top-x", "top-y"],
            ["ban6", "ban7", "ban8", "ban9", "ban10"],
            ["a-mid", "a-top", "a-jungle", "a-bot", "a-support"],
            ["b-top", "b-jungle", "b-mid", "b-support", "b-bot"],
        ),
        2: (
            ["ban6", "ban2", "ban3", "ban4", "top-x"],
            ["ban1", "ban7", "ban8", "ban9", "ban10"],
            ["c-bot", "c-top", "c-jungle", "c-mid", "c-support"],
            ["d-top", "d-jungle", "d-mid", "d-support", "d-bot"],
        ),
    }
    with duckdb.connect() as con:
        con.execute(SCHEMA.read_text(encoding="utf-8"))
        con.execute("INSERT INTO series VALUES ('s','LCS',2026,'LCS - Cup','Final',NULL)")
        for team in ("blues", "reds"):
            for role in ROLES:
                con.execute("INSERT INTO players VALUES (?, ?, ?)", [f"{team}-{role}", role, role])
        for number, (own_bans, rival_bans, own_picks, rival_picks) in drafts.items():
            game = f"g{number}"
            con.execute(
                "INSERT INTO games VALUES "
                "('s', 1, ?, ?, NULL, ?, true, true, 'blues', 'reds', 'blues', NULL)",
                [game, number, START + timedelta(hours=number)],
            )
            order = [
                *(("ban", "blues", c) for c in own_bans),
                *(("ban", "reds", c) for c in rival_bans),
                *(("pick", "reds", c) for c in rival_picks),
                *(("pick", "blues", c) for c in own_picks),
            ]
            for sequence, (kind, team, champion) in enumerate(order, start=1):
                con.execute(
                    "INSERT INTO draft_actions VALUES ('s', 1, ?, ?, ?, ?, ?)",
                    [game, sequence, kind, team, champion],
                )
                if kind == "pick":
                    con.execute(
                        "INSERT INTO roster_entries VALUES "
                        "('s', 1, ?, ?, ?, NULL, ?, 0, 0, NULL, NULL, NULL)",
                        [game, f"{team}-{champion.split('-')[1]}", team, champion],
                    )
        # Both bans of one role: nobody plays these champions here, so another season tells.
        con.execute("INSERT INTO series VALUES ('old','LEC',2026,'LEC - Cup','Final',NULL)")
        con.execute(
            "INSERT INTO games VALUES ('old', 1, 'g0', 1, NULL, ?, true, true, 'x', 'y', 'x', 'x')",
            [START - timedelta(days=9)],
        )
        for champion in ("top-x", "top-y"):
            con.execute(
                "INSERT INTO roster_entries VALUES "
                "('old', 1, 'g0', ?, 'x', NULL, ?, 0, 0, NULL, NULL, NULL)",
                ["blues-top" if champion == "top-x" else "reds-top", champion],
            )
        con.execute(
            "INSERT INTO objectives VALUES "
            "('s', 1, 'g1', 400, 'dragon', 'p', 'reds'),"
            "('s', 1, 'g1', 700, 'dragon', 'p', 'blues'),"
            "('s', 1, 'g1', 1500, 'baron', 'p', 'blues')"
        )
        add_first_pick(con)
        yield con


def facts(con, team, number):
    [game] = [g for g in load_team_games(con) if (g.team_id, g.number) == (team, number)]
    return game.facts


def test_sides_order_and_roles_of_the_first_and_last_pick(con):
    blues = facts(con, "blues", 1)
    assert (blues[Pattern("side", "blue")], blues[Pattern("side", "red")]) == (True, False)
    assert (blues[Pattern("order", "first")], blues[Pattern("order", "second")]) == (False, True)
    assert [r for r in ROLES if blues[Pattern("first_pick", r)]] == ["mid"]
    assert [r for r in ROLES if blues[Pattern("last_pick", r)]] == ["support"]


def test_a_ban_counts_only_where_the_team_could_make_it(con):
    first, second = facts(con, "blues", 1), facts(con, "blues", 2)
    assert first[Pattern("ban", "ban1")] is True
    assert first[Pattern("ban", "ban4")] is False  # it was free, and they left it
    assert Pattern("ban", "ban7") not in first  # the other team banned it
    assert Pattern("ban", "ban1") not in second
    assert second[Pattern("ban", "ban6")] is True
    # Champions nobody ever banned are not patterns.
    assert Pattern("ban", "a-mid") not in second


def test_a_champion_played_earlier_cannot_be_banned(con):
    con.execute(
        "UPDATE draft_actions SET champion_id = 'ban4' "
        "WHERE game_id = 'g1' AND champion_id = 'a-top'"
    )
    assert Pattern("ban", "ban4") in facts(con, "reds", 1)
    assert Pattern("ban", "ban4") not in facts(con, "reds", 2)


def test_two_bans_on_champions_of_a_role_aim_at_it(con):
    assert facts(con, "blues", 1)[Pattern("ban_role", "top")] is True
    assert facts(con, "blues", 2)[Pattern("ban_role", "top")] is False
    assert facts(con, "reds", 1)[Pattern("ban_role", "top")] is False


def test_only_the_first_early_objective_counts(con):
    assert facts(con, "reds", 1)[DRAGON] is True
    assert facts(con, "blues", 1)[DRAGON] is False
    assert DRAGON not in facts(con, "blues", 2)  # nobody took one
    assert Pattern("objective", "baron") not in facts(con, "blues", 1)


def test_an_incomplete_draft_says_nothing_about_picks(con):
    con.execute("DELETE FROM draft_actions WHERE game_id = 'g1' AND champion_id = 'a-support'")
    blues = facts(con, "blues", 1)
    assert not any(pattern.kind in ("first_pick", "last_pick") for pattern in blues)


# The same counts again in SQL, without the code above. Earlier picks come from the players of
# each game here, and from the draft there.
SECOND_COUNT = f"""
WITH g AS (
    SELECT * FROM main_games WHERE series_id IN ({LCS_2026}) AND (WHERE_GAMES)
), t AS (
    SELECT game_id, series_id, game_number, unnest([blue_team_id, red_team_id]) AS team_id,
        blue_team_id, first_pick_team_id FROM g
), d AS (
    SELECT game_id, kind, team_id, champion_id, sequence
    FROM draft_actions JOIN g USING (series_id, session, game_id)
), locked AS (
    SELECT DISTINCT later.game_id, r.champion_id
    FROM g AS later JOIN g AS earlier
        ON later.series_id = earlier.series_id AND later.game_number > earlier.game_number
    JOIN roster_entries AS r ON r.game_id = earlier.game_id AND r.session = 1
), bans AS (
    SELECT t.team_id, 'ban' AS kind, c.champion_id AS subject,
        count(own.champion_id) AS times, count(*) AS games
    FROM t CROSS JOIN (SELECT DISTINCT champion_id FROM d WHERE kind = 'ban') AS c
    LEFT JOIN d AS own ON own.game_id = t.game_id AND own.team_id = t.team_id
        AND own.kind = 'ban' AND own.champion_id = c.champion_id
    ANTI JOIN locked ON locked.game_id = t.game_id AND locked.champion_id = c.champion_id
    ANTI JOIN d AS rival ON rival.game_id = t.game_id AND rival.team_id <> t.team_id
        AND rival.kind = 'ban' AND rival.champion_id = c.champion_id
    GROUP BY ALL
), champion_role AS (
    SELECT champion_id, p.role
    FROM roster_entries JOIN main_games USING (series_id, session, game_id)
    JOIN series USING (series_id) JOIN players AS p USING (player_id)
    WHERE season = 2026 GROUP BY champion_id, p.role
    QUALIFY count(*) >= 0.6 * sum(count(*)) OVER (PARTITION BY champion_id)
), aimed AS (
    SELECT game_id, team_id, role FROM d JOIN champion_role USING (champion_id)
    WHERE kind = 'ban' GROUP BY ALL HAVING count(*) >= 2
), turns AS (
    SELECT d.team_id, d.game_id, p.role,
        row_number() OVER (PARTITION BY d.game_id, d.team_id ORDER BY sequence) AS turn
    FROM d JOIN roster_entries AS r
        ON r.game_id = d.game_id AND r.champion_id = d.champion_id AND r.session = 1
    JOIN players AS p USING (player_id)
    WHERE d.kind = 'pick'
), total AS (
    SELECT team_id, count(*) AS games FROM t GROUP BY team_id
)
SELECT * FROM bans
UNION ALL
SELECT team_id, 'ban_role', role, count(*), any_value(games)
FROM aimed JOIN total USING (team_id) GROUP BY ALL
UNION ALL
SELECT team_id, if(turn = 1, 'first_pick', 'last_pick'), role, count(*), any_value(games)
FROM turns JOIN total USING (team_id) WHERE turn IN (1, 5) GROUP BY ALL
UNION ALL
SELECT team_id, 'side', 'blue', count(*) FILTER (team_id = blue_team_id), count(*)
FROM t GROUP BY team_id
UNION ALL
SELECT team_id, 'side', 'red', count(*) FILTER (team_id <> blue_team_id), count(*)
FROM t GROUP BY team_id
UNION ALL
SELECT team_id, 'order', 'first', count(*) FILTER (team_id = first_pick_team_id), count(*)
FROM t GROUP BY team_id
UNION ALL
SELECT team_id, 'order', 'second', count(*) FILTER (team_id <> first_pick_team_id), count(*)
FROM t GROUP BY team_id
UNION ALL
SELECT t.team_id, 'objective', o.objective, count(*) FILTER (o.team_id = t.team_id), count(*)
FROM t JOIN first_objectives AS o USING (game_id)
WHERE o.objective <> 'baron' GROUP BY ALL
"""


@pytest.fixture(scope="module")
def real_games(database):
    return load_team_games(database)


@pytest.mark.real_data
@pytest.mark.parametrize("team", [LYON, TEAM_LIQUID, CLOUD9])
def test_every_count_matches_a_second_one_in_sql(database, real_games, team):
    """The rate of the team, the one of the league, and both again in each half."""
    findings = evaluate(real_games, team)
    # From a pattern that every game says something about: bans leave some games out.
    cut = halfway(next(f.games for f in findings if f.pattern.kind == "side"))
    starts = "SELECT series_id FROM main_games GROUP BY series_id HAVING min(started_at)"
    plays = f"'{team}' IN (blue_team_id, red_team_id)"
    early, late = f"series_id IN ({starts} <= '{cut}')", f"series_id IN ({starts} > '{cut}')"

    def second_count(games: str, own: bool) -> dict[tuple, Count]:
        """Without own games, the league is the sum of every other team."""
        rows = database.execute(SECOND_COUNT.replace("WHERE_GAMES", games)).fetchall()
        result = {}
        for team_id, kind, subject, times, total in rows:
            if (team_id == team) is own:
                before = result.get((kind, subject), Count(0, 0))
                result[kind, subject] = Count(before.times + times, before.games + total)
        return result

    parts = {
        "all": (lambda f: (f.team, f.league), "true"),
        "first half": (lambda f: (f.halves[0].team, f.halves[0].league), early),
        "second half": (lambda f: (f.halves[1].team, f.halves[1].league), late),
    }
    for part, (counts, when) in parts.items():
        own = second_count(f"{plays} AND {when}", True)
        league = second_count(f"NOT {plays} AND {when}", False)
        for finding in findings:
            ours, theirs = counts(finding)
            # What never happened has no row in SQL, or lacks the games of some team.
            assert ours.times == own.get(finding.pattern, Count(0, 0)).times, (part, finding)
            assert theirs.times == league.get(finding.pattern, Count(0, 0)).times, (part, finding)
            if ours.times:
                assert ours.games == own[finding.pattern].games, (part, finding)
            if theirs.times and finding.pattern.kind in ("ban", "side", "order", "objective"):
                assert theirs.games == league[finding.pattern].games, (part, finding)


@pytest.mark.real_data
def test_every_rate_can_be_counted_in_its_list_of_games(real_games):
    found = {
        (team, *finding.pattern): finding
        for team in (LYON, TEAM_LIQUID, CLOUD9)
        for finding in evaluate(real_games, team)
    }
    assert found[LYON, "side", "blue"].team == (42, 61)
    assert found[TEAM_LIQUID, "objective", "rift_herald"].team == (42, 56)
    for finding in found.values():
        assert len(finding.games) == finding.team.games
        assert sum(game.facts[finding.pattern] for game in finding.games) == finding.team.times
