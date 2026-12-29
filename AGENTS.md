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
- `uv run python -m ingest.practice test`: repeat the measurement behind What to practice. Its rule was fixed before measuring:
  do not tune it.
- `uv run python -m ingest.twice pack <folder>`: write the folder of a second session outside the repository, with the rule of
  `docs/counted-twice.md` and a copy of the eight tables that it names. Without `pack`, run the SQL which that session delivered.
  That SQL is `ingest/counted_twice.sql`, exactly as it was delivered: do not write it, edit it or tune it. If a change of the
  engine changes a number of the example or of the welcome, the rule is looked at first, and a second session counts again.
- `uv run python -m ingest.report`: compare the database with the reference numbers.
- `uv run pytest` and `uv run ruff check .`: run before every commit.

In `web/`:
- `npm ci`: install dependencies.
- `npm run dev`: copy the exported data, if there is any, and start the app. Without data it shows invented teams.
- `npm run typecheck`, `npm run lint` and `npm test`: run before every commit.
- `npm run test:e2e`: main path in a browser at 1440 and 390 px, always on the invented teams.
- `npx playwright test -c playwright.browsers.config.ts --project=firefox-desktop`: the same tests in another browser. Also
  `firefox-phone`, `webkit-desktop` and `webkit-phone`. Always one browser at a time. See "Other browsers".
- `VITE_CHAMPION_ART=on npm run dev` (or `build`): the pictures of the champions, which `npm run art` copies from Data Dragon
  to `web/public/champions/`. Off by default and never in git. Any build without it deletes them from that folder.
- `npm run share`, after `npm run build` with the match data: draw `public/share.png`, what a link to the app shows, from the
  welcome. Repeat it if the welcome or its series changes.

To publish, from `web/`, and only when the developer says so. The repository is not connected to Vercel:
- `vercel build --prod`: build locally. It fails without the match data. Close `npm run preview` and `npm run dev` first: it installs
  the dependencies again, and on Windows a file in use stops it halfway.
- `npm run deploy:check`: remove local paths from the output, list every file and field, and stop on a leak.
  `config/published-fields.json` is the only list of fields that may be published. It also stops on pictures of champions:
  only the developer adds `-- --champion-art`. And it counts our players' numbers in the example, and the totals of the welcome,
  again in SQL. A difference, or a count that cannot be made, stops it: it needs `derived/runway.duckdb` with no other program
  connected, `ingest/counted_twice.sql` and Node.js 22.18 or newer, so it only passes on the computer with the data.
  `npm run count:check` does that part alone, and with `-- ../derived/web` on the files of the export.
- With the pictures, as the developer decided for the live demo: `VITE_CHAMPION_ART=on vercel build --prod`, and then
  `npm run deploy:check -- --champion-art`. To take them away: `VITE_CHAMPION_ART=off vercel build --prod`, `npm run deploy:check`
  without anything else, which stops if one is left, and publish. `/champions/ahri.webp` has to answer 404.
- `vercel deploy --prebuilt --prod`: upload that output and nothing else. Set `GIT_DIR` to a folder that
  does not exist, so the CLI attaches no commit data.
- `npm run check:live -- <url>`: open the published app without a session and compare it with the build.
  Run it first thing after publishing: it writes the times of every file of every visit, and the network log of the
  first one, to `node_modules/.tmp/live`. That log has addresses of this computer: never commit or publish it.

`STL_DATA_DIR` defaults to `../stl-hackathon-2026-grid-starter`. Set it explicitly when
working from a git worktree, where that relative path does not resolve.

## Other browsers
Install them once, from `web/`: `PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright install firefox webkit`. That variable keeps the
browsers of other projects. Run the tests of what you change, not all of them, and write their names as `e2e/art`: a name alone is looked
for in the whole path, folders included. WebKit on Windows is not Safari: what depends on the
fonts, controls, clipboard or touch of the system has to be seen on an iPhone or a Mac.

These fail because of the test browser or of the hurry of the test, and say nothing of the app. Do not relax them:
- Both: everything that makes a PDF (`flightplan`, `link`), which only Chromium can; `link` tests that reload while a part is
  still arriving, or read what is saved a moment too soon; some of `replay`, which move the clock of the page by hand.
- Firefox: the tests of a phone that set again the size of the screen (`fonts`), which wait forever; `fonts` in Scout, by one pixel.
- WebKit: a click does not leave the focus on a button, nor Tab go to links, as in Safari (`help`, `welcome`); `usability` asks
  who has the focus one millisecond too soon; `help` misses a column by a rounding, and `to-practice` "KryRa against Cloud9 at 1440 x
  900" its last line, by a third of a pixel; `fonts`, because it does not say that a font
  is on its way, and on Windows it does not find "Arial Bold" by its name.

These fail because of the app, and are in the pending list: `actions` "after coming from Scout with the mouse" and `scout`
"the map can be read without a pointer" in Firefox, and `link` "a link pasted in a tab" in WebKit.

## Workflow
- Check current docs before adding or using a library.
- Series rules live in `web/src/engine` as pure TypeScript with unit tests.
- If a reference number does not match, investigate and report; do not edit the test to pass.
- Verify UI work with screenshots at 1440px and 390px.
- Small commits. After each phase, add an entry to `AI_SHOWCASE.md`.
