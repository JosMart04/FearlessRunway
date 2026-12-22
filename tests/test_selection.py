"""Side and draft order. The series here are invented; one test at the end uses real data."""

import pytest

from ingest.reference import LCS_2026, LOCK_IN
from ingest.scout import Count
from ingest.scout_report import build_scout
from ingest.selection import (
    HOLDERS,
    SideGame,
    changed,
    edge,
    load_side_games,
    team_edge,
    winner_next,
    won,
)

BLUE, FIRST = HOLDERS["blue"], HOLDERS["first"]


def series(name, *games):
    """Each game as blue, winner and first pick, between A and B."""
    return [
        SideGame(name, number, blue, "B" if blue == "A" else "A", winner, first)
        for number, (blue, winner, first) in enumerate(games, start=1)
    ]


GAMES = [
    *series("s1", ("A", "B", "A"), ("B", "B", "A")),
    *series("s2", ("A", "A", "A"), ("A", "A", "B"), ("A", "B", "B")),
]


def test_counts_who_had_it_and_won():
    assert won(GAMES, BLUE) == Count(3, 5)
    assert won(GAMES, FIRST) == Count(2, 5)


def test_only_series_where_both_teams_had_it_compare_a_team_with_itself():
    assert {game.series_id for game in changed(GAMES, BLUE)} == {"s1"}
    assert {game.series_id for game in changed(GAMES, FIRST)} == {"s2"}


def test_the_next_game_is_counted_inside_the_same_series():
    # s1: B won and had blue. s2: A won twice and had blue both times.
    assert winner_next(GAMES, BLUE) == Count(3, 3)
    assert winner_next(GAMES, FIRST) == Count(0, 3)


@pytest.mark.parametrize(
    ("total", "first_game", "within", "expected"),
    [
        ((140, 200), (50, 70), (60, 100), 1),
        ((60, 200), (20, 70), (40, 100), -1),
        ((105, 200), (50, 70), (60, 100), 0),  # all games: half is inside the interval
        ((140, 200), (36, 70), (60, 100), 0),  # Game 1 cannot tell
        ((140, 200), (50, 70), (40, 100), 0),  # the other way inside a series
        ((140, 200), (50, 70), (0, 0), 0),
    ],
)
def test_an_edge_needs_the_three_counts_to_agree(total, first_game, within, expected):
    assert edge(Count(*total), Count(*first_game), Count(*within)) == expected


def test_a_team_is_compared_with_itself_and_needs_enough_game_ones():
    assert team_edge(Count(45, 50), Count(10, 40), Count(18, 20), Count(4, 15)) == 1
    assert team_edge(Count(10, 40), Count(45, 50), Count(4, 15), Count(18, 20)) == -1
    assert team_edge(Count(45, 50), Count(10, 40), Count(9, 9), Count(4, 15)) == 0
    assert team_edge(Count(30, 50), Count(20, 40), Count(18, 20), Count(4, 15)) == 0


@pytest.mark.real_data
def test_the_list_that_travels_is_the_same_games_as_those_of_each_team(database):
    report = build_scout(database, LOCK_IN)
    names = [opponent["name"] for opponent in report["opponents"]]
    rows = report["selection"]
    assert len(rows) == 212
    assert len({(row[6], row[3]) for row in rows}) == 212
    for team in report["teams"]:
        if not team["games"]:
            continue
        index = names.index(team["name"])
        own = [row for row in rows if index in row[1:3]]
        seen = [
            [day, red if blue == index else blue, number, won == (blue == index)]
            for day, blue, red, number, won, _, _ in own
        ]
        assert seen == [game[:4] for game in team["games"]]


@pytest.mark.real_data
def test_the_league_matches_a_second_count_in_sql(database):
    games = load_side_games(database)
    numbers = database.execute(
        f"""
        WITH played AS (
            SELECT *, lag(winner_team_id) OVER s AS before,
                count(DISTINCT blue_team_id) OVER (PARTITION BY series_id) AS blues,
                count(DISTINCT first_pick_team_id) OVER (PARTITION BY series_id) AS firsts
            FROM main_games WHERE series_id IN ({LCS_2026})
            WINDOW s AS (PARTITION BY series_id ORDER BY game_number)
        )
        SELECT count(*) FILTER (winner_team_id = blue_team_id), count(*),
            count(*) FILTER (winner_team_id = first_pick_team_id),
            count(*) FILTER (winner_team_id = blue_team_id AND game_number = 1),
            count(*) FILTER (winner_team_id = first_pick_team_id AND game_number = 1),
            count(*) FILTER (game_number = 1),
            count(*) FILTER (winner_team_id = blue_team_id AND blues = 2),
            count(*) FILTER (blues = 2),
            count(*) FILTER (winner_team_id = first_pick_team_id AND firsts = 2),
            count(*) FILTER (firsts = 2),
            count(*) FILTER (before = blue_team_id), count(before)
        FROM played
        """
    ).fetchone()
    game_one = [game for game in games if game.number == 1]
    blue, first = won(games, BLUE), won(games, FIRST)
    blue_one, first_one = won(game_one, BLUE), won(game_one, FIRST)
    blue_in, first_in = won(changed(games, BLUE), BLUE), won(changed(games, FIRST), FIRST)
    assert numbers == (
        *blue,
        first.times,
        blue_one.times,
        first_one.times,
        blue_one.games,
        *blue_in,
        *first_in,
        *winner_next(games, BLUE),
    )
    assert (blue, blue_one, blue_in) == (Count(124, 212), Count(37, 75), Count(54, 127))
    assert winner_next(games, BLUE) == Count(120, 137)
    assert edge(blue, blue_one, blue_in) == edge(first, first_one, first_in) == 0
