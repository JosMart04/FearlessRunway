/** A plan in a link, at 1440 and 390 px, always on the invented teams: who sends it and who opens it. */
import { readFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { expect, test as base, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { examplePlayers } from '../src/data/example-players.ts'
import { examplePlanner } from '../src/data/example.ts'
import { EXTREME, fullPlan, REALISTIC } from '../src/features/session/fixtures.ts'
import { LONG_LINK, MAX_CODE } from '../src/features/session/link.ts'
import { write } from '../src/features/session/saved.ts'
import { loadExample } from './example.ts'

const KEY = 'fearlessrunway-example'
const EMPTY = { cookies: [], origins: [] }
const HTML = { contentType: 'text/html', body: '<!doctype html>' }

/** Every address that any page asked for. The plan is in none of them. */
interface Visit {
  asked: string[]
  errors: string[]
}
async function watch(page: Page, { asked, errors }: Visit) {
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (entry) => entry.type() === 'error' && errors.push(entry.text()))
  page.on('request', (request) => asked.push(request.url(), JSON.stringify(request.headers()), request.postData() ?? ''))
  await page.route('**/data/*.json', (route) => route.fulfill(HTML))
}

const test = base.extend<{ visit: Visit; app: Page; staff: Page }>({
  visit: async ({ baseURL }, provide) => {
    const visit: Visit = { asked: [], errors: [] }
    await provide(visit)
    expect(visit.errors).toEqual([])
    expect(visit.asked).toContain(`${baseURL}/`)
    expect(visit.asked.filter((one) => /plan=/.test(one))).toEqual([])
  },
  /** The coach. */
  app: async ({ page, context, visit }, provide) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await watch(page, visit)
    await page.goto('/')
    await expect(page.locator('[data-lane]').first()).toBeVisible()
    await provide(page)
  },
  /** Somebody else, who has never opened the app. The same browser, with nothing in common. */
  staff: async ({ browser, visit }, provide) => {
    const context = await somebody(browser)
    const page = await context.newPage()
    await watch(page, visit)
    await provide(page)
    await context.close()
  },
})
const somebody = (browser: Browser): Promise<BrowserContext> => browser.newContext({ storageState: EMPTY })

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const saved = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY)
const question = (page: Page) => page.getByRole('dialog')
const notice = (page: Page) => page.locator('.notices')
const copied = (page: Page) => page.evaluate(() => navigator.clipboard.readText())
const linkOf = async (page: Page) => {
  await button(page, 'Copy link').click()
  await expect(page.locator('.copylink__said')).toContainText('Copied. It has the plan as it is now.')
  return copied(page)
}
/** As if this browser had that work from another day. */
const has = async (page: Page, text: string, address = '/') => {
  await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [KEY, text])
  await page.goto(address)
  await page.reload()
  await expect(notice(page)).toContainText('Your work from last time is back.')
}
/** Without a hash: the address of the app, and nothing else. */
const isClean = (page: Page) => expect.poll(() => page.url()).toMatch(/^http:\/\/localhost:\d+\/$/)

const large = write({ plan: fullPlan(examplePlanner, examplePlayers, REALISTIC, 3), game: 2 }, examplePlanner)
const larger = write({ plan: fullPlan(examplePlanner, examplePlayers, EXTREME, 3), game: 0 }, examplePlanner)
const { notes: _, ...others } = fullPlan(examplePlanner, examplePlayers, { ...REALISTIC, plans: 1, added: [0, 0], seats: 0 }, 8)
const mine = write({ plan: { ...others, notes: 'These are mine.' }, game: 1 }, examplePlanner)

test('what the coach copies in Lineups opens the same plan somewhere else, and nobody is welcomed first', async ({ app, staff }) => {
  await has(app, large, '/#lineups')
  await expect(app.locator('.kept')).toContainText('The link carries the whole plan, staff notes included. Anyone who has it can read it.')
  const link = await linkOf(app)
  expect(link).toMatch(/^http:\/\/localhost:\d+\/#plan=1\.[\w-]+$/)

  await staff.goto(link)
  await expect(notice(staff)).toContainText('The shared plan is open. It is a copy: what you change here stays here.')
  await expect(staff.getByRole('dialog')).toHaveCount(0)
  // Nothing was there before, so there is nothing to bring back.
  await expect(notice(staff).getByRole('button', { name: 'Undo' })).toHaveCount(0)
  await expect(staff.locator('.games__game').nth(2)).toHaveAttribute('aria-current', 'step')
  expect(await saved(staff)).toBe(large)
  await isClean(staff)

  // Reloading does not bring the plan of the link back over newer changes.
  await button(staff, 'Reset series').click()
  const changed = await saved(staff)
  expect(changed).not.toBe(large)
  await staff.reload()
  await expect(notice(staff)).toContainText('Your work from last time is back.')
  expect(await saved(staff)).toBe(changed)
})

test('the staff sheet has the same link, until the plan changes', async ({ app, staff }) => {
  await app.goto('/#staff-sheet')
  await expect(app.locator('.sheet')).toBeVisible()
  await expect(button(app, 'Copy link')).toBeDisabled()
  await expect(app.locator('.copylink__about')).toHaveText('There is nothing of yours to send in a link yet.')
  await app.getByLabel('Staff notes').fill('Ban Ahri. ["Ahri",null] <img src=x onerror=alert(1)>')
  await expect(app.locator('.copylink__about')).toContainText('Anyone who has it can read it.')
  const link = await linkOf(app)
  await app.getByLabel('Staff notes').press('End')
  await app.getByLabel('Staff notes').pressSequentially('!')
  await expect(app.locator('.copylink__said')).toBeEmpty()

  await staff.goto(link)
  await expect(notice(staff)).toContainText('The shared plan is open.')
  await staff.getByRole('link', { name: 'Staff sheet' }).click()
  await expect(staff.getByLabel('Staff notes')).toHaveValue('Ban Ahri. ["Ahri",null] <img src=x onerror=alert(1)>')
  await expect(staff.locator('.sheet img')).toHaveCount(0)
})

test('work that is already there stays until somebody says so, and can go to a file first', async ({ app }) => {
  await has(app, large, '/#lineups')
  const link = await linkOf(app)
  await has(app, mine)

  for (const keep of ['Escape', 'Enter', 'click'] as const) {
    await app.goto('about:blank')
    await app.goto(link)
    await expect(question(app)).toContainText('Open the shared plan?')
    await expect(question(app)).toContainText('It has notes on 5 players, 2 lineup changes, the series, with 50 picks and 50 bans, a second plan of it, and staff notes.')
    await expect(question(app)).toContainText('It replaces what you have now: the series, with 50 picks and 50 bans and your staff notes.')
    await expect(question(app)).toContainText('Undo brings it back only while this page stays open.')
    // Enter alone takes nothing away.
    await expect(button(app, 'Keep mine')).toBeFocused()
    expect(app.url()).toBe(link)
    if (keep === 'click') await button(app, 'Keep mine').click()
    else await app.keyboard.press(keep)
    await expect(question(app)).toHaveCount(0)
    await isClean(app)
    expect(await saved(app)).toBe(mine)
    await expect(notice(app)).toContainText('Your work from last time is back.')
  }

  await app.goto('about:blank')
  await app.goto(link)
  const download = app.waitForEvent('download')
  await button(app, 'Save mine to a file first').click()
  const file = await download
  expect(readFileSync(await file.path(), 'utf-8')).toBe(mine)
  await expect(question(app)).toContainText(`Look for ${file.suggestedFilename()} in your downloads.`)
  await button(app, 'Open the shared plan').click()
  await expect(question(app)).toHaveCount(0)
  await isClean(app)
  await expect.poll(() => saved(app)).toBe(large)
  await expect(notice(app)).toContainText('brings back what you had.')
  await notice(app).getByRole('button', { name: 'Undo' }).click()
  // Everything of it. Only the game on the screen is still the one that was open, as with a file.
  await expect.poll(async () => (await saved(app))?.replace(/"open":\d/, '"open":1')).toBe(mine)
})

test('who reloads with the question open still has the link, and the same plan is not asked twice', async ({ app }) => {
  await has(app, large, '/#lineups')
  const link = await linkOf(app)
  await app.goto('about:blank')
  await app.goto(link)
  await expect(notice(app)).toContainText('Your work from last time is back.')
  await expect(question(app)).toHaveCount(0)
  await isClean(app)

  await has(app, mine)
  await app.goto('about:blank')
  await app.goto(link)
  await expect(question(app)).toBeVisible()
  await app.reload()
  await expect(question(app)).toContainText('Open the shared plan?')
  expect(await saved(app)).toBe(mine)
})

test('something saved that cannot be read is not lost without asking either', async ({ app }) => {
  await has(app, large, '/#lineups')
  const link = await linkOf(app)
  const strange = mine.replace('"version":2', '"version":9')
  await app.evaluate(([key, value]) => localStorage.setItem(key!, value!), [KEY, strange])
  await app.goto('about:blank')
  await app.goto(link)
  await expect(question(app)).toContainText('It replaces something saved in this browser that this app could not read.')
  const download = app.waitForEvent('download')
  await button(app, 'Save mine to a file first').click()
  expect(readFileSync(await (await download).path(), 'utf-8')).toBe(strange)
  expect(await saved(app)).toBe(strange)
  await button(app, 'Open the shared plan').click()
  await expect.poll(() => saved(app)).toBe(large)
  // What was said of the other one is not true any more.
  await expect(notice(app)).not.toContainText('Saved by another version')
})

test('a link pasted in a tab that has the app open works the same', async ({ app, staff }) => {
  await has(app, large, '/#lineups')
  const link = await linkOf(app)
  const paste = (page: Page, address: string) => page.evaluate((one) => void (location.href = one), address)

  // Over the welcome, which nobody closed: it does not count as seen.
  await staff.goto('/')
  await expect(staff.getByRole('dialog', { name: 'See how many games' })).toBeVisible()
  await paste(staff, link)
  await expect(notice(staff)).toContainText('The shared plan is open.')
  await expect(staff.getByRole('dialog')).toHaveCount(0)
  expect(await staff.evaluate(() => Object.keys(localStorage))).toEqual([KEY])
  await isClean(staff)

  // From another screen, with changes of now.
  await staff.getByRole('link', { name: 'Staff sheet' }).click()
  await staff.getByLabel('Staff notes').fill('Changed here.')
  await paste(staff, link)
  await expect(question(staff)).toContainText('It replaces what you have now')
  await button(staff, 'Keep mine').click()
  expect(await saved(staff)).toContain('Changed here.')
  await isClean(staff)
  await staff.goBack()
  await expect(staff.getByLabel('Staff notes')).toHaveValue('Changed here.')
})

test('a link that is not right says so, and the app opens as always', async ({ app }) => {
  await has(app, large, '/#lineups')
  const link = await linkOf(app)
  await has(app, mine)
  const strange = { ...JSON.parse(mine), series: { ...JSON.parse(mine).series, games: [] } }
  const bad: [string, string][] = [
    [link.slice(0, -300), 'The link is cut or damaged. Ask for it again, or for a file of the plan.'],
    [`${link}.`, 'The link is cut or damaged.'],
    [link.replace(/plan=.*/, 'plan='), 'The link is cut or damaged.'],
    [link.replace(/plan=.*/, `plan=1.${deflateSync('{"app":"Other"}').toString('base64url')}`), 'The link is cut or damaged.'],
    [link.replace(/plan=.*/, `plan=1.${deflateSync(JSON.stringify(strange)).toString('base64url')}`), 'Its series has a champion, a turn or a game that this app does not know.'],
    [`${link}${'A'.repeat(MAX_CODE)}`, 'The link is longer than any that this app makes. Ask for a file of the plan instead.'],
    [link.replace('plan=1.', 'plan=2.'), 'The link is from another version of the app. Ask for a new one.'],
  ]
  for (const [address, reason] of bad) {
    await app.goto('about:blank')
    await app.goto(address)
    await expect(notice(app), reason).toContainText(`The shared plan was not opened. ${reason}`)
    await expect(app.locator('[data-lane]').first()).toBeVisible()
    await expect(question(app)).toHaveCount(0)
    await isClean(app)
    expect(await saved(app)).toBe(mine)
  }
  await notice(app).getByRole('button', { name: 'Close' }).first().click()
  await expect(notice(app)).not.toContainText('was not opened')
})

test('without the players nothing is opened unchecked, and the link can be tried again', async ({ app, staff, visit }) => {
  await has(app, large, '/#lineups')
  const link = await linkOf(app)
  let isDown = true
  await staff.route('**/data/planner.json', (route) => route.fulfill({ json: examplePlanner }))
  await staff.route('**/data/players.json', (route) => (isDown ? route.abort() : route.fulfill({ json: examplePlayers })))
  await staff.goto(link)
  await expect(notice(staff)).toContainText('The players did not load, so its lineups cannot be checked. The link is fine.')
  expect(staff.url()).toBe(link)
  isDown = false
  await notice(staff).getByRole('button', { name: 'Try again' }).click()
  await expect(notice(staff)).toContainText('The shared plan is open.')
  await isClean(staff)
  // The failure is the one of this test.
  expect(visit.errors.length).toBeGreaterThan(0)
  visit.errors.length = 0
})

test('a long link is copied all the same, with what to do if a chat cuts it', async ({ app }) => {
  await has(app, larger, '/#lineups')
  const link = await linkOf(app)
  expect(link.length).toBeGreaterThan(LONG_LINK)
  await expect(app.locator('.copylink__said')).toContainText(
    `It has ${link.length.toLocaleString('en-US')} characters, and some chats cut links this long. If it does not open: Save a file and send it instead.`,
  )
  await has(app, mine, '/#lineups')
  expect((await linkOf(app)).length).toBeLessThan(LONG_LINK)
  await expect(app.locator('.copylink__said')).not.toContainText('characters')
})

test.describe('a browser that cannot do it all', () => {
  const byHand = async (page: Page) => {
    await button(page, 'Copy link').click()
    await expect(page.locator('.copylink__said')).toContainText('The browser did not let the app copy. The link is selected below')
    const field = page.getByLabel('The link with the plan')
    await expect(field).toBeFocused()
    const [value, selected] = await field.evaluate((one: HTMLTextAreaElement) => [
      one.value,
      one.value.slice(one.selectionStart, one.selectionEnd),
    ])
    expect(selected).toBe(value)
    return value!
  }

  test('without permission to copy, or without ClipboardItem, shows the link to copy it by hand', async ({ app, staff }) => {
    await has(app, large, '/#lineups')
    await app.evaluate(() => {
      navigator.clipboard.write = () => Promise.reject(new DOMException('No', 'NotAllowedError'))
    })
    const link = await byHand(app)
    await app.addInitScript(() => Reflect.deleteProperty(window, 'ClipboardItem'))
    await app.goto('/#staff-sheet')
    await app.reload()
    expect(await app.evaluate(() => 'ClipboardItem' in window)).toBe(false)
    expect(await byHand(app)).toBe(link)

    await staff.goto(link)
    await expect(notice(staff)).toContainText('The shared plan is open.')
    expect(await saved(staff)).toBe(large)
  })

  test('without CompressionStream offers the file, and does not fail when it gets a link', async ({ app, staff }) => {
    await has(app, large, '/#lineups')
    const link = await linkOf(app)
    const remove = () => {
      Reflect.deleteProperty(window, 'CompressionStream')
      Reflect.deleteProperty(window, 'DecompressionStream')
    }
    await app.addInitScript(remove)
    await app.reload()
    expect(await app.evaluate(() => 'CompressionStream' in window)).toBe(false)
    await button(app, 'Copy link').click()
    await expect(app.locator('.copylink__said')).toHaveText('This browser cannot make the link. Save a file and send it instead.')
    const download = app.waitForEvent('download')
    await button(app, 'Save a file').click()
    expect(readFileSync(await (await download).path(), 'utf-8')).toBe(large)
    await app.goto('/#staff-sheet')
    await button(app, 'Copy link').click()
    await expect(app.locator('.copylink__said')).toHaveText('This browser cannot make the link. Save a file in Lineups and send it instead.')

    await staff.addInitScript(remove)
    await staff.goto(link)
    await expect(notice(staff)).toContainText('This browser is too old to open links with a plan. Ask for a file of it instead.')
    await expect(staff.locator('[data-lane]').first()).toBeVisible()
    expect(await staff.evaluate(() => Object.keys(localStorage))).toEqual([])
  })
})

test('nothing is wider than the page', async ({ app }) => {
  const wide = () => app.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await app.addInitScript(() => Reflect.deleteProperty(window, 'ClipboardItem'))
  let link = ''
  for (const address of ['/#lineups', '/#staff-sheet']) {
    await has(app, larger, address)
    await button(app, 'Copy link').click()
    await expect(app.getByLabel('The link with the plan')).toBeVisible()
    link = await app.getByLabel('The link with the plan').inputValue()
    expect(await wide(), address).toBe(0)
  }
  await has(app, mine)
  await app.goto('about:blank')
  await app.goto(link)
  await expect(question(app)).toBeVisible()
  expect(await wide()).toBe(0)
  const inside = await question(app).evaluate((one) => one.scrollWidth - one.clientWidth)
  expect(inside).toBe(0)
  for (const name of ['Keep mine', 'Open the shared plan', 'Save mine to a file first']) {
    await expect(button(app, name)).toBeInViewport({ ratio: 1 })
  }
})

test('on paper there is no button, no warning and no link, and the sheet is still one page', async ({ app, isMobile }) => {
  test.skip(isMobile)
  await app.addInitScript(() => Reflect.deleteProperty(window, 'ClipboardItem'))
  await loadExample(app)
  await app.goto('/#staff-sheet')
  await app.reload()
  await expect(app.locator('.sheet__repeats li').first()).toBeVisible()
  await app.getByLabel('Staff notes').fill('Ban Vi first.\nKeep Azir for Game 3.')
  // With the link in sight: the most room that it can take.
  await button(app, 'Copy link').click()
  const field = app.getByLabel('The link with the plan')
  await expect(field).toBeVisible()
  const margin = { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' }
  for (const format of ['A4', 'Letter']) {
    const pdf = (await app.pdf({ format, margin })).toString('latin1')
    expect(pdf.match(/\/Type\s*\/Page[^s]/g), format).toHaveLength(1)
  }
  await app.emulateMedia({ media: 'print' })
  await expect(app.locator('.sheet')).toBeVisible()
  const copy = app.getByRole('button', { name: 'Copy link', includeHidden: true })
  for (const one of [copy, app.locator('.copylink__about'), app.locator('.copylink__said'), field]) {
    await expect(one).toBeAttached()
    await expect(one).toBeHidden()
  }
})
