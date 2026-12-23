/** Where the pointer was last seen. A new screen under a pointer that rests is not a movement. */
let place = ''

/** Runs before any other handler, so that they already find the new place. */
export function followPointer() {
  const see = ({ clientX, clientY }: PointerEvent) => {
    place = `${Math.round(clientX)},${Math.round(clientY)}`
  }
  // React tells that the pointer entered an element while it leaves the one before.
  for (const type of ['pointermove', 'pointerover', 'pointerout'] as const) {
    window.addEventListener(type, see, true)
  }
}

export const pointerPlace = () => place
