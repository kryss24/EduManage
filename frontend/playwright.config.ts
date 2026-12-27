import { defineConfig } from '@playwright/test'

const PORT = 4173

/**
 * Application construite en mode démo (API simulée), dans un dossier à part : `dist/` reste le
 * build de production, sans mocks.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: '*.e2e.ts',
  // Machines modestes : un seul navigateur à la fois
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'fr-FR',
    trace: 'retain-on-failure',
    launchOptions: {
      // Navigateur déjà installé sur le poste, pour éviter un téléchargement
      executablePath: process.env.E2E_CHROMIUM || undefined,
    },
  },
  webServer: {
    command: `npx vite build --mode demo --outDir dist-e2e --logLevel warn && node scripts/prerender.mjs demo dist-e2e && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    timeout: 120_000,
    reuseExistingServer: false,
  },
})
