/**
 * Where the keyboard goes when a screen opens. The link that was pressed is gone with the other screen, so
 * without this the focus falls out of the page: whoever uses the keyboard starts again from nothing.
 */
const PLACES = [
  // What it was opened for cannot be done: the reason, and never a button that does something else.
  '.panel--open .card__reason',
  // Another screen opened a champion here: what it was opened for is the main button.
  '.panel--open .card .button--main:not(:disabled)',
  '.panel--open .card__close',
  '.practice .button',
  '.bar__screens [aria-current]',
  '.flightplan__tools a',
]

export function arrive() {
  // A box to write in has already asked for it.
  if (document.activeElement?.closest('.panel--open input')) return
  for (const place of PLACES) {
    const element = document.querySelector<HTMLElement>(place)
    if (element) return element.focus({ preventScroll: true })
  }
}

/** For what arrives later than its screen: only if nothing has the focus. */
export const arriveIfLost = () => {
  if (document.activeElement === null || document.activeElement === document.body) arrive()
}
