import { describe, expect, it } from 'vitest';
import { coverCrop, guideToVideo } from '../src/core/geometry.ts';

describe('vista de cámara (RF-09)', () => {
  it('cover: un video vertical 3:4 en una vista ancha recorta arriba y abajo, sin barras', () => {
    // video 1440×1920 en una vista de 366×262 (como en el iPhone)
    const [sx, sy, sw, sh] = coverCrop(1440, 1920, 366, 262);
    expect(sx).toBe(0);
    expect(sw).toBe(1440);
    expect(sh).toBeCloseTo((1440 * 262) / 366, 6);
    expect(sy).toBeCloseTo((1920 - sh) / 2, 6);
  });

  it('el recuadro guía cae en la misma zona del video que se ve en pantalla', () => {
    const view: [number, number, number, number] = [10, 100, 366, 262];
    const crop = coverCrop(1440, 1920, view[2], view[3]);
    // guía: 50 % del ancho, centrada, 48 px de alto
    const guide: [number, number, number, number] = [10 + 91.5, 100 + 107, 183, 48];
    const [x, y, w, h] = guideToVideo(crop, view, guide);
    expect(x).toBeCloseTo(360, 0); // 25 % de 1440
    expect(w).toBeCloseTo(720, 0); // 50 % de 1440
    expect(x + w / 2).toBeCloseTo(720, 0); // centrada
    expect(y + h / 2).toBeCloseTo(960, 0); // centro vertical del video
    expect(h / w).toBeCloseTo(48 / 183, 6); // misma proporción que en pantalla: sin deformar
  });
});
