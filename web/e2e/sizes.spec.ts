/**
 * Runway at every size of screen that somebody may use, with pools as long as the real ones. The teams are
 * invented. One page changes its size, so there is never more than one browser.
 */
import { expect, test, type Page } from '@playwright/test'
import { examplePlanner, idOf } from '../src/data/example.ts'
import type { Planner } from '../src/data/planner.ts'

const SIZES = [
  { width: 1024, height: 768 },
  { width: 1240, height: 800 },
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1536, height: 730 },
  { width: 1920, height: 1080 },
]

/** Names as long as the longest ones that the real pools put side by side. */
const LONG: Record<string, string[]> = {
  jungle: [
    'Vi', 'Poppy', 'Skarner', 'Naafiri', 'Xin Zhao', 'Wukong', 'Nocturne', 'Jarvan IV', 'Trundle', 'Sejuani',
    'Lee Sin', 'Ambessa', 'Malphite', 'Pantheon', 'Nidalee',
  ],
  bot: ['Jinx', 'Varus', 'Jhin', 'Lucian', 'Sivir', 'Yunara', 'Senna', 'Ezreal', 'Miss Fortune', 'Caitlyn', 'Corki', 'Ashe'],
}

const planner: Planner = {
  ...examplePlanner,
  champions: [
    ...examplePlanner.champions,
    ...Object.values(LONG)
      .flat()
      .filter((name) => !examplePlanner.champions.some((champion) => champion.name === name))
      .map((name) => ({ id: idOf(name), name })),
  ].filter(({ id }, index, all) => all.findIndex((one) => one.id === id) === index),
  // The box of a team is as wide as the longest name in it, and a real one has 17 letters.
  teams: [...examplePlanner.teams, { ...examplePlanner.teams[0]!, name: 'Shipwright Rebels' }].map((team) => ({
    ...team,
    starters: team.starters.map((starter) => {
      const pool = LONG[starter.role]
      if (!pool) return starter
      return {
        ...starter,
        recordedGames: 90,
        windowGames: 60,
        lights: pool.map((name) => ({
          championId: idOf(name),
          games: 3,
          wins: [2, 3] as [number, number],
          lastPlayed: '2029-12-01',
        })),
      }
    }),
  })),
}

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(isMobile)
  await page.route('**/data/*.json', (route) =>
    route.request().url().endsWith('planner.json')
      ? route.fulfill({ json: planner })
      : route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  )
  await page.goto('/')
  await expect(page.locator('.lane').first()).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
})

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const resize = async (page: Page, size: { width: number; height: number }) => {
  await page.setViewportSize(size)
  await page.evaluate(() => {
    window.scrollTo(0, 0)
    return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  })
}

/** What is wrong with the lights: names over each other, too small for a finger, or under the draft. */
const problems = (page: Page) =>
  page.evaluate(() => {
    const dock = document.querySelector('.draft')!.getBoundingClientRect()
    const found: string[] = []
    for (const lane of document.querySelectorAll<HTMLElement>('.lane')) {
      const lights = [...lane.querySelectorAll('.light')].map((light) => {
        const name = light.querySelector('.light__name')!
        const range = document.createRange()
        range.selectNodeContents(name)
        const [text, box] = [range.getBoundingClientRect(), name.getBoundingClientRect()]
        const mark = light.querySelector('.mark')!.getBoundingClientRect()
        const button = light.querySelector('button')!.getBoundingClientRect()
        const said = `${lane.dataset.lane} ${name.textContent}`
        if (button.height < 23.9) found.push(`${said} is ${button.height} px high`)
        if (button.bottom > dock.top + 1) found.push(`${said} is under the draft`)
        return {
          said,
          left: Math.min(Math.max(text.left, box.left), mark.left),
          right: Math.max(Math.min(text.right, box.right), mark.right),
          middle: (button.top + button.bottom) / 2,
        }
      })
      for (const [index, one] of lights.entries()) {
        for (const other of lights.slice(index + 1)) {
          if (Math.abs(one.middle - other.middle) > 10) continue
          if (Math.max(one.left, other.left) - Math.min(one.right, other.right) < 1) {
            found.push(`${one.said} is over ${other.said}`)
          }
        }
      }
    }
    if (document.documentElement.scrollWidth > innerWidth) found.push('the page is wider than the screen')
    return found
  })

test('no name is over another, no light is small, and the whole draft is in view', async ({ page }) => {
  for (const size of SIZES) {
    await resize(page, size)
    const found = await problems(page)
    // A tablet needs a short scroll for the last row: there its bar and its draft take two lines.
    const expected = size.width < 1240 ? found.filter((one) => one.endsWith('under the draft')) : []
    expect(found, `${size.width} x ${size.height}`).toEqual(expected)
    for (const board of await page.locator('.draft__head, .draft__team').all()) {
      await expect(board).toBeInViewport({ ratio: 1 })
    }
  }
})

test('the bar over the runways takes one line on a laptop', async ({ page }) => {
  for (const size of SIZES.filter(({ width }) => width >= 1280)) {
    await resize(page, size)
    await expect
      .poll(() => page.locator('.bar').evaluate((bar) => (bar as HTMLElement).offsetHeight), `${size.width}`)
      .toBeLessThan(60)
  }
})

test('the ten names and their big numbers are in view as soon as the app opens', async ({ page }) => {
  const hidden = () =>
    page.evaluate(() => {
      const dock = document.querySelector('.draft')!.getBoundingClientRect()
      return [...document.querySelectorAll<HTMLElement>('.lane')].flatMap((lane) =>
        [...lane.querySelectorAll('.lane__who, .lane__number')]
          .filter((one) => {
            const { top, bottom } = one.getBoundingClientRect()
            return top < 0 || bottom > dock.top + 0.5
          })
          .map((one) => `${lane.dataset.lane}: ${one.textContent}`),
      )
    })
  for (const size of SIZES.filter(({ width }) => width >= 1280)) {
    await resize(page, size)
    await expect(page.locator('.lane__who')).toHaveCount(10)
    expect(await hidden(), `${size.width} x ${size.height}`).toEqual([])
    // With the example there is one more line over the runways: no light may go under the draft for it.
    await button(page, 'Load example series').click()
    await resize(page, size)
    expect(await problems(page), `the example at ${size.width}`).toEqual([])
    await button(page, 'Undo').click()
  }
})

test('the runways keep their height when somebody picks or bans', async ({ page }) => {
  const heights = () =>
    page.evaluate(() => [
      ...[...document.querySelectorAll('.block, .draft')].map((one) => (one as HTMLElement).offsetHeight),
      document.documentElement.scrollHeight,
    ])
  const panel = page.getByRole('complementary')
  for (const size of SIZES) {
    await resize(page, size)
    const before = await heights()
    // From outside a pool of fifteen: it takes the place that is free in the last row.
    await page.locator('[data-slot="6"] .turn__main').click()
    await page.getByLabel('Search champion').fill('Camille')
    await page.keyboard.press('Enter')
    await panel.getByRole('group', { name: 'Role that plays it' }).getByText('Jungle').click()
    await button(page, 'Play it with Mosswick').click()
    await expect(page.locator('[data-lane="us-jungle"] .light--outside')).toBeVisible()
    expect(await heights(), `a pick at ${size.width}`).toEqual(before)
    await page.locator('[data-slot="0"] .turn__main').click()
    await page.locator('[data-lane="us-mid"] .light__button').first().click()
    await button(page, 'Harbor bans it').click()
    await expect(page.locator('[data-slot="0"]')).toContainText('Orianna')
    expect(await heights(), `a ban at ${size.width}`).toEqual(before)
    await page.keyboard.press('Escape')
    await button(page, 'Undo').click()
    await button(page, 'Undo').click()
  }
})

test('the draft never hides the light that has the keyboard, nor the one that was pressed', async ({ page }) => {
  const isClear = (selector: string) =>
    page.evaluate((which) => {
      const one = document.querySelector(which)!.getBoundingClientRect()
      const dock = document.querySelector('.draft')!.getBoundingClientRect()
      return one.top >= 0 && one.bottom <= dock.top + 1
    }, selector)
  for (const size of SIZES) {
    await resize(page, size)
    // Tab goes from the last button of the games to the runways of our team, at the bottom.
    await page.locator('.games__game').last().focus()
    for (let stop = 0; stop < 12; stop++) {
      await page.keyboard.press('Tab')
      if (await page.evaluate(() => document.activeElement!.closest('.draft') !== null)) break
      expect(await isClear(':focus'), `stop ${stop} at ${size.width}`).toBe(true)
    }
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.locator('[data-lane="us-jungle"] .light__button').first().click()
    expect(await isClear('.light__button[aria-pressed="true"]'), `pressed at ${size.width}`).toBe(true)
    await page.keyboard.press('Escape')
  }
})

test('the panel that opens over the page covers neither the next turn nor the light', async ({ page }) => {
  for (const size of [{ width: 1024, height: 768 }, { width: 1180, height: 820 }, { width: 1239, height: 700 }]) {
    await resize(page, size)
    for (const lane of ['them-jungle', 'us-jungle', 'us-mid', 'them-bot', 'us-bot', 'us-support']) {
      for (const turn of [0, 19]) {
        await page.locator(`[data-slot="${turn}"] .turn__main`).click()
        await page.locator(`[data-lane="${lane}"] .light__button`).first().click()
        // At the end of the page both touch, and the draft is the one on top.
        const covered = await page.evaluate(() =>
          ['.turn--next .turn__main', '.light__button[aria-pressed="true"]'].filter((selector) => {
            const one = document.querySelector(selector)!
            const { left, right, top, bottom } = one.getBoundingClientRect()
            return ![left + 4, right - 4].every((x) =>
              one.contains(document.elementFromPoint(x, (top + bottom) / 2)),
            )
          }),
        )
        expect(covered, `${lane}, turn ${turn + 1} at ${size.width}`).toEqual([])
        await page.keyboard.press('Escape')
      }
    }
  }
})
