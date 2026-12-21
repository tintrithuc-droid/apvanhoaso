import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Một bản dựng cho mọi xã phường: trang điện thoại ở "/", màn hình tại ấp ở "/man-hinh/".
export default defineConfig({
  base: '/',
  plugins: [react()],
  server: { port: 5174, proxy: { '/api': 'http://localhost:3000', '/d/': { target: 'http://localhost:3000', rewrite: (p) => p.replace(/^\/d\//, '/api/v1/qr/') } } },
  build: {
    sourcemap: false, target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: { output: { manualChunks: (id) => (id.includes('maplibre-gl') ? 'ban-do' : undefined) } },
  },
  test: { environment: 'jsdom', setupFiles: ['src/test-setup.ts'], include: ['src/**/*.test.{ts,tsx}'] },
});
