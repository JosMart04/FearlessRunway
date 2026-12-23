/**
 * A key or a press does what the screen says, wherever the keyboard, the mouse and the draft were left.
 * What the second review of phase 7 found. Always on the invented teams.
 */
import { expect, test as base, type Page } from '@playwright/test'
import { unfold } from './unfold.ts'

const test = base.extend<{ app: Page }>({
  app: async ({ page }, provide) => {
    await page.route('**/data/*.json', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    )
    await page.goto('/')
    await expect(page.locator('.lane').first()).toBeVisible()
    await provide(page)
  },
})
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const light = (page: Page, lane: string, champion: string) =>
  page.locator(`[data-lane="${lane}"]`).getByRole('button', { name: new RegExp(`^${champion},`) })
const slot = (page: Page, turn: number) => page.locator(`[data-slot="${turn - 1}"]`)
const card = (page: Page) => page.locator('#card-title')
const go = (page: Page, name: string) => page.getByRole('navigation', { name: 'Screens' }).getByRole('link', { name }).click()
const pointer = { mouse: ({ isMobile }: { isMobile: boolean }) => test.skip(isMobile, 'It needs a mouse') }

test.describe('a turn that was chosen', () => {
  for (const [screen, away] of [
    ['Scout', (app: Page) => go(app, 'Scout')],
    ['Lineups', (app: Page) => go(app, 'Lineups')],
    ['the sheet', (app: Page) => app.goto('/#staff-sheet')],
  ] as const) {
    test(`counts only while it is empty, also when ${screen} fills it`, async ({ app }) => {
      await slot(app, 1).locator('.turn__main').click()
      await light(app, 'them-mid', 'Azir').click()
      await button(app, 'Harbor bans it').click()
      await button(app, 'Undo').click()
      await slot(app, 1).locator('.turn__main').click()
      await away(app)
      await expect(app.locator('.lane')).toHaveCount(0)
      await app.keyboard.press('Control+y')
      await app.goto('/#runway')
      await expect(slot(app, 1)).toContainText('Azir')
      await expect(app.locator('.turn--chosen')).toHaveCount(0)
      await light(app, 'us-mid', 'Ahri').click()
      await light(app, 'us-mid', 'Ahri').click()
      await expect(slot(app, 1)).toContainText('Azir')
      await expect(slot(app, 2)).toContainText('Ahri')
    })
  }

  test('is of its game, and not of the one that Scout opens later', async ({ app }) => {
    await slot(app, 9).locator('.turn__main').click()
    await expect(app.locator('.turn--chosen')).toHaveCount(1)
    await go(app, 'Scout')
    await unfold(app, 'Where can we squeeze them?')
    await app.locator('.squeeze__head').getByRole('button', { name: 'Game 3' }).click()
    await go(app, 'Runway')
    await expect(app.locator('.games__game').nth(2)).toHaveAttribute('aria-current', 'step')
    await expect(app.locator('.turn--chosen')).toHaveCount(0)
  })
})

test('a ban that Scout cannot make leaves the keyboard on the reason, and Enter changes nothing', async ({ app }) => {
  const ours = app.locator('.draft__team--us .turn--ban')
  for (const [index, champion] of ['Gragas', 'Kindred', 'Nidalee', 'Pantheon', 'Draven'].entries()) {
    await ours.nth(index).locator('.turn__main').click()
    await app.getByLabel('Search champion').fill(champion)
    await app.keyboard.press('Enter')
    await button(app, 'Harbor bans it').click()
  }
  await expect(app.locator('.turn--filled')).toHaveCount(5)
  // The draft waits for a ban of the other team, and then for one of its picks.
  for (const skips of [false, true]) {
    if (skips) await button(app, 'Skip bans').click()
    await go(app, 'Scout')
    const champion = app.locator('.brief__champion').first()
    await champion.focus()
    await app.keyboard.press('Enter')
    const reason = app.getByText('Harbor has no bans left in Game 1.')
    await expect(reason).toBeVisible()
    await expect(reason).toBeFocused()
    await app.keyboard.press('Enter')
    await app.keyboard.press('Space')
    await expect(app.locator('.turn--filled')).toHaveCount(5)
    // The light is open, but nobody has chosen it here: the first press only looks at it.
    await app.locator('.light__button[aria-pressed="true"]').click()
    await expect(app.locator('.turn--filled')).toHaveCount(5)
    await app.keyboard.press('Escape')
  }
})

test.describe('a ban of a champion that is already picked goes to that pick', () => {
  /** Azir picked in Game 1 by Vespery, the first one that Scout shows of the mid of Summit. */
  const pick = async (app: Page) => {
    await button(app, 'Skip bans').click()
    await light(app, 'them-mid', 'Azir').click()
    await button(app, 'Play it with Vespery').click()
    await button(app, 'Skip bans').click()
  }
  const fromScout = async (app: Page) => {
    await go(app, 'Scout')
    await app.getByRole('button', { name: 'Open Azir in Runway, as our ban' }).click()
  }
  const isThere = async (app: Page) => {
    await expect(app.locator('.games__game').first()).toHaveAttribute('aria-current', 'step')
    const turn = app.locator('.turn', { hasText: 'Azir' })
    await expect(turn.locator('.turn__main')).toBeFocused()
    await expect(turn).toBeInViewport()
    await expect(card(app)).toHaveText('Azir')
    await expect(button(app, 'Remove it from Game 1')).toBeVisible()
  }

  test('from Scout, in the same game', async ({ app }) => {
    await pick(app)
    await fromScout(app)
    await expect(app.getByText('Harbor cannot ban Azir in Game 1')).toBeFocused()
    await app.keyboard.press('Tab')
    await expect(button(app, 'Go to its pick in Game 1')).toBeFocused()
    await app.keyboard.press('Enter')
    await isThere(app)
  })

  test('from Scout, in another game', async ({ app }) => {
    await pick(app)
    await app.locator('.games__game').nth(2).click()
    await fromScout(app)
    await expect(app.getByText('Harbor cannot ban Azir in Game 3')).toBeVisible()
    await button(app, 'Go to its pick in Game 1').click()
    await isThere(app)
  })

  test('and from the search, where nobody asked for a ban', async ({ app }) => {
    await pick(app)
    await app.locator('.games__game').nth(1).click()
    await app.getByLabel('Search champion').fill('Azir')
    await app.keyboard.press('Enter')
    await button(app, 'Go to its pick in Game 1').click()
    await isThere(app)
  })
})

test.describe('with the mouse at rest on a light', () => {
  test.beforeEach(pointer.mouse)

  test('the search wins: what is shown and what Enter does are of the champion that was chosen', async ({ app }) => {
    await light(app, 'us-mid', 'Orianna').hover()
    await expect(card(app)).toHaveText('Orianna')
    await app.keyboard.press('/')
    await app.keyboard.type('Bard')
    await app.keyboard.press('Enter')
    await expect(card(app)).toHaveText('Bard')
    // Not even later, nor when the mouse goes on to another light.
    await app.waitForTimeout(150)
    await light(app, 'us-mid', 'Azir').hover()
    await app.waitForTimeout(150)
    await expect(card(app)).toHaveText('Bard')
    await app.keyboard.press('Enter')
    await expect(slot(app, 1)).toContainText('Bard')
    await expect(app.locator('.turn--filled')).toHaveCount(1)
  })

  test('a light chosen with the keyboard wins too, on the way to its panel', async ({ app }) => {
    await light(app, 'us-mid', 'Orianna').hover()
    await expect(card(app)).toHaveText('Orianna')
    await light(app, 'them-top', 'Gnar').focus()
    await app.keyboard.press('Enter')
    await expect(card(app)).toHaveText('Gnar')
    await light(app, 'us-mid', 'Azir').hover()
    await expect(card(app)).toHaveText('Azir')
    // The mouse shows another one, and the keyboard goes into the panel: it is the panel of the chosen one.
    await app.locator('.card .button--main').focus()
    await expect(card(app)).toHaveText('Gnar')
    await app.keyboard.press('Enter')
    await expect(slot(app, 1)).toContainText('Gnar')
  })

  for (const key of ['Enter', 'Space']) {
    test(`after coming from Scout with the mouse, ${key} never acts on what is only being looked at`, async ({ app }) => {
      await go(app, 'Scout')
      await app.locator('.lead').getByRole('button', { name: 'Open in Runway' }).click()
      await expect(card(app)).toHaveText('Nautilus')
      await light(app, 'us-mid', 'Orianna').hover()
      await expect(card(app)).toHaveText('Orianna')
      await app.keyboard.press(key)
      await expect(card(app)).toHaveText('Nautilus')
      await expect(app.locator('.turn--filled')).toHaveCount(0)
      // From here on the keyboard has the panel.
      await light(app, 'us-mid', 'Azir').hover()
      await app.waitForTimeout(150)
      await app.keyboard.press(key)
      await expect(app.locator('.turn--filled')).toHaveCount(1)
      await expect(app.locator('.turn--filled')).toContainText('Nautilus')
    })
  }

  test('a key pressed in the very moment that the mouse shows another one finds somebody listening', async ({ app }) => {
    await go(app, 'Scout')
    await app.locator('.lead').getByRole('button', { name: 'Open in Runway' }).click()
    await expect(card(app)).toHaveText('Nautilus')
    await expect(button(app, 'Summit bans it')).toBeFocused()
    // Sooner than any hand: as the name changes, before the screen is painted. WebKit left up to 30 ms there.
    await app.evaluate(() => {
      const press = () => {
        if (document.querySelector('#card-title')?.textContent !== 'Orianna') return
        seen.disconnect()
        const key = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
        document.activeElement!.dispatchEvent(key)
        Object.assign(window, { wasHeld: key.defaultPrevented })
      }
      const seen = new MutationObserver(press)
      seen.observe(document.body, { childList: true, subtree: true, characterData: true })
    })
    await light(app, 'us-mid', 'Orianna').hover()
    await expect.poll(() => app.evaluate(() => (window as { wasHeld?: boolean }).wasHeld)).toBe(true)
    await expect(card(app)).toHaveText('Nautilus')
    await expect(app.locator('.turn--filled')).toHaveCount(0)
  })

  test('looking still shows what each one costs, before and after choosing', async ({ app }) => {
    await light(app, 'us-mid', 'Orianna').hover()
    await expect(card(app)).toHaveText('Orianna')
    await light(app, 'us-mid', 'Orianna').click()
    await light(app, 'us-mid', 'Azir').hover()
    await expect(card(app)).toHaveText('Azir')
    await app.locator('.headline').hover()
    await expect(card(app)).toHaveText('Orianna')
  })
})

test('no key moves the replay under a dialog', async ({ app }) => {
  await go(app, 'Replay')
  await button(app, 'One turn forward').click()
  await expect(app.locator('.turn--filled')).toHaveCount(1)
  await button(app, 'Help').click()
  for (const key of ['2', 'ArrowRight', 'ArrowLeft', 'Space']) await app.keyboard.press(key)
  await app.waitForTimeout(700)
  await app.keyboard.press('Escape')
  await expect(app.getByRole('dialog')).toHaveCount(0)
  await expect(app.locator('.games__game').first()).toHaveAttribute('aria-current', 'step')
  await expect(app.locator('.turn--filled')).toHaveCount(1)
})

test.describe('Escape leaves the keyboard where the button of the panel does', () => {
  /** What has the focus, in words that do not change between two visits. */
  const place = (app: Page) =>
    app.evaluate(() => {
      const one = document.activeElement!
      const lane = one.closest<HTMLElement>('[data-lane]')?.dataset.lane
      return one === document.body ? 'nowhere' : `${lane ?? ''} ${one.getAttribute('aria-label') ?? one.textContent}`
    })
  const cases: [string, string, (app: Page) => Promise<void>][] = [
    ['a champion', 'Close', async (app) => {
      await light(app, 'them-mid', 'Azir').click()
      await app.locator('.card .button--main').focus()
    }],
    ['a player', 'Close', async (app) => {
      await app.locator('[data-lane="us-bot"] .lane__threshold').click()
      await button(app, 'Edit this pool').focus()
    }],
    ['a pool', 'Done', (app) => app.locator('[data-lane="us-top"]').getByRole('button', { name: 'Add champions' }).click()],
    ['a champion of the search', 'Close', async (app) => {
      await app.getByLabel('Search champion').fill('Bard')
      await app.keyboard.press('Enter')
      await expect(app.locator('.card .button--main')).toBeFocused()
    }],
  ]
  for (const [what, close, open] of cases) {
    test(`in Runway, with ${what}`, async ({ app }) => {
      await open(app)
      await button(app, close).click()
      await expect(card(app)).toHaveCount(0)
      const after = await place(app)
      expect(after).not.toBe('nowhere')
      await open(app)
      await app.keyboard.press('Escape')
      await expect(card(app)).toHaveCount(0)
      expect(await place(app)).toBe(after)
    })
  }

  test('in Replay, and neither of them loses it', async ({ app }) => {
    await go(app, 'Replay')
    await button(app, 'One turn forward').click()
    for (const open of [
      () => app.locator('[data-lane="us-bot"] .lane__threshold').click(),
      () => app.locator('.turn--filled .turn__main').click(),
    ]) {
      const places: string[] = []
      for (const isKey of [false, true]) {
        await open()
        await button(app, 'Close').focus()
        await app.keyboard.press(isKey ? 'Escape' : 'Enter')
        await expect(card(app)).toHaveCount(0)
        places.push(await place(app))
      }
      expect(places[0]).not.toBe('nowhere')
      expect(places[1]).toBe(places[0])
    }
  })

  test('a light that has the keyboard keeps it', async ({ app }) => {
    await light(app, 'them-mid', 'Azir').focus()
    await app.keyboard.press('Enter')
    await app.keyboard.press('Escape')
    await expect(card(app)).toHaveCount(0)
    await expect(light(app, 'them-mid', 'Azir')).toBeFocused()
  })
})
