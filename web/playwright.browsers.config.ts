/**
 * The same tests in Firefox and in WebKit: `npx playwright test -c playwright.browsers.config.ts --project=firefox-desktop`.
 * One browser at a time. No test is changed here: this only gives them what these two lack in Playwright.
 *
 * - Firefox cannot pretend to be a phone. It gets the size and the touch, and not the rest: the tests of a phone still
 *   know that they are for one.
 * - Neither of them has permissions for the clipboard.
 * - WebKit reads the clipboard of the computer, which belongs to whoever is using it. Here each page has its own.
 * - Only Chromium can make a PDF: those tests fail here, and say nothing of the app.
 */
import { defineConfig, firefox, webkit, type Browser, type BrowserContext } from '@playwright/test'
import base from './playwright.config.ts'

const clipboardOfThePage = () => {
  if (!navigator.clipboard) return
  let kept = ''
  Object.assign(navigator.clipboard, {
    writeText: async (text: string) => void (kept = text),
    write: async ([item]: ClipboardItem[]) => void (kept = await (await item!.getType('text/plain')).text()),
    readText: async () => kept,
  })
}

async function adapt(context: BrowserContext, isWebKit: boolean) {
  const grant = context.grantPermissions.bind(context)
  context.grantPermissions = (all, options) => {
    const known = all.filter((one) => !one.startsWith('clipboard'))
    return known.length > 0 ? grant(known, options) : Promise.resolve()
  }
  if (isWebKit) await context.addInitScript(clipboardOfThePage)
  return context
}

// Playwright reads this file in every process that runs tests, before it opens the browser.
for (const type of [firefox, webkit]) {
  const isWebKit = type === webkit
  const launch = type.launch.bind(type)
  type.launch = async (options) => {
    const browser: Browser = await launch(options)
    const newContext = browser.newContext.bind(browser)
    browser.newContext = async (given = {}) => {
      if (isWebKit) return adapt(await newContext(given), isWebKit)
      const { isMobile: _, ...others } = given
      return adapt(await newContext(others), isWebKit)
    }
    return browser
  }
}

const prefs = { 'dom.events.testing.asyncClipboard': true }
export default defineConfig({
  ...base,
  outputDir: 'node_modules/.tmp/playwright-browsers',
  use: { ...base.use, screenshot: 'only-on-failure' },
  // Vite listens in ::1 alone. Firefox looks for it in 127.0.0.1 first, and loses two seconds in each page.
  webServer: [base.webServer!].flat().map((server) => ({ ...server, command: `${server.command} --host 127.0.0.1` })),
  projects: (['firefox', 'webkit'] as const).flatMap((browserName) =>
    base.projects!.map((project) => ({
      ...project,
      name: `${browserName}-${project.name!.replaceAll(' ', '-')}`,
      use: { ...project.use, browserName, ...(browserName === 'firefox' && { launchOptions: { firefoxUserPrefs: prefs } }) },
    })),
  ),
})
