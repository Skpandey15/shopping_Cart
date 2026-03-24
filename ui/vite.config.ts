import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE_PATH ?? '/',
  server: {
    port: 3000,
    proxy: {
      '/auth': 'http://localhost:8090',
      '/orders': 'http://localhost:8090',
      '/inventory': 'http://localhost:8090',
      '/payments': 'http://localhost:8090',
    },
  },
})
