/**
 * Runway at every size of screen that somebody may use, with pools as long as the real ones. The teams are
 * invented. One page changes its size, so there is never more than one browser.
 */
import { expect, test, type Page } from '@playwright/test'
import { examplePlanner, idOf } from '../src/data/example.ts'
import type { Planner } from '../src/data/planner.ts'
import { completeCopy, isLongMessage, refusalCopy, removedCopy } from '../src/features/runway/copy.ts'
import { markedCopy } from '../src/features/runway/practice-copy.ts'
import { CANCELLED_COPY, LOADING_COPY } from '../src/features/runway/real-copy.ts'
import { drawnCopy } from '../src/features/ghost/copy.ts'
import { exampleReplays } from '../src/data/example-replay.ts'
import { atGame1, exampleButton, loadExample, serve } from './example.ts'

const SIZES = [
  { width: 1024, height: 768 },
  { width: 1240, height: 800 },
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1536, height: 730 },
  { width: 1920, height: 1080 },
]

/** Names as long as the longest ones that the real pools put side by side. */
const LONG: Record<string, string[]> = {
  jungle: [
    'Vi', 'Poppy', 'Skarner', 'Naafiri', 'Xin Zhao', 'Wukong', 'Nocturne', 'Jarvan IV', 'Trundle', 'Sejuani',
    'Lee Sin', 'Ambessa', 'Malphite', 'Pantheon', 'Nidalee',
  ],
  bot: ['Jinx', 'Varus', 'Jhin', 'Lucian', 'Sivir', 'Yunara', 'Senna', 'Ezreal', 'Miss Fortune', 'Caitlyn', 'Corki', 'Ashe'],
}

const { lookAhead } = examplePlanner

const planner: Planner = {
  ...examplePlanner,
  // The season of the test has a short name, like the real one.
  lookAhead: { ...lookAhead!, measured: { ...lookAhead!.measured!, season: 'Demo 2029', series: 71 } },
  champions: [
    ...examplePlanner.champions,
    ...Object.values(LONG)
      .flat()
      .filter((name) => !examplePlanner.champions.some((champion) => champion.name === name))
      .map((name) => ({ id: idOf(name), name })),
  ].filter(({ id }, index, all) => all.findIndex((one) => one.id === id) === index),
  // The box of a team is as wide as the longest name in it, and the longest real ones have 17 and 12 letters.
  teams: [
    ...examplePlanner.teams,
    { ...examplePlanner.teams[0]!, name: 'Shipwright Rebels' },
    { ...examplePlanner.teams[1]!, name: 'Canal Gaming' },
  ].map((team) => ({
    ...team,
    starters: team.starters.map((starter) => {
      const pool = LONG[starter.role]
      if (!pool) return starter
      return {
        ...starter,
        recordedGames: 90,
        windowGames: 60,
        lights: pool.map((name) => ({
          championId: idOf(name),
          games: 3,
          wins: [2, 3] as [number, number],
          lastPlayed: '2029-12-01',
        })),
      }
    }),
  })),
}

/** The first two teams have no real series, like most. The one with 17 letters does: what Harbor did in the last one. */
const replays = {
  ...exampleReplays,
  series: exampleReplays.series.map((one, index) => (index === 2 ? { ...one, lineups: [null, 2] } : one)),
}

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(isMobile)
  await serve(page, { 'planner.json': planner, 'replay.json': replays })
  await page.goto('/')
  await expect(page.locator('.lane').first()).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
})

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const resize = async (page: Page, size: { width: number; height: number }) => {
  await page.setViewportSize(size)
  await page.evaluate(() => {
    window.scrollTo(0, 0)
    return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  })
}

/** What is wrong with the lights: names over each other, too small for a finger, or under the draft. */
const problems = (page: Page) =>
  page.evaluate(() => {
    const dock = document.querySelector('.draft')!.getBoundingClientRect()
    const found: string[] = []
    for (const lane of document.querySelectorAll<HTMLElement>('.lane')) {
      const lights = [...lane.querySelectorAll('.light')].map((light) => {
        const name = light.querySelector('.light__name')!
        const range = document.createRange()
        range.selectNodeContents(name)
        const [text, box] = [range.getBoundingClientRect(), name.getBoundingClientRect()]
        const mark = light.querySelector('.mark')!.getBoundingClientRect()
        const button = light.querySelector('button')!.getBoundingClientRect()
        const said = `${lane.dataset.lane} ${name.textContent}`
        if (button.height < 23.9) found.push(`${said} is ${button.height} px high`)
        if (button.bottom > dock.top + 1) found.push(`${said} is under the draft`)
        return {
          said,
          left: Math.min(Math.max(text.left, box.left), mark.left),
          right: Math.max(Math.min(text.right, box.right), mark.right),
          middle: (button.top + button.bottom) / 2,
        }
      })
      for (const [index, one] of lights.entries()) {
        for (const other of lights.slice(index + 1)) {
          if (Math.abs(one.middle - other.middle) > 10) continue
          if (Math.max(one.left, other.left) - Math.min(one.right, other.right) < 1) {
            found.push(`${one.said} is over ${other.said}`)
          }
        }
      }
    }
    if (document.documentElement.scrollWidth > innerWidth) found.push('the page is wider than the screen')
    return found
  })

test('no name is over another, no light is small, and the whole draft is in view', async ({ page }) => {
  for (const size of SIZES) {
    await resize(page, size)
    const found = await problems(page)
    // A tablet needs a short scroll for the last row: there its bar and its draft take two lines.
    const expected = size.width < 1240 ? found.filter((one) => one.endsWith('under the draft')) : []
    expect(found, `${size.width} x ${size.height}`).toEqual(expected)
    for (const board of await page.locator('.draft__head, .draft__team').all()) {
      await expect(board).toBeInViewport({ ratio: 1 })
    }
  }
})

test('the bar over the runways takes one line on a laptop', async ({ page }) => {
  for (const size of SIZES.filter(({ width }) => width >= 1280)) {
    await resize(page, size)
    await expect
      .poll(() => page.locator('.bar').evaluate((bar) => (bar as HTMLElement).offsetHeight), `${size.width}`)
      .toBeLessThan(60)
  }
})

test('the ten names and their big numbers are in view as soon as the app opens', async ({ page }) => {
  const hidden = () =>
    page.evaluate(() => {
      const dock = document.querySelector('.draft')!.getBoundingClientRect()
      return [...document.querySelectorAll<HTMLElement>('.lane')].flatMap((lane) =>
        [...lane.querySelectorAll('.lane__who, .lane__number')]
          .filter((one) => {
            const { top, bottom } = one.getBoundingClientRect()
            return top < 0 || bottom > dock.top + 0.5
          })
          .map((one) => `${lane.dataset.lane}: ${one.textContent}`),
      )
    })
  for (const size of SIZES.filter(({ width }) => width >= 1280)) {
    await resize(page, size)
    await expect(page.locator('.lane__who')).toHaveCount(10)
    expect(await hidden(), `${size.width} x ${size.height}`).toEqual([])
    // With the example there is one more line over the runways: no light may go under the draft for it.
    await loadExample(page)
    await resize(page, size)
    // Where it lands, with the panel of a player open, and in Game 1.
    expect(await problems(page), `the example at ${size.width}`).toEqual([])
    await atGame1(page)
    expect(await problems(page), `the example in Game 1 at ${size.width}`).toEqual([])
    await button(page, 'Undo').click()
  }
})

test('with a real series the bar and what it says take one line, and nothing goes under the draft for it', async ({ page }) => {
  const teams = page.locator('.bar__matchup select')
  await teams.nth(1).selectOption({ label: 'Shipwright Rebels' })
  await teams.nth(0).selectOption({ label: 'Canal Gaming' })
  await expect(exampleButton(page)).toHaveAccessibleName('Load series: Shipwright Rebels, Oct 6, 2029')
  const height = (selector: string) => page.locator(selector).evaluate((one) => (one as HTMLElement).offsetHeight)
  for (const size of [...SIZES.filter(({ width }) => width >= 1280), { width: 1560, height: 900 }]) {
    const where = `${size.width} x ${size.height}`
    await resize(page, size)
    await expect.poll(() => height('.bar'), where).toBeLessThan(60)
    await loadExample(page)
    await resize(page, size)
    expect(await height('.bar'), where).toBeLessThan(60)
    if (size.height < 960) expect(await height('.notice--example'), where).toBeLessThan(30)
    expect(await problems(page), where).toEqual([])
    // Who picked first, with its day: whole, and in the line of the head of the draft.
    const first = await page.locator('.first-pick__set').evaluate((one) => [one.scrollWidth - one.clientWidth, one.getClientRects().length])
    expect(first, where).toEqual([0, 1])
    await button(page, 'Undo').click()
  }
})

const heightsOf = (page: Page) =>
  page.evaluate(() => [
    ...[...document.querySelectorAll('.block, .draft')].map((one) => (one as HTMLElement).offsetHeight),
    document.documentElement.scrollHeight,
  ])

test('the runways keep their height when somebody picks or bans', async ({ page }) => {
  const heights = () => heightsOf(page)
  const panel = page.getByRole('complementary')
  for (const size of SIZES) {
    await resize(page, size)
    const before = await heights()
    // From outside a pool of fifteen: it takes the place that is free in the last row.
    await page.locator('[data-slot="6"] .turn__main').click()
    await page.getByLabel('Search champion').fill('Camille')
    await page.keyboard.press('Enter')
    await panel.getByRole('group', { name: 'Role that plays it' }).getByText('Jungle').click()
    await button(page, 'Play it with Mosswick').click()
    await expect(page.locator('[data-lane="us-jungle"] .light--outside')).toBeVisible()
    expect(await heights(), `a pick at ${size.width}`).toEqual(before)
    await page.locator('[data-slot="0"] .turn__main').click()
    await page.locator('[data-lane="us-mid"] .light__button').first().click()
    await button(page, 'Harbor bans it').click()
    await expect(page.locator('[data-slot="0"]')).toContainText('Orianna')
    expect(await heights(), `a ban at ${size.width}`).toEqual(before)
    await page.keyboard.press('Escape')
    await button(page, 'Undo').click()
    await button(page, 'Undo').click()
  }
})

test('the draft never hides the light that has the keyboard, nor the one that was pressed', async ({ page }) => {
  const isClear = (selector: string) =>
    page.evaluate((which) => {
      const one = document.querySelector(which)!.getBoundingClientRect()
      const dock = document.querySelector('.draft')!.getBoundingClientRect()
      return one.top >= 0 && one.bottom <= dock.top + 1
    }, selector)
  for (const size of SIZES) {
    await resize(page, size)
    // Tab goes from the last button of the games to the runways of our team, at the bottom.
    await page.locator('.games__game').last().focus()
    for (let stop = 0; stop < 12; stop++) {
      await page.keyboard.press('Tab')
      if (await page.evaluate(() => document.activeElement!.closest('.draft') !== null)) break
      expect(await isClear(':focus'), `stop ${stop} at ${size.width}`).toBe(true)
    }
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.locator('[data-lane="us-jungle"] .light__button').first().click()
    expect(await isClear('.light__button[aria-pressed="true"]'), `pressed at ${size.width}`).toBe(true)
    await page.keyboard.press('Escape')
  }
})

test('the panel that opens over the page covers neither the next turn nor the light', async ({ page }) => {
  for (const size of [{ width: 1024, height: 768 }, { width: 1180, height: 820 }, { width: 1239, height: 700 }]) {
    await resize(page, size)
    for (const lane of ['them-jungle', 'us-jungle', 'us-mid', 'them-bot', 'us-bot', 'us-support']) {
      for (const turn of [0, 19]) {
        await page.locator(`[data-slot="${turn}"] .turn__main`).click()
        await page.locator(`[data-lane="${lane}"] .light__button`).first().click()
        // At the end of the page both touch, and the draft is the one on top.
        const covered = await page.evaluate(() =>
          ['.turn--next .turn__main', '.light__button[aria-pressed="true"]'].filter((selector) => {
            const one = document.querySelector(selector)!
            const { left, right, top, bottom } = one.getBoundingClientRect()
            return ![left + 4, right - 4].every((x) =>
              one.contains(document.elementFromPoint(x, (top + bottom) / 2)),
            )
          }),
        )
        expect(covered, `${lane}, turn ${turn + 1} at ${size.width}`).toEqual([])
        await page.keyboard.press('Escape')
      }
    }
  }
})

/** A window that is not whole, as in the second human test. */
const LOW = { width: 1024, height: 650 }

test('no button of the panel is covered, wherever the page is', async ({ page }) => {
  for (const size of [LOW, { width: 1024, height: 768 }, { width: 1180, height: 820 }]) {
    await resize(page, size)
    for (const lane of ['them-jungle', 'us-jungle', 'us-support']) {
      await page.locator(`[data-lane="${lane}"] .light__button`).first().click()
      await page.locator('.panel--open').waitFor()
      for (const place of ['top', 'end']) {
        await page.evaluate((where) => window.scrollTo(0, where === 'top' ? 0 : document.body.scrollHeight), place)
        const covered = await page.evaluate(async () => {
          const frame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
          await frame()
          const panel = document.querySelector('.panel--open')!
          const found: string[] = []
          for (const one of panel.querySelectorAll('button')) {
            // As far as the panel goes on its own: moving the page is not how to reach its buttons.
            panel.scrollTop += one.getBoundingClientRect().bottom - panel.getBoundingClientRect().bottom + 20
            await frame()
            const { left, right, top, bottom } = one.getBoundingClientRect()
            const points = [[left + 4, top + 4], [right - 4, bottom - 4]] as const
            if (!points.every(([x, y]) => one.contains(document.elementFromPoint(x, y)))) found.push(one.textContent!)
          }
          return found
        })
        expect(covered, `${lane}, ${place} of the page at ${size.width} x ${size.height}`).toEqual([])
      }
      await page.keyboard.press('Escape')
    }
  }
})

test('"Wukong" can be read whole in the draft, as a pick and as a ban', async ({ page }) => {
  await page.locator('[data-lane="us-jungle"]').getByRole('button', { name: /^Wukong,/ }).click()
  await button(page, 'Shipwright Rebels bans it').or(button(page, 'Harbor bans it')).first().click()
  await page.locator('.games__game').nth(1).click()
  await button(page, 'Skip bans').click()
  await page.locator('[data-lane="us-jungle"]').getByRole('button', { name: /^Wukong,/ }).click()
  await button(page, 'Play it with Mosswick').click()
  for (const size of [LOW, ...SIZES]) {
    await resize(page, size)
    for (const game of [0, 1]) {
      await page.locator('.games__game').nth(game).click()
      const { needs, room } = await page.locator('.turn__champion').evaluate((name) => ({
        needs: name.scrollWidth,
        room: name.clientWidth,
      }))
      expect(needs, `Game ${game + 1} at ${size.width} x ${size.height}`).toBeLessThanOrEqual(room)
    }
  }
})

test('what is to practice can be read whole under the big number, at every size', async ({ page }) => {
  await page.locator('[data-lane="us-mid"] .lane__threshold').click()
  await page.getByRole('button', { name: /^Practice it: / }).first().click()
  const line = page.locator('[data-lane="us-mid"] .lane__line').first()
  await expect(line).toHaveText(/^\d+ \+ 1 to practice$/)
  for (const size of [LOW, ...SIZES]) {
    await resize(page, size)
    expect(await line.evaluate((one) => one.scrollWidth - one.clientWidth), `${size.width}`).toBeLessThanOrEqual(0)
  }
})

/** The longest things that the draft may have to say, with every turn filled and with some empty. */
const REFUSALS = ['played-earlier', 'already-in-draft', 'role-taken', 'draft-full', 'wrong-turn', 'no-role'] as const
const LONGEST = {
  complete: [
    ...REFUSALS.map((reason) => refusalCopy(reason, 'Josedeodo')),
    `${completeCopy(0)} Miss Fortune is gone for both teams from Game 2.`,
    removedCopy('Games 4 and 5 are gone', { pick: 20, ban: 20 })!,
    removedCopy('Example loaded', { pick: 50, ban: 50 })!,
    `${completeCopy(4)} ${drawnCopy('Shipwright Rebels', 'Miss Fortune', 'Josedeodo', 'support')}`,
    'Plan B is open. It starts as a copy of Plan A.',
    'Only this plan is left. Undo brings the other one back.',
    markedCopy('Miss Fortune', true),
    markedCopy('Miss Fortune', false),
    LOADING_COPY,
    CANCELLED_COPY,
    // The longest name of a team that has a real series.
    'Team Liquid banned Miss Fortune here. Josedeodo plays it in Game 2 of this plan.',
  ],
  open: [
    removedCopy('New matchup', { pick: 50, ban: 50 }, { notes: true, twin: true })!,
    `${drawnCopy('Shipwright Rebels', 'Miss Fortune', 'Josedeodo', 'support')} Undo takes it back.`,
    refusalCopy('role-taken', 'Josedeodo'),
  ],
}

for (const [names, pick] of [['short', [0, 1]], ['the longest', [2, 3]]] as const) {
  test(`a complete draft moves nothing, whatever it says, with ${names} team names`, async ({ page }) => {
    test.setTimeout(60_000)
    const teams = page.locator('.bar__matchup select')
    // First the opponent: a team cannot be on both sides.
    await teams.nth(1).selectOption({ index: pick[1] })
    await teams.nth(0).selectOption({ index: pick[0] })
    await loadExample(page)
    await button(page, 'Skip bans').click()
    const games = [
      { game: 0, goOn: 'Plan Game 2' },
      { game: 4, goOn: 'Open the staff sheet' },
    ]
    /** Nobody has them as a comfort pick, so they are free in any game. */
    const spare = ['Camille', 'Fiora', 'Gwen', 'Jayce', 'Bard', 'Milio', 'Neeko', 'Zyra', 'Akali', 'LeBlanc', 'Ryze', 'Draven']
    const roles = ['Top', 'Jungle', 'Mid', 'Bot', 'Support']
    for (const { game } of games) {
      await page.locator('.games__game').nth(game).click()
      while ((await page.locator('.draft__done').count()) === 0) {
        const filled = page.locator('.turn--pick.turn--filled')
        const before = await filled.count()
        const team = page.locator('.draft__team', { has: page.locator('.turn--next') })
        const taken = await team.locator('.turn--pick .turn__role').allTextContents()
        const role = roles.find((one) => !taken.some((other) => one.startsWith(other)))!
        await page.getByLabel('Search champion').fill(spare.shift()!)
        await page.keyboard.press('Enter')
        await page.getByRole('group', { name: 'Role that plays it' }).getByText(role).click()
        await page.locator('.card .button--main').click()
        await expect(filled).toHaveCount(before + 1)
      }
    }
    /** Which of these texts would lose a line in the place of the message. */
    const cut = (texts: string[]) =>
      page.locator('.draft').evaluate((draft, all) => {
        const box = draft.querySelector('.draft__message')!
        const classes = draft.getAttribute('class')!
        const words = document.createTreeWalker(box, NodeFilter.SHOW_TEXT).nextNode() as Text
        const was = words.data
        const lost = all.filter(({ text, isLong }) => {
          words.data = text
          if (isLong) draft.classList.add('draft--tight')
          // A letter goes over its line by a pixel. A line that is lost is 14 or 16.
          return box.scrollHeight > box.clientHeight + 3 || box.scrollWidth > box.clientWidth
        })
        words.data = was
        draft.setAttribute('class', classes)
        return lost.map(({ text }) => text)
      }, texts.map((text) => ({ text, isLong: isLongMessage(text) })))
    // And two tablets, the narrowest screens where the head of the draft takes one line.
    for (const size of [...SIZES, { width: 1180, height: 820 }, { width: 1239, height: 820 }]) {
      await resize(page, size)
      for (const { game, goOn } of games) {
        const where = `Game ${game + 1} at ${size.width}`
        const isDone = page.locator('.draft__head').getByText(goOn)
        await page.locator('.games__game').nth(game).click()
        await expect(page.getByRole(game === 4 ? 'link' : 'button', { name: goOn }), where).toBeVisible()
        // A panel that is open over the page would be in the way of the light.
        await page.keyboard.press('Escape')
        const complete = await heightsOf(page)
        // What nobody has confirmed says so in words, and not only with a dashed line.
        const guess = await page.locator('.first-pick__assumed').evaluate((words) => {
          const text = document.createRange()
          text.selectNodeContents(words.firstChild!)
          const { width, height } = text.getBoundingClientRect()
          const box = words.getBoundingClientRect()
          return words.textContent!.startsWith('A guess') && Math.min(width, box.width) > 40 && Math.min(height, box.height) > 12
        })
        expect.soft(guess, `${where}, a guess`).toBe(true)
        const search = await page.getByLabel('Search champion').evaluate((box) => {
          const { font, paddingLeft, paddingRight } = getComputedStyle(box)
          const pen = document.createElement('canvas').getContext('2d')!
          pen.font = font
          const words = (box as HTMLInputElement).placeholder
          // With its two borders. The clientWidth of a text box is already without its padding.
          const room = box.getBoundingClientRect().width - 2 - parseFloat(paddingLeft) - parseFloat(paddingRight)
          return { words, needs: Math.ceil(pen.measureText(words).width), room }
        })
        expect.soft(search.needs, `${where}, ${JSON.stringify(search)}`).toBeLessThanOrEqual(search.room)
        await page
          .locator('[data-lane="us-jungle"] .light--available .light__button')
          .first()
          .dragTo(page.locator('.draft__team--us .turn--pick', { hasText: 'Mid' }))
        await expect(page.locator('.draft__message'), where).toContainText('has already picked')
        expect.soft(await heightsOf(page), `${where}, refused`).toEqual(complete)
        expect.soft(await cut(LONGEST.complete), where).toEqual([])
        // One pick fewer, which leaves the draft open.
        await page.locator('.draft__team--us .turn--pick').first().hover()
        await page.locator('.draft__team--us .turn--pick .turn__remove').first().click()
        await expect(isDone, where).toHaveCount(0)
        expect.soft(await heightsOf(page), `${where}, before the last pick`).toEqual(complete)
        expect.soft(await cut(LONGEST.open), `${where}, open`).toEqual([])
        await button(page, 'Undo').click()
      }
    }
  })
}

test('what would be left is next to the big number at every size, and in a row where it fits', async ({ page }) => {
  // By the size of the screen, with pools of up to fifteen champions.
  const hasRow = (size: { width: number; height: number }) =>
    (size.width >= 1440 && size.height >= 880) || (size.width >= 1240 && size.height >= 760)
  for (const size of SIZES) {
    const where = `${size.width} x ${size.height}`
    await resize(page, size)
    await page.locator('.games__game').first().click()
    // The page itself ends with the panel under 1240 px, and that one has more to say in Game 5.
    const heights = async () => (await heightsOf(page)).slice(0, -1)
    const before = await heights()
    const bot = page.locator('[data-lane="us-bot"]')
    const options = Number(await bot.locator('.lane__number').textContent())
    const left = [1, 2, 3, 4].map((spent) => options - spent)
    await expect(bot.locator('.lane__ahead'), where).toHaveCount(0)
    await page.locator('.games__game').nth(4).click()
    await expect(bot.locator('.lane__number'), where).toHaveText(String(options))
    await expect(bot.locator('.lane__ahead'), where).toHaveText(`about ${left[3]} left by Game 5`)
    // Whole, in every runway: neither cut at the side nor over the line under it.
    const cut = await page.locator('.lane__ahead').evaluateAll((all) =>
      all.flatMap((one) => {
        const words = document.createRange()
        // Only what is seen: the rest of the sentence is for a screen reader.
        words.selectNodeContents([...one.childNodes].find((node) => node instanceof Text)!)
        const [text, box] = [words.getBoundingClientRect(), one.closest('.lane__threshold')!.getBoundingClientRect()]
        return text.right > box.right || text.bottom > box.bottom + 1 || text.top < box.top - 1 ? [one.textContent] : []
      }),
    )
    expect(cut, where).toEqual([])
    expect(await heights(), `Game 5 moves nothing at ${where}`).toEqual(before)
    await expect(bot.locator('.lane__then'), where).toHaveCount(hasRow(size) ? 1 : 0)
    if (hasRow(size)) {
      await expect(bot.locator('.lane__then i'), where).toHaveText(left.map(String))
      await expect(bot.locator('.lane__then'), where).toBeInViewport({ ratio: 1 })
    }
    // Beside the runways it takes three lines, and the whole legend that follows is in view.
    if (size.width >= 1440 && size.height >= 880) {
      const lines = page.locator('.legend .ahead-note li')
      await expect(lines, where).toHaveCount(3)
      for (const line of await lines.all()) expect((await line.boundingBox())!.height, where).toBeLessThan(24)
      const panel = (await page.locator('.panel').boundingBox())!
      const last = (await page.locator('.legend > p').last().boundingBox())!
      expect(last.y + last.height, where).toBeLessThanOrEqual(panel.y + panel.height)
    }
    await bot.locator('.lane__threshold').click()
    await expect(page.locator('.card__ahead'), where).toContainText(
      `About ${left[0]} comfort picks in Game 2, ${left[1]} in Game 3, ${left[2]} in Game 4, and ${left[3]} in Game 5.`,
    )
    await page.keyboard.press('Escape')
  }
})
