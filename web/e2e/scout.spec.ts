/**
 * Scout in a real browser, always on the invented teams: Summit has a full season and Harbor only a
 * few games.
 */
import { expect, test as base, type Page } from '@playwright/test'
import { examplePlayers } from '../src/data/example-players.ts'
import { exampleScout } from '../src/data/example-scout.ts'
import { examplePlanner } from '../src/data/example.ts'
import { unfold, unfoldAll } from './unfold.ts'

const test = base.extend<{ scout: Page }>({
  scout: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (entry) => entry.type() === 'error' && errors.push(entry.text()))
    await page.route('**/data/*.json', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    )
    await page.goto('/')
    await expect(page.locator('[data-lane]').first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await provide(page)
    expect(errors).toEqual([])
  },
})

/** The two questions of the category, word for word. */
const QUESTIONS = [
  'What pick/ban tendencies repeat most often for this opponent?',
  "How does the opponent's draft strategy shift in a Fearless Draft Game 3, 4, or 5 scenario?",
] as const

const open = async (page: Page) => {
  await page.getByRole('link', { name: 'Scout' }).click()
  await expect(page.getByRole('heading', { name: QUESTIONS[0], exact: true })).toBeVisible()
}
/** The title of that part is its main message. */
const OBJECTIVES = /dragon|objective|Void Grubs|Rift Herald/
const picks = (page: Page) => page.locator('.turn--filled').allTextContents()

test('going to Scout and back keeps the series, the game and what was open', async ({ scout }) => {
  await scout.getByRole('button', { name: 'Load example series' }).click()
  await scout.getByRole('button', { name: 'Game 3', exact: true }).click()
  const before = await picks(scout)
  expect(before.length).toBeGreaterThan(0)

  await open(scout)
  await scout.goBack()
  await expect(scout.getByRole('button', { name: 'Game 3', exact: true })).toHaveAttribute('aria-current', 'step')
  expect(await picks(scout)).toEqual(before)
  await expect(scout.locator('.notice--example')).toContainText('Example series.')
})

test('Scout and its map wait until they open, and the bans that Runway needs come after the lights', async ({ page }) => {
  const asked: string[] = []
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (!document.querySelector('[data-lane]')) return
      performance.mark('lights')
      observer.disconnect()
    }).observe(document, { childList: true, subtree: true })
  })
  page.on('request', (request) => asked.push(new URL(request.url()).pathname))
  await page.goto('/')
  await expect(page.locator('[data-lane]').first()).toBeVisible()
  // They are asked for a moment after the lights: a slow computer can be idle before that.
  await page.waitForFunction(() => performance.getEntriesByType('resource').some(({ name }) => /scout/.test(name)))
  await page.waitForLoadState('networkidle')
  const files = (name: RegExp) => asked.filter((path) => name.test(path)).length
  expect(files(/Report|vision/)).toBe(0)
  const [lights, bans] = await page.evaluate(() => [
    performance.getEntriesByName('lights')[0]!.startTime,
    performance.getEntriesByType('resource').find(({ name }) => /scout/.test(name))!.startTime,
  ])
  expect(bans).toBeGreaterThan(lights!)
  await open(page)
  expect(files(/Report/)).toBeGreaterThan(0)
  // The map waits until somebody opens it.
  await page.waitForLoadState('networkidle')
  expect(files(/vision/)).toBe(0)
  await page.getByText('Open the map').click()
  await expect(page.locator('.rift')).toBeVisible()
  expect(files(/vision/)).toBeGreaterThan(0)
})

test('every number has as many games in its list', async ({ scout }) => {
  await open(scout)
  for (const part of ['Everything that repeats', 'Their draft, game by game', OBJECTIVES]) await unfold(scout, part)
  // Those of First Selection have a test of their own.
  const numbers = scout.locator('.proof:not(#first-selection *)')
  const total = await numbers.count()
  // Four tendencies, two bans on our comfort picks, three stages and three objectives.
  expect(total).toBe(12)
  for (let index = 0; index < total; index++) {
    const said = Number.parseInt(await numbers.nth(index).innerText())
    await numbers.nth(index).click()
    const list = scout.getByRole('dialog').getByRole('list').first()
    await expect(list.getByRole('listitem')).toHaveCount(said)
    await scout.keyboard.press('Escape')
    await expect(scout.getByRole('dialog')).toHaveCount(0)
  }
})

test('the evidence names the date, the opponent, the game and the result', async ({ scout }) => {
  await open(scout)
  await scout.locator('.lead .proof').click()
  const proof = scout.getByRole('dialog')
  await expect(proof.getByRole('heading', { name: 'Bans Nautilus' })).toBeVisible()
  await expect(proof.getByText(/games count\. In the other \d+, Nautilus was already gone/)).toBeVisible()
  await expect(proof.getByText(/^\d+ times, in \d+ series against \d opponents\. Against Harbor: \d+ of \d+ games\.$/)).toBeVisible()
  await expect(proof.getByRole('listitem').first()).toHaveText(/^\w{3} \d+, 2029(Harbor|Lantern|Orchard|Quarry)Game \d(Won|Lost)$/)
})

test('a ban of theirs opens ready to confirm, with its cost, and places nothing', async ({ scout }) => {
  await open(scout)
  await scout.locator('.lead').getByRole('button', { name: 'Open in Runway' }).click()
  const panel = scout.getByRole('complementary')
  await expect(panel.getByRole('heading', { name: 'Nautilus' })).toBeVisible()
  await expect(panel.getByText('Banning Nautilus takes a comfort pick away in Game 1 only.')).toBeVisible()
  await expect(panel.getByText('Support Junipry 8 to 7 in Game 1')).toBeVisible()
  const ban = panel.getByRole('button', { name: 'Summit bans it' })
  await expect(ban).toHaveClass(/button--main/)
  await expect(scout.locator('.turn--filled')).toHaveCount(0)

  await ban.click()
  await expect(scout.locator('.turn--filled')).toHaveCount(1)
  await expect(scout.locator('.turn--filled')).toContainText('Nautilus')
})

test('a ban that is not possible in the current game says why', async ({ scout }) => {
  await scout.getByRole('button', { name: /^Nautilus,/ }).first().click()
  await scout.getByRole('button', { name: 'Play it with Junipry' }).click()
  await scout.getByRole('button', { name: 'Game 2', exact: true }).click()
  await open(scout)
  await scout.locator('.lead').getByRole('button', { name: 'Open in Runway' }).click()
  const panel = scout.getByRole('complementary')
  await expect(panel.getByText('Summit cannot ban Nautilus in Game 2: it was played in an earlier game.')).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Summit bans it' })).toHaveCount(0)
})

test('squeeze follows the series, and a champion opens with our ban', async ({ scout }) => {
  await open(scout)
  const block = scout.getByRole('region', { name: 'Where can we squeeze them?' })
  await unfold(scout, 'Where can we squeeze them?')
  await expect(block.getByText("Summit's shortest runway in Game 1 is Top: 7 comfort picks.")).toBeVisible()
  await expect(block.getByText(/Not enough games to measure for Summit: Jungle Reedmoor and Support Otterby/)).toBeVisible()
  await expect(block.getByText(/What it would cost Harbor is not known for Top Quillon/)).toBeVisible()

  await block.getByRole('button', { name: 'Gnar' }).click()
  const panel = scout.getByRole('complementary')
  await expect(panel.getByRole('heading', { name: 'Gnar' })).toBeVisible()
  await expect(panel.getByText('Top Basaltine 7 to 6 in Game 1')).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Harbor bans it' })).toHaveClass(/button--main/)
  await panel.getByRole('button', { name: 'Play it with Basaltine' }).click()

  await open(scout)
  await unfold(scout, 'Where can we squeeze them?')
  await expect(block.getByText(/Already picked in Game 1: Top Basaltine/)).toBeVisible()
  await block.getByRole('button', { name: 'Game 2' }).click()
  await expect(block.getByText("Summit's shortest runway in Game 2 is Top: 6 comfort picks.")).toBeVisible()
  await expect(block.getByRole('button', { name: 'Gnar' })).toHaveCount(0)
  // The game chosen here is the one that Runway shows.
  await scout.getByRole('link', { name: 'Runway' }).click()
  await expect(scout.getByRole('button', { name: 'Game 2', exact: true })).toHaveAttribute('aria-current', 'step')
})

test('the map says what it counts, and follows its filters', async ({ scout }) => {
  await open(scout)
  await expect(scout.getByRole('heading', { name: 'Summit wards one place more than the league: river at mid lane.' })).toBeVisible()
  await scout.getByText('Open the map').click()
  await expect(scout.getByText('Each ward counts where the player stood when placing it, not where the ward is.')).toBeVisible()
  await expect(scout.getByText('Control Wards only: trinket wards are not included.')).toBeVisible()
  const sample = scout.locator('.vision__sample')
  await expect(sample).toContainText('in 40 games')
  await scout.getByRole('button', { name: 'Blue side', exact: true }).click()
  await expect(sample).toContainText('in 20 games')
  await scout.getByRole('button', { name: 'Difference with the league' }).click()
  await expect(scout.locator('.vision__list').getByRole('listitem')).toHaveCount(1)
  await scout.getByRole('button', { name: 'Vespery' }).click()
  await expect(sample).toContainText('the other players who usually play Mid')
  await expect(scout.getByText('No square is clearly different from the league with these games.')).toBeVisible()
})

test('the map can be read without a pointer: every square, with the numbers it shows and the league', async ({ scout }) => {
  await open(scout)
  await scout.getByText('Open the map').click()
  const toggle = scout.getByRole('button', { name: 'Read every square in a table' })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.focus()
  await scout.keyboard.press('Enter')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  const table = scout.getByRole('table', { name: /^Control Wards of Summit per game/ })
  const rows = table.locator('tr[data-square]')
  await expect(rows).toHaveCount(100)
  const { width } = scout.viewportSize()!
  expect(await scout.evaluate((screen) => document.documentElement.scrollWidth - screen, width)).toBe(0)

  /** The same square, pointed at on the map and read in the table. */
  const compare = async (square: number) => {
    await scout.locator('.rift__touch').nth(square).dispatchEvent('pointerdown')
    const said = await scout.locator('.vision__point').innerText()
    const [, own, league] = said.match(/, 1 square: ([\d.]+) per game, league ([\d.]+)\.$/)!
    const row = table.locator(`tr[data-square="${square}"]`)
    await expect(row.getByRole('cell').nth(0)).toHaveText(own!)
    await expect(row.getByRole('cell').nth(1)).toHaveText(league!)
  }
  for (const square of [0, 45, 27, 72, 99]) await compare(square)
  await expect(table.getByRole('row', { name: /Column 6, row 5/ })).toContainText('Clearly more')
  // It follows the filters, as the map does.
  await scout.getByRole('button', { name: 'Blue side', exact: true }).click()
  await expect(table).toHaveAccessibleName(/, blue side, whole game: /)
  for (const square of [45, 27]) await compare(square)

  // The keyboard moves through it, and closes it.
  const box = scout.getByRole('region', { name: 'Every square of the map' })
  await box.focus()
  await scout.keyboard.press('End')
  await expect(rows.last()).toBeInViewport()
  await toggle.focus()
  await scout.keyboard.press('Enter')
  await expect(table).toHaveCount(0)
})

test('our own report opens under what they see in us, with its evidence', async ({ scout }) => {
  await open(scout)
  await scout.getByRole('combobox').first().selectOption({ label: 'Summit' })
  await scout.getByText('Open our report').click()
  const ours = scout.locator('.report__us')
  await expect(ours.getByText(/^Summit bans Nautilus \d+% of the time\.$/)).toBeVisible()
  for (const question of [
    'What pick/ban tendencies repeat most often for our team?',
    'How does our draft strategy shift in a Fearless Draft Game 3, 4, or 5 scenario?',
  ]) {
    await expect(ours.getByRole('heading', { name: question, exact: true })).toBeVisible()
  }
  await expect(ours.getByRole('heading', { name: 'Comfort picks of theirs we ban' })).toBeVisible()
  await ours.locator('.lead .proof').click()
  await expect(scout.getByRole('dialog').getByRole('heading', { name: 'Bans Nautilus' })).toBeVisible()
})

test('what the players of the opponent pick most, with their wins, their games and a way to try the ban', async ({ scout }) => {
  await open(scout)
  await unfold(scout, 'What their players pick, in full')
  const mid = scout.locator('.picks > li').nth(2)
  await expect(mid.getByRole('heading')).toHaveText('Mid Vespery')
  const [azir] = await mid.locator('ol > li').all()
  await expect(azir!).toContainText('Azir 7 of 44, won 4 of 7')
  await expect(azir!).toContainText('Pros 10% of 105 mid picks.')
  await azir!.getByText('See the games').click()
  await expect(azir!.getByRole('listitem')).toHaveCount(7)
  // Their support has another role now: the picks say which one they are from.
  await expect(scout.locator('.picks > li').nth(4)).toContainText('usually as top')
  await azir!.getByRole('button', { name: 'Open Azir in Runway, as our ban' }).click()
  await expect(scout.getByRole('complementary').getByRole('heading', { name: 'Azir' })).toBeVisible()
  await expect(scout.locator('.card .button--main')).toHaveText('Harbor bans it')
  expect(await picks(scout)).toEqual([])
  // Without a click: who is comfortable on it, and how it went.
  await expect(scout.getByRole('complementary')).toContainText('Vespery 7 games, won 4 of 7, last on')
})

test('what is not clear waits in one line, and what changed says first what luck would give', async ({ scout }) => {
  await open(scout)
  for (const title of [
    '2 of 52 patterns moved 20 points or more between halves.',
    'First Selection: no clear edge in the side or the draft order.',
  ]) {
    const fold = scout.locator('.fold').filter({ has: scout.getByRole('heading', { name: title }) })
    await expect(fold).not.toHaveAttribute('open')
    await fold.locator('summary').click()
    await expect(fold.locator('.fold__action')).toHaveText('Close')
    await expect(fold.locator('.fold__body')).toBeVisible()
  }
  await expect(scout.getByText('Luck alone would give about 3.')).toBeVisible()
  const changed = scout.locator('.changes tbody tr').first()
  await expect(changed).toContainText('Bans Orianna')
  await expect(changed).toContainText('0%, 0 of 15')
  await expect(changed).toContainText('League 13%, 10 of 80')
  await changed.getByRole('button').last().click()
  await expect(scout.getByRole('dialog').getByRole('heading', { name: 'Bans Orianna' })).toBeVisible()
})

test('a player with a new role has the picks of the other one apart, and it says whose they are', async ({ scout }) => {
  await open(scout)
  await unfold(scout, 'What their players pick, in full')
  const [support, mid] = [scout.locator('.picks > li').nth(4), scout.locator('.picks > li').nth(2)]
  await expect(support.locator('h3')).toHaveText('Support Otterby')
  await expect(support).toContainText('No record as support.')
  const other = support.getByRole('group', { name: 'Played as Top, another role' })
  await expect(other).toContainText('Played as Top, another role')
  await expect(other.locator('.picks__champion').first()).toHaveText('Ornn')
  // Nothing of it goes as if it were of the role that they have now.
  await expect(support.locator('.picks__champion')).toHaveCount(await other.locator('.picks__champion').count())
  await expect(mid.locator('.picks__other')).toHaveCount(0)
})

test('wins say how many games have no valid result, also in Runway and in Lineups', async ({ scout }) => {
  const said = /3 games, won 2 of 2, 1 without a valid result, last on/
  await scout.locator('[data-lane="them-bot"]').getByRole('button', { name: /^Zeri,/ }).click()
  await expect(scout.locator('.card')).toContainText(said)
  await scout.getByRole('navigation', { name: 'Screens' }).getByRole('link', { name: 'Lineups' }).click()
  await scout.getByRole('button', { name: /^Bot, Cindral/ }).click()
  await expect(scout.locator('.record li', { hasText: 'Zeri' })).toContainText('2 of 2, 1 without a valid result')
})

test('First Selection opens from the first pick, and every number has its games', async ({ scout }) => {
  await scout.getByRole('link', { name: 'Does it matter?' }).click()
  const block = scout.getByRole('region', { name: 'First Selection: the side or the draft order?' })
  // It waits closed in one line, and the link opens it.
  await expect(scout.getByRole('heading', { name: 'First Selection: no clear edge in the side or the draft order.' })).toBeInViewport()
  await expect(block.getByText('The first pick in Runway is a guess.')).toBeVisible()
  await expect(block.getByText('means that these games are not enough to see one. It does not mean that the choice makes no difference.')).toBeVisible()
  await expect(block.getByText('The data does not say who chose, or what')).toBeVisible()
  await expect(block.getByText(/^The team that won the previous game was on blue \d+ of \d+ times \(\d+%\)\.$/)).toBeVisible()

  const numbers = block.locator('.proof:visible')
  const total = await numbers.count()
  // Six of the league, the fact between them, eight of the opponent, and two on who picks first.
  expect(total).toBe(17)
  for (let index = 0; index < total; index++) {
    const said = Number.parseInt(await numbers.nth(index).innerText())
    await numbers.nth(index).click()
    const first = scout.getByRole('dialog').getByRole('region').first()
    await expect(first.getByRole('listitem')).toHaveCount(said)
    await scout.keyboard.press('Escape')
  }
  await scout.goBack()
  await expect(scout.locator('[data-lane]').first()).toBeVisible()
})

test('a new opponent says what it took, and Undo brings back both', async ({ scout }) => {
  await scout.getByRole('button', { name: 'Load example series' }).click()
  const before = await picks(scout)
  await open(scout)
  await scout.getByRole('combobox', { name: 'Opponent' }).selectOption({ label: 'Harbor' })
  const notice = scout.locator('.notice--example')
  await expect(notice).toHaveText(/^Now Summit against Harbor: \d+ picks removed\. Undo brings them back\. Undo$/)
  await expect(notice).toBeInViewport({ ratio: 1 })

  await notice.getByRole('button', { name: 'Undo' }).click()
  await expect(scout.getByRole('combobox', { name: 'Opponent' }).locator('option:checked')).toHaveText('Summit')
  await expect(notice).toHaveCount(0)
  await scout.getByRole('link', { name: 'Runway' }).click()
  await expect(scout.locator('.turn--filled').first()).toBeVisible()
  expect(await picks(scout)).toEqual(before)
})

test('a team with few games gets an answer, never a tendency', async ({ scout }) => {
  await open(scout)
  await scout.getByRole('combobox', { name: 'Opponent' }).selectOption({ label: 'Harbor' })
  await expect(scout.getByText('Not enough games to call anything a habit.')).toBeVisible()
  await expect(scout.getByText('Only 2 games from Game 3 on: too few to compare.')).toBeVisible()
  await expect(scout.locator('.lead, .repeat, .weaker')).toHaveCount(0)
})

test('without the pictures of the champions, nobody asks for them', async ({ scout }) => {
  const asked: string[] = []
  scout.on('request', (request) => asked.push(new URL(request.url()).pathname))
  await scout.getByRole('button', { name: 'Load example series' }).click()
  await scout.locator('[data-lane="them-top"] .light__button').first().click()
  await expect(scout.getByRole('complementary').getByRole('heading', { level: 2 })).toBeVisible()
  await open(scout)
  await unfoldAll(scout)
  await expect(scout.locator('.picks__champion').first()).toBeVisible()
  await expect(scout.locator('img')).toHaveCount(0)
  expect(asked.filter((path) => path.includes('champions'))).toEqual([])
})

test('nothing is wider than the screen', async ({ scout }) => {
  await open(scout)
  // Not innerWidth: a phone makes the page wider, and innerWidth with it, until everything fits.
  const { width } = scout.viewportSize()!
  const extra = () =>
    scout.evaluate((screen) => document.documentElement.scrollWidth - screen, width)
  expect(await extra()).toBe(0)
  // With everything open, also what waits folded inside of a part.
  await unfoldAll(scout)
  await expect(scout.locator('.rift')).toBeVisible()
  expect(await extra()).toBe(0)
  await scout.locator('.stages .proof').nth(2).click()
  const proof = scout.getByRole('dialog')
  expect(await proof.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)
})

test.describe('on a computer', () => {
  test.skip(({ isMobile }) => isMobile)

  for (const size of [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
    test(`both answers are there at ${size.width} x ${size.height} without scrolling`, async ({ scout }) => {
      await scout.setViewportSize(size)
      await open(scout)
      for (const question of QUESTIONS) {
        const block = scout.getByRole('region', { name: question })
        await expect(block.getByRole('heading', { name: question })).toBeInViewport({ ratio: 1 })
        await expect(block.locator('.answer')).toBeInViewport({ ratio: 1 })
        await expect(block.locator('.sample')).toBeInViewport({ ratio: 1 })
        await expect(block.locator('.sample')).toContainText(/\d+ of (the )?\d+.*League/)
      }
    })
  }

  test('what goes to the meeting is all in the first screen, and the rest waits closed under it', async ({ scout }) => {
    await open(scout)
    await expect(scout.locator('.brief__players ol').first()).toBeVisible()
    for (const part of [
      ...QUESTIONS,
      'What do their players pick?',
      'Which of our comfort picks do they ban?',
      'Which of their runways is shortest?',
    ]) {
      await expect(scout.getByRole('region', { name: part })).toBeInViewport({ ratio: 1 })
    }
    const folds = scout.locator('.fold')
    expect(await folds.count()).toBeGreaterThanOrEqual(8)
    for (const fold of await folds.all()) {
      await expect(fold).not.toHaveAttribute('open')
      // One row for each part: a long title takes two lines of it.
      expect((await fold.boundingBox())!.height).toBeLessThanOrEqual(70)
    }
    expect(await scout.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(2000)
  })

  test('the light that was opened stays, even with the pointer resting on another one', async ({ scout }) => {
    const light = (await scout.getByRole('button', { name: /^Azir,/ }).first().boundingBox())!
    await open(scout)
    // The link stands where the light will be, so the click leaves the pointer on it.
    const link = scout.locator('.lead').getByRole('button', { name: 'Open in Runway' })
    await link.evaluate((element, { x, y }) => {
      element.style.cssText = `position: fixed; left: ${x}px; top: ${y}px; z-index: 9`
    }, light)
    await link.click({ position: { x: 20, y: 10 } })
    const title = scout.getByRole('complementary').getByRole('heading', { level: 2 })
    await expect(title).toHaveText('Nautilus')
    await scout.waitForTimeout(250) // longer than the delay of a hover
    await expect(title).toHaveText('Nautilus')
    // Moving it to a light works as always.
    await scout.getByRole('button', { name: /^Orianna,/ }).first().hover()
    await expect(title).toHaveText('Orianna')
  })

  test('the keyboard is enough, and terms explain themselves', async ({ scout }) => {
    await open(scout)
    const { keyboard } = scout
    const number = scout.locator('.lead .proof')
    await number.focus()
    await keyboard.press('Enter')
    await expect(scout.getByRole('dialog')).toBeVisible()
    await keyboard.press('Escape')
    await expect(number).toBeFocused()

    await keyboard.press('Tab')
    await expect(scout.getByRole('tooltip')).toContainText('Only games where the champion could still be banned')
    await keyboard.press('Escape')
    await expect(scout.getByRole('tooltip')).toHaveCount(0)
    // Far below: the page scrolls to the word, and the explanation stays with it.
    await unfold(scout, OBJECTIVES)
    await scout.getByRole('button', { name: 'Void Grubs' }).focus()
    await expect(scout.getByRole('tooltip')).toBeInViewport({ ratio: 1 })
  })
})

test('the side has its three counts next to the league, and says that it goes with the result only when it does', async ({ scout }) => {
  await open(scout)
  await unfold(scout, 'Everything that repeats')
  const line = (name: string) => scout.locator('.repeat, .weaker li').filter({ hasText: name })
  const side = line('Ends up on blue side')
  await expect(side.getByText('In these games, the side changes a lot with the result of the game before.')).toBeVisible()
  const order = line('Ends up picking second')
  await expect(order).toBeVisible()
  await expect(order).not.toContainText('changes a lot')
  for (const one of [side, order]) {
    const counts = one.locator('.after-result__counts > span')
    await expect(counts).toHaveText([
      /^Game 1 \d+ of \d+ League \d+% of \d+$/,
      /^After a win \d+ of \d+ League \d+% of \d+$/,
      /^After a loss \d+ of \d+ League \d+% of \d+$/,
    ])
    // The three are every game of the line, no more and no less.
    const said = (await counts.allInnerTexts()).map((text) => /(\d+) of (\d+)/.exec(text)!.slice(1).map(Number))
    const [times, games] = said.reduce(([a, b], [c, d]) => [a! + c!, b! + d!], [0, 0])
    await expect(one).toContainText(new RegExp(`${times} of ${games} games`))
    // On a phone too, inside its line.
    const box = (await one.boundingBox())!
    for (const count of await counts.all()) {
      const { x, width } = (await count.boundingBox())!
      expect(x + width).toBeLessThanOrEqual(box.x + box.width + 1)
    }
  }
})

test.describe('what goes to the meeting', () => {
  const player = (page: Page, role: string) =>
    page.locator('.brief__players > li').filter({ has: page.getByRole('heading', { name: new RegExp(`^${role} `) }) })

  test('has the first picks of each player, and says who is level with the last one', async ({ scout }) => {
    await open(scout)
    const mid = player(scout, 'Mid')
    await expect(mid.locator('ol > li')).toHaveCount(3)
    // Out of the games under the name. These teams have other picks in each role, so each champion says its own.
    await expect(mid.locator('.brief__sample')).toHaveText('44 games')
    await expect(mid.locator('ol > li').first()).toContainText('Azir 7 games')
    await expect(mid.locator('ol > li').first()).toContainText('Won 4. Pros 10% of 105')
    await expect(mid).not.toContainText('Tied:')
    // Jinx and Aphelios, both with 4 games: the cut leaves one of them out, and says it.
    const bot = player(scout, 'Bot')
    await expect(bot.locator('ol > li')).toHaveCount(3)
    await expect(bot.locator('ol > li').last()).toContainText('4 games')
    await expect(bot).toContainText('Tied:')
    const third = await bot.locator('ol > li').last().getByRole('button').innerText()
    const level = bot.locator('.brief__level').getByRole('button')
    expect([third, await level.innerText()].toSorted()).toEqual(['Aphelios', 'Jinx'])
    await level.click()
    await expect(scout.locator('.card .button--main')).toHaveText('Harbor bans it')
    expect(await picks(scout)).toEqual([])
  })

  test('keeps a space between who is tied and why that ban is not possible', async ({ scout }) => {
    await open(scout)
    const level = player(scout, 'Bot').locator('.brief__level')
    const tied = await level.getByRole('button').innerText()
    await level.getByRole('button').click()
    await scout.getByRole('button', { name: 'Harbor bans it' }).click()
    await open(scout)
    const note = level.locator('.blocked')
    await expect(note).toContainText('No ban: ')
    await expect(level).toContainText(new RegExp(`^Tied: ${tied} No ban: `))
    // On the screen: in a line of its own, or apart from the name.
    const [name, why] = [(await level.getByRole('button').boundingBox())!, (await note.boundingBox())!]
    expect(why.y >= name.y + name.height - 4 || why.x >= name.x + name.width + 2).toBe(true)
  })

  test('says once the picks behind every percentage of the pros, where they are the same in the five roles', async ({ scout }) => {
    // As in the real league: every game has two picks of each role.
    const champions = examplePlanner.champions.map((one) => ({ ...one, picks: [4, 4, 4, 4, 4] }))
    await scout.route('**/data/planner.json', (route) => route.fulfill({ json: { ...examplePlanner, champions } }))
    await scout.route('**/data/scout.json', (route) => route.fulfill({ json: exampleScout }))
    await scout.route('**/data/players.json', (route) => route.fulfill({ json: examplePlayers }))
    await scout.reload()
    await open(scout)
    const picked = scout.getByRole('region', { name: 'What do their players pick?' })
    await expect(picked.locator('header')).toContainText(`Pros: share of ${4 * champions.length} picks in that role.`)
    const each = await picked.locator('ol small').allInnerTexts()
    expect(each.length).toBeGreaterThan(10)
    for (const text of each) expect(text).toMatch(/^(Won \d+(, \d+ without a valid result)?|No valid results)\. Pros \d+%$/)
  })

  test('never gives a player with a new role the picks of the other one', async ({ scout }) => {
    await open(scout)
    const support = player(scout, 'Support')
    await expect(support).toContainText('No record as support. 31 games as top.')
    await expect(support.getByRole('button')).toHaveCount(0)
  })

  test('has their shortest runway in plain words, and opens it', async ({ scout }) => {
    await open(scout)
    const shortest = scout.getByRole('region', { name: 'Which of their runways is shortest?' })
    await expect(shortest).toContainText('Top in Game 1: 7 comfort picks.')
    await expect(shortest).toContainText('With 7, pros picked one of them 80% of the time (200 picks). With 6, 75% (100).')
    await expect(shortest).toContainText(/Basaltine, \d+ games\. League median: \d+ \(\d+ players, /)
    await shortest.getByRole('button', { name: 'Open Top in Runway' }).click()
    await expect(scout.getByRole('complementary').getByRole('heading', { level: 2 })).toContainText('Basaltine')
  })

  test('opens the starters from the first line, with the keyboard on them', async ({ scout }) => {
    await open(scout)
    const way = scout.locator('.report__head').getByRole('button')
    await way.focus()
    await scout.keyboard.press('Enter')
    const starters = scout.locator('#starters')
    await expect(starters).toHaveAttribute('open')
    await expect(starters.locator('> summary')).toBeFocused()
    await expect(starters.locator('> summary')).toBeInViewport({ ratio: 1 })
  })
})

test('a ban that the series does not allow any more says so wherever Scout offers it, and still opens', async ({ scout }) => {
  await scout.getByRole('button', { name: /^Nautilus,/ }).first().click()
  await scout.getByRole('button', { name: 'Play it with Junipry' }).click()
  await scout.locator('[data-lane="them-mid"]').getByRole('button', { name: /^Azir,/ }).click()
  await scout.getByRole('button', { name: 'Play it with Vespery' }).click()

  await open(scout)
  await expect(scout.locator('.lead')).toContainText('Not possible in Game 1: already picked.')
  await scout.getByRole('link', { name: 'Runway' }).click()
  await scout.getByRole('button', { name: 'Game 2', exact: true }).click()
  await open(scout)
  const played = 'Not possible in Game 2: played in Game 1.'
  await expect(scout.locator('.lead')).toContainText(played)
  // In the narrow places, with fewer words.
  const short = 'No ban: played in Game 1.'
  await expect(scout.locator('.brief__players li', { hasText: 'Azir' }).last()).toContainText(short)
  await expect(scout.locator('.brief__bans li', { hasText: 'Nautilus' }).first()).toContainText(short)
  const list = await unfold(scout, 'What their players pick, in full')
  await expect(list.locator('ol > li', { hasText: 'Azir' })).toContainText(played)
  // Only next to those two: the lead, the bans on our picks, the short list and the whole one.
  await expect(scout.locator('.blocked')).toHaveCount(4)
  await scout.locator('.lead .proof').click()
  await expect(scout.getByRole('dialog')).toContainText(played)
  await scout.keyboard.press('Escape')

  await scout.getByRole('button', { name: 'Open Azir in Runway, as our ban' }).first().click()
  await expect(scout.getByRole('complementary')).toContainText('Harbor cannot ban Azir in Game 2: it was played in an earlier game.')
})
