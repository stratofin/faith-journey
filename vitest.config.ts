import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // 自動玩家要把約 15 分鐘的第一章走完，單一測試會跑十幾秒
    testTimeout: 60000,
    include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'],
  },
});
