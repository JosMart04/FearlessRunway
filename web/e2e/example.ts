/** Loading the example, for every test that needs a filled series. It waits for it, and says where it lands. */
import { expect, type Page } from '@playwright/test'
import { exampleEvidence, examplePlanner } from '../src/data/example.ts'
import { examplePlayers, exampleRest } from '../src/data/example-players.ts'
import { exampleReplays } from '../src/data/example-replay.ts'
import { exampleScout } from '../src/data/example-scout.ts'

const HTML = { contentType: 'text/html', body: '<!doctype html>' }

/** The files of the invented teams, as the published app has them, for a test that changes one. */
export const FILES: Record<string, unknown> = {
  'planner.json': examplePlanner,
  'evidence.json': exampleEvidence,
  'players.json': examplePlayers,
  'players-evidence.json': {},
  'rest-evidence.json': exampleRest,
  'replay.json': exampleReplays,
  'scout.json': exampleScout,
}

/** Serves some files, and says that the others are not there, like Vite does. */
export async function serve(page: Page, files = FILES) {
  await page.route('**/data/*.json', (route) => {
    const file = files[new URL(route.request().url()).pathname.split('/').pop()!]
    return file === undefined ? route.fulfill(HTML) : route.fulfill({ json: file })
  })
}

/** The button of the bar, whatever it loads. What it says is for the test that asks about it. */
export const exampleButton = (page: Page) =>
  page.locator('.bar__tools').getByRole('button', { name: /^Load (example series$|series: )/ })

/** Presses it and waits for the series: the notice, and a turn that is filled. */
export async function loadExample(page: Page, press: (page: Page) => Promise<void> = (one) => exampleButton(one).click()) {
  await press(page)
  await expect(page.locator('.notice--example strong').filter({ hasText: /^Example series\.$| still fit\.$/ })).toBeVisible()
  await expect(page.locator('.turn--filled').first()).toBeAttached()
}

const panel = (page: Page) => page.locator('.panel--open')

/** The example opens the game of the headline, and beside the runways the panel of its player. */
export async function closePanel(page: Page) {
  await page.keyboard.press('Escape')
  await expect(panel(page)).toHaveCount(0)
}

export async function atGame1(page: Page) {
  await closePanel(page)
  const first = page.locator('.games__game').first()
  await first.click()
  await expect(first).toHaveAttribute('aria-current', 'step')
}

/** Unfolds what to practice in the panel that is open, of a player with champions that the staff is asked about. */
export async function openPractice(page: Page) {
  await expect(page.locator('.to-practice')).toBeAttached()
  await expect(page.getByText(/^Reading the games of/)).toHaveCount(0)
  const folded = page.locator('.practice-fold:not([open]) > summary')
  if ((await folded.count()) > 0) await folded.click()
  await expect(page.locator('.to-practice')).toBeVisible()
}

/** Opens the panel of a player, if it is not the one that is open: a second press would close it. */
export async function openPlayer(page: Page, lane: string) {
  const name = page.locator(`[data-lane="${lane}"] .lane__threshold`)
  if ((await name.getAttribute('aria-pressed')) !== 'true') await name.click()
  await expect(name).toHaveAttribute('aria-pressed', 'true')
}
