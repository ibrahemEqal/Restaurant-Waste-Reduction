import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const src = fileURLToPath(new URL('./src', import.meta.url))
const seed = fileURLToPath(new URL('../data/seed', import.meta.url))
const repoRoot = fileURLToPath(new URL('..', import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Registered from main.tsx in live mode only: in mock mode MSW owns the root service worker scope.
      injectRegister: null,
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'apple-touch-icon.png', 'logo.png'],
      manifest: {
        name: 'WASTE · جذور',
        short_name: 'WASTE',
        description: 'Restaurant waste reduction and intelligence for Juthoor Café & Pizzeria',
        lang: 'ar',
        dir: 'rtl',
        id: '/',
        start_url: '/dashboard',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#164432',
        background_color: '#164432',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'سجّل هدر', short_name: 'هدر', url: '/kitchen', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
          { name: 'الميزان', short_name: 'ميزان', url: '/kitchen/scale', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        // The MSW bundle (`browser-*.js`) only loads in mock mode, where this service worker is never registered.
        globIgnores: ['mockServiceWorker.js', '**/browser-*.js'],
        navigateFallback: '/index.html',
        // API calls always go to the network: numbers must never be stale.
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': src,
      '@seed': seed,
    },
  },
  server: {
    port: 5173,
    fs: {
      // data/seed lives outside frontend/ and is shared with the backend
      allow: [repoRoot],
    },
  },
})
