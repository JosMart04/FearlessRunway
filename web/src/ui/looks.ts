/**
 * TEMPORARY, for the developer to choose from: `?look=` in the address. What is not chosen goes away.
 * `level` empties the lamp, `meter` measures it under the name. `plain` leaves every lamp whole where the
 * number is only a subtraction, and `even` dims them all the same.
 */
const asked = new URLSearchParams(globalThis.location?.search ?? '').getAll('look')

export const LOOK = {
  lamp: asked.includes('meter') ? ('meter' as const) : ('level' as const),
  old: asked.includes('even') ? ('even' as const) : ('plain' as const),
}
