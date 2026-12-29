/**
 * Replay in a real browser, at 1440 and 390 px, on invented series. The clock of the page is moved by
 * hand, so a whole run takes no time and always gives the same result.
 */
import { expect, test as base, type Page } from '@playwright/test'
import { examplePlanner } from '../src/data/example.ts'
import { exampleReplays } from '../src/data/example-replay.ts'
import type { Planner } from '../src/data/planner.ts'

class Replay {
  readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  lane = (lane: string) => this.page.locator(`[data-lane="${lane}"]`)
  light = (lane: string, champion: string) =>
    this.lane(lane).getByRole('button', { name: new RegExp(`^${champion},`) })
  button = (name: string | RegExp) => this.page.getByRole('button', { name, exact: true })
  game = (number: number) =>
    this.page.getByRole('navigation', { name: 'Games of the series' }).getByRole('button', { name: `Game ${number}` })
  message = () => this.page.locator('.draft__message')
  filled = () => this.page.locator('.turn--filled')
  recap = () => this.page.locator('.recap')
  async press(key: string, times = 1) {
    for (let i = 0; i < times; i++) await this.page.keyboard.press(key)
  }
  /** Until here the clock also moves by itself. With it stopped, only `pass` moves it, however slow the computer is. */
  async stopClock() {
    await this.page.clock.pauseAt((await this.page.evaluate(() => Date.now())) + 1_000)
  }
  /** In short steps: the screen has to draw a turn before the clock of the next one starts. */
  async pass(ms: number) {
    for (let left = ms; left > 0; left -= 40) await this.page.clock.runFor(Math.min(left, 40))
  }
}

const test = base.extend<{ replay: Replay }>({
  replay: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (entry) => entry.type() === 'error' && errors.push(entry.text()))
    await page.route('**/data/*.json', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    )
    await page.clock.install()
    await page.goto('/#replay')
    await expect(page.getByRole('group', { name: 'Playback' })).toBeVisible()
    await provide(new Replay(page))
    expect(errors).toEqual([])
  },
})

test('it says which series is on the screen, and the plan has no teams to choose here', async ({ replay }) => {
  const { page } = replay
  const strip = page.locator('.played')
  await expect(strip).toContainText('Harbor against Summit')
  await expect(strip).toContainText('Example Cup 2029, Final')
  await expect(strip).toContainText('Sep 15, 2029')
  await expect(strip).toContainText('Your plan is not here')
  await expect(page.getByLabel('Opponent')).toHaveCount(0)

  await replay.button('Summit against Harbor').click()
  await expect(strip).toContainText('Example Cup 2029, Groups')
  await expect(replay.game(3)).toHaveCount(0)
  await expect(replay.message()).toHaveText('Game 1 starts.')
})

test('a run at normal speed leaves 0.6 seconds for a pick, and double speed takes half', async ({ replay }) => {
  await replay.press('ArrowRight', 6)
  await expect(replay.filled()).toHaveCount(6)
  await replay.stopClock()
  await replay.button('Play').click()
  await replay.pass(100)
  await replay.button('2×').click()
  await replay.button('1×').click()
  // The sixth ban, then one pick every 0.6 seconds.
  await replay.pass(200)
  await expect(replay.filled()).toHaveCount(7)
  await replay.pass(500)
  await expect(replay.filled()).toHaveCount(7)
  await replay.pass(150)
  await expect(replay.filled()).toHaveCount(8)

  await replay.button('2×').click()
  await replay.pass(620)
  await expect(replay.filled()).toHaveCount(10)
  await replay.button('Pause').click()
  await replay.pass(5000)
  await expect(replay.filled()).toHaveCount(10)
})

test('it plays to the end and shows the whole series, with who won only there', async ({ replay }) => {
  const { page } = replay
  await replay.button('2×').click()
  await replay.press('Space')
  await expect(page.locator('body')).not.toContainText('won')
  // Four games: about 17 seconds.
  await replay.pass(16_000)
  await expect(replay.recap()).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText('won')
  await replay.pass(2_000)
  await expect(replay.recap()).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'From 10 of 10 comfort picks in Game 1 to 8 of 10 in Game 4.',
  )
  const mid = replay.recap().getByRole('row', { name: /Mid Ternby/ })
  await expect(mid.getByRole('cell')).toHaveText([
    /^5Oriannacomfort pick$/,
    /^3Syndracomfort pick$/,
    /^2Ahricomfort pick$/,
    /^1LeBlancnot a comfort pick$/,
  ])
  await expect(page.locator('.headline')).toContainText('Teams win without comfort picks and lose with them.')
  await expect(page.getByText('Harbor won the series 3-1.')).toBeVisible()
  // The reference is not only of that day, and says so.
  await expect(page.getByText(/It uses all the data, .* not only what was known on Sep 15, 2029/)).toBeVisible()
  await expect(page.getByText('This series is not one of them: it did not reach Game 5.')).toBeVisible()

  await replay.button('Watch again').click()
  await expect(replay.recap()).toHaveCount(0)
  await expect(replay.message()).toHaveText('Game 1 starts.')
})

test('the keyboard goes turn by turn and game by game, also after a click', async ({ replay }) => {
  await replay.press('ArrowRight', 7)
  await expect(replay.message()).toHaveText('Mosswick picks Vi, a comfort pick. 7 were left to choose from.')
  await replay.press('ArrowLeft')
  await expect(replay.message()).toHaveText('Summit bans Gwen.')
  await replay.press('4')
  await expect(replay.game(4)).toHaveAttribute('aria-current', 'step')
  await expect(replay.filled()).toHaveCount(0)
  await replay.press('ArrowLeft')
  await expect(replay.game(3)).toHaveAttribute('aria-current', 'step')
  await expect(replay.filled()).toHaveCount(20)
  // The click leaves the focus on the button, and Space still plays instead of pressing it again.
  await replay.button('0.5×').click()
  await replay.press('Space')
  await expect(replay.button('Pause')).toBeVisible()
  await replay.press('Space')
  await expect(replay.button('Play')).toBeVisible()
})

test('every pick says if it was a comfort pick, in words and with its own shape', async ({ replay }) => {
  await replay.press('4')
  await replay.press('ArrowRight', 20)
  const turn = (name: RegExp) => replay.page.getByRole('button', { name })
  await expect(turn(/Harbor pick: LeBlanc, Mid, not a comfort pick$/).locator('.mark--outside')).toBeVisible()
  const comfort = turn(/Harbor pick: Jarvan IV, Jungle, comfort pick$/)
  await expect(comfort.locator('.mark--picked')).toBeVisible()
  await expect(comfort.locator('.mark--outside')).toHaveCount(0)
  await expect(replay.light('us-mid', 'LeBlanc')).toHaveAccessibleName(/picked in this game, not a comfort pick/)
})

test('a light shows only games of before that day, and stops the series', async ({ replay }) => {
  const { page } = replay
  await replay.button('Play').click()
  await replay.pass(1000)
  await replay.light('us-mid', 'Orianna').click()
  await expect(replay.button('Play')).toBeVisible()
  const card = page.getByRole('complementary')
  await expect(card).toContainText('Still there at this point of Game 1.')
  await card.getByText('See the games').first().click()
  const days = card.locator('.evidence li')
  await expect(days).toHaveCount(7)
  for (const text of await days.allInnerTexts()) {
    expect(Date.parse(text.split('\n')[0]!)).toBeLessThan(Date.parse('Sep 15, 2029'))
  }
  await expect(card.getByRole('button', { name: 'Edit this pool' })).toHaveCount(0)
  await replay.press('Escape')
  await expect(card).toContainText('Comfort picks so far')
})

test('the plan waits as it was, and so does the replay', async ({ replay }) => {
  const { page } = replay
  const nav = page.getByRole('navigation', { name: 'Screens' })
  await nav.getByRole('link', { name: 'Runway' }).click()
  await replay.light('us-mid', 'Orianna').click()
  await replay.button('Play it with Ternby').click()
  const saved = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage)))
  const before = await saved()
  expect(before).toContain('orianna')

  await nav.getByRole('link', { name: 'Replay' }).click()
  await expect(replay.button('Play')).toBeVisible()
  await replay.press('3')
  await replay.press('ArrowRight', 9)
  await nav.getByRole('link', { name: 'Runway' }).click()
  expect(await saved()).toBe(before)
  await expect(replay.light('us-mid', 'Orianna')).toHaveAccessibleName(/picked in this game/)
  await expect(page.getByLabel('Opponent')).toHaveValue('1')
  await nav.getByRole('link', { name: 'Replay' }).click()
  await expect(replay.game(3)).toHaveAttribute('aria-current', 'step')
  await expect(replay.filled()).toHaveCount(9)
})

test.describe('trying a different pick', () => {
  const plan = async (replay: Replay) => {
    const { page } = replay
    const nav = page.getByRole('navigation', { name: 'Screens' })
    await nav.getByRole('link', { name: 'Runway' }).click()
    await replay.light('us-mid', 'Orianna').click()
    await replay.button('Play it with Ternby').click()
    await replay.game(2).click()
    await replay.light('us-mid', 'Azir').click()
    await replay.button('Play it with Ternby').click()
    await nav.getByRole('link', { name: 'Replay' }).click()
    await expect(replay.button('Play')).toBeVisible()
  }
  const saved = (page: Page) => page.evaluate(() => JSON.stringify(Object.entries(localStorage).toSorted()))

  test('opens a copy of that moment, and says that it is one', async ({ replay }) => {
    const { page } = replay
    await replay.press('2')
    // Turn 9 of Game 2: Syndra for the mid of Harbor would come later, Kai'Sa has just been picked.
    await replay.press('ArrowRight', 9)
    const last = (await replay.message().textContent())!
    await replay.button('Try a different pick').click()
    const banner = page.locator('.practice')
    await expect(banner).toContainText('Practice copy')
    await expect(banner).toContainText('Your plan is not touched.')
    await expect(banner).toContainText(/Game 2 of Harbor against Summit, Sep 15, 2029, just before \w+ picked/)
    // The eight turns of before are there, and nothing of what came later.
    await expect(replay.filled()).toHaveCount(8)
    await expect(replay.game(5)).toBeVisible()
    await expect(page.locator('.turn--chosen')).toHaveAttribute('data-slot', '8')
    expect(last).toContain('picks')

    // It is the simulator with the teams and pools of that day, and without what belongs to the plan.
    for (const name of ['Reset series', 'Load example series', 'Bo3', 'Edit this pool']) {
      await expect(replay.button(name)).toHaveCount(0)
    }
    // What to practice is of the plan, and here nobody may know what pros picked after that day.
    await replay.lane('us-mid').locator('.lane__threshold').click()
    await expect(page.getByRole('complementary').getByRole('heading', { level: 2 })).toContainText('Mid')
    await expect(page.getByText('What to practice')).toHaveCount(0)
    await expect(page.getByText('Practice it')).toHaveCount(0)
    await replay.press('Escape')
    await expect(page.getByLabel('Opponent')).toHaveCount(0)
    await expect(page.getByText('Does it matter?')).toHaveCount(0)
    await expect(replay.lane('us-top')).toContainText('Dunmore')
  })

  test('before the series starts it brings the bans of before that pick, as it says', async ({ replay }) => {
    const { page } = replay
    await expect(replay.message()).toHaveText('Game 1 starts.')
    await replay.button('Try a different pick').click()
    await expect(page.locator('.practice')).toContainText(/Game 1 of .* just before \w+ picked/)
    await expect(page.locator('.turn--ban.turn--filled')).toHaveCount(6)
    await expect(page.locator('.turn--pick.turn--filled')).toHaveCount(0)
    await expect(page.locator('.turn--chosen')).toHaveAttribute('data-slot', '6')
    // And the replay is still where it was.
    await replay.button('Back to the replay').click()
    await expect(replay.filled()).toHaveCount(0)
  })

  test('never touches the plan: what is saved, its Undo, its game and its panel', async ({ replay }) => {
    const { page } = replay
    await plan(replay)
    const before = await saved(page)
    expect(before).toContain('azir')
    await replay.press('3')
    await replay.press('ArrowRight', 12)
    const message = (await replay.message().textContent())!
    await replay.button('Try a different pick').click()

    // Three changes in the copy, one of them undone.
    const free = replay.page.locator('.lane--us .light--available button')
    for (let time = 0; time < 2; time++) {
      await free.first().click()
      await page.locator('.card__actions .button').first().click()
    }
    await replay.button('Undo').click()
    expect(await saved(page)).toBe(before)

    await replay.button('Back to the replay').click()
    await expect(replay.message()).toHaveText(message)
    await expect(replay.button('Play')).toBeVisible()
    await expect(replay.filled()).toHaveCount(12)
    expect(await saved(page)).toBe(before)

    await page.getByRole('navigation', { name: 'Screens' }).getByRole('link', { name: 'Runway' }).click()
    await expect(replay.game(2)).toHaveAttribute('aria-current', 'step')
    await expect(replay.light('us-mid', 'Azir')).toHaveAccessibleName(/picked in this game/)
    await expect(replay.light('us-mid', 'Orianna')).toHaveAccessibleName('Orianna, played in Game 1')
    // Its two steps are still there to undo, and only those.
    await replay.button('Undo').click()
    await replay.button('Undo').click()
    await expect(replay.button('Undo')).toBeDisabled()
    await expect(replay.light('us-mid', 'Orianna')).toHaveAccessibleName(/^Orianna, available/)
  })

  test('is remembered while another screen is open', async ({ replay }) => {
    const { page } = replay
    await replay.press('ArrowRight', 7)
    await replay.button('Try a different pick').click()
    await replay.light('us-jungle', 'Sejuani').click()
    await replay.button('Play it with Mosswick').click()
    const nav = page.getByRole('navigation', { name: 'Screens' })
    await nav.getByRole('link', { name: 'Lineups' }).click()
    await expect(page.locator('.crew')).toBeVisible()
    await nav.getByRole('link', { name: 'Replay' }).click()
    await expect(replay.light('us-jungle', 'Sejuani')).toHaveAccessibleName(/picked in this game/)
    await replay.button('Back to the replay').click()
    await expect(replay.message()).toContainText('Mosswick picks Vi')
  })

  test('a damaged or blocked storage makes no difference: the copy does not look at it', async ({ replay }) => {
    const { page } = replay
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new Error('nobody should write here')
      }
    })
    await replay.press('ArrowRight', 7)
    await replay.button('Try a different pick').click()
    await replay.light('us-jungle', 'Sejuani').click()
    await replay.button('Play it with Mosswick').click()
    await expect(replay.light('us-jungle', 'Sejuani')).toHaveAccessibleName(/picked in this game/)
    await expect(page.getByText('This browser does not let the app save.')).toHaveCount(0)
  })
})

test('without movement it plays the same, and no light flickers', async ({ replay }) => {
  await replay.page.emulateMedia({ reducedMotion: 'reduce' })
  await replay.button('Play').click()
  await replay.pass(3000)
  expect(await replay.filled().count()).toBeGreaterThan(7)
  await expect(replay.page.locator('.mark-change__flare')).toHaveCount(0)
})

test('nothing is wider than the page', async ({ replay }) => {
  const wide = () => replay.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await replay.press('ArrowRight', 12)
  expect(await wide()).toBe(0)
  await replay.press('4')
  await replay.press('ArrowRight', 21)
  await expect(replay.recap()).toBeVisible()
  expect(await wide()).toBe(0)
})

test.describe('at 1440 x 900', () => {
  test.skip(({ isMobile }) => isMobile)

  test('everything fits, and nothing moves while it plays', async ({ replay }) => {
    const { page } = replay
    await page.evaluate(() => document.fonts.ready)
    const extra = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
    const top = () => page.locator('.stage').evaluate((stage) => stage.getBoundingClientRect().top)
    const start = await top()
    for (let step = 0; step < 24; step++) {
      await replay.press('ArrowRight')
      expect(await extra()).toBe(0)
      expect(await top()).toBe(start)
    }
  })
})

test.describe('at 390 px', () => {
  test.skip(({ isMobile }) => !isMobile)

  test('no control and no message is cut at the side', async ({ replay }) => {
    const { page } = replay
    await replay.press('ArrowRight', 1)
    const cut = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.draft__head button, .draft__message, .draft__head .first-pick, .played button')].flatMap((one) => {
          const { left, right } = one.getBoundingClientRect()
          return left < 0 || right > document.documentElement.clientWidth ? [`${one.textContent} ${Math.round(left)} to ${Math.round(right)}`] : []
        }),
      )
    expect(await cut()).toEqual([])
    await replay.button('The night before').click()
    expect(await cut()).toEqual([])
  })

  test('both teams and the controls are in view while it plays', async ({ replay }) => {
    await replay.button('Play').click()
    await replay.pass(1500)
    for (const lane of ['us-top', 'us-support', 'them-top', 'them-support']) {
      await expect(replay.lane(lane)).toBeInViewport({ ratio: 1 })
    }
    const last = await replay.lane('them-support').boundingBox()
    const controls = await replay.page.locator('.draft__head').boundingBox()
    expect(last!.y + last!.height).toBeLessThanOrEqual(controls!.y)
  })
})

test.describe('the series of the teams of the plan', () => {
  const three: Planner = { ...examplePlanner, teams: [...examplePlanner.teams, { ...examplePlanner.teams[0]!, name: 'Lantern' }] }
  const [final, groups] = exampleReplays.series
  const go = async (page: Page, series: unknown[]) => {
    await page.route('**/data/planner.json', (route) => route.fulfill({ json: three }))
    await page.route('**/data/replay.json', (route) => route.fulfill({ json: { ...exampleReplays, series } }))
    await page.goto('/#runway')
    await page.reload()
    await expect(page.locator('.lane').first()).toBeVisible()
    await page.getByRole('navigation', { name: 'Screens' }).getByRole('link', { name: 'Replay' }).click()
    await expect(page.getByRole('group', { name: 'Playback' })).toBeVisible()
  }

  test('is offered in view, and the one that opens is still the first', async ({ replay }) => {
    const { page } = replay
    await go(page, [{ ...final, lineups: [2, 1] }, groups])
    await expect(page.locator('.played')).toContainText('Final')
    const offer = replay.button('Your teams: Summit against Harbor')
    await expect(offer).toBeInViewport({ ratio: 1 })
    await offer.click()
    await expect(page.locator('.played')).toContainText('Groups')
    await expect(offer).toHaveCount(0)
    await expect(replay.message()).toHaveText('Game 1 starts.')
  })

  test('is not offered when there is none, nor when it is already open', async ({ replay }) => {
    const { page } = replay
    await expect(page.getByText('Your teams:')).toHaveCount(0)
    await go(page, [{ ...final, lineups: [2, 1] }, { ...groups, lineups: [null, 0] }])
    await expect(page.getByText('Your teams:')).toHaveCount(0)
  })
})
