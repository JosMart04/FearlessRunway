# FearlessRunway

**See how many games your champion pool has left.**

[![The video of FearlessRunway: the lights of a runway go out, and only 60 are left by Game 5](docs/media/video.png)](https://youtu.be/krUEiUZTxQ4)

**[Live demo](https://fearlessrunway.vercel.app)** · **[Video](https://youtu.be/krUEiUZTxQ4)** · **[How it was built](#how-it-was-built-and-with-which-tools)**

## See it work

In a Fearless Draft series, every champion that gets played is locked for both teams for the rest of the series. FearlessRunway
helps a League of Legends coaching staff plan the whole series instead of one draft at a time: each role is a runway, each
[comfort pick](#what-a-comfort-pick-is) is a light, and the lights go out as champions are played or banned. The 60 of the video is one real
series: the ten players of Team Liquid against LYON, on May 24, 2026, had 123 comfort picks left before Game 1 and 60 before Game 5.

### Who runs out of comfort picks, and in which game?

![Mid of Cloud9 against LYON. LYON's real series loads, the lights go out from Game 1 to Game 5, and the options of Loki go from 7 in every game to 6, 6, 4, 2 and 1](docs/media/game-by-game.gif)

Against LYON's real picks and bans of May 24, 2026, Loki has 6, 6, 4, 2 and 1 comfort picks to choose from, out of 7 in 32 games in this
data (league medians for Mid: 10 comfort picks and 44 games, 19 players). LYON could have drafted differently, so this is a plan to
prepare with, not a prediction.

### Which champions does Loki still have, and which could be ready?

![The champions that Loki played before January 23, 2026, unlit. Azir is marked "Still has it" and Viktor "To practice", and the last two games go from 2 and 1 options to 4 and 3](docs/media/still-has-it.gif)

The data cannot tell, so the app asks the staff: with Azir (10 games of Loki in this data, 8 of the last 200 Mid picks by pros) and
Viktor (3 games, 17 of 200), Game 5 goes from 1 option to 3. Both are example answers: nobody asked Loki.

### What does the opponent repeat, and what changes from Game 3 on?

![Scout with LYON. It banned Seraphine in 34% of the games where it was available, and one click opens the count behind that number, by halves of the season and next to the league](docs/media/scout.gif)

In the LCS 2026, LYON banned Seraphine in 34% of the games where it was available (16 of 47; the league, 10% of 215). Its comfort picks went
from 83% in Game 1 (83 of 100; the league, 76% of 451) to 66% from Game 3 on (69 of 105; the league, 71% of 316).

### What did each player have left, turn by turn, in a real series?

![Replay of Game 1 of Team Liquid against LYON, May 24, 2026. The draft plays turn by turn, and the number of each of the ten players goes down with every pick and ban](docs/media/replay.gif)

Replay uses only what was known on that day, and puts each number next to its games and the median of the league: Josedeodo starts
with 10 comfort picks from 57 games, and the median for Jungle is 10 (36 players, 7 leagues). It does not say why anybody won.

### What goes to the meeting?

![From Runway to the staff sheet: the plan of both teams on one page, the alerts, what to practice and what LYON repeated](docs/media/staff-sheet.gif)

One page to print, save as PDF or copy as text, with who runs short, what to practice and what the opponent repeats, each count with its
sample. Here it has the two example answers: Viktor is to practice, open in all 5 games, with 54 of 872 Mid picks by pros.

## What it does

Version 1.0.0. Everything listed here is in the live demo, which is public and needs no account.

- **Runway:** the ten roles of a series, and how many comfort picks each one has left in every game, or would have left if one is
  spent a game. It says when the opponent often bans a champion of yours, before you pick it. Keep two plans of the same series and
  compare them.
- **A real series to start from:** where the data has a long series of that opponent, one press puts your players in front of its real
  picks and bans. Your side follows one rule and bans nothing.
- **One role, game by game:** the first two images above, for each of the five roles. An unlit champion counts for nothing until the
  staff says *Still has it* or *To practice*.
- **What to practice:** in the panel of each player of your team, up to five champions out of their pool, in which games of
  your plan each one would still be open and who takes it from the others. It counts and orders by a fixed rule, with no score
  and no advice. Mark one, and it lights up, counts in the series and goes to the staff sheet.
- **Scout:** also what the players of the opponent pick, which of your comfort picks it bans and its shortest runway, on the same screen.
  Under it, one line for each other part. The games behind each number are one click away.
- **Lineups:** the players of 2027 with their record, and the champions that only the coach knows about.
- **Replay:** also a way to try a different pick, and *The night before*, which shows how many comfort picks a simple rule expected to
  be left in each game, next to what happened, with its misses.
- **Ghost Draft:** five common picks of the league, to practice against. They are not the picks of that opponent. The real
  one was in the list about 2 of 5 times (852 of 2,120 picks, LCS 2026).
- **Staff sheet:** one for each plan, with the notes of the staff. A link or a file takes the whole plan to another browser.
- **Help:** three steps, the keys, and what the data covers and does not, on every screen.
- **The welcome:** only in the first visit, what the app is for, with the lights of a real series going out game by game. One
  press puts Cloud9 in that series, in the five games of Mid. Help shows it again.

### What a comfort pick is

A **comfort pick** is a champion the player used in at least 2 professional games during the
365 days before the series. Only games played before that series count.

## Run it

You need [Git](https://git-scm.com), [Node.js](https://nodejs.org) 22.12 or newer for the web app,
and [uv](https://docs.astral.sh/uv/) for the data pipeline. uv installs Python 3.14 if it is missing.

```bash
git clone https://github.com/JosMart04/FearlessRunway.git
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
`web/public/champions/` and asks for none, and each name goes back to where it was. The images of this page were recorded without them.

## How it was built, and with which tools

Built for *Sky's The Limit 2026*, the Cloud9 x JetBrains hackathon, Category 2 (League of Legends).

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
- The voice and the music of the video were made with ElevenLabs. The voice is synthetic.

FearlessRunway isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot
Games or anyone officially involved in producing or managing Riot Games properties. Riot Games,
and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
