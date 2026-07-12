import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/exceptions': 'http://localhost:8000',
      '/products': 'http://localhost:8000',
      '/stats': 'http://localhost:8000',
    },
  },
})
