"""Every player of the dataset for the Crew screen, apart from what the first screen needs.

`players.json` has the pool of each one with its wins, last day and leagues, and who has played
together. `players-evidence.json` has the games behind the pools that `evidence.json` leaves out.
"""

from collections import defaultdict
from datetime import datetime
from itertools import combinations

import duckdb

from ingest.comfort import COMFORT_GAMES, WINDOW

DUO_GAMES = 20
"""Games on the same team from which two players have a history together."""


def build_players(con: duckdb.DuckDBPyConnection, date: datetime) -> dict:
    con.execute(
        """
        CREATE OR REPLACE TEMP VIEW appearances AS
        SELECT player_id, champion_id, game_id, r.team_id, started_at,
            coalesce(scheduled_start, started_at)::DATE AS day,
            league || ' ' || season AS league,
            -- A game without a valid result says nothing about who wins.
            CASE WHEN session_valid AND winner_team_id IS NOT NULL
                THEN winner_team_id = r.team_id END AS won
        FROM roster_entries AS r
        JOIN main_games USING (series_id, session, game_id)
        JOIN series USING (series_id)
        """
    )
    # The data has the name with its sponsor. A team of 2027 has one name in the whole app.
    con.execute(
        """
        CREATE OR REPLACE TEMP VIEW short_names AS
        SELECT team_id, coalesce(any_value(l.team), trim(any_value(t.name))) AS name
        FROM teams AS t LEFT JOIN lineups_2027 AS l USING (team_id)
        GROUP BY team_id
        """
    )
    window = {"first": date - WINDOW, "date": date}
    inside = "started_at >= $first AND started_at < $date"
    people = con.execute(
        f"""
        SELECT player_id, trim(p.name), p.role, arg_max(t.name, started_at),
            count(*), count(*) FILTER ({inside}), max(day)
        FROM appearances JOIN players AS p USING (player_id) JOIN short_names AS t USING (team_id)
        WHERE started_at < $date
        GROUP BY player_id, p.name, p.role
        ORDER BY lower(trim(p.name)), player_id
        """,
        window,
    ).fetchall()
    pools = defaultdict(list)
    for player_id, *champion in con.execute(
        f"""
        SELECT player_id, champion_id, count(*), count(*) FILTER (won), count(won), max(day),
            list(DISTINCT league ORDER BY league)
        FROM appearances WHERE {inside}
        GROUP BY player_id, champion_id HAVING count(*) >= $comfort
        ORDER BY player_id, max(started_at) DESC, champion_id
        """,
        window | {"comfort": COMFORT_GAMES},
    ).fetchall():
        pools[player_id].append(champion)

    duos = _duos(con, date, {player_id: index for index, (player_id, *_) in enumerate(people)})
    teams = sorted({row[3] for row in people} | {team for duo in duos for team in duo["teams"]})
    leagues = sorted({one for pool in pools.values() for *_, played in pool for one in played})
    return {
        "schema": 1,
        "duoGames": DUO_GAMES,
        "leagues": leagues,
        "teams": teams,
        "players": [
            {
                "id": player_id,
                "name": name,
                "role": role,
                "team": teams.index(team),
                "recordedGames": recorded,
                "windowGames": recent,
                "lastPlayed": f"{last:%Y-%m-%d}",
                "champions": [
                    {
                        "championId": champion,
                        "games": games,
                        "wins": [won, decided],
                        "lastPlayed": f"{day:%Y-%m-%d}",
                        "leagues": [leagues.index(one) for one in played],
                    }
                    for champion, games, won, decided, day, played in pools[player_id]
                ],
            }
            for player_id, name, role, team, recorded, recent, last in people
        ],
        "duos": [duo | {"teams": [teams.index(team) for team in duo["teams"]]} for duo in duos],
    }


def _duos(con: duckdb.DuckDBPyConnection, date: datetime, position: dict[str, int]) -> list[dict]:
    """Pairs of players of the same team, over everything the data has."""
    together = defaultdict(list)
    for team, day, won, players in con.execute(
        """
        SELECT t.name, any_value(day), any_value(won), list(player_id ORDER BY player_id)
        FROM appearances JOIN short_names AS t USING (team_id)
        WHERE started_at < ?
        GROUP BY game_id, team_id, t.name
        ORDER BY any_value(started_at), game_id
        """,
        [date],
    ).fetchall():
        for pair in combinations(sorted(position[player] for player in players), 2):
            together[pair].append((team, day, won))
    return [
        {
            "players": list(pair),
            "games": len(games),
            "wins": [
                sum(won is True for *_, won in games),
                sum(won is not None for *_, won in games),
            ],
            "teams": list(dict.fromkeys(team for team, *_ in games)),
            "lastPlayed": f"{games[-1][1]:%Y-%m-%d}",
        }
        for pair, games in sorted(together.items(), key=lambda one: (-len(one[1]), one[0]))
        if len(games) >= DUO_GAMES
    ]
