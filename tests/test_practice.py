"""The measurement behind "What to practice", on an invented series that can be counted by hand.

The real one runs only once its rule is in the history of the repository.
"""

from datetime import date, timedelta

import pytest

from ingest.ghost import champions_of_the_game
from ingest.lookahead import GAP, Pick, Played, load_games, with_gone
from ingest.practice import (
    MINIMUM_PICKS,
    Held,
    count,
    difference,
    inside_bands,
    known_before,
    pairs_of,
    team_of_each,
)
from ingest.roles import ROLES
from tests.test_replay import con  # noqa: F401

DAY = date(2030, 6, 1)
TEAMS = ("home", "away")


def game(series, number, day, champions, season=2030, roles=None):
    """`champions` has the pick of each player, by "home-mid"."""
    picks = tuple(
        Pick(player, champion, (roles or {}).get(player, player.split("-")[1]))
        for player, champion in champions.items()
    )
    return Played(f"{series}-{number}", series, day, "LEAGUE", season, True, picks)


def everybody(champion_of):
    return {f"{team}-{role}": champion_of(team, role) for team in TEAMS for role in ROLES}


def before(days=30, games=16):
    """Each player has two comfort picks: one of their own, and one of the direct opponent too."""
    return [
        game(
            f"old-{days}-{n}",
            1,
            DAY - timedelta(days=days + n),
            everybody(lambda team, role, n=n: f"{role}-both" if n % 2 else f"{team}-{role}"),
        )
        for n in range(games)
    ]


def final(*picked):
    """The series of the day, with the picks that are said and others that nobody had."""
    return [
        game("final", n, DAY, everybody(lambda team, role, n=n: f"{team}-{role}-new-{n}") | said)
        for n, said in enumerate(picked, start=1)
    ]


def tables(series, number, known=None, **others):
    games = with_gone(sorted([*(known or before()), *series], key=lambda one: one.day))
    teams = {
        (one.series_id, pick.player): pick.player.split("-")[0]
        for one in games
        for pick in one.picks
    }
    return count(games, teams, 173, number, **others)


def taken(found):
    """Champions of the players that the other team had already picked, with who had them."""
    return {(one.player, one.shared) for one in found.held if one.taken}


def test_what_the_other_team_took_is_split_by_whether_the_direct_opponent_shares_it():
    series = final(
        # Away takes the pick that both mids share, and one that only the bot of Home has.
        {"away-mid": "mid-both", "away-top": "home-bot"},
        # Home takes one of its own: that is not the other team.
        {"home-jungle": "home-jungle"},
        {},
        # Too late: it is Game 4 itself.
        {"away-support": "support-both"},
    )
    found = tables(series, 4)["comfort picks"]
    assert (found.series, found.players, found.left_out, found.short) == (1, 10, 0, 0)
    # Ten players with one of each kind.
    assert [sum(one.shared is kind for one in found.held) for kind in (True, False)] == [10, 10]
    assert taken(found) == {("home-mid", True), ("home-bot", False)}
    # One in ten of each kind.
    assert difference(found.held).value == 0


def test_only_the_series_that_reached_the_game_count():
    assert tables(final({}, {}, {}), 4)["comfort picks"].held == []
    five = final({}, {}, {}, {"away-support": "support-both"}, {})
    assert taken(tables(five, 5)["comfort picks"]) == {("home-support", True)}
    assert taken(tables(five, 4)["comfort picks"]) == set()


def test_nothing_of_the_day_of_the_series_or_later_is_known():
    series = final({}, {}, {}, {})
    now = tables(series, 4)["comfort picks"]
    other = {"home-mid": "surprise", "away-mid": "surprise"}
    late = [
        game(f"late-{n}", 1, DAY + timedelta(days=n), everybody(lambda *_: "x") | other)
        for n in (0, 1, 2)
    ]
    assert tables(series, 4, [*before(), *late])["comfort picks"].held == now.held
    early = [game(f"eve-{n}", 1, DAY - timedelta(days=n), other) for n in (1, 2)]
    assert len(tables(series, 4, [*before(), *early])["comfort picks"].held) == len(now.held) + 2


def test_with_the_gap_the_pools_are_as_old_as_in_january():
    series = final({}, {}, {}, {})
    # Everything known is from the last two months: 100 days before, nobody has even a role.
    found = tables(series, 4, gap=timedelta(days=100))["comfort picks"]
    assert (found.held, found.left_out) == ([], 5)
    found = tables(series, 4, before(days=120), gap=timedelta(days=100))["comfort picks"]
    assert found.players == 10


def test_both_players_need_enough_games():
    known = [one for one in before()]
    known[0] = game("old-30-0", 1, known[0].day, {"home-mid": "home-mid"})
    known[1] = game("old-30-1", 1, known[1].day, {"home-mid": "mid-both"})
    found = tables(final({}, {}, {}, {}), 4, known)["comfort picks"]
    # Away's mid is left with 14 games, so Home's mid has nobody to be compared with either.
    assert found.players == 0 and found.short == 10
    found = tables(final({}, {}, {}, {}), 4, known, minimum=14)["comfort picks"]
    assert found.players == 10


def test_a_role_without_one_player_in_each_team_is_left_out():
    team = {f"{name}-{role}": name for name in TEAMS for role in ROLES}
    roles = {player: player.split("-")[1] for player in team} | {"home-bot": "mid"}
    one = game("a", 4, DAY, everybody(lambda name, role: f"{name}-{role}"))
    pairs, unclear = pairs_of(one, team, roles)
    # Home has two mids and no bot.
    assert unclear == 2
    assert {first for first, _ in pairs} == {
        player for player in team if player.split("-")[1] not in ("mid", "bot")
    }


def test_the_usual_role_comes_from_the_games_known_on_that_day():
    known = before()
    later = [
        game(f"later-{n}", 1, DAY + timedelta(days=n), {"home-mid": "x"}, roles={"home-mid": "top"})
        for n in range(1, 40)
    ]
    assert known_before([*known, *later], DAY, timedelta(0), 173).roles["home-mid"] == "mid"


def test_a_candidate_has_ten_picks_in_the_role_and_is_not_in_the_pool():
    # Eight picks by each mid of the one they share, and other mids with 9 and 10 picks of two more.
    others = [
        game(
            f"other-{champion}-{n}",
            1,
            DAY - timedelta(days=20),
            {f"third-{n}": champion},
            roles={f"third-{n}": "mid"},
        )
        for champion, times in (("nine", MINIMUM_PICKS - 1), ("ten", MINIMUM_PICKS))
        for n in range(times)
    ]
    known = known_before([*before(), *others], DAY, timedelta(0), 173)
    assert known.picks["mid"]["mid-both"] == 16
    assert known.candidates("home-mid") == {"ten"}
    assert known.candidates("third-0") == {"ten", "mid-both"}
    # As top, nobody picks it.
    assert known.candidates("home-top") == frozenset()


def held(series, shared, taken, times=1, band=0):
    return [Held(series, "a", shared, taken, band)] * times


def test_the_difference_inside_the_groups_of_popularity_takes_popularity_away():
    """Popular champions go in half of the cases and the others in none, shared or not."""
    rows = [
        *held("s", True, True, 4, band=2),
        *held("s", True, False, 4, band=2),
        *held("s", True, False, 2),
        *held("s", False, True, 1, band=2),
        *held("s", False, False, 1, band=2),
        *held("s", False, False, 8),
    ]
    assert difference(rows).value == pytest.approx(4 / 10 - 1 / 10)
    assert difference(rows, inside_bands).value == pytest.approx(0)


def test_the_interval_draws_whole_series_and_needs_twenty():
    rows = [
        row
        for n in range(19)
        for row in (*held(f"s{n}", True, n % 2 == 0, 2), *held(f"s{n}", False, False, 2))
    ]
    assert difference(rows).low is None
    enough = difference([*rows, *held("s19", True, False, 2), *held("s19", False, False, 2)])
    assert enough.value == pytest.approx(0.5)
    assert 0.2 < enough.low < 0.5 < enough.high < 0.8
    assert enough.is_above_zero
    assert difference(held("s", True, True)) is None


def test_the_team_of_each_player_comes_from_the_series(con):  # noqa: F811
    teams = team_of_each(con)
    assert teams["final", "home-mid"] == "home"
    assert teams["final", "away-mid"] == "away"


@pytest.fixture(scope="module")
def real(database):
    return load_games(database), team_of_each(database), champions_of_the_game(database)


@pytest.mark.real_data
@pytest.mark.parametrize(
    ("gap", "number", "comfort", "candidates"),
    [
        (0, 4, (1260, 5020, 227, 2105), (338, 1859, 359, 4522)),
        (0, 5, (609, 1928, 132, 799), (161, 705, 213, 1654)),
        (GAP.days, 4, (608, 2648, 184, 1238), (201, 1089, 324, 2874)),
        (GAP.days, 5, (303, 1018, 106, 502), (101, 437, 165, 1128)),
    ],
)
def test_the_published_counts_are_the_ones_of_the_data(real, gap, number, comfort, candidates):
    found = count(*real, number, timedelta(days=gap))
    assert tuple(
        tuple(
            sum(one.shared is kind and (one.taken or whole) for one in table.held)
            for kind in (True, False)
            for whole in (False, True)
        )
        for table in found.values()
    ) == (comfort, candidates)
