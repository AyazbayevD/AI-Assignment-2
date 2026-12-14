import { defineConfig, devices } from '@playwright/test'
import { existsSync } from 'node:fs'

const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)

export default defineConfig({
  testDir: './tests', timeout: 60000, expect: { timeout: 15000 }, fullyParallel: false,
  workers: 1, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:3000', launchOptions: { executablePath, args: ['--no-sandbox'] }, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 1100 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: { command: 'npm run dev -- --port 3000 --strictPort', url: 'http://127.0.0.1:3000', reuseExistingServer: !process.env.CI },
})
