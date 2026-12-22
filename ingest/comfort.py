"""Comfort champions and how many of them are left at each point of a series.

A comfort champion is one the player used in at least two professional games during the
365 days before the series started. Games from that same series, or later ones, never count.
"""

from collections import Counter, defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime, timedelta

WINDOW = timedelta(days=365)
COMFORT_GAMES = 2
MINIMUM_GAMES = 15
"""With fewer games inside the window, a short pool says more about the record than the player."""


@dataclass(frozen=True)
class Appearance:
    """One player on one champion in one game."""

    player_id: str
    champion_id: str
    series_id: str
    played_at: datetime


@dataclass(frozen=True)
class Pick:
    player_id: str
    champion_id: str


@dataclass(frozen=True)
class DraftAction:
    sequence: int
    kind: str
    champion_id: str


@dataclass(frozen=True)
class Game:
    game_id: str
    number: int
    picks: tuple[Pick, ...]
    draft: tuple[DraftAction, ...] = ()


@dataclass(frozen=True)
class PickContext:
    """What a player had available when a champion was picked for them."""

    game_id: str
    player_id: str
    champion_id: str
    prior_games: int
    is_comfort: bool
    lights_before_game: int
    lights_at_pick: int | None
    """None when the draft record is incomplete and the moment of the pick is unknown."""


class History:
    """Every appearance, grouped by player."""

    def __init__(self, appearances: Iterable[Appearance]):
        self._by_player: dict[str, list[Appearance]] = defaultdict(list)
        for appearance in appearances:
            self._by_player[appearance.player_id].append(appearance)

    def champion_games(
        self, player_id: str, start: datetime, series_id: str | None = None
    ) -> Counter[str]:
        """Games per champion in the year before `start`, leaving out `series_id`."""
        return Counter(
            a.champion_id
            for a in self._by_player.get(player_id, ())
            if start - WINDOW <= a.played_at < start and a.series_id != series_id
        )


def comfort_pool(champion_games: Counter[str]) -> frozenset[str]:
    return frozenset(c for c, games in champion_games.items() if games >= COMFORT_GAMES)


def series_context(
    series_id: str, start: datetime, games: Iterable[Game], history: History
) -> list[PickContext]:
    """Walk a series in order, switching off champions as they are played.

    A team picks a champion and its players may then trade, so the turn of the pick comes
    from the draft and the owner is whoever played that champion.
    """
    rows = []
    played: set[str] = set()
    for game in sorted(games, key=lambda g: g.number):
        pick_turn = {a.champion_id: a.sequence for a in game.draft if a.kind == "pick"}
        for pick in game.picks:
            used = history.champion_games(pick.player_id, start, series_id)
            pool = comfort_pool(used)
            left = pool - played
            turn = pick_turn.get(pick.champion_id)
            at_pick = None
            if turn is not None:
                gone = {a.champion_id for a in game.draft if a.sequence < turn}
                at_pick = len(left - gone)
            rows.append(
                PickContext(
                    game_id=game.game_id,
                    player_id=pick.player_id,
                    champion_id=pick.champion_id,
                    prior_games=used.total(),
                    is_comfort=pick.champion_id in pool,
                    lights_before_game=len(left),
                    lights_at_pick=at_pick,
                )
            )
        played |= {pick.champion_id for pick in game.picks}
    return rows
