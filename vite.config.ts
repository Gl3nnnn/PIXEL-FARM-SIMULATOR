/// <reference types="vitest" />
import { defineConfig } from 'vitest/config';

const repoBase = '/PIXEL-FARM-SIMULATOR/';

export default defineConfig(({ command, isPreview }) => {
  const isBuilt = command === 'build' || isPreview;
  const base = process.env.BASE_PATH || (isBuilt ? repoBase : '/');

  return {
    base,
    build: {
      outDir: 'dist',
      assetsDir: 'assets',
      sourcemap: false,
      chunkSizeWarningLimit: 2000,
      // Keep the big Phaser engine in its own file so game updates don't make
      // every player re-download it, and the game code itself stays small.
      rollupOptions: {
        output: {
          manualChunks: {
            phaser: ['phaser']
          }
        }
      }
    },
    server: {
      port: 3000,
      host: true,
      watch: {
        ignored: ['**/.hormachuelos/**', '**/node_modules/**', '**/dist/**', '**/.git/**']
      }
    },
    test: {
      environment: 'jsdom',
      include: ['tests/**/*.test.ts']
    }
  };
});
