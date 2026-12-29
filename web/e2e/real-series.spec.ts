/**
 * The example with a real series of the opponent, at 1440 and 390 px. The teams are the invented ones: with Harbor as
 * the opponent, the last invented series fills the plan. Where the match data is, also Cloud9 against LYON.
 */
import { existsSync } from 'node:fs'
import { expect, test as base, type Page } from '@playwright/test'
import { exampleReplays } from '../src/data/example-replay.ts'
import { atGame1, closePanel, exampleButton, FILES, loadExample, openPlayer, serve } from './example.ts'

const REAL = new URL('../public/data/planner.json', import.meta.url)

const test = base.extend<{ app: Page }>({
  app: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (entry) => entry.type() === 'error' && errors.push(entry.text()))
    await serve(page)
    await open(page)
    await provide(page)
    expect(errors).toEqual([])
  },
})
const open = async (page: Page, address = '/') => {
  await page.goto(address)
  await expect(page.locator('.lane').first()).toBeVisible()
}
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const teams = (page: Page) => page.locator('.bar__matchup select')
/** Summit is ours, and Harbor does what it did. */
const swap = (page: Page) => teams(page).first().selectOption({ label: 'Summit' })
const game = (page: Page, number: number) => page.locator('.games__game').nth(number - 1)
const turn = (page: Page, number: number) => page.locator(`[data-slot="${number - 1}"]`)
const notice = (page: Page) => page.locator('.notice--example')
const said = (page: Page, isMobile: boolean) => page.locator(isMobile ? '.games__message' : '.draft__message')
/** With files served, the app does not know that they are made up. */
const TITLE = "Harbor's real picks and bans of Oct 6, 2029"

test('the example opens the game of the headline, and the panel of its player where there is room', async ({ app, isMobile }) => {
  // With the keyboard, which has to stay where it was. In Safari a click leaves it nowhere.
  await loadExample(app, (page) => exampleButton(page).press('Enter'))
  await expect(app.locator('.headline h1')).toHaveText('Mid is almost out of runway in Game 4.')
  await expect(app.locator('.headline p')).toContainText('Ternby has 2 comfort picks to choose from.')
  await expect(game(app, 4)).toHaveAttribute('aria-current', 'step')
  // The keyboard stays on what was pressed.
  await expect(exampleButton(app)).toBeFocused()
  const name = app.locator('[data-lane="us-mid"] .lane__threshold')
  if (isMobile) {
    await expect(app.locator('.panel--open')).toHaveCount(0)
    await expect(name).toBeInViewport({ ratio: 1 })
  } else {
    await expect(name).toHaveAttribute('aria-pressed', 'true')
    await expect(app.getByRole('complementary').getByRole('heading', { level: 2 })).toHaveText('Mid Ternby')
  }
  await button(app, 'Undo').click()
  await expect(app.locator('.turn--filled')).toHaveCount(0)
  await expect(notice(app)).toHaveCount(0)
})

test('the opponent does what it did, and only our side follows the rule', async ({ app, isMobile }) => {
  await swap(app)
  await expect(exampleButton(app)).toHaveAccessibleName('Load series: Harbor, Oct 6, 2029')
  await loadExample(app)
  await expect(notice(app)).toContainText(`${TITLE}: 33 of 40 still fit. Summit bans nothing here. Its picks follow one rule, from the pools of now.`)
  await notice(app).getByRole('button', { name: 'More' }).click()
  await expect(notice(app)).toContainText('Harbor could have drafted differently. Not a prediction or a recommendation.')
  await expect(notice(app)).toContainText('It played Lantern that day, with Aldwin as Top and Sorrel as Support.')
  await expect(game(app, 4)).toHaveAttribute('aria-current', 'step')
  await expect(app.locator('.first-pick')).toContainText('As played, Oct 6')
  // Our bans are for the coach, and the draft does not wait for them.
  await expect(app.locator('.draft__team--us .turn--ban.turn--filled')).toHaveCount(0)
  await expect(button(app, 'Skip bans')).toHaveAttribute('aria-pressed', 'true')
  await game(app, 5).click()
  await expect(app.locator('.first-pick')).toContainText('A guess')

  // Who made each pick: the player of now, unless somebody else was there.
  await atGame1(app)
  await expect(app.locator('[data-lane="them-top"]')).toContainText('Aldwin that day')
  await expect(app.locator('[data-lane="them-support"]')).toContainText('Sorrel picked it')
  await expect(app.locator('[data-lane="them-mid"]')).not.toContainText('that day')
  await openPlayer(app, 'them-support')
  await expect(app.locator('.card__text').first()).toHaveText(
    "Junipry has 8 comfort picks to choose from when Harbor's Support picks Nautilus. 7 are left now.",
  )

  // A turn that no longer fits is empty and says why, with the plan that is there.
  await closePanel(app)
  await game(app, 2).click()
  await turn(app, 8).locator('.turn__main').click()
  await expect(said(app, isMobile)).toHaveText('Harbor picked Sejuani here. Reedmoor picks it earlier in this game.')
  await expect(turn(app, 4).locator('.turn__main')).toHaveAccessibleName(
    "Turn 4, Harbor ban: empty. Harbor banned K'Sante here. Basaltine plays it in Game 1 of this plan.",
  )
  await expect(turn(app, 4)).not.toHaveClass(/turn--filled/)
})

test('once it is edited it says so, and it is known again after a reload, from a link and with two games emptied', async ({ app, context }) => {
  await swap(app)
  await loadExample(app)
  await atGame1(app)
  await expect(app.locator('.draft__team--us .turn--filled').first()).toBeVisible()
  const edited = `Edited example. It started from ${TITLE} and was edited. Not a prediction or a recommendation.`
  await button(app, 'Reset game').click()
  await game(app, 2).click()
  await button(app, 'Reset game').click()
  await expect(notice(app)).toHaveText(edited)
  await button(app, 'Undo').click()
  await button(app, 'Undo').click()
  await expect(notice(app)).toContainText('33 of 40 still fit.')
  await app.reload()
  await expect(notice(app)).toContainText('33 of 40 still fit.')
  await expect(button(app, 'Skip bans')).toHaveAttribute('aria-pressed', 'true')

  await app.evaluate(() => (location.hash = '#staff-sheet'))
  await expect(app.locator('.sheet')).toContainText(`${TITLE}: 33 of 40 still fit.`)
  await expect(app.locator('.sheet__team--them tbody tr').first()).toContainText('Top Quillon picks by Aldwin on Oct 6')
  const address = await app.evaluate(async () => {
    const copied: string[] = []
    navigator.clipboard.write = async ([item]) => void copied.push(await (await item!.getType('text/plain')).text())
    navigator.clipboard.writeText = async (text) => void copied.push(text)
    ;[...document.querySelectorAll('button')].find((one) => one.textContent === 'Copy link')!.click()
    for (let wait = 0; wait < 50 && copied.length === 0; wait++) await new Promise((done) => setTimeout(done, 50))
    return copied[0]!
  })
  const other = await context.browser()!.newPage()
  await serve(other)
  await open(other, address)
  await expect(notice(other)).toContainText('33 of 40 still fit.')
  await expect(button(other, 'Skip bans')).toHaveAttribute('aria-pressed', 'true')
  await other.close()
})

test('with a ban of ours it is an edited example, also when somebody wrote that it is not', async ({ app }) => {
  await swap(app)
  await loadExample(app)
  await expect(notice(app)).toContainText('still fit.')
  await app.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('fearlessrunway')!)
    // Harbor picks first in Game 1, so the second turn is a ban of Summit.
    saved.series.games[0].turns[1] = ['example-braum', null]
    localStorage.setItem('fearlessrunway', JSON.stringify(saved))
  })
  await app.reload()
  await expect(notice(app)).toContainText(`Edited example. It started from ${TITLE}`)
  await expect(button(app, 'Skip bans')).toHaveAttribute('aria-pressed', 'false')
})

test('what the coach says of the bans stays said, whatever is loaded after it', async ({ app }) => {
  await swap(app)
  await loadExample(app)
  await button(app, 'Skip bans').click()
  await expect(button(app, 'Skip bans')).toHaveAttribute('aria-pressed', 'false')
  await button(app, 'Reset series').click()
  await loadExample(app)
  await expect(button(app, 'Skip bans')).toHaveAttribute('aria-pressed', 'false')
})

test.describe('while the file of the series is on its way', () => {
  /** The file waits until `arrive`, and can fail then. */
  const late = async (page: Page) => {
    let settle: (isHere: boolean) => void = () => {}
    const here = new Promise<boolean>((done) => (settle = done))
    await serve(page)
    await page.route('**/data/replay.json', async (route) =>
      (await here) ? route.fulfill({ json: exampleReplays }) : route.abort(),
    )
    await open(page)
    return settle
  }

  test('the example waits for it, and a second press does nothing', async ({ page, isMobile }) => {
    const arrive = await late(page)
    await swap(page)
    await exampleButton(page).click()
    await expect(said(page, isMobile)).toHaveText('Loading the series…')
    await expect(exampleButton(page)).toHaveAttribute('aria-disabled', 'true')
    await exampleButton(page).dispatchEvent('click')
    await expect(page.locator('.turn--filled')).toHaveCount(0)
    arrive(true)
    await expect(notice(page)).toContainText('33 of 40 still fit.')
    // It was one step.
    await button(page, 'Undo').click()
    await expect(notice(page)).toHaveCount(0)
  })

  test('another format or another pool is what it fills, and another matchup is not', async ({ page, isMobile }) => {
    const arrive = await late(page)
    await swap(page)
    await exampleButton(page).click()
    await button(page, 'Bo3').click()
    arrive(true)
    await expect(page.locator('.games__game')).toHaveCount(3)
    await expect(notice(page)).toContainText('25 of 30 still fit.')

    const again = await page.context().newPage()
    const come = await late(again)
    await exampleButton(again).click()
    await teams(again).first().selectOption({ label: 'Harbor' })
    come(true)
    await expect(said(again, isMobile)).toHaveText('The plan changed while the series was loading, so nothing was loaded.')
    await expect(again.locator('.turn--filled')).toHaveCount(0)
    await again.close()
  })

  for (const at of [0.55, 0.65, 0.75, 0.85]) {
    test(`a press at ${at} of the button that has begun when it arrives still counts`, async ({ page }) => {
      const settle = await late(page)
      await swap(page)
      await exampleButton(page).scrollIntoViewIfNeeded()
      const { x, y, width, height } = (await exampleButton(page).boundingBox())!
      await page.mouse.move(x + width * at, y + height / 2)
      await page.mouse.down()
      // The button says something else from here on, and is not as wide.
      settle(true)
      await expect(exampleButton(page)).toHaveAccessibleName('Load series: Harbor, Oct 6, 2029')
      await page.mouse.up()
      await expect(notice(page)).toContainText('33 of 40 still fit.')
    })
  }

  test('without it the example is the one of the rule, and says so', async ({ page }) => {
    const settle = await late(page)
    await swap(page)
    await exampleButton(page).click()
    settle(false)
    await expect(notice(page)).toHaveText(
      'Example series. The file with the real series could not be loaded, so this is the example filled by one rule. Not a prediction or a recommendation.',
    )
    await expect(page.locator('.draft__team--them .turn--ban.turn--filled')).toHaveCount(0)
  })

  test('a plan that came from it says neither a name nor a rule that nobody can check', async ({ page }) => {
    await serve(page)
    await open(page)
    await swap(page)
    await loadExample(page)
    await page.unroute('**/data/*.json')
    await serve(page, { ...FILES, 'replay.json': undefined })
    await page.reload()
    await expect(notice(page)).toHaveText('Example series. The real series behind it could not be loaded.')
    await openPlayer(page, 'them-support')
    await expect(page.locator('.card__text').first()).toContainText("when Harbor's Support picks Rell.")
    await expect(page.locator('main.stage')).not.toContainText('that day')
    await atGame1(page)
    await button(page, 'Reset game').click()
    await expect(notice(page)).toHaveText(
      'Edited example. The file with the real series could not be loaded, so where it started is not known.',
    )
  })
})

test('the sheet is not copied or printed before it knows who made the picks', async ({ page }) => {
  await serve(page)
  await open(page)
  await swap(page)
  await loadExample(page)
  let arrive = () => {}
  const here = new Promise<void>((done) => (arrive = done))
  await page.route('**/data/replay.json', async (route) => {
    await here
    await route.fulfill({ json: exampleReplays })
  })
  // It is saved a moment after the change, and a reload before that would open an empty plan.
  await expect.poll(() => page.evaluate(() => Object.values(localStorage).some((text) => String(text).includes('"example"')))).toBe(true)
  await page.goto('/#staff-sheet')
  await page.reload()
  await expect(page.locator('.sheet__repeats')).toBeVisible()
  await expect(page.locator('.sheet__team--them')).not.toContainText('picks by')
  await expect(button(page, 'Copy as text')).toBeDisabled()
  await expect(button(page, 'Print or save as PDF')).toBeDisabled()
  arrive()
  await expect(button(page, 'Print or save as PDF')).toBeEnabled()
  await expect(page.locator('.sheet__team--them')).toContainText('picks by Aldwin on Oct 6')
})

test('on a clone without the match data it never says that the series is real', async ({ page }) => {
  await serve(page, {})
  await open(page)
  await swap(page)
  await loadExample(page)
  await expect(page.locator('.notices')).toContainText('Invented data. Not real.')
  await expect(notice(page)).toContainText("Harbor's picks and bans in an invented series of Oct 6, 2029: 33 of 40 still fit.")
})

test('Cloud9 against LYON has the series of May 24, 2026', async ({ page, isMobile }) => {
  test.skip(!existsSync(REAL), 'the match data is not here')
  await open(page)
  await expect(exampleButton(page)).toHaveAccessibleName('Load series: LYON, May 24, 2026')
  await loadExample(page)
  await expect(notice(page)).toContainText("LYON's real picks and bans of May 24, 2026: 42 of 50 still fit.")
  await notice(page).getByRole('button', { name: 'More' }).click()
  await expect(notice(page)).toContainText('It played Team Liquid that day, with Dhokla as Top and Isles as Support.')
  await expect(page.locator('.headline h1')).toHaveText('Mid is almost out of runway in Game 4.')
  await expect(page.locator('.headline p')).toHaveText(
    'Loki has 2 comfort picks to choose from. With 2 left, pros picked a comfort champion 49% of the time (845 picks). Not in this data: the LCK 2026 and 3 more.',
  )
  const counts = async (lane: string) =>
    (await page.locator(`[data-lane="${lane}"] .lane__game`).allTextContents()).map((text) => Number(/(\d+)$/.exec(text)![1]))
  await expect.poll(() => counts('us-mid')).toEqual([6, 6, 4, 2, 1])
  expect(await counts('us-jungle')).toEqual([12, 11, 10, 8, 6])
  expect(await counts('us-bot')).toEqual([10, 9, 6, 5, 4])
  expect(await counts('us-support')).toEqual([10, 8, 7, 5, 3])
  await game(page, 5).click()
  await turn(page, 17).locator('.turn__main').click()
  await expect(said(page, isMobile)).toHaveText('LYON picked Poppy here. Blaber plays it in Game 4 of this plan.')
  // Frog has no games, so his list is what pros pick. The one that it leaves out is not of Naak Nako.
  await openPlayer(page, 'us-top')
  await expect(page.locator('.to-practice__why')).toHaveText("Why not Rumble? LYON's Top picks it in Game 2.15% of Top picks, 127 of 872")
  await expect(page.locator('body')).not.toContainText(/(Naak Nako|Impact) (picks|picked|plays)/)
})
