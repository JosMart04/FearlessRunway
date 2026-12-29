# Usability audit

Done on December 22, 2026, on the branch of phase 7. It checks the app against two lists that anybody can read:

- Jakob Nielsen, [10 Usability Heuristics for User Interface Design](https://www.nngroup.com/articles/ten-usability-heuristics/)
  (1994, last reviewed on January 30, 2024).
- Ben Shneiderman, [The Eight Golden Rules of Interface Design](https://www.cs.umd.edu/users/ben/goldenrules.html), as his
  page has them, from the sixth edition of *Designing the User Interface* (2016).

## How it was done

**Two sources.** First, a person who knows League of Legends and took no part in the project used the published app
without help, with five tasks. Then the agent that writes the code walked the same five tasks in the new version,
three times: with a mouse, with the keyboard alone, and on a screen of 390 px.

| Task | What it asks |
|---|---|
| 1 | Plan the picks of two games |
| 2 | Choose a ban in Scout and place it in Runway |
| 3 | Write the pool of a player without games |
| 4 | Watch a real series and try another pick |
| 5 | Get the sheet for the staff |

**Severity** follows [Nielsen's scale](https://www.nngroup.com/articles/how-to-rate-the-severity-of-usability-problems/): 0 is not a problem, 1 is cosmetic, 2 is minor, 3 is major
and 4 has to be fixed before publishing. It weighs how often it happens, how hard it is to get past, and whether it
comes back.

**Its limits.** One person and one agent are few evaluators, and the agent rates its own work: a second review found that six
of its rows were only half true. The severities are its judgement. "Checked" below means that a test or a measurement says it. A rule without a known fault is not a promise that
there is none.

## Nielsen's ten heuristics

| # | Heuristic | What the app does, checked | What failed | Severity | Fix | Status |
|---|---|---|---|---|---|---|
| 1 | Visibility of system status | The turn that waits is marked Next, and the panel says whose it is: "Next: turn 2, LYON bans." | A complete draft said nothing | 3 | "Game 1 is complete." with a button to Game 2, or to the sheet after the last game | Fixed |
| | | | With the draft complete, "Game 1 is complete." hid every other message: a pick that was refused, a plan that opened. The advisor found it in the build of this phase | 3 | What has just happened is always said, also to a screen reader, and the button to go on stays | Fixed |
| | | | Ghost Draft opened out of view under 1200 px, so its button seemed dead | 3 | It comes into view, with the keyboard on its title | Fixed |
| | | | At 1366 x 768 and 1536 x 730 the whole draft was under the edge | 3 | It stays at the bottom, and the page keeps room for it | Fixed |
| 2 | Match between the system and the real world | A light, a runway and its length are explained in the first panel and in Help | "Crew", "Flight Plan" and "Mark" said nothing to a coach | 2 | Lineups, Staff sheet, Highlight. The old addresses still open | Fixed |
| | | | "Pools as of Jan 23, 2027" looked like a mistake | 2 | The day of the plan and the last game used, apart | Fixed |
| | | | "0% with 0" is true by definition | 1 | "None left" | Fixed |
| 3 | User control and freedom | Undo goes back up to 200 steps, and brings back a series that another matchup had emptied | Scout had no Undo, and Ctrl+Z did nothing in Scout or on the sheet | 2 | The same two buttons and keys on the four screens of the plan | Fixed |
| 4 | Consistency and standards | The same bar, the same names and the same colors of both teams on every screen | The main button always said "Play it", also in the turn of a ban | 4 | It does what the turn is for, and a second press does the same. It still acted on the champion under the mouse, or replaced a ban in a turn that was not empty any more | Fixed on the second try, see below |
| | | | Champions were counted as "lights" in some places and as "comfort picks" in others | 2 | Comfort picks wherever they are counted | Fixed |
| 5 | Error prevention | Going back to the original data and opening a file ask first, and say what would be lost | A champion that nobody had went to the first free role, Top: Seraphine, Rakan, Neeko, Bard | 3 | The role where pros pick it most, with its sample. Without any game, the panel asks | Fixed |
| | | | At 1440 x 900, completing the draft sent "Reset game" to a second line, and the runways shrank. The advisor found it | 3 | The head of the draft has one height, with any message and with the longest team names | Fixed |
| | | | A pick from outside a full pool made the runways grow, and everything under them moved | 2 | The height comes from the pool, never from the draft | Fixed |
| 6 | Recognition rather than recall | The panel shows the cost of a pick before it is made, and who else has that champion | The wins of a player on a champion were one click away | 2 | "6 games, won 1 of 6", in the panel and in Scout | Fixed |
| | | | "7 7 7 7 7" seemed to say that nothing is ever spent | 3 | What would be left, next to the big number and in a thinner row: "about 3". Before phase 8, only the row | Fixed |
| 7 | Flexibility and efficiency of use | Keys for games, search, undo and replay. A light can be pressed, dragged or found by name | From Scout to the button of the ban, the keyboard needed 48 presses of Tab | 3 | It arrives with the focus on that button. When the ban was not possible, that button was another one | Fixed on the second try, see below |
| | | | Whoever plans only picks went back to the bans after each one | 3 | Next goes on after the last turn filled, and Skip bans leaves them out | Fixed |
| 8 | Aesthetic and minimalist design | The evidence of a number opens on demand | Parts of Scout that conclude nothing took a whole screen each | 2 | One line each, with the detail in a click | Fixed |
| | | | From 1200 to 1280 px some names were over others | 3 | More room for the runways, and no name over another from 1024 to 1920 px | Fixed |
| 9 | Help users recognize, diagnose, and recover from errors | A file that cannot be opened says why, and that nothing changed | A lost connection was called a damaged file, with a command for developers | 3 | "The match data did not arrive. Check the connection and try again." | Fixed |
| | | | A ban that was not possible said why, and not what to do | 2 | Each refusal ends with a way out: "Remove it first, or go to another game." | Fixed |
| | | | Scout said "not enough games" of a team where four players had already picked | 3 | It says who has picked, and names apart who cannot be measured | Fixed |
| 10 | Help and documentation | A legend on Runway, and words that explain themselves in Scout | There were no steps, no list of keys and nothing on what the data covers | 3 | Help on every screen: three steps, the keys and what the data covers. It never opens on its own | Fixed |
| | | | On a phone, the last day of each league was out of view, to the right | 2 | The dates take two lines | Fixed |
| | | | "No pro games on record" was false for a player from a league that the data does not have | 4 | It says that this data has none, and which leagues it does not cover | Fixed |

## Shneiderman's eight golden rules

| # | Rule | What the app does, checked | What failed | Severity | Fix | Status |
|---|---|---|---|---|---|---|
| 1 | Strive for consistency | Undo, redo and help are in the same place on every screen | Same faults as in heuristic 4 | 4 | — | Fixed |
| 2 | Seek universal usability | Contrast of 4.5 to 1 or more in every text of the five screens, at 1440 and 390 px. No control without a name | Four links and folds were 21 to 23 px high | 2 | 24 px or more | Fixed |
| | | | There was no way over the bar: 12 presses of Tab to the first light | 2 | "Skip to the content" is the first stop | Fixed |
| | | | Pools of 17 champions or more have rows of 19 px | 2 | Rows of 24 px would make the page taller than a laptop | **Open** |
| 3 | Offer informative feedback | A pick turns its light off on both sides, and the draft says what happened | The message of the draft broke into lines of two or three words | 2 | It has room for two whole lines | Fixed |
| | | | The panel of a small screen covered half of the draft | 3 | It opens over the draft, on the side that was not pressed | Fixed |
| 4 | Design dialogs to yield closure | A series ends in a sheet to print, save or copy | Same fault as in heuristic 1: nothing said that a draft had ended | 3 | — | Fixed |
| 5 | Prevent errors | A champion that is gone cannot be placed, and the search says so before choosing it | Same faults as in heuristic 5 | 3 | — | Fixed |
| 6 | Permit easy reversal of actions | A removed champion stays in sight and comes back in one click | Same fault as in heuristic 3 | 2 | — | Fixed |
| 7 | Keep users in control | Help, Ghost Draft and Replay start only when somebody asks. Reduced motion is respected | The focus fell out of the page in seven places, such as closing a pool or opening Replay | 3 | It always goes somewhere, and a test walks through them. Not with Escape, nor when a panel of Replay closed | Fixed on the second try, see below |
| | | | An assumed first pick was presented as if it always alternated | 3 | "A guess, so you can plan", and how it really went: it changed teams in 71 of 137 games. From 1180 to 1239 px the words were hidden | Fixed on the second try, see below |
| 8 | Reduce short-term memory load | The series, both plans and the open game are kept from one screen to another | The headline forgot the player without games, and compared pools without their samples | 3 | It names them, and says that few games make a pool look short. It said "no games" of who has a few | Fixed on the second try, see below |
| | | | The headline spoke of a whole pool with the number that the draft had left: "Blaber 14 in 78" after one pick of that player. The advisor found it | 3 | It counts the pool on record, which no draft changes | Fixed |
| | | | The blue side was shown as a habit of the team | 3 | Its line has Game 1, after a win and after a loss, next to the league. It also said "changes a lot" where it did not | Fixed on the second try, see below |

## What a second review found

On December 23, Junie, an agent with another model, read this branch without running it, and found ten faults. The advisor
checked them: six in the app and four in the code. Six rows above said "Fixed", and were only fixed in part. Each fault has
now a test that failed first.

| # | Rule | What failed | Severity | Fix |
|---|---|---|---|---|
| 1 | Prevent errors | A turn that the coach had chosen stayed chosen after another screen filled it, and the next champion replaced a ban without a word. **It was published** | 3 | A chosen turn counts only in its game, and while it is empty |
| 2 | Keep users in control | After a ban that Scout could not make, the keyboard was on a button that made a pick for the other team | 3 | It goes to the reason, and the first press on that light only looks at it |
| 3 | Consistency | With the mouse at rest on a light, a champion chosen by its name showed the other one, and Enter banned it. **It was published** | 4 | Choosing wins over looking, and the panel never changes under the keyboard |
| 4 | Keep users in control | With Help open, the arrows and the numbers moved the replay under it | 2 | No key passes through a dialog |
| 5 | Keep users in control | Escape closed a panel and the focus fell out of the page. **It was published** | 3 | It goes where Close and Done leave it, also in Replay |
| 6 | Match with the real world | "Changes a lot with the result of the game before" was said of 11 of 15 against 9 of 16 | 3 | Only with 10 games or more after a win and after a loss, 20 points apart or more. If not, the three counts alone |
| 7 | Consistency | What changed, what luck would give and "of 124 patterns" did not count the same patterns | 1 | The three count the same ones, and each team has its own total |
| 8 | Match with the real world | The headline said "no games" of a player with a few and no comfort pick | 3 | "Top has 4 games, not enough." |
| 9 | Consistency | The invented report showed a ban with 9 games, and its rule asks for 10. **It was published** | 1 | Every invented pattern passes the rule, and a test holds it |
| 10 | Visibility of system status | "A guess" was hidden from 1180 to 1239 px | 2 | It is always in words. The word "Draft" of the title makes way |

**Not only color.** Every state of a light has a form of its own, low is a line around the number and critical fills it, and
each alert is also a word. What a tooltip says is also in Help, in a panel or next to its button.

## What a second human test found

On December 23, in the published app. Each fault has now a test that failed first.

| # | Rule | What failed | Severity | Fix |
|---|---|---|---|---|
| 1 | Match with the real world | In Replay, "Try a different pick" before the start said "just before" the first pick, with no bans | 3 | It brings everything of before that pick |
| 2 | Recover from errors | A ban refused because the champion was already picked did not say how to get to that pick | 2 | A button goes to it, also in another game |
| 3 | Match with the real world | "3 games, won 2 of 2" looked like a mistake | 2 | "1 without a valid result" |
| 4 | Match with the real world | The picks of Impact as top were under "Support" | 3 | They go apart, "Played as Top, another role" |
| 5 | Recognition rather than recall | Nothing in Replay said that the two teams of the plan had a series there | 2 | "Your teams: Cloud9 against LYON", in view |
| 6 | Visibility | At 1024 x 650 the draft covered the last buttons of the panel, and "Wukong" was cut in the draft | 3 | The panel stands on the draft wherever it is, and the name comes before the role |

While checking this on a phone, the agent found one more, **already published**: the controls of Replay were cut at the left
(3). They have the width of the screen now, and a test holds it.

## What the captures of the first part showed

Before publishing it, the developer and the agent looked at the captures of the new screens. The first two were seen by the
developer, and the others by the agent. Each one has a test now.

| # | Rule | What failed | Severity | Fix |
|---|---|---|---|---|
| 1 | Match with the real world | "league median null" under the ten players of the night before | 3 | A number that does not exist takes its line away. A test goes through every screen looking for "null", "undefined" and "NaN" |
| 2 | Aesthetic and minimalist design | How Look ahead counts took half of the panel, and pushed the legend out of view | 3 | Three lines. The rest is in Help |
| 3 | Visibility | On a phone, the end of the night before cut "One series proves nothing" | 3 | The title has the height of its words |
| 4 | Prevent errors | On a phone, the light around a lamp took the tap of the one next to it | 3 | Only the lamp and its name can be pressed |
| 5 | Aesthetic and minimalist design | The ban warning was also on a champion that was already gone, over the button to go to its pick | 2 | Only while it can be picked |
| 6 | Consistency | On a phone, a letter of the role was out of a turn with the mark of a ban | 1 | The mark and the role share a line |
| 7 | Aesthetic and minimalist design | With games of 30 days ago or less, the staff sheet took two pages. It cannot be seen with the data of today | 2 | What usually goes earlier is two champions, next to the name of the player |

## What was found just before publishing it

The first one was found by the developer, using the app. The second and the third, in the review of the local build. The others,
by the tests and the measures of those three. Each one has a test now.

| # | Rule | What failed | Severity | Fix |
|---|---|---|---|---|
| 1 | Visibility | In Lineups, going down, the page of a player covered "Take it with you" and its buttons, up to 166 px, with 9 of the 10 players at 1440 x 900. **It was published** | 3 | It stops where the teams end. Nothing else that stays in place hides content for good, on any screen |
| 2 | Match with the real world | On the staff sheet, "about 2 left" and "No runway falls to 4 or fewer" looked like a contradiction | 3 | The alerts say that they count only the picks and bans already planned, and Look ahead has its own part, for both teams |
| 3 | Visibility | In a low window, "Remove it from Game 1" was at the end of the panel, out of view | 2 | What can be done goes before what only informs |
| 4 | Consistency | A panel opened as far down as the one before had been left. **It was published** | 2 | Each one opens at its title |
| 5 | Keep users in control | If the bans of the opponent arrived as a button was pressed, the keyboard lost its place | 2 | Where it goes is part of the same update |
| 6 | Aesthetic and minimalist design | With Look ahead, the staff sheet of some real teams was two pages of Letter | 2 | One page for the 56 matchups, with an example series and with one pick, and two lines of notes |

## What the first impression showed

The second part of phase 8, on December 23, 2026. The developer asked for it after using the app as somebody who does not know the
game. Heights were measured with the real teams at 1440 x 900.

| # | Rule | What failed | Severity | Fix |
|---|---|---|---|---|
| 1 | Match with the real world | Nothing said what the app is for, or what Fearless is | 3 | A welcome in the first visit, in three sentences. It never comes back once closed, and Help has it |
| 2 | Visibility | The headline began with what is missing: "Top has no games in this data" | 3 | The finding goes first |
| 3 | Aesthetic and minimalist design | Scout was 4,094 px high, and what goes to the meeting was spread over all of it | 3 | It is in one screen. The rest is closed, one row for each part: 1,533 px. No number was removed |
| 4 | Error prevention | Scout offered bans that the series of the coach no longer allowed | 2 | It says so next to each one, with the reason |
| 5 | Consistency | When the fonts arrived, the headline went up 44 px and the draft 18 px | 2 | Until they arrive, the letters of the system take the same room as ours |
| 6 | Consistency | "On record" and "in this data" were used for the same thing | 1 | "In this data", everywhere |

## Left for the developer to decide

| What | Severity | Why it was not fixed |
|---|---|---|
| Pools of 17 champions or more have rows of 19 px, under the 24 that WCAG 2.5.8 asks for | 2 | It takes 48 px more in each block. No real pool of 2027 is that long: only a coach can write one |
| At 1024 x 768, the names of our players are under the draft until a short scroll | 2 | The bar and the draft take two lines there |
| With the example series loaded, the draft covers the lower 17 px of our big numbers at 1280 x 720, and 9 px at 1536 x 730, until a short scroll. No light is covered | 2 | The notice of the example takes that line |
| On a phone, the draft is under the ten runways. The message and the next turn go with the reader, and the board does not | 2 | A way down to it is new design |
| Skip bans turns off when the page is loaded again, but for an example where only the opponent bans | 1 | Decided on purpose, not to change the saved format |
| With Seraphine next to Renata Glasc, the longer name is cut in narrow lanes | 1 | The panel has it in full |
| In Replay on a phone, the lights are 20 px wide | 1 | The ten runways fit in one view because of it |

## What holds it

- `web/e2e/usability.spec.ts`: the focus, the end of a draft, Undo on every screen, the way over the bar, a lost connection and
  the height of every control.
- `web/e2e/sizes.spec.ts`: names, numbers, lights and the draft at seven sizes, and the same heights before and after
  completing it, with the longest messages.
- `web/e2e/sticky.spec.ts`: the page of a player stops where the teams end, and on every screen moving the page is enough to see
  everything.
- `web/e2e/words.spec.ts`: no screen, panel or series says "null", "undefined" or "NaN", with the invented teams and the real ones.
- `web/e2e/welcome.spec.ts`: when the welcome is there and when it is not, its two ways in, and that nothing waits for it.
- `web/e2e/fonts.spec.ts`: nothing moves when the fonts come after the lights.
- `web/e2e/scout.spec.ts`: what goes to the meeting is in the first screen, and the rest is closed under it.
- `web/e2e/art.spec.ts`: the app with pictures of champions, and when they do not come.
- `web/e2e/help.spec.ts`: the help waits to be asked, and shows every date.
- `web/e2e/runway.spec.ts`: the main button with a mouse, the keyboard, dragging and the search.
- `web/e2e/actions.spec.ts`: a chosen turn, a refused ban, the mouse at rest, the keys under a dialog and Escape.
