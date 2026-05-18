import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80
      },
      exclude: [
        'src/server.ts',
        'src/telemetry.ts',
        'scripts/**',
        '**/*.d.ts',
        'tests/**',
        'dist/**',
        'vitest.config.ts'
      ]
    },
    testTimeout: 20000
  }
});
