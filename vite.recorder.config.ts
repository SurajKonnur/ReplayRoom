import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
export default defineConfig({
  configFile: false, root, publicDir: false,
  // Chromium's scripting API rejects Unicode noncharacters (such as U+FFFE)
  // even though they're valid UTF-8. Escape non-ASCII literals in the injected bundle.
  esbuild: { charset: 'ascii' },
  build: { outDir: 'dist', emptyOutDir: false, lib: { entry: 'src/content/recorder.ts', name: 'ReplayRoomRecorder', formats: ['iife'], fileName: () => 'src/content/recorder.js' }, rollupOptions: { output: { inlineDynamicImports: true } } },
});
