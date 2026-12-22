from collections import Counter
from datetime import datetime, timedelta

from ingest.comfort import (
    Appearance,
    DraftAction,
    Game,
    History,
    Pick,
    comfort_pool,
    series_context,
)

START = datetime(2030, 6, 1, 18, 0)


def played(champion, days_before, *, player="ana", series="old"):
    return Appearance(player, champion, series, START - timedelta(days=days_before))


def test_comfort_needs_two_games():
    assert comfort_pool(Counter({"A": 1, "B": 2, "C": 9})) == {"B", "C"}


def test_window_is_365_days_and_never_looks_ahead():
    history = History(
        [
            played("oldest-allowed", 365),
            played("too-old", 366),
            played("same-moment", 0),
            played("future", -1),
        ]
    )
    assert history.champion_games("ana", START) == {"oldest-allowed": 1}


def test_the_series_itself_does_not_count():
    history = History([played("A", 1, series="this"), played("A", 1, series="old")])
    assert history.champion_games("ana", START, "this") == {"A": 1}


def test_unknown_player_has_no_history():
    assert History([]).champion_games("nobody", START) == {}


def comfortable_with(*champions, player="ana"):
    return [played(c, days, player=player) for c in champions for days in (10, 20)]


def contexts(*games, history):
    rows = series_context("this", START, games, History(history))
    return {(row.game_id, row.player_id): row for row in rows}


def test_lights_go_out_for_both_teams_after_a_champion_is_played():
    history = comfortable_with("A", "B", "C") + comfortable_with("A", "D", player="ben")
    rows = contexts(
        Game("g1", 1, (Pick("ana", "A"), Pick("ben", "X"))),
        Game("g2", 2, (Pick("ana", "Y"), Pick("ben", "D"))),
        Game("g3", 3, (Pick("ana", "B"), Pick("ben", "Z"))),
        history=history,
    )
    assert [rows[g, "ana"].lights_before_game for g in ("g1", "g2", "g3")] == [3, 2, 2]
    # Ben never played A, but Ana did: it is gone for him too.
    assert [rows[g, "ben"].lights_before_game for g in ("g1", "g2", "g3")] == [2, 1, 0]
    assert [rows[g, "ana"].is_comfort for g in ("g1", "g2", "g3")] == [True, False, True]


def test_games_are_walked_in_order_even_if_listed_backwards():
    rows = contexts(
        Game("g2", 2, (Pick("ana", "B"),)),
        Game("g1", 1, (Pick("ana", "A"),)),
        history=comfortable_with("A", "B"),
    )
    assert rows["g1", "ana"].lights_before_game == 2
    assert rows["g2", "ana"].lights_before_game == 1


def test_lights_at_pick_discount_only_what_happened_earlier_in_the_draft():
    draft = (
        DraftAction(1, "ban", "B"),
        DraftAction(2, "pick", "C"),
        DraftAction(3, "pick", "A"),
        DraftAction(4, "ban", "D"),
    )
    game = Game("g1", 1, (Pick("ana", "A"), Pick("ben", "C")), draft)
    row = contexts(game, history=comfortable_with("A", "B", "C", "D"))["g1", "ana"]
    assert row.lights_before_game == 4
    assert row.lights_at_pick == 2  # A itself and D, which was banned later


def test_bans_only_last_one_game():
    rows = contexts(
        Game(
            "g1", 1, (Pick("ana", "X"),), (DraftAction(1, "ban", "A"), DraftAction(2, "pick", "X"))
        ),
        Game("g2", 2, (Pick("ana", "A"),), (DraftAction(1, "pick", "A"),)),
        history=comfortable_with("A", "B"),
    )
    assert rows["g1", "ana"].lights_at_pick == 1
    assert rows["g2", "ana"].lights_at_pick == 2


def test_incomplete_draft_leaves_the_moment_of_the_pick_unknown():
    game = Game("g1", 1, (Pick("ana", "A"),), (DraftAction(1, "ban", "B"),))
    row = contexts(game, history=comfortable_with("A", "B"))["g1", "ana"]
    assert row.lights_at_pick is None
    assert row.lights_before_game == 2
