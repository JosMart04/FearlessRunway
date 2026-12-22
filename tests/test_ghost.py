"""The rule of Ghost Draft on invented drafts. The real test runs once, by hand."""

from collections import Counter
from datetime import datetime, timedelta

import pytest

from ingest import ghost
from ingest.ghost import (
    Known,
    Model,
    Turn,
    candidates,
    infer_roles,
    interval,
    load_turns,
    outcomes,
    role_scores,
)
from ingest.roles import ROLES
from tests.test_replay import START, add_draft, add_series, con  # noqa: F401

LEAGUE = Model("league", games=50)
HISTORY = Model("history", half_life=30)
MIX = Model("mix", 30, 50, 2)


def known(**picks):
    roles = {role: Counter(picks.get(role, {})) for role in ROLES}
    return Known({50: roles, ghost.ROLE_GAMES: roles})


def turn(champion="A", role="mid", *, still=("mid",), gone=(), **pools):
    return Turn(
        "s1",
        "Cup",
        "g1",
        7,
        champion,
        role,
        still,
        True,
        frozenset(gone),
        {r: tuple(pools.get(r, ())) for r in ROLES},
    )


def test_history_weighs_games_and_how_long_ago_they_were():
    scores = role_scores([("A", 4, 30), ("B", 2, 0)], Counter(), HISTORY)
    assert scores == {"A": 0.5, "B": 0.5}
    assert role_scores([("A", 4, 900)], Counter(), Model("history")) == {"A": 1.0}


def test_the_mix_leans_on_the_league_when_there_is_little_history():
    league = Counter({"A": 1, "B": 3})
    assert role_scores([], league, MIX) == {"A": 0.25, "B": 0.75}
    assert role_scores([("A", 2, 0)], league, MIX) == {"A": 2.5 / 4, "B": 1.5 / 4}
    assert role_scores([], league, HISTORY) == {}


def test_a_champion_that_fits_two_roles_takes_one_place_and_says_both():
    before = known(mid={"A": 5, "B": 5}, top={"A": 4, "C": 6})
    listed = candidates(turn(still=("top", "mid")), before, LEAGUE)
    assert [(one.champion, one.roles) for one in listed] == [
        ("A", ("mid", "top")),
        ("C", ("top",)),
        ("B", ("mid",)),
    ]
    assert listed[0].score == pytest.approx(0.9)


def test_a_second_role_that_hardly_counts_is_not_said():
    before = known(mid={"A": 9, "B": 1}, top={"A": 1, "C": 9})
    assert candidates(turn(still=("top", "mid")), before, LEAGUE)[0].roles == ("mid",)


def test_the_list_has_five_different_champions_that_are_still_there():
    before = known(mid={name: 10 - i for i, name in enumerate("ABCDEFGH")})
    listed = candidates(turn(gone="AC"), before, LEAGUE)
    assert [one.champion for one in listed] == list("BDEFG")


def test_a_hit_is_the_champion_and_the_role_is_counted_apart():
    before = {"s1": known(mid={"A": 6, "B": 4}, top={"A": 5, "C": 5})}
    roles = ("top", "mid")
    (as_mid, as_top, missed) = outcomes(
        [turn("A", "mid", still=roles), turn("A", "top", still=roles), turn("Z", still=roles)],
        before,
        LEAGUE,
    )
    assert (as_mid.five, as_mid.three, as_mid.role) == (True, True, True)
    assert (as_top.five, as_top.three, as_top.role) == (True, True, False)
    assert (missed.five, missed.three, missed.role) == (False, False, False)


def test_only_the_first_three_count_as_a_hit_among_three():
    before = {"s1": known(mid={name: 10 - i for i, name in enumerate("ABCDE")})}
    (third, fourth) = outcomes([turn("C"), turn("D")], before, LEAGUE)
    assert (third.five, third.three) == (True, True)
    assert (fourth.five, fourth.three) == (True, False)


def test_roles_are_inferred_from_the_league_and_the_five_players():
    league = {role: Counter() for role in ROLES} | {
        "top": Counter({"A": 5}),
        "mid": Counter({"A": 5, "B": 9}),
    }
    nobody = {role: Counter() for role in ROLES}
    # B can only be mid, so A is for the top although both are equally common for it.
    assert infer_roles(["A", "B"], nobody, league) == {"top": "A", "mid": "B"}
    # Alone, the player who has played it decides.
    assert infer_roles(["A"], nobody | {"mid": Counter({"A": 3})}, league) == {"mid": "A"}
    assert infer_roles([], nobody, league) == {}


def test_the_interval_draws_series_and_is_always_the_same():
    rows = [(f"s{number}", number % 2) for number in range(40)]
    low, high = interval(rows)
    assert (low, high) == interval(rows)
    assert low < 0.5 < high
    # The same picks in only two series say much less.
    few = [(f"s{number % 2}", number % 2) for number in range(40)]
    assert interval(few) == (0.0, 1.0)


def final_turns(con):  # noqa: F811
    turns, before = load_turns(con, "series_id = 'final'")
    return turns, before["final"]


def test_a_turn_knows_only_what_came_before_it(con):  # noqa: F811
    turns, before = final_turns(con)
    assert len(turns) == 30
    first = turns[0]
    assert (first.turn, first.champion, first.role) == (7, "home-top-1", "top")
    assert first.gone == {f"g1-ban-{number}" for number in range(1, 7)}
    assert first.open == ROLES
    second_game = next(one for one in turns if one.game_id == "final-2")
    assert {"home-top-1", "away-support-1"} <= second_game.gone
    assert "g1-ban-1" not in second_game.gone
    assert all(one.champion not in one.gone for one in turns)
    # 16 earlier games, two champions per player: none of the final.
    assert first.pools["mid"] == (("home-mid-1", 8, 86), ("home-mid-2", 8, 85))
    assert before.league[400]["mid"].total() == 32


def test_what_happens_later_changes_no_turn(con):  # noqa: F811
    earlier = final_turns(con)
    add_series(con, "later", START + timedelta(days=2), games=2)
    add_draft(con, "later", 1)
    add_draft(con, "later", 2)
    assert final_turns(con) == earlier


def test_five_at_random_draw_only_from_what_is_still_there():
    turns = [turn(gone="AB"), turn(gone="ABCDEFG")]
    assert ghost.chance_of(turns, 27) == pytest.approx((5 / 25 + 5 / 20) / 2)


def test_the_months_that_choose_the_numbers_end_before_the_test():
    assert ghost.TUNING[1] < datetime(2026, 1, 1)


@pytest.mark.real_data
def test_the_one_run_on_the_lcs_2026_repeats(database):
    """The result the app shows. It was seen once, and nothing was changed after it."""
    report = ghost.test(database)
    assert (report.turns, report.series, report.inferred) == (2120, 75, 1977)
    assert {kind: rate.hits for kind, rate in report.five.items()} == {
        "history": 666,
        "league": 852,
        "mix": 880,
    }
    assert {kind: rate.hits for kind, rate in report.three.items()} == {
        "history": 465,
        "league": 556,
        "mix": 603,
    }
    assert report.role["league"].hits == 835
    assert (report.opening["league"].hits, report.opening["league"].turns) == (263, 590)
    # The mix is ahead, but not clearly: its interval reaches zero, so the base stays.
    gain, low, high = report.gain
    assert low < 0 < gain < high
    assert report.used == "league"
    # Counted after the test: five drawn at random would be right about once in thirty.
    assert round(report.chance, 4) == 0.0334
