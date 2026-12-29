/** What the opponent does with a champion of ours, said before picking it. Always on invented teams. */
import { expect, test as base, type Page } from '@playwright/test'
import { examplePlanner } from '../src/data/example.ts'

const HTML = { contentType: 'text/html', body: '<!doctype html>' }
const test = base.extend<{ app: Page }>({
  app: async ({ page }, provide) => {
    await page.route('**/data/*.json', (route) => route.fulfill(HTML))
    await provide(page)
  },
})
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const light = (page: Page, lane: string, champion: string) =>
  page.locator(`[data-lane="${lane}"]`).getByRole('button', { name: new RegExp(`^${champion},`) })
const open = async (page: Page) => {
  await page.goto('/')
  await expect(page.locator('.lane').first()).toBeVisible()
}
const card = (page: Page) => page.locator('.card')

test('it is said before the pick, then in its turn, and on the sheet', async ({ app }) => {
  await open(app)
  await light(app, 'us-mid', 'Orianna').click()
  const said = 'Summit banned it in 10 of the 30 games of the Example League 2029 where it could (33%). League: 13% of 160.'
  await expect(card(app).getByRole('note')).toContainText(said)
  // Over the buttons: whoever is about to press one has read it.
  const [note, main] = await Promise.all([
    card(app).getByRole('note').boundingBox(),
    app.locator('.card .button--main').boundingBox(),
  ])
  expect(note!.y).toBeLessThan(main!.y)
  await app.keyboard.press('Escape')
  await button(app, 'Skip bans').click()
  await light(app, 'us-mid', 'Orianna').click()
  await button(app, 'Play it with Ternby').click()
  await app.keyboard.press('Escape')
  const turn = app.locator('.draft__team--us .turn', { hasText: 'Orianna' })
  await expect(turn.locator('.ban-mark')).toBeVisible()
  await expect(turn.locator('.turn__main')).toHaveAccessibleName(
    /Orianna, Mid\. Summit bans it more than the league, 10 of 30 against 13% of 160$/,
  )
  // The mark, the name and the role, all of them inside the turn. On a phone it is 68 px wide.
  const out = await turn.locator('.turn__main').evaluate((main) => {
    const box = main.getBoundingClientRect()
    return [...main.children].filter((one) => {
      const { left, right, bottom } = one.getBoundingClientRect()
      return left < box.left || right > box.right || bottom > box.bottom
    }).length
  })
  expect(out).toBe(0)
  // Once it is played it is gone: from the next game on there is no pick to warn of.
  await app.locator('.games__game').nth(1).click()
  await light(app, 'us-mid', 'Orianna').click()
  await expect(card(app)).toContainText('Played in Game 1.')
  await expect(card(app).getByRole('note')).toHaveCount(0)
  await app.goto('/#staff-sheet')
  await expect(app.locator('.sheet')).toContainText('Our planned picks that Summit tended to ban: Orianna (Ternby, Game 1) 0 of 15, then 10 of 15. League 13% of 80')
})

test('what can be done with a champion already picked goes before its history, in view in a low window', async ({ app, isMobile }) => {
  if (!isMobile) await app.setViewportSize({ width: 1024, height: 650 })
  await open(app)
  /** The button is whole on the screen without moving the panel, and over everything that only informs. */
  const check = async (name: string) => {
    const place = await card(app).getByRole('button', { name, exact: true }).evaluate((one) => {
      const { left, right, top, bottom } = one.getBoundingClientRect()
      const parts = [...document.querySelectorAll('.card h3')].map((part) => part.getBoundingClientRect().top)
      return {
        moved: one.closest('.panel--open')!.scrollTop,
        isSeen: [[left + 4, top + 4], [right - 4, bottom - 4]].every(([x, y]) => one.contains(document.elementFromPoint(x!, y!))),
        parts: parts.length,
        partsBefore: parts.filter((part) => part < bottom).length,
      }
    })
    expect(place, name).toEqual({ moved: 0, isSeen: true, parts: 2, partsBefore: 0 })
  }
  await app.locator('.games__game').nth(1).click()
  await button(app, 'Skip bans').click()
  await light(app, 'us-mid', 'Orianna').click()
  await button(app, 'Play it with Ternby').click()
  await app.keyboard.press('Escape')
  await light(app, 'us-mid', 'Orianna').click()
  // The longest panel it can have: with what the opponent does with it.
  await expect(card(app).getByRole('note')).toContainText('Summit banned it')
  await expect(card(app).getByRole('heading', { level: 3 })).toHaveText(['How often it was picked', 'Who is comfortable on it'])
  await check('Remove it from Game 2')
  await app.keyboard.press('Escape')
  // From the next game, and then in the same one when an earlier game takes it: both ways out.
  await app.locator('.games__game').nth(2).click()
  await light(app, 'us-mid', 'Orianna').click()
  await check('Go to its pick in Game 2')
  await app.keyboard.press('Escape')
  await app.locator('.games__game').nth(0).click()
  await button(app, 'Skip bans').click()
  await light(app, 'us-mid', 'Orianna').click()
  await button(app, 'Play it with Ternby').click()
  await app.keyboard.press('Escape')
  await app.locator('.games__game').nth(1).click()
  await light(app, 'us-mid', 'Orianna').click()
  await check('Go to its pick in Game 1')
  await check('Remove it from Game 2')
})

test('it is of our champions only, and nothing else has the mark', async ({ app }) => {
  await open(app)
  await light(app, 'us-mid', 'Ahri').click()
  await expect(card(app)).toBeVisible()
  await expect(card(app).getByRole('note')).toHaveCount(0)
  await light(app, 'them-mid', 'Orianna').click()
  await expect(card(app).locator('#card-title')).toHaveText('Orianna')
  await expect(card(app).getByRole('note')).toHaveCount(0)
  await expect(app.locator('.ban-mark')).toHaveCount(0)
})

test('when the report does not come, it says that nobody could check, and tries again', async ({ app }) => {
  await app.route('**/data/planner.json', (route) => route.fulfill({ json: examplePlanner }))
  let asked = 0
  await app.route('**/data/scout.json', (route) => {
    asked++
    return route.fulfill({ status: 503, body: '' })
  })
  await open(app)
  await light(app, 'us-mid', 'Ahri').click()
  const note = card(app).getByRole('note')
  await expect(note).toContainText('The bans of Summit could not be checked.')
  expect(asked).toBe(1)
  await note.getByRole('button', { name: 'Try again' }).click()
  await expect.poll(() => asked).toBe(2)
  await expect(note).toContainText('The bans of Summit could not be checked.')
  // The same for one that they do ban: nothing on the screen says that they do not.
  await app.keyboard.press('Escape')
  await button(app, 'Skip bans').click()
  await light(app, 'us-mid', 'Orianna').click()
  await expect(note).toContainText('could not be checked')
  await button(app, 'Play it with Ternby').click()
  await app.goto('/#staff-sheet')
  await expect(app.locator('.sheet')).toContainText('Our planned picks that Summit tended to ban: The bans of Summit could not be checked.')
})

test('a practice copy of another day says nothing of the bans of today', async ({ app }) => {
  await app.goto('/#replay')
  await button(app, 'Try a different pick').click()
  await expect(app.locator('.practice')).toBeVisible()
  await light(app, 'us-mid', 'Orianna').click()
  await app.waitForTimeout(600)
  await expect(card(app)).toBeVisible()
  await expect(card(app).getByRole('note')).toHaveCount(0)
})
