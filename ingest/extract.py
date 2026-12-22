"""Reduces one series feed to the few rows the project needs, in a single pass."""

from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field

# The feed identifies the item by ID and does not always include its name.
CONTROL_WARD = "7b101664-c419-37d5-94a8-7f6143c2bce6"

OBJECTIVES = {
    "player-completed-slayDragon": "dragon",
    "player-completed-slayVoidGrub": "void_grub",
    "player-completed-slayRiftHerald": "rift_herald",
    "player-completed-slayBaron": "baron",
}

# Laning phase: players have reached their lane and rarely leave it.
LANING_SECONDS = range(90, 481)


@dataclass
class SeriesExtract:
    """Rows ready for the database. Every row starts with (series_id, session, game_id)."""

    draft_actions: list[tuple] = field(default_factory=list)
    objectives: list[tuple] = field(default_factory=list)
    control_wards: list[tuple] = field(default_factory=list)
    player_games: list[tuple] = field(default_factory=list)


def extract_series(series_id: str, events: Iterable[tuple[int, dict]]) -> SeriesExtract:
    """Extract drafts, objectives, Control Wards and what role inference needs."""
    result = SeriesExtract()
    drafts: dict[tuple, list[dict]] = {}
    farm: dict[tuple, dict[str, tuple[int, int]]] = defaultdict(dict)
    tracks: dict[tuple, dict[str, dict[int, tuple[float, float]]]] = defaultdict(
        lambda: defaultdict(dict)
    )

    for session, event in events:
        games = (event.get("seriesState") or {}).get("games") or []

        for game in games:
            second = _second(game)
            if second in LANING_SECONDS:
                for player in _players(game):
                    if position := player.get("position"):
                        tracks[session, game["id"]][player["id"]][second] = (
                            position["x"],
                            position["y"],
                        )

        # Partial states may omit a game or a field, so only full ones are trusted here.
        if event.get("includesFullState"):
            for game in games:
                key = (session, game["id"])
                actions = game.get("draftActions") or []
                if len(actions) > len(drafts.get(key, ())):
                    drafts[key] = actions
                for player in _players(game):
                    if "unitKills" in player:
                        farm[key][player["id"]] = _farm(player["unitKills"])

        kind = event["type"]
        if kind in OBJECTIVES:
            result.objectives.append(
                (*_moment(series_id, session, event), OBJECTIVES[kind], *_actor(event))
            )
        elif kind == "player-lost-item" and event["target"]["id"] == CONTROL_WARD:
            position = event["actor"]["state"]["game"].get("position") or {}
            result.control_wards.append(
                (
                    *_moment(series_id, session, event),
                    *_actor(event),
                    position.get("x"),
                    position.get("y"),
                )
            )

    for (session, game_id), actions in drafts.items():
        for action in actions:
            result.draft_actions.append(
                (
                    series_id,
                    session,
                    game_id,
                    int(action["sequenceNumber"]),
                    action["type"],
                    action["drafter"]["id"],
                    action["draftable"]["id"],
                )
            )

    for key in farm.keys() | tracks.keys():
        session, game_id = key
        for player_id in farm[key].keys() | tracks[key].keys():
            lane, jungle = farm[key].get(player_id, (None, None))
            x, y = _mean_position(tracks[key][player_id])
            result.player_games.append((series_id, session, game_id, player_id, lane, jungle, x, y))
    result.player_games.sort()
    return result


def _players(game: dict) -> Iterable[dict]:
    for team in game.get("teams") or []:
        yield from team.get("players") or []


def _second(game: dict) -> int | None:
    return (game.get("clock") or {}).get("currentSeconds")


def _moment(series_id: str, session: int, event: dict) -> tuple:
    """Which game the event changed, and when."""
    game_id = event["seriesStateDelta"]["games"][0]["id"]
    game = next((g for g in event["seriesState"]["games"] if g["id"] == game_id), {})
    return series_id, session, game_id, _second(game)


def _actor(event: dict) -> tuple[str, str]:
    return event["actor"]["id"], event["actor"]["state"]["teamId"]


def _farm(unit_kills: list[dict]) -> tuple[int, int]:
    counts = {entry["unitName"]: entry["count"] for entry in unit_kills}
    return counts.get("minion", 0), counts.get("neutralMinion", 0)


def _mean_position(track: dict[int, tuple[float, float]]) -> tuple[float | None, float | None]:
    if not track:
        return None, None
    return (
        sum(x for x, _ in track.values()) / len(track),
        sum(y for _, y in track.values()) / len(track),
    )
