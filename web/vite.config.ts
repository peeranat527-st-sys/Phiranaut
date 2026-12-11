/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  /**
   * Package 01.5 (Known Bug 2): the 3D view was one 958 kB chunk. three.js, the react-three
   * libraries and our viewport code are now separate chunks, so app updates do not re-download
   * three.js. three.js itself is one ES module (~700 kB minified) that cannot be split further,
   * so the warning limit is set just above it instead of hiding a real regression elsewhere.
   */
  build: {
    chunkSizeWarningLimit: 760,
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 20 },
            { name: 'r3f', test: /node_modules[\\/](@react-three|three-stdlib|camera-controls|maath|troika-|suspend-react|its-fine)/, priority: 10 },
          ],
        },
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
