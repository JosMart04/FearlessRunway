"""Infers roles, which the feed does not record.

Per game: the jungler takes the most jungle camps, the support takes the fewest lane
minions, and the other three are told apart by where they stand during the laning phase.
A single game can be misread (lane swaps, roaming), so the role shown for a player is
always the most frequent one across their games.
"""

from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass

ROLES = ("top", "jungle", "mid", "bot", "support")


@dataclass(frozen=True)
class PlayerGame:
    player_id: str
    lane_minions: int | None
    jungle_minions: int | None
    x: float | None
    y: float | None


def team_roles(team: list[PlayerGame]) -> dict[str, str]:
    """Roles for the five players of one team in one game, or nothing if unsure."""
    if len(team) != 5 or any(p.lane_minions is None or p.jungle_minions is None for p in team):
        return {}

    jungler = max(team, key=lambda p: p.jungle_minions)
    others = [p for p in team if p is not jungler]
    support = min(others, key=lambda p: p.lane_minions)
    roles = {jungler.player_id: "jungle", support.player_id: "support"}

    laners = [p for p in others if p is not support]
    if all(p.x is not None and p.y is not None for p in laners):
        # Top lane hugs the upper-left corner, bot lane the lower-right one.
        laners.sort(key=lambda p: p.y - p.x, reverse=True)
        roles |= {p.player_id: role for p, role in zip(laners, ("top", "mid", "bot"), strict=True)}
    return roles


def usual_role(game_roles: Iterable[str]) -> str | None:
    """The most frequent role. Ties go to the first one in map order, so runs agree."""
    counts = Counter(game_roles)
    if not counts:
        return None
    return max(ROLES, key=lambda role: counts[role])
