import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Drei Seiten: Start, Impressum mit Datenschutz, 404 (GitHub Pages zeigt 404.html bei falschen Adressen)
export default defineConfig({
  build: {
    target: 'es2020',
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        impressum: resolve(import.meta.dirname, 'impressum.html'),
        fehler: resolve(import.meta.dirname, '404.html'),
      },
    },
  },
});
