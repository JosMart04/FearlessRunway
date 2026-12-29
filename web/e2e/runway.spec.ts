/**
 * The main path of the app in a real browser, at 1440 and 390 px. It always runs on the invented
 * teams, Harbor against Summit, so it gives the same result with and without the match data.
 */
import { expect, test as base, type Page } from '@playwright/test'
import sharp from 'sharp'
import { atGame1, loadExample } from './example.ts'

class Runway {
  readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  lane = (lane: string) => this.page.locator(`[data-lane="${lane}"]`)
  light = (lane: string, champion: string) =>
    this.lane(lane).getByRole('button', { name: new RegExp(`^${champion},`) })
  game = (number: number) =>
    this.page.getByRole('navigation').getByRole('button', { name: `Game ${number}` })
  button = (name: string | RegExp) => this.page.getByRole('button', { name, exact: true })
  /** What the draft announces. The copy under the games is for small screens. */
  message = () => this.page.locator('.draft__message')

  /** Options of a runway in every game of the series. */
  options = (lane: string) =>
    this.lane(lane)
      .getByRole('listitem')
      .filter({ hasText: /^Game \d/ })
      .evaluateAll((cells) =>
        cells.map((cell) => {
          const copy = cell.cloneNode(true) as Element
          for (const old of copy.querySelectorAll('[aria-hidden]')) old.remove()
          return Number(copy.textContent.split(': ')[1])
        }),
      )

  async play(lane: string, champion: string, action: string | RegExp) {
    await this.light(lane, champion).click()
    await this.button(action).click()
  }
}

const test = base.extend<{ runway: Runway }>({
  runway: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (entry) => entry.type() === 'error' && errors.push(entry.text()))
    // The same answer that Vite gives for a missing file.
    await page.route('**/data/*.json', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    )
    await page.goto('/')
    await expect(page.getByText('Invented data.')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await provide(new Runway(page))
    expect(errors).toEqual([])
  },
})

test('a champion played in Game 1 goes out for both teams until it is removed', async ({ runway }) => {
  expect(await runway.options('us-mid')).toEqual([6, 6, 6, 6, 6])
  expect(await runway.options('them-mid')).toEqual([10, 10, 10, 10, 10])

  // The draft waits for a ban, and the cost of playing it is there too.
  await runway.light('us-mid', 'Orianna').click()
  await expect(runway.page.getByText('Playing Orianna now leaves Mid with 5 comfort picks for Game 2.')).toBeVisible()
  await runway.button('Play it with Ternby').click()
  await expect(runway.light('us-mid', 'Orianna')).toHaveAccessibleName(/picked in this game/)
  expect(await runway.options('us-mid')).toEqual([6, 5, 5, 5, 5])
  expect(await runway.options('them-mid')).toEqual([9, 9, 9, 9, 9])

  await runway.game(2).click()
  for (const lane of ['us-mid', 'them-mid']) {
    await expect(runway.light(lane, 'Orianna')).toHaveAccessibleName('Orianna, played in Game 1')
  }
  await runway.light('them-mid', 'Orianna').click()
  await expect(runway.page.getByText('Gone for both teams for the rest of the series.')).toBeVisible()
  await expect(runway.button(/^Play it/)).toHaveCount(0)
  await runway.button('Close').click()

  await runway.game(1).click()
  await runway.play('us-mid', 'Orianna', 'Remove it from Game 1')
  expect(await runway.options('us-mid')).toEqual([6, 6, 6, 6, 6])
  expect(await runway.options('them-mid')).toEqual([10, 10, 10, 10, 10])
})

test('the main button and a second press do what the next turn is for', async ({ runway }) => {
  const { page } = runway
  const turn = (number: number) => page.locator(`[data-slot="${number - 1}"] .turn__main`)
  const main = page.locator('.card .button--main')
  await expect(turn(1)).toHaveAccessibleName('Turn 1, Harbor ban: empty, next')

  // Turn 1 is a ban of ours, and turn 2 one of theirs, whoever has the light.
  await runway.light('us-mid', 'Azir').click()
  await expect(main).toHaveText('Harbor bans it')
  await expect(page.getByText('Next: turn 1, Harbor bans.')).toBeVisible()
  await runway.light('us-mid', 'Azir').click()
  await expect(turn(1)).toHaveAccessibleName('Turn 1, Harbor ban: Azir')
  await runway.light('us-mid', 'Ahri').click()
  await expect(main).toHaveText('Summit bans it')
  await main.click()
  await expect(turn(2)).toHaveAccessibleName('Turn 2, Summit ban: Ahri')

  // From the search: a pick is for the team of the turn, in the role where pros pick it.
  await turn(8).click()
  await page.getByLabel('Search champion').fill('Bard')
  await page.keyboard.press('Enter')
  await expect(main).toHaveText('Play it with Otterby')
  await expect(page.getByText('Pros picked it as Support 14 of 14 times')).toBeVisible()
  await main.click()
  await expect(turn(8)).toHaveAccessibleName('Turn 8, Summit pick: Bard, Support')

  // Turn 9 is theirs. A light of ours stays ours: it goes in our next one.
  await expect(turn(9)).toHaveAccessibleName('Turn 9, Summit pick: empty, next')
  await runway.light('us-mid', 'Syndra').click()
  await expect(main).toHaveText('Play it with Ternby')
  await expect(page.getByText('Next: turn 9, Summit picks. This one goes in turn 7, for Harbor.')).toBeVisible()
  await runway.light('us-mid', 'Syndra').click()
  await expect(turn(7)).toHaveAccessibleName('Turn 7, Harbor pick: Syndra, Mid')
  await expect(turn(9)).toHaveAccessibleName('Turn 9, Summit pick: empty, next')
})

test('Skip bans takes the draft through the picks, in every game, and keeps the bans', async ({ runway }) => {
  const { page } = runway
  const next = page.locator('.turn--next .turn__main')
  await runway.play('us-mid', 'Azir', 'Harbor bans it')
  await expect(next).toHaveAccessibleName('Turn 2, Summit ban: empty, next')
  await runway.button('Skip bans').click()
  await expect(runway.button('Skip bans')).toHaveAttribute('aria-pressed', 'true')
  await expect(next).toHaveAccessibleName('Turn 7, Harbor pick: empty, next')
  await expect(page.getByRole('button', { name: 'Turn 1, Harbor ban: Azir' })).toBeVisible()

  // Two presses for each pick, and never back to a ban.
  for (const [lane, champion, turn] of [
    ['us-mid', 'Orianna', 7],
    ['them-top', 'Gnar', 8],
    ['them-mid', 'Taliyah', 9],
    ['us-jungle', 'Vi', 10],
  ] as const) {
    await runway.light(lane, champion).click()
    await runway.light(lane, champion).click()
    await expect(page.locator(`[data-slot="${turn - 1}"]`)).toContainText(champion)
  }
  await expect(next).toHaveAccessibleName('Turn 11, Harbor pick: empty, next')
  await runway.game(2).click()
  await expect(next).toHaveAccessibleName('Turn 7, Summit pick: empty, next')

  // A ban chosen by hand still counts, and the button can be turned off.
  await page.getByRole('button', { name: 'Turn 1, Summit ban: empty' }).click()
  await runway.light('us-mid', 'Ahri').click()
  await expect(page.locator('.card .button--main')).toHaveText('Summit bans it')
  await page.keyboard.press('Escape')
  await runway.button('Skip bans').click()
  await expect(next).toHaveAccessibleName('Turn 1, Summit ban: empty, next')
})

test('a champion that nobody plays asks for the role, and names nobody', async ({ runway }) => {
  const { page } = runway
  const panel = page.getByRole('complementary')
  await runway.button('Skip bans').click()
  await page.getByLabel('Search champion').fill('Kayle')
  await page.keyboard.press('Enter')
  await expect(panel.getByText('Nothing in this data says who would play it. Choose the role.')).toBeVisible()
  await expect(runway.button('Play it')).toBeDisabled()
  await expect(panel.getByRole('group', { name: 'Role that plays it' }).locator('[aria-pressed="true"]')).toHaveCount(0)
  // Banning needs no role.
  await expect(runway.button('Summit bans it')).toBeEnabled()
  await panel.getByRole('group', { name: 'Role that plays it' }).getByText('Top').click()
  await runway.button('Play it with Quillon').click()
  await expect(page.locator('[data-slot="6"]')).toContainText('Kayle')
})

test('a ban lasts one game', async ({ runway }) => {
  await runway.play('us-mid', 'Azir', 'Summit bans it')
  await expect(runway.light('them-mid', 'Azir')).toHaveAccessibleName('Azir, banned in this game')
  expect(await runway.options('us-mid')).toEqual([5, 6, 6, 6, 6])
  expect(await runway.options('them-mid')).toEqual([9, 10, 10, 10, 10])
})

test('the example says what it is, also after editing it', async ({ runway }) => {
  const notice = runway.page.locator('.notice--example')
  await loadExample(runway.page)
  await expect(notice).toContainText('Example series. Filled by one rule')
  await atGame1(runway.page)

  await runway.light('us-mid', 'Viktor').click()
  const panel = runway.page.getByRole('complementary')
  await expect(panel.getByRole('heading', { name: 'Options regained' })).toBeVisible()
  await expect(panel.getByText('Mid Ternby 0 to 1 in Game 5')).toBeVisible()
  await expect(panel.getByRole('heading', { name: 'Options lost' })).toHaveCount(0)
  await runway.button('Play it instead of Orianna').click()
  await expect(notice).toContainText('Edited example. It started as the example series and was edited.')

  await runway.button('Undo').click()
  await expect(notice).toContainText('Example series. Filled by one rule')
})

test('an earlier game can break a later pick, which stays there marked', async ({ runway }) => {
  await runway.game(3).click()
  await runway.play('us-mid', 'Orianna', 'Play it with Ternby')
  await runway.game(1).click()
  await runway.play('them-mid', 'Orianna', 'Play it with Vespery')
  await expect(runway.page.getByText('Orianna in Game 3 no longer holds:')).toBeVisible()
  await runway.button('Go to Game 3').click()
  await expect(runway.lane('us-mid')).toContainText('Orianna is gone:')
  await runway.play('us-mid', 'Syndra', 'Play it instead of Orianna')
  await expect(runway.page.getByText('no longer holds')).toHaveCount(0)
})

test('going to three games says what is gone, and Undo brings it back', async ({ runway }) => {
  await loadExample(runway.page)
  // From the last game: it disappears while it is on the screen.
  await runway.game(5).click()
  await runway.button('Bo3').click()
  await expect(runway.message()).toHaveText(
    /^Games 4 and 5 are gone: \d+ picks removed\. Undo brings them back\.$/,
  )
  await expect(runway.game(4)).toHaveCount(0)
  await runway.button('Undo').click()
  await expect(runway.game(5)).toHaveAttribute('aria-current', 'step')
  await expect(runway.page.locator('.turn--filled').first()).toBeVisible()
})

test('three games chosen from Game 5 come back after a reload, with both plans', async ({ runway }) => {
  const { page } = runway
  const filled = () => page.locator('.turn--filled').allTextContents()
  await loadExample(runway.page)
  await runway.button('+ Plan B').click()
  await runway.game(5).click()
  await runway.button('Bo3').click()
  await expect(runway.game(3)).toHaveAttribute('aria-current', 'step')
  const before = await filled()
  expect(before.length).toBeGreaterThan(0)

  const isBack = async () => {
    await page.reload()
    await expect(page.getByText('Your work from last time is back.')).toBeVisible()
    await expect(page.getByText('could not be read')).toHaveCount(0)
    await expect(runway.game(3)).toHaveAttribute('aria-current', 'step')
    await expect(runway.button('Compare')).toBeVisible()
    expect(await filled()).toEqual(before)
  }
  await isBack()
  // What the app of before had already saved with a game that is gone.
  await page.evaluate(() => {
    const file = JSON.parse(localStorage.getItem('fearlessrunway-example')!)
    file.series.open = 4
    localStorage.setItem('fearlessrunway-example', JSON.stringify(file))
  })
  await isBack()
})

/** A ban of Vi in Game 2 that no longer holds: afterwards, Vi is picked in Game 1. */
const breakBan = async (runway: Runway) => {
  await runway.game(2).click()
  await runway.play('us-jungle', 'Vi', 'Harbor bans it')
  await runway.game(1).click()
  await runway.play('us-jungle', 'Vi', 'Play it with Mosswick')
  await runway.button('Go to Game 2').click()
}

test('a ban that no longer holds can be removed from its panel', async ({ runway }) => {
  const { page } = runway
  await breakBan(runway)
  await page.getByRole('button', { name: /Harbor ban: Vi\. Played in Game 1/ }).click()
  await expect(page.getByRole('complementary')).toContainText('Its ban in Game 2 no longer holds.')
  await runway.button('Remove it from Game 2').click()
  await expect(page.locator('.turn--filled')).toHaveCount(0)
  await expect(page.getByText('no longer holds')).toHaveCount(0)
  // Only from this game: the pick of Game 1 is still there.
  await runway.game(1).click()
  await expect(runway.light('us-jungle', 'Vi')).toHaveAccessibleName(/picked in this game/)
})

test('a dialog holds the shortcuts back, and Escape only closes it', async ({ runway }) => {
  const { page } = runway
  const { keyboard } = page
  await runway.play('us-mid', 'Orianna', 'Play it with Ternby')
  await runway.button('+ Plan B').click()
  await runway.play('us-mid', 'Syndra', 'Play it instead of Orianna')
  await runway.light('us-mid', 'Azir').click()
  const options = await runway.options('us-mid')
  const saved = () => page.evaluate(() => localStorage.getItem('fearlessrunway-example'))
  const before = await saved()

  await runway.button('Compare').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  for (const key of ['Control+z', 'Control+y', 'Control+Shift+z', '3', '/']) await keyboard.press(key)
  expect(await saved()).toBe(before)
  await expect(page.locator('.games__game').first()).toHaveAttribute('aria-current', 'step')
  await expect(dialog.locator(':focus')).toHaveCount(1)

  await keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  // What was open under it stays, and the next Escape is for it.
  await expect(page.getByRole('complementary').getByRole('heading', { name: 'Azir' })).toBeVisible()
  await keyboard.press('Escape')
  await expect(page.getByRole('complementary').getByRole('heading', { name: 'Azir' })).toHaveCount(0)
  await keyboard.press('Control+z')
  expect(await saved()).not.toBe(before)
  expect(await runway.options('us-mid')).toEqual(options)
})

test('a role without a record is not judged', async ({ runway }) => {
  await runway.page.getByLabel('Search champion').fill('Camille')
  await runway.page.keyboard.press('Enter')
  await expect(runway.page.getByText(/Unknown for Quillon, Reedmoor, and Otterby/)).toBeVisible()
  await runway.page.getByRole('group', { name: 'Role that plays it' }).getByText('Top').click()
  await runway.button('Play it with Quillon').click()
  await expect(runway.light('us-top', 'Camille')).toHaveAccessibleName(
    'Camille, picked in this game, no record in this role',
  )
  await expect(runway.lane('us-top')).toContainText('no record in this role')
})

test.describe('at 1440 x 900', () => {
  test.skip(({ isMobile }) => isMobile)

  test('everything fits, with one notice or two, and the page stays still', async ({ runway }) => {
    const { page } = runway
    const extra = () =>
      page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
    expect(await extra()).toBe(0)
    await loadExample(runway.page)
    // Where it lands: the game of the headline, with the panel of its player.
    await expect(runway.game(4)).toHaveAttribute('aria-current', 'step')
    expect(await extra()).toBe(0)
    await atGame1(runway.page)
    expect(await extra()).toBe(0)
    await runway.light('us-mid', 'Viktor').click()
    await page.getByRole('complementary').hover()
    await page.mouse.wheel(0, 2000)
    await runway.button('Play it instead of Orianna').click()
    expect(await extra()).toBe(0)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })

  test('the keyboard is enough', async ({ runway }) => {
    const { keyboard } = runway.page
    await runway.lane('us-mid').getByRole('listitem').getByRole('button').first().focus()
    await keyboard.press('ArrowRight')
    await expect(runway.light('us-mid', 'Syndra')).toBeFocused()
    // The draft waits for a ban, so that is what Enter does the second time.
    await keyboard.press('Enter')
    await keyboard.press('Enter')
    await expect(runway.light('us-mid', 'Syndra')).toHaveAccessibleName('Syndra, banned in this game')
    await keyboard.press('Control+z')
    expect(await runway.options('us-mid')).toEqual([6, 6, 6, 6, 6])
    // Going through the picks only, it plays it.
    await runway.button('Skip bans').focus()
    await keyboard.press('Space')
    await runway.light('us-mid', 'Syndra').focus()
    await keyboard.press('Enter')
    await keyboard.press('Enter')
    await expect(runway.light('us-mid', 'Syndra')).toHaveAccessibleName(/picked in this game/)
    await keyboard.press('2')
    await expect(runway.game(2)).toHaveAttribute('aria-current', 'step')
    await keyboard.press('Control+z')
    expect(await runway.options('us-mid')).toEqual([6, 6, 6, 6, 6])
    await keyboard.press('/')
    await expect(runway.page.getByLabel('Search champion')).toBeFocused()
  })

  test('a light can be dragged to a turn of the draft', async ({ runway }) => {
    const ban = runway.page.locator('[data-slot="0"]')
    await runway.light('us-mid', 'Ahri').dragTo(ban)
    await expect(ban).toContainText('Ahri')
    await expect(runway.light('us-mid', 'Ahri')).toHaveAccessibleName('Ahri, banned in this game')
  })
})

test('who picks first is one group with its name, in one line with its buttons', async ({ runway, isMobile }) => {
  const group = runway.page.getByRole('group', { name: 'First pick', exact: true })
  await expect(group.getByRole('button')).toHaveText(['Harbor', 'Summit'])
  const [words, first] = await Promise.all([group.getByText('First pick', { exact: true }), group.getByRole('button').first()].map((one) => one.boundingBox()))
  // WebKit put the words over the buttons, and Runway did not fit in the screen any more.
  expect(Math.abs(words!.y + words!.height / 2 - (first!.y + first!.height / 2))).toBeLessThan(3)
  if (!isMobile) expect((await group.boundingBox())!.height).toBeLessThan(32)
})

test('every name that opens its player has its line under it, whatever is over the runways', async ({ runway }) => {
  const { page } = runway
  const names = page.locator('.lane__who')
  await expect(names).toHaveCount(10)
  const strip = async (index: number) => {
    const { x, y, width, height } = (await names.nth(index).boundingBox())!
    const clip = { x, y: y + height / 2, width, height: height / 2 + 4 }
    return sharp(await page.screenshot({ clip, animations: 'disabled' })).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  }
  await page.mouse.move(1, 1)
  for (let index = 0; index < 10; index++) {
    await names.nth(index).scrollIntoViewIfNeeded()
    const withLine = await strip(index)
    const text = await names.nth(index).evaluate((one: HTMLElement) => {
      one.style.textDecoration = 'none'
      const range = document.createRange()
      range.selectNodeContents(one)
      return range.getBoundingClientRect().width / one.getBoundingClientRect().width
    })
    const without = await strip(index)
    const { width, height } = withLine.info
    const longest = Math.max(
      ...Array.from({ length: height }, (_, row) =>
        Array.from({ length: width }, (_, column) => (row * width + column) * 3).filter(
          (at) => Math.abs(withLine.data[at]! - without.data[at]!) + Math.abs(withLine.data[at + 2]! - without.data[at + 2]!) > 12,
        ).length,
      ),
    )
    // The line goes under all the name, but for the tails of some letters.
    expect(longest / width, await names.nth(index).innerText()).toBeGreaterThan(Math.min(1, text) * 0.6)
  }
})

test('the teams are chosen in a box of the app, and not in the one that each browser draws', async ({ runway }) => {
  for (const box of await runway.page.locator('.bar__team select').all()) {
    await expect(box).toHaveCSS('appearance', 'none')
    await expect(box).toHaveCSS('background-color', 'rgb(14, 21, 36)')
    await expect(box).toHaveCSS('background-image', /^url\("data:image\/svg/)
  }
})

test.describe('at 390 px', () => {
  test.skip(({ isMobile }) => !isMobile)

  /** Where the pressed light is, between what stays at the top of a phone and the panel. */
  const room = (page: Page) =>
    page.evaluate(() => {
      const light = document.querySelector('.light__button[aria-pressed="true"]')!.getBoundingClientRect()
      const panel = document.querySelector('.panel--open')!
      const games = document.querySelector('.games')!.getBoundingClientRect()
      return {
        over: Math.round(light.top - games.bottom),
        under: Math.round(panel.getBoundingClientRect().top - light.bottom),
        isFull: panel.scrollHeight > panel.clientHeight,
      }
    })
  for (const [width, height] of [[390, 844], [375, 667], [430, 932]] as const) {
    test(`the light that was pressed stays in view over the panel, on ${width} x ${height}`, async ({ runway }) => {
      const { page } = runway
      await page.setViewportSize({ width, height })
      // Nautilus has a warning over everything else in its panel: Summit often bans it.
      for (const [lane, champion] of [['us-mid', 'Orianna'], ['us-support', 'Nautilus'], ['them-top', 'Gnar'], ['them-mid', 'Yone']] as const) {
        await runway.light(lane, champion).tap()
        await expect(page.locator('#card-title')).toHaveText(champion)
        if (champion === 'Nautilus') await expect(page.locator('.card [role="note"]')).toBeVisible()
        await expect.poll(async () => (await room(page)).isFull).toBe(true)
        const { over, under } = await room(page)
        expect(over, `${champion}, under the games`).toBeGreaterThanOrEqual(0)
        expect(under, `${champion}, over the panel`).toBeGreaterThanOrEqual(0)
        await page.keyboard.press('Escape')
      }
    })
  }

  test('and in Replay, where the controls stay under the panel', async ({ runway }) => {
    const { page } = runway
    await page.getByRole('link', { name: 'Replay' }).click()
    await expect(page.getByRole('group', { name: 'Playback' })).toBeVisible()
    for (const lane of ['us-top', 'us-support', 'them-mid']) {
      await runway.lane(lane).locator('.light__button').last().tap()
      await expect(page.locator('.panel--open')).toBeVisible()
      expect((await room(page)).under, lane).toBeGreaterThanOrEqual(0)
      await page.keyboard.press('Escape')
    }
  })

  test('a ban that no longer holds has its own button to remove it, large enough for a finger', async ({ runway }) => {
    const { page } = runway
    await breakBan(runway)
    const remove = runway.button('Remove Vi from Game 2')
    await expect(remove).toBeVisible()
    const { width, height } = (await remove.boundingBox())!
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(24)
    await remove.tap()
    await expect(page.locator('.turn--filled')).toHaveCount(0)
    await expect(runway.message()).toHaveText('Vi is back.')
  })

  test('the message shows under the games without covering a light', async ({ runway }) => {
    const { page } = runway
    const bar = page.locator('.games')
    await runway.light('us-mid', 'Orianna').click()
    const before = await bar.boundingBox()
    await runway.button('Play it with Ternby').click()
    const message = bar.getByText('Orianna is gone for both teams from Game 2.')
    await expect(message).toBeInViewport({ ratio: 1 })
    expect(await bar.boundingBox()).toEqual(before)
    await expect(runway.light('us-mid', 'Orianna')).toBeInViewport({ ratio: 1 })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(overflow).toBe(0)
  })
})
