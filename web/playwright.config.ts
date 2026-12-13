import { defineConfig, devices } from '@playwright/test';

// Master 02 final closeout: independent runs from several worktrees use their own port and never reuse
// another checkout's server:  $env:PW_PORT='5199'; $env:PW_NO_REUSE='1'; npm run e2e
const port = Number(process.env.PW_PORT ?? 5173);
const url = `http://localhost:${port}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  reporter: [['list']],
  use: { baseURL: url, viewport: { width: 1440, height: 900 } },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    url,
    reuseExistingServer: process.env.PW_NO_REUSE !== '1',
    timeout: 60_000,
  },
});
