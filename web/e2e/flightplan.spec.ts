/** The sheet of the staff and the two plans, at 1440 and 390 px, on the invented teams. */
import { existsSync } from 'node:fs'
import { expect, test as base, type Page } from '@playwright/test'
import { examplePlanner } from '../src/data/example.ts'
import { exampleScout } from '../src/data/example-scout.ts'
import { closePanel, loadExample, openPractice } from './example.ts'

const test = base.extend<{ app: Page }>({
  app: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (entry) => entry.type() === 'error' && errors.push(entry.text()))
    await page.route('**/data/*.json', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    )
    await page.goto('/')
    await expect(page.getByText('Invented data.')).toBeVisible()
    await provide(page)
    expect(errors).toEqual([])
  },
})

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const light = (page: Page, lane: string, champion: string) =>
  page.locator(`[data-lane="${lane}"]`).getByRole('button', { name: new RegExp(`^${champion},`) })
const play = async (page: Page, champion: string) => {
  await light(page, 'us-mid', champion).click()
  await page.getByRole('button', { name: /^Play it (with Ternby|instead of)/ }).click()
}
const openSheet = async (page: Page) => {
  await page.getByRole('link', { name: 'Staff sheet' }).click()
  await expect(page.locator('.sheet__repeats li').first()).toBeVisible()
}
const saved = (page: Page) => page.evaluate(() => localStorage.getItem('fearlessrunway-example'))
/** Pages of a PDF, counted in the file itself. */
const pagesOf = (pdf: Buffer) => pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)!.length
const FORMATS = ['A4', 'Letter']
const margin = { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' }
/** Local only: git ignores it, and the build of the tests copies it. */
const REAL = new URL('../public/data/planner.json', import.meta.url)

test('the sheet has the plan, the numbers with their sample, and what the rival repeats', async ({ app }) => {
  await play(app, 'Orianna')
  await openSheet(app)
  const sheet = app.locator('.sheet')
  await expect(sheet.getByRole('heading', { level: 1 })).toHaveText('Harbor against Summit')
  const mid = sheet.getByRole('row', { name: /Mid Ternby/ })
  await expect(mid).toContainText('6 comfort picks, 34 games. Median 9, 10 players')
  await expect(mid.getByRole('cell').first()).toHaveText(/^6\s*Orianna$/)
  await expect(sheet.getByRole('row', { name: /Top Quillon/ })).toContainText('No games in this data')
  await expect(sheet.locator('.sheet__repeats li').first()).toContainText(/League \d+% of \d+ games\./)
  await expect(sheet).toContainText('Match data provided by GRID.')
  await expect(sheet).toContainText("FearlessRunway isn't endorsed by Riot Games")
  await app.getByRole('link', { name: 'Back to Runway' }).click()
  await expect(light(app, 'us-mid', 'Orianna')).toHaveAccessibleName(/picked in this game/)
})

test('the alerts say what they count, and what one pick a game would leave goes apart', async ({ app, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await openSheet(app)
  const [alerts, outlook] = [app.locator('.sheet__alerts'), app.locator('.sheet__outlook')]
  await expect(alerts).toContainText('Counting only the picks and bans already planned')
  await expect(alerts).not.toContainText('Ternby')
  await expect(outlook.getByRole('heading')).toHaveText('Look ahead')
  await expect(outlook).toContainText('If one comfort pick is spent per game:')
  await expect(outlook.getByRole('listitem').first()).toHaveText(/^Harbor /)
  await expect(outlook.getByRole('listitem').last()).toHaveText(/^Summit /)
  const line = 'Harbor Mid Ternby, about 4 by Game 3 and 2 by Game 5'
  await expect(outlook.getByRole('listitem').filter({ hasText: 'Ternby' })).toHaveText(line)
  await button(app, 'Copy as text').click()
  await expect(app.getByText('Copied.')).toBeVisible()
  const text = (await app.evaluate(() => navigator.clipboard.readText())).replaceAll('\r\n', '\n')
  expect(text).toContain(`LOOK AHEAD\nIf one comfort pick is spent per game:\n- ${line}\n`)
})

test('the notes are plain text with a limit, only in this browser, and one step of Undo', async ({ app }) => {
  await openSheet(app)
  const box = app.getByLabel('Staff notes')
  await box.fill('Ban Vi first. <img src=x onerror=alert(1)>')
  expect(await saved(app)).toContain('Ban Vi first. <img')
  await expect(app.locator('.sheet img')).toHaveCount(0)
  await box.fill('x\n'.repeat(30) + 'end')
  expect((await box.inputValue()).split('\n')).toHaveLength(8)
  await box.fill('y'.repeat(900))
  expect(await box.inputValue()).toHaveLength(600)
  await expect(app.getByText('600 of 600 characters')).toBeVisible()
  await app.reload()
  await expect(box).toHaveValue('y'.repeat(600))

  // Another opponent starts clean, says so, and Undo brings the notes back.
  await app.getByLabel('Opponent').selectOption('Harbor')
  await expect(app.locator('.notice--example')).toContainText('your staff notes removed')
  await expect(box).toHaveValue('')
  await button(app, 'Undo').first().click()
  await expect(box).toHaveValue('y'.repeat(600))
})

test('the copy as text has the whole plan, also when the browser does not allow it', async ({ app, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await play(app, 'Orianna')
  await openSheet(app)
  await app.getByLabel('Staff notes').fill('Ban Vi first.')
  await button(app, 'Copy as text').click()
  await expect(app.getByText('Copied.')).toBeVisible()
  // Windows gives its own line breaks back.
  const text = (await app.evaluate(() => navigator.clipboard.readText())).replaceAll('\r\n', '\n')
  expect(text).toMatch(/^STAFF SHEET: Harbor against Summit/)
  for (const part of ['Ban Vi first.', 'G1 6 (picks Orianna)', 'ALERTS', 'Match data provided by GRID.']) {
    expect(text).toContain(part)
  }
  await app.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('no'))
  })
  await button(app, 'Copy as text').click()
  await expect(app.getByLabel('The plan as text')).toHaveValue(text)
  await expect(app.getByLabel('The plan as text')).toBeFocused()
})

test('two plans go their own way, are compared, saved, and named on the sheet', async ({ app }) => {
  await play(app, 'Orianna')
  await button(app, '+ Plan B').click()
  await expect(app.locator('.draft__message')).toHaveText('Plan B is open. It starts as a copy of Plan A.')
  await play(app, 'Syndra')
  await button(app, 'Plan A').click()
  await expect(light(app, 'us-mid', 'Orianna')).toHaveAccessibleName(/picked in this game/)
  await button(app, 'Compare').click()
  const table = app.getByRole('dialog')
  // Orianna and Syndra are both lights of the rival mid, so only what each game leaves can change.
  await expect(table).toContainText(/Both plans leave the same options|numbers? change/)
  await expect(table).toContainText('do not say which plan is better')
  await expect(table.getByRole('row', { name: /Mid Ternby/ })).toContainText('9 (10 players)')
  await button(app, 'Close').click()

  await button(app, 'Plan B').click()
  await openSheet(app)
  await expect(app.locator('.sheet')).toContainText('Best of 5, Plan B.')
  await expect(app.getByRole('row', { name: /Mid Ternby/ }).first()).toContainText('Syndra')
  await app.reload()
  await expect(app.locator('.sheet')).toContainText('Best of 5, Plan B.')
  await app.getByRole('link', { name: 'Back to Runway' }).click()
  await expect(light(app, 'us-mid', 'Syndra')).toHaveAccessibleName(/picked in this game/)
  await button(app, 'Compare').click()
  await button(app, 'Keep only Plan B').click()
  await expect(button(app, 'Compare')).toHaveCount(0)
  await button(app, 'Undo').click()
  await expect(button(app, 'Compare')).toBeVisible()
})

/** A ban of Vi in Game 2 that no longer holds: afterwards, Vi is picked in Game 1. */
const breakBan = async (page: Page) => {
  const game = (number: number) => page.getByRole('navigation').getByRole('button', { name: `Game ${number}` })
  await game(2).click()
  await light(page, 'us-jungle', 'Vi').click()
  await button(page, 'Harbor bans it').click()
  await game(1).click()
  await light(page, 'us-jungle', 'Vi').click()
  await button(page, 'Play it with Mosswick').click()
}

test('a ban that is no longer possible is marked on the sheet, on paper and in the text', async ({ app, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await breakBan(app)
  await openSheet(app)
  const ban = app.locator('.sheet__team--us .sheet__bans td').nth(1)
  await expect(ban).toHaveText('✕ Vi (already played)')
  await expect(app.locator('.sheet__alerts')).toContainText('Harbor bans. Vi in Game 2 no longer holds: played in Game 1.')
  await button(app, 'Copy as text').click()
  await expect(app.getByText('Copied.')).toBeVisible()
  expect(await app.evaluate(() => navigator.clipboard.readText())).toContain('Bans: G2 Vi (no longer possible)')
  await app.emulateMedia({ media: 'print' })
  await expect(ban).toBeVisible()
  await expect(ban).toHaveText('✕ Vi (already played)')
})

test('the comparison names what no longer holds, with its plan, game and champion', async ({ app }) => {
  await button(app, '+ Plan B').click()
  await breakBan(app)
  await button(app, 'Compare').click()
  const table = app.getByRole('dialog')
  const broken = table.locator('.compare__broken')
  await expect(broken.getByRole('listitem')).toHaveText([
    'Plan B, Game 2: the ban of Vi no longer holds. Played in Game 1.',
  ])
  await expect(broken).not.toContainText(/better|worse|Plan A/)
  // It opens at its title, also where the warnings make it longer than the screen.
  await expect(table.getByRole('heading')).toBeInViewport({ ratio: 1 })
  await expect(table.getByRole('heading')).toBeFocused()
  await expect(broken).toBeInViewport()
  await expect(table).toContainText('do not say which plan is better')
  // Before any number, like the other warning.
  const [warning, numbers] = await Promise.all([broken, table.locator('table')].map((one) => one.boundingBox()))
  expect(warning!.y + warning!.height).toBeLessThanOrEqual(numbers!.y)
})

test('an emptier plan never passes for a better one', async ({ app }) => {
  await loadExample(app)
  await button(app, '+ Plan B').click()
  await button(app, 'Compare').click()
  const table = app.getByRole('dialog')
  // Just copied: as many picks in both, and nothing to warn about.
  await expect(table.getByRole('note')).toHaveCount(0)
  await expect(table).toContainText(/Plan A has (\d+) picks and no bans, Plan B \1 picks and no bans\./)
  await table.getByRole('button', { name: 'Close' }).click()

  await button(app, 'Reset series').click()
  await play(app, 'Orianna')
  await button(app, 'Compare').click()
  const note = table.getByRole('note')
  await expect(note).toContainText(/^Plan B has \d+ picks fewer than Plan A\./)
  await expect(note).toContainText('It keeps more options only because it is less complete.')
  await expect(table).toContainText(/Plan A has \d+ picks and no bans, Plan B 1 pick and no bans\./)
  // Right under the headline, before any number.
  const [title, warning, numbers] = await Promise.all(
    [table.getByRole('heading'), note, table.locator('table')].map((one) => one.boundingBox()),
  )
  expect(title!.y).toBeLessThan(warning!.y)
  expect(warning!.y + warning!.height).toBeLessThanOrEqual(numbers!.y)
})

test('what the first version of the app had saved still opens', async ({ app }) => {
  await play(app, 'Orianna')
  await app.evaluate(() => {
    const { plan, other, notes, ...first } = JSON.parse(localStorage.getItem('fearlessrunway-example')!)
    localStorage.setItem('fearlessrunway-example', JSON.stringify({ ...first, version: 1 }))
    return [plan, other, notes]
  })
  await app.reload()
  await expect(app.getByText('Your work from last time is back.')).toBeVisible()
  await expect(light(app, 'us-mid', 'Orianna')).toHaveAccessibleName(/picked in this game/)
})

test('nothing is wider than the page', async ({ app }) => {
  const wide = () => app.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await loadExample(app)
  await button(app, '+ Plan B').click()
  expect(await wide()).toBe(0)
  await button(app, 'Compare').click()
  expect(await wide()).toBe(0)
  await button(app, 'Close').click()
  await openSheet(app)
  expect(await wide()).toBe(0)
})

test.describe('at 390 px', () => {
  test.skip(({ isMobile }) => !isMobile)

  const place = (page: Page, table: string) =>
    page.locator(table).first().evaluate((box) => ({
      moved: Math.round(box.scrollLeft),
      end: box.scrollWidth - box.clientWidth,
      first: Math.round(box.querySelector('tbody th')!.getBoundingClientRect().left - box.getBoundingClientRect().left),
    }))

  test('Undo and Redo share one row, half each', async ({ app }) => {
    await openSheet(app)
    const [undo, redo] = await Promise.all(['Undo', 'Redo'].map((name) => button(app, name).first().boundingBox()))
    expect(undo!.y).toBe(redo!.y)
    expect(undo!.width).toBeCloseTo(redo!.width, 0)
  })

  for (const [name, table] of [
    ['the sheet', '.sheet .sideways__box'],
    ['the comparison', '.compare .sideways__box'],
  ] as const) {
    test(`${name} says that there are more columns, and gets to the last one`, async ({ app }) => {
      if (name === 'the sheet') await openSheet(app)
      else {
        await loadExample(app)
        await button(app, '+ Plan B').click()
        await button(app, 'Reset series').click()
        await button(app, 'Compare').click()
      }
      const more = button(app, 'More columns to the right →').first()
      await expect(more).toBeVisible()
      expect((await place(app, table)).moved).toBe(0)
      await more.click()
      await expect.poll(async () => { const { moved, end } = await place(app, table); return end - moved }).toBeLessThanOrEqual(1)
      // Whose row it is stays in view, and there is a way back.
      expect((await place(app, table)).first).toBe(0)
      await button(app, '← Back to the first columns').first().click()
      await expect.poll(async () => (await place(app, table)).moved).toBe(0)
      await expect(more).toBeVisible()
    })
  }
})

test.describe('on paper', () => {
  test.skip(({ isMobile }) => isMobile)

  test('with recent games it says what usually goes earlier, and is still one page', async ({ app }) => {
    const lookAhead = { ...examplePlanner.lookAhead!, age: 12 }
    await app.route('**/data/planner.json', (route) => route.fulfill({ json: { ...examplePlanner, lookAhead } }))
    await app.route('**/data/scout.json', (route) => route.fulfill({ json: exampleScout }))
    await app.reload()
    await expect(app.locator('.lane').first()).toBeVisible()
    // One pick alone: nearly every game has what would be left, and nearly every player who goes first.
    await button(app, 'Skip bans').click()
    await play(app, 'Orianna')
    await openSheet(app)
    await expect(app.locator('.sheet__earlier').first()).toHaveText(/^Usually gone earlier: \w+/)
    await expect(app.locator('.sheet__outlook li').first()).toHaveText(/ usually \d by Game \d/)
    for (const format of FORMATS) {
      expect(pagesOf(await app.pdf({ format, margin })), format).toBe(1)
    }
  })

  test('one page too with the real teams that take the most room', async ({ page }) => {
    test.skip(!existsSync(REAL), 'the match data is not here')
    test.setTimeout(60_000)
    await page.goto('/')
    await expect(page.locator('.lane').first()).toBeVisible()
    const [us, them] = [page.locator('.bar select').first(), page.locator('.bar select').nth(1)]
    for (const [ours, theirs] of [['Sentinels', 'Team Liquid'], ['Sentinels', 'Disguised'], ['Cloud9', 'LYON']] as const) {
      await us.selectOption({ label: ours })
      await them.selectOption({ label: theirs })
      for (const name of ['the example', 'an empty series']) {
        if (name === 'the example') await loadExample(page)
        else await button(page, 'Reset series').click()
        await openSheet(page)
        await page.getByLabel('Staff notes').fill('Ban Vi first.\nKeep Azir for Game 3.')
        for (const format of FORMATS) {
          expect(pagesOf(await page.pdf({ format, margin })), `${ours} against ${theirs}, ${name}, ${format}`).toBe(1)
        }
        await page.getByRole('link', { name: 'Back to Runway' }).click()
      }
    }
  })

  test('with one champion to practice for each player it is still one page, and with ten two at most', async ({ page }) => {
    test.skip(!existsSync(REAL), 'the match data is not here')
    test.setTimeout(60_000)
    await page.goto('/')
    await expect(page.locator('.lane').first()).toBeVisible()
    const [us, them] = [page.locator('.bar select').first(), page.locator('.bar select').nth(1)]
    /** One more for each player. */
    const mark = async () => {
      for (const role of ['top', 'jungle', 'mid', 'bot', 'support']) {
        await page.locator(`[data-lane="us-${role}"] .lane__threshold`).click()
        await expect(page.getByText(/^Reading the games of/)).toHaveCount(0)
        if ((await page.locator('.practice-fold--empty').count()) === 0) await openPractice(page)
        const one = button(page, /^Practice it: /).first()
        if ((await one.count()) > 0) await one.click()
        else {
          // Everybody who is left on the list is one that the staff is asked about, in the view of the five games.
          await button(page, 'See all 5 games').click()
          await page.locator('.column--dark').first().click()
          await page.getByRole('button', { name: /^To practice: / }).click()
          await button(page, 'All ten lanes').click()
        }
        await button(page, 'Close').click()
      }
      await openSheet(page)
      await page.getByLabel('Staff notes').fill('Ban Vi first.\nKeep Azir for Game 3.')
      const pages = []
      for (const format of FORMATS) pages.push(pagesOf(await page.pdf({ format, margin })))
      return pages
    }
    const lines = page.locator('.sheet__practice li')
    // The three with the least room to spare of the 56, and the one of the video.
    for (const [ours, theirs] of [['OpTic Gaming', 'Sentinels'], ['LYON', 'Sentinels'], ['Team Liquid', 'Disguised'], ['Cloud9', 'LYON']] as const) {
      // One team cannot be on both sides.
      await them.selectOption({ label: 'FlyQuest' })
      await us.selectOption({ label: ours })
      await them.selectOption({ label: theirs })
      await loadExample(page)
      await closePanel(page)
      expect(await mark(), `${ours} against ${theirs}`).toEqual([1, 1])
      await expect(lines).toHaveCount(5)
      await page.getByRole('link', { name: 'Back to Runway' }).click()
    }
    for (const count of await mark()) expect(count).toBeLessThanOrEqual(2)
    await expect(lines.nth(2)).toHaveText(/^Mid Loki: Galio \(open in all 5 games; 28 of 872 picks\), Twisted Fate /)
  })

  for (const format of FORMATS) {
    test(`a series with every pick fits on one page of ${format}, with letters of 8 points or more`, async ({ app }) => {
      await loadExample(app)
      await openSheet(app)
      await app.getByLabel('Staff notes').fill('Ban Vi first.\nKeep Azir for Game 3.')
      expect(pagesOf(await app.pdf({ format, margin }))).toBe(1)
      await expect(app.locator('.sheet__earlier')).toHaveCount(0)

      await app.emulateMedia({ media: 'print' })
      const smallest = await app.evaluate(() =>
        Math.min(
          ...[...document.querySelectorAll('.sheet *')]
            .filter((one) => one.checkVisibility() && [...one.childNodes].some((node) => node.nodeType === 3))
            .map((one) => parseFloat(getComputedStyle(one).fontSize) * 0.75),
        ),
      )
      expect(smallest).toBeGreaterThanOrEqual(8)
      // Only the sheet: no menus, no boxes, and the notes whole.
      await expect(app.locator('.bar')).toBeHidden()
      await expect(app.getByLabel('Staff notes')).toBeHidden()
      await expect(app.locator('.sheet__written')).toHaveText('Ban Vi first.\nKeep Azir for Game 3.')
    })
  }
})
