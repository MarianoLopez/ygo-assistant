// Geometría de la vista de cámara (RF-09: el recuadro guía marca exactamente la zona que se lee).
// La vista se dibuja en un <canvas> con un recorte tipo "cover" calculado acá, en vez de confiar en el
// object-fit del <video> (Safari de iPhone lo ignoró y mostró el video con barras negras, así que la zona
// leída no coincidía con el recuadro). Módulo puro (RP-05).

/** [x, y, ancho, alto] */
export type Rect = [x: number, y: number, w: number, h: number];

/** Parte del cuadro de video (vw × vh) que llena una vista de cw × ch sin deformar ni dejar barras. */
export function coverCrop(vw: number, vh: number, cw: number, ch: number): Rect {
  const scale = Math.max(cw / vw, ch / vh);
  const sw = cw / scale;
  const sh = ch / scale;
  return [(vw - sw) / 2, (vh - sh) / 2, sw, sh];
}

/**
 * Pasa el recuadro guía (coordenadas de pantalla) a píxeles del video, usando el mismo recorte con el que
 * se dibujó la vista. `view` y `guide` son rectángulos de pantalla (getBoundingClientRect).
 */
export function guideToVideo(crop: Rect, view: Rect, guide: Rect): Rect {
  const [sx, sy, sw, sh] = crop;
  const [vx, vy, vw, vh] = view;
  const [gx, gy, gw, gh] = guide;
  const kx = sw / vw;
  const ky = sh / vh;
  return [sx + (gx - vx) * kx, sy + (gy - vy) * ky, gw * kx, gh * ky];
}
