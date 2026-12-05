// Preproceso de la imagen para el OCR, sobre píxeles en escala de grises. Sin DOM: se usa en el navegador
// (passcodeOcr.ts) y en Node para medir variantes con cuadros reales (ver tests/ocrPrep.test.ts).
//
// El passcode es gris oscuro sobre el marco gris de la carta, con mucho texto alrededor. Un umbral global
// (Otsu) se lo come cuando el fondo es desparejo; por eso hay una variante de umbral LOCAL (media de la vecindad).

export type Variant = 'binary' | 'gray' | 'inverted' | 'adaptive';

export function otsu(hist: number[], total: number): number {
  let sum = 0;
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 127;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const between = wB * wF * (sumB / wB - (sum - sumB) / wF) ** 2;
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

/** Umbral local: un píxel es tinta si es más oscuro que la media de su vecindad menos `offset`. */
export function adaptive(gray: Uint8ClampedArray | Uint8Array, w: number, h: number, radius: number, offset: number): Uint8ClampedArray {
  // Imagen integral para sacar la media de cada ventana en O(1).
  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x];
      integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + row;
    }
  }
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h, y + radius + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w, x + radius + 1);
      const area = (x1 - x0) * (y1 - y0);
      const sum = integral[y1 * (w + 1) + x1] - integral[y0 * (w + 1) + x1] - integral[y1 * (w + 1) + x0] + integral[y0 * (w + 1) + x0];
      out[y * w + x] = gray[y * w + x] < sum / area - offset ? 0 : 255;
    }
  }
  return out;
}

/** Aplica la variante sobre una imagen en grises y devuelve otra en grises (0..255). */
export function applyVariant(gray: Uint8ClampedArray | Uint8Array, w: number, h: number, variant: Variant): Uint8ClampedArray {
  if (variant === 'gray') return Uint8ClampedArray.from(gray);
  // Contraste estirado, vecindad chica (alto/8) y contraste 10: lo mejor de la medición con cuadros reales
  // (estirar antes duplicó los cuadros leídos con la luz de una mesa común, sin lecturas equivocadas).
  if (variant === 'adaptive') return adaptive(stretch(gray), w, h, Math.max(4, Math.round(h / 8)), 10);
  const hist = new Array<number>(256).fill(0);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const t = otsu(hist, gray.length);
  const out = new Uint8ClampedArray(gray.length);
  for (let i = 0; i < gray.length; i++) out[i] = gray[i] > t !== (variant === 'inverted') ? 255 : 0;
  return out;
}

/**
 * Nitidez de una imagen en grises: energía media del Laplaciano. Una foto movida o desenfocada da un valor
 * bajo. Se usa para leer el cuadro más nítido de los últimos instantes en vez del último (passcodeOcr.ts).
 */
export function sharpness(gray: Uint8ClampedArray | Uint8Array, w: number, h: number): number {
  let sum = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
      sum += lap * lap;
      n++;
    }
  }
  return n ? sum / n : 0;
}

/**
 * Estira el contraste: el percentil `lo` pasa a negro y el `hi` a blanco. Con poca luz los dígitos quedan
 * apenas más oscuros que el fondo; estirado, el umbral local los separa mejor.
 */
export function stretch(gray: Uint8ClampedArray | Uint8Array, lo = 0.02, hi = 0.98): Uint8ClampedArray {
  const hist = new Array<number>(256).fill(0);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const at = (q: number) => {
    let acc = 0;
    const target = q * gray.length;
    for (let v = 0; v < 256; v++) if ((acc += hist[v]) >= target) return v;
    return 255;
  };
  const a = at(lo);
  const b = Math.max(a + 1, at(hi));
  const out = new Uint8ClampedArray(gray.length);
  for (let i = 0; i < gray.length; i++) out[i] = ((gray[i] - a) * 255) / (b - a);
  return out;
}
