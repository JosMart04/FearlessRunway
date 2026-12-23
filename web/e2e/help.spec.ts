/** The help and what the data covers, at 1440 and 390 px, on the invented teams. */
import { expect, test as base, type Page } from '@playwright/test'

const test = base.extend<{ app: Page }>({
  app: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (entry) => entry.type() === 'error' && errors.push(entry.text()))
    await page.route('**/data/*.json', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    )
    await page.goto('/')
    await expect(page.locator('.lane').first()).toBeVisible()
    await provide(page)
    expect(errors).toEqual([])
  },
})

const help = (page: Page) => page.getByRole('dialog', { name: 'How it works' })

test('it waits for somebody to ask, in the bar of every screen and at its end', async ({ app }) => {
  await expect(help(app)).toHaveCount(0)
  // The addresses of before the new names still open.
  for (const screen of ['runway', 'scout', 'lineups', 'crew', 'replay', 'staff-sheet', 'flight-plan']) {
    await app.goto(`/#${screen}`)
    const button = app.getByRole('button', { name: 'Help', exact: true })
    await button.click()
    await expect(help(app)).toBeVisible()
    await app.keyboard.press('Escape')
    await expect(help(app)).toHaveCount(0)
    // The keyboard goes back to where it was.
    await expect(button).toBeFocused()
    await app.getByRole('button', { name: 'what it covers' }).click()
    await expect(help(app).getByRole('heading', { name: 'What the data covers' })).toBeVisible()
    await app.getByRole('button', { name: 'Close help' }).click()
    await expect(help(app)).toHaveCount(0)
  }
})

test('the panel of a champion opens it on the test that it is talking about, and gets the keyboard back', async ({ app }) => {
  await app.locator('[data-lane="us-mid"]').getByRole('button', { name: /^Orianna,/ }).click()
  const link = app.locator('.card__ahead').getByRole('button', { name: 'See the test' })
  await link.focus()
  await app.keyboard.press('Enter')
  const title = help(app).getByRole('heading', { name: 'What would be left in a game to come' })
  await expect(title).toBeFocused()
  await expect(title).toBeInViewport({ ratio: 1 })
  // What it was tested on, how far it was, and why the count of the panel says nothing of what comes.
  await expect(help(app)).toContainText('Tested on 48 series of the Example League 2029 with 100 days without games: off by 0.80')
  await expect(help(app).getByText('it did not tell which one goes first')).toBeInViewport()
  await app.keyboard.press('Escape')
  await expect(help(app)).toHaveCount(0)
  await expect(link).toBeFocused()
  // From the bar it opens at its start, as always.
  await app.getByRole('button', { name: 'Help', exact: true }).click()
  await expect(help(app).getByRole('heading', { name: 'How it works' })).toBeInViewport({ ratio: 1 })
})

test('it has three steps, the keys, and each league with its dates and what is not there', async ({ app }) => {
  await expect(app.getByText('Data to Dec 11, 2029:')).toBeVisible()
  await app.getByRole('button', { name: 'Help', exact: true }).click()
  await expect(help(app).locator('.help__steps li')).toHaveCount(3)
  await expect(help(app).getByRole('row', { name: /Example League 2029/ })).toContainText('Dec 11, 2029')
  await expect(help(app)).toContainText('Not in this data: the Rival League 2029 and the Example Cup after Aug 26, 2029.')
  await expect(help(app).getByText('Undo and redo')).toBeVisible()
  // The same that Lineups says, in one sentence.
  await expect(help(app)).toContainText('There is no account, no cookies and no analytics, and what you write stays in this browser, unless you send it to somebody in a file or a link.')
  expect(await app.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  // Nothing under it changes while it is open.
  await app.keyboard.press('3')
  await app.keyboard.press('Escape')
  await expect(app.locator('.games__game').first()).toHaveAttribute('aria-current', 'step')
})

test('the last day of each league is in view, also on a phone', async ({ app }) => {
  await app.getByRole('button', { name: 'Help', exact: true }).click()
  // The longest word that a real league has in its name.
  await help(app).locator('tbody th').first().evaluate((name) => (name.textContent = 'LTA Cross-Conference 2029'))
  await expect(help(app).getByRole('columnheader', { name: 'Last' })).toBeInViewport({ ratio: 1 })
  await expect(help(app).getByText('More columns to the right')).toHaveCount(0)
  // The month and the day in one line, and the year under them at most.
  const lines = await help(app).locator('tbody td:nth-child(n + 4)').evaluateAll((cells) =>
    cells.map((cell) => {
      const text = document.createRange()
      text.selectNodeContents(cell)
      return new Set([...text.getClientRects()].map(({ top }) => Math.round(top))).size
    }),
  )
  expect(Math.max(...lines)).toBeLessThanOrEqual(2)
})
