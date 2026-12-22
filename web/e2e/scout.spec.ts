/**
 * Scout in a real browser, always on the invented teams: Summit has a full season and Harbor only a
 * few games.
 */
import { expect, test as base, type Page } from '@playwright/test'

const test = base.extend<{ scout: Page }>({
  scout: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (entry) => entry.type() === 'error' && errors.push(entry.text()))
    await page.route('**/data/*.json', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    )
    await page.goto('/')
    await expect(page.locator('[data-lane]').first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await provide(page)
    expect(errors).toEqual([])
  },
})

const open = async (page: Page) => {
  await page.getByRole('link', { name: 'Scout' }).click()
  await expect(page.getByRole('heading', { name: 'Which tendencies repeat most?' })).toBeVisible()
}
const picks = (page: Page) => page.locator('.turn--filled').allTextContents()

test('going to Scout and back keeps the series, the game and what was open', async ({ scout }) => {
  await scout.getByRole('button', { name: 'Load example series' }).click()
  await scout.getByRole('button', { name: 'Game 3', exact: true }).click()
  const before = await picks(scout)
  expect(before.length).toBeGreaterThan(0)

  await open(scout)
  await scout.goBack()
  await expect(scout.getByRole('button', { name: 'Game 3', exact: true })).toHaveAttribute('aria-current', 'step')
  expect(await picks(scout)).toEqual(before)
  await expect(scout.locator('.notice--example')).toContainText('Example series.')
})

test('nothing of Scout is asked for before it opens', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (request) => asked.push(new URL(request.url()).pathname))
  await page.goto('/')
  await expect(page.locator('[data-lane]').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  const scout = () => asked.filter((path) => /scout|Report/.test(path))
  expect(scout()).toEqual([])
  await open(page)
  expect(scout().length).toBeGreaterThan(0)
})

test('every number has as many games in its list', async ({ scout }) => {
  await open(scout)
  const numbers = scout.locator('.proof')
  const total = await numbers.count()
  // Three tendencies, three stages and three objectives.
  expect(total).toBe(9)
  for (let index = 0; index < total; index++) {
    const said = Number.parseInt(await numbers.nth(index).innerText())
    await numbers.nth(index).click()
    const list = scout.getByRole('dialog').getByRole('list').first()
    await expect(list.getByRole('listitem')).toHaveCount(said)
    await scout.keyboard.press('Escape')
    await expect(scout.getByRole('dialog')).toHaveCount(0)
  }
})

test('the evidence names the date, the opponent, the game and the result', async ({ scout }) => {
  await open(scout)
  await scout.locator('.lead .proof').click()
  const proof = scout.getByRole('dialog')
  await expect(proof.getByRole('heading', { name: 'Bans Nautilus' })).toBeVisible()
  await expect(proof.getByText(/games count\. In the other \d+, Nautilus was already gone/)).toBeVisible()
  await expect(proof.getByText(/^\d+ times, in \d+ series against \d opponents\. Against Harbor: \d+ of \d+ games\.$/)).toBeVisible()
  await expect(proof.getByRole('listitem').first()).toHaveText(/^\w{3} \d+, 2029(Harbor|Lantern|Orchard|Quarry)Game \d(Won|Lost)$/)
})

test('a ban opens the light of our player in Runway', async ({ scout }) => {
  await open(scout)
  await scout.locator('.lead').getByRole('button', { name: 'Open in Runway' }).click()
  const panel = scout.getByRole('complementary')
  await expect(panel.getByRole('heading', { name: 'Nautilus' })).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Play it with Junipry' })).toBeVisible()
})

test('a new opponent says what it took, and Undo brings back both', async ({ scout }) => {
  await scout.getByRole('button', { name: 'Load example series' }).click()
  const before = await picks(scout)
  await open(scout)
  await scout.getByLabel('Opponent').selectOption({ label: 'Harbor' })
  const notice = scout.locator('.notice--example')
  await expect(notice).toHaveText(/^Now Summit against Harbor: \d+ picks removed\. Undo brings them back\. Undo$/)
  await expect(notice).toBeInViewport({ ratio: 1 })

  await notice.getByRole('button', { name: 'Undo' }).click()
  await expect(scout.getByLabel('Opponent').locator('option:checked')).toHaveText('Summit')
  await expect(notice).toHaveCount(0)
  await scout.getByRole('link', { name: 'Runway' }).click()
  await expect(scout.locator('.turn--filled').first()).toBeVisible()
  expect(await picks(scout)).toEqual(before)
})

test('a team with few games gets an answer, never a tendency', async ({ scout }) => {
  await open(scout)
  await scout.getByLabel('Opponent').selectOption({ label: 'Harbor' })
  await expect(scout.getByText('Not enough games to call anything a habit.')).toBeVisible()
  await expect(scout.getByText('Only 2 games from Game 3 on: too few to compare.')).toBeVisible()
  await expect(scout.locator('.lead, .repeat, .weaker')).toHaveCount(0)
})

test('nothing is wider than the screen', async ({ scout }) => {
  await open(scout)
  const extra = () => scout.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  expect(await extra()).toBe(0)
  await scout.getByText('First and last pick of every role').click()
  expect(await extra()).toBe(0)
  await scout.locator('.stages .proof').last().click()
  const proof = scout.getByRole('dialog')
  expect(await proof.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)
})

test.describe('on a computer', () => {
  test.skip(({ isMobile }) => isMobile)

  for (const size of [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
    test(`both answers are there at ${size.width} x ${size.height} without scrolling`, async ({ scout }) => {
      await scout.setViewportSize(size)
      await open(scout)
      for (const question of ['Which tendencies repeat most?', 'How does their draft change in Games 3, 4 and 5?']) {
        const block = scout.getByRole('region', { name: question })
        await expect(block.getByRole('heading', { name: question })).toBeInViewport({ ratio: 1 })
        await expect(block.locator('.answer')).toBeInViewport({ ratio: 1 })
        await expect(block.locator('.sample')).toBeInViewport({ ratio: 1 })
        await expect(block.locator('.sample')).toContainText(/\d+ of (the )?\d+.*League/)
      }
    })
  }

  test('the light that was opened stays, even with the pointer resting on another one', async ({ scout }) => {
    const light = (await scout.getByRole('button', { name: /^Azir,/ }).first().boundingBox())!
    await open(scout)
    // The link stands where the light will be, so the click leaves the pointer on it.
    const link = scout.locator('.lead').getByRole('button', { name: 'Open in Runway' })
    await link.evaluate((element, { x, y }) => {
      element.style.cssText = `position: fixed; left: ${x}px; top: ${y}px; z-index: 9`
    }, light)
    await link.click({ position: { x: 20, y: 10 } })
    const title = scout.getByRole('complementary').getByRole('heading', { level: 2 })
    await expect(title).toHaveText('Nautilus')
    await scout.waitForTimeout(250) // longer than the delay of a hover
    await expect(title).toHaveText('Nautilus')
    // Moving it to a light works as always.
    await scout.getByRole('button', { name: /^Orianna,/ }).first().hover()
    await expect(title).toHaveText('Orianna')
  })

  test('the keyboard is enough, and terms explain themselves', async ({ scout }) => {
    await open(scout)
    const { keyboard } = scout
    const number = scout.locator('.lead .proof')
    await number.focus()
    await keyboard.press('Enter')
    await expect(scout.getByRole('dialog')).toBeVisible()
    await keyboard.press('Escape')
    await expect(number).toBeFocused()

    await keyboard.press('Tab')
    await expect(scout.getByRole('tooltip')).toContainText('Only games where the champion could still be banned')
    await keyboard.press('Escape')
    await expect(scout.getByRole('tooltip')).toHaveCount(0)
    // Far below: the page scrolls to the word, and the explanation stays with it.
    await scout.getByRole('button', { name: 'Void Grubs' }).focus()
    await expect(scout.getByRole('tooltip')).toBeInViewport({ ratio: 1 })
  })
})
