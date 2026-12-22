# How FearlessRunway decides what to show

This page explains the numbers of the Scout report. It grows with the project.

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
Everything else is left out. Under "Which tendencies repeat most?" the screen lists only the Strong
ones, up to five and never filled up. The Lean ones go apart, as weaker signals.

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

## Where a tendency happened

The evidence says in how many series and against how many opponents a pattern happened, and how many of
those games were against the team chosen as "Us". It is a description of the list, not another test.
Teams are matched by their ID in the data, because names change with sponsors.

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

## Players and team

- **Who remains** are the 2027 starters who played the last 2026 game of that team.
- **Habits of the team** come from its LCS 2026 games, whoever played them.
- **Habits of the players** come from their last 365 days on any team. They are compared with the other
  players of the same usual role, in the same leagues and dates, and are never added to those of the team.

## First objectives

The rates follow the rule above. The minute is the average moment when the team took the objective first,
rounded to half a minute, and only with 20 games or more. It is the only timing that is published.

## How much of this can be luck

With 124 patterns, some pass by accident. To know how many, the app works out what a team without any
habit would show: one that does in each half exactly what the league does. On average, about one Strong
and two Lean patterns would still pass. The exact figure of each team is next to its tendencies.

## Limits

- Games of the same series are not independent, so the real intervals are somewhat wider and luck
  counts for somewhat more.
- The data does not record which team had First Selection, or what it chose. The app says the side and
  the order a team ended up with, never that it wanted them.
- These are habits of the 2026 roster. The report says how many of those players remain.
- A tendency describes what happened. It does not say why, or that it will happen again.
