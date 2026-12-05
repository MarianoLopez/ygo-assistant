import { describe, expect, it } from 'vitest';
import { adaptive, sharpness, stretch } from '../src/ocr/prep.ts';

// Imagen sintética: fondo gris con una barra vertical más oscura (un "dígito").
function bar(w: number, h: number, bg: number, ink: number, blur = 0): Uint8ClampedArray {
  const img = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = Math.abs(x - w / 2); // distancia al centro de la barra
      const t = blur ? Math.min(1, Math.max(0, (d - 2) / blur)) : d < 3 ? 0 : 1;
      img[y * w + x] = ink + (bg - ink) * t;
    }
  return img;
}

describe('preproceso del OCR', () => {
  it('sharpness: un borde nítido mide más que uno borroso', () => {
    expect(sharpness(bar(40, 20, 160, 100), 40, 20)).toBeGreaterThan(sharpness(bar(40, 20, 160, 100, 6), 40, 20));
    expect(sharpness(new Uint8ClampedArray(400).fill(128), 20, 20)).toBe(0);
  });

  it('stretch: con poca luz lleva el rango a 0..255 sin cambiar el orden', () => {
    const dim = bar(40, 20, 70, 50); // dígito apenas más oscuro que el fondo
    const out = stretch(dim);
    expect(Math.min(...out)).toBe(0);
    expect(Math.max(...out)).toBe(255);
    expect(out[10 * 40 + 20]).toBeLessThan(out[10 * 40 + 2]); // la tinta sigue más oscura
  });

  it('con poca luz, estirar antes del umbral local recupera el dígito', () => {
    const dim = bar(40, 20, 70, 63); // 7 niveles de diferencia: menos que el contraste pedido (10)
    const ink = (img: Uint8ClampedArray) => img.filter((v) => v === 0).length;
    expect(ink(adaptive(dim, 40, 20, 4, 10))).toBe(0);
    expect(ink(adaptive(stretch(dim), 40, 20, 4, 10))).toBeGreaterThan(0);
  });
});
