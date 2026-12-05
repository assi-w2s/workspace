import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'src/web',
  plugins: [react()],
  build: { outDir: '../../dist', emptyOutDir: true },
  server: { port: Number(process.env.WEB_PORT ?? 5317), strictPort: true, host: '127.0.0.1', proxy: { '/api/': `http://127.0.0.1:${process.env.PORT ?? 4317}` } },
});
