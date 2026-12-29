/**
 * The five games and the columns of the view of one role stay where they are, whatever is pressed: they are what has
 * to be looked at when a light is turned on. With the scroll bar that people have, which the other tests hide.
 */
import { existsSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const REAL = new URL('../public/data/planner.json', import.meta.url)
const UNLIT = ['Azir', 'Taliyah', 'Hwei', 'Corki', 'Viktor', 'Ahri']

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const column = (page: Page, name: string) => page.locator('.column').filter({ hasText: name })

/** The middle of every game and the side of every column, in the page. */
const places = (page: Page) =>
  page.evaluate(() => ({
    games: [...document.querySelectorAll('.role__number, .role__game')].map((one) => {
      const { top, bottom } = one.getBoundingClientRect()
      return Math.round((top + bottom) / 2 + scrollY)
    }),
    columns: [...document.querySelectorAll('.column')].map((one) => {
      const { left, top } = one.getBoundingClientRect()
      return [Math.round(left), Math.round(top + scrollY)]
    }),
    bar: innerWidth - document.documentElement.clientWidth,
  }))

test.describe('Cloud9 against LYON', () => {
  test.skip(({ isMobile }) => isMobile || !existsSync(REAL), 'a phone puts the answer under its champion')

  for (const size of [{ width: 1536, height: 864 }, { width: 1536, height: 730 }, { width: 1440, height: 780 }, { width: 1366, height: 640 }]) {
    test(`nothing moves at ${size.width} x ${size.height} when a champion is pressed, answered, undone and closed`, async ({ page }) => {
      test.setTimeout(60_000)
      await page.setViewportSize(size)
      await page.goto('/')
      await button(page, 'See Mid game by game').click()
      await expect(page.locator('.column--unlit')).toHaveCount(UNLIT.length)
      await expect(page.locator('.role--waiting')).toHaveCount(0)
      const before = await places(page)
      expect(before.columns).toHaveLength(17)
      const still = async (what: string) => expect(await places(page), what).toEqual(before)
      const each = async (plan: string) => {
        for (const name of UNLIT) {
          await column(page, name).click()
          await expect(button(page, `Still has it: ${name}`)).toBeVisible()
          await still(`${plan}, ${name} pressed`)
          for (const answer of ['Still has it', 'To practice']) {
            await button(page, `${answer}: ${name}`).click()
            await expect(button(page, `${answer}: ${name}`)).toHaveAttribute('aria-pressed', 'true')
            await still(`${plan}, ${name}: ${answer}`)
          }
          await button(page, 'Undo').click()
          await expect(button(page, `Still has it: ${name}`)).toHaveAttribute('aria-pressed', 'true')
          await still(`${plan}, ${name} after Undo`)
          await button(page, 'Undo').click()
          await page.keyboard.press('Escape')
          await expect(button(page, `Still has it: ${name}`)).toHaveCount(0)
          await still(`${plan}, ${name} closed`)
        }
      }
      await each('with nothing planned')
      await page.locator('.headline__load button').click()
      await expect(page.locator('.headline h1')).toHaveText('Mid is almost out of runway in Game 4.')
      await still('with the series')
      await each('with the series')
      // One over another too, which is how somebody answers for all of them.
      for (const name of UNLIT) {
        await column(page, name).click()
        await button(page, `To practice: ${name}`).click()
        await still(`with the series, up to ${name}`)
      }
    })
  }

  // Without a record, what the staff says is all there is: it stays in the box too, and moves nothing.
  for (const [us, them, role, width, height] of [
    ['Cloud9', 'LYON', 'jungle', 1536, 864],
    ['Cloud9', 'LYON', 'support', 1440, 780],
    ['Team Liquid', 'Sentinels', 'support', 1536, 730],
    ['Team Liquid', 'Sentinels', 'bot', 1366, 640],
  ] as const) {
    test(`nor in ${role} of ${us} against ${them}, at ${width} x ${height}`, async ({ page }) => {
      test.setTimeout(60_000)
      await page.setViewportSize({ width, height })
      await page.goto('/')
      const teams = page.locator('.bar__matchup select')
      await teams.nth(0).selectOption({ label: us })
      await teams.nth(1).selectOption({ label: them })
      await page.evaluate((to) => (location.hash = `#runway/${to}`), role)
      await page.locator('.headline__load button').click()
      await expect(page.locator('.headline__load')).toHaveCount(0)
      await expect(page.locator('.notice--example strong')).toBeVisible()
      await expect(page.locator('.column--unlit').first()).toBeVisible()
      const before = await places(page)
      const unlit = page.locator('.column--unlit')
      for (let index = 0; index < (await unlit.count()); index++) {
        await unlit.nth(index).click()
        expect(await places(page), `${index} pressed`).toEqual(before)
        await page.locator('.answer-box__actions button').nth(index % 2).click()
        await expect(page.locator('.answer-box__actions button[aria-pressed="true"]')).toHaveCount(1)
        expect(await places(page), `${index} answered, over the others`).toEqual(before)
      }
      await page.keyboard.press('Escape')
      expect(await places(page), 'closed').toEqual(before)
    })
  }

  test('a column under the pointer ends in Game 5, and covers nothing of what is said under it', async ({ page }) => {
    await page.setViewportSize({ width: 1536, height: 864 })
    await page.goto('/')
    await button(page, 'See Mid game by game').click()
    await expect(page.locator('.column--unlit')).toHaveCount(UNLIT.length)
    const under = (await page.locator('.role__under').boundingBox())!
    for (const name of ['LeBlanc', 'Orianna', 'Syndra']) {
      await column(page, name).hover()
      const box = (await column(page, name).boundingBox())!
      expect(box.y + box.height, name).toBeLessThanOrEqual(under.y)
    }
  })
})
