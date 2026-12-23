import { expect, type Page } from '@playwright/test'

/** Opens a part of Scout by its title, if it is closed, and gives what is inside. */
export async function unfold(page: Page, title: string | RegExp) {
  const fold = page.locator('.fold').filter({ has: page.getByRole('heading', { name: title, level: 2 }) })
  await expect(fold).toBeVisible()
  if (!(await fold.evaluate((element: HTMLDetailsElement) => element.open))) await fold.locator('> summary').click()
  const body = fold.locator('.fold__body')
  await expect(body).toBeVisible()
  return body
}

/** Opens everything that waits closed on the screen, also what was inside of something closed. */
export async function unfoldAll(page: Page) {
  const closed = page.locator('main details:not([open])')
  await expect(async () => {
    await closed.evaluateAll((all: HTMLDetailsElement[]) => all.forEach((one) => (one.open = true)))
    await expect(closed).toHaveCount(0, { timeout: 200 })
  }).toPass()
}
