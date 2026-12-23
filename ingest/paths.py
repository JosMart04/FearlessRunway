"""Where the licensed data lives and where derived files go."""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATABASE = ROOT / "derived" / "runway.duckdb"
WEB_DATA = ROOT / "derived" / "web"
"""Files for the web app. Everything in this folder may be published with the demo."""
PARITY = ROOT / "derived" / "parity" / "lcs-2026.json"
"""Local check only: never copied to the web app."""
GHOST_PARITY = ROOT / "derived" / "parity" / "ghost.json"
"""The same, for the lists of Ghost Draft."""
LOOK_AHEAD_PARITY = ROOT / "derived" / "parity" / "look-ahead.json"
"""The same, for what is usually left in each game."""
SCOUT_TABLE = ROOT / "derived" / "scout" / "tendencies.md"
"""Every pattern checked, for review. Never copied to the web app."""
LINEUPS = ROOT / "config" / "lineups-2027.json"
REPLAYS = ROOT / "config" / "replays.json"
"""Real series that the Replay screen can show."""
CHAMPIONS = ROOT / "config" / "champions.json"
"""Names of every champion of the game, also those without games in the data."""

DATASET_NAME = "stl-hackathon-2026-grid-starter"
REQUIRED = ("lol/series.csv", "meta/games.csv")


class DataNotFoundError(Exception):
    """The licensed dataset is not where we expect it."""


def data_dir() -> Path:
    """Folder with the official data clone. It must live outside this repository."""
    configured = os.environ.get("STL_DATA_DIR")
    folder = Path(configured) if configured else ROOT.parent / DATASET_NAME
    missing = [name for name in REQUIRED if not (folder / name).exists()]
    if missing:
        raise DataNotFoundError(
            f"Match data not found in {folder} (missing {', '.join(missing)}). "
            "Clone it next to this project as the README explains, or set STL_DATA_DIR."
        )
    return folder.resolve()
