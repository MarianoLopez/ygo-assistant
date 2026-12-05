import { useEffect, useState } from 'react';

// Service worker de la PWA (vite-plugin-pwa, registerType 'prompt'). La versión nueva no se aplica sola, para no
// recargar la página en medio de una cadena: se avisa y se aplica al tocar «Actualizar» (o al volver a abrir la app).
// En desarrollo el módulo virtual no registra nada.
type Update = (reload?: boolean) => Promise<void>;
let started: Promise<Update> | null = null;

/**
 * La primera vez, la base se descargó antes de que el service worker controlara la página, así que no quedó
 * guardada para usarla sin conexión. Se vuelve a pedir ya con el service worker al mando: el navegador la
 * revalida (304, sin bajarla de nuevo) y el service worker la guarda.
 */
function warmCardsDb() {
  const go = () => fetch(`${import.meta.env.BASE_URL}cards.sqlite`, { cache: 'no-cache' }).catch(() => {});
  if (navigator.serviceWorker.controller) go();
  else navigator.serviceWorker.addEventListener('controllerchange', go, { once: true });
}

export function UpdateBanner() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [update, setUpdate] = useState<Update | null>(null);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    // Una sola vez aunque StrictMode monte dos veces el efecto.
    started ??= import('virtual:pwa-register').then(({ registerSW }) =>
      registerSW({
        onNeedRefresh: () => window.dispatchEvent(new Event('pwa:need-refresh')),
        onOfflineReady: () => {
          warmCardsDb();
          window.dispatchEvent(new Event('pwa:offline-ready'));
        },
      }),
    );
    const onNeed = () => setNeedRefresh(true);
    const onReady = () => setOfflineReady(true);
    window.addEventListener('pwa:need-refresh', onNeed);
    window.addEventListener('pwa:offline-ready', onReady);
    started.then((fn) => setUpdate(() => fn)).catch(() => {});
    return () => {
      window.removeEventListener('pwa:need-refresh', onNeed);
      window.removeEventListener('pwa:offline-ready', onReady);
    };
  }, []);

  useEffect(() => {
    if (!offlineReady) return;
    const t = setTimeout(() => setOfflineReady(false), 5000);
    return () => clearTimeout(t);
  }, [offlineReady]);

  if (needRefresh)
    return (
      <div className="pwa-banner" role="status">
        <span>Hay una versión nueva de la app.</span>
        <button className="primary" onClick={() => update?.(true)} disabled={!update}>
          Actualizar
        </button>
        <button onClick={() => setNeedRefresh(false)} aria-label="Después">
          Después
        </button>
      </div>
    );
  if (offlineReady)
    return (
      <div className="pwa-banner ok" role="status">
        <span>Lista para usar sin conexión.</span>
      </div>
    );
  return null;
}
