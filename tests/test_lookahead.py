"""The rule of Look ahead on invented games. The real test runs once the rule is written."""

from collections import Counter
from datetime import date, timedelta

import pytest

from ingest.lookahead import (
    GAP,
    Pick,
    Played,
    Spending,
    Spent,
    by_champion,
    error_of,
    gain_over,
    load_games,
    rounded,
    spending_of,
    usually_gone_by,
    walk,
    with_gone,
)
from tests.test_replay import START, con  # noqa: F401

DAY = date(2030, 6, 1)


def game(series, number, *champions, day=DAY, valid=True, roles=None):
    """Each champion is the pick of a player of its own, as mid unless told otherwise."""
    picks = tuple(
        Pick(f"player-{index}", champion, (roles or {}).get(champion, "mid"))
        for index, champion in enumerate(champions)
    )
    return Played(f"{series}-{number}", series, day, "LEAGUE", 2030, valid, picks)


def test_spending_counts_the_games_where_a_champion_was_still_open():
    games = with_gone(
        [
            game("a", 1, "Azir", "Vi"),
            game("a", 2, "Ahri"),
            game("a", 3, "Jinx"),
            game("b", 1, "Ahri"),
        ]
    )
    found = spending_of(games, champions=10)
    # Azir went in the first game of a series of three: it was not there for the other two.
    assert (found.of("Azir").picks, found.of("Azir").open) == (1, 2)
    assert (found.of("Ahri").picks, found.of("Ahri").open) == (2, 3)
    assert (found.of("Nobody").picks, found.of("Nobody").open) == (0, 4)
    # 5 picks. Of 40 places, 2 + 3 were gone before Games 2 and 3.
    assert found.average == pytest.approx(5 / 35)


def test_the_reference_is_the_last_hundred_valid_games():
    old = [game(f"old-{n}", 1, "Azir") for n in range(5)]
    new = [game(f"new-{n}", 1, "Ahri") for n in range(100)]
    broken = [game("broken", 1, "Vi", valid=False)]
    found = spending_of(with_gone([*old, *new, *broken]), champions=10)
    assert found.games == 100
    assert found.champions.keys() == {"Ahri"}


def test_what_an_invalid_or_older_game_took_is_gone_all_the_same():
    games = with_gone([game("a", 1, "Azir", valid=False), game("a", 2, "Ahri")])
    found = spending_of(games, champions=10)
    assert (found.games, found.of("Azir").open) == (1, 0)


def reference(rates, roles=None, average=0.1):
    """Champions picked some times in 100 open games."""
    return Spending(
        100,
        {c: Spent(n, 100, Counter((roles or {}).get(c, {"mid": n}))) for c, n in rates.items()},
        average,
    )


def test_each_game_without_a_plan_multiplies_by_what_was_not_spent():
    found = reference({"Azir": 40})
    assert found.still_open("Azir", "mid", []) == 1
    assert found.still_open("Azir", "mid", [(), ()]) == pytest.approx(0.36)
    assert found.still_open("Nobody", "mid", [(), ()]) == 1


def test_with_few_open_games_the_average_speaks():
    spent = {"Azir": Spent(19, 19, Counter(mid=19)), "Vi": Spent(5, 20, Counter())}
    few = Spending(100, spent, 0.1)
    assert few.rate("Azir") == 0.1
    assert few.rate("Vi") == 0.25


def test_a_planned_slot_takes_half_of_the_share_of_its_role():
    found = reference({"Azir": 40, "Sett": 40}, {"Sett": {"top": 30, "support": 10}})
    # Always mid: one mid planned leaves half open, and both leave nothing.
    assert found.open_part("Azir", "mid", ["mid"]) == 0.5
    assert found.open_part("Azir", "mid", ["mid", "mid"]) == 0
    assert found.open_part("Azir", "mid", ["top", "bot"]) == 1
    assert found.still_open("Azir", "mid", [["mid"], []]) == pytest.approx(0.6**1.5)
    assert found.open_part("Sett", "top", ["top"]) == pytest.approx(1 - 0.75 / 2)
    everybody = ["top", "jungle", "mid", "bot", "support"] * 2
    assert found.open_part("Sett", "top", everybody) == 0


def test_a_champion_that_nobody_picked_goes_by_the_role_of_its_player():
    found = Spending(10, {}, 0.2)
    assert found.open_part("Kayle", "top", ["top"]) == 0.5
    assert found.open_part("Kayle", "top", ["mid"]) == 1
    # Fewer than 20 open games: the average speaks for it, and so its role matters.
    assert found.still_open("Kayle", "top", [["top"]]) == pytest.approx(0.8**0.5)


def test_what_is_left_can_go_up_with_a_plan_and_that_is_right():
    """Planning a champion that nearly always goes first gives back part of what others lose."""
    found = reference({"Azir": 90, "Ahri": 40, "Sylas": 40, "Vex": 40})
    pool = ["Azir", "Ahri", "Sylas", "Vex"]
    before = sum(found.still_open(c, "mid", [()]) for c in pool)
    after = sum(found.still_open(c, "mid", [["mid"]]) for c in pool if c != "Azir")
    assert before == pytest.approx(1.9)
    assert after == pytest.approx(3 * 0.6**0.5)
    assert after > before


def test_usually_gone_is_the_first_game_under_one_half():
    assert usually_gone_by(0.6, 5) == 2
    # Exactly one half is not under it.
    assert usually_gone_by(0.5, 5) == 3
    assert usually_gone_by(0.3, 5) == 3
    assert usually_gone_by(0.16, 5) == 5
    assert usually_gone_by(0.15, 5) is None
    assert usually_gone_by(0.2, 3) is None
    assert usually_gone_by(0, 5) is None


def test_half_goes_up():
    assert [rounded(value) for value in (4.49, 4.5, 5.5)] == [4, 5, 6]


def season():
    """Two mids with 16 games, half on each of two champions. Then a series of three games."""
    games = []
    for number in range(16):
        champions = ("Azir", "Ahri") if number % 2 else ("Sylas", "Vex")
        games.append(game(f"old-{number}", 1, *champions, day=DAY - timedelta(days=120 - number)))
    games += [
        game("final", 1, "Azir", "Vi"),
        game("final", 2, "Sylas", "Ahri"),
        game("final", 3, "Jinx", "Vex"),
    ]
    return with_gone(games)


def final(games, gap=timedelta(0)):
    return walk(games, 10, gap, lambda one: one.series_id == "final")


def test_the_walk_compares_with_what_was_really_left():
    walked = final(season())
    # Two players, Games 2 and 3.
    assert [(one.game, one.pool, one.left) for one in walked.estimates] == [
        (2, 2, 1),
        (3, 2, 0),
        (2, 2, 2),
        (3, 2, 1),
    ]
    assert walked.short == 1
    first = walked.estimates[0]
    assert first.one_a_game == 1
    # 16 games to look at are fewer than 20: everybody goes with the average, 32 picks of 160.
    assert first.ahead == pytest.approx(2 * 0.8)
    assert walked.averaged == 4
    assert error_of(walked.estimates, "pool") == pytest.approx((1 + 2 + 0 + 1) / 4)
    assert error_of(walked.estimates, "one a game") == pytest.approx((0 + 0 + 1 + 1) / 4)


def test_the_plan_of_one_player_is_what_they_really_picked():
    second = next(one for one in final(season()).estimates if one.game == 3)
    # Azir and Sylas, the whole pool, were their own picks: nothing is left whatever way it counts.
    assert set(second.planned.values()) == {0}
    other = [one for one in final(season()).estimates if one.pool == one.left][0]
    # The other player picked Vi, from outside the pool, in Game 1.
    assert other.planned["literal"] == 2
    assert other.planned["whole"] == pytest.approx(2 * 0.8)
    assert other.planned["empty"] == pytest.approx(2 * 0.8**0.9)
    assert other.planned["role"] == pytest.approx(2 * 0.8**0.5)


def test_a_gap_hides_the_last_hundred_days():
    walked = final(season(), GAP)
    # Those 16 games are from 120 to 105 days before, so they still count.
    assert len(walked.estimates) == 4
    # A month later they would not, and there is nobody to look at.
    late = [
        Played(**{**one.__dict__, "day": one.day + timedelta(days=30)})
        if one.series_id != "final"
        else one
        for one in season()
    ]
    assert final(late, GAP).estimates == []


def test_what_happens_later_changes_no_estimate():
    games = season()
    later = [game("later", n, "Azir", "Ahri", day=DAY + timedelta(days=1)) for n in (1, 2)]
    same_day = [game("other", 1, "Azir", "Ahri")]
    assert final(with_gone([*games, *same_day, *later])) == final(games)


def test_by_champion_gains_only_when_it_knows_which_one():
    def series(name, *champions):
        base = final(season()).estimates[0]
        return type(base)(**{**base.__dict__, "series_id": name, "champions": champions})

    knows = [series(f"s{n}", (0.9, True), (0.1, False)) for n in range(5)]
    found = by_champion(knows)
    assert found.champions == 10
    assert found.error == pytest.approx(0.01)
    assert found.average_error == pytest.approx(0.25)
    assert found.gain.low > 0
    wrong = by_champion([series(f"s{n}", (0.1, True), (0.9, False)) for n in range(5)])
    assert wrong.gain.high < 0


def test_a_gain_is_above_zero_when_the_first_one_is_closer():
    estimates = final(season()).estimates
    gain = gain_over(estimates, "one a game", "pool")
    assert gain.value == pytest.approx(0.5)


def test_games_come_from_the_database_with_their_series_day(con):  # noqa: F811
    games = load_games(con)
    assert [one.game_id for one in games[-3:]] == ["final-1", "final-2", "final-3"]
    last = games[-1]
    assert (last.day, last.season, last.is_valid) == (START.date(), 2030, True)
    assert len(last.picks) == 10
    assert last.gone >= {"home-top-1", "away-mid-2"}
    assert "home-top-3" not in last.gone
