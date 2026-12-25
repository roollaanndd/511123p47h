import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  root: __dirname, base: './', publicDir: false, plugins: [react()],
  resolve: { alias: { '@supabase/supabase-js': path.resolve(__dirname, 'tanpa-server.ts'), '@': path.resolve(__dirname, '..') } },
  define: { 'process.env': {}, 'import.meta.env.VITE_SUPABASE_URL': '"https://contoh.invalid"', 'import.meta.env.VITE_SUPABASE_ANON_KEY': '"contoh"' },
  build: { outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 4000, rollupOptions: { output: { inlineDynamicImports: true } } },
  worker: { format: 'es' },
});
