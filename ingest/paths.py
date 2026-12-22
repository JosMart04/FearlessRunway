"""Where the licensed data lives and where derived files go."""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATABASE = ROOT / "derived" / "runway.duckdb"
LINEUPS = ROOT / "config" / "lineups-2027.json"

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
