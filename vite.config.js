import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  // Playwright writes HTML snapshots while other browser sessions are still using the app.
  server: {watch: {ignored: ['**/output/**', '**/dist-public/**']}},
  worker: {format:'es'},
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          react: ['react', 'react-dom'],
        },
      },
    },
  },
});
