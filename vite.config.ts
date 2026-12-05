import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { cardImagesPlugin } from './scripts/images/cardImagesPlugin.ts';

// `npm run dev:phone` define HTTPS=1: la cámara del teléfono exige un contexto seguro.
// El certificado es autofirmado; el navegador va a mostrar una advertencia.
const https = process.env.HTTPS === '1';

// BASE_PATH: carpeta donde se publica (en GitHub Pages, "/<repo>/"; lo pone el workflow). Por defecto, la raíz.
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react(), cardImagesPlugin(), ...(https ? [basicSsl()] : [])],
  server: { host: https ? true : undefined },
  test: { include: ['tests/**/*.test.ts'] },
});
