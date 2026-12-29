/**
 * No screen says "null", "undefined" or "NaN": a number that does not exist takes its whole line away.
 * It goes through every screen with the invented teams and, only where the match data is, with the real ones.
 */
import { existsSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { examplePlanner } from '../src/data/example.ts'
import { loadExample } from './example.ts'
import { unfoldAll } from './unfold.ts'

const HTML = { contentType: 'text/html', body: '<!doctype html>' }
/** Local only: git ignores it, and the build of the tests copies it. */
const REAL = new URL('../public/data/planner.json', import.meta.url)

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })

/** What somebody reads or hears, with a bit of what goes around each wrong word. */
const wrongWords = (page: Page) =>
  page.evaluate(() => {
    const said = [document.title, document.body.innerText]
    for (const element of document.querySelectorAll('[aria-label], [title], [placeholder], [aria-description]')) {
      for (const name of ['aria-label', 'title', 'placeholder', 'aria-description']) said.push(element.getAttribute(name) ?? '')
    }
    for (const field of document.querySelectorAll<HTMLInputElement>('input, textarea, option')) said.push(field.value)
    return said.flatMap((text) => text.match(/.{0,40}\b(?:null|undefined|NaN|Infinity|\[object Object\])\b.{0,20}/g) ?? [])
  })

const check = async (page: Page, where: string) => expect(await wrongWords(page), where).toEqual([])

const go = async (page: Page, address: string, ready: string) => {
  await page.goto(address)
  await expect(page.locator(ready).first()).toBeVisible()
}

/** The panel of each player, and the one of a light of each. `press` goes through what a dock may cover. */
async function panels(page: Page, where: string) {
  const press = (selector: string, index: number) =>
    page.locator('.lane').nth(index).locator(selector).first().evaluate((element: HTMLElement) => element.click())
  for (let index = 0; index < (await page.locator('.lane').count()); index++) {
    await press('.lane__threshold', index)
    await check(page, `${where}, player ${index + 1}`)
    if ((await page.locator('.lane').nth(index).locator('.light__button').count()) > 0) {
      await press('.light__button', index)
      await check(page, `${where}, a champion of player ${index + 1}`)
    }
    await page.keyboard.press('Escape')
  }
}

test.use({ actionTimeout: 5_000 })

for (const data of ['invented', 'real'] as const) {
  test.describe(`with the ${data} teams`, () => {
    test.skip(data === 'real' && !existsSync(REAL), 'the match data is not here')
    test.beforeEach(async ({ page }) => {
      test.setTimeout(90_000)
      if (data === 'invented') await page.route('**/data/*.json', (route) => route.fulfill(HTML))
    })

    test('Runway, its panels, Ghost Draft, Help and the staff sheet', async ({ page }) => {
      await go(page, '/', '.lane')
      const teams = await page.locator('.bar select').first().locator('option').count()
      for (let team = 0; team < teams; team++) {
        await page.locator('.bar select').first().selectOption({ index: team })
        for (const game of [0, 4]) {
          await page.locator('.games__game').nth(game).click()
          await check(page, `team ${team + 1}, Game ${game + 1}`)
        }
      }
      await page.locator('.bar select').first().selectOption({ index: 0 })
      await panels(page, 'an empty Game 5')
      await page.locator('.games__game').first().click()
      await button(page, /^Ghost Draft/).click()
      await check(page, 'Ghost Draft')
      await go(page, '/', '.lane')
      await loadExample(page)
      await check(page, 'the example, where it lands')
      for (const game of [0, 1, 2, 3, 4]) {
        await page.locator('.games__game').nth(game).click()
        await check(page, `the example, Game ${game + 1}`)
      }
      await panels(page, 'the example, Game 5')
      await page.locator('.lane--us .lane__threshold').nth(2).evaluate((lane: HTMLElement) => lane.click())
      await button(page, /^(Edit this pool|Add champions)$/).last().click()
      await check(page, 'a pool')
      await page.keyboard.press('Escape')
      await button(page, 'Help').first().click()
      await check(page, 'Help')
      await page.keyboard.press('Escape')
      await page.evaluate(() => (location.hash = '#staff-sheet'))
      await expect(page.locator('.sheet__repeats li, .sheet__repeats p').first()).toBeVisible()
      await check(page, 'the staff sheet')
    })

    test('one role game by game, against every opponent, with nothing planned, with the example and with each answer', async ({ page }) => {
      await go(page, '/', '.lane')
      const opponents = await page.locator('.bar select').nth(1).locator('option').count()
      let answered = 0
      // Mid, which is the one of the video, against everybody, and with each opponent another role too.
      const others = ['top', 'jungle', 'bot', 'support']
      const seats = Array.from({ length: opponents }, (_, team) => ['mid', others[team % others.length]!].map((role) => ({ team, role }))).flat()
      for (const { team, role } of seats) {
        await go(page, '/', '.lane')
        await page.locator('.bar select').nth(1).selectOption({ index: team })
        await page.evaluate((to) => (location.hash = `#runway/${to}`), role)
        const where = `${role} against opponent ${team + 1}`
        await expect(page.locator('main.role')).toBeVisible()
        await expect(page.getByText(/^Reading the games of/)).toHaveCount(0)
        await check(page, `${where}, empty`)
        const load = page.locator('.headline__load button')
        if ((await load.count()) > 0) await load.click()
        await expect(page.locator('.headline h1')).not.toHaveText(/^Nothing is planned/)
        await check(page, where)
        // Every champion says what it is and, if it is unlit, what this data has on it.
        for (const column of await page.locator('.column').all()) {
          await column.click()
          await check(page, `${where}, ${await column.getAttribute('data-champion')}`)
        }
        // Not everybody has one: then there is no box to answer in.
        if ((await page.locator('.column--unlit').count()) === 0) continue
        answered += 1
        // On a computer the last one that was pressed is unlit too, and a second press would close it.
        await page.keyboard.press('Escape')
        await page.locator('.column--unlit').first().click()
        await page.locator('.answer-box__actions button').first().click()
        await check(page, `${where}, with an answer`)
        await button(page, 'Undo').click()
      }
      expect(answered).toBeGreaterThan(0)
    })

    test('Runway with games of a few days ago, where Look ahead counts champion by champion', async ({ page }) => {
      test.skip(data === 'real', 'the real games are older')
      const lookAhead = { ...examplePlanner.lookAhead!, age: 12 }
      await page.route('**/data/planner.json', (route) => route.fulfill({ json: { ...examplePlanner, lookAhead } }))
      await go(page, '/', '.lane')
      await page.locator('.games__game').nth(4).click()
      await expect(page.locator('.light--level').first()).toBeAttached()
      await panels(page, 'Game 5 with recent games')
    })

    test('Scout and Lineups', async ({ page }) => {
      await go(page, '/', '.lane')
      const teams = await page.locator('.bar select').nth(1).locator('option').count()
      for (let team = 0; team < teams; team++) {
        await go(page, '/#runway', '.lane')
        await page.locator('.bar select').nth(1).selectOption({ index: team })
        await page.evaluate(() => (location.hash = '#scout'))
        await expect(page.locator('main h2, main h3').first()).toBeVisible()
        await page.waitForLoadState('networkidle')
        await check(page, `Scout, opponent ${team + 1}, as it opens`)
        await unfoldAll(page)
        await check(page, `Scout, opponent ${team + 1}`)
      }
      await page.evaluate(() => (location.hash = '#lineups'))
      await expect(page.locator('main h2, main h3').first()).toBeVisible()
      await page.waitForLoadState('networkidle')
      await check(page, 'Lineups')
    })

    test('Replay, its practice copy and the night before, in every series', async ({ page }) => {
      await go(page, '/#replay', '.lane')
      const series = page.locator('.chooser button')
      for (let index = 0; index < (await series.count()); index++) {
        await series.nth(index).click()
        const name = `series ${index + 1}`
        for (const isNight of [false, true]) {
          const mode = isNight ? `${name}, the night before` : name
          if (isNight) await button(page, 'The night before').click()
          const games = await page.locator('.games__game').count()
          for (let game = 0; game < games; game++) {
            await page.locator('.games__game').nth(game).click()
            await check(page, `${mode}, Game ${game + 1}`)
          }
          await panels(page, `${mode}, the last game`)
          await page.keyboard.press('ArrowRight')
          await check(page, `${mode}, playing`)
          for (let game = 1; game < (await page.locator('.games__game').count()); game++) {
            await page.locator('.games__game').nth(game).click()
            await check(page, `${mode}, playing Game ${game + 1}`)
          }
          for (let turn = 0; turn < 21; turn++) await page.keyboard.press('ArrowRight')
          await expect(page.locator('.recap')).toBeVisible()
          await check(page, `${mode}, the end`)
          // Playing from the end starts again.
          await page.keyboard.press('Space')
          await page.keyboard.press('Space')
          for (let turn = 0; turn < 3; turn++) await page.keyboard.press('ArrowLeft')
        }
        await button(page, 'The night before').click()
      }
      await button(page, 'Try a different pick').click()
      await expect(page.locator('.practice')).toBeVisible()
      await check(page, 'the practice copy')
      await panels(page, 'the practice copy')
    })
  })
}
