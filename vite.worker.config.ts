import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
export default defineConfig({
  configFile: false, root, publicDir: false,
  build: { outDir: 'dist', emptyOutDir: false, lib: { entry: 'src/background/service-worker.ts', formats: ['es'], fileName: () => 'src/background/service-worker.js' }, rollupOptions: { output: { inlineDynamicImports: true } } },
});
