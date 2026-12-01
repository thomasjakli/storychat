import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  root: 'frontend',
  publicDir: '../public',
  plugins: [vue()],
  build: { outDir: '../dist/client', emptyOutDir: true },
  server: {
    host: '127.0.0.1',
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
        configure(proxy) {
          proxy.on('proxyReq', (outgoing, incoming) => {
            // Only rewrite this dev server's own origin. Foreign origins still fail closed.
            if (incoming.headers.origin === `http://${incoming.headers.host}`)
              outgoing.setHeader('Origin', 'http://127.0.0.1:8787');
          });
        },
      },
      '/speech-spike': { target: 'http://127.0.0.1:8787', changeOrigin: true },
      '/speech-assets': { target: 'http://127.0.0.1:8787', changeOrigin: true },
    },
  },
});
