import feed

from ingest.extract import extract_series
from ingest.reader import read_events

START = {"type": "grid-started-feed", "includesFullState": True}


def extract(*events, session=1):
    return extract_series("series-1", [(session, event) for event in events])


def test_reader_separates_feed_sessions(tmp_path):
    path = feed.write_feed(
        tmp_path / "feed.jsonl.zst", START, {"type": "a"}, START, {"type": "b"}, {"type": "c"}
    )
    assert [(session, e["type"]) for session, e in read_events(path)] == [
        (1, "grid-started-feed"),
        (1, "a"),
        (2, "grid-started-feed"),
        (2, "b"),
        (2, "c"),
    ]


def test_draft_comes_from_the_full_state_with_most_actions():
    result = extract(
        feed.state_event(feed.game(actions=feed.draft("A")), full=True),
        feed.state_event(feed.game(actions=feed.draft("A", "B", "C")), full=True),
        feed.state_event(feed.game(actions=[]), full=True),
        feed.state_event(feed.game(actions=feed.draft("A", "B", "C", "D")), full=False),
    )
    assert [row[3:] for row in result.draft_actions] == [
        (1, "pick", feed.BLUE, "A"),
        (2, "pick", feed.RED, "B"),
        (3, "pick", feed.BLUE, "C"),
    ]


def test_game_missing_from_a_partial_state_is_kept():
    result = extract(
        feed.state_event(feed.game("game-1", actions=feed.draft("A")), full=True),
        feed.state_event(feed.game("game-2", actions=feed.draft("B")), full=True),
        feed.state_event(feed.game("game-2"), full=False),
    )
    assert {row[2] for row in result.draft_actions} == {"game-1", "game-2"}


def test_same_game_id_in_two_sessions_stays_apart():
    first = feed.state_event(feed.game(actions=feed.draft("A", "B")), full=True)
    second = feed.state_event(feed.game(actions=feed.draft("C")), full=True)
    result = extract_series("series-1", [(1, first), (2, second)])
    assert [(row[1], row[6]) for row in result.draft_actions] == [(1, "A"), (1, "B"), (2, "C")]


def test_only_used_control_wards_count():
    result = extract(
        feed.ward_event("player-purchased-item", second=60),
        feed.ward_event("player-lost-item", second=95, position=(4000, 9000)),
        feed.ward_event("player-sold-item", second=700),
        feed.player_event("player-lost-item", "p1", "some-other-item", second=800),
    )
    assert result.control_wards == [
        ("series-1", 1, "game-1", 95, "p1", feed.BLUE, 4000, 9000),
    ]


def test_objectives_keep_who_and_when():
    result = extract(
        feed.player_event("player-completed-slayDragon", "p2", "slayDragon", second=400),
        feed.player_event("player-completed-slayCloudDrake", "p2", "slayCloudDrake", second=400),
        feed.player_event("player-completed-slayRiftHerald", "p2", "slayRiftHerald", second=900),
    )
    assert [row[3:] for row in result.objectives] == [
        (400, "dragon", "p2", feed.BLUE),
        (900, "rift_herald", "p2", feed.BLUE),
    ]


def test_player_games_use_final_farm_and_laning_positions():
    def at(second, x, y):
        return feed.state_event(
            feed.game(second=second, players=[feed.player("p1", x=x, y=y)]), full=False
        )

    result = extract(
        at(30, 0, 0),  # still at base
        at(90, 1000, 3000),
        at(480, 3000, 5000),
        at(481, 9000, 9000),  # laning phase is over
        feed.state_event(feed.game(second=600, players=[feed.player("p1", lane=50)]), full=True),
        feed.state_event(
            feed.game(second=1800, players=[feed.player("p1", lane=200, jungle=8)]), full=True
        ),
    )
    assert result.player_games == [("series-1", 1, "game-1", "p1", 200, 8, 2000, 4000)]
