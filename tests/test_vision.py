"""Control Wards in squares. The wards are invented, except in the last tests."""

from collections import Counter

import pytest

from ingest.reference import CLOUD9, LCS_2026, LOCK_IN, LYON, TEAM_LIQUID
from ingest.vision import BASE, SIZE, Wards, band_of, build_vision, differences, square_of

DRAGON, BARON = (9866, 4414), (5007, 10471)


def test_both_sides_start_at_the_bottom_left():
    assert square_of(500, 500, "blue") == square_of(14500, 14500, "red") == BASE
    assert square_of(14500, 14500, "blue") == square_of(500, 500, "red") == SIZE * SIZE - 1


@pytest.mark.parametrize("place", [DRAGON, BARON, (1000, 13800), (13800, 1000)])
def test_the_river_and_the_lanes_stay_where_they_are(place):
    """Turning the map around would send the dragon to Baron and the top lane to the bottom."""
    blue, red = (divmod(square_of(*place, side), SIZE) for side in ("blue", "red"))
    assert abs(blue[0] - red[0]) <= 1
    assert abs(blue[1] - red[1]) <= 1


def test_positions_at_the_edge_stay_inside():
    assert square_of(-20, 15100, "blue") == (SIZE - 1) * SIZE


def test_stretches_are_wide_and_leave_nothing_out():
    assert [band_of(second) for second in (0, 599, 600, 1199, 1200, 4000)] == [0, 0, 1, 1, 2, 2]


def played(per_game: list[int], square: int, side: str = "blue") -> Wards:
    wards = Wards()
    for count in per_game:
        wards.add(side, Counter({(0, square): count}) if count else Counter())
    return wards


def test_one_part_can_be_taken_from_the_whole():
    own, everybody = played([3, 1], 45), played([3, 1, 2, 0, 0], 45)
    rest, expected = everybody.without(own), played([2, 0, 0], 45)
    assert rest.rate(("blue",), 0, 45) == expected.rate(("blue",), 0, 45)
    # Games 2, 0, 0: average 2/3 and variance 4/3.
    assert rest.rate(("blue",), 0, 45) == (3, 2, pytest.approx(4 / 3))


def test_only_clear_differences_are_marked():
    league = played([1, 0] * 100, 45)
    more, fewer = differences(played([2, 1] * 15, 45), league)
    assert (more[0], fewer[0]) == ([45], [])
    # All of them came before minute 10, and on blue side.
    assert more[:4] == [[45], [45], [], []]
    assert more[8:] == [[], [], [], []]
    assert differences(played([1, 0] * 15, 45), league)[0][0] == []
    # Nobody placed a ward: the league would have placed 15, so it counts as fewer.
    assert differences(played([0] * 30, 45), league)[1][0] == [45]
    # With four games, even a large difference has too few wards.
    assert differences(played([2, 2, 2, 2], 45), league)[0][0] == []


def test_the_own_base_is_never_compared():
    assert differences(played([3] * 30, BASE), played([0, 1] * 50, BASE))[0][0] == []


@pytest.fixture(scope="module")
def vision(database):
    return build_vision(database, LOCK_IN)


@pytest.mark.real_data
@pytest.mark.parametrize(
    ("name", "team_id"), [("LYON", LYON), ("Team Liquid", TEAM_LIQUID), ("Cloud9", CLOUD9)]
)
def test_grids_match_a_second_count_in_sql(database, vision, name, team_id):
    team = next(team for team in vision["teams"] if team["name"] == name)["team"]
    counted = [sum(grid) for grid in team["squares"]]
    in_sql = database.execute(
        f"""
        SELECT side, band, count(*) FROM (
            SELECT if($team = blue_team_id, 1, 2) AS side, least(second // 600, 2) AS band,
                if($team = blue_team_id, x < 1500 AND y < 1500, x >= 13500 AND y >= 13500) AS home
            FROM control_wards JOIN main_games USING (series_id, session, game_id)
            WHERE team_id = $team AND series_id IN ({LCS_2026})
        ) WHERE NOT home GROUP BY ALL ORDER BY ALL
        """,
        {"team": team_id},
    ).fetchall()
    assert counted == [count for *_, count in in_sql]
    assert team["wards"] == sum(counted)

    league = database.execute(
        f"""
        SELECT count(*) FROM control_wards JOIN main_games USING (series_id, session, game_id)
        WHERE $team NOT IN (blue_team_id, red_team_id) AND series_id IN ({LCS_2026})
        """,
        {"team": team_id},
    ).fetchone()[0]
    assert team["league"]["wards"] + team["league"]["atBase"] == league


@pytest.mark.real_data
def test_the_map_holds_no_position_and_no_moment(vision):
    for team in vision["teams"]:
        for view in [team["team"], *team["players"]]:
            if view:
                assert [len(grid) for grid in view["squares"]] == [SIZE * SIZE] * 6
                assert sum(map(sum, view["squares"])) == view["wards"]
                assert all(grid[BASE] == 0 for grid in view["squares"])
    assert vision["bands"] == [[0, 10], [10, 20], [20, None]]
