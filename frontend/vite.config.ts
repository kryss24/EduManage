import { rmSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

function forbidMocksInProduction() {
  let buildMode = 'production'
  return {
    name: 'forbid-mocks-in-production',
    configResolved(config: { command: string; mode: string; env?: Record<string, string> }) {
      buildMode = config.mode
      if (
        config.command === 'build' &&
        config.mode !== 'demo' &&
        process.env.VITE_API_MODE === 'mock'
      ) {
        throw new Error(
          'Interdit : impossible de construire le bundle de production avec VITE_API_MODE=mock.',
        )
      }
    },
    closeBundle() {
      if (buildMode === 'demo') return
      const swPath = resolve(import.meta.dirname, 'dist/mockServiceWorker.js')
      if (existsSync(swPath)) {
        rmSync(swPath)
      }
    },
  }
}

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [
    react(),
    // Le service worker appartient à l'application, pas au rendu des pages publiques
    !isSsrBuild &&
      VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      injectManifest: {
        globPatterns: ['index.html', 'assets/*.{js,css,woff2,webp}', 'favicon.png'],
      },
      includeManifestIcons: false,
      manifest: {
        name: 'EduManage',
        short_name: 'EduManage',
        description: 'Gestion scolaire : notes, pensions et suivi des élèves.',
        lang: 'fr',
        // La connexion renvoie chaque rôle déjà connecté vers son accueil
        start_url: '/login',
        scope: '/',
        display: 'standalone',
        theme_color: '#032b61',
        background_color: '#f7f9fc',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
    !isSsrBuild && forbidMocksInProduction(),
  ],
  server: {
    port: 3000,
    // Un test compare les zones des modèles à celles du backend
    ...(process.env.VITEST && { fs: { allow: ['..'] } }),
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
}))
