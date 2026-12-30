import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'esnext',
    sourcemap: false
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'dexie'
    ]
  },
  server: {
    port: 3000,
    watch: {
      ignored: ['**/dist/**', '**/dist-electron/**', '**/android/**']
    },
    proxy: {
      '/api': {
        target: 'http://localhost:5005',
        changeOrigin: true
      },
      '/uploads': {
        target: 'http://localhost:5005',
        changeOrigin: true
      },
      '/virtual_printers': {
        target: 'http://localhost:5005',
        changeOrigin: true
      }
    }
  }
});
