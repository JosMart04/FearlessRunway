/**
 * The pictures of the champions, in a build of its own that has them on. The ones of Riot are never in git, so
 * these are invented: one color each. The app has to look finished with them, and without any that does not come.
 */
import { expect, test as base, type Page } from '@playwright/test'
import sharp from 'sharp'

const HTML = { contentType: 'text/html', body: '<!doctype html>' }
const picture = await sharp({ create: { width: 96, height: 96, channels: 3, background: '#7a5c99' } }).webp().toBuffer()

/** Champions whose picture does not come. */
const test = base.extend<{ app: Page; broken: string }>({
  broken: ['', { option: true }],
  app: async ({ page, broken }, provide) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.route('**/data/*.json', (route) => route.fulfill(HTML))
    await page.route('**/champions/*.webp', (route) =>
      broken !== '' && new RegExp(broken).test(route.request().url())
        ? route.fulfill({ status: 404, body: '' })
        : route.fulfill({ contentType: 'image/webp', body: picture }),
    )
    await page.goto('/')
    await expect(page.locator('.lane').first()).toBeVisible()
    await provide(page)
    expect(errors).toEqual([])
  },
})
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const go = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Screens' }).getByRole('link', { name, exact: true }).click()
/** A picture that is there and has arrived. */
const seen = (page: Page, where: string) =>
  page.locator(`${where} .art`).evaluateAll((all: HTMLImageElement[]) => all.filter((one) => one.checkVisibility() && one.naturalWidth > 0).length)
const extra = (page: Page) => page.evaluate((width) => document.documentElement.scrollWidth - width, page.viewportSize()!.width)

test('they are in the panel, the draft and the picks of Scout, and the lights stay lights', async ({ app, isMobile }) => {
  await button(app, 'Load example series').click()
  const filled = await app.locator('.turn--filled').count()
  expect(filled).toBeGreaterThan(0)
  // A turn of a phone has the width of a name and no more.
  await expect.poll(() => seen(app, '.draft')).toBe(isMobile ? 0 : filled)
  await app.locator('[data-lane="them-top"] .light__button').first().click()
  await expect.poll(() => seen(app, '.card__head')).toBe(1)
  await expect(app.locator('.lanes .art, .lane .art')).toHaveCount(0)
  // The name is what a screen reader hears.
  for (const art of await app.locator('.art').all()) await expect(art).toHaveAttribute('alt', '')
  expect(await extra(app)).toBe(0)

  await app.keyboard.press('Escape')
  await go(app, 'Scout')
  await expect(app.locator('.brief__players .art').first()).toBeVisible()
  const players = app.locator('.brief__players ol > li')
  await expect(app.locator('.brief__players .art')).toHaveCount(await players.count())
  await expect(app.locator('.brief__bans .art')).toHaveCount(await app.locator('.brief__bans ul:not(.brief__halves) > li').count())
  expect(await extra(app)).toBe(0)
})

test('what goes to the meeting still fits in the first screen', async ({ app, isMobile }) => {
  test.skip(isMobile)
  await go(app, 'Scout')
  await expect.poll(() => seen(app, '.brief__players')).toBeGreaterThan(0)
  await expect(app.locator('.brief__pair')).toBeInViewport({ ratio: 1 })
})

test('in Replay each pick keeps its light, and a ban its line', async ({ app, isMobile }) => {
  await go(app, 'Replay')
  await expect(app.locator('.transport')).toBeVisible()
  for (let turn = 0; turn < 20; turn++) await app.keyboard.press('ArrowRight')
  const picks = app.locator('.turn--pick.turn--filled')
  await expect(picks).toHaveCount(10)
  await expect(picks.locator('.mark:visible')).toHaveCount(10)
  await expect(app.locator('.turn--ban.turn--filled .turn__champion').first()).toHaveCSS('text-decoration-line', 'line-through')
  await expect.poll(() => seen(app, '.draft')).toBe(isMobile ? 0 : 20)
  expect(await extra(app)).toBe(0)
})

test.describe('when a picture does not come', () => {
  test.use({ broken: '.' })
  test('everything is as it is without them', async ({ app, isMobile }) => {
    await button(app, 'Load example series').click()
    await app.locator('[data-lane="them-top"] .light__button').first().click()
    await expect(app.locator('.card__head h2')).toBeVisible()
    if (!isMobile) {
      // Its place in the order is back where the picture was.
      await expect(app.locator('.draft .art')).toHaveCount(0)
      await expect(app.locator('.turn--filled .turn__number').first()).toBeVisible()
    }
    await expect(app.locator('.card__head .art')).toHaveCount(0)
    await app.keyboard.press('Escape')
    await go(app, 'Scout')
    await expect(app.locator('.brief__champion').first()).toBeVisible()
    await app.locator('.brief__bans').scrollIntoViewIfNeeded()
    await expect(app.locator('.report .art')).toHaveCount(0)
  })
})
