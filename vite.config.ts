import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths work under /ep/ on GitHub Pages and anywhere else.
  base: './',
  // Phaser alone is over the default 500 kB warning.
  build: { chunkSizeWarningLimit: 2000 },
});
