# AGENTS.md: convenciones para quien edite este repositorio (persona o LLM)

Proyecto: asistente de interacciones de Yu-Gi-Oh! TCG. Arma un prompt completo sobre una carta o una cadena para pegarlo en un LLM. **La app no decide rulings.**

## Antes de tocar nada

1. Leé `SPEC.md`. Es la fuente de verdad. Las palabras MUST, SHOULD y MAY van según RFC 2119.
2. Todo cambio de comportamiento actualiza `SPEC.md` en el mismo cambio (RDOC-03). Si te desviás de la spec, anotalo en el Apéndice A.
3. Interfaz y textos para el usuario, en **español**. Términos del juego en inglés (Chain Link, Spell Speed, Trigger Effect, GY, Set…). Código y comentarios técnicos pueden ir en español o inglés, pero sé consistente con el archivo.

## Comandos

```bash
npm install
npm run db:build:fixture   # base de PRUEBA (sin red)
npm run db:build           # base real, desde la API de YGOPRODeck (necesita internet)
npm run db:update          # regenera solo si cambió la versión (-- --force para forzar)
npm run db:validate        # falla si la base no sirve
npm test                   # vitest
npm run typecheck
npm run dev                # http://localhost:5173
npm run dev:phone          # HTTPS en la red local, para la cámara del teléfono
npm run build
npm run e2e                # recorrido en navegador; ver cabecera de e2e/aluber.cjs
npm run images:fetch       # llena data/.cache/images (las copia el build, para GitHub Pages)
```

Antes de dar algo por terminado: `npm run typecheck && npm test && npm run build`.

## Mapa del código

| Ruta | Qué hay |
|---|---|
| `scripts/images/` | Plugin de Vite: caché local de imágenes de cartas (RD-05), copia al build y `fetchAll.ts` |
| `scripts/ocr/` | Plugin de Vite: sirve Tesseract.js, su core y el modelo desde `/tesseract/` (nada de CDN, para el modo sin conexión) |
| `vite.config.ts` | PWA (`vite-plugin-pwa`): manifest, precache y caché de base, Tesseract e imágenes (SPEC A.8) |
| `.github/workflows/pages.yml` | Publicación en GitHub Pages al hacer push a `main` |
| `scripts/db/` | `build.ts`, `update.ts`, `validate.ts` y `lib/` (API, esquema, separador de efectos, validación) |
| `rules/*.md` | Un archivo por concepto de ruling (ver `rules/README.md`) |
| `data/manual-effects.json` | Correcciones manuales de efectos por passcode (RS-04) |
| `data/fixtures/` | Fixture de prueba en formato API v7. **No es la base real** |
| `src/core/` | Lógica pura: tipos, búsqueda, escenario (costo/objetivo/contexto), reglas de activación, historial, **generador de prompt** |
| `src/db/cardsDb.ts` | Lectura de la SQLite con sql.js (navegador y Node) |
| `src/ocr/` | Lectura del passcode con Tesseract.js |
| `src/ui/` | React. Solo presentación y orquestación: mesa (`ChainBoard`, con arrastre), hoja por carta (`LinkSheet`), asistente (`Wizard`, pasos en `src/core/wizard.ts`), historial (`HistorySheet`), iconos propios (`icons.tsx`), aviso de versión nueva de la PWA (`UpdateBanner`) |
| `tests/` | Vitest. `tests/golden/` guarda los prompts de la sección 6 |

## Reglas que no se rompen

- **`src/core/` es puro** (RP-05): sin React, sin DOM, sin `Date`, sin azar, sin red. Mismo escenario, mismo prompt (RP-01). Si necesitás un id o una hora, pasalo como parámetro.
- **No inventes texto de cartas.** Los textos vienen de la base generada. Si necesitás un texto para un test, usá el fixture y no lo presentes como oficial.
- **Lo supuesto se ve y se marca** (RF-14): todo valor que la app completa sola es `assumed: true`, se muestra «(supuesto)» en pantalla y en el prompt. Nunca completes sola el objetivo ni el costo (RF-36). Lo inferido de los textos se marca «(inferida)» (RD-12).
- **Nada bloquea la carga** (RF-25, RF-23): los avisos y pendientes informan, el usuario puede copiar igual.
- **Rulings:** todo concepto nuevo entra como `estado: borrador` con `fuente` y `licencia` (RC-06, RC-07). Solo se pasa a `revisado` tras verificarlo en Konami o Yugipedia. No pegues texto copiado de foros, videos ni de fuentes sin licencia clara: resumí con palabras propias y enlazá. Los comentarios `<!-- -->` en un `.md` son notas y no llegan al prompt.
- **Usá «yo» y «oponente»** en todo el prompt y en los rulings (RP-04). Nada de «rival», «jugador 1»…
- **Imágenes:** no se enlazan en caliente (RD-05). Se piden a `/card-img/...`, que el plugin `scripts/images/cardImagesPlugin.ts` descarga una vez y cachea en `data/.cache/images`. Siempre tiene que haber respaldo visual sin imagen (marco CSS en `CardArt`).
- **Privacidad:** las imágenes de la cámara no salen del dispositivo (RNF-04). No guardes API keys en el código (RNF-06).
- **Sin conexión (RNF-01):** no agregues recursos de un CDN. Todo lo que la app usa se sirve desde la propia app, así el service worker lo puede guardar.
- **Base separada de los datos del usuario** (RD-06): escenario en curso y preferencias en IndexedDB (`src/storage.ts`), historial en localStorage (`src/history.ts`), nunca dentro de `cards.sqlite`. Si cambia la forma del escenario, actualizá `migrateScenario` para no perder lo guardado.
- **La base se genera, no se edita a mano.** Para corregir un efecto mal inferido: `data/manual-effects.json` y `npm run db:build`.
- Los tests no usan red. Si cambia el formato del prompt, revisá el diff de `tests/golden/*.txt` a mano y regeneralos con `UPDATE_GOLDEN=1 npm test`.

## Receta: agregar un concepto de ruling

1. Creá `rules/NN-nombre.md` con el frontmatter de `rules/README.md` y `estado: borrador`.
2. Elegí una `activacion` determinista (si falta una condición, agregala en `src/core/concepts.ts`, documentala en `rules/README.md` y sumá un test en `tests/concepts.test.ts`).
3. `npm run db:build:fixture && npm test`. Si el concepto cambia el prompt de la sección 6, actualizá los golden.

## Receta: corregir cómo se separa el efecto de una carta

1. Si es un patrón general, arreglá `scripts/db/lib/effects.ts` y agregá el caso a `tests/effects.test.ts`.
2. Si es solo esa carta, agregá su passcode a `data/manual-effects.json` (la lista reemplaza todos los efectos automáticos de esa carta).
3. Regenerá la base.

## Qué no hacer sin preguntar

- Cambiar el stack (React + Vite + TypeScript, sql.js, Tesseract.js) o el formato de la plantilla del prompt (sección 5).
- Marcar un ruling como `revisado` sin fuente.
- Publicar la app como producto oficial de Konami o con fines comerciales (RNF-07).
