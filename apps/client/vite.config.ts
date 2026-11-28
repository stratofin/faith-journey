import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// 測試版（VITE_TEST_BUILD=solo）用固定的檔名，不加雜湊：
// 每次改版只要把新檔案整個覆蓋上去，不會發生「上傳了新程式、index.html 卻還指向舊程式」的情況。
const fixedNames = !!process.env.VITE_TEST_BUILD;

/** 建置時間（台北時間），顯示在標題畫面，用來確認線上是哪一版 */
const builtAt = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());

export default defineConfig({
  // 測試版放在 GitHub Pages 的子路徑下，用相對路徑才找得到檔案（由 VITE_BASE 指定）
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  define: { __BUILD_TIME__: JSON.stringify(builtAt) },
  server: { port: 5173 },
  build: {
    // Phaser 本身就超過 1MB，獨立成一包方便快取
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        ...(fixedNames ? { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } : {}),
        manualChunks(id) {
          if (id.includes('node_modules/phaser')) return 'phaser';
        },
      },
    },
  },
});
