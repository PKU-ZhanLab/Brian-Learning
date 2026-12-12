import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {classicPlugin} from './scripts/v5/classic.mjs';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), classicPlugin()],
  define: {__NEUROATLAS_VERSION__: JSON.stringify(process.env.npm_package_version || '5.0.0')},
  // The project may itself live in a .worktrees folder, so only its own bulky folders are ignored.
  server: {watch: {ignored: ['**/output/**', '**/data-cache/**', '**/data-sources/**', '**/public/data/**']}},
  worker: {format: 'es'},
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three', 'three-mesh-bvh'],
          react: ['react', 'react-dom'],
        },
      },
    },
  },
});
