import { defineConfig } from '@playwright/test'
const port = 5187
const baseURL = process.env.PULSE_URL || 'http://127.0.0.1:' + port + '/pulseboard/'
export default defineConfig({
  testDir: 'e2e',
  workers: 2,
  timeout: 25000,
  use: {
    baseURL,
    channel: process.env.LOCAL_EDGE ? 'msedge' : undefined,
    reducedMotion: 'reduce',
    locale: 'ru-RU',
  },
  webServer: process.env.PULSE_URL
    ? undefined
    : {
        command: 'npm run preview -- --host 127.0.0.1 --port ' + port + ' --strictPort',
        url: baseURL,
      },
})
