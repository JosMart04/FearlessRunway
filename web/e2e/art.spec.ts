/**
 * The pictures of the champions, in a build of its own that has them on. The ones of Riot are never in git, so
 * these are invented: one color each. The app has to look finished with them, and without any that does not come.
 */
import { readFileSync } from 'node:fs'
import { expect, test as base, type Page } from '@playwright/test'
import sharp from 'sharp'
import { loadExample } from './example.ts'
import { unfoldAll } from './unfold.ts'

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
const go = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Screens' }).getByRole('link', { name, exact: true }).click()
/** A picture that is there and has arrived. */
const seen = (page: Page, where: string) =>
  page.locator(`${where} .art`).evaluateAll((all: HTMLImageElement[]) => all.filter((one) => one.checkVisibility() && one.naturalWidth > 0).length)
const extra = (page: Page) => page.evaluate((width) => document.documentElement.scrollWidth - width, page.viewportSize()!.width)

test('they are in the panel, the draft and the picks of Scout, and the lights stay lights', async ({ app, isMobile }) => {
  await loadExample(app)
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

  // Mid, game by game: one over each champion, and never in the drawing, where the lamps are.
  await app.getByRole('button', { name: 'See Mid game by game' }).click()
  // The ones that are unlit come with their file.
  await expect(app.locator('.column--unlit').first()).toBeVisible()
  const columns = await app.locator('.column').count()
  expect(columns).toBeGreaterThan(5)
  await expect.poll(() => seen(app, '.column__head')).toBe(columns)
  await expect(app.locator('.column__cell .art, .role__numbers .art')).toHaveCount(0)
  expect(await extra(app)).toBe(0)
  await app.getByRole('button', { name: 'All ten lanes' }).click()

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

const { names } = JSON.parse(readFileSync(new URL('../../config/champions.json', import.meta.url), 'utf8')) as { names: string[] }
/** The names of the game that do not fit in the narrowest ban and in the narrowest pick of the draft. */
const cutNames = (page: Page) =>
  page.evaluate((all) => {
    const width = (turn: Element) => turn.getBoundingClientRect().width
    return ['ban', 'pick'].flatMap((kind) => {
      const [turn] = [...document.querySelectorAll(`.turn--${kind}.turn--filled`)].toSorted((a, b) => width(a) - width(b))
      const name = turn?.querySelector('.turn__champion')
      if (!name) return []
      const was = name.textContent
      const cut = all.filter((one) => {
        name.textContent = one
        return name.scrollWidth > name.clientWidth + 1
      })
      name.textContent = was
      return cut.map((one) => `${kind} ${one}`)
    })
  }, names)

test('no name is cut because of a picture, whatever champion it is', async ({ app, isMobile, browser, baseURL }) => {
  test.skip(isMobile)
  // The same screens where no picture comes: each name next to its number.
  const plain = await (await browser.newContext({ baseURL })).newPage()
  await plain.route('**/data/*.json', (route) => route.fulfill(HTML))
  await plain.route('**/champions/*.webp', (route) => route.fulfill({ status: 404, body: '' }))
  for (const page of [app, plain]) {
    await page.goto('/#replay')
    await expect(page.locator('.transport')).toBeVisible()
    for (let turn = 0; turn < 20; turn++) await page.keyboard.press('ArrowRight')
    await expect(page.locator('.turn--filled')).toHaveCount(20)
  }
  await expect.poll(() => seen(app, '.draft')).toBe(20)
  await expect(plain.locator('.draft .art')).toHaveCount(0)
  for (const width of [1240, 1280, 1366, 1440, 1536, 1920]) {
    for (const page of [app, plain]) await page.setViewportSize({ width, height: 900 })
    const without = await cutNames(plain)
    expect((await cutNames(app)).filter((one) => !without.includes(one)), `${width}`).toEqual([])
  }
  await plain.context().close()
})

test('in the whole list of picks, the games keep their width and no number is left alone in a line', async ({ app, isMobile }) => {
  if (!isMobile) await app.setViewportSize({ width: 1280, height: 800 })
  await go(app, 'Scout')
  await expect(app.locator('.brief__players .art').first()).toBeAttached()
  await unfoldAll(app)
  const picks = app.locator('.picks ol > li:has(> .art)')
  await expect.poll(() => picks.count()).toBeGreaterThan(10)
  const found = await picks.evaluateAll((all) =>
    all.map((one) => {
      const text = one.querySelector('.picks__won') ?? one.querySelector('p')!.lastChild!
      const range = document.createRange()
      range.selectNodeContents(text)
      const lines = new Set([...range.getClientRects()].map(({ top }) => Math.round(top)))
      return { games: one.querySelector('details')!.offsetWidth === one.clientWidth, won: lines.size }
    }),
  )
  expect(found.filter(({ games, won }) => !games || won > 1)).toEqual([])
})

test('nothing moves when the pictures arrive', async ({ app }) => {
  let arrive = () => {}
  const waits = new Promise<void>((done) => (arrive = done))
  await app.route('**/champions/*.webp', async (route) => {
    await waits
    await route.fulfill({ contentType: 'image/webp', body: picture })
  })
  await app.reload()
  await go(app, 'Scout')
  await expect(app.locator('.brief__players .art').first()).toBeAttached()
  await unfoldAll(app)
  const places = () =>
    app.locator('.report :is(h2, h3, p, li, button)').evaluateAll((all) =>
      all.map((one) => {
        const { left, top, width, height } = one.getBoundingClientRect()
        return [left, top + scrollY, width, height].map(Math.round).join()
      }),
    )
  // Some parts ask for a file of their own when they open: until they have it, they do grow.
  let before = await places()
  await expect(async () => {
    const last = before
    before = await places()
    expect(before).toEqual(last)
  }).toPass({ intervals: [400] })
  const arrived = () => app.locator('.report .art').evaluateAll((all: HTMLImageElement[]) => all.filter((one) => one.naturalWidth > 0).length)
  expect(await arrived()).toBe(0)
  arrive()
  await app.locator('.brief__bans .art').last().scrollIntoViewIfNeeded()
  await expect.poll(arrived).toBeGreaterThan(5)
  expect(await places()).toEqual(before)
})

test.describe('when a picture does not come', () => {
  test.use({ broken: '.' })
  test('everything is as it is without them', async ({ app, isMobile }) => {
    await loadExample(app)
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
    // One that is far from the screen has not been asked for yet: each goes when somebody gets there.
    const left = app.locator('.report .art')
    await expect(async () => {
      if ((await left.count()) > 0) await left.first().scrollIntoViewIfNeeded({ timeout: 500 })
      await expect(left).toHaveCount(0, { timeout: 500 })
    }).toPass({ timeout: 8_000 })
  })
})
