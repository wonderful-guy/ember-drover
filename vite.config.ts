import { defineConfig } from 'vitest/config';

// GitHub Pages serves the game from /ember-drover/. Dev and tests use /.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/ember-drover/' : '/',
  build: { target: 'es2022' },
  test: { environment: 'node', include: ['test/**/*.test.ts'] },
}));
