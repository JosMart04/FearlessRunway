# How FearlessRunway decides what to show

This page explains the numbers of the app, how each rule was set, and what happens when a coach writes
over the data. It grows with the project.

## What the data covers

The data has 745 series and 1,739 games that were played, from January 15, 2025 to October 12, 2026: the LCK 2025, the
LEC 2025 and 2026, the LTA 2025 and the LCS 2026. **It does not have** the LCK 2026, the LPL, any international event, or
the LEC after June 7, 2026. The app says it on every screen, under Help, with the dates counted from the data.

- **A player without games here is not a player without games.** Frog has none in this data, and the app says that, next to
  what the data does not cover. It does not say where anybody else played.
- **A last game far from the end is said.** The last one of Naak Nako is from May 31, 2026. The app gives the date when it is
  60 days or more before the end of the data.
- **Few games make a pool look short.** Loki has 7 comfort picks in 32 games of the last 365 days, and Blaber 15 in 78. The
  headline that compares runways says it when the shortest one has two thirds of the games of another, or fewer. A runway that
  nothing lights is named under the headline, and not left out.
- **A median of the league goes with the median of the games behind it.** As mid it is 10 comfort picks and 44 games, of the same 19
  players: the ones with 15 games or more in the 365 days. They are two medians, and no player has to have both. A half, like the
  43.5 games of the jungle, is rounded on the screen.
- **"In this data".** Every count, period or absence of a player says it, because a league that is not here can have more. The app never says
  how long ago somebody played a champion, or that they did not play it since. What is missing goes next to the headline too.
- **One player has a name that looks like a test.** The five games of G2 Esports on June 7, 2026, in the LEC playoffs (series
  2950569), have "LECTest1" as their top player, with an ID of its own. The data does not say who played them, so neither
  does this page. The app keeps the name as it is, and does not add those games to anybody else: whoever played them has
  five games fewer here. It can be found in Lineups like any other player, and nobody in the lineups of 2027 has that ID.
- **Two dates, apart:** the day that comfort picks are counted for, which is the start of the Lock-In, and the last game used.
- **With nothing left there is no percentage.** Nobody can pick a comfort champion then, so 0% would say nothing.

## What counts as a tendency

For every team, the app checks the same list of patterns in its LCS 2026 games: the side and the draft
order it ended up with, the roles of its first and last pick, its bans by champion and by role, and
who took the first dragon, Void Grubs and Rift Herald. That is 124 patterns per team.

A pattern is called a tendency only if all of this holds:

1. The team had at least **20 games** where it could happen.
2. It happened at least **10 times**.
3. Its rate is at least **8 percentage points** over the league.
4. It is above the league in **both halves** of the team's season.

It is **Strong** when its whole 95% Wilson interval is above the league, and **Lean** when it is not.
Everything else is left out. Under "What pick/ban tendencies repeat most often for this opponent?" the screen lists only
the Strong ones, up to five and never filled up. The Lean ones go apart, as weaker signals.

Details that change the numbers:

- **The league** is every LCS 2026 game that the team did not play, the promotion tournament included.
  Where one team's gain is the other's loss, such as sides and first objectives, that is 50%.
- **Bans** count only the games where the team could still ban the champion: not played earlier in the
  series, and not banned by the other team.
- **Bans by role** count the games with two or more bans on champions of that role. A champion belongs
  to a role when at least 60% of its 2026 picks were played there.
- **The halves** are cut between two series, never inside one. Each half is compared with the league on
  the same dates.
- **The order of each list** is the interval that stays furthest from the league. No more than two lines
  of a list come from the same family. All bans are one family, because a team that bans a champion often
  also bans its role. The screen says how many passed and are not listed.

## How the rule was set

The first version had no conditions 2 and 3 for Strong. The label then went to "Team Liquid bans Lux",
which happened in 1 of 57 games: the rest of the league never banned her, so any single ban looked
unusual. The two halves would have stopped that one, but not others like it, such as a champion that
Cloud9 banned in 3 of 78 games, which passed.

Both conditions were added on December 22, 2026, after a first look at the results of seven teams, and
the rule was fixed before the full table was reviewed. It changes only if a calculation is wrong, and
such a change will be written here.

## Without the promotion tournament

The league includes the 23 games of the promotion tournament, out of 212. For LYON, Team Liquid and
Cloud9, leaving them out would change five labels:

| Team | Pattern | With them, as shown | Without them |
|---|---|---|---|
| LYON | Bans Vi | Lean | Strong |
| Team Liquid | Bans Cassiopeia | none | Strong |
| Team Liquid | Last pick to support | none | Lean |
| Cloud9 | Bans Orianna | Lean | none |
| Cloud9 | Last pick to mid | none | Strong |

The base was not changed after seeing this.

## When a tendency changed during the season

The same rate can hide two different halves. A line says so when both of these hold:

1. Each half has at least **10 games** where the pattern could happen.
2. The rates of the team in both halves are at least **20 percentage points** apart.

LYON banned Pantheon in 63% of the first half (10 of 16 games) and 25% of the second, and Seraphine in 22% and then 46%:
both lines show it. The size was fixed on December 22, 2026, with those two cases in view, and it is the
same for every team. It changes no label.

It compares the team with itself, so it can also follow a change of the whole league: the evidence shows
the league in each half. And it can be luck. With about 25 games per half, a team that never changed
would still show a gap of 20 points between one time in ten and one in five.

**How much of this can be luck.** A pattern is compared only with 10 games of the team in each half, and with something of the
league in both. That leaves 124 patterns of LYON, 123 of Cloud9 and of Team Liquid, and 105 of Shopify Rebellion. Of those, 14
of LYON were 20 points or more apart, 15 of Cloud9 and 7 of Team Liquid. A team that did in each half exactly what the league
did would show about 12, 14 and 14 of the same patterns. So the list of
what changed stays closed, in a line that says both numbers, and it is not on the sheet. Inside, every line has the
league in the same half: LYON went from banning Lee Sin in 0 of 32 games to 11 of 21, and the league from 1 of 127 to 20 of 112.

## The side and the draft order go with the game before

LYON was on blue side in 42 of 61 games, and passes the rule as Strong. It is not a habit of its own:

| On blue side | LYON | League, without LYON |
|---|---|---|
| Game 1 | 14 of 20 | 55 of 110 |
| After a win | 27 of 27 | 80 of 96 |
| After a loss | 1 of 14 | 16 of 96 |

The draft order does the same: LYON picked second after a win 19 of 27 times, and the league 67 of 96, both 70%. The rule
and the label did not change. These lines go after every other one, with the three counts and the league in each, and
they stay out of the sheet while the team repeats anything else.

The app says that they change a lot with the result of the game before only when the counts show it: 10 games or more
after a win and after a loss, and 20 points apart or more, the sizes that already compare two halves. Disguised picked
second after a win 11 of 15 times, and after a loss 9 of 16: 17 points, so it has the three counts and nothing else. The
app never says why.

## Where a tendency happened

The evidence says in how many series and against how many opponents a pattern happened, and how many of
those games were against the team chosen as "Us". It is a description of the list, not another test.
Teams are matched by their ID in the data, because names change with sponsors.

When **two of every three times or more** were against the same opponent, the line itself says so. FlyQuest
banned Ziggs 13 times, and all 13 were against Cloud9: that is about Cloud9 more than about FlyQuest. The
size was fixed on December 22, 2026, with that case in view. It is the same for every team, and it changes
no label.

## Warnings next to the answer

Two warnings go right under the main sentence, for any team that meets them:

- **Nobody is left:** none of the 2027 starters played the last 2026 game of that team. Its habits then
  describe other players.
- **No more than luck:** the number of Strong tendencies is not larger than what luck alone would give. It
  compares the same whole numbers that the screen shows, such as 1 and "about 1".

## Games 3, 4 and 5

- **Games 3, 4 and 5 are counted together.** Few series get to Game 4: LYON played six of them, and one
  Game 5. The screen shows each count. With fewer than 10 games from Game 3 on, no rate is given.
- **Comfort picks** are champions the player used in two or more pro games in the year before the series.
  Players with fewer than 15 games in that year are left out of the count, in the team and in the league.
- **The same series.** Series that reach Game 3 may be different from those that end 2-0, so the screen
  repeats the count with only those that did.
- **Different champions** are the average number in any 10 of those games, worked out over every possible
  group of 10. Without a fixed number of games, the stage with more games would always win.
- **A drop is a description.** The answer is always the comfort pick rate, never the largest difference
  that could be found. The screen shows the league next to it and marks no difference with it, because
  games of one series depend on each other and the gaps are small for the games there are.

## What a coach writes

The data does not know everything: Frog has no games in it, and Impact has 99 but as a top
player who will play support in 2027. A coach can add, remove and highlight champions for any player, and change who
plays in each spot. One rule keeps that apart from the record: **the number counts, the percentage only
describes the record.**

- **The big number and its alert** count every champion the player can take, whoever said so. An alert is a
  count: 3 or 4 is low, 0 to 2 is critical. The runway says how many come from the coach.
- **Percentages, samples and medians** come from the record as it was before any change. Adding or removing
  a champion never moves them, and a test holds that. With a changed pool the text says "In this data, before
  your change", because its count is not the number on the screen. An alert that counts what a coach added has no
  percentage in the headline: it speaks of comfort picks only.
- **A list alone has no percentage.** The curve describes players with 15 games or more on record. It says
  nothing about a list that somebody wrote.
- **A removed champion** stays in sight with its games, and can come back. A highlight changes no number.
- **A headline that compares runways** compares records with records. When the coach has changed something it
  says "in this data", and names any smaller number on the screen: "Top has 6, from your list". What a coach adds
  can have games in this data too, so it is told apart by whose word it is: "1 comfort pick and 1 that you added".
- **A player who changes role** starts with an empty runway, because what somebody plays as top does not say
  what they play as support.
- **Nobody is in two spots.** Choosing a starter of any of the eight teams swaps both players, or does nothing.

**Champions without games in the data.** The game has 173 champions and the data has games of 155. The other 18
come by name from [Riot's own list](https://www.leagueoflegends.com/en-us/champions/), checked on December 22, 2026. A coach can add, pick and
ban them, and the app always says "no games in this data". Their ID is ours and cannot be one of GRID.

**Where it is kept.** Only in the browser of the coach, and in a file if they save one. Neither holds any
statistic. A saved piece that cannot be read is left out, and the app says which.

## First Selection

Before a game, one team chooses its side or the draft order, and the other team gets the choice that is left.
The data does not record who chose, or what. It has the side and the order each team ended up with.

In the LCS 2026, blue side won 124 of 212 games (58%). That number cannot be read alone: **the team that won the
previous game was on blue 120 of 137 times (88%)**, so from Game 2 on, blue is usually the team that won the game
before. The app says that this happens. It does not say why, because the data does not.

So each rate is counted three times:

| LCS 2026 | Blue side wins | First pick wins |
|---|---|---|
| All games | 58%, 124 of 212 (52 to 65) | 48%, 101 of 212 (41 to 54) |
| Game 1 only | 49%, 37 of 75 (38 to 60) | 51%, 38 of 75 (40 to 62) |
| Series where it changed | 43%, 54 of 127 (34 to 51) | 54%, 81 of 150 (46 to 62) |

- **Game 1** is the only game where nothing in the series came before.
- **Series where the teams changed places** compare each team with itself, but they are not neutral either.
  Sides changed 58 of 71 times after blue lost, and 4 of 66 after it won, so those series start with more
  games that blue lost.
- **A clear edge** needs the 95% Wilson interval of both all games and Game 1 on the same side of one half, and
  the third count pointing the same way.
- **For one team,** it needs two rates whose intervals do not touch, the same direction in Game 1, and 10 Game 1s
  or more on each side. The league next to it is the games that team did not play.

This rule was written on December 22, 2026, after seeing the first table of the league. The answer today is **no
clear edge**, by side or by order, for the league and for LYON, Team Liquid and Cloud9. It means that these games are
not enough to see one, not that the choice makes no difference.

**The first pick in Runway is a guess.** It goes to one team and then to the other, only so that a series can be planned. In
the LCS 2026 the first pick changed teams in 71 of 137 games after Game 1, and the team that had lost the game before had
it in 95 of 137. Taking turns from the first pick of Game 1 would have been right 70 times of 137, like a coin.

## Comfort picks they may ban

These are comfort picks of our 2027 starters that the opponent banned more than the league in 2026. They
meet the first three conditions of a tendency: 20 games where the ban was possible, 10 times, and 8 points
over the league. Both halves are not required, because a ban that started late is worth knowing. The line
says when the halves were very different, with the same size as above.

The sheet has up to three of them, without the ones that are already a tendency there.

**Before picking.** A champion of ours that passes that same rule says so in its panel, in its turn of the draft and on the
sheet, with both samples. When the report cannot be loaded the app says that nobody could check: silence would look like
"they do not ban it".

**A ban that is not possible any more.** Wherever Scout offers a ban, it says if the series of the coach does not allow it in the game
that is open, and why: "Not possible in Game 2: played in Game 1", or in the narrow places "No ban: played in Game 1".

They are bans of the past. The data does not say why they were made: many came before the player who is
now comfortable on that champion joined the team.

## What their players pick most

Five comfort picks at most of each player of the opponent, in the last 365 days and on any team, with the games, the wins
and the last day. They are habits of the player and are never added to those of the team. Next to each one is how often
pros picked that champion in the same role, in the same days: it counts the player too. A player who changes role keeps
the role of those games: they go apart, under the name of that role. Wins are a count with its sample, and not a judgement.
A game without a valid result is in the games and not in the wins, and the app says how many there are.

Three of each player go first, by games and without calling any of them the most played: 8 of the 30 players of 2027 with picks in
their role have two or more level at the top. If the cut leaves out one with as many games as the third, the screen names it: "Also with
7 games: Vi". A player with a new role goes there only with "No record as support".

## The turn that waits, and who would play a champion

- **Next** is the turn that the coach chooses. If there is none, the first empty one after the last one filled, and after the
  end, the first gap. Skip bans applies the same rule to the picks alone.
- **The main button** bans in the turn of a ban, for the team of that turn. In the turn of a pick it is always for the player of
  the light that was pressed, in the next free turn of their team.
- **A champion from the search** goes to a player who has it. If nobody does, to the free role where pros picked it most in
  the last 365 days, or in all the data if that does not tell. Without any game, the app asks for the role.

## Look ahead

Without any pick planned, the real number of a game to come does not go down: "7 7 7 7 7". Next to it, the app says how many
comfort picks would be left by then. How it counts depends on how old the data is:

| Last game used | What it does | On the screen |
|---|---|---|
| 30 days ago or less | **The rule:** how often pros spent each champion | "usually 5 left", and each light goes down with its champion |
| More than 30 days ago | **A subtraction:** one comfort pick fewer for each game without a plan | "about 8 left", and every light stays whole |

On January 23, 2027, the last game used is 103 days old, so Runway uses the subtraction. Next to the runways, three lines say
the last game used, what is done with data that old and its mean error. Counting champion by champion was further off in that
same test, by 0.85 against 0.77 in whole numbers, and only Help and this page say it: the screens do not use it. No alert, headline or real number
counts with either of them, and none of it is advice or a chance of winning.

**The rule** was written in `ingest/lookahead.py` and committed on December 23, 2026, before that code measured anything:

- **The reference** is the last 100 valid games before the date, whatever the league.
- **How often a champion is spent:** the games where either team picked it, out of the games where nobody had picked it
  earlier in that series. A banned champion counts as open, because a ban lasts one game. With fewer than 20 open games, the
  average of the 173 champions speaks for it. The tests never needed that.
- **The chance of being still open:** each earlier game without planned picks multiplies it by 1 minus that share. What is
  planned is certain, and nothing is estimated for it.
- **A game planned in part:** each planned slot, a team and a role, takes half of the share of the champion's picks in that
  role. With the mid of one team planned, a champion that always goes mid has half of its spending left. With both, none.
- **What is usually left** is the sum of those chances over the pool. **Usually gone by Game 3** means that the chance goes
  under 50% there, with the rule alone and no plan.
- The number can go up a little when a champion that nearly always goes early is planned: spending it costs little.

**It was not new to everybody.** The developer and their advisor set the rule. The advisor had already seen results of 2025
and 2026, and had measured four ways to count a game planned in part before choosing that one. The agent that wrote the
code had measured nothing.

**The test** goes forward in time. Before each series it knows only the games of earlier days, and then only the ones of 100
days before, as in January. It counts players with 15 games or more in the year before, in Games 2 to 5. The error is the
mean distance, in comfort picks, between what each way says and what was really left:

| Known until | Series of | Series | Look ahead | One spent a game | The whole pool |
|---|---|---|---|---|---|
| The day before | 2025 | 362 | **0.61** | 1.02 | 2.47 |
| | 2026 | 136 | **0.66** | 1.03 | 2.47 |
| | LCS 2026 | 71 | **0.63** | 0.95 | 2.41 |
| 100 days before | 2025 | 177 | **0.77** | 0.81 | 2.04 |
| | 2026 | 136 | 0.92 | **0.81** | 2.00 |
| | LCS 2026 | 71 | 0.89 | **0.77** | 1.97 |

**With 100 days it did not pass.** The condition, written before, was to be better than the subtraction in the three groups.
In 2026 it was worse by 0.11 (95% interval from 0.04 to 0.18): it said that 6.7 were left, and there were 7.3. The work
stopped there. **The rule was not changed. Where it is used was.**

**The limit of 30 days was chosen after seeing results.** The advisor measured gaps of 0, 14, 30, 45, 60 and 100 days, and the
agent counted them again apart. A gain above zero means that the rule is closer than the subtraction:

| Days without games | 2025 | 2026 | LCS 2026 |
|---|---|---|---|
| 0 | +0.41 (+0.36 to +0.47) | +0.37 (+0.29 to +0.46) | +0.31 (+0.22 to +0.40) |
| 14 | +0.32 (+0.26 to +0.38) | +0.26 (+0.18 to +0.33) | +0.19 (+0.11 to +0.26) |
| **30** | +0.21 (+0.15 to +0.27) | +0.14 (+0.07 to +0.22) | +0.07 (-0.01 to +0.14) |
| 45 | +0.13 (+0.07 to +0.19) | +0.06 (-0.01 to +0.14) | -0.01 (-0.08 to +0.06) |
| 60 | +0.08 (+0.02 to +0.14) | +0.03 (-0.04 to +0.10) | -0.04 (-0.11 to +0.03) |
| 100 | +0.03 (-0.04 to +0.10) | -0.11 (-0.18 to -0.04) | -0.11 (-0.19 to -0.04) |

With 30 days the rule is ahead in the three groups, and in the LCS 2026 by little: its interval reaches zero.

**Champion by champion.** The same test asks whether knowing the champion says more than the average of its game. With the games
of the day before it does, in the three groups. With 100 days without games it does not. So with old data the app only
says what was picked, in the past, next to the pool of the player, and dims no light by its champion. It never compares
with the average of the 173 champions, about 6%: most of them are hardly played, and any pool would look high.

**A game planned in part.** With the real picks of one player as the plan, counting by role was closer than the other three
ways in the three groups, with both cuts:

| Mean error, 2025 / 2026 / LCS 2026 | By role | Empty slots out of 10 | Not estimated once it has a pick | Whole until it is complete |
|---|---|---|---|---|
| Known until the day before | **0.50 / 0.51 / 0.49** | 0.77 / 0.88 / 0.89 | 1.26 / 1.26 / 1.22 | 0.89 / 1.02 / 1.03 |
| Known until 100 days before | **0.61 / 0.66 / 0.63** | 0.89 / 1.12 / 1.10 | 1.09 / 1.04 / 1.02 | 1.01 / 1.27 / 1.25 |

The intervals come from drawing whole series again. `uv run python -m ingest.lookahead test` and `ages` repeat all of it.

## The night before, in Replay

In Replay the data was recent, so the rule has a place to be seen. Before the series starts, it shows what it would have said,
for the ten players and for every game that the format allows: nobody knew how many there would be.

- **Only earlier days.** It uses the last 100 valid games before the day of the series, and nothing of that day. A test puts a
  game of the same morning in the data and fails if anything changes. The medians and the curve of that day are left out
  there, because they can know a game of that morning.
- **Said and left.** From Game 2 on, what was said goes next to what each player really had before the game, without its bans,
  which the rule does not count. Both are whole numbers, as on the screen.
- **The misses are in it.** The rule was off by 0.8 comfort picks on average in the series that opens by default, by 0.8 in
  Cloud9 against LYON and by 0.6 in FlyQuest against Team Liquid. In the test, by 0.58 over 71 series of the LCS 2026, also
  with whole numbers. None of the three is better than the average, and none was changed for it.
- **The title adds the ten players up,** as in "The night before it said 66. 60 were left." A total hides the misses that cancel
  out, so the error of each player goes right under it.
- **Next to a subtraction.** One comfort pick fewer for each game would have been off by 1.6, 1.4 and 1.5 in those three series.
  In the test it was off by 0.95, so the three make the rule look better next to it than it usually is. The screen shows both
  numbers of the test, and would show the subtraction ahead if it were.
- **The lamps** hold as much light as chance of being still open. In this view they are all of one size and without the ring of
  a contested champion, which nearly all of them would have.
- **One series proves nothing,** and the screen says so next to both errors. The test counts whole seasons, also series of
  after the one on the screen.

## The welcome

The picture of the first visit is the series that Replay opens by default, and every number is counted from its file by the same
code as the night before.

- **A row is the comfort picks that the ten players still had before that game**, all together and without its bans. A champion
  that two players share is two lights, because each of them loses it.
- **The orange line** is what the rule of Look ahead would have said the night before, also added up. "We said 66" is written only in
  the last row, where it missed by most. A screen reader says it in every row. Nothing was chosen for looking better: that series
  misses by more than the average of the test, as the section above says.
- **"Put Cloud9 in this series"** is there only when the opponent of the plan played that series and our team did not. It opens the five
  games of one role and loads there [the example with that series](#the-example-with-a-real-series). The role is the one of our first
  alert, critical before low, or our shortest known runway without any.
- **The picture that a link shows** is made from that same screen. It has the totals of one series and no other data.

## Where can we squeeze them?

- For one game of the series on the screen, each rival runway shows the champions that would leave it with
  one comfort pick fewer. It uses the same count as Runway, with every pick and ban already placed.
- Runways go from the shortest to the longest. Inside each one, champions go from the ones that take the
  fewest options from us to the ones that take the most. A champion that takes more than one from them is
  marked.
- The percentage is the curve of Runway: how often pros picked a comfort champion with that many left, and
  how many picks are behind it. The long pools are counted in pairs: "with 7 options" are the picks made with 7 or 8 left. It
  describes past picks. It is not a chance of winning, and the order is not
  advice.
- Runways without enough games are listed apart, and so are the ones that only a list of the coach lights.
- When one of our players has no games, their cost is unknown, not zero. The screen says it right next to
  "Costs us nothing in this data", until a coach writes that pool.

## The example with a real series

*Load example* fills a series by one rule. Where the data has a real series of the opponent that is close enough, the button says
*Load series*, the opponent does what it really did that day, turn by turn, and only our side is filled. Written on December 29, 2026,
before its code.

- **Which series.** The longest one of that opponent among the three of Replay, and the latest if two are as long. It needs four games or
  more, three or more of its five players in the lineup of 2027, none of the five in our lineup, and our team cannot be the one it
  played against. Without one, the example is filled for both teams as before.
- **The opponent** keeps its real picks, bans and first picks. A champion that our side has already taken in this plan leaves that turn
  empty: nothing replaces it, and our players do not avoid it, because that would use what comes later.
- **Our side** bans nothing. In each of our turns to pick, the player with the fewest comfort picks still open goes first (ties: Top,
  Jungle, Mid, Bot, Support) and takes the one with the most games in the last 365 days. If two have as many, the one played last. It is
  the same rule as before, with the same ties.
- **The result can depend on a tie.** Loki has three champions with 4 games. With Sylas last, as the rule has it, 2 are left in Game 4 and
  1 in Game 5. With Sylas earlier, 3 and 2. The tie was broken like this before anybody had seen that result.
- **It is not what would have happened.** The pools are the ones of now, some of their games are from after that day, and the opponent
  could have drafted differently.

## What is counted twice

Our players' counts in the example, and the totals of the welcome, are counted twice: by the app, from the files that are about to be
published, and in SQL, from the database that those files come from. Also the comfort picks of the series that reached Game 5, and one ban of
LYON. [counted-twice.md](counted-twice.md) is the whole rule, and names every figure. Nothing else in the app is counted twice like this.

- **Who writes the SQL.** Another Claude Code session, in a folder outside the repository. It gets the rule, eight source tables and a script
  to run a query. It does not get the code, the numbers of the app or the table with its answers. It asked four questions about the rule. The
  developer answered them with the help of the advisor, who already knew the results of the app. The page of the rule has what it was told.
- **How they are compared.** `npm run deploy:check` runs that SQL on those eight tables and compares every row in both directions. A number, a
  total or a day that differs, a row that only one side has, or a count that could not be made stops the publication.
- **What it does not prove.** Both sessions are the same model and read the same rule, so a mistake in the rule, or in the database, would be in
  both. It finds where one of them did something else than what is written.
- **It had been tried before.** An advisor had already written a query of its own, to see whether the rule could be answered, and it had
  matched. That query was not given to either session.

## Played before, unlit now

A pool counts the last 365 days, so it hides what somebody used to play. Those champions are shown unlit, and the staff says which ones
the player still has. The rule was written on December 29, 2026. **Several of its counts had already been seen by then,** also the ones of
Loki: the commit of this page only proves that the rule is older than the code.

- **An unlit champion** has 2 games or more of that player in this data from before the 365 days, and fewer than 2 in them. Games in any
  league and with any team count. For the plan of January 23, 2027, the 365 days start on January 23, 2026.
- **Whose.** The starters of 2027 with a record, in their usual role. The role of a single game can be wrong, so it is not looked at. Who
  starts in a new role, like Impact as support, has none here.
- **The order:** more games before the 365 days, then the most recent of them, then the name. It is not a score.
- **It counts for nothing until somebody answers:** not in the number, the alerts, the headline, the percentages or the example.
- **"Still has it"** makes it count like any champion that a coach adds. **"To practice"** makes it count too, and can lower an alert but
  never raise one. Neither turns it into a comfort pick, and both can be taken back.
- **Open in a game** means open at the turn of that player: nobody picked it before, in an earlier game or in this one, and nobody banned it
  earlier in this one. What happens after the turn does not count. It is how the number of a runway has always counted.
- **What this data cannot tell** is whether the player still has it. The LCK 2026 is not here, so every count and date says "in this data".

*What to practice* keeps its rule and its measurement, below. It asks a different question of the plan, whether a champion is free in the
whole draft of a game, so for a few champions the two give different games. Since December 29, 2026, the list waits folded for a player
with unlit champions, without the ones that the staff is asked about, and says which ones those are.

## What to practice

The panel of each player of our own team in Runway lists champions that are not in their pool, and in which games of the plan
they would still be open. **It is a count and an order, never advice.** It has no score, and does not say that a champion
suits the player, that it wins or that they will play it.

**The rule of the list** was written in `ingest/practice.py` and committed on December 24, 2026, before anything was measured:

- **A candidate** is a champion that pros picked 10 times or more in that role in the last 365 days, out of 872 picks in each role
  today. It is the same 10 that a tendency asks for. As mid, that leaves out Lissandra, with 7, and Mel, with 6. The pool of
  the player is out too: comfort picks, and what the coach added or took out. The agent had already seen the lists of Cloud9
  and LYON with that number when it was fixed.
- **Open in a game** means that nobody has picked it in an earlier game of the plan, and that in that one neither team bans it and
  nobody else picks it. A planned ban closes its own game and no other. If the plan already has that player picking it, that game counts as open.
- **The order is fixed:** first the ones that are open in more games, then the ones that the direct opponent does not have as a comfort
  pick, then the ones that pros pick more. When the opponent has fewer than 15 games in the year or comes from another role,
  the app says that it does not know, and that step orders nothing.
- **"Why not Azir?"** is about the most picked champion among the ones left out of the first five. It is there only if pros pick it
  more than each of those five, it is not open in every game, and it is open in fewer games than the fifth. The reason is always a
  fact of the plan: who picks it or bans it, and in which game.
- **What the coach marks to practice** changes neither the list nor its order. It lights a diamond with a dark center and counts in the
  big number, which says its parts: "7 comfort picks and 2 to practice". It is never called a comfort pick, does not move the
  percentages, and the example series leaves it out, because putting it in a game would say that the player will play it.
  **It can lower an alert and never raises one.** Where it does, or "Still has it" does, the runway also says what the alert would be
  without it: "in this data: critical". A player without enough games, and without a list of the coach, stays without an
  alert and without an estimate of the games to come, whatever is marked: nobody knows more of them than before.
- **The games of the player** on each champion are split at the first day of the last 365, which end the day of the series, and open
  with one click. The day of the last one goes with them, on whichever side of that day it is. They are here for
  the 33 players of the lineups of 2027 with a record. Of anybody else that a coach brings in, the older ones are not, and the app
  says so. For a player without games, such as Frog, the list has what pros pick in the role, and says that too.
- **Only our own team has a list.** What the opponent practices is not for our coach to plan.

**The measurement** asks how many comfort picks the other team had already taken before Games 4 and 5, and whether the ones shared
with the direct opponent went more often. The advisor had already seen a trial count of it when the rule was written. The agent
that wrote the rule and the code had not. Two tables, with the games known on the day before each series and with the ones of 100
days before, as in January:

- **The comfort picks of each player,** shared with the direct opponent or not. It is not about the order of the list, which has
  only champions that the player does not have.
- **The candidates of the list,** counted on that day, with the same split. This one is.

How it is read was fixed too: shared ones "went more often" only if the whole 95% interval of the difference is above zero before
Game 4 and before Game 5, with both cuts. A shared champion is often one that everybody picks, so the same difference is counted
between champions that were picked about as often. If that one reaches zero, how popular they are can account for it, and this page
will say so. The rule of the list does not change with the result, whatever it is.

**The result** (December 24, 2026). Out of the champions of each kind, how many the other team had already picked:

| | Known until | Series | Shared with the direct opponent | Not shared | Difference, in points | Between champions as popular |
|---|---|---|---|---|---|---|
| **Comfort picks,** before Game 4 | The day before | 73 | 25.1%, 1,260 of 5,020 | 10.8%, 227 of 2,105 | +14.3 (+13.0 to +15.7) | +8.2 (+5.8 to +10.5) |
| | 100 days before | 53 | 23.0%, 608 of 2,648 | 14.9%, 184 of 1,238 | +8.1 (+5.7 to +10.4) | +3.5 (+0.8 to +6.5) |
| before Game 5 | The day before | 28 | 31.6%, 609 of 1,928 | 16.5%, 132 of 799 | +15.1 (+12.4 to +17.7) | +7.5 (+4.2 to +10.9) |
| | 100 days before | 21 | 29.8%, 303 of 1,018 | 21.1%, 106 of 502 | +8.6 (+4.5 to +12.9) | **+3.2 (-0.7 to +7.6)** |
| **Candidates,** before Game 4 | The day before | 73 | 18.2%, 338 of 1,859 | 7.9%, 359 of 4,522 | +10.2 (+8.2 to +12.4) | +6.5 (+4.4 to +8.6) |
| | 100 days before | 53 | 18.5%, 201 of 1,089 | 11.3%, 324 of 2,874 | +7.2 (+5.0 to +9.3) | +4.8 (+2.5 to +7.0) |
| before Game 5 | The day before | 28 | 22.8%, 161 of 705 | 12.9%, 213 of 1,654 | +10.0 (+6.9 to +13.4) | +4.8 (+1.9 to +8.2) |
| | 100 days before | 21 | 23.1%, 101 of 437 | 14.6%, 165 of 1,128 | +8.5 (+3.8 to +13.2) | +5.8 (+1.4 to +10.4) |

- **Comfort picks.** Before Game 4, the other team had taken 1.9 of the 7.5 that a player shared with the direct opponent, and 0.3
  of the 3.2 that they did not. Before Game 5, 2.4 of 7.7 and 0.5 of 3.2. Shared ones went more often in the four counts. But
  between champions as popular as each other the last interval reaches zero, so **how often everybody picks them can account for it.**
- **Candidates.** Shared ones went more often in the four counts, and also between champions as popular as each other. The second
  step of the order has something behind. It does not say that a champion is worth practicing, or that it will be there: about
  one in eight of the ones not shared was gone before Game 5 too.
- **Where it is weak.** Three in four of these series are from 2025. In the LCS 2026 there are 10 series with a Game 4 and 3 with a
  Game 5, too few for an interval, and with games of 100 days before, the comfort picks point the other way: 27.3% of the shared
  ones and 29.3% of the others before Game 5.
- **Who is not in it.** Of the 79 series that reached Game 4, 73 have a pair of direct opponents with 15 games each, and of the 30
  that reached Game 5, 28. With players of 40 games or more, the numbers are similar.

`uv run python -m ingest.practice test` repeats all of it.

## Ghost Draft

When the opponent has to pick, Ghost Draft lists five champions. **It is not about that opponent.** The list is what
pros picked most in each role that is still open, in the last 100 games of the data, whatever the league. With the
same draft, any team gets the same list. Next to each champion the screen shows what the player of that role has
on record with it, or that there is nothing. That record is there to read, and it has no part in the order.

**The rule** was written in `ingest/ghost.py` and committed on December 22, 2026, before the test ran:

- **A hit** is the champion that was really picked, in a list of five different ones, whatever role it went to. A
  champion that fits two roles takes one place, and the screen says both.
- **What each turn may know:** games that started before that series, and the turns already made. A draft does not
  record who will play each champion, so the open roles are inferred from the picks made. That was right in 1,977 of
  2,120 turns.
- **Three ways to order the champions** were tested: the comfort picks of the players alone, the league alone, and a
  mix of both. The numbers of each one were chosen on 4,430 picks from July 23 to September 28, 2025.
- **The mix would be used only if** it had more hits than the best of the other two, and the whole 95% interval of the
  difference was above zero. The intervals come from drawing whole series again, because the picks of a series
  depend on each other.

**The test** ran once, on every pick of the LCS 2026: 2,120 picks in 75 series.

| In the list | Five champions | Three champions | Five, first split only (590 picks) |
|---|---|---|---|
| Players alone | 31.4% (28.6 to 34.2) | 21.9% (19.6 to 24.3) | 33.9% |
| **League alone** | **40.2% (37.9 to 42.6), 852 hits** | **26.2% (24.3 to 28.2)** | **44.6%** |
| Mix | 41.5% (38.9 to 44.0) | 28.4% (26.5 to 30.5) | 46.3% |

The mix is 1.3 points ahead, and the interval of that difference goes from -0.1 to 2.8. It reaches zero, so **the app
uses the league alone**. In 835 of its 852 hits the role was right too.

Things to know about this test:

- **There was an earlier one.** The developer had already tried a similar idea on this same season, with 1,862 picks, and
  it gave higher figures: 68% among five for the mix. It knew every ban of a game from its start, which nobody knows
  in a real draft, so it was discarded. The season was therefore not completely new when this rule was written. None
  of the numbers of the rule comes from that trial: they were chosen on 2025 alone.
- **Before writing the rule**, a rough estimate on the 2025 months showed that knowing which player picks makes the
  task much easier. The list is for the turn, where nobody knows that yet.
- **The mix chose the largest weight for the league** that the rule allowed. It was not extended afterwards.
- **What luck would give** was counted after the test, and changed nothing: five champions drawn at random among the
  ones still available would have had the right one 3.3% of the time.
- **The first split is reported apart** because its first games came after months without data, as the first games of
  2027 will. In January the last 100 games of the data will be more than three months old.
- **There is no list for bans.** Nobody has measured one.

"Let them take a common pick" is for practice. It draws one of the five, the most picked ones more often.

## Replay

Replay shows a real series turn by turn with **what was known on the day it started**: the comfort picks of each
player, the league medians and the curve are counted again with the games of before. Nothing that happened later is
used. Only series with every draft complete, and with 15 games or more on record for each of the ten players, can be
shown; the export stops otherwise.

- **The table at the end** has how many comfort picks each player had left before each game. Bans in that game are not
  subtracted, because it counts what the player brought to it. During the game, the number on the runway does
  subtract them.
- **Comfort pick or not** says what the player had played before. It does not say whether the pick was good. Teams win
  without comfort picks and lose with them, and the screen says so next to the results.
- **The last row** compares with 22 of the 30 series that reached Game 5: the ones where somebody with 40 or more games in the
  year before played all five. Only those players count. It is the one number of the screen that uses all
  the data, also games of after that day, and it can include the very series on the screen. It says both.
- **Trying a different pick** opens a copy with the lineups and pools of that day, and with everything that came before that
  pick. It keeps nothing, and the plan of the coach is not touched.

## The staff sheet and two plans

- **The sheet** repeats what the app shows, with the same words and samples, and calculates nothing new. It has up to
  three tendencies of the opponent: the strong ones first, and weaker signals under that name if there are fewer.
- **To practice, on the sheet,** a champion is open where it would count in the five games of the role: at the turn of that player. If
  somebody takes it later in the same game, that game counts and the sheet says who, "after Loki's turn". The list in the panel counts whole
  games, as its rule says, so there that game is not open.
- **Paper:** the smallest letter is 8 points. A series with every pick and ban planned fits on one page of A4 or Letter.
  When it does not fit, whole sections go to a second page.
- **The staff notes** are plain text, up to 600 characters and 8 lines, kept only in that browser. They are about one
  matchup: choosing another opponent removes them with the series, and Undo brings them back.
- **Comparing two plans** puts next to each other how many options every role has in each game. It does not say which
  plan is better. A plan with fewer picks always keeps more options, because it has spent fewer champions, so the
  screen counts the picks and bans of both and warns when they do not match, or are in other games.

## Vision map

- **What it counts:** Control Wards only. The data has the position of the player who placed the ward, not
  that of the ward, so the map uses 100 squares of 1,500 units, about a tenth of the map on each side, and
  three stretches: minutes 0 to 10, 10 to 20, and 20 on.
- **Both sides together:** red side is mirrored across the river, so every team starts at the bottom left,
  and the top lane, the dragon and Baron stay where they are. The first plan was to turn the map around.
  That would have moved the top lane to the bottom and the dragon to Baron.
- **Left out:** about 5% of the wards were recorded with the player at the own base, which cannot be where
  the ward went. The screen says how many.
- **Teams** are compared with the LCS 2026 games they did not play. **Players** use their last 365 days on any
  team, next to the other players of the same usual role.
- **Difference with the league:** a square is marked only when 10 wards or more were placed there, or would
  be at the rate of the league, and when the gap in wards per game is larger than 2.576 standard errors, a
  99% interval. The error comes from how much the count changes from game to game. With a hundred squares,
  the usual 95% would mark some by luck.

## Players and team

- **Who remains** are the 2027 starters who played the last 2026 game of that team.
- **Habits of the team** come from its LCS 2026 games, whoever played them.
- **Habits of the players** come from their last 365 days on any team. They are compared with the other
  players of the same usual role, in the same leagues and dates, and are never added to those of the team.

## First objectives

The rates follow the rule above. The minute is the average moment when the team took the objective first,
rounded to half a minute, and only with 20 games or more. It is the only timing that is published, next to
the three wide stretches of the vision map.

## How much of this can be luck

With 124 patterns, some pass by accident. To know how many, the app works out what a team without any
habit would show: one that does in each half exactly what the league does. On average, about one Strong
and two Lean patterns would still pass. The exact figure of each team is next to its tendencies.

## No chance of winning

The brief left one thing to decide: a model that gave each draft a chance of winning. It was discarded on December 22,
2026. There are 212 games of the LCS 2026, which are few to train on and to test with games that the model has not seen.
And it is not what the app is for: it describes and counts what happened, and does not predict who wins.

## Limits

- Games of the same series are not independent, so the real intervals are somewhat wider and luck
  counts for somewhat more.
- The data does not record which team had First Selection, or what it chose. The app says the side and
  the order a team ended up with, never that it wanted them.
- These are habits of the 2026 roster. The report says how many of those players remain.
- A tendency describes what happened. It does not say why, or that it will happen again.
