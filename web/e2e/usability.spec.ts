/**
 * What the audit of docs/usability.md found by walking the app with the keyboard alone, and what it asks
 * of every screen. Always on the invented teams.
 */
import { expect, test as base, type Page } from '@playwright/test'
import { exampleScout } from '../src/data/example-scout.ts'
import { examplePlanner } from '../src/data/example.ts'
import { atGame1, exampleButton, loadExample, openPlayer, openPractice } from './example.ts'
import { unfold, unfoldAll } from './unfold.ts'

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
  await unfold(app, 'Where can we squeeze them?')
  await press(app, 'Add champions for Quillon')
  await expect(app.getByLabel('Champion to add')).toBeFocused()
})

test('nor when something arrives in the same moment as a button is pressed', async ({ page }) => {
  let arrive = () => {}
  const waits = new Promise<void>((done) => (arrive = done))
  await page.route('**/data/planner.json', (route) => route.fulfill({ json: examplePlanner }))
  await page.route('**/data/scout.json', async (route) => {
    await waits
    await route.fulfill({ json: exampleScout })
  })
  await page.goto('/')
  await expect(page.locator('.lane').first()).toBeVisible()
  await button(page, 'Skip bans').click()
  await light(page, 'us-jungle', 'Vi').click()
  await button(page, 'Play it with Mosswick').click()
  // Its panel gets a line when the bans of the opponent arrive. Right then, before anything else runs, a press.
  await light(page, 'us-mid', 'Orianna').click()
  await page.evaluate(() => {
    const reset = document.querySelector<HTMLButtonElement>('[aria-label="Reset game"]')!
    const observer = new MutationObserver(() => {
      if (!document.querySelector('.card [role="note"]')) return
      observer.disconnect()
      reset.focus()
      reset.click()
    })
    observer.observe(document.body, { childList: true, subtree: true })
  })
  arrive()
  await expect(button(page, 'Reset game')).toBeDisabled()
  await expect.poll(() => hasFocus(page)).toBe(true)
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
  await app.locator('[data-lane="us-mid"] .lane__threshold').click()
  await openPractice(app)
  await press(app, 'Practice it: LeBlanc')
  await keeps('marking a champion to practice')
  await press(app, 'Take it off: LeBlanc')
  await keeps('taking it off')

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

/** The example leaves out the players without a record: two of them, one pick each. */
async function completeGame1(app: Page) {
  await loadExample(app)
  await atGame1(app)
  await button(app, 'Skip bans').click()
  for (const [champion, team, role] of [['Camille', 'Harbor', 'Top'], ['Bard', 'Summit', 'Support']] as const) {
    await expect(app.locator('.draft__message')).not.toContainText('complete')
    await app.getByLabel('Search champion').fill(champion)
    await app.keyboard.press('Enter')
    const panel = app.getByRole('complementary')
    await panel.getByRole('group', { name: 'Team that plays it' }).getByText(team).click()
    await panel.getByRole('group', { name: 'Role that plays it' }).getByText(role).click()
    await app.locator('.card .button--main').click()
  }
}

test('a complete draft says so, and how to go on', async ({ app, isMobile }) => {
  await completeGame1(app)
  const said = app.locator(isMobile ? '.games__message' : '.draft__message')
  await expect(said).toHaveText('Game 1 is complete. Bard is gone for both teams from Game 2.')
  // Once there is nothing newer to say, it is still complete.
  await app.locator('[data-lane="them-top"] .light__button').first().click()
  await expect(said).toHaveText('Game 1 is complete.')
  await button(app, 'Plan Game 2').click()
  await expect(app.locator('.games__game').nth(1)).toHaveAttribute('aria-current', 'step')
  await expect(said).not.toContainText('complete')
  // With the bans counted, it is not complete any more.
  await app.locator('.games__game').first().click()
  await button(app, 'Skip bans').click()
  await expect(said).not.toContainText('complete')
})

test('a complete draft still says what has just happened, also to a screen reader', async ({ app, isMobile }) => {
  await completeGame1(app)
  const goOn = button(app, 'Plan Game 2')
  const said = async (text: string | RegExp) => {
    if (isMobile) await expect(app.locator('.games__message')).toHaveText(text)
    await expect(app.locator('.draft').getByRole('status')).toHaveText(text)
    await expect(goOn).toBeVisible()
  }
  // Another pick in the turn of one that was made.
  await app.locator('[data-lane="us-mid"] .light--available .light__button').first().click()
  await app.getByRole('button', { name: /^Play it instead of / }).click()
  await said(/^\S+ is gone for both teams from Game 2\.$/)
  await button(app, '+ Plan B').click()
  await said('Plan B is open. It starts as a copy of Plan A.')
  if (isMobile) return
  // The jungler has picked already: the turn of the mid is not for that light.
  const refuse = async () => {
    await app
      .locator('[data-lane="us-jungle"] .light--available .light__button')
      .first()
      .dragTo(app.locator('.draft__team--us .turn--pick', { hasText: 'Mid' }))
    await said(/^Mosswick has already picked/)
  }
  await refuse()
  // The same words again are a new message: a screen reader only reads what is new on the page.
  await app.locator('.draft__message').evaluate((box) => ((box.firstElementChild ?? box) as HTMLElement).dataset.old = 'yes')
  await refuse()
  await expect(app.locator('.draft__message[data-old], .draft__message [data-old]')).toHaveCount(0)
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
  // The games of a player on a champion are one line of text too, 24 px or more away from any other control.
  const WORDS = '.link, .proof, .term__word, .picks__champion, .brief__champion, .drill__proof summary'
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
  await loadExample(app, async (page) => {
    await exampleButton(page).focus()
    await page.keyboard.press('Enter')
  })
  await openPlayer(app, 'us-mid')
  await openPractice(app)
  expect(await low(), 'the panel of a player').toEqual([])
  await app.getByRole('button', { name: 'See Mid game by game' }).click()
  await app.locator('.column--unlit').first().click()
  await expect(app.locator('.answer-box__actions button').first()).toBeVisible()
  expect(await low(), 'one role').toEqual([])
  await app.getByRole('button', { name: 'All ten lanes' }).click()
  await app.locator('[data-lane="them-top"] .light__button').first().click()
  for (const [screen, ready] of [
    ['runway', '.lane'],
    ['scout', '.brief__players'],
    ['lineups', '.dossier'],
    ['replay', '.transport'],
    ['staff-sheet', '.sheet'],
  ] as const) {
    await app.goto(`/#${screen}`)
    await expect(app.locator(ready).first()).toBeVisible()
    if (screen === 'scout') await unfoldAll(app)
    expect(await low(), screen).toEqual([])
  }
})
