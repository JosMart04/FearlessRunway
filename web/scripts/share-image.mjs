// The picture that a link to the app shows on Discord, Devpost or X: `npm run share`, after `npm run build`.
// It is the welcome itself, with the numbers of the match data, set for 1200 x 630: only words and lights, no
// logos and no pictures of champions. It carries the totals of one series, so it can be in git, unlike the data.
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { preview } from 'vite'

export const SIZE = { width: 1200, height: 630 }

/** What nobody can press or read at the size of a message goes, and the rest grows. */
const STYLE = `
  .welcome { grid-template-columns: 470px minmax(0, 1fr) !important; gap: 0 56px !important; padding: 0 56px !important; }
  .welcome__close, .welcome__actions, .welcome__legend, .welcome__words > p:last-of-type { display: none !important; }
  .field__mark, .field__left small { display: none !important; }
  .welcome__brand { font-size: 30px !important; }
  .welcome h1 { margin: 20px 0 22px !important; font-size: 72px !important; line-height: 1 !important; }
  .welcome__words > p:not(.welcome__brand) { font-size: 23px !important; line-height: 1.4 !important; }
  .welcome__series { min-height: 0 !important; }
  .welcome__about { font-size: 19px; line-height: 1.4; }
  .field { gap: 21px !important; margin-top: 24px !important; }
  .field__row { grid-template-columns: 76px minmax(0, 1fr) 62px !important; }
  .field__game { font-size: 25px !important; }
  .field__left b { font-size: 50px !important; }
`

const web = fileURLToPath(new URL('..', import.meta.url))

async function draw() {
  if (!existsSync(join(web, 'dist', 'index.html'))) throw new Error('Nothing to draw it from. Run npm run build first.')
  const server = await preview({ root: web, preview: { port: 0, host: 'localhost' }, logLevel: 'warn' })
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: SIZE, reducedMotion: 'reduce' })
    await page.goto(server.resolvedUrls.local[0])
    await page.locator('.field').waitFor()
    if ((await page.locator('.welcome__about').innerText()).includes('invented')) {
      throw new Error('The build has the invented teams. Build it where the match data is.')
    }
    await page.addStyleTag({ content: STYLE })
    await page.evaluate(() => document.fonts.ready)
    const picture = await page.screenshot()
    // A few flat colors: a palette keeps them all and takes a third of the size.
    return await sharp(picture).png({ palette: true, quality: 95, compressionLevel: 9 }).toBuffer()
  } finally {
    await browser.close()
    await new Promise((done) => server.httpServer.close(done))
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const picture = await draw()
  writeFileSync(join(web, 'public', 'share.png'), picture)
  console.log(`public/share.png: ${SIZE.width} x ${SIZE.height}, ${Math.round(picture.length / 1000)} KB`)
  process.exit(0)
}
