/**
 * What stays in place while the page moves never covers what is under it for good. With the invented teams
 * and, only where the match data is, with the real ones.
 */
import { existsSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

/** Local only: git ignores it, and the build of the tests copies it. */
const REAL = new URL('../public/data/planner.json', import.meta.url)

const resize = async (page: Page, width: number, height: number) => {
  await page.setViewportSize({ width, height })
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
}

/**
 * From the top of the page to its end: how much the page of the player goes over what is under the teams,
 * and whether its end can be read somewhere on the way.
 */
const walk = (page: Page) =>
  page.evaluate(() => {
    const [player, kept] = ['.crew__player', '.kept'].map((selector) => document.querySelector(selector)!) as [Element, Element]
    let [over, isEndSeen] = [0, false]
    const end = document.documentElement.scrollHeight - innerHeight
    for (let y = 0; ; y = Math.min(y + 40, end)) {
      window.scrollTo(0, y)
      const [one, other] = [player.getBoundingClientRect(), kept.getBoundingClientRect()]
      const isBeside = one.right <= other.left || other.right <= one.left
      if (!isBeside) over = Math.max(over, Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top))
      isEndSeen ||= one.bottom <= innerHeight && one.bottom > 0
      if (y >= end) break
    }
    window.scrollTo(0, 0)
    return { over: Math.round(over), isEndSeen }
  })

/**
 * What can be read or pressed and is under something that stays in place, wherever the page is. A bar at an
 * edge may cover it for a while: what counts is that moving the page is enough to see both of its ends.
 */
const neverSeen = (page: Page) =>
  page.evaluate(() => {
    const staysOver = (hit: Element | null, one: Element) => {
      for (let part = hit; part; part = part.parentElement) {
        if (/sticky|fixed/.test(getComputedStyle(part).position)) return !part.contains(one)
      }
      return false
    }
    const left = new Map<Element, Set<string>>()
    for (const one of document.querySelectorAll('#root :is(button, a, input, select, textarea, summary, h1, h2, h3, p, li, td, th)')) {
      if (one.checkVisibility() && one.getBoundingClientRect().height > 8) left.set(one, new Set(['start', 'end']))
    }
    const total = left.size
    const end = document.documentElement.scrollHeight - innerHeight
    for (let y = 0; ; y = Math.min(y + 60, end)) {
      window.scrollTo(0, y)
      for (const [one, corners] of left) {
        const box = one.getBoundingClientRect()
        for (const corner of corners) {
          const [x, at] = corner === 'start' ? [box.left + 4, box.top + 4] : [box.right - 4, box.bottom - 4]
          if (at < 0 || at > innerHeight) continue
          if (!staysOver(document.elementFromPoint(Math.min(Math.max(x, 1), innerWidth - 1), at), one)) corners.delete(corner)
        }
        if (corners.size === 0) left.delete(one)
      }
      if (y >= end) break
    }
    window.scrollTo(0, 0)
    return { total, covered: [...left.keys()].map((one) => `${one.tagName} "${one.textContent!.trim().slice(0, 40)}"`) }
  })

for (const data of ['invented', 'real'] as const) {
  test.describe(`with the ${data} teams`, () => {
    test.skip(data === 'real' && !existsSync(REAL), 'the match data is not here')
    test.beforeEach(async ({ page }) => {
      test.setTimeout(60_000)
      if (data === 'invented') {
        await page.route('**/data/*.json', (route) =>
          route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
        )
      }
    })

    test('in Lineups, the page of a player stops where the teams end', async ({ page, isMobile }) => {
      test.skip(isMobile, 'one column')
      await page.goto('/#lineups')
      await expect(page.locator('.dossier')).toBeVisible()
      await page.waitForLoadState('networkidle')
      const players = page.locator('.team__player')
      await expect(players).toHaveCount(10)
      const wrong: string[] = []
      for (const [width, height] of [[1100, 760], [1200, 800], [1440, 900], [1920, 1080], [1440, 600]] as const) {
        await resize(page, width, height)
        for (let index = 0; index < 10; index++) {
          await players.nth(index).click()
          const { over, isEndSeen } = await walk(page)
          const who = `${await players.nth(index).locator('strong').textContent()} at ${width} x ${height}`
          if (over > 0) wrong.push(`${who}: ${over} px over what is under the teams`)
          if (!isEndSeen) wrong.push(`${who}: its end is never in view`)
        }
      }
      expect(wrong).toEqual([])
    })

    test('on every screen, moving the page is enough to see everything', async ({ page, isMobile }) => {
      const check = async (where: string) => {
        const sizes = isMobile ? [[390, 844]] as const : [[1024, 650], [1440, 900], [1920, 1080]] as const
        for (const [width, height] of sizes) {
          await resize(page, width, height)
          const { total, covered } = await neverSeen(page)
          expect(total, where).toBeGreaterThan(20)
          expect(covered, `${where} at ${width} x ${height}`).toEqual([])
        }
      }
      const press = (name: string) => page.getByRole('button', { name, exact: true }).click()
      const open = async (address: string, ready: string) => {
        await page.evaluate((hash) => (location.hash = hash), address)
        await expect(page.locator(ready).first()).toBeVisible()
        await page.waitForLoadState('networkidle')
      }
      await page.goto('/')
      await expect(page.locator('.lane').first()).toBeVisible()
      await check('Runway')
      await press('Load example series')
      await press('+ Plan B')
      await check('Runway with two plans')
      await open('#staff-sheet', '.sheet__repeats li, .sheet__repeats p')
      await check('the staff sheet')
      await open('#scout', 'main h2')
      await page.locator('details').evaluateAll((all: HTMLDetailsElement[]) => all.forEach((one) => (one.open = true)))
      await check('Scout')
      await open('#lineups', '.dossier')
      await check('Lineups')
      await open('#replay', '.lane')
      await check('Replay')
      await press('The night before')
      await check('the night before')
      await press('The night before')
      await press('Try a different pick')
      await expect(page.locator('.practice')).toBeVisible()
      // Its panel opens over the page on purpose, and closes. What stays is what matters here.
      await page.keyboard.press('Escape')
      await expect(page.locator('.panel--open')).toHaveCount(0)
      await check('the practice copy')
    })
  })
}
