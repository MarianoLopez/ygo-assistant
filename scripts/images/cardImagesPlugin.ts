// Imágenes de cartas sin enlazar en caliente (RD-05): el servidor local (vite dev / preview) sirve
// /card-img/{small|full}/{passcode}.jpg desde data/.cache/images. Si falta, la descarga UNA vez de YGOPRODeck,
// la guarda y la sirve; las siguientes veces sale del disco. El navegador además la cachea.
// En el build (`vite build`) se copian a dist/card-img/ las imágenes que ya estén en la caché: así GitHub Pages las
// sirve sin enlazar a YGOPRODeck (ver scripts/images/fetchAll.ts para llenar la caché). Las que falten se dibujan
// como un marco de carta con CSS. CARD_IMAGES=0 desactiva la copia.
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Connect, Plugin } from 'vite';

const REMOTE: Record<string, string> = {
  small: 'https://images.ygoprodeck.com/images/cards_small',
  full: 'https://images.ygoprodeck.com/images/cards',
};
const ROUTE = /^\/card-img\/(small|full)\/(\d{1,10})\.jpg$/;

export const DEFAULT_CACHE = path.resolve('data/.cache/images');

/** Descarga una imagen UNA vez a la caché (escribe .tmp y renombra). `null` si YGOPRODeck no la tiene. */
export async function downloadImage(cacheDir: string, size: 'small' | 'full', passcode: string): Promise<Buffer | null> {
  const file = path.join(cacheDir, size, `${passcode}.jpg`);
  const res = await fetch(`${REMOTE[size]}/${passcode}.jpg`, { headers: { 'User-Agent': 'ygo-assistant (uso personal, sin fines comerciales)' } });
  if (!res.ok || !/image\//.test(res.headers.get('content-type') ?? '')) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(`${file}.tmp`, buf);
  await rename(`${file}.tmp`, file);
  return buf;
}

export function cardImagesPlugin(cacheDir = DEFAULT_CACHE): Plugin {
  const inflight = new Map<string, Promise<Buffer | null>>();
  let outDir = 'dist';
  let building = false;

  async function load(size: string, passcode: string): Promise<Buffer | null> {
    const file = path.join(cacheDir, size, `${passcode}.jpg`);
    if (existsSync(file)) return readFile(file);
    const key = `${size}/${passcode}`;
    let p = inflight.get(key);
    if (!p) {
      p = downloadImage(cacheDir, size as 'small' | 'full', passcode).finally(() => inflight.delete(key));
      inflight.set(key, p);
    }
    return p;
  }

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const m = ROUTE.exec((req.url ?? '').split('?')[0]);
    if (!m) return next();
    load(m[1], m[2])
      .then((buf) => {
        if (!buf) {
          res.statusCode = 404;
          res.end();
          return;
        }
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.end(buf);
      })
      .catch(() => {
        res.statusCode = 502; // sin conexión: la app usa el marco CSS
        res.end();
      });
  };

  return {
    name: 'card-images-cache',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
      building = config.command === 'build';
    },
    async closeBundle() {
      if (!building || process.env.CARD_IMAGES === '0' || !existsSync(cacheDir)) return;
      for (const size of ['small', 'full']) {
        const from = path.join(cacheDir, size);
        if (!existsSync(from)) continue;
        await cp(from, path.join(outDir, 'card-img', size), { recursive: true, filter: (f) => !f.endsWith('.tmp') });
      }
    },
  };
}
