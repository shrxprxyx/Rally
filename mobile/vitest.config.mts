import { defineConfig } from 'vitest/config';

// Only plain TypeScript is tested here (formatting, the API client's error handling). Nothing that imports React Native.
export default defineConfig({
  test: { include: ['src/**/*.spec.ts'], environment: 'node' },
});
