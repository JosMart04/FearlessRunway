# FearlessRunway — agent guide

Series-level Fearless Draft planner for League of Legends coaching staff.
Python 3.14 + DuckDB (`ingest/`), React + TypeScript + Vite (`web/`).
If `MASTER.md` exists locally, it is the source of truth: read the sections relevant to your task.

## Hard rules
- NEVER commit match data or anything derived that contains it (.zst, .jsonl, .duckdb,
  .parquet, copies of meta/). Data lives outside the repo at `STL_DATA_DIR`.
- NEVER commit `MASTER.md`. Never use `git add -A`; stage files by name.
- Repo fixtures are synthetic. Tests on real data are skipped when `STL_DATA_DIR` is missing.
- Join by GRID IDs, never by names. Trim names before display.
- Every number shown in the UI carries its sample size and league baseline.
- Describe, don't claim causation. No "why X lost" copy.
- The public demo ships aggregates and draft records only, never raw GRID events or coordinate lists.
- No team, league or Riot logos. Champion art stays behind `VITE_CHAMPION_ART`; the UI must look finished with it on or off.
- UI copy, code, comments, commits and public docs are in English.

## Commands
- `git config core.hooksPath .githooks`: enable the data-blocking hook, once per clone.
- `uv sync`: install dependencies.
- `uv run python -m ingest`: build `derived/runway.duckdb` from the data clone and export `derived/web/*.json`.
- `uv run python -m ingest.export`: repeat only the export for the web app.
- `uv run python -m ingest.parity`: write the local files that `npm test` compares the web engine with.
- `uv run python -m ingest.ghost test`: repeat the test of Ghost Draft. Its rule and numbers are fixed: do not tune them.
- `uv run python -m ingest.lookahead test`: repeat the test of Look ahead, and `ages` the one by days without games. The rule
  and its limit of 30 days are fixed: do not tune them.
- `uv run python -m ingest.report`: compare the database with the reference numbers.
- `uv run pytest` and `uv run ruff check .`: run before every commit.

In `web/`:
- `npm ci`: install dependencies.
- `npm run dev`: copy the exported data, if there is any, and start the app. Without data it shows invented teams.
- `npm run typecheck`, `npm run lint` and `npm test`: run before every commit.
- `npm run test:e2e`: main path in a browser at 1440 and 390 px, always on the invented teams.
- `VITE_CHAMPION_ART=on npm run dev` (or `build`): the pictures of the champions, which `npm run art` copies from Data Dragon
  to `web/public/champions/`. Off by default and never in git. Any build without it deletes them from that folder.
- `npm run share`, after `npm run build` with the match data: draw `public/share.png`, what a link to the app shows, from the
  welcome. Repeat it if the welcome or its series changes.

To publish, from `web/`, and only when the developer says so. The repository is not connected to Vercel:
- `vercel build --prod`: build locally. It fails without the match data.
- `npm run deploy:check`: remove local paths from the output, list every file and field, and stop on a leak.
  `config/published-fields.json` is the only list of fields that may be published. It also stops on pictures of champions:
  only the developer adds `-- --champion-art`.
- `vercel deploy --prebuilt --prod`: upload that output and nothing else. Set `GIT_DIR` to a folder that
  does not exist, so the CLI attaches no commit data.
- `npm run check:live -- <url>`: open the published app without a session and compare it with the build.
  Run it first thing after publishing: it writes the times of every file of every visit, and the network log of the
  first one, to `node_modules/.tmp/live`. That log has addresses of this computer: never commit or publish it.

`STL_DATA_DIR` defaults to `../stl-hackathon-2026-grid-starter`. Set it explicitly when
working from a git worktree, where that relative path does not resolve.

## Workflow
- Check current docs before adding or using a library.
- Series rules live in `web/src/engine` as pure TypeScript with unit tests.
- If a reference number does not match, investigate and report; do not edit the test to pass.
- Verify UI work with screenshots at 1440px and 390px.
- Small commits. After each phase, add an entry to `AI_SHOWCASE.md`.
