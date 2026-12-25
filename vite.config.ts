import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// Production builds are served from GitHub Pages at /note-taker/.
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/note-taker/' : '/',
  plugins: [react()],
}))
