import { useEffect, useEffectEvent, useRef } from 'react'

/**
 * A double click does what one click does. The first click can change what is on the screen, and then the second one lands on
 * what took its place: the button that closes the five games of a role is where the one that opens them was. It is left out,
 * and it takes neither the keyboard nor a word of the text with it. Two clicks apart, and the keyboard, are not a double click.
 */
export function useOneClick(screen: string) {
  const began = useRef<string | null>(null)
  const onPress = useEffectEvent((event: MouseEvent) => {
    if (event.detail <= 1) {
      if (event.type === 'mousedown') began.current = screen
    } else if (began.current !== null && began.current !== screen) {
      event.preventDefault()
      event.stopPropagation()
    }
  })
  useEffect(() => {
    const listen = (event: MouseEvent) => onPress(event)
    window.addEventListener('mousedown', listen, true)
    window.addEventListener('click', listen, true)
    return () => {
      window.removeEventListener('mousedown', listen, true)
      window.removeEventListener('click', listen, true)
    }
  }, [])
}
