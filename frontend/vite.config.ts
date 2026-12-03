import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'axios'],
          'leaflet-vendor': ['leaflet', 'react-leaflet'],
          'recharts-vendor': ['recharts'],
          'motion-vendor': ['framer-motion'],
          'icons-vendor': ['lucide-react'],
          'pdf-vendor': ['jspdf'],
          'pdf-table-vendor': ['jspdf-autotable'],
        },
      },
    },
  },
})
