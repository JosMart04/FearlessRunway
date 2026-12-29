/**
 * What a coach writes over the data, always on the invented teams. The champions added to Quillon,
 * who has no games, are examples.
 */
import { expect, test as base, type Page } from '@playwright/test'
import { loadExample } from './example.ts'
import { unfold } from './unfold.ts'

const KEY = 'fearlessrunway-example'
const noData = (page: Page) =>
  page.route('**/data/*.json', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  )

const test = base.extend<{ app: Page }>({
  app: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (entry) => entry.type() === 'error' && errors.push(entry.text()))
    await noData(page)
    await page.goto('/')
    await expect(page.locator('[data-lane]').first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await provide(page)
    expect(errors).toEqual([])
  },
})

const lane = (page: Page, name: string) => page.locator(`[data-lane="${name}"]`)
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const box = (page: Page) => page.getByLabel('Champion to add')
/** Of the work of the coach. The mark of the welcome, closed in another visit, is not of it. */
const stored = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((key) => !key.endsWith('-seen')))
const saved = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), KEY)
const openCrew = async (page: Page) => {
  await page.getByRole('navigation').getByRole('link', { name: 'Lineups', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('players have enough pro games')
  await expect(page.getByText('They have played together').first()).toBeVisible()
}
const add = async (page: Page, ...champions: string[]) => {
  for (const champion of champions) {
    await box(page).fill(champion)
    await box(page).press('Enter')
    await expect(page.locator('.pool__message')).toHaveText(new RegExp(`^${champion} added for`))
  }
}
const back = async (page: Page) => {
  await page.reload()
  await expect(page.locator('[data-lane], .crew').first()).toBeVisible()
}

test('an empty runway is lit in less than ten seconds, at the pace of a person', async ({ app }) => {
  const top = lane(app, 'us-top')
  await expect(top).toContainText('No games of Quillon in this data. It does not cover the Rival League 2029.')
  const start = Date.now()
  await button(app, 'Add champions').last().click()
  await expect(box(app)).toBeFocused()
  for (const typed of ['camil', 'gna', 'jax', 'ren', 'orn']) {
    await app.keyboard.type(typed, { delay: 120 })
    await app.keyboard.press('Enter')
  }
  await expect(top.locator('.mark--added')).toHaveCount(5)
  expect(Date.now() - start).toBeLessThan(10_000)
  await expect(top.getByRole('button', { name: 'Camille, available, added by you' })).toBeVisible()
  await expect(top).toContainText('5 added by you')
})

test('the alert waits until the list is done, and never gives a percentage', async ({ app }) => {
  await button(app, 'Add champions').last().click()
  await add(app, 'Camille', 'Gnar', 'Jax')
  const top = lane(app, 'us-top')
  await expect(top).toHaveClass(/lane--clear/)
  await button(app, 'Done').click()
  await expect(top).toHaveClass(/lane--low/)
  await expect(app.getByRole('heading', { level: 1 })).toHaveText('Top is running short in Game 1.')
  await expect(app.locator('.headline')).toContainText('all 3 added by you. No percentage')
  await expect(app.locator('.headline')).not.toContainText('%')
})

test('a removed light lowers the number, and the curve says it is the one from before', async ({ app }) => {
  const mid = lane(app, 'us-mid')
  await mid.locator('.lane__threshold').click()
  await button(app, 'Edit this pool').click()
  await button(app, 'Remove Azir').click()
  await expect(mid.getByRole('button', { name: 'Azir, available, removed by you' })).toBeVisible()
  await button(app, 'Done').click()
  await mid.locator('.lane__threshold').click()
  const panel = app.getByRole('complementary')
  await expect(panel).toContainText('Ternby has 5 champions to choose from in Game 1: 6 comfort picks, and you removed 1.')
  await expect(panel).toContainText('In this data, before your change: with 6 left, pros picked a comfort champion 75% of the time')

  // It comes back with its games, from the light itself.
  await mid.getByRole('button', { name: /^Azir/ }).click()
  await expect(panel).toContainText('Removed by you')
  await panel.getByRole('button', { name: 'Restore' }).click()
  await expect(mid.getByRole('button', { name: 'Azir, available, 4 games, contested' })).toBeVisible()
  await expect(mid).toContainText('from 34 games')
})

test('everything the coach writes can be undone, one step at a time', async ({ app }) => {
  await button(app, 'Add champions').last().click()
  await add(app, 'Camille', 'Gnar')
  await app.keyboard.press('Control+z')
  await expect(lane(app, 'us-top').locator('.mark--added')).toHaveCount(1)
  await expect(box(app)).toBeVisible()
  await app.keyboard.press('Control+z')
  await expect(lane(app, 'us-top')).toContainText('No games of Quillon in this data. It does not cover the Rival League 2029.')
  await app.keyboard.press('Control+y')
  await expect(lane(app, 'us-top').locator('.mark--added')).toHaveCount(1)
})

test('Scout uses the pool: the unknown cost is next to its claim, and goes away', async ({ app }) => {
  const nav = app.getByRole('navigation')
  await nav.getByRole('link', { name: 'Scout' }).click()
  const squeeze = await unfold(app, 'Where can we squeeze them?')
  const free = squeeze.getByRole('heading', { name: /^Costs us nothing in this data/ }).first()
  await expect(free).toHaveText('Costs us nothing in this dataNot known for Top Quillon')
  await expect(squeeze.getByRole('button', { name: 'Gnar' })).toHaveCount(1)

  await squeeze.getByRole('button', { name: 'Add champions for Quillon' }).click()
  await add(app, 'Gnar')
  await button(app, 'Done').click()
  await nav.getByRole('link', { name: 'Scout' }).click()
  await unfold(app, 'Where can we squeeze them?')
  await expect(squeeze.getByText('Not known for')).toHaveCount(0)
  await expect(squeeze.getByRole('heading', { name: 'Costs us one option: Top' })).toBeVisible()
  await expect(squeeze.getByRole('heading', { name: 'Costs us nothing, counting your changes' }).first()).toBeVisible()
  await expect(squeeze.getByText('Costs us nothing in this data')).toHaveCount(0)
})

test('a visit alone stores nothing, and the work of the coach comes back after a reload', async ({ app }) => {
  await openCrew(app)
  await app.getByRole('navigation').getByRole('link', { name: 'Runway' }).click()
  await app.getByRole('button', { name: 'Game 2', exact: true }).click()
  expect(await stored(app)).toEqual([])

  await button(app, 'Add champions').last().click()
  await add(app, 'Camille', 'Gnar')
  await button(app, 'Highlight Gnar').click()
  await button(app, 'Done').click()
  await lane(app, 'us-mid').getByRole('button', { name: /^Orianna/ }).click()
  await button(app, 'Play it with Ternby').click()
  expect(await stored(app)).toEqual([KEY])
  expect(await app.evaluate(() => sessionStorage.length)).toBe(0)
  expect(await app.context().cookies()).toEqual([])

  await back(app)
  await expect(app.getByText('Your work from last time is back.')).toBeVisible()
  await expect(app.getByRole('button', { name: 'Game 2', exact: true })).toHaveAttribute('aria-current', 'step')
  await expect(lane(app, 'us-top').getByRole('button', { name: /^Gnar.*added by you.*highlighted by you$/ })).toBeVisible()
  await expect(lane(app, 'us-mid').getByRole('button', { name: /^Orianna, picked in this game/ })).toBeVisible()
})

test('three ways of starting over, each with its own reach', async ({ app }) => {
  await loadExample(app)
  await button(app, 'Add champions').last().click()
  await add(app, 'Camille')
  await button(app, 'Done').click()
  await lane(app, 'us-mid').locator('.lane__threshold').click()
  await button(app, 'Edit this pool').click()
  await button(app, 'Remove Azir').click()
  await button(app, 'Done').click()

  await button(app, 'Reset series').click()
  await expect(app.locator('.turn--filled')).toHaveCount(0)
  await expect(lane(app, 'us-top').locator('.mark--added')).toHaveCount(1)
  await expect(lane(app, 'us-mid').locator('.mark--removed')).toHaveCount(1)

  await openCrew(app)
  await app.getByRole('button', { name: /^Mid, Ternby/ }).click()
  await button(app, 'Restore only Ternby').click()
  await expect(app.getByRole('button', { name: 'Mid, Ternby: 6 champions' })).toBeVisible()
  await expect(app.getByRole('button', { name: 'Top, Quillon: 1 champion' })).toBeVisible()

  await button(app, 'Back to the original data').click()
  const question = app.getByRole('dialog')
  await expect(question).toContainText('This removes your notes on 1 player.')
  await question.getByRole('button', { name: 'Keep it' }).click()
  expect(await stored(app)).toEqual([KEY])
  await button(app, 'Back to the original data').click()
  await question.getByRole('button', { name: 'Remove everything of mine' }).click()
  await expect(app.getByText('This is the original data.')).toBeVisible()
  expect(await stored(app)).toEqual([])
  await app.locator('.notices').getByRole('button', { name: 'Undo' }).click()
  await expect(app.getByRole('button', { name: 'Top, Quillon: 1 champion' })).toBeVisible()
  expect(await stored(app)).toEqual([KEY])
})

test('nobody is in two spots: a starter of another team is swapped, or nothing happens', async ({ app }) => {
  await openCrew(app)
  await app.getByRole('button', { name: /^Bot, Ferrowe/ }).click()
  const change = app.getByLabel('Player for Harbor Bot')
  await change.fill('cindral')
  await expect(app.getByRole('option', { name: /Cindral.*Summit Bot/ })).toBeVisible()
  await change.press('Enter')
  const question = app.getByRole('dialog')
  await expect(question).toContainText('Cindral already has a spot.')
  await expect(question).toContainText('Cindral goes from Summit Bot to Harbor Bot.')
  await expect(question).toContainText('Ferrowe goes from Harbor Bot to Summit Bot.')
  await question.getByRole('button', { name: 'Cancel' }).click()
  await expect(app.getByRole('button', { name: /^Bot, Ferrowe/ })).toHaveCount(1)

  await change.fill('cindral')
  await change.press('Enter')
  await question.getByRole('button', { name: 'Swap them' }).click()
  await expect(app.locator('.team--us').getByRole('button', { name: /^Bot, Cindral/ })).toBeVisible()
  await expect(app.locator('.team--them').getByRole('button', { name: /^Bot, Ferrowe/ })).toBeVisible()
  await expect(app.locator('.dossier__message')).toHaveText('Swapped: Cindral to Harbor Bot, Ferrowe to Summit Bot.')

  // Somebody without a spot just takes it, and all of it is there after a reload.
  await app.getByRole('button', { name: /^Mid, Ternby/ }).click()
  await app.getByLabel('Player for Harbor Mid').fill('tarn')
  await app.getByLabel('Player for Harbor Mid').press('Enter')
  await expect(question).toHaveCount(0)
  await expect(app.getByRole('button', { name: 'Mid, Tarnwell: 6 champions' })).toBeVisible()
  await back(app)
  await expect(app.getByRole('button', { name: 'Mid, Tarnwell: 6 champions' })).toBeVisible()
  await app.getByRole('navigation').getByRole('link', { name: 'Runway' }).click()
  await expect(lane(app, 'us-mid').getByRole('button', { name: /^Ryze/ })).toBeVisible()
  await lane(app, 'us-mid').getByRole('button', { name: /^Ryze/ }).click()
  await app.getByText('See the games').click()
  await expect(app.locator('.evidence').getByRole('listitem')).toHaveCount(6)

  // The report does not give the new player the numbers of the one before.
  await app.getByRole('navigation').getByRole('link', { name: 'Scout' }).click()
  await app.locator('#starters > summary').click()
  await expect(app.locator('.who').getByText('Changed by you')).toHaveCount(1)
})

test('a role that is new starts empty, with the record in the other one still there', async ({ app }) => {
  await openCrew(app)
  await app.getByRole('button', { name: /^Support, Otterby/ }).click()
  await expect(app.locator('.crew__head')).toContainText('Otterby has 58 in this data, usually as top: none in this role.')
  await expect(app.getByText('5 comfort picks as top, which light nothing here')).toBeVisible()
  await app.getByRole('button', { name: '7 games, see them' }).click()
  await expect(app.locator('.record__games').getByRole('listitem')).toHaveCount(7)
})

test.describe('the app opens whatever the browser holds', () => {
  const open = async (page: Page, prepare: () => Promise<unknown>) => {
    await noData(page)
    await prepare()
    await page.goto('/')
    await expect(page.locator('[data-lane] .light').first()).toBeVisible()
  }
  const holding = (page: Page, text: string) => () =>
    page.addInitScript(([key, value]) => {
      if (!localStorage.getItem('tried')) localStorage.setItem(key!, value!)
    }, [KEY, text])

  test('damaged', async ({ page }) => {
    await open(page, holding(page, '{"app":"FearlessRunway","ver'))
    await expect(page.getByText('What you had saved is damaged.')).toBeVisible()
    await expect(lane(page, 'us-mid')).toContainText('from 34 games')
  })

  test('from another version', async ({ page }) => {
    await open(page, holding(page, '{"app":"FearlessRunway","version":99}'))
    await expect(page.getByText('Saved by another version of the app.')).toBeVisible()
  })

  test('with one part that is wrong', async ({ page }) => {
    const pools = { 'example-quillon:top': [['<img src=x onerror=alert(1)>', 'added', false]] }
    const start = { matchup: ['Summit', 'Harbor'], lineups: {}, pools }
    const games = [0, 1, 2].map((game) => ({ firstPick: game % 2 ? 'them' : 'us', assumed: true, turns: Array(20).fill(null) }))
    const series = { format: 'bo3', games, example: 'none', open: 0 }
    await open(page, holding(page, JSON.stringify({ app: 'FearlessRunway', version: 1, ...start, series })))
    await expect(page.getByText('Part of what you had saved could not be read: your notes on the players. The rest is here.')).toBeVisible()
    await expect(page.locator('.bar__team--us option:checked')).toHaveText('Summit')
    await expect(page.locator('img')).toHaveCount(0)
  })

  test('when it does not let the app look, or write', async ({ page }) => {
    await open(page, () =>
      page.addInitScript(() =>
        Object.defineProperty(window, 'localStorage', {
          get: () => {
            throw new DOMException('Not here', 'SecurityError')
          },
        }),
      ),
    )
    // It cannot know that somebody has been here, so the welcome is there in every visit.
    await button(page, 'Close the welcome').click()
    await expect(page.getByText('This browser does not let the app save.')).toBeVisible()
    await button(page, 'Add champions').last().click()
    await add(page, 'Camille')
  })

  test('when it is full', async ({ page }) => {
    await open(page, () =>
      page.addInitScript(() => {
        Storage.prototype.setItem = () => {
          throw new DOMException('Full', 'QuotaExceededError')
        }
      }),
    )
    await expect(page.getByText('does not let the app save')).toHaveCount(0)
    await button(page, 'Add champions').last().click()
    await add(page, 'Camille')
    await expect(page.getByText('This browser does not let the app save.')).toBeVisible()
  })
})

test('a smaller number from a list does not deny the headline: it says where it comes from', async ({ app }) => {
  const title = app.getByRole('heading', { level: 1 })
  await expect(title).toHaveText('Mid is the shortest known runway.')
  await expect(app.locator('.headline p')).toContainText('Mosswick 11 in 53. Top has none.')
  await button(app, 'Add champions').last().click()
  await add(app, 'Camille', 'Gnar', 'Jax', 'Renekton', 'Ornn')
  await button(app, 'Done').click()
  await expect(title).toHaveText("Mid is Harbor's shortest runway in this data.")
  await expect(app.locator('.headline')).toContainText('Top has 5, from your list. Few games in this data make a pool look short: Ternby has 6 comfort picks in 34, Mosswick 11 in 53.')

  // The same for the opponent, in Runway and in Squeeze.
  await button(app, 'Add champions').first().click()
  await add(app, 'Bard', 'Rell', 'Leona')
  await button(app, 'Done').click()
  await app.getByRole('navigation').getByRole('link', { name: 'Scout' }).click()
  const squeeze = await unfold(app, 'Where can we squeeze them?')
  await expect(squeeze.locator('.answer')).toHaveText("In this data, Summit's shortest runway in Game 1 is Top: 7 comfort picks.")
  await expect(squeeze.getByText('Support has 3, from your list.')).toBeVisible()
  await expect(squeeze.getByRole('heading', { name: 'From your list, not compared with the record' })).toBeVisible()
})

test('a champion without games in this data is written, picked and banned, and says so', async ({ app }) => {
  await button(app, 'Add champions').last().click()
  await box(app).fill('kay')
  await expect(app.getByRole('option', { name: /Kayle.*no games in this data/ })).toBeVisible()
  await box(app).press('Enter')
  await add(app, 'Illaoi')
  await expect(app.locator('.pool__list')).toContainText('Added by you, no games in this data')
  await button(app, 'Done').click()
  const top = lane(app, 'us-top')
  await top.getByRole('button', { name: 'Kayle, available, added by you, no games in this data' }).click()
  await expect(app.getByRole('complementary')).toContainText('No games in this data: it knows Kayle only by name')
  await button(app, 'Play it with Quillon').click()
  await app.getByRole('button', { name: 'Game 2', exact: true }).click()
  await expect(top.getByRole('button', { name: 'Kayle, played in Game 1, added by you' })).toBeVisible()
  // Also for somebody who does not have it in a pool.
  await app.getByLabel('Search champion').fill('teemo')
  await app.keyboard.press('Enter')
  await button(app, 'Summit bans it').click()
  await expect(app.locator('.turn--filled')).toContainText('Teemo')
  await back(app)
  await expect(top.getByRole('button', { name: 'Kayle, played in Game 1, added by you' })).toBeVisible()
})

const choose = (page: Page, text: string) =>
  page.getByLabel('File to open').setInputFiles({ name: 'work.json', mimeType: 'application/json', buffer: Buffer.from(text) })

test('Undo waits while the app asks something', async ({ app }) => {
  await openCrew(app)
  await add(app, 'Camille', 'Gnar')
  const before = await saved(app)
  await app.locator('.kept').getByRole('button', { name: 'Back to the original data' }).click()
  await expect(app.getByRole('dialog')).toBeVisible()
  await app.keyboard.press('Control+z')
  expect(await saved(app)).toEqual(before)
  await app.keyboard.press('Escape')
  await expect(app.getByRole('dialog')).toHaveCount(0)
  await app.keyboard.press('Control+z')
  expect(await saved(app)).not.toEqual(before)
})

test('a file takes the work to another browser, and Undo brings back what was there', async ({ app }) => {
  await button(app, 'Add champions').last().click()
  await add(app, 'Camille', 'Kayle')
  await button(app, 'Done').click()
  await lane(app, 'us-mid').getByRole('button', { name: /^Orianna/ }).click()
  await button(app, 'Play it with Ternby').click()
  await openCrew(app)
  const download = app.waitForEvent('download')
  await button(app, 'Save a file').click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^fearlessrunway-\d{4}-\d\d-\d\d\.json$/)
  const path = await file.path()

  await button(app, 'Back to the original data').click()
  await app.getByRole('dialog').getByRole('button', { name: 'Remove everything of mine' }).click()
  await app.getByLabel('Opponent').selectOption({ label: 'Harbor' })
  await app.getByLabel('File to open').setInputFiles(path)
  const question = app.getByRole('dialog')
  await expect(question).toContainText('It has your notes on 1 player and the series, with 1 pick.')
  await expect(question).toContainText('It replaces what you have now: the matchup Summit against Harbor.')
  await question.getByRole('button', { name: 'Replace mine with it' }).click()
  await expect(app.getByText('Your file is open.')).toBeVisible()
  await expect(app.getByText('removed')).toHaveCount(0)
  await expect(app.getByRole('button', { name: 'Top, Quillon: 2 champions' })).toBeVisible()
  await app.locator('.notices').getByRole('button', { name: 'Undo' }).click()
  await expect(app.locator('.bar__team--us option:checked')).toHaveText('Summit')
})

test('a file that is not right changes nothing, and says why', async ({ app }) => {
  await openCrew(app)
  await app.getByLabel('Champion to add').fill('Camille')
  await app.getByLabel('Champion to add').press('Enter')
  const before = await saved(app)
  const good = JSON.stringify(before)
  const said = app.locator('.kept__said')
  const bad: [string, string][] = [
    [good.slice(0, 90), 'It is incomplete, or holds something that this app does not write.'],
    ['{"app":"Other"}', 'It is not a file of FearlessRunway.'],
    [good.replace('"version":2', '"version":7'), 'It is from another version of the app.'],
    [good + ' '.repeat(70_000), 'It is larger than 64 KB'],
    [good.replace(/"pools":\{.*?\]\]\}/, '"pools":{"example-quillon:top":[["<img src=x onerror=alert(1)>","added",false]]}'), 'Its notes have a player or a champion that this app does not know'],
  ]
  for (const [text, reason] of bad) {
    await choose(app, text)
    await expect(said).toContainText('Nothing changed: the file was not opened.')
    await expect(said).toContainText(reason)
    await expect(app.getByRole('dialog')).toHaveCount(0)
    expect(await saved(app)).toEqual(before)
  }
  await expect(app.locator('img')).toHaveCount(0)
})

test('a file with somebody in two spots says who, and offers a swap or nothing', async ({ app }) => {
  await openCrew(app)
  await app.getByLabel('Champion to add').fill('Camille')
  await app.getByLabel('Champion to add').press('Enter')
  const text = JSON.stringify({ ...(await saved(app)), lineups: { 'Harbor:bot': 'example-cindral' } })
  const question = app.getByRole('dialog')
  await choose(app, text)
  await expect(question).toContainText('Cindral is in Harbor Bot and Summit Bot. Nobody can be in two spots.')
  await expect(question).toContainText('Cindral plays Harbor Bot, and Ferrowe plays Summit Bot')
  await question.getByRole('button', { name: 'Cancel' }).click()
  await expect(app.getByRole('button', { name: /^Bot, Ferrowe/ })).toHaveCount(1)
  await choose(app, text)
  await question.getByRole('button', { name: 'Swap them and open it' }).click()
  await expect(app.locator('.team--us').getByRole('button', { name: /^Bot, Cindral/ })).toBeVisible()
  await expect(app.locator('.team--them').getByRole('button', { name: /^Bot, Ferrowe/ })).toBeVisible()
})

test('another tab is never overwritten: this one stops saving and says so', async ({ app, context }) => {
  const other = await context.newPage()
  await noData(other)
  await other.goto('/')
  await button(other, 'Add champions').last().click()
  await add(other, 'Camille', 'Gnar')
  await expect(app.getByText('Another tab changed your data.')).toBeVisible()
  await loadExample(app)
  // It is on this screen, and what the other tab saved is still what is saved.
  expect(Object.keys((await saved(app)).pools)).toEqual(['example-quillon:top'])
  expect((await saved(app)).series.example).toBe('none')
  await button(app, 'Use the other one').click()
  await expect(lane(app, 'us-top').locator('.mark--added')).toHaveCount(2)
  await other.close()
})

test('nothing of Lineups is asked for before it opens', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (request) => asked.push(new URL(request.url()).pathname))
  await page.goto('/')
  await expect(page.locator('[data-lane]').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(asked.filter((path) => /CrewView|players/.test(path))).toEqual([])
  await openCrew(page)
  expect(asked.filter((path) => /CrewView|players/.test(path)).length).toBeGreaterThan(0)
})

test('nothing is wider than the screen, also with a very long pool', async ({ app }) => {
  const { width } = app.viewportSize()!
  const extra = () => app.evaluate((screen) => document.documentElement.scrollWidth - screen, width)
  await lane(app, 'us-jungle').locator('.lane__threshold').click()
  await button(app, 'Edit this pool').click()
  await add(app, 'Akali', 'Bard', 'Camille', 'Cassiopeia', 'Draven', 'Fiora', 'Gragas', 'Gwen', 'Jayce', 'Kindred', 'LeBlanc', 'Malphite', 'Milio', 'Neeko')
  await expect(lane(app, 'us-jungle').locator('.lane__number')).toContainText('25')
  await expect(lane(app, 'us-jungle').getByRole('button', { name: '6 more' })).toBeVisible()
  expect(await extra()).toBe(0)
  if (width > 1200) {
    expect(await app.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0)
  }
  await button(app, 'Done').click()
  await openCrew(app)
  await app.getByRole('button', { name: /^Jungle, Mosswick/ }).click()
  expect(await extra()).toBe(0)
})

test.describe('on a phone', () => {
  test.skip(({ isMobile }) => !isMobile)

  test('a tap is enough, and the runway stays in view while it is lit', async ({ app }) => {
    // On a phone our team comes first.
    await lane(app, 'us-top').getByRole('button', { name: 'Add champions' }).tap()
    for (const champion of ['Gnar', 'Jax']) {
      await box(app).fill(champion.slice(0, 3))
      await app.getByRole('option', { name: champion }).tap()
    }
    const light = lane(app, 'us-top').getByRole('button', { name: /^Jax/ })
    await expect(light).toBeInViewport({ ratio: 1 })
    const [panel, shown] = [await app.locator('.panel--pool').boundingBox(), await light.boundingBox()]
    expect(shown!.y).toBeGreaterThan(panel!.y + panel!.height)
    await button(app, 'Remove Jax').tap()
    await expect(lane(app, 'us-top').locator('.mark--added')).toHaveCount(1)
  })
})

test.describe('on a computer', () => {
  test.skip(({ isMobile }) => isMobile)

  test('Escape clears what is typed first, and then closes the pool', async ({ app }) => {
    await button(app, 'Add champions').last().click()
    await app.keyboard.type('gna')
    await app.keyboard.press('Escape')
    await expect(box(app)).toHaveValue('')
    await app.keyboard.press('Escape')
    await expect(box(app)).toHaveCount(0)
  })

  test('passing over a light does not take the box away', async ({ app }) => {
    await button(app, 'Add champions').last().click()
    await app.keyboard.type('gna')
    await lane(app, 'us-mid').getByRole('button', { name: /^Orianna/ }).hover()
    await app.waitForTimeout(250)
    await expect(box(app)).toHaveValue('gna')
  })
})
