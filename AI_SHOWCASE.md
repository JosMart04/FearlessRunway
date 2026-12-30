# How AI tools built FearlessRunway

## In one minute

One developer directs. Claude Code, inside JetBrains Air, writes most of the code. A second Claude Code session advises, Junie reviewed the
code twice, and PyCharm opens the database that the app is exported from. Four moments tell how it went:

1. **A rule failed its own test, and the app says so.** The rule of *Look ahead* was committed before the agent measured it; the advisor had
   already seen trial results. With 100 days without games it was worse than a simple subtraction, 0.89 against 0.77 in the LCS 2026. The
   developer kept the rule and limited where it is used.
   `e78525e`, `48297a8` · [Phase 8, first part](#phase-8--look-ahead-first-part-december-23-2026)
2. **One comment in Air Code Review.** "Should be 53, not 52": the developer asked for the exact fraction, 481 of 914, and that also exposed a
   wrong percentage in this log. `b240c60` · [Phase 1](#phase-1--data-pipeline-december-22-2026)
3. **A second reader found what the first one had written.** Junie read the code twice and found 18 faults. One could lose both saved plans,
   and it was live. `33d4689` · [Phase 7](#phase-7--review-and-fixes-first-part-december-22-2026)
4. **Our players' counts in the example, and the totals of the welcome, are counted twice.** One more Claude Code session was given only the
   rule, the source tables and the answers to four questions, and wrote the SQL. The 238 rows are the same as in the app. If one differs, the
   publication stops. Both sessions are the same model, so it is a cross-check and not a proof. `762cfbf` ·
   [Phase 10](#phase-10--a-real-series-and-five-games-at-once-december-29-2026)

**What no test saw, and who did.** The developer, by using the app: in Lineups, the page of a player over the buttons under it. The advisor:
"league median null" on ten runways, five rows that shrank when a champion was pressed, and a double click that opened the five games and
closed them again.

The rest of this page is the log, written after each phase, with what went wrong in each one.

## Who does what

One developer directs the work and reviews the result. Most of the code is written by Claude
Code, running as an agent inside JetBrains Air. This log is updated after every phase and
includes what went wrong.

A second Claude Code session, limited to reading, advises the developer. It reviews plans, diffs
and screenshots, tries the running app and drafts review messages. The developer decides what to
send. In this log, "the agent" is the session that writes the code, and "the advisor" is this second one.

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
analysis, so the match is an independent check. 30 series reached Game 5, and 22 of them had players
with 40 or more prior games. Those players chose a comfort champion 85% of the time in Game 1 and
63% in Game 5.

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

## Phase 3 · First public deployment (December 22, 2026)

**Tools:** JetBrains Air running Claude Code, Vercel CLI, Playwright.

**Delegated:** publishing the app with the real data, without the data passing through Git, and
checking the public address the way a visitor opens it.

**Result:** <https://fearlessrunway.vercel.app> opens without a session. The build runs on the
developer's computer and only its output is uploaded: 28 files, 868 KB. In a clean browser at 1440 and
390 px it shows the real teams, with no console errors, cookies, browser storage or requests to other
sites, and the files it serves are identical to the ones reviewed. In 26 cold visits the first lights
appeared after 0.6 to 1.8 seconds. The first screen downloads 230 KB.

**Directed by the developer:** the agent presented a plan before building anything, and stopped again
with the list of files and fields before publishing. The developer moved this phase forward by five
days, and added conditions to the plan:

- The fields that may be published live in one file, read by the Python test and by the check before
  publishing, so two lists cannot disagree.
- The scripts are public, so they hold no personal value. They read it from the system when they run,
  and report the file and the kind of problem, never the value.
- The approval covered one deployment. The access settings of the host were not to be touched.

**What went wrong:**

- The build tool writes full paths of the computer, with the user name, into its output, and the
  upload would have included them. The agent found one place by reading the code of the tool. The
  first real build showed a second one, and a folder of traces that was not in the plan. All of them
  are now removed, and the check stops if a path is left.
- Without the match data the app shows invented teams. That helps in a fresh clone and would be wrong
  on the public address, so the build for publishing now fails instead. It was tried in a clone
  without data, and the host's own tool then refused to deploy.
- One of the first visits took 16 seconds. It did not happen again in 26 more, and its cause is not
  known: the check had only kept the median and the slowest time. It now prints every visit.

**Screenshot** of the public address, in a browser without a session:

![The published app at 1440 px: Cloud9 against LYON, each role with its lit comfort champions and sample size, the draft below, and the GRID and Riot Games notices at the bottom](docs/showcase/phase-3-live.png)

## Phase 4 · Scout, the opponent report (December 22, 2026)

**Tools:** JetBrains Air running Claude Code, PyCharm with its database console, DuckDB, Playwright.

**Delegated:** a report that answers the two questions of the category, *What pick/ban tendencies repeat most often for this
opponent?* and *How does the opponent's draft strategy shift in a Fearless Draft Game 3, 4, or 5 scenario?*, with the games
behind each number one click away. Also who remains from 2026, first objectives, a vision map, and a way back to the series.

**Result:** 124 patterns are checked for every team with a fixed rule. Each tendency is a row of lights,
one per game, lit where it happened, so the sample, the rate and a change during the season show before
reading. A number is the length of its list of games, so they cannot disagree. A ban of the opponent
opens in Runway ready to confirm, with what it would cost.

**Directed by the developer,** with a plan and three stops, one of them only for data:

- The rule was fixed before the full table was reviewed, and the league base stayed as approved even
  after seeing that it decides five labels.
- The screen had to say how many patterns would pass by luck alone, and only a strong one may be the
  answer.
- With the data and the design in view, the review found what a coach would miss: when a habit changed
  during the season, when it was against a single opponent (FlyQuest banned Ziggs 13 times, all against
  Cloud9), and a warning next to the answer when nobody from that team is left. The developer asked for
  the three.

**A query by the developer** confirms that Team Liquid took the first Rift Herald in 42 of 56 games (75%):

![PyCharm with a SQL query by the developer and its result, which confirms that Team Liquid took the first Rift Herald in 42 of 56 games, 75%](docs/showcase/phase-4-database-herald.png)

**What went wrong:**

- The first rule called "Team Liquid bans Lux" strong after 1 of 57 games, because nobody else banned her.
  The agent found it while planning. The methodology tells what changed and when.
- One of the agent's checks did not match its calculation. It traced the games by hand: the calculation
  was right and the check was wrong. Nothing in the rule was touched.
- The plan turned the map around for red side. With the data in view, the agent saw that this would move
  the top lane to the bottom and the dragon to Baron, and mirrored it across the river instead.
- "Open in Runway" showed another champion when the pointer came to rest on its light. The first fix broke
  the next real movement of the mouse. A browser test, seen to fail without the fix, now covers both.
- The league figures in the plan included the team itself. The report uses the approved base, and the
  agent said so when the numbers changed.
- A champion was called free for us when one of our players had no games on record. Its cost was unknown,
  and the screen now says that.

## Phase 5 · Crew and First Selection (December 22, 2026)

**Tools:** JetBrains Air running Claude Code, DuckDB, Playwright.

**Delegated:** let a coach correct what the data does not know. Frog, the new Cloud9 top, has no pro games on
record: the coach adds the champions they know, and the lights of that runway turn on. Also saving the work
in the browser and in a file, changing who plays in each spot, and what the data can say about First Selection.

**Result:** writing a champion and pressing Enter lights a diamond on the runway, next to the box. A test at the
pace of a person lights five in about five seconds. One rule holds everything together: the number counts what
the coach says, and the percentage only ever describes the record. The slowest answer measured was 56 ms.

**Directed by the developer,** with a plan and two stops:

- The developer asked to compare the sides inside each series, to take the strength of the teams out. The agent
  measured it while planning and found it biased: the team that won the previous game was on blue 120 of 137
  times. The developer approved Game 1 as a third count, had that number put on the screen next to the total,
  and asked for it without a reason, because the data has none.
- With one champion removed from Loki, the number went down and the percentage did not. The advisor found, while
  reviewing, that it would look like a mistake. The developer decided to ask for the change, and the text now
  says "On record, before your change".
- With 6 champions for Frog and 7 for Loki, the headline still called Mid the shortest runway. The advisor found
  the contradiction, and the developer decided to ask for the change. It now says "on record" and names the
  smaller number.
- The advisor found that champions such as Kayle, Illaoi and Teemo were missing, because they have no games in the
  data. The developer decided to ask for them. All 18 like them can now be added, checked against Riot's own list.

**What went wrong:**

- Squeeze said that a champion "costs us nothing on record" after the coach had taken it out of a pool. It was
  still on record, so the sentence was false. The agent found it while going through its own screenshots.
- A browser test with 25 champions found two real overflows: one pixel on a laptop, and a long league name on a
  phone. The first fix for the phone was not enough, and the second, a guess, made it worse. The third one
  changed the structure.
- The file of the players weighs 188 KB, and the plan had said 120. It is only asked for when Crew opens.
- The plan said that only the tests of published files and fields would change. Two of Scout had to change as
  well, to know about a new field and a new part of the screen. None of them expects a different result.
- The first visits after a deployment took 9 and 16 seconds, and nobody knows why. The check now times every
  file of every visit. In its first local run the first visit was the slow one again, 1.8 seconds, while all the
  files had arrived in 60 ms: that time was the browser of the check starting, not the server. The deployment
  of this phase did not explain the others. Its first visit took 9.3 seconds: connecting and the answer of the
  server took about 0.3, and some 7.3 went by inside the browser before it sent the request. Phase 6 tells what
  the next deployment showed.

**Screenshot,** with the real teams. The champions are examples, not what Frog plays:

![Runway with Cloud9 against LYON while a coach writes the pool of Frog: the panel on the right has the champions added so far, and on the empty top runway a third diamond is turning on](docs/showcase/phase-5-frog-lights.png)

**A review comment in Air, and the commit that resolved it:**

The developer corrected this log: it credited them with what the advisor had found. Resolved in `14f13f8`:

![Air Code Review comment on AI_SHOWCASE.md line 245: the advisor session found this while reviewing, not the developer, who decided to ask for the change, with a request to fix who found what there and in the next two points and to check phases 1 to 4 the same way](docs/showcase/phase-5-review-comment-credit.png)

## Phase 6 · Replay, Flight Plan and Ghost Draft (December 22, 2026)

**Tools:** JetBrains Air running Claude Code, DuckDB, Playwright.

**Delegated:** check the idea of the app on a real series, turn by turn, with only what was known on that day; a sheet
that the staff can hold; and a list of likely picks of the opponent, measured before trusting it. Also keeping two
plans of the same series.

**Result:** Replay gives the 40 numbers of the reference table of Cloud9 against LYON, in the database, in the file that
would be published and in the web engine. The plan of a coach fits on one page of A4 or Letter with letters of 8
points or more. In 2,120 real picks, Ghost Draft had the right champion among five 852 times, about 2 of 5.

**Directed by the developer,** with a plan and two stops:

- The developer moved the default series from Cloud9 against LYON to Team Liquid against LYON.
- The advisor, while reviewing the plan, found the pace too fast for somebody who sees it for the first time. It
  proposed 0.6 seconds to read each pick, with double speed for the video, and the developer approved it.
- The agent committed the rule of the Ghost Draft test, then its numbers, and only then ran it. The mix of players and
  league was 1.3 points ahead, with an interval that reached zero. By the rule, the app uses the league alone.
- With that result, the advisor proposed to say on the screen that the list does not depend on the opponent, and to
  show what luck would give next to the hit rate. The developer approved both.
- The advisor also proposed that fitting on one page should not cost legibility: 8 points as the smallest letter, and
  a second page in order for what does not fit. The developer approved it.

**What went wrong:**

- The brief said that the real pick is in the list "about 2 of 3 times". While planning, the agent estimated it on
  older games and saw that this needs knowing which player picks, and at that turn nobody does.
- The rule said that nothing had been measured before on that season. The advisor pointed out, while reviewing, that
  the brief had an earlier trial, with a leak, and proposed to correct it. The developer approved it: the text and the
  methodology now tell it, and the git history was left as it was.
- The browser tests found two mistakes of the agent in Replay: Space did nothing after a click on a button, and a key
  could get lost when pressing fast.
- The first sheet went 6 mm over the page on Letter, and on a phone it was wider than the screen. The new buttons
  made Runway 29 pixels taller than the screen of a laptop. The captures and measurements showed the three.
- An emptier plan always looked better in the comparison, because fewer picks spend fewer champions. The advisor
  found it while reviewing the second stop. The screen now counts the picks and bans of both, and warns when they do
  not match.
- The first example of the sheet was not believable for a coach: bans in alphabetical order, and a note that denied
  the plan. The advisor found it in the same review. The one below was written again from the real pools and from Scout.
- Saving two plans and the notes changed the format of the saved work. The plan announced one test to update, and
  there were two. What was saved before still opens, and a test holds that.
- The first visit after this deployment was slow again: 8.4 seconds. This time the check kept the network log of the
  browser. It shows that 7.26 of them were the browser looking for a proxy on this computer, before it sent the
  request: that wait was not the server. Minutes later, two new browsers got their first answer in about 0.3 seconds,
  and nobody knows why it does not happen every time. The slow first visits of earlier deployments have no such log,
  so this may not be what happened then.

**Screenshots,** with real data. The end of the series, where the number is what each player had left before the game:

![Replay at the end of Team Liquid against LYON, May 24, 2026: a table with the ten players and the five games, how many comfort picks each one had left, the champion picked and whether it was a comfort pick, with who won each game and the note that one does not explain the other](docs/showcase/phase-6-replay-end.png)

The sheet of the staff, with an example plan and not a real one. The picks come from the real pools, and the bans of
LYON are the ones that Scout shows most over the league. Frog and Impact have no record in their role, so their
champions are examples too, and the sheet says who added them:

![Flight Plan for Cloud9 against LYON on white paper: options and planned picks of each role in five games, the last two only for Cloud9, bans, alerts, three tendencies of LYON with their sample and the league, and four lines of staff notes](docs/showcase/phase-6-flight-plan.png)

## Phase 7 · Review and fixes, first part (December 22, 2026)

**Tools:** JetBrains Air running Junie with GPT-6.3 Astra, and Claude Code, Playwright.

**Delegated:** a second look by another agent, with another model. Junie had to read the draft engine, the saved session
and the screens, and change nothing. It worked in a worktree of its own, without the match data.

**Result:** eight faults, found only by reading the code. The advisor checked them one by one: five by repeating them
in the published app, and three in the code. The developer decided to fix the eight, and the agent fixed them, each
with a test that failed first.

- **The worst one was live in the published demo.** Going to three games while Game 5 was on the screen saved a game
  that was gone, and the next visit refused the series and the second plan. What was saved like that opens again.
- The limit of 20 added champions was counted in two ways, so a pool could be saved that the next visit would refuse,
  with the notes on every player.
- Flight Plan showed a ban that was no longer possible as a normal one, and the comparison of two plans did not say
  that a pick or a ban no longer held. Both name it now, and the comparison still does not say which plan is better.
- On a phone there was no way to remove such a ban. With a dialog open, Ctrl+Z still changed the plan under it.
- The vision map could only be read with a pointer. A button now opens the same numbers as a table, square by square
  and with the league, for a keyboard or a screen reader. It publishes no new field.
- The engine accepted a ban in the turn of a pick. No way to do it from the screen is known, and now it refuses.

**What went wrong:**

- The agent had written these faults, and the tests and reviews of the earlier phases had not found them. One test
  even expected part of the worst one: a series had to be refused when its open game did not exist. It is the only
  earlier test that had to change.
- The first button to remove a ban on a phone covered the middle of its turn, so a tap meant to open the champion would
  have removed it. A browser test found it.
- With the new warning, the comparison opened on a phone with its title out of view. A screenshot showed it.

**Screenshot,** the review of Junie in Air:

![Junie with GPT-6.3 Astra in JetBrains Air, in the worktree air/main-swift-moose: it found eight issues by reading the code, and the first one is that switching to three games can make both saved plans unreadable, with where it is, how to reproduce it, what happens and what was expected](docs/showcase/phase-7-junie-review.png)

## Phase 7 · Review and fixes, second part (December 22 and 23, 2026)

**Tools:** JetBrains Air running Claude Code, DuckDB, Playwright.

**A person tried the app.** They know League of Legends and took no part in the project. They used the published app without
help, with five tasks, and wrote their notes without AI. This part fixes what they found, and then checks the app against
two public lists of usability rules. Who did what:

**What that person found:**

- The main button said "Play it" in the turn of a ban.
- Seraphine, Rakan, Neeko and Bard went to the wrong role.
- Ghost Draft opened out of view, the message of the draft broke into short lines, and the panel covered the draft.
- The headline forgot Frog, and nothing said that the data has gaps for Frog and Naak Nako.
- Loki's pool looks shorter than others, with 32 games on record, and nothing said that fewer games do that.
- A date in the future looked like a mistake, and "0% with 0" said nothing.
- The blue side of LYON goes with the result of the game before, and the first pick does not take turns.
- They missed what the players of the opponent pick, their wins without a click, and what changed lately.
- The same number in every future game seemed to say that nothing is spent.
- Some parts of Scout conclude nothing, and "Mark" and other words are jargon.

**What the advisor checked or added:** it checked those notes, and added the names over each other at 1240 and 1280 px, the
draft under the edge of a laptop, the count of the blue side by the result before, and the league next to the bans of Lee
Sin.

**What the review of the first stop found,** in the captures of the agent: the names of our five players half hidden on a low
laptop, and Scout saying "not enough games" of a team where four players had already picked.

**What the advisor found in the build of the second stop,** by using it: with the draft complete, "Game 1 is complete." hid every
other message, such as a pick that was refused; at 1440 x 900 the button to go on sent "Reset game" to a second line, and the
runways shrank; and the headline said "Blaber 14 in 78" once the draft had taken a champion of a pool of 15.

**What Junie found in a second review,** on December 23, with GPT-6.3 Astra. It read the branch in a worktree of its own, without
running anything, and found ten faults. The advisor checked them, six by repeating them in the app and four in the code, and
all of them were real. The agent had written the ten. Six were new, from this same phase:

- After a ban that Scout could not make, Enter made a pick for the other team.
- With Help open, the keys moved the replay under it.
- Scout said "changes a lot" of a team whose counts do not show it, 11 of 15 against 9 of 16.
- What changed, what luck would give and the total were not of the same patterns.
- The headline said "no games" of a player with a few.
- "A guess" was hidden on some tablets.

Four were already in the published app, and neither the agent nor the reviews before had seen them:

- With the mouse at rest on a light, choosing a champion by its name and pressing Enter banned the one under the mouse.
- A turn chosen in Runway stayed chosen after Redo in Crew had filled it, and the next champion replaced it without a word.
- Escape closed a panel and the keyboard fell out of the page.
- The invented report showed a ban with 9 games, under the 10 of its own rule.

**What the agent found:** the draft order has the same effect as the side; about as many patterns "change" by luck as the ones
LYON has, 14 against 12; and one screen said that the data ended a day later than the others. With the keyboard alone, it
also found 48 presses of Tab from Scout to the button of a ban, seven places where the focus fell out of the page, a
finished draft that said nothing, and a lost connection that was called a damaged file.

**What the developer decided:** which notes to accept, the audit with the rules of Nielsen and Shneiderman, and to discard the
chance of winning. They also corrected the plan of the agent: a light of Cloud9 never ends up in LYON, Next does not guess
what a coach leaves out, and what changed stays closed, because luck gives as many.

**What was not accepted, and why:**

- Bringing data from other sites: the license of the match data does not allow it.
- Taking out Ghost Draft and "Mark": they are explained better, and "Mark" is now Highlight.
- Taking one pick away from the real numbers of the future games: it is shown apart, as arithmetic.
- Changing Jinx and Taliyah in Replay: on that day they did not meet the rule of a comfort pick.

**What the agent fixed:** all of the above, and each fault that they found has a test that failed first. [docs/usability.md](docs/usability.md) has the 18
rules, with an example, what failed, how serious it was and what is still open.

**Result:** published on December 23, at <https://fearlessrunway.vercel.app>.

- On the merged code, 183 tests in Python, 508 of the web and 245 in a browser pass, and every reference number matches.
- Before publishing, the agent wrote some work in the published version: two plans, notes, three added champions and a change
  of player. The new version opened all of it, from the browser and from a file, and wrote back the same text, letter by
  letter. The earlier addresses of Lineups and of the staff sheet still open.
- The check of the published app compared its 48 files with the build and found no problems. The first lights come after
  0.83 seconds on a computer and 0.89 on a phone, the median of five visits, with 262 KB to start. The first visit
  of all took 2.3 seconds.
- The agent repeated the main actions in the published app, at 1440 and 390 px: a ban and a pick with the main button, a ban
  that Scout cannot make, a complete draft, the staff sheet and, with a mouse, choosing Bard with Orianna under it.

**What went wrong:**

- The agent said that it had made ten commits, and there were nine. It had counted one twice.
- The first version of the draft that stays at the bottom hid the names of our five players on a low laptop. The agent had
  reported it as a limit, and the developer asked for the ten names in view. They fit now, and a test holds it at five sizes.
- It committed one test in red, because it ran the tests and the commit in the same line. It saw it and fixed it before
  reporting.
- Moving the lights to rows of their own counted a margin twice, and cut names that did fit. Measuring the eight real
  teams showed it.
- "Lineups" is longer than "Crew", and it sent a button of the bar to a second line at 1440 px. Every test passed, because
  the invented teams have short names. Measuring the build for publishing showed it, and the test has a long name now.
- [docs/usability.md](docs/usability.md) said "Fixed" in six rows that were only fixed in part. Its tests looked at the case that had failed, and
  not at the ones next to it. The page now says which rows, and why.
- While it fixed the invented report, a new test found more in it that did not follow its rule: three intervals, and two
  patterns called strong that were not.
- The notice of a complete draft, added in this same phase, brought two of the three faults of the second stop. The agent had
  tested that it appeared, and not what it hid or moved. The new tests complete a draft at the seven sizes, in the first game
  and in the last, with the longest messages and team names. They also caught a jump of 15 px that the first fix brought.
- The first merge did not happen: the command could not read its message, and the tests ran on the earlier code. The agent
  saw it in the number of tests, 436 and not 508, merged again and repeated all of them.
- The check of the published app failed the first time. It looked for "Crew", which this phase had renamed, and nobody had
  run it since. The app was right. With the new names, the check found no problems.
- No times of the visits to the version before were left to compare with: building for publishing installs everything again,
  and that empties the folder where they are kept. The ones of this version have a copy outside of it.
- Several expected values that it worked out by hand for its tests were wrong. The code was right each time.

**Screenshot,** the second review of Junie in Air:

![Junie with GPT-6.3 Astra in JetBrains Air, in the worktree air/phase-7-usability-cosmic-puffin: it found two serious problems of draft placement by reading the code, and the first one is that Redo in Scout can cause an existing ban to be overwritten silently, with its steps, what happens and what was expected](docs/showcase/phase-7-junie-second-review.png)

## Phase 8 · Look ahead, first part (December 23, 2026)

**Tools:** JetBrains Air running Claude Code, DuckDB, Playwright.

**Delegated:** how many comfort picks are usually left in each game to come, with a rule that the developer and the advisor fixed
before the agent measured it; a warning when the opponent often bans a champion of ours; and the six faults of a second human
test.

**The rule did not pass its own test, and the work stopped.**

- The agent wrote the rule, the tables and the conditions to stop in the code, and committed them before measuring.
- With the games of the day before, the rule was off by 0.61 to 0.66 comfort picks, and one spent a game by about 1.
- With 100 days without games, as in January, it was worse than that subtraction in 2026, 0.92 against 0.81, and in the LCS
  2026, 0.89 against 0.77. It had to be better in the three groups. The agent counted it again in SQL, got the same, and
  stopped before drawing anything.
- **Why nobody had seen it:** the advisor had measured the rule with pools up to date. In January the pools are old too.
- **What changed was its use, not the rule.** The developer decided: with a last game of 30 days or less, the rule; with older
  data, the subtraction, called "about" and never "usually". The advisor chose the 30 days after seeing results by gap, the
  agent repeated them, and the methodology says both.
- **The night before,** a new part of Replay, shows the rule where the data was recent: what it would have said before a real
  series, next to what happened, with its misses. The series that opens by default came out worse than the average of the
  test, 0.8 against 0.6. It was not changed.

**What the developer corrected in the plan of the agent:** a game planned in part is counted by role and not by empty slots; no
comparison with the average of every champion, which would make any pool look high; and a missing file can never look like
"they do not ban it".

**What went wrong:**

- The agent wrote what the count by days had to show, and the commit before it failed on two long lines. The count ran all the
  same, because both were in one command. That commit says so. The first one, of the rule, did go before its test.
- A test found that a champion spent earlier in a series, but without picks in the last 100 games, counted as always open. It was
  fixed before measuring.
- Checking the new screens on a phone, the agent saw the controls of Replay cut at the left. That was already published, and
  no test looked at it.
- Several expected values of its new tests were wrong again, and the code was right.
- "league median null" was on the ten runways of a capture that the agent had delivered as good. **The advisor saw it, and no
  test did.** Now one goes through every screen, panel and series, with the invented teams and the real ones.
- The explanation next to the runways was so long that it hid the legend. The developer asked for three lines.
- A new part of Help pushed the last day of each league out of view on a phone. An older test caught it, and the text moved.

**How it ended:**

- The developer chose between captures: whole lamps in Runway, because a subtraction does not know which champion goes, and lamps
  that empty in the night before, where the test supports it. The looks that were not chosen were deleted.
- The night before now ends with "it said 66. 60 were left", and under it the error of the series, the one of the test and the one
  of taking one champion away per game. That subtraction was off by 1.6 there, and by 0.95 in the test: the series on the
  screen flatter the rule next to it, so both are shown.
- The advisor compared the 40 numbers that were said and the 40 that were left with their own, and they are the same.

**Before publishing it:**

- **The developer found the worst fault by using the app.** In Lineups, the page of a player went down over "Take it with you"
  and its buttons, up to 166 px, with 9 of the 10 players at 1440 x 900. It was already published. Neither the advisor nor
  any test had seen it: no test went down to the end of that page. One does now, with the ten players at five sizes, and another one looks for anything that stays in place and hides content for good, on every screen.
- The staff sheet said "about 2 left" of a player and, under it, that no runway falls to 4 or fewer. Both were true and looked
  like a contradiction. The alerts now say that they count only what is planned, and Look ahead has a part of its own.
- In the panel of a picked champion, what can be done with it now goes before its history.

**What went wrong on the way out:**

- The agent had reported that the staff sheet was one page, and had never printed the real teams that take the most room. With
  two of them it was two pages of Letter since Look ahead. All 56 matchups were measured, and a test prints the longest ones.
- The first merge did not happen: the command could not read its message. The developer had asked to check the merge before
  testing it, and that is how it was seen.
- On main, two browser tests failed that had passed on the branch, and passed again alone. The agent looked for the cause
  instead of trying again. One was a hurry of the test. The other was a real fault of this phase: if the bans of the opponent
  arrived at the same moment as a button was pressed, the keyboard lost its place. A test now forces that moment.
- The first fix of that fault broke the search with the mouse at rest. An older test, from the review of Junie, caught it.

**Result:** published on December 23, at 08:59, at <https://fearlessrunway.vercel.app>. The 48 files are the ones of the build,
and the check found nothing wrong. Work saved with the published version, two plans, notes, added champions and a change of
player, opened whole in the new one, before and after publishing. The first visit took 9.1 seconds, and 7.3 of them were the
developer's computer looking for a proxy before asking for the page. The others took about one.

**Second part, the first impression (December 23, 2026):**

**Tools:** JetBrains Air running Claude Code, Playwright, sharp.

**Delegated:** what a person sees before they know anything. A welcome in the first visit, a headline that begins with the
finding, Scout in one screen, pictures of the champions that stay off, what a link to the app shows, and three known faults.

**What the developer decided:**

- **The plan had seven corrections before any code.** The main one: the agent would show one pick of each player of the opponent
  at the top of Scout. In the second human test that list had been the most useful part, so it has three, and says who is level.
  Another: the welcome is marked as seen when somebody chooses or closes it, not when it is shown. A judge who looks away and
  reloads has not seen it.
- **Between two welcomes built with real data,** the field of lights: a row for each game, with fewer lights on in each. In the other
  one, five numbers over Runway, the problem had to be read. The one that was not chosen was deleted.
- **The words.** "Where our count would have put it the night before" was the agent's, and nobody would understand it. It is now
  "Orange line: what this app would have said the night before". "One fewer: 81% to 75%" became a sentence. The two questions of
  the category went to the top of Scout. This page said that they were there word for word, and they were in words of our own:
  the advisor compared them with Devpost, and since phase 9 they are the exact text.

**What was measured:**

- Scout was 4,094 px high at 1440 x 900 and is 1,533 px with everything closed. What goes to the meeting fits in the first screen in
  the 56 matchups. No number was removed or changed.
- The fault of the fonts was worse than what had been written down. When they arrived late, the draft moved 18 px and the headline 44.
  Now nothing moves in Runway, the welcome or the first screen of Scout, at four sizes.
- The lights of the welcome go out in 1.45 seconds at 60 frames per second. With the welcome, the first lights are painted 22 ms later
  on the developer's computer, and about 170 ms later with a processor four times slower.
- The 173 pictures weigh 395 KB, 12 times less than the originals. They are served by the app, so no visit goes to another server, and
  they are off: publishing them takes two steps that only the developer takes, once Riot answers.

**What went wrong:**

- The plan of the agent said that the pictures weighed 451 KB. It was an estimate made in a browser, and the real files are 395.
- Its first letters of reserve were a hair too wide. At 1440 px the bar is full, and one word more made a second line: the same
  jump, from its own fix. It showed up on measuring again.
- It also asked for the fonts before the code, as is often advised. On a slow line the first lights came 430 ms later, and the
  letters of reserve were already enough. It took that part out.
- Its first note for a ban that is no longer possible took two lines in each of 12 places. A capture with a whole series planned
  showed it, and in the narrow columns it is now "No ban: played in Game 1".
- The first screen of Scout was measured with an empty plan. With a whole series planned, those notes take it to 950 px.
- Several of its new tests failed for reasons of their own, and the app was right.

**Result:** published on December 23, at 13:02, at <https://fearlessrunway.vercel.app>.

**Third part, a plan in a link (December 23, 2026):**

**Tools:** JetBrains Air running Claude Code, Playwright.

**Delegated:** a coach sends the plan to the staff with a link, and who opens it sees the same plan. There is still no server: the
plan goes in the part of the address after the `#`, which browsers do not send.

**What was measured before writing any code,** with the real teams:

- The way in which the app already saves its work made links of 3,707 characters for one whole series with notes. A message in
  Discord takes 2,000. Nearly all of it was the IDs of the champions, of 36 characters each.
- The agent proposed names instead of IDs, only inside the link. The largest plan that we expect from a coach went from 5,347
  characters to about 2,400.
- The compression with a checksum refused all of 432 links with one letter changed. The one without it turned 379 of them
  into another text.

**What the developer decided:**

- **Names, with conditions.** By fields and not by looking for text, so a note that says "Ban Ahri" or holds an ID comes back the
  same. A name that is not in the list, or is there twice, refuses the link, and nothing similar is tried. The link has a version of
  its own. The rest of the app still joins by ID.
- **Undo was not enough.** It only lasts while the page is open. The question before opening the plan of somebody else can now save
  your own to a file first, and the keyboard starts on "Keep mine".
- **What happens in a browser that lacks one of the two functions it uses,** tested by taking each one away.
- **The sheet on paper** has no button and no warning, and is still one page of A4 and of Letter.

**What went wrong:**

- The plan of the agent gave 2,390 characters for the largest link. Its first test then said 2,208, because its note repeated one
  sentence nine times, and that compresses too well. With a note as somebody would write it, the longest of 25 is 2,470.
- Several of its new tests failed for reasons of their own, and the app was right.
- Only Chromium is tested. Firefox and Safari are a task apart, for the whole app.

**Result:** published on December 23, at <https://fearlessrunway.vercel.app>.

**Fourth part, other browsers (December 23, 2026):**

**Tools:** JetBrains Air running Claude Code, Playwright with Firefox 162 and WebKit 27.2.

**Delegated:** the app had only been tested in Chromium. The agent ran every browser test in the other two, looked at the
captures, and gave a list with the severity of each fault. It could not fix anything until the developer had read it.

**What it found:** 71 failed tests, and most of them were of the test browser. Thirteen faults were of the app, and some of them
were in Chromium too:

- **On a phone, the panel covered the light that had just been pressed,** in the three browsers. It was published. The panel took
  62% of the screen, and another file kept 58% free for it. Now both come from one value.
- The key that confirms a ban could take the champion under the mouse instead of the chosen one, for 3 ms in Chromium and up to 30 in
  WebKit.

**What the developer decided:** which eight to fix and which five to leave written down; that the first lights could not be late
because of the fonts; and that no test is relaxed to make it pass.

**What went wrong:**

- The first test in WebKit pasted from the clipboard of the developer's computer, because that browser has none of its own. It
  showed some words of a message, and nothing left the computer. Now each page of the tests has a clipboard of its own.
- The first fix of the fonts also covered WebKit, and made its first lights 30 ms late on a slow line. The agent took that part out:
  Firefox does not jump any more, and WebKit on Windows still does. A Mac or an iPhone has to say if Safari does.
- In Scout, two champions with the same games and the same day had no order, so each browser chose one. Two players of the 30 have
  another champion in their first three, and no number changed.

**Result:** published on December 23, at <https://fearlessrunway.vercel.app>.

**Fifth part, fewer words (December 23, 2026):**

**Tools:** JetBrains Air running Claude Code, Playwright.

**Delegated:** the last pass before the features were frozen. Fewer words in the first screen of Scout and in Runway, without losing a
number, its sample or its league.

**What was measured,** at 1440 x 900, Cloud9 against LYON:

- The first screen of Scout goes from 542 words to 429, 21% fewer. What goes to the meeting, in the 56 matchups, is 22% shorter.
- Runway goes from 583 to 571. Most of its words are names of champions and numbers.
- The agent compared the numbers of every block of Scout, before and after, in the 56 matchups. The only ones that are gone are years
  that were said twice, the 9 of "Cloud9", and the 1 of "Game 1" in a headline that has it right under it.

**What went wrong:** the first new headline broke its line in "83% in Game / 1, 66%", which reads like another number. No test could
see it: a capture did. The second one was as wide as a phone, and took one more line when the fonts arrived. A test caught that one.

**Result:** published on December 23, at <https://fearlessrunway.vercel.app>.

**Sixth part, the pictures of the champions (December 23, 2026):**

**Tools:** JetBrains Air running Claude Code, Playwright, sharp.

**Delegated:** turn on in the live demo the pictures that were built in the second part and stayed off, after checking again every
screen that has them: the words around them had changed since.

**What the developer decided:** to turn them on without waiting for Riot. Its policies allow Data Dragon, the app does not use its
API, the product is registered, and Cloud9 accepted them in the app and in the video (thread 46150 of the forum). The review of
Riot is still pending. In the repository they stay off and out of git, and publishing them takes the same two steps.

**What was measured,** with the real teams:

- Every screen with pictures, in 11 states and at 1920, 1440, 1280 and 390 px. Nothing moves when they arrive, and nothing is under
  them. If none comes, each screen is as it is without them, but for up to 6 pixels at the edge of a light.
- The first lights are not later. On a slow line, with a draft of 20 pictures, 2,007 ms with them, and 2,002 and 2,012 in two
  runs of the same build without them. They are asked for when the lights are already on the page.
- The 173 weigh 395 KB, and nobody downloads them all at once. The first visit asks for none. A draft that is complete has 20, 45 KB,
  and the first screen of Scout 17, 39 KB.

**What went wrong:**

- The names of the draft had less room next to a picture than next to a number, 4 to 12 px. The agent tried the 173 names of the
  game at seven widths: at 1440 px, four of them, like Miss Fortune, were cut in a pick only because of the picture. A comment in
  the code said the opposite since the second part. Now no name is cut because of one, and a test tries them all.
- At 1280 px, the whole list of Scout was 900 px higher with pictures, with numbers alone in a line. It cut nothing, so no
  measure complained: the agent saw it because it asked why the page was higher. The games are now under the picture.
- In Scout, "Tied: Azir" and "No ban: played in Game 1" had no space between them, with and without pictures. It was published. The
  first test of the agent for it checked nothing, because the invented teams had no such case. It was seen by running it without the
  fix, where it had to fail and did not.
- Its first measure said that 80 boxes moved on a phone when a picture came. It was the measure, which scrolled the page in
  between. With the same steps in the app without pictures as a control, none moves.

**Result:** published on December 23, at <https://fearlessrunway.vercel.app>.

**Seventh part, what to practice (December 24, 2026):**

**Tools:** JetBrains Air running Claude Code, Playwright, DuckDB.

**Delegated:** the only feature that the developer let in after the freeze. Runway already said when a player runs out of comfort
picks. It did not say what to do about it in the weeks before. The panel of each player of the coach's team now lists champions out
of their pool and in which games of the plan they would still be open. The coach marks the ones to practice, and they go to the
staff sheet. Also two errors in the text: the two questions of the category were not word for word, and Replay gave another last day
of the data than the rest of the app.

**What the developer decided:**

- The order of the list, before seeing it: more games open, then not in the pool of the direct opponent, then more picked by pros.
  With the example series it leaves Azir out, the most picked of the ones that Loki does not play. Instead of changing the order,
  the app answers the question that a coach would ask: "Why not Azir? Saint picks it in Game 3."
- The list is only for our five players. A coach does not decide what the opponent practices.
- What is to practice counts and is never called a comfort pick. It can lower an alert and never raises one. The agent had built it
  so that marking one champion for Frog, who has no games in this data, showed a critical alert.
- The rule was committed before anything was measured, and the result is published with its weak points.

**What was measured:** how many champions the other team had already taken before Games 4 and 5, in 73 and 28 series. The ones shared
with the direct opponent went more often: 25.1% against 10.8% of the comfort picks before Game 4. Between champions as popular as each
other, one of the four intervals reaches zero, so for comfort picks popularity can account for it. For the candidates of the list,
the difference stays. The LCS 2026 alone has too few series to say anything. All of it is in `docs/methodology.md`. The agent counted
the main numbers a second time with SQL, and they match.

**What went wrong:**

- Replay counted the last day with the UTC time of the last game, which started after midnight. The invented teams had the same
  error, so no test could see it.
- After the first version, 4 of 441 browser tests failed, all because of the change. One was a sheet that had grown to two pages. No
  test was relaxed. Now the sheet is one page in the 56 matchups with one champion marked for each player.
- The captures showed what no test asked: Look ahead called comfort picks to champions that were only to practice, and the line under
  the big number lost its end.
- "Over a year ago" was not true for six games of January 2026: the year of the app ends the day of the series, in January 2027, and
  not today. Those say the day of the last game.

**Result:** published on December 24, at <https://fearlessrunway.vercel.app>, in two steps. The app that was live could not read a plan
with champions to practice, so going back to it would have lost them. The first step published the two errors and the part that
reads those plans, and the second one the feature. The agent tried it before with both builds: going back one step keeps what the
coach marked. The features are frozen again, with no more exceptions.

## Phase 10 · A real series, and five games at once (December 29, 2026)

Phase 9 is the video and the delivery.

**Tools:** JetBrains Air running Claude Code, Playwright, DuckDB.

**Delegated:** the last round of features before the video, from a plan that the advisor wrote and the developer approved.

- The example was invented and had no bans. Against LYON, and in nine more matchups, the opponent now does what it really did in one
  series, turn by turn, and only our side follows the rule.
- A pool counts 365 days, so it hid what Loki played in 2025. Those champions are now there, unlit, and the app asks the staff which ones
  Loki still has.
- One role in the five games at once, where the lights of a player go out from Game 1 to Game 5.
- Less noise in Runway, and one press from the welcome to Cloud9 in the series of the picture.
- Our players' counts in the example, and the totals of the welcome, made a second time in SQL by another session.

**What the developer decided:**

- To open the features again until January 2, only for that plan, and to publish one new field: the median of games of each role.
- That an unlit champion counts for nothing until somebody answers. The data cannot know what a player still has.
- That a number that differs between the two counts stops the publication.
- That the welcome goes straight to the five games of Mid, and not to the ten runways.

**What the agent corrected in the plan, before writing code:** it compared the plan with the app, found sentences that were not true on the
screen, and said which points it would not apply. One was how to know a real series that was already loaded: by the lineups, moving a player
back to another team would have called it invented. It is known by its turns.

**What was measured:**

- In the 56 matchups, best of three and of five, 46 give the same series, numbers and headline as before, and 10 are the ones that changed.
  Without the new field, the file of the planner is the same, byte by byte.
- The button next to the headline made the top of the page higher in 64 of 350 cases. After making it shorter, in none of 560.

**What went wrong:**

- **"10 games, over a year ago", of Loki's Azir, was published and is not true outside this data.** The advisor found a game of April 2026 in
  a public source of the LCK, and the LCK 2026 is not here. Every count and date of a player now says "in this data", and what is missing
  goes next to the number.
- **The advisor found the worst fault.** Pressing an unlit champion made the five rows shrink, from 90 to 71 px at 1536 x 864, in the main
  scene of the video. The tests looked at what moves when the series loads, and not when a champion is pressed. Now one presses, answers,
  undoes and closes every one of them in four windows, and nothing moves. It fails in the version of before the fix.
- After that fix, with lower rows, each number touched its word, "Low" or "Critical", in that same scene. The review saw it in Mid, by 4 px, and
  the agent measured 8 in Bot and Support. Now the number is as big as its box lets it be, and a test measures the five roles at eight sizes.
- With a slow connection, the columns changed place when the older games of the player arrived. Only the test in WebKit saw it. Now no
  column is shown before its place is final, for a second and a half at most.
- **A double click on "All ten lanes" left the app.** The view closes with a step back of the browser, which takes a moment, and the second
  click asked for another. The tests in Chromium passed. WebKit was slower and showed an empty page, in a test about something else. Now it
  asks once, and a test that fails without the fix closes the view twice in three ways.
- **The advisor found that a double click on "See Mid game by game" opened the five games and closed them.** With the series loaded, "All ten
  lanes" is in the same place, and the second click landed on it. It went wrong the other way too. The test that the agent had just written for
  the double click made both clicks at once, with no pause, so the screen had not changed yet. A new one waits 180 ms, and failed in the three
  browsers before the fix.
- **In WebKit, a press on "Load series" was lost if the file of the series arrived during it.** The words of the button change then, and
  WebKit drops a click whose words are gone. It failed in one of two runs, and a test that holds the button down failed every time.
- The staff sheet and the five games of a role gave the same champion a different number of games. The sheet counted whole games, and the view
  counts at the turn of the player. The agent reported it at the first stop, and the developer chose the words of the view for both.
- The agent ran two browsers at the same time once, against a rule of the developer, and repeated all of it with one.
- An unstable test of Replay, known since phase 8, let the real clock run while it moved an invented one. Now it stops it first.

**The second count.** The rule was committed before the code of the example, and the comparison before the SQL existed. The advisor had
already tried a query, to see whether the rule could be answered, and it had matched. Neither of the two sessions was given it.

- **The 238 rows are the same** in the app and in the SQL of the other session, which is in the repository as it was delivered. `762cfbf`
- **It asked four questions about the rule, and the first one showed that a published sentence was wrong.** Replay said "the 22 series that
  reached Game 5". 30 reached it, and 22 are the ones with a player of 40 games or more in the year before. No number was wrong. The
  sentence is corrected in the app and in these pages.
- The developer gave the answers with the help of the advisor, who already knew the results of the app. The second session did not know
  them. What it was told, and what it chose without asking, is at the end of [the rule](docs/counted-twice.md).
- The second session used agents of its own to review its SQL.

**Result:** published on December 29, at 19:23, at <https://fearlessrunway.vercel.app>. The check before publishing ran both counts, and the
227 files are the ones of the build.

## Phase 9 · The video (December 29 and 30, 2026)

[The video](https://youtu.be/krUEiUZTxQ4) lasts 2:43. Another Claude Code session made it, in a folder outside this repository, and stopped for
the developer before each step.

**What was made with AI:**

- Claude Code wrote the script, which the developer approved with changes, and the code behind the picture: Playwright records the published
  app, Three.js draws the runway in 3D, and HyperFrames and FFmpeg put it together. The moving images of the README are recordings of the
  same app.
- The voice is synthetic. ElevenLabs made it, the music and three of the sounds. No picture and no clip was generated by a model.

**What the developer decided:**

- To keep the voice and the script of the first full draft, and to throw away all of its picture. It was still for 71% of the time, and the app
  has to be seen in use.
- The voice, out of five. The music, out of two. The last line: "Plan the practice before the lights go out."
- That what could be misread is said on the screen: LYON could have drafted differently, and nobody asked Loki.

**What went wrong:** a draft of the script said that Loki had played six champions "more than a year ago". Three of them have a game in 2026. It
was changed before the voice was recorded. The recordings were also believed to be in 4K, and were 1536 px wide. They were made again.
