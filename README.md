# FearlessRunway

**See how many games your champion pool has left.**

In a Fearless Draft series, every champion that gets played is locked for both teams for the
rest of the series. FearlessRunway helps a League of Legends coaching staff plan the whole
series instead of one draft at a time: each role is a runway, each comfort champion is a light,
and the lights go out as champions are played or banned.

**Live demo:** <https://fearlessrunway.vercel.app>. It is public and needs no account.

Built for *Sky's The Limit 2026*, the Cloud9 x JetBrains hackathon, Category 2 (League of Legends).

> **Status:** in development. The data pipeline, the series planner (Runway) and the opponent report
> (Scout) work; more screens follow. The live demo may be a phase behind this repository.

## Run it

You need [Git](https://git-scm.com), [Node.js](https://nodejs.org) 22.12 or newer for the web app,
and [uv](https://docs.astral.sh/uv/) for the data pipeline. uv installs Python 3.14 if it is missing.

```bash
git clone <this repository>
cd FearlessRunway
git config core.hooksPath .githooks   # blocks match data from being committed
cd web
npm ci
npm run dev                           # open the address it prints
```

Without the match data the app opens with two invented teams and says so on the screen.
Everything else works the same way.

### With the official match data

The data is licensed to hackathon participants and is **not** part of this repository.
Clone it next to this folder, never inside it. From the folder of this repository:

```bash
cd ..
git clone --filter=blob:none --sparse https://github.com/cloud9esports/stl-hackathon-2026-grid-starter.git
git -C stl-hackathon-2026-grid-starter sparse-checkout set lol meta
cd FearlessRunway
uv sync
uv run python -m ingest               # builds derived/runway.duckdb and the files of the web app
uv run python -m ingest.report        # compares it with the reference numbers
cd web
npm run dev                           # copies those files and opens with the real teams
```

If your copy lives somewhere else, point the `STL_DATA_DIR` environment variable at it.

### Tests

Also from the folder of this repository:

```bash
uv sync
uv run pytest                         # data pipeline, on invented data
cd web
npm test                              # series rules and texts
npx playwright install chromium       # once
npm run test:e2e                      # the main path in a browser, at 1440 and 390 px
```

With the match data, `uv run python -m ingest.parity` writes a local file with real drafts. `npm test`
then also compares the series rules in TypeScript with the same count made in Python.

## How it works

1. `ingest/` streams the compressed match files, without unpacking them to disk.
2. It rebuilds drafts, player roles, early objectives and Control Ward placements.
3. The result goes to a local DuckDB file that git ignores.
4. A small export goes to the web app: champion pools, what each team repeats with the date, opponent,
   game and result behind every number, and Control Wards counted in 100 coarse squares. No raw events
   and no coordinates. The only timings are the average minute of three early objectives, rounded to
   half a minute, and three wide stretches of the game for the wards.
5. `web/src/engine` holds the rules of the series as plain TypeScript, and the screen draws them.
6. The live demo is built on the developer's computer, where the match data is, and uploaded as static
   files. The host is not connected to this repository. A check lists every file and field first, and
   stops on anything outside `config/published-fields.json`.

How Scout decides what counts as a tendency, how much of it can be luck, and its limits are in
[docs/methodology.md](docs/methodology.md).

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
