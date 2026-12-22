# FearlessRunway

**See how many games your champion pool has left.**

In a Fearless Draft series, every champion that gets played is locked for both teams for the
rest of the series. FearlessRunway helps a League of Legends coaching staff plan the whole
series instead of one draft at a time: each role is a runway, each comfort champion is a light,
and the lights go out as champions are played or banned.

Built for *Sky's The Limit 2026*, the Cloud9 x JetBrains hackathon, Category 2 (League of Legends).

> **Status:** in development. The data pipeline comes first; the web app follows.

## Run it

You need [Git](https://git-scm.com) and [uv](https://docs.astral.sh/uv/). uv installs Python 3.14 if it is missing.

```bash
git clone <this repository>
cd FearlessRunway
git config core.hooksPath .githooks   # blocks match data from being committed
uv sync
uv run pytest                         # uses invented data only
```

### With the official match data

The data is licensed to hackathon participants and is **not** part of this repository.
Clone it next to this folder, never inside it:

```bash
cd ..
git clone --filter=blob:none --sparse https://github.com/cloud9esports/stl-hackathon-2026-grid-starter.git
git -C stl-hackathon-2026-grid-starter sparse-checkout set lol meta
cd FearlessRunway
uv run python -m ingest               # builds derived/runway.duckdb
uv run python -m ingest.report        # compares it with the reference numbers
```

If your copy lives somewhere else, point the `STL_DATA_DIR` environment variable at it.

## How it works

1. `ingest/` streams the compressed match files, without unpacking them to disk.
2. It rebuilds drafts, player roles, early objectives and Control Ward placements.
3. The result goes to a local DuckDB file that git ignores.

A **comfort pick** is a champion the player used in at least 2 professional games during the
365 days before the series. Only games played before that series count.

## Licenses and credits

- The code is released under the [MIT License](LICENSE).
- That license does **not** cover the match data, which stays under its
  [own proprietary license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md).
- Match data provided by GRID.

FearlessRunway isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot
Games or anyone officially involved in producing or managing Riot Games properties. Riot Games,
and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
