/** The fonts can be late, and then nothing moves: whoever was about to press something finds it there. */
import { expect, test, type Page } from '@playwright/test'

const HTML = { contentType: 'text/html', body: '<!doctype html>' }

/** Where each part starts, in pixels. */
const places = (page: Page, parts: string[]) =>
  page.evaluate(
    (all) => all.map((part) => `${part} ${Math.round(document.querySelector(part)!.getBoundingClientRect().top)}`),
    parts,
  )

for (const [address, ready, parts] of [
  ['/', '[data-lane] button', ['.bar', '.headline', '[data-lane]', '.draft', '.credits']],
  // Its first screen. The reserve has the width of our font in all of its words together, and not in each one: far
  // under it, the title of a closed part can still take one line more.
  ['/#scout', '.brief__players ol', ['.report__questions', '.brief__picks', '.brief__pair', '.fold']],
] as const) {
  test(`nothing moves in ${address} when the fonts come after the lights`, async ({ page, isMobile }) => {
    const sizes = isMobile ? [[390, 844]] : [[1440, 900], [1920, 1080], [1280, 720]]
    await page.route('**/data/*.json', (route) => route.fulfill(HTML))
    let arrive = () => {}
    let waits = Promise.resolve()
    await page.route('**/*.woff2', async (route) => {
      await waits
      await route.continue()
    })
    for (const [width, height] of sizes) {
      waits = new Promise((done) => (arrive = done))
      await page.setViewportSize({ width: width!, height: height! })
      // Another address first: with only another ending, the page would not load again.
      await page.goto('about:blank')
      await page.goto(address, { waitUntil: 'commit' })
      await expect(page.locator(ready).first()).toBeVisible()
      await page.waitForTimeout(150) // the reserve font takes 100 ms to be used
      const late = () => page.evaluate(() => [...document.fonts].filter(({ status }) => status === 'loading').length)
      expect(await late(), `${width}: the fonts are still on their way`).toBeGreaterThan(0)
      const before = await places(page, [...parts])
      arrive()
      await expect.poll(late).toBe(0)
      expect(await places(page, [...parts]), `${width}`).toEqual(before)
    }
  })
}
