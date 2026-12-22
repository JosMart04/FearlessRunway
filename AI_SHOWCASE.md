# How AI tools built FearlessRunway

One developer directs the work and reviews the result. Most of the code is written by Claude
Code, running as an agent inside JetBrains Air. This log is updated after every phase and
includes what went wrong.

A second Claude Code session, limited to reading, advises the developer. It reviews plans, diffs
and screenshots, tries the running app and drafts review messages. The developer decides what to
send. In this log, "the agent" is the session that writes the code.

In the screenshots, black boxes cover the developer's Windows user name.

## Phase 0 · Foundations (December 22, 2026)

**Tools:** JetBrains Air running Claude Code, PyCharm project files.

**Delegated:** repository setup, protection of the licensed data, project documents, tooling.

**Result:** a pre-commit hook that rejects match data by path, extension, size and content. It was
tried against forced and renamed files before the first commit existed, and 22 tests repeat that
check in a throwaway repository.

**Directed by the developer:** the agent first had to present a plan without building anything.
Its review of the project brief found a draft total that did not add up and a headline figure
inflated by missing 2025 history. The developer checked both, corrected the brief, and sent the
plan back with ten changes before approving it.

**What went wrong:** the data download ran at 215 KB/s. The agent stopped its own clone and fetched
the same Git objects over ten connections, which took about two minutes. On the way, one of its
checks (`git ls-tree -l`) started downloading files one by one and had to be stopped too.

**Screenshots:**

The Air session after the plan was approved, starting with the data protection:

![JetBrains Air with a Claude Code session open: the plan is approved and the agent tests the hook that blocks match data before the first commit](docs/showcase/phase-0-air-session.png)

The hook rejecting a data file that was added by force:

![PyCharm terminal where git commit is blocked because prueba.zst has a data file extension](docs/showcase/phase-0-hook-blocks-data.png)

## Phase 1 · Data pipeline (December 22, 2026)

**Tools:** JetBrains Air running Claude Code, PyCharm run configurations, DuckDB.

**Delegated:** streaming 745 compressed series into DuckDB, inferring roles, counting how many
comfort champions each player has left, and comparing everything with known results.

**Result:** one command builds the database in about half a minute, and a second run produces
identical tables. The agent wrote its calculation without opening the developer's earlier
analysis, so the match is an independent check. In the 22 series that reached Game 5, players with
40 or more prior games chose a comfort champion 85% of the time in Game 1 and 63% in Game 5.

**Findings along the way:**

- `rosters.csv` lists substitutes who did not play, some of them marked as active.
- One draft belongs to a game that was rolled back and replayed, so no calculation uses it.
- PyCharm's DuckDB driver cannot open the 2.0 file format. The database is written in the 1.5
  format and was opened with DuckDB 1.5.2 to confirm it.
- LYON's 2027 support, Impact, has 99 games on record and top as the usual role: the per-game
  rule says top in 86 of them. Those comfort champions say nothing about the new role, so the
  developer decided that this runway starts empty until a coach fills it. The history stays on
  record, labelled as top.

**What went wrong:** four figures did not match at first. Two were counting a slightly different
set of games than the reference and were aligned with its documented meaning. One reference
had been rounded down to 52% when the exact value is 481 of 914 picks, 52.63%, and another
included games marked invalid. The agent left the first test failing and reported both. The
developer asked for the exact fraction, which also exposed a wrong percentage in this log, and
then approved correcting the two references.

**Screenshots:**

The whole database built from a shared PyCharm run configuration:

![PyCharm Run window showing the row count of each table and the database ready in 33 seconds](docs/showcase/phase-1-build-database.png)

The debugger stopped inside the reader. The capture is cropped to leave out raw match data:

![PyCharm debugger paused in read_events, with the path of a compressed match file, the session number and the open Zstandard stream](docs/showcase/phase-1-debugger.png)

An aggregate query in PyCharm's Database tool: comfort picks by role in Game 1 and in Games 4 and
5. It counts every series, and only some reach Games 4 and 5, so the two columns do not compare
the same players. The wider drop for mid is a hint to look into, not a headline:

![PyCharm Database console with a query and its result: comfort picks by role in Game 1 and in Games 4 and 5, with mid falling from 86 to 56 percent](docs/showcase/phase-1-database-query.png)

**Review comments in Air, and the commits that resolved them:**

The developer asked for the exact fraction behind a reference value. Resolved in `b240c60`:

![Air Code Review comment on reference.py line 206: the bucket for 4 comfort champions should be 53, not 52, with a request to show the exact fraction and explain the reason](docs/showcase/phase-1-review-comment-curve.png)

The developer then asked for the reason to be written next to the corrected value. Resolved in
`7260e42`:

![Air Code Review comment on reference.py line 213: add a short comment with the reason, 481 of 914 or 52.63 percent, so nobody reads it as a test changed to pass](docs/showcase/phase-1-review-comment-reason.png)

## Phase 2 · Series engine and runway (December 22, 2026)

**Tools:** JetBrains Air running Claude Code, React, TypeScript, Vite, Vitest, Playwright.

**Delegated:** the export for the web app, the rules of a Fearless series in plain TypeScript, the
Runway screen, and an invented matchup for anyone who clones the repository without the data.

**Result:** a coach places a pick, and its light goes out for both teams in every game that
follows. The rules were written and tested before the screen. As an independent check, the
TypeScript engine and the Python pipeline counted the comfort champions left at each of the 2,120
picks of the 75 LCS 2026 series, and every count matched. On the production build with the example
series loaded, the median time from the click to the updated page was 8 ms (24 clicks, 13 ms at
most). The app data is 8 KB compressed.

**Directed by the developer:** the plan was approved with five changes, and the work stopped twice
to wait for a review of the screenshots. Some of the decisions that came from those reviews:

- A player with fewer than 15 games gets neutral lights and "Not enough games", never an alert.
- The example series says on the screen that a rule filled it in, and that it was edited once
  somebody changes it.
- The pick of the current game has its own shape, because it looked like a champion spent earlier.
- An assumed first pick is shown as an assumption.

**What went wrong:**

- The second review found claims that the screen could not support. A list called "Options lost"
  also held gains. Two roles without any record showed "not a comfort pick". Contested champions
  showed points without a sample.
- While fixing that, the agent found a crash of its own: going to three games from Game 4 or 5 and
  pressing Undo left an empty screen. It now has a test in the browser, which was seen to fail
  without the fix.
- Vite answers a missing data file with a page and status 200, so checking the status was not
  enough to tell that there is no data. The loader also looks at the content.
- Some expected values that the agent worked out by hand for its tests were wrong. The engine was
  right, as the comparison with Python confirmed.

**Screenshot,** with the invented teams. Orianna is a comfort pick for both mids, so one pick
turns her light off on both sides. The animation was slowed down to capture it:

![Seven steps of the same two runways: Orianna lit for both mids, the cost shown before deciding, four moments of the light going out and spreading to the later games, and the final state with one option fewer from Game 2 for one team and from Game 1 for the other](docs/showcase/phase-2-light-goes-out.png)

**A review comment in Air, and the commit that resolved it:**

The developer asked for this log to mention the second session. Resolved in `9eb1b61`:

![Air Code Review comment on AI_SHOWCASE.md line 3: a second Claude Code session, limited to reading, advises the developer, reviews plans, diffs and screenshots, tries the running app and drafts review messages, and the developer decides what to send](docs/showcase/phase-2-review-comment-advisor.png)
