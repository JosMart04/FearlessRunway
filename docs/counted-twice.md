# The rule of the counts that are made twice

Write one DuckDB query that returns every row this page asks for. Use only the tables listed at the end. Join by ID, never by name.
If a sentence can be read in two ways, stop and ask before choosing.

## Words used below

- **Game:** a row of `games` with `session = 1`. Ignore every other session. Games that are not valid count too, unless a figure says otherwise.
- **Played:** a player played a champion in a game when `roster_entries` has that row. The team, the lane and the result do not matter.
- **Day of a series:** the earliest `coalesce(scheduled_start, started_at)`, as a date, over its games. All times are UTC.
- **Series S:** `series_id` 2953534, five games. **LYON** is team 54198.
- **Our players:** the rows of `lineups_2027` with team `Cloud9` and a `player_id`. The one without an ID has no record and is left out.
- **The year:** `started_at` from 2026-01-23 00:00, included, to 2027-01-23 00:00, not included.
- **Comfort pick of one of our players:** a champion that the player played in 2 games or more of the year.
- **Order inside a draft:** `draft_actions.sequence`. There are 20 turns, bans and picks mixed.

## A. Our four players in LYON's real series: `left`

Walk the drafts of Series S in order, game by game and turn by turn. LYON does what it really did. The other seat is ours.

1. **A ban by LYON** closes that champion for the rest of that game only. In the next game it is open again.
2. **A pick by LYON** spends that champion for the rest of the series, in that game and in all later ones.
3. If LYON picks a champion that our side has already picked in the series, that pick does not happen. Nothing replaces it.
4. **A ban turn of the other seat** is skipped. We ban nobody. What the real team in that seat banned or picked does not count at all.
5. **A pick turn of the other seat** is ours. Look at our players who have not picked in this game. For each one, count the comfort
   picks that are open at this moment: not spent earlier in the series or in this game, and not banned by LYON in an earlier turn
   of this game. What LYON does later in the game is not known yet.
6. Players with none open cannot pick. Of the others, the one with the **fewest open** picks now. A tie goes by role: top, jungle, mid,
   bot, support.
7. That player takes the open comfort pick with the **most games in the year**. A tie goes to the one the player played **last**, by the
   exact `started_at`. The pick is spent for the rest of the series, for both teams.
8. If nobody can pick, the turn stays empty.

One row for each of our players and game where they picked. `champion_id` is the pick, and `value` is the number counted in step 5 for that
player at that turn, with the pick itself included.

## B. Champions of before the year: `last_year` and `last_year_open`

For each of our players, the champions with **2 games or more before the year** (`started_at` before 2026-01-23 00:00) and **fewer than 2 in the
year**. Every game of the player counts, whatever the lane was.

- `last_year`: one row each, with `game` 0. `value` is the games before the year, `out_of` the games in the year, and `day` the day of the
  series of the last game before the year.
- `last_year_open`: five rows each, one per game of the walk of A. `value` is 1 if the champion is open **at that player's own turn** of that
  game, and 0 if not, with the same meaning of open as in A.5: not spent earlier in the series or in this game, and not banned by LYON in
  an earlier turn of this game. What happens after that turn does not count.

These champions are never picked in the walk. The next two figures only add them to the count, and the walk stays the same.

- `left_with`: the same rows as `last_year_open`. `value` is the number of `left` for that player and game, plus 1 if this champion is open.
- `left_with_two`: only for player 21565, with champion eaea6b00-a13f-3241-a356-04d7882fb128 together with each other champion of that
  player in `last_year`. `champion_id` is the other one. `value` is the number of `left`, plus 1 for each of the two that is open.

## C. The ten players who really played Series S: `night_left` and `night_said`

- `night_left`, games 1 to 5. The pool of each of the ten is the champions they played in 2 games or more in the 365 days before the start of
  Game 1 of Series S (`started_at` from that moment minus 365 days, included, up to that moment, not included; no game of Series S). `value` is the sum over the ten
  of their champions that nobody had played in an earlier game of the series. Bans do not count. A champion in two pools counts twice.
- `night_said`, games 2 to 5: what a fixed estimate said with the games of earlier days only.
  - Pools: 2 games or more, in series whose day is before 2026-05-24 and not earlier than 365 days before it.
  - Reference: the last 100 games with `session_valid` and a `started_at`, from series whose day is before 2026-05-24. Last by `started_at`, then by `game_id`.
  - A champion is *gone* in a reference game if somebody played it in an earlier game of the same series, and *open* if not. Banned is still open.
    Its rate is the reference games where somebody played it while open, divided by the ones where it was open.
  - If it was open in fewer than 20 of them, use the rate of all champions together: all those picks, divided by 173 times 100 minus every case of a
    champion that was gone. 173 is how many champions the game has; the tables only hold those with a pick or a ban.
  - For one player before Game n, add (1 − rate) to the power n − 1 over the pool. **Round each player to a whole number, a half goes up, and only
    then add the ten.**

## D. Comfort picks in series of five games: `comfort` and `comfort_series`

- Series whose last game is number 5, in any league and year. The start is the `started_at` of Game 1.
- For a player, the year before is the 365 days before that start (included at the far end, the start not included), without the games of that series.
- Players with **40 games or more** in it who played **all five** games of the series.
- `comfort`: one row per game number. `out_of` is the picks of those players, and `value` the ones of a champion with 2 games or more in the year before.
- `comfort_series`: `game` 0, and `value` is how many series that is.

## E. The ban on one champion: `ban_lyon` and `ban_league`

Champion 7889d995-c5bd-3d3a-a142-cbec510a328e, in series with league `LCS` and season 2026. Look at each game once for each of its two teams.

- A team in a game counts when it has a ban on record there, nobody **picked** the champion in an earlier game of that series, and the **other**
  team did not ban it in that game.
- `ban_lyon`: LYON's games. `value` is the ones where LYON banned it, and `out_of` the ones that count.
- `ban_league`: the same for every team, in the games that LYON did not play.

## What the query returns

One statement that starts with `WITH` or `SELECT`, and only reads. One row per combination, with these columns in this order:

| figure | player_id | champion_id | game | value | out_of | day | player | champion |
|---|---|---|---|---|---|---|---|---|
| text, as named above | text or NULL | text or NULL | 1 to 5, or 0 | whole number | whole number or NULL | date or NULL | name, to read | name, to read |

What a figure does not mention is NULL. The last two are only for whoever reads the result, and are not compared.

## The tables

- `series` (series_id, league, season, scheduled_start)
- `games` (series_id, session, game_id, game_number, started_at, session_valid, blue_team_id, red_team_id)
- `roster_entries` (series_id, session, game_id, player_id, team_id, champion_id): who played what. Joins to `games` by its first three columns.
- `draft_actions` (series_id, session, game_id, sequence, kind, team_id, champion_id): `kind` is `pick` or `ban`. Some drafts here have no row in `games`: ignore them.
- `lineups_2027` (team, team_id, role, player, player_id), `players` (player_id, name), `champions` (champion_id, name), `teams` (team_id, name)

## About this page

Written on December 29, 2026, and committed before the code of the example with a real series and before the SQL of the second session.
An advisor had already tried a query of its own, to see whether the rule could be answered, and it had matched. The numbers it asks for
are not here. The second session gets the page up to this heading, without this section, and a copy of the eight tables with the columns
listed above. What is corrected after somebody asks goes below this line, with its date.

**December 29, 2026.** The second session asked four questions, and this is what it was told:

- `comfort_series`: only the series that give at least one row to `comfort`. A series that reached Game 5 without a player who qualifies is
  not counted.
- `ban_lyon` and `ban_league`, its second and third questions: `game` is 0, and `champion_id` is the champion of section E.
- "These champions are never picked in the walk" means not by that player. A teammate can pick one as their own comfort pick, and it is then
  spent for everyone.

What it chose without asking:

- `last_year`: `day` and `out_of` are of that champion, and not of every game of the player.
- `comfort`: the 2 games or more in the year before are of the same player who made the pick.
