import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png', 'img/placeholder.svg'],
      manifest: {
        name: 'Entrenador MIR visual',
        short_name: 'MIR visual',
        description: 'Practica, entiende y repasa el MIR, también sin conexión.',
        lang: 'es',
        start_url: '/#/',
        scope: '/',
        display: 'standalone',
        background_color: '#f6f5f0',
        theme_color: '#176b58',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        // prebuild stages every published question and clinical image for first-install offline use.
        globPatterns: ['**/*.{js,css,html,json,svg,png,ico,woff2}', '{content,organos}/**/*.{json,webp}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/content\//, /^\/img\//],
        runtimeCaching: [
          {
            // Los modelos 3D pesan: se guardan al abrirlos, no en la instalación.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/organos\/.*\.glb$/.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'mir-organos-v1', cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/(?:content\/)?img\//.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'mir-clinical-images-v1',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 1500, maxAgeSeconds: 365 * 24 * 60 * 60, purgeOnQuotaError: true },
            },
          },
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/content\/.*\.json$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'mir-content-v1', cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
});
