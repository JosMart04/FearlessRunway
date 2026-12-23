/**
 * What the audit of docs/usability.md found by walking the app with the keyboard alone, and what it asks
 * of every screen. Always on the invented teams.
 */
import { expect, test as base, type Page } from '@playwright/test'

const PAGE = { contentType: 'text/html', body: '<!doctype html>' }
const test = base.extend<{ app: Page }>({
  app: async ({ page }, provide) => {
    await page.route('**/data/*.json', (route) => route.fulfill(PAGE))
    await page.goto('/')
    await expect(page.locator('.lane').first()).toBeVisible()
    await provide(page)
  },
})
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const light = (page: Page, lane: string, champion: string) =>
  page.locator(`[data-lane="${lane}"]`).getByRole('button', { name: new RegExp(`^${champion},`) })
const press = async (page: Page, name: string | RegExp) => {
  await button(page, name).first().focus()
  await page.keyboard.press('Enter')
}
const hasFocus = (page: Page) => page.evaluate(() => document.activeElement !== document.body)

test('a ban from Scout arrives with the keyboard on the button that makes it', async ({ app }) => {
  await app.getByRole('link', { name: 'Scout' }).click()
  await press(app, 'Open in Runway')
  await expect(button(app, 'Summit bans it')).toBeFocused()
  await app.keyboard.press('Enter')
  await expect(app.locator('[data-slot="1"]')).toContainText('Nautilus')
})

test('an empty pool from Scout arrives with the keyboard in the box to write', async ({ app }) => {
  await app.getByRole('link', { name: 'Scout' }).click()
  await press(app, 'Add champions for Quillon')
  await expect(app.getByLabel('Champion to add')).toBeFocused()
})

test('the keyboard never falls out of the page', async ({ app }) => {
  const keeps = async (what: string) => expect(await hasFocus(app), what).toBe(true)
  await button(app, 'Skip bans').click()
  await light(app, 'us-mid', 'Orianna').focus()
  await app.keyboard.press('Enter')
  await press(app, 'Close')
  await keeps('closing a panel')
  await light(app, 'us-mid', 'Orianna').focus()
  await app.keyboard.press('Enter')
  await app.keyboard.press('Enter')
  await press(app, 'Reset game')
  await keeps('resetting a game')
  await press(app, 'Undo')
  await press(app, 'Undo')
  await keeps('undoing the last step there was')
  await button(app, 'Add champions').last().click()
  await app.keyboard.type('Gnar')
  await app.keyboard.press('Enter')
  await press(app, 'Done')
  await keeps('closing a pool')

  await app.getByRole('link', { name: 'Replay' }).focus()
  await app.keyboard.press('Enter')
  await expect(button(app, 'Play')).toBeVisible()
  await keeps('opening Replay')
  await button(app, 'One turn forward').click()
  await press(app, 'Try a different pick')
  await expect(app.getByText('Practice copy')).toBeVisible()
  await keeps('trying another pick')
  await press(app, 'Back to the replay')
  await expect(button(app, 'Try a different pick')).toBeFocused()
  await app.getByRole('link', { name: 'Runway', exact: true }).first().click()
  await app.getByRole('link', { name: 'Staff sheet' }).focus()
  await app.keyboard.press('Enter')
  await expect(app.locator('.sheet__repeats li').first()).toBeVisible()
  await keeps('opening the sheet')
})

test('one key goes over the bar, to what the screen is about', async ({ app }) => {
  await app.keyboard.press('Tab')
  await expect(button(app, 'Skip to the content')).toBeFocused()
  await expect(button(app, 'Skip to the content')).toBeInViewport()
  await app.keyboard.press('Enter')
  await app.keyboard.press('Tab')
  expect(await app.evaluate(() => document.activeElement!.closest('main') !== null)).toBe(true)
})

test('a complete draft says so, and how to go on', async ({ app, isMobile }) => {
  await button(app, 'Load example series').click()
  await button(app, 'Skip bans').click()
  // The example leaves out the players without a record: two of them, one pick each.
  const said = app.locator(isMobile ? '.games__message' : '.draft__message')
  for (const [champion, team, role] of [['Camille', 'Harbor', 'Top'], ['Bard', 'Summit', 'Support']] as const) {
    await expect(said).not.toContainText('complete')
    await app.getByLabel('Search champion').fill(champion)
    await app.keyboard.press('Enter')
    const panel = app.getByRole('complementary')
    await panel.getByRole('group', { name: 'Team that plays it' }).getByText(team).click()
    await panel.getByRole('group', { name: 'Role that plays it' }).getByText(role).click()
    await app.locator('.card .button--main').click()
  }
  await expect(said).toHaveText('Game 1 is complete.')
  await button(app, 'Plan Game 2').click()
  await expect(app.locator('.games__game').nth(1)).toHaveAttribute('aria-current', 'step')
  await expect(said).not.toContainText('complete')
  // With the bans counted, it is not complete any more.
  await app.locator('.games__game').first().click()
  await button(app, 'Skip bans').click()
  await expect(said).not.toContainText('complete')
})

test('every screen that shows the plan can undo it, with a button and with the keys', async ({ app }) => {
  await light(app, 'us-mid', 'Orianna').click()
  await app.locator('.card .button--main').click()
  const saved = () => app.evaluate(() => localStorage.getItem('fearlessrunway-example'))
  for (const screen of ['scout', 'lineups', 'staff-sheet', 'runway']) {
    await app.evaluate((name) => (window.location.hash = name), screen)
    await expect(button(app, 'Undo'), screen).toBeEnabled()
    const before = await saved()
    await app.keyboard.press('Control+z')
    await expect(button(app, 'Undo'), screen).toBeDisabled()
    await app.keyboard.press('Control+y')
    await expect(button(app, 'Undo'), screen).toBeEnabled()
    expect(await saved(), screen).toBe(before)
  }
})

test('a file that does not arrive says what to do, and is not called damaged', async ({ page }) => {
  let isDown = true
  await page.route('**/data/*.json', (route) => (isDown ? route.abort() : route.fulfill(PAGE)))
  await page.goto('/')
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('The match data did not arrive.')
  await expect(alert).toContainText('Check the connection and try again.')
  await expect(alert).not.toContainText('damaged')
  isDown = false
  await button(page, 'Try again').click()
  await expect(page.locator('.lane').first()).toBeVisible()
})

test('every control is 24 px high or more on every screen', async ({ app }) => {
  // A word inside a sentence is as high as its line, and WCAG 2.5.8 leaves it out.
  const WORDS = '.link, .proof, .term__word, .picks__champion'
  const low = () =>
    app.locator('button, summary, a[href], select, input, textarea').evaluateAll(
      (all, words) =>
        all
          .filter((one) => {
            const { width, height } = one.getBoundingClientRect()
            return width > 1 && height < 23.9 && getComputedStyle(one).display !== 'inline' && !one.matches(words)
          })
          .map((one) => `${one.className} ${one.textContent}`),
      WORDS,
    )
  await press(app, 'Load example series')
  await app.locator('[data-lane="them-top"] .light__button').first().click()
  for (const [screen, ready] of [
    ['runway', '.lane'],
    ['scout', '.picks'],
    ['lineups', '.dossier'],
    ['replay', '.transport'],
    ['staff-sheet', '.sheet'],
  ] as const) {
    await app.goto(`/#${screen}`)
    await expect(app.locator(ready).first()).toBeVisible()
    expect(await low(), screen).toEqual([])
  }
})
