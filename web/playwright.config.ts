import { defineConfig } from '@playwright/test'

const PORT = 5181
const VITE = 'node node_modules/vite/bin/vite.js'
const BUILD = 'node_modules/.tmp/e2e'
/** The same app built with the pictures of the champions, which the tests invent: see e2e/art.spec.ts. */
const ART = { port: 5182, build: 'node_modules/.tmp/e2e-art', tests: /art\.spec\.ts/ }
/** The welcome was closed in another visit, with the invented teams and with the real ones. It has tests of its own. */
const SEEN = ['fearlessrunway-example-seen', 'fearlessrunway-seen'].map((name) => ({ name, value: 'yes' }))

/** Vite serves one build of a project at a time unless it is told otherwise, and here there are two. */
const serve = (build: string, port: number) =>
  `${VITE} build --outDir ${build} && ${VITE} preview --outDir ${build} --port ${port} --strictPort --bypass-lock`
const desktop = { viewport: { width: 1440, height: 900 } }
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
const seenAt = (port: number) => ({
  baseURL: `http://localhost:${port}`,
  storageState: { cookies: [], origins: [{ origin: `http://localhost:${port}`, localStorage: SEEN }] },
})

/** One browser at a time, with the two screen sizes the app is checked at. */
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'node_modules/.tmp/playwright',
  workers: 1,
  reporter: 'list',
  timeout: 20_000,
  use: {
    ...seenAt(PORT),
    browserName: 'chromium',
  },
  projects: [
    { name: 'desktop', testIgnore: ART.tests, use: desktop },
    { name: 'phone', testIgnore: ART.tests, use: phone },
    { name: 'desktop with pictures', testMatch: ART.tests, use: { ...desktop, ...seenAt(ART.port) } },
    { name: 'phone with pictures', testMatch: ART.tests, use: { ...phone, ...seenAt(ART.port) } },
  ],
  // The production build, in a folder of its own: it can run next to `npm run dev`. Off, whatever this computer has.
  webServer: [
    { command: serve(BUILD, PORT), port: PORT, reuseExistingServer: false, env: { VITE_CHAMPION_ART: 'off' } },
    { command: serve(ART.build, ART.port), port: ART.port, reuseExistingServer: false, env: { VITE_CHAMPION_ART: 'on' } },
  ],
})
