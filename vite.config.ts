import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      // Three pages, so that students do not download the dashboard, nor visitors of /welcome the map.
      // Cloudflare serves dashboard.html at /dashboard and welcome.html at /welcome.
      input: ['index.html', 'dashboard.html', 'welcome.html'],
    },
  },
})
