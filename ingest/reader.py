"""Streams GRID event files without unpacking them to disk."""

import json
from collections.abc import Iterator
from compression import zstd
from pathlib import Path


def read_events(path: Path) -> Iterator[tuple[int, dict]]:
    """Yield (feed session, event) in file order.

    A file normally holds one feed session, but a few hold two recorded days apart.
    Each one opens with `grid-started-feed`.
    """
    session = 0
    with zstd.open(path, "rb") as stream:
        for line in stream:
            if not line.strip():
                continue
            for event in json.loads(line)["events"]:
                if event["type"] == "grid-started-feed":
                    session += 1
                yield max(session, 1), event
