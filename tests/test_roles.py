from ingest.roles import PlayerGame, team_roles, usual_role

TEAM = [
    PlayerGame("support", lane_minions=30, jungle_minions=0, x=10500, y=3500),
    PlayerGame("mid", lane_minions=280, jungle_minions=8, x=7000, y=7200),
    PlayerGame("jungle", lane_minions=25, jungle_minions=200, x=6000, y=6000),
    PlayerGame("bot", lane_minions=300, jungle_minions=10, x=11000, y=3000),
    PlayerGame("top", lane_minions=250, jungle_minions=4, x=3000, y=11000),
]


def test_each_player_gets_their_role_whatever_the_order():
    expected = {role: role for role in ("top", "jungle", "mid", "bot", "support")}
    assert team_roles(TEAM) == expected
    assert team_roles(TEAM[::-1]) == expected


def test_without_positions_only_jungle_and_support_are_known():
    team = [PlayerGame(p.player_id, p.lane_minions, p.jungle_minions, None, None) for p in TEAM]
    assert team_roles(team) == {"jungle": "jungle", "support": "support"}


def test_incomplete_team_gets_no_roles():
    assert team_roles(TEAM[:4]) == {}


def test_usual_role_survives_a_misread_game():
    assert usual_role(["mid", "top", "mid", "mid"]) == "mid"
    assert usual_role([]) is None
