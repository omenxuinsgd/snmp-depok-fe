import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite'; // Import plugin Tailwind

export default defineConfig({
  plugins: [
    react(),
    // Tambahkan plugin Tailwind di sini
    tailwindcss(), 
  ],
  server: {
    // Pastikan server proxy tetap ada untuk koneksi ke backend Express.js (Port 3001)
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, '/api'),
      },
    },
  },
});