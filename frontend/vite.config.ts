import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const src = fileURLToPath(new URL('./src', import.meta.url))
const seed = fileURLToPath(new URL('../data/seed', import.meta.url))
const repoRoot = fileURLToPath(new URL('..', import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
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
