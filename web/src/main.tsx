import '@fontsource-variable/inter'
import '@fontsource/barlow-condensed/500.css'
import '@fontsource/barlow-condensed/600.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './ui/fonts.css'
import './ui/base.css'
import { App } from './App.tsx'
import { followPointer } from './ui/pointer.ts'

followPointer()

/*
 * Firefox does not look for the letters of reserve while it waits for ours: it takes others that are wider, and the bar
 * makes a second line until ours come. They are in the computer already, so nothing is downloaded and nothing waits. The
 * other browsers find them alone, and asking them too made the first lights of WebKit 25 ms late on a slow line.
 */
if (navigator.userAgent.includes('Firefox/')) {
  for (const reserve of ['500 1em "Barlow Reserve"', '600 1em "Barlow Reserve"', '400 1em "Inter Reserve"', '600 1em "Inter Reserve"']) {
    document.fonts.load(reserve).catch(() => {})
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
