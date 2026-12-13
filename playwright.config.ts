import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.PLAYWRIGHT_PORT ?? 4178)
const url = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './tests/e2e',
  use: {
    baseURL: url,
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    video: process.env.RECORD_DEMO ? 'on' : 'off',
  },
  projects: [{ name: 'móvil', use: { ...devices['Pixel 7'], browserName: 'chromium' } }],
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url,
    env: {
      VITE_SUPABASE_URL: 'http://127.0.0.1:54399',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_demo',
    },
  },
})
