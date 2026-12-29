/** The night before, in Replay, and Look ahead in Runway. Always on invented teams and series. */
import { expect, test as base, type Page } from '@playwright/test'
import { examplePlanner } from '../src/data/example.ts'
import type { Planner } from '../src/data/planner.ts'
import { loadExample } from './example.ts'

const HTML = { contentType: 'text/html', body: '<!doctype html>' }
const test = base.extend<{ app: Page }>({
  app: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.route('**/data/*.json', (route) => route.fulfill(HTML))
    await provide(page)
    expect(errors).toEqual([])
  },
})
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const lane = (page: Page, name: string) => page.locator(`[data-lane="${name}"]`)
const open = async (page: Page, address: string) => {
  await page.goto(address)
  await expect(page.locator('.lane').first()).toBeVisible()
}

test.describe('the night before', () => {
  test.beforeEach(async ({ app }) => {
    await open(app, '/#replay')
    await button(app, 'The night before').click()
  })

  test('goes through every game of the format, and the lights go down', async ({ app }) => {
    const chances = () =>
      lane(app, 'us-mid')
        .locator('.light')
        .evaluateAll((lights) => lights.map((light) => Number(getComputedStyle(light).getPropertyValue('--chance') || 1)))
    // Four games were played, and nobody knew it the night before.
    await expect(app.locator('.games__game')).toHaveCount(5)
    await expect(app.locator('.games__game').nth(4)).toHaveAttribute('aria-current', 'step')
    await expect(app.getByRole('heading', { level: 1 })).toContainText('usually left by Game 5')
    const last = await chances()
    await app.keyboard.press('2')
    const second = await chances()
    expect(second.every((chance, index) => chance > last[index]!)).toBe(true)
    await expect(lane(app, 'us-mid').locator('.lane__ahead')).toContainText('usually')
    // Here every game to come goes in a row too, under the one of what there is.
    await expect(lane(app, 'us-mid').locator('.lane__then')).toHaveCount(1)
    await app.keyboard.press('1')
    expect(await chances()).toEqual([1, 1, 1, 1, 1])
    await expect(app.locator('.lane__ahead')).toHaveCount(0)
    // Looking at the games to come plays nothing.
    await expect(app.locator('.turn--filled')).toHaveCount(0)
  })

  test('a champion says from which game it is usually gone, with its count and its pool', async ({ app }) => {
    await lane(app, 'us-mid').getByRole('button', { name: /^Orianna,/ }).click()
    await expect(app.locator('.card')).toContainText('Usually gone by Game 3, whoever picks it.')
    await expect(app.locator('.card')).toContainText('Picked in 30 of the 70 games where it was still open')
    await expect(app.locator('.card')).toContainText('The pool of Ternby:')
    await button(app, 'Close').click()
    await lane(app, 'us-mid').locator('.lane__threshold').click()
    await expect(app.locator('.card')).toContainText('Usually gone earlier:')
    // The medians and the curve of the day are not of the night before.
    await expect(app.locator('.card')).not.toContainText(/median|of the time/i)
  })

  test('once it is played, what was left goes next to what was said, and at the end for the ten', async ({ app, isMobile }) => {
    await button(app, 'One turn forward').click()
    await expect(app.locator('.turn--filled')).toHaveCount(1)
    await expect(app.getByRole('heading', { level: 1 })).toHaveText('Game 1 spends the first ones.')
    await app.keyboard.press('2')
    await expect(app.getByRole('heading', { level: 1 })).toHaveText(/^Before Game 2 the rule said \d+ comfort picks left\. There were \d+\.$/)
    if (!isMobile) await expect(lane(app, 'us-mid').locator('.lane__ahead')).toHaveText(/said \d+, left 3/)
    await expect(app.locator('.night tbody tr').filter({ hasText: 'Ternby' })).toContainText('3')
    await expect(app.locator('.night td')).toHaveCount(30)
    // The lights are the real ones: used, and not dimmed.
    await expect(lane(app, 'us-mid').locator('.light--used')).toHaveCount(2)
    await expect(app.locator('.light--level')).toHaveCount(0)

    await app.keyboard.press('4')
    for (let turn = 0; turn < 21; turn++) await app.keyboard.press('ArrowRight')
    await expect(app.getByRole('heading', { level: 1 })).toHaveText(/^The night before it said \d+\. \d+ were left\.$/)
    await expect(app.locator('.headline')).toContainText(/Off by \d\.\d for each on average, and by 0\.6 in the test, 48 series of the Example League 2029\. Taking one away per game: by \d\.\d\. One series proves nothing\.$/)
    // The same two totals close the table, over both errors of each game.
    const [, said, left] = (await app.getByRole('heading', { level: 1 }).textContent())!.match(/said (\d+)\. (\d+) /)!
    await expect(app.locator('.night__total td').last()).toHaveText(`said ${said}, left ${left}`)
    await expect(app.locator('.recap--night tfoot tr')).toHaveCount(3)
    await expect(app.locator('.recap--night tfoot tr').last()).toHaveText(/^Taking one away per game(\d\.\d){3}$/)
    await expect(app.locator('.night__cell')).toHaveCount(33)
    await expect(app.locator('.night').last()).toContainText('Next to a subtraction.')
    await expect(app.locator('.night').last()).toContainText(/Of 30 numbers, \d+ were exact/)
    await expect(app.locator('.night').last()).toContainText('1 game of the format was not played')
    // Its last words are the ones that nobody may miss, at every size.
    const isCut = () =>
      app.locator('.headline').evaluate((one) => {
        const { bottom } = one.getBoundingClientRect()
        return [...one.children].some((child) => child.getBoundingClientRect().bottom > bottom + 1)
      })
    const sizes = isMobile ? [] : [[1024, 650], [1240, 800], [1366, 768], [1440, 900], [1920, 1080]]
    expect(await isCut()).toBe(false)
    for (const [width, height] of sizes) {
      await app.setViewportSize({ width: width!, height: height! })
      expect(await isCut(), `${width} x ${height}`).toBe(false)
    }
    // Closing it leaves the table of always.
    await button(app, 'The night before').click()
    await expect(app.getByText('Harbor won the series 3-1.')).toBeVisible()
    await expect(app.locator('.night__cell')).toHaveCount(0)
  })

  test('going back to the start opens it again, and another series has its own', async ({ app }) => {
    await button(app, 'One turn forward').click()
    await button(app, 'One turn back').click()
    await expect(app.getByRole('heading', { level: 1 })).toContainText('The night before:')
    await button(app, 'Summit against Harbor').click()
    await expect(app.locator('.games__game')).toHaveCount(3)
    await expect(app.getByRole('heading', { level: 1 })).toContainText('usually left by Game 3')
  })
})

test('the lamps of the night before are all alike, and their light goes down from Game 1 to Game 5', async ({ app }) => {
  await open(app, '/#replay')
  const ofLamps = (what: 'width' | 'halo') =>
    app.locator('.light .mark').evaluateAll(
      (marks, wanted) =>
        marks.map((mark) =>
          wanted === 'width'
            ? Math.round(10 * mark.querySelector('.mark__lamp')!.getBoundingClientRect().width)
            : Number(getComputedStyle(mark, '::before').opacity),
        ),
      what,
    )
  // Where the ordinary Replay has rings, and lamps of two sizes.
  await expect(app.locator('.light .mark--contested').first()).toBeAttached()
  await button(app, 'The night before').click()
  await expect(app.locator('.light .mark--contested')).toHaveCount(0)
  await expect(app.locator('.light .mark--part').first()).toBeAttached()
  expect(new Set(await ofLamps('width')).size).toBe(1)
  const total = async () => (await ofLamps('halo')).reduce((sum, light) => sum + light, 0)
  const light: number[] = []
  for (const game of ['1', '2', '3', '4', '5']) {
    await app.keyboard.press(game)
    await app.waitForTimeout(600) // It fades.
    light.push(await total())
  }
  expect(light).toEqual(light.toSorted((a, b) => b - a))
  expect(light[4]).toBeLessThan(light[0]! / 2)
  // Once it is played it is the ordinary runway, still without the rings, and closing it brings them back.
  await button(app, 'One turn forward').click()
  await expect(app.locator('.light .mark--contested, .light .mark--part')).toHaveCount(0)
  await button(app, 'The night before').click()
  await expect(app.locator('.light .mark--contested').first()).toBeAttached()
})

test('Replay is the one of always while nobody opens it', async ({ app }) => {
  await open(app, '/#replay')
  await expect(app.locator('.games__game')).toHaveCount(4)
  await expect(app.locator('.lane__ahead, .lane__then, .night')).toHaveCount(0)
  await expect(app.locator('body')).not.toContainText(/usually/i)
  await app.keyboard.press('3')
  await expect(app.locator('.turn--filled')).toHaveCount(0)
  await expect(app.locator('.games__game').nth(2)).toHaveAttribute('aria-current', 'step')
  await button(app, 'Try a different pick').click()
  await expect(app.locator('.practice')).toBeVisible()
  await expect(app.locator('.lane__ahead, .lane__then')).toHaveCount(0)
})

test.describe('Look ahead in Runway', () => {
  test('after a long time without games is a subtraction, and says so', async ({ app }) => {
    await open(app, '/')
    await expect(app.locator('.lane__ahead')).toHaveCount(0)
    await app.locator('.games__game').nth(3).click()
    const mid = lane(app, 'us-mid')
    await expect(mid.locator('.lane__number')).toHaveText('6')
    await expect(mid.locator('.lane__ahead')).toHaveText('about 3 left by Game 4')
    await expect(app.locator('.legend .ahead-note li')).toHaveText([
      'Last game used: Dec 11, 40 days before Jan 20.',
      'So old, it only takes one away per game.',
      'Off by 0.80 on average: 48 series, Example League 2029.',
    ])
    // Nobody knows which one goes, so no lamp loses its light.
    await expect(app.locator('.light--level')).toHaveCount(0)
    await button(app, 'Help').first().click()
    await expect(app.locator('.help')).toContainText('Last game used: Dec 11, 2029, 40 days before Jan 20, 2030.')
    await expect(app.locator('.help')).toContainText('was off by 0.90, so the app does it only with 30 days or less.')
    await app.keyboard.press('Escape')
    await mid.getByRole('button', { name: /^Orianna,/ }).click()
    await expect(app.locator('.card')).toContainText('Picked in 26 of the 71 games where it was still open (37%)')
    await expect(app.locator('.card__ahead')).toContainText('Not a prediction.')
    await expect(app.locator('body')).not.toContainText(/usually (gone|left|still)/i)
    await mid.locator('.lane__threshold').click()
    await expect(app.locator('.card')).toContainText('About 5 comfort picks in Game 2')
  })

  test('with games of 30 days ago or less counts champion by champion', async ({ app }) => {
    const planner: Planner = { ...examplePlanner, lookAhead: { ...examplePlanner.lookAhead!, age: 30 } }
    await app.route('**/data/planner.json', (route) => route.fulfill({ json: planner }))
    await open(app, '/')
    await app.locator('.games__game').nth(3).click()
    const mid = lane(app, 'us-mid')
    await expect(mid.locator('.lane__ahead')).toHaveText(/^usually \d left by Game 4$/)
    // The real number and its alert are what they were.
    await expect(mid.locator('.lane__number')).toHaveText('6')
    await expect(mid.locator('.lane__status')).toHaveCount(0)
    await expect(mid.getByRole('button', { name: /^Orianna, available, 8 games.*still open about \d+% of the time by Game 4$/ })).toBeVisible()
    await mid.getByRole('button', { name: /^Orianna,/ }).click()
    await expect(app.locator('.card')).toContainText('Usually gone by Game 3, whoever picks it.')
  })

  test('says nothing where everything before is planned', async ({ app }) => {
    await open(app, '/')
    await loadExample(app)
    await app.locator('.games__game').nth(2).click()
    await expect(app.locator('.lane__ahead')).toHaveCount(0)
  })
})
