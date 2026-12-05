// Lectura del passcode con Tesseract.js (base: la página de prueba de escaneo). La vista se dibuja en un canvas
// con el mismo recorte que se lee (RF-09); el recorte se escala a ~360 px de alto, se pasa por un umbral local
// (prep.ts) y se lee solo con dígitos, en modo bloque (psm 6) y disperso (psm 11) a la vez, con dos workers.
// Entre lectura y lectura se guarda el cuadro más nítido (BestFrame): un temblor no arruina el ciclo.
// Las imágenes se procesan en el dispositivo y no se envían a ningún servidor (RNF-04). Tesseract y su modelo se
// sirven desde la propia app (/tesseract/, ver scripts/ocr/tesseractAssetsPlugin.ts) y el service worker los
// guarda la primera vez que se abre la cámara: después el escaneo anda sin conexión.
import { coverCrop, guideToVideo } from '../core/geometry.ts';
import { applyVariant, sharpness, type Variant } from './prep.ts';
import type { PasscodeMatch, PasscodeVote } from '../core/passcodeVote.ts';

/** Carpeta de Tesseract en la app, como URL absoluta (el worker no resuelve rutas relativas a la página). */
const tessUrl = (rel: string) => new URL(`${import.meta.env.BASE_URL}tesseract/${rel}`, location.href).href;
const TESSERACT_OPTIONS = () => ({
  workerPath: tessUrl('worker.min.js'),
  corePath: tessUrl('core'),
  langPath: tessUrl('lang'),
});

interface TessWorker {
  recognize(image: HTMLCanvasElement): Promise<{ data: { text: string } }>;
  setParameters(p: Record<string, string>): Promise<unknown>;
}
declare global {
  interface Window {
    Tesseract?: { createWorker(lang: string, oem?: number, options?: Record<string, string>): Promise<TessWorker> };
  }
}

/** Un worker por pasada (PASSES), cada uno con su modo fijo: las dos pasadas corren a la vez. */
let workersPromise: Promise<TessWorker[]> | null = null;

export function getWorkers(): Promise<TessWorker[]> {
  if (workersPromise) return workersPromise;
  workersPromise = (async () => {
    if (!window.Tesseract) {
      await new Promise<void>((resolve, reject) => {
        const s = document.createElement('script');
        s.src = tessUrl('tesseract.min.js');
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('no se pudo cargar Tesseract (¿sin conexión y sin haber abierto la cámara antes?)'));
        document.head.append(s);
      });
    }
    return Promise.all(
      PASSES.map(async ({ psm }) => {
        const w = await window.Tesseract!.createWorker('eng', 1, TESSERACT_OPTIONS()); // OEM 1: LSTM
        await w.setParameters({ tessedit_char_whitelist: '0123456789', tessedit_pageseg_mode: psm });
        return w;
      }),
    );
  })();
  workersPromise.catch(() => (workersPromise = null)); // permite reintentar
  return workersPromise;
}

export type Region = [x: number, y: number, w: number, h: number];

const rectOf = (el: Element): [number, number, number, number] => {
  const r = el.getBoundingClientRect();
  return [r.left, r.top, r.width, r.height];
};

/**
 * Dibuja el cuadro actual del video en el canvas de la vista con recorte "cover" (RF-09). Lo que se ve en el
 * canvas es exactamente lo que después se recorta para leer, sin depender del object-fit del navegador.
 */
export function drawPreview(video: HTMLVideoElement, canvas: HTMLCanvasElement): void {
  if (!video.videoWidth || !canvas.clientWidth) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const [sx, sy, sw, sh] = coverCrop(video.videoWidth, video.videoHeight, canvas.clientWidth, canvas.clientHeight);
  canvas.getContext('2d')!.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
}

/** El recuadro guía en píxeles del video, con el mismo recorte con que se dibuja la vista. */
export function guideRegion(video: HTMLVideoElement, canvas: HTMLCanvasElement, guide: HTMLElement): Region {
  const crop = coverCrop(video.videoWidth, video.videoHeight, canvas.clientWidth, canvas.clientHeight);
  return guideToVideo(crop, rectOf(canvas), rectOf(guide));
}

/** Alto al que se lleva el recorte antes del OCR: los dígitos quedan de un tamaño cómodo para Tesseract. */
const TARGET_HEIGHT = 360;

/**
 * Pasadas del OCR, en orden. Medido con 19 cuadros reales de un iPhone (cadena de Aluber): el umbral global
 * (Otsu) y los grises con modo disperso no acertaron ninguno; el umbral local con modo «bloque» (psm 6)
 * acertó o quedó a 1 dígito en 8. Ver SPEC, Apéndice A.
 */
export const PASSES: { variant: Variant; psm: string }[] = [
  { variant: 'adaptive', psm: '6' },
  { variant: 'adaptive', psm: '11' },
];

/** Prepara el recorte: escala, grises y la variante. Solo para el OCR: nunca se muestra (RF-09). */
export function preprocess(source: CanvasImageSource, [x, y, w, h]: Region, variant: Variant): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const scale = Math.max(1, Math.min(4, TARGET_HEIGHT / h, 2400 / w));
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, x, y, w, h, 0, 0, canvas.width, canvas.height);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const gray = new Uint8ClampedArray(canvas.width * canvas.height);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) gray[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const out = applyVariant(gray, canvas.width, canvas.height, variant);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) d[i] = d[i + 1] = d[i + 2] = out[p];
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Guarda, entre una lectura y la siguiente, la foto más nítida de la zona guía. La vista llama a `sample` en
 * cada cuadro; el OCR toma con `take` la mejor desde la última vez. Así un temblor o un momento de desenfoque
 * no se pierde un ciclo entero de OCR (que tarda ~1 s en un teléfono).
 */
export class BestFrame {
  private probe = document.createElement('canvas');
  private best = document.createElement('canvas');
  private score = -1;
  private tick = 0;

  /** Mide la nitidez en una copia chica (barato) y, si es la mejor hasta ahora, copia la región a tamaño real. */
  sample(video: HTMLVideoElement, [x, y, w, h]: Region): void {
    if (!video.videoWidth || w < 2 || h < 2) return;
    if (this.tick++ % 2) return; // un cuadro de cada dos alcanza y deja aire al OCR
    const pw = 160;
    const ph = Math.max(8, Math.round((h * pw) / w));
    if (this.probe.width !== pw || this.probe.height !== ph) Object.assign(this.probe, { width: pw, height: ph });
    const pctx = this.probe.getContext('2d', { willReadFrequently: true })!;
    pctx.drawImage(video, x, y, w, h, 0, 0, pw, ph);
    const d = pctx.getImageData(0, 0, pw, ph).data;
    const gray = new Uint8ClampedArray(pw * ph);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) gray[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const score = sharpness(gray, pw, ph);
    if (score <= this.score) return;
    this.score = score;
    const bw = Math.max(1, Math.round(w));
    const bh = Math.max(1, Math.round(h));
    if (this.best.width !== bw || this.best.height !== bh) Object.assign(this.best, { width: bw, height: bh });
    this.best.getContext('2d')!.drawImage(video, x, y, w, h, 0, 0, bw, bh);
  }

  /** La foto más nítida desde la última llamada (o null si todavía no hay ninguna) y empieza de nuevo. */
  take(): { canvas: HTMLCanvasElement; region: Region } | null {
    if (this.score < 0) return null;
    this.score = -1;
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width: this.best.width, height: this.best.height });
    canvas.getContext('2d')!.drawImage(this.best, 0, 0);
    return { canvas, region: [0, 0, canvas.width, canvas.height] };
  }
}

/**
 * Lee una foto con todas las pasadas (PASSES) a la vez, una por worker, y suma las lecturas al acumulador
 * (PasscodeVote), que puede reconocer la carta combinando lecturas imperfectas.
 */
export async function readShot<T>(
  workers: TessWorker[],
  shot: { canvas: HTMLCanvasElement; region: Region },
  vote: PasscodeVote<T>,
  stillCurrent: () => boolean,
): Promise<{ found: PasscodeMatch<T> | null; text: string }> {
  const texts = await Promise.all(
    PASSES.map(({ variant }, i) => workers[i].recognize(preprocess(shot.canvas, shot.region, variant)).then((r) => r.data.text)),
  );
  if (!stillCurrent()) return { found: null, text: '' };
  let text = '';
  for (const t of texts) {
    text = text || t.trim();
    const found = vote.add(t);
    if (found) return { found, text: t.trim() };
  }
  return { found: null, text };
}
