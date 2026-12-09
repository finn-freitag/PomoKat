import path from 'node:path';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      'server-only': path.resolve(__dirname, 'test/stubs/empty.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Integrationstests teilen sich eine Datenbank
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://pomokat@127.0.0.1:54329/pomokat_test',
      BASE_URL: 'http://localhost:3000',
      UPLOAD_DIR: path.resolve(__dirname, '.test-uploads'),
    },
  },
});
