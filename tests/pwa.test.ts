import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { tesseractFiles } from '../scripts/ocr/tesseractAssetsPlugin.ts';
import { ROOT } from './helpers.ts';

describe('PWA y modo sin conexión', () => {
  it('Tesseract se sirve desde la app: existen todos los archivos que se copian a /tesseract/', () => {
    const files = tesseractFiles();
    expect(Object.keys(files)).toContain('lang/eng.traineddata.gz');
    for (const [rel, file] of Object.entries(files)) expect(existsSync(file), rel).toBe(true);
  });
  it('el OCR ya no pide nada a un CDN', () => {
    const src = readFileSync(path.join(ROOT, 'src/ocr/passcodeOcr.ts'), 'utf8');
    expect(src).not.toMatch(/jsdelivr|unpkg|cdn\./i);
  });
  it('los íconos del manifest existen', () => {
    for (const f of ['icon-192.png', 'icon-512.png', 'maskable-512.png', 'apple-touch-icon.png', 'icon.svg'])
      expect(existsSync(path.join(ROOT, 'public/icons', f)), f).toBe(true);
  });
});
