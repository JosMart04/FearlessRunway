"""Builds the DuckDB database from the index tables and the event feeds."""

import json
import os
from collections import defaultdict
from collections.abc import Iterator
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime
from pathlib import Path

import duckdb

from ingest.comfort import (
    Appearance,
    DraftAction,
    Game,
    History,
    Pick,
    comfort_pool,
    series_context,
)
from ingest.extract import SeriesExtract, extract_series
from ingest.paths import LINEUPS
from ingest.reader import read_events
from ingest.roles import PlayerGame, team_roles, usual_role

SCHEMA = Path(__file__).with_name("schema.sql")

# PyCharm's bundled DuckDB driver is older than 2.0 and cannot open the newer format.
# This only works as a connection setting: SET after connecting has no effect on the file.
STORAGE = {"storage_compatibility_version": "v1.5.0"}


def build(data: Path, target: Path, workers: int | None = None) -> None:
    """Write a fresh database next to `target`, then swap it in once it is complete."""
    target.parent.mkdir(parents=True, exist_ok=True)
    draft = target.with_name(f"building-{target.name}")
    draft.unlink(missing_ok=True)

    with duckdb.connect(draft, config=STORAGE) as con:
        con.execute(SCHEMA.read_text(encoding="utf-8"))
        load_index(con, data)
        load_feeds(con, data, workers)
        load_lineups(con)
        infer_roles(con)
        add_first_pick(con)
        add_pick_context(con)

    try:
        os.replace(draft, target)
    except PermissionError as error:
        raise SystemExit(
            f"Cannot replace {target}: another program has it open. "
            "Disconnect the data source in PyCharm and run this again."
        ) from error


def load_index(con: duckdb.DuckDBPyConnection, data: Path) -> None:
    """Load the official index tables, keeping only League of Legends rows."""

    def csv(name: str) -> dict[str, str]:
        return {"path": (data / name).as_posix()}

    con.execute(
        """
        INSERT INTO series
        SELECT
            series_id,
            split_part(event, ' - ', 1),
            regexp_extract(event, '(\\d{4})', 1)::INTEGER,
            event,
            stage,
            scheduled_start::TIMESTAMP
        FROM read_csv($path, header = true, all_varchar = true)
        ORDER BY series_id
        """,
        csv("lol/series.csv"),
    )
    for table, key in (
        ("teams", "team_id"),
        ("champions", "character_id"),
        ("players", "player_id"),
    ):
        source = "characters" if table == "champions" else table
        role = ", NULL" if table == "players" else ""
        con.execute(
            f"""
            INSERT INTO {table}
            SELECT {key}, trim(name){role}
            FROM read_csv($path, header = true, all_varchar = true)
            WHERE title = 'lol'
            ORDER BY 1
            """,
            csv(f"meta/{source}.csv"),
        )
    con.execute(
        """
        INSERT INTO games
        SELECT
            series_id,
            session::INTEGER,
            game_id,
            game_number::INTEGER,
            patch,
            started_at::TIMESTAMP,
            finished = 'True',
            session_valid = 'True',
            CASE 'blue' WHEN team1_side THEN team1_id WHEN team2_side THEN team2_id END,
            CASE 'red' WHEN team1_side THEN team1_id WHEN team2_side THEN team2_id END,
            nullif(winner_team_id, ''),
            NULL
        FROM read_csv($path, header = true, all_varchar = true)
        WHERE title = 'lol'
        ORDER BY series_id, session, game_number
        """,
        csv("meta/games.csv"),
    )
    con.execute(
        """
        INSERT INTO roster_entries
        SELECT
            series_id, session::INTEGER, game_id, player_id, team_id, side,
            character_id, NULL, NULL, NULL, NULL, NULL
        FROM read_csv($path, header = true, all_varchar = true)
        -- Substitutes are listed too, some even as active. Without a champion, nobody played.
        WHERE title = 'lol' AND character_id <> ''
        ORDER BY series_id, session, game_number, team_id, player_id
        """,
        csv("meta/rosters.csv"),
    )


def load_feeds(con: duckdb.DuckDBPyConnection, data: Path, workers: int | None) -> None:
    """Read every feed in parallel. Results come back in series order, so runs are identical."""
    series = [row[0] for row in con.execute("SELECT series_id FROM series ORDER BY 1").fetchall()]
    files = [data / "lol" / f"events_{series_id}_grid.jsonl.zst" for series_id in series]
    # Half the cores at most, so the computer stays usable meanwhile.
    workers = workers or min(8, max(1, (os.cpu_count() or 2) // 2))

    con.execute(
        """
        CREATE TEMP TABLE player_games (
            series_id VARCHAR, session INTEGER, game_id VARCHAR, player_id VARCHAR,
            lane_minions INTEGER, jungle_minions INTEGER, x DOUBLE, y DOUBLE
        )
        """
    )
    for extract in _extract_all(series, files, workers):
        for table in ("draft_actions", "objectives", "control_wards", "player_games"):
            if rows := getattr(extract, table):
                with con.appender(table) as appender:
                    appender.append_rows(rows)

    con.execute(
        """
        UPDATE roster_entries AS r
        SET lane_minions = p.lane_minions, jungle_minions = p.jungle_minions,
            laning_x = p.x, laning_y = p.y
        FROM player_games AS p
        WHERE r.session = p.session AND r.game_id = p.game_id AND r.player_id = p.player_id
        """
    )


def _extract_all(series: list[str], files: list[Path], workers: int) -> Iterator[SeriesExtract]:
    if workers == 1:  # same process, so a debugger can step into the reader
        yield from map(_extract_file, series, files, strict=True)
        return
    with ProcessPoolExecutor(workers) as pool:
        yield from pool.map(_extract_file, series, files, chunksize=4)


def _extract_file(series_id: str, path: Path) -> SeriesExtract:
    return extract_series(series_id, read_events(path))


def load_lineups(con: duckdb.DuckDBPyConnection, path: Path = LINEUPS) -> None:
    for team in json.loads(path.read_text(encoding="utf-8"))["teams"]:
        for role, starter in team["starters"].items():
            con.execute(
                "INSERT INTO lineups_2027 VALUES (?, ?, ?, ?, ?, ?)",
                [
                    team["name"],
                    team["team_id"],
                    role,
                    starter["name"],
                    starter["player_id"],
                    starter.get("manual_pool", False),
                ],
            )


def infer_roles(con: duckdb.DuckDBPyConnection) -> None:
    teams: dict[tuple, list[PlayerGame]] = defaultdict(list)
    rows = con.execute(
        """
        SELECT session, game_id, team_id,
            player_id, lane_minions, jungle_minions, laning_x, laning_y
        FROM roster_entries
        JOIN main_games USING (series_id, session, game_id)
        ORDER BY ALL
        """
    ).fetchall()
    for session, game_id, team_id, *player in rows:
        teams[session, game_id, team_id].append(PlayerGame(*player))

    by_game, by_player = [], defaultdict(list)
    for (session, game_id, _), team in teams.items():
        for player_id, role in team_roles(team).items():
            by_game.append((session, game_id, player_id, role))
            by_player[player_id].append(role)

    con.execute(
        "CREATE TEMP TABLE game_roles "
        "(session INTEGER, game_id VARCHAR, player_id VARCHAR, role VARCHAR)"
    )
    con.execute("CREATE TEMP TABLE player_roles (player_id VARCHAR, role VARCHAR)")
    with con.appender("game_roles") as appender:
        appender.append_rows(by_game)
    with con.appender("player_roles") as appender:
        appender.append_rows([(player, usual_role(roles)) for player, roles in by_player.items()])
    con.execute(
        """
        UPDATE roster_entries AS r SET game_role = g.role FROM game_roles AS g
        WHERE r.session = g.session AND r.game_id = g.game_id AND r.player_id = g.player_id
        """
    )
    con.execute(
        "UPDATE players AS p SET role = r.role FROM player_roles AS r "
        "WHERE p.player_id = r.player_id"
    )


def add_first_pick(con: duckdb.DuckDBPyConnection) -> None:
    con.execute(
        """
        UPDATE games AS g SET first_pick_team_id = d.team_id
        FROM (
            SELECT session, game_id, arg_min(team_id, sequence) AS team_id
            FROM draft_actions WHERE kind = 'pick' GROUP BY ALL
        ) AS d
        WHERE g.session = d.session AND g.game_id = d.game_id
        """
    )


def load_history(con: duckdb.DuckDBPyConnection) -> History:
    """Every champion every player used, whoever they played for."""
    rows = con.execute(
        """
        SELECT player_id, champion_id, series_id, started_at
        FROM roster_entries
        JOIN main_games USING (series_id, session, game_id)
        WHERE started_at IS NOT NULL
        """
    ).fetchall()
    return History(Appearance(*row) for row in rows)


def starting_pools(
    con: duckdb.DuckDBPyConnection, team: str, date: datetime
) -> dict[str, frozenset[str]]:
    """Comfort champions that light each 2027 runway on `date`, by role.

    A runway starts empty when the player has no games on record, or when their games were
    played in another role. In both cases a coach fills it by hand.
    """
    history = load_history(con)
    starters = con.execute(
        "SELECT role, player_id, manual_pool FROM lineups_2027 WHERE team = ?", [team]
    ).fetchall()
    return {
        role: frozenset()
        if manual or player_id is None
        else comfort_pool(history.champion_games(player_id, date))
        for role, player_id, manual in starters
    }


def add_pick_context(con: duckdb.DuckDBPyConnection) -> None:
    history = load_history(con)

    drafts = defaultdict(list)
    for game_id, *action in con.execute(
        """
        SELECT game_id, sequence, kind, champion_id
        FROM draft_actions
        JOIN main_games USING (series_id, session, game_id)
        ORDER BY game_id, sequence
        """
    ).fetchall():
        drafts[game_id].append(DraftAction(*action))

    picks = defaultdict(list)
    for game_id, *pick in con.execute(
        """
        SELECT game_id, player_id, champion_id
        FROM roster_entries
        JOIN main_games USING (series_id, session, game_id)
        ORDER BY ALL
        """
    ).fetchall():
        picks[game_id].append(Pick(*pick))

    series = defaultdict(list)
    starts = {}
    for series_id, game_id, number, started_at in con.execute(
        "SELECT series_id, game_id, game_number, started_at FROM main_games "
        "ORDER BY series_id, game_number"
    ).fetchall():
        series[series_id].append(
            Game(game_id, number, tuple(picks[game_id]), tuple(drafts[game_id]))
        )
        # A series starts when its first game does, not at the scheduled time.
        starts.setdefault(series_id, started_at)

    rows = [
        (
            series_id,
            c.game_id,
            c.player_id,
            c.champion_id,
            c.prior_games,
            c.is_comfort,
            c.lights_before_game,
            c.lights_at_pick,
        )
        for series_id, games in series.items()
        for c in series_context(series_id, starts[series_id], games, history)
    ]
    with con.appender("pick_context") as appender:
        appender.append_rows(rows)
