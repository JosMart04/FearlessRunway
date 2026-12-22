import { defineConfig } from '@playwright/test'

const PORT = 5181
const VITE = 'node node_modules/vite/bin/vite.js'
const BUILD = 'node_modules/.tmp/e2e'

/** One browser at a time, with the two screen sizes the app is checked at. */
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'node_modules/.tmp/playwright',
  workers: 1,
  reporter: 'list',
  timeout: 20_000,
  use: { baseURL: `http://localhost:${PORT}`, browserName: 'chromium' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    {
      name: 'phone',
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    // The production build, in a folder of its own: it can run next to `npm run dev`.
    command: `${VITE} build --outDir ${BUILD} && ${VITE} preview --outDir ${BUILD} --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: false,
  },
})
