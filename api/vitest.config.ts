import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC emits the decorator metadata that NestJS dependency injection needs.
// Rate limits are lifted so the 50-request concurrency tests are not throttled. throttling.e2e-spec.ts sets its own.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['test/**/*.{spec,e2e-spec}.ts', 'src/**/*.spec.ts'],
    fileParallelism: false,
    env: { API_RATE_LIMIT: '100000', BOOKING_RATE_LIMIT: '100000' },
  },
});
