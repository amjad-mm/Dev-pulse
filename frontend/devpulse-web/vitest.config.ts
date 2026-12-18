import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: [
      'src/features/arena/__tests__/**/*.test.ts',
      'src/features/christmas-intro/__tests__/**/*.test.ts',
      'src/features/community/__tests__/**/*.test.ts',
      'src/features/workspace/__tests__/**/*.test.ts',
    ],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
