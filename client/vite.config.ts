import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Forward /api calls to the Express server, so the browser sees one origin (cookies just work).
    proxy: { '/api': 'http://localhost:4000' },
  },
  build: {
    chunkSizeWarningLimit: 600, // recharts chunk only loads on chart pages
    rollupOptions: {
      output: {
        // Split big libraries into their own cached chunks.
        manualChunks: (id) => {
          if (id.includes('recharts') || id.includes('d3-')) return 'charts';
          if (id.includes('node_modules/react')) return 'react';
        },
      },
    },
  },
});
