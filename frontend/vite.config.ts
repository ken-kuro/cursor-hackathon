import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// Use backend service name in Docker, localhost otherwise
const backendUrl = process.env.DOCKER_ENV === 'true' 
  ? 'http://backend:3001' 
  : 'http://localhost:3001'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true, // Listen on all addresses for Docker
    proxy: {
      '/api': {
        target: backendUrl,
        changeOrigin: true,
      },
      '/socket.io': {
        target: backendUrl,
        ws: true,
      },
    },
  },
})

