import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      // Two pages, so that students do not download the dashboard. Cloudflare serves dashboard.html at /dashboard.
      input: ['index.html', 'dashboard.html'],
    },
  },
})
