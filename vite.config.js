import { defineConfig } from 'vite';
import { resolve } from 'path';
import { openForBusiness } from './src/ofb/vite-plugin.mjs';

const root = import.meta.dirname;

export default defineConfig({
  base: '/',
  publicDir: 'public',
  plugins: [openForBusiness(root)],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        ofbOverview: resolve(root, 'openforbussiness/index.html'),
      },
    },
  },
  server: {
    port: 5173,
    open: true,
    hmr: false,
  },
});
