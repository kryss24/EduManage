import { rmSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

function forbidMocksInProduction() {
  return {
    name: 'forbid-mocks-in-production',
    configResolved(config: { command: string; env?: Record<string, string> }) {
      if (config.command === 'build' && process.env.VITE_API_MODE === 'mock') {
        throw new Error(
          'Interdit : impossible de construire le bundle de production avec VITE_API_MODE=mock.',
        )
      }
    },
    closeBundle() {
      const swPath = resolve(import.meta.dirname, 'dist/mockServiceWorker.js')
      if (existsSync(swPath)) {
        rmSync(swPath)
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), forbidMocksInProduction()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    globals: true,
    testTimeout: 20000,
    maxWorkers: 1,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/api/**/*.ts', 'src/auth/**/*.{ts,tsx}', 'src/features/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/api/generated/**',
        'src/api/types/**',
        'src/**/index.ts',
      ],
    },
  },
})
