# FearlessRunway

**See how many games your champion pool has left.**

In a Fearless Draft series, every champion that gets played is locked for both teams for the
rest of the series. FearlessRunway helps a League of Legends coaching staff plan the whole
series instead of one draft at a time: each role is a runway, each comfort champion is a light,
and the lights go out as champions are played or banned.

**Live demo:** <https://fearlessrunway.vercel.app>. It is public and needs no account.

Built for *Sky's The Limit 2026*, the Cloud9 x JetBrains hackathon, Category 2 (League of Legends).

> **Status:** version 1.0.0. Everything listed below is in the live demo.

## What it does

- **Runway:** plan a whole series and see how many comfort picks each role has left in every game, and how many would be
  left if one is spent a game. It says when the opponent often bans a champion of yours, before you pick it. Keep two plans
  of the same series and compare them.
- **A real series to start from:** where the data has a long series of that opponent, one press puts your players in front of
  its real picks and bans, like the ones of LYON on May 24, 2026. Your side follows one rule and bans nothing. LYON could have
  drafted differently, and the app says so.
- **One role, game by game:** a role of yours and the same one of the opponent, in the five games at once. Each champion is a
  column that goes dark when it is spent, and each game says how many your player has to choose from.
- **Which of these does Loki still have?** What a player used before the last 365 days is there too, unlit, with its games and the
  last date in this data. It counts for nothing until the staff says *Still has it* or *To practice*.
- **What to practice:** in the panel of each player of your team, up to five champions out of their pool, in which games of
  your plan each one would still be open and who takes it from the others. It counts and orders by a fixed rule, with no score
  and no advice. Mark one, and it lights up, counts in the series and goes to the staff sheet.
- **Scout:** in one screen, what goes to the meeting: what pick/ban tendencies repeat most often for the opponent, how its
  draft strategy shifts in a Fearless Draft Game 3, 4, or 5, what its players pick, which of your comfort picks it bans and
  its shortest runway. Under it, one line for each other part. The games behind each number are one click away.
- **Lineups:** the players of 2027 with their record, and the champions that only the coach knows about.
- **Replay:** a real series turn by turn, with only what was known on that day, and a way to try a different pick. *The
  night before* shows how many comfort picks a simple rule expected to be left in each game, next to what happened, with
  its misses.
- **Ghost Draft:** five common picks of the league, to practice against. They are not the picks of that opponent. The real
  one was in the list about 2 of 5 times (852 of 2,120 picks, LCS 2026).
- **Staff sheet:** the plan on one page, to print, save as PDF or copy as text.
- **Help:** three steps, the keys, and what the data covers and does not, on every screen.
- **The welcome:** only in the first visit, what the app is for, with the lights of a real series going out game by game. One
  press puts Cloud9 in that series, in the five games of Mid. Help shows it again.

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
npm run test:e2e                      # the main path in a browser, from 390 to 1920 px
```

With the match data, `uv run python -m ingest.parity` writes local files with real drafts. `npm test`
then also compares the series rules and the list of Ghost Draft in TypeScript with the ones made in Python.
`uv run python -m ingest.ghost test` repeats the test of that list, and `uv run python -m ingest.lookahead test` the one of
the rule of the night before.

## How it works

1. `ingest/` streams the compressed match files, without unpacking them to disk.
2. It rebuilds drafts, player roles, early objectives and Control Ward placements.
3. The result goes to a local DuckDB file that git ignores.
4. A small export goes to the web app: champion pools, what each team repeats with the date, opponent,
   game and result behind every number, and Control Wards counted in 100 coarse squares. No raw events
   and no coordinates. The players without a spot travel in files of their own, which only Lineups and Scout ask for.
   Three real series, as public draft records with who won, come after the first lights: Replay, the example and the
   welcome use them.
   The only timings are the average minute of three early objectives, rounded to
   half a minute, and three wide stretches of the game for the wards.
5. `web/src/engine` holds the rules of the series as plain TypeScript, and the screen draws them.
6. The live demo is built on the developer's computer, where the match data is, and uploaded as static
   files. The host is not connected to this repository. A check lists every file and field first, and
   stops on anything outside `config/published-fields.json`. It also counts our players' numbers in the example, and the
   totals of the welcome, a second time in SQL, and stops if one differs.

What the data covers, how Scout decides what counts as a tendency, how much of it can be luck, what First Selection can and
cannot say, how Ghost Draft was tested, how Look ahead was and where it failed, what Replay knows, how the example with
a real series is filled, what is counted twice, and how the notes of a coach stay apart from the record are in
[docs/methodology.md](docs/methodology.md). [docs/usability.md](docs/usability.md) checks the app against the heuristics of
Nielsen and the golden rules of Shneiderman, with what failed, what was fixed and what is still open.

### What a coach writes

The data does not know every player. In Lineups, or on an empty runway, a coach adds the champions they know
somebody plays, removes or highlights others, and changes who plays in each spot. Those lights are diamonds. They
count as options, and never change a percentage, a sample or a median.

All of it, both plans of the series and the staff notes are saved only in that browser, under one key. Another one says that the
welcome was closed, and nothing else is kept. There is no account, server, cookie or
analytics. It can be saved as a file and opened in another browser. The app checks the size, the version and
every field of that file first, and changes nothing if one is wrong.

*Copy link*, in Lineups and on the staff sheet, puts the same work in an address, compressed, after the `#`. Browsers
do not send that part to any server, but the link carries the whole plan, staff notes included: anyone who has it can
read it. Whoever opens it gets a copy, after the same checks as a file. If that browser already has work of its own, the app
asks before replacing it, and offers to save it to a file first.

`config/champions.json` has the name of every champion of the game. The ones without games in the data can still
be added, picked and banned. Add new names there when Riot releases a champion.

### Pictures of the champions

The live demo shows the square pictures of [Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon), which Riot lets
other developers use. There are no logos, no splash art and no map of Riot. FearlessRunway is registered in the developer portal
of Riot, and its review is pending.

In this repository they are off, and the app is complete without them. `VITE_CHAMPION_ART=on npm run dev` turns them on in your own
copy: they are downloaded once, made smaller, and served by the app itself, so no visit goes to another server. They are never
in git.

To turn them off again, build without that variable, or with `VITE_CHAMPION_ART=off`. That build deletes them from
`web/public/champions/` and asks for none, and each name goes back to where it was.

A **comfort pick** is a champion the player used in at least 2 professional games during the
365 days before the series. Only games played before that series count.

## How it was built, and with which tools

One developer directs and reviews. Claude Code, running inside **JetBrains Air**, writes most of the code. A shorter version of
the story, with what went wrong, is at the top of [AI_SHOWCASE.md](AI_SHOWCASE.md).

| Tool | What it did here | What the developer decided | Commit |
|---|---|---|---|
| **JetBrains Air**, with Claude Code | Committed the rule of *Look ahead* before running its test. With 100 days without games it lost to a simple subtraction, and the work stopped | The rule stays as it was. The app uses it only with games of 30 days or less, and says so on the screen | `e78525e`, `48297a8` |
| **Air Code Review** | The developer's comments on lines of a diff | To ask for the exact fraction behind a reference number. It was 481 of 914, so 53% and not 52%, and the reason had to be written next to it | `b240c60`, `7260e42` |
| **Junie**, in Air worktrees of its own | Read the code twice, changing nothing, and found 8 and 10 faults. One could lose both saved plans | To fix the 18, each with a test that failed first | `33d4689`, `f08f109` |
| **Air**, with two Claude Code sessions | One wrote the counts of the app. The other was given only the rule, the source tables and the answers to its four questions, and wrote them again in SQL | That a number that differs stops the publication. The answers, with the help of the advisor | `762cfbf` |
| **PyCharm**, Database tool | Opens the same database that the app is exported from | That one result by role is a hint to look into, and not a headline: its two columns hold different players | `3cf5037`, `e79c567` |
| **PyCharm**, run configurations and debugger | Build the database, compare it with the reference numbers, and stop inside the reader of the match files | To share them with whoever clones the repository | `b881cbb` |

[docs/counted-twice.md](docs/counted-twice.md) is the rule that the other session received, with what it asked at the end. `npm run
deploy:check` runs its SQL and compares the result, row by row, with what the app is about to publish. Both sessions use the same model, so this is a
cross-check and not a proof.

## Licenses and credits

- The code is released under the [MIT License](LICENSE).
- That license does **not** cover the match data, which stays under its
  [own proprietary license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md).
- Match data provided by GRID.

FearlessRunway isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot
Games or anyone officially involved in producing or managing Riot Games properties. Riot Games,
and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
