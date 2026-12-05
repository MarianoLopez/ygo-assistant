import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { VitePWA } from 'vite-plugin-pwa';
import { cardImagesPlugin } from './scripts/images/cardImagesPlugin.ts';
import { tesseractAssetsPlugin } from './scripts/ocr/tesseractAssetsPlugin.ts';

// `npm run dev:phone` define HTTPS=1: la cámara del teléfono exige un contexto seguro.
// El certificado es autofirmado; el navegador va a mostrar una advertencia.
const https = process.env.HTTPS === '1';

// PWA (RNF de instalación y modo sin conexión): la app se instala desde el navegador y funciona sin internet.
// Se precachea solo la app (JS, CSS, HTML, sql.js y los íconos). Lo pesado se guarda la primera vez que se usa:
// la base de cartas (siempre se intenta traer la versión nueva y, sin conexión, se usa la guardada), Tesseract
// (al abrir la cámara) y las imágenes de cartas que se van viendo. Una versión nueva de la app se instala al
// volver a abrirla o al tocar «Actualizar» en el aviso (registerType: 'prompt', src/ui/UpdateBanner.tsx).
const pwa = VitePWA({
  registerType: 'prompt',
  injectRegister: false,
  manifest: {
    name: 'YGO Asistente',
    short_name: 'YGO Asistente',
    description: 'Armá la cadena escaneando o buscando cartas y copiá un prompt para que un LLM la resuelva. Proyecto no oficial y sin fines comerciales.',
    lang: 'es',
    start_url: '.',
    scope: '.',
    display: 'standalone',
    background_color: '#060a17',
    theme_color: '#060a17',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,wasm,svg,png,webmanifest}'],
    globIgnores: ['card-img/**', 'tesseract/**'],
    navigateFallbackDenylist: [/\/card-img\//, /\/tesseract\//, /cards\.sqlite$/],
    cleanupOutdatedCaches: true,
    clientsClaim: true, // en la primera instalación toma la página enseguida (no hay versión vieja que respetar)
    runtimeCaching: [
      {
        // La app la pide con cache: 'no-cache': con conexión se revalida (304 si no cambió); sin conexión, la guardada.
        urlPattern: ({ url }) => url.pathname.endsWith('/cards.sqlite'),
        handler: 'NetworkFirst',
        options: { cacheName: 'cards-db', networkTimeoutSeconds: 8, expiration: { maxEntries: 1 }, cacheableResponse: { statuses: [200] } },
      },
      {
        urlPattern: ({ url }) => url.pathname.includes('/tesseract/'),
        handler: 'CacheFirst',
        options: { cacheName: 'tesseract', expiration: { maxEntries: 10 }, cacheableResponse: { statuses: [200] } },
      },
      {
        urlPattern: ({ url }) => url.pathname.includes('/card-img/'),
        handler: 'CacheFirst',
        options: {
          cacheName: 'card-img',
          expiration: { maxEntries: 3000, maxAgeSeconds: 90 * 24 * 3600 },
          cacheableResponse: { statuses: [200] },
        },
      },
    ],
  },
});

// BASE_PATH: carpeta donde se publica (en GitHub Pages, "/<repo>/"; lo pone el workflow). Por defecto, la raíz.
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react(), cardImagesPlugin(), tesseractAssetsPlugin(), pwa, ...(https ? [basicSsl()] : [])],
  server: { host: https ? true : undefined },
  test: { include: ['tests/**/*.test.ts'] },
});
