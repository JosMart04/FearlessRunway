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
Everything else is left out, even if that leaves fewer than five lines on the screen.

Details that change the numbers:

- **The league** is every LCS 2026 game that the team did not play, the promotion tournament included.
  Where one team's gain is the other's loss, such as sides and first objectives, that is 50%.
- **Bans** count only the games where the team could still ban the champion: not played earlier in the
  series, and not banned by the other team.
- **Bans by role** count the games with two or more bans on champions of that role. A champion belongs
  to a role when at least 60% of its 2026 picks were played there.
- **The halves** are cut between two series, never inside one. Each half is compared with the league on
  the same dates.
- **The order on the screen** is Strong before Lean, and then the interval that stays furthest from the
  league. No more than two lines come from the same family. All bans are one family, because a team that
  bans a champion often also bans its role.

## How the rule was set

The first version had no conditions 2 and 3 for Strong. The label then went to "Team Liquid bans Lux",
which happened in 1 of 57 games: the rest of the league never banned her, so any single ban looked
unusual. The two halves would have stopped that one, but not others like it, such as a champion that
Cloud9 banned in 3 of 78 games, which passed.

Both conditions were added on December 22, 2026, after a first look at the results of seven teams, and
the rule was fixed before the full table was reviewed. It changes only if a calculation is wrong, and
such a change will be written here.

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
