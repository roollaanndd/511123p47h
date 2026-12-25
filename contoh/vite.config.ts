import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  root: __dirname, base: './', publicDir: false, plugins: [react()],
  resolve: { alias: { '@': path.resolve(__dirname, '..') } },
  define: { 'process.env': {} },
  build: { outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 4000, rollupOptions: { output: { inlineDynamicImports: true } } },
  worker: { format: 'es' },
});
