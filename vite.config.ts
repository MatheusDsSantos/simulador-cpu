import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  test: {
    globals: true,
    include: ['src/**/*.test.ts'],
  },
});
