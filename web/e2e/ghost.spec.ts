/** Ghost Draft at 1440 and 390 px, on the invented teams. */
import { expect, test as base, type Page } from '@playwright/test'

const test = base.extend<{ app: Page }>({
  app: async ({ page }, provide) => {
    const errors: string[] = []
    const asked: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (entry) => entry.type() === 'error' && errors.push(entry.text()))
    page.on('request', (request) => asked.push(request.url()))
    await page.route('**/data/*.json', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    )
    await page.goto('/')
    await expect(page.getByText('Invented data.')).toBeVisible()
    // Nothing of it is asked for, or seen, before somebody turns it on.
    await expect(page.locator('.ghost-draft')).toHaveCount(0)
    expect(asked.filter((url) => /ghost/.test(url))).toEqual([])
    await page.getByRole('button', { name: 'Ghost Draft: league picks' }).click()
    await expect(page.locator('.ghost-draft__rate')).toBeVisible()
    await provide(page)
    expect(errors).toEqual([])
  },
})

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const panel = (page: Page) => page.locator('.ghost-draft')
const theirPicks = (page: Page) => page.getByRole('button', { name: /Summit pick: (?!empty)[^,]+,/ })

test('the list always goes with what it is worth and where it comes from', async ({ app }) => {
  const worth = [
    'The real pick was in a list like this about 2 of 5 times.',
    '80 of 200 picks',
    'Five available champions at random: about 3%.',
    'To practice: what pros picked most in each role in the last 20 games of the data.',
    'They are not the picks of Summit: with the same draft, any team gets the same list.',
  ]
  for (const text of worth) await expect(panel(app)).toContainText(text)
  // We ban first in Game 1: the draft waits for us.
  await expect(panel(app)).toContainText('This turn is of Harbor.')
  await button(app, 'Go to their next pick, turn 8').click()
  for (const text of worth) await expect(panel(app)).toContainText(text)
  await expect(panel(app)).toContainText('Turn 8: Summit picks, with every role open')
  await expect(panel(app)).not.toContainText(/predict/i)
})

test('it opens in view with the keyboard on its title, and closing goes back to its button', async ({ app }) => {
  const title = app.getByRole('heading', { name: /^Ghost Draft/ })
  const toggle = app.locator('#ghost-toggle')
  const { width } = app.viewportSize()!
  for (const size of width < 1200 ? [width] : [1440, 1180, 1024]) {
    await app.setViewportSize({ width: size, height: 800 })
    if (await title.isVisible()) await button(app, 'Turn Ghost Draft off').click()
    await expect(toggle).toBeFocused()
    await expect(toggle).toBeInViewport({ ratio: 1 })
    await toggle.click()
    await expect(title).toBeFocused()
    await expect(title).toBeInViewport({ ratio: 1 })
  }
})

test('five different champions, each with the record of the player of that role', async ({ app }) => {
  await button(app, 'Go to their next pick, turn 8').click()
  const names = await panel(app).locator('li button').allInnerTexts()
  expect(new Set(names).size).toBe(5)
  const row = (name: string) => panel(app).locator('li').filter({ hasText: name })
  await expect(row("K'Sante")).toContainText('9 of 40 top picks (23%)')
  await expect(row("K'Sante")).toContainText("Basaltine: 6 games on it, last on")
  // Their support changes role, so there is nothing to show but the league.
  await expect(row('Nautilus')).toContainText('Otterby: no record in this role')
})

test('the rival picks one of the five, in its turn, and Undo takes it back', async ({ app }) => {
  await button(app, 'Go to their next pick, turn 8').click()
  const names = await panel(app).locator('li button').allInnerTexts()
  await button(app, 'Let Summit take a common pick').click()
  await expect(theirPicks(app)).toHaveCount(1)
  const picked = (await theirPicks(app).getAttribute('aria-label'))!
  expect(picked).toMatch(/^Turn 8, /)
  expect(names).toContain(/pick: ([^,]+),/.exec(picked)![1])
  await expect(app.locator('.draft__message')).toHaveText(/^Summit picks .+ for \w+\. Undo takes it back\.$/)
  await button(app, 'Undo').click()
  await expect(theirPicks(app)).toHaveCount(0)
})

test('it plays a whole draft of the rival, one role each time, and then stops', async ({ app }) => {
  for (let pick = 0; pick < 5; pick++) {
    const next = app.getByRole('button', { name: /^Go to their next pick/ })
    if (await next.isVisible()) await next.click()
    await button(app, 'Let Summit take a common pick').click()
    await expect(theirPicks(app)).toHaveCount(pick + 1)
  }
  const roles = await theirPicks(app).evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')!.split(', ').at(-1)))
  expect(new Set(roles).size).toBe(5)
  await expect(app.getByRole('button', { name: /^Go to their next pick/ })).toHaveCount(0)
  await expect(button(app, 'Let Summit take a common pick')).toHaveCount(0)
})

test('there is no list for bans, and it says why', async ({ app }) => {
  await app.locator('[data-slot="1"] .turn__main').click()
  await expect(panel(app)).toContainText('There is no list for bans: only picks were measured.')
})

test('a champion of the list shows its cost first, like any other', async ({ app }) => {
  await button(app, 'Go to their next pick, turn 8').click()
  await panel(app).getByRole('button', { name: 'Azir' }).click()
  await expect(app.getByRole('complementary')).toContainText('Playing Azir now leaves Mid with')
  await button(app, 'Play it with Vespery').click()
  await expect(theirPicks(app)).toHaveAccessibleName(/^Turn 8, Summit pick: Azir, Mid/)
  // Escape closes what is open: first the panel of the runway, where there is one, and then this.
  await app.keyboard.press('Escape')
  if ((await panel(app).count()) > 0) await app.keyboard.press('Escape')
  await expect(panel(app)).toHaveCount(0)
})

test('it does not change the size of the page, and nothing of it is saved', async ({ app }) => {
  expect(await app.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  if (app.viewportSize()!.width > 1200) {
    await button(app, 'Go to their next pick, turn 8').click()
    expect(await app.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0)
    // On a laptop, the whole list and its button are in view.
    await expect(button(app, 'Let Summit take a common pick')).toBeInViewport({ ratio: 1 })
  }
  // The mark of the welcome, closed in another visit, is all there is.
  expect(await app.evaluate(() => Object.keys(localStorage).filter((key) => !key.endsWith('-seen')))).toEqual([])
})
