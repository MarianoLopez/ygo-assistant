// Sirve Tesseract.js desde la propia app en vez de jsDelivr, para que el escaneo funcione sin conexión (PWA).
// En desarrollo responde /tesseract/... desde node_modules; en el build copia los archivos a dist/tesseract/.
// Solo van las variantes LSTM del core (Tesseract usa OEM 1, LSTM, por defecto). Cada dispositivo baja una sola:
// relaxed SIMD, SIMD o sin SIMD, según lo que soporte. El modelo es eng 4.0.0_best_int, el mismo que usaba el CDN.
import { createReadStream } from 'node:fs';
import { cp, mkdir, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { Plugin } from 'vite';

const require = createRequire(import.meta.url);
const pkgDir = (name: string) => path.dirname(require.resolve(`${name}/package.json`));

/** Ruta servida (bajo /tesseract/) → archivo en node_modules. */
export function tesseractFiles(): Record<string, string> {
  const js = path.join(pkgDir('tesseract.js'), 'dist');
  const core = pkgDir('tesseract.js-core');
  const eng = path.join(pkgDir('@tesseract.js-data/eng'), '4.0.0_best_int');
  return {
    'tesseract.min.js': path.join(js, 'tesseract.min.js'),
    'worker.min.js': path.join(js, 'worker.min.js'),
    'core/tesseract-core-relaxedsimd-lstm.wasm.js': path.join(core, 'tesseract-core-relaxedsimd-lstm.wasm.js'),
    'core/tesseract-core-simd-lstm.wasm.js': path.join(core, 'tesseract-core-simd-lstm.wasm.js'),
    'core/tesseract-core-lstm.wasm.js': path.join(core, 'tesseract-core-lstm.wasm.js'),
    'lang/eng.traineddata.gz': path.join(eng, 'eng.traineddata.gz'),
    'LICENSE.txt': path.join(core, 'LICENSE'), // Apache-2.0
  };
}

const TYPES: Record<string, string> = { '.js': 'text/javascript', '.gz': 'application/gzip', '.txt': 'text/plain' };

export function tesseractAssetsPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'tesseract-assets',
    configureServer(server) {
      const files = tesseractFiles();
      server.middlewares.use(async (req, res, next) => {
        const m = /^\/tesseract\/([^?]+)/.exec(req.url ?? '');
        const file = m && files[m[1]];
        if (!file) return next();
        try {
          const { size } = await stat(file);
          res.setHeader('Content-Type', TYPES[path.extname(file)] ?? 'application/octet-stream');
          res.setHeader('Content-Length', size);
          createReadStream(file).pipe(res);
        } catch {
          next();
        }
      });
    },
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      for (const [rel, file] of Object.entries(tesseractFiles())) {
        const to = path.join(outDir, 'tesseract', rel);
        await mkdir(path.dirname(to), { recursive: true });
        await cp(file, to);
      }
    },
  };
}
