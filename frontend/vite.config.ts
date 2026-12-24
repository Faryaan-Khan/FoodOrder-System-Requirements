/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import vercel from './vercel.json' with { type: 'json' };

// Served from the site root on Vercel (ADR-0013). The Content Security Policy
// and other security headers come from vercel.json, not from the build.
// VITE_BASE_PATH stays as an override for hosting under a sub-path.
// `vite build --mode preview-file` (npm run build:preview-file) makes a copy with
// relative paths, hash routes and no source maps, for hosts that serve the
// files from an unknown path inside a frame (.env.preview-file).
export default defineConfig(({ mode }) => ({
  base: mode === 'preview-file' ? './' : (process.env.VITE_BASE_PATH ?? '/'),
  plugins: [react()],
  worker: { format: 'es' },
  // The previewed build gets the live site's headers, so the browser tests run under the same policy.
  preview: { headers: Object.fromEntries(vercel.headers[0]!.headers.map((h) => [h.key, h.value])) },
  build: {
    target: 'es2022',
    sourcemap: mode !== 'preview-file',
    outDir: mode === 'preview-file' ? 'dist-preview-file' : 'dist',
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    restoreMocks: true,
  },
}));
