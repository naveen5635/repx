/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const THEME = '#1c1f24';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // We show our own "Update available" banner instead of reloading mid-workout.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'REPX',
        short_name: 'REPX',
        description: 'Log workouts, compare with your last session and track your strength progress — fully offline.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        orientation: 'portrait',
        theme_color: THEME,
        background_color: THEME,
        lang: 'en',
        dir: 'ltr',
        categories: ['health', 'fitness', 'sports', 'lifestyle'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Start workout', short_name: 'Workout', url: '/workout', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
          { name: 'History', url: '/history', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff,woff2,webmanifest}'],
        // iOS launch images are large and only requested by iOS at install time.
        // jsPDF's optional HTML/SVG renderers are never used here, so they are not precached.
        globIgnores: ['splash/**', '**/html2canvas-*.js', '**/purify.es-*.js', '**/index.es-*.js'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            // Exercise library animation frames (~24 MB in total): cached as they are viewed, so
            // any exercise opened once keeps working offline.
            urlPattern: ({ url }) => url.pathname.startsWith('/exercise-media/'),
            handler: 'CacheFirst',
            options: { cacheName: 'exercise-media', expiration: { maxEntries: 1000 } },
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/splash/'),
            handler: 'CacheFirst',
            options: { cacheName: 'splash-screens', expiration: { maxEntries: 30 } },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: { host: true },
  build: { target: 'es2020', chunkSizeWarningLimit: 900 },
  test: { environment: 'jsdom' },
});
