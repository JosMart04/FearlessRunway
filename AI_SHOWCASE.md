# How AI tools built FearlessRunway

One developer directs the work and reviews the result. Most of the code is written by Claude
Code, running as an agent inside JetBrains Air. This log is updated after every phase and
includes what went wrong.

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

**Screenshots:** _pending: Air session with the approved plan; terminal with the hook blocking a file._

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
- LYON's 2027 support, Impact, has 99 games on record, all of them as a top laner. Those comfort
  champions say nothing about the new role, so the developer decided that this runway starts
  empty until a coach fills it. The history stays on record, labelled as top.

**What went wrong:** four figures did not match at first. Two were counting a slightly different
set of games than the reference and were aligned with its documented meaning. One reference
had been rounded down to 52% when the exact value is 481 of 914 picks, 52.63%, and another
included games marked invalid. The agent left the first test failing and reported both. The
developer asked for the exact fraction, which also exposed a wrong percentage in this log, and
then approved correcting the two references.

**Screenshots:** _pending: PyCharm running the ingest; debugger stopped while reading a `.zst`;
aggregate query in PyCharm Database; a line comment and its fix in Air Code Review._
