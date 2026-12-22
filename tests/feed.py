"""Builds invented GRID-style feeds. No name, ID or number here comes from real matches."""

import json
from compression import zstd

from ingest.extract import CONTROL_WARD

BLUE, RED = "team-blue", "team-red"


def player(player_id, *, x=None, y=None, lane=None, jungle=None):
    state = {"id": player_id}
    if x is not None:
        state["position"] = {"x": x, "y": y}
    if lane is not None:
        state["unitKills"] = [{"unitName": "minion", "count": lane}]
        if jungle:
            state["unitKills"].append({"unitName": "neutralMinion", "count": jungle})
    return state


def draft(*champions, kind="pick"):
    return [
        {
            "sequenceNumber": number,
            "type": kind,
            "drafter": {"id": BLUE if number % 2 else RED, "type": "team"},
            "draftable": {"id": champion, "type": "character"},
        }
        for number, champion in enumerate(champions, start=1)
    ]


def game(game_id="game-1", second=0, players=(), actions=None):
    state = {
        "id": game_id,
        "clock": {"currentSeconds": second},
        "teams": [{"id": BLUE, "players": list(players)}],
    }
    if actions is not None:
        state["draftActions"] = actions
    return state


def state_event(*games, full, kind="game-set-clock"):
    return {
        "type": kind,
        "includesFullState": full,
        "seriesState": {"games": list(games)},
        "seriesStateDelta": {"games": [{"id": games[-1]["id"]}] if games else []},
    }


def player_event(kind, player_id, target, *, second, game_id="game-1", position=(100, 200)):
    in_game = {"id": player_id}
    if position:
        in_game["position"] = {"x": position[0], "y": position[1]}
    return {
        "type": kind,
        "includesFullState": False,
        "actor": {"id": player_id, "state": {"teamId": BLUE, "game": in_game}},
        "target": {"id": target},
        "seriesState": {"games": [game(game_id, second)]},
        "seriesStateDelta": {"games": [{"id": game_id}]},
    }


def ward_event(kind, player_id="p1", **kwargs):
    return player_event(kind, player_id, CONTROL_WARD, **kwargs)


def write_feed(path, *events):
    lines = [json.dumps({"sequenceNumber": n, "events": [e]}) for n, e in enumerate(events, 1)]
    with zstd.open(path, "wt", encoding="utf-8") as stream:
        stream.write("\n".join(lines) + "\n")
    return path
