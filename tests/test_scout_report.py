"""The file of the Scout screen. Champions and games are invented, except in the last tests."""

from itertools import combinations
from statistics import mean

import pytest

from ingest.reference import LCS_2026, LOCK_IN
from ingest.scout_report import _average_minute, build_scout, distinct_champions, halves_of_one


def test_distinct_champions_is_the_average_of_every_sample():
    games = [frozenset(names) for names in ("abc", "abd", "aef", "bcg", "ahi")]
    by_hand = mean(len(frozenset.union(*sample)) for sample in combinations(games, 3))
    assert distinct_champions(games, 3) == pytest.approx(by_hand)
    assert distinct_champions(games, 5) == len(frozenset.union(*games))
    assert distinct_champions(games, 6) is None


def test_no_number_is_finer_than_a_half():
    assert [halves_of_one(value) for value in (6.2, 6.3, 6.76, None)] == [6, 6.5, 7, None]


def test_an_average_minute_needs_games_and_a_believable_result():
    assert _average_minute([390] * 20) == 6.5
    assert _average_minute([390] * 19) is None
    with pytest.raises(ValueError, match="out of range"):
        _average_minute([20] * 20)


@pytest.fixture(scope="module")
def report(database):
    return build_scout(database, LOCK_IN)


@pytest.fixture(scope="module")
def teams(report):
    return {team["name"]: team for team in report["teams"]}


@pytest.mark.real_data
def test_known_rates_come_out_of_the_lists(teams):
    def rate(team, group, **wanted):
        entry = next(e for e in teams[team][group] if all(e[k] == v for k, v in wanted.items()))
        return len(entry["seen"]), len(entry["seen"]) + len(entry["rest"])

    assert rate("LYON", "tendencies", subject="blue") == (42, 61)
    assert rate("Team Liquid", "tendencies", subject="rift_herald") == (42, 56)
    assert rate("Team Liquid", "objectives", objective="rift_herald") == (42, 56)


@pytest.mark.real_data
def test_the_route_of_the_video_holds(database, report, teams):
    """LYON bans Seraphine, a light of CoreJJ: 16 of 47, 7 of them against Cloud9."""
    seraphine = database.execute(
        "SELECT champion_id FROM champions WHERE name = 'Seraphine'"
    ).fetchone()[0]
    lyon = teams["LYON"]
    ban = next(t for t in lyon["tendencies"] if t["subject"] == seraphine)
    assert (len(ban["seen"]), len(ban["rest"]), ban["league"]) == (16, 31, [21, 215])
    assert (ban["strength"], ban["change"]) == ("strong", "up")
    rivals = [report["opponents"][lyon["games"][index][1]]["name"] for index in ban["seen"]]
    assert rivals.count("Cloud9") == 7
    assert len({lyon["games"][index][4] for index in ban["seen"]}) == 9


@pytest.mark.real_data
def test_lights_they_ban_pass_the_size_of_the_rule(teams):
    """Not both halves: a ban that started late is worth knowing, and says that it did."""
    for team in teams.values():
        for ban in team["bans"]:
            total = len(ban["seen"]) + len(ban["rest"])
            times, games = ban["league"]
            assert (ban["kind"], len(ban["seen"]) >= 10, total >= 20) == ("ban", True, True)
            assert len(ban["seen"]) / total - times / games >= 0.08
    lyon = teams["LYON"]["bans"]
    assert [len(ban["seen"]) for ban in lyon] == [16, 16, 14, 11, 14]
    assert [ban["change"] for ban in lyon] == ["up", "down", "down", "up", None]


@pytest.mark.real_data
def test_what_changed_goes_with_what_luck_would_give(database, teams):
    def count(name):
        return len(teams[name]["changes"]), teams[name]["changesByChance"]

    assert (count("LYON"), count("Cloud9"), count("Team Liquid")) == ((14, 12), (15, 14), (7, 14))
    # Out of the ones with enough games in both halves, which are not the same in every team.
    compared = {name: team["changesCompared"] for name, team in teams.items() if team["games"]}
    assert (compared["LYON"], compared["Cloud9"]) == (124, 123)
    assert compared["Shopify Rebellion"] == 105
    for team in teams.values():
        assert len(team["changes"]) <= team["changesCompared"]
        moved = []
        for change in team["changes"]:
            half = team["firstHalf"]
            games = change["seen"] + change["rest"]
            first, second = (
                (
                    sum((index < half) is early for index in change["seen"]),
                    sum((index < half) is early for index in games),
                )
                for early in (True, False)
            )
            assert min(first[1], second[1]) >= 10
            own = second[0] / second[1] - first[0] / first[1]
            assert abs(own) >= 0.2 - 1e-9
            assert change["change"] == ("up" if own > 0 else "down")
            before, after = change["leagueHalves"]
            moved.append(abs(own - (after[0] / after[1] - before[0] / before[1])))
        # The ones that moved further from the league go first.
        assert moved == sorted(moved, reverse=True)
    (lee_sin,) = database.execute(
        "SELECT champion_id FROM champions WHERE name = 'Lee Sin'"
    ).fetchone()
    ban = teams["LYON"]["changes"][0]
    assert (ban["kind"], ban["subject"], ban["change"]) == ("ban", lee_sin, "up")
    assert ban["leagueHalves"] == [[1, 127], [20, 112]]


@pytest.mark.real_data
def test_no_champion_goes_out_without_a_name(database, report):
    named = {
        champion_id
        for champion_id, name in database.execute(
            "SELECT champion_id, name FROM champions"
        ).fetchall()
        if name.strip()
    }
    banned = {
        t["subject"]
        for team in report["teams"]
        for t in team["tendencies"] + team["bans"] + team["changes"]
        if t["kind"] == "ban"
    }
    assert banned
    assert banned <= named


@pytest.mark.real_data
@pytest.mark.parametrize("name", ["LYON", "Team Liquid", "Cloud9"])
def test_stages_match_a_second_count_in_sql(database, teams, name):
    team_id = database.execute(
        "SELECT DISTINCT team_id FROM lineups_2027 WHERE team = ?", [name]
    ).fetchone()[0]
    rows = database.execute(
        f"""
        SELECT least(game_number, 3) AS stage,
            count(*) FILTER (is_comfort AND r.team_id = $team),
            count(*) FILTER (r.team_id = $team),
            count(*) FILTER (is_comfort AND $team NOT IN (blue_team_id, red_team_id)),
            count(*) FILTER ($team NOT IN (blue_team_id, red_team_id))
        FROM pick_context
        JOIN main_games USING (series_id, game_id)
        JOIN roster_entries AS r USING (series_id, session, game_id, player_id)
        WHERE prior_games >= 15 AND series_id IN ({LCS_2026})
        GROUP BY stage ORDER BY stage
        """,
        {"team": team_id},
    ).fetchall()
    for stage, comfort, picks, league_comfort, league_picks in rows:
        games = [game for game in teams[name]["games"] if min(game[2], 3) == stage]
        assert (sum(game[5] for game in games), sum(game[6] for game in games)) == (comfort, picks)
        assert teams[name]["stages"][stage - 1]["leagueComfort"] == [league_comfort, league_picks]


@pytest.mark.real_data
def test_who_remains_is_worked_out(teams):
    remaining = {name: sum(s["stays"] for s in team["starters"]) for name, team in teams.items()}
    assert remaining == {
        "Cloud9": 2,
        "LYON": 3,
        "Team Liquid": 3,
        "Shopify Rebellion": 0,
        "Sentinels": 4,
        "OpTic Gaming": 0,
        "Disguised": 1,
        "FlyQuest": 1,
    }
    assert teams["OpTic Gaming"]["games"] == []
    assert teams["Cloud9"]["starters"][2]["games"] == 32  # Loki arrived during the season


@pytest.mark.real_data
def test_every_team_is_ready_for_the_screen(report):
    for team in report["teams"]:
        for label in ("strong", "lean"):
            listed = [t for t in team["tendencies"] if t["strength"] == label]
            assert len(listed) <= min(5, team[label]["passed"])
        for entry in team["tendencies"] + team["objectives"]:
            games = entry["seen"] + entry["rest"]
            assert len(set(games)) == len(games)
            assert all(0 <= index < len(team["games"]) for index in games)
