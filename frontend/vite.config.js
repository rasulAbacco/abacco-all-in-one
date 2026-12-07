import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// Only VITE_* values reach the browser. Never put secrets here (see .env.example).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const api = env.VITE_DEV_API_TARGET || 'http://localhost:5001';
  const proxy = { '/api': api, '/platform/api': api, '/sync': api, '/webhooks': api, '/socket.io': { target: api, ws: true } };
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        manifest: { name: 'Abacco', short_name: 'Abacco', theme_color: '#0F172A', background_color: '#FFFFFF', display: 'standalone', start_url: '/dashboard', icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' }] },
        workbox: {
          // App shell only. API responses are never cached by the service worker (offline data lives in IndexedDB).
          globPatterns: ['**/*.{js,css,html,svg,woff2}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/platform\/api\//, /^\/sync\//, /^\/socket\.io\//],
          // Item and category pictures (Abacco media route or the R2 public bucket): kept so the till shows them offline.
          runtimeCaching: [{
            urlPattern: ({ request, url }) => request.destination === 'image' && (url.pathname.startsWith('/api/v1/media/') || /\.r2\.dev$|r2\.cloudflarestorage\.com$/.test(url.hostname) || url.pathname.includes('/abacco/')),
            handler: 'CacheFirst',
            options: { cacheName: 'abacco-pictures', expiration: { maxEntries: 2000, maxAgeSeconds: 60 * 60 * 24 * 60 }, cacheableResponse: { statuses: [0, 200] } },
          }],
        },
      }),
    ],
    server: { port: 5173, proxy },
    preview: { port: 4173, proxy },
    build: { sourcemap: false, chunkSizeWarningLimit: 900 },
    test: { environment: 'jsdom', setupFiles: ['./src/test/setup.js'], include: ['src/**/*.test.{js,jsx}'] },
  };
});
