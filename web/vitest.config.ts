import path from 'node:path';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Integrationstests teilen sich eine Datenbank
    fileParallelism: false,
    testTimeout: 20000,
  },
});
