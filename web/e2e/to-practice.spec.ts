/**
 * What to practice, in the panel of a player of ours, at 1440 and 390 px. The teams are the invented ones, with
 * enough picks of the pros as mid for a whole list. Where the match data is, also the opening of the video.
 */
import { existsSync } from 'node:fs'
import { expect, test as base, type Locator, type Page } from '@playwright/test'
import { exampleRest } from '../src/data/example-players.ts'
import { examplePlanner } from '../src/data/example.ts'
import { write } from '../src/features/session/saved.ts'
import { startPlan } from '../src/features/runway/plan.ts'
import { FILES as EXAMPLE_FILES, serve } from './example.ts'

const REAL = new URL('../public/data/planner.json', import.meta.url)
const MID: Record<string, number> = {
  Akali: 40, Cassiopeia: 35, LeBlanc: 30, Ryze: 25, Neeko: 20, Taliyah: 60, Galio: 15, Hwei: 12, Corki: 11, Yone: 9,
}
const PLANNER = {
  ...examplePlanner,
  champions: examplePlanner.champions.map((one) => {
    const count = MID[one.name]
    return count === undefined ? one : { ...one, picks: one.picks!.with(2, count) }
  }),
}
/**
 * With one old game of Ryze and not two, there is nobody to ask the staff about, and the list of Ternby is open. Folded
 * under that question it is in `one-role-ways.spec.ts`.
 */
const TERNBY = exampleRest['example-ternby']!
const RYZE = examplePlanner.champions.find(({ name }) => name === 'Ryze')!.id
const REST = { ...exampleRest, 'example-ternby': { ...TERNBY, [RYZE]: TERNBY[RYZE]!.slice(0, 2) } }
const FILES = { ...EXAMPLE_FILES, 'planner.json': PLANNER, 'rest-evidence.json': REST }
const open = async (page: Page, address = '/') => {
  await page.goto(address)
  await expect(page.locator('.lane').first()).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

const test = base.extend<{ app: Page }>({
  app: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await serve(page, FILES)
    await open(page)
    await provide(page)
    expect(errors).toEqual([])
  },
})

const player = (page: Page, lane: string) => page.locator(`[data-lane="${lane}"] .lane__threshold`)
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const list = (page: Page) => page.getByRole('region', { name: 'What to practice' })
const names = (page: Page) => list(page).locator('ol').first().locator('.drill__head strong').allTextContents()
const light = (page: Page, lane: string, name: string) =>
  page.locator(`[data-lane="${lane}"]`).getByRole('button', { name: new RegExp(`^${name}, `) })
const options = (page: Page, lane: string) =>
  page.locator(`[data-lane="${lane}"] .lane__game`).evaluateAll((cells) =>
    cells.map((cell) => {
      const copy = cell.cloneNode(true) as Element
      for (const old of copy.querySelectorAll('[aria-hidden]')) old.remove()
      return Number(copy.textContent.split(': ')[1])
    }),
  )
const topOf = async (one: Locator) => (await one.boundingBox())!.y
/** One click of the draft: a pick of the opponent in a game. */
const pick = async (page: Page, game: number, lane: string, name: string) => {
  await page.locator('.games__game').nth(game - 1).click()
  await light(page, lane, name).click()
  await button(page, /^Play it with/).click()
  await page.locator('.games__game').first().click()
}

test('lists five champions out of the pool, and folds the rest', async ({ app }) => {
  await pick(app, 1, 'them-bot', 'Zeri')
  await player(app, 'us-mid').click()
  await expect.poll(() => names(app)).toEqual(['Akali', 'Cassiopeia', 'LeBlanc', 'Ryze', 'Neeko'])
  const ryze = list(app).locator('.drill').filter({ hasText: 'Ryze' })
  await expect(ryze).toContainText(/Open in all 5 games\. Pros \d+%, 25 picks\./)
  await expect(ryze).toContainText("Not in Vespery's pool.")
  // The games of the player open under their count, and are as many.
  await ryze.getByText('Ternby: 2 games in this data, 1 since Jan 20, 2029.').click()
  await expect(ryze.locator('.evidence li')).toHaveCount(2)
  await expect(list(app).locator('.to-practice__why')).toHaveCount(0)
  const more = list(app).getByText('4 more with 10 or more picks as Mid')
  await expect(list(app).getByText('Taliyah')).toBeHidden()
  await more.click()
  const taliyah = list(app).locator('.drill').filter({ hasText: 'Taliyah' })
  await expect(taliyah).toContainText("In Vespery's pool: 6 games.")
  // Yone has 9.
  await expect(list(app)).not.toContainText('Yone')
})

test('with nothing planned it says once that every one is open, and fills the series without closing', async ({ app }) => {
  await player(app, 'us-mid').click()
  const open = list(app).getByText(/^Nothing planned yet, so every one is open\./)
  await expect(open).toHaveCount(1)
  await expect(list(app)).not.toContainText('Open in')
  await expect(list(app).locator('.drill').first()).toContainText(/Pros \d+%, 40 picks\./)
  await button(app, 'Load the example series').focus()
  await app.keyboard.press('Enter')
  await expect(app.locator('.notice--example')).toContainText('Example series.')
  // The same player, in the game where they are shortest, with the keyboard where it can go on.
  await expect(app.locator('.games__game').nth(3)).toHaveAttribute('aria-current', 'step')
  await expect(player(app, 'us-mid')).toHaveAttribute('aria-pressed', 'true')
  await expect(open).toHaveCount(0)
  await expect(list(app).locator('.drill').first()).toContainText(/Open in .*Pros \d+%, /)
  await expect(list(app).locator('.drill__mark').first()).toBeFocused()
  // Of the others too, and one Undo takes the whole series away.
  await button(app, 'Close').click()
  await player(app, 'us-support').click()
  await expect(list(app).getByText('Nothing planned yet')).toHaveCount(0)
  await button(app, 'Undo').click()
  await player(app, 'us-mid').click()
  await expect(open).toHaveCount(1)
})

test('says why the most picked one is not there, with the fact of the plan and its sample', async ({ app, isMobile }) => {
  await pick(app, 3, 'them-mid', 'Taliyah')
  await player(app, 'us-mid').click()
  const why = list(app).locator('.to-practice__why')
  await expect(why.locator('strong')).toHaveText('Why not Taliyah? Vespery picks it in Game 3.')
  await expect(why.locator('span')).toHaveText(/^\d+% of Mid picks, 60 of \d+$/)
  const { height } = (await why.locator('strong').boundingBox())!
  expect(height).toBeLessThan(isMobile ? 40 : 39)
  await list(app).getByText('4 more with').click()
  await expect(list(app).locator('.drill').filter({ hasText: 'Taliyah' })).toContainText('Open in Games 1 and 2. Vespery picks it in Game 3.')
})

test('Practice it turns its diamond on, counts it in every game, and does not move under the pointer', async ({ app, isMobile }) => {
  await player(app, 'us-mid').click()
  expect(await options(app, 'us-mid')).toEqual([6, 6, 6, 6, 6])
  await expect(app.locator('.card__number')).toContainText('6 comfort picks to choose from in Game 1.')
  const row = button(app, 'Practice it: LeBlanc')
  await row.scrollIntoViewIfNeeded()
  const before = await topOf(row)
  await row.click()
  const off = button(app, 'Take it off: LeBlanc')
  await expect(off).toBeVisible()
  expect(Math.abs((await topOf(off)) - before)).toBeLessThanOrEqual(1)
  expect(await names(app)).toEqual(['Akali', 'Cassiopeia', 'LeBlanc', 'Ryze', 'Neeko'])
  await expect(light(app, 'us-mid', 'LeBlanc')).toHaveAccessibleName('LeBlanc, available, to practice, added by you')
  await expect(app.locator(isMobile ? '.games__message' : '.draft__message')).toHaveText('LeBlanc added to practice. Undo takes it back.')
  await expect(app.locator('.card__number')).toContainText('6 comfort picks and 1 to practice to choose from in Game 1.')
  expect(await options(app, 'us-mid')).toEqual([7, 7, 7, 7, 7])
  // On a phone the panel is over the runway: the new light comes out of it.
  const box = (await light(app, 'us-mid', 'LeBlanc').boundingBox())!
  if (isMobile) expect(box.y + box.height).toBeLessThanOrEqual((await app.locator('.panel').boundingBox())!.y)
  await off.click()
  await expect(row).toBeVisible()
  expect(await options(app, 'us-mid')).toEqual([6, 6, 6, 6, 6])
})

test('Undo and Redo leave the list where it was, by button and by key', async ({ app }) => {
  await player(app, 'us-mid').click()
  await button(app, 'Practice it: Ryze').click()
  await app.keyboard.press('Control+z')
  await expect(button(app, 'Practice it: Ryze')).toBeVisible()
  await expect(light(app, 'us-mid', 'Ryze')).toHaveCount(0)
  await app.keyboard.press('Control+y')
  await expect(button(app, 'Take it off: Ryze')).toBeVisible()
  await button(app, 'Undo').evaluate((one: HTMLElement) => one.click())
  await expect(button(app, 'Practice it: Ryze')).toBeVisible()
})

test('the keyboard stays on a champion that changes place', async ({ app }) => {
  await player(app, 'us-mid').click()
  await list(app).getByText('4 more with').click()
  await button(app, 'Practice it: Hwei').focus()
  await app.keyboard.press('Enter')
  // It is marked, so it goes under the five.
  await expect(button(app, 'Take it off: Hwei')).toBeFocused()
  await expect(list(app).getByRole('heading', { name: 'Also on your list to practice' })).toBeVisible()
  await list(app).getByText('3 more with').click()
  await button(app, 'Take it off: Hwei').focus()
  await app.keyboard.press('Enter')
  await expect(list(app).locator('.to-practice__more > summary')).toBeFocused()
})

test('of a player without games it shows what pros pick, and marking one raises no alert', async ({ app }) => {
  await player(app, 'us-top').click()
  await expect(app.locator('.card__state')).toHaveText(/^No games of Quillon in this data\./)
  await expect(list(app)).toContainText('This is what pros pick as Top.')
  const before = await topOf(button(app, 'Practice it: Camille'))
  await button(app, 'Practice it: Camille').click()
  // The words over the list are others now, and what was pressed is where it was.
  expect(Math.abs((await topOf(button(app, 'Take it off: Camille'))) - before)).toBeLessThanOrEqual(1)
  await expect(app.locator('.card__number')).toContainText('1 to practice and no comfort picks in Game 1.')
  await button(app, 'Close').click()
  // It is lit and counted, and nobody knows more of the player than before.
  await expect(light(app, 'us-top', 'Camille')).toHaveAccessibleName(/to practice, added by you/)
  expect(await options(app, 'us-top')).toEqual([1, 1, 1, 1, 1])
  await expect(app.locator('[data-lane="us-top"] :is(.lane__status, .lane__ahead)')).toHaveCount(0)
  await expect(app.locator('.headline')).not.toContainText(/running short|out of runway/)
  await expect(app.locator('.headline p')).toContainText('Top has none.')
  await app.locator('.games__game').nth(4).click()
  await expect(app.locator('[data-lane="us-top"] :is(.lane__status, .lane__ahead)')).toHaveCount(0)
  // Once the coach writes what the player takes there is something to judge.
  await player(app, 'us-top').click()
  await button(app, 'Edit this pool').click()
  await app.getByPlaceholder('Type a champion, then Enter').fill('Aatrox')
  await app.keyboard.press('Enter')
  await button(app, 'Done').click()
  await expect(app.locator('[data-lane="us-top"] .lane__status')).toHaveText('Critical')
})

test('the opponent has no list, and what was marked for them can be taken off', async ({ app }) => {
  await player(app, 'them-mid').click()
  await expect(app.locator('.card')).toContainText('Vespery has 10 comfort picks')
  await expect(app.locator('.to-practice')).toHaveCount(0)
  await button(app, 'Close').click()
  await player(app, 'us-mid').click()
  await button(app, 'Practice it: Ryze').click()
  // The teams change places: Ternby is the opponent now.
  await app.locator('.bar select').first().selectOption({ label: 'Summit' })
  await expect(light(app, 'them-mid', 'Ryze')).toHaveAccessibleName(/to practice, added by you/)
  await player(app, 'them-mid').click()
  await expect(list(app)).toHaveCount(0)
  await expect(app.getByRole('region', { name: 'Marked to practice' })).toContainText('Ryze')
  await button(app, 'Take it off: Ryze').click()
  await expect(app.locator('.to-practice')).toHaveCount(0)
  await expect(light(app, 'them-mid', 'Ryze')).toHaveCount(0)
})

test('a file that does not come is never a player without games, and can be asked for again', async ({ page }) => {
  await serve(page, { ...FILES, 'rest-evidence.json': undefined })
  await open(page)
  await player(page, 'us-mid').click()
  await expect(list(page).getByRole('alert')).toContainText('The games of Ternby could not be loaded.')
  await expect(list(page)).not.toContainText('No games of Ternby')
  await page.unroute('**/data/*.json')
  await serve(page, FILES)
  await button(page, 'Try again').click()
  await expect(list(page)).toContainText('Ternby: 2 games in this data, 1 since Jan 20, 2029.')
  await expect(list(page).getByRole('alert')).toHaveCount(0)
})

test('it is on the sheet, stays after a reload, and goes in the link', async ({ app, context }) => {
  await player(app, 'us-mid').click()
  await button(app, 'Practice it: Ryze').click()
  await app.reload()
  await expect(light(app, 'us-mid', 'Ryze')).toHaveAccessibleName(/to practice, added by you/)
  await app.evaluate(() => (location.hash = '#staff-sheet'))
  const line = app.locator('.sheet__practice li')
  await expect(line).toHaveText(/^Mid Ternby: Ryze \(open in all 5 games; 25 of \d+ picks\)\.$/)
  const address = await app.evaluate(async () => {
    const copied: string[] = []
    navigator.clipboard.write = async ([item]) => void copied.push(await (await item!.getType('text/plain')).text())
    navigator.clipboard.writeText = async (text) => void copied.push(text)
    ;[...document.querySelectorAll('button')].find((one) => one.textContent === 'Copy link')!.click()
    for (let wait = 0; wait < 50 && copied.length === 0; wait++) await new Promise((done) => setTimeout(done, 50))
    return copied[0]!
  })
  const other = await context.browser()!.newPage()
  await serve(other, FILES)
  await open(other, address)
  await expect(light(other, 'us-mid', 'Ryze')).toHaveAccessibleName(/to practice, added by you/)
  await other.close()
})

test('twenty is the most for one player, and the list says it', async ({ page }) => {
  const own = new Set(PLANNER.teams[0]!.starters[2]!.lights.map(({ championId }) => championId))
  const some = PLANNER.champions.filter(({ id, name }) => !own.has(id) && !MID[name]).slice(0, 20)
  const notes = { 'example-ternby:mid': some.map(({ id }) => ({ championId: id, change: 'added' as const, marked: false })) }
  const text = write({ plan: { ...startPlan().present, crew: { seats: {}, notes } }, game: 0 }, PLANNER)
  await page.addInitScript((saved) => localStorage.setItem('fearlessrunway', saved), text)
  await serve(page, FILES)
  await open(page)
  await player(page, 'us-mid').click()
  await expect(list(page)).toContainText('20 champions is the most you can add to one player.')
  await expect(button(page, 'Practice it: Akali')).toBeDisabled()
})

test.describe('with a mouse', () => {
  test.skip(({ isMobile }) => isMobile)

  test('passing over a light does not take the list away once something is marked', async ({ app }) => {
    await player(app, 'us-mid').click()
    await button(app, 'Practice it: Akali').click()
    await light(app, 'them-bot', 'Zeri').hover()
    await app.waitForTimeout(250) // longer than the delay of a hover
    await expect(list(app)).toBeVisible()
  })

  for (const size of [{ width: 1440, height: 900 }, { width: 1536, height: 864 }]) {
    test(`KryRa against Cloud9 at ${size.width} x ${size.height}: five champions, their buttons, why not Jarvan IV and how many more, without scrolling`, async ({ page }) => {
      test.skip(!existsSync(REAL), 'the match data is not here')
      await page.setViewportSize(size)
      await open(page)
      // Of somebody with a record and nobody to ask the staff about: the list is open, as it was for everybody.
      await page.locator('.bar select').nth(0).selectOption({ label: 'OpTic Gaming' })
      await page.locator('.bar select').nth(1).selectOption({ label: 'Cloud9' })
      await player(page, 'us-jungle').click()
      await button(page, 'Load the example series').click()
      const rows = list(page).locator('ol').first().locator('.drill')
      const why = list(page).locator('.to-practice__why')
      const all = async () => {
        await expect(rows).toHaveCount(5)
        for (const row of await rows.all()) {
          await expect(row).toBeInViewport({ ratio: 1 })
          await expect(row.getByRole('button')).toBeInViewport({ ratio: 1 })
        }
        await expect(why).toBeInViewport({ ratio: 1 })
        // The last line in view is whole, and the next one starts under the edge.
        const edges = await page.locator('.panel > *').evaluate((card) => ({
          panel: card.getBoundingClientRect().bottom,
          more: card.querySelector('.to-practice__more > summary')!.getBoundingClientRect().bottom,
          rule: card.querySelector('.to-practice__rule')!.getBoundingClientRect().top,
        }))
        expect(edges.more).toBeLessThanOrEqual(edges.panel)
        expect(edges.rule).toBeGreaterThanOrEqual(edges.panel)
        expect(await page.locator('.panel > *').evaluate((card) => card.scrollTop)).toBe(0)
      }
      expect(await names(page)).toEqual(['Aatrox', 'Zaahen', 'Jayce', 'Qiyana', 'Lee Sin'])
      await expect(why).toHaveText('Why not Jarvan IV? Blaber picks it in Game 1.11% of Jungle picks, 95 of 872')
      expect((await why.locator('strong').boundingBox())!.height).toBeLessThan(22)
      await all()
      // And after marking two of them.
      await button(page, 'Practice it: Aatrox').click()
      await button(page, 'Practice it: Zaahen').click()
      await expect(page.locator('.card__number')).toContainText('comfort picks and 2 to practice')
      await all()
    })
  }
})
