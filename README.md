# Asistente de interacciones Yu-Gi-Oh! (TCG)

App web para el celular: escaneás cartas (passcode) o las buscás por nombre, armás una carta o una cadena, y copiás un **prompt completo** para pegarlo en un LLM. **La app no decide rulings**: solo arma el contexto (estado del duelo, cadena, texto de las cartas y reglas aplicables).

> Proyecto no oficial, sin fines comerciales, sin relación con Konami. Los datos de cartas vienen de la API de YGOPRODeck.

## Qué incluye este primer slice

- `db:build`, `db:update`, `db:validate`: generan y validan la base SQLite de cartas y reglas.
- Front React + Vite: escaneo por cámara (OCR del passcode) o buscador por nombre/passcode.
- **Modo Carta** y **Modo Cadena** (escaneás primero, editás después).
- Prompt determinista, con opción **Incluir borradores** para las reglas.
- Estado guardado en el dispositivo (IndexedDB) e **historial** de consultas (localStorage).
- Publicación en **GitHub Pages** con GitHub Actions al hacer merge en `main`.
- **PWA:** se instala en el teléfono y funciona sin conexión (base, OCR e imágenes ya vistas).

Fuera de este slice: guardar mazos, enlaces a rulings por carta. Ver `SPEC.md` (Apéndice A).

## Requisitos

- Node `^22.12` o superior (Vite 8 y Vitest 5 lo exigen).
- Internet para `db:build`. Tesseract.js viene de npm y la app lo sirve sola (`/tesseract/`).

## Primeros pasos

Con el Makefile (`make help` lista todo):

```bash
make setup && make db && make dev
```

O a mano:

```bash
npm install
npm run db:build        # genera public/cards.sqlite desde la API de YGOPRODeck
npm run db:validate     # debe terminar sin errores
npm run dev             # http://localhost:5173
```

**Importante:** el zip trae en `public/cards.sqlite` una base de **PRUEBA** (6 cartas, generada desde `data/fixtures/`). Sirve para probar el código, no para juzgar rulings. Corré `npm run db:build` para tener la base real; el pie de la app muestra qué versión estás usando.

### Base de datos

| Comando | Qué hace |
|---|---|
| `npm run db:build` | Baja todas las cartas, infiere efectos, carga `rules/*.md`, valida y recién entonces reemplaza `public/cards.sqlite` |
| `npm run db:update` | Regenera solo si cambió la versión de la API (`-- --force` para forzar) |
| `npm run db:validate` | Revisa la base actual |
| `npm run db:build:fixture` | Base de prueba sin red |

Opciones de `db:build`: `--from-file <json>`, `--source api|fixture`, `--use-cache`, `--out <ruta>`, `--force`. Si la validación falla, la base anterior no se toca.

Las correcciones manuales de efectos van en `data/manual-effects.json`.

### Probar con el celular

La cámara exige HTTPS:

```bash
npm run dev:phone
```

Abrí la URL `https://<ip-de-tu-compu>:5173` desde el teléfono (misma red Wi‑Fi). El certificado es autofirmado: el navegador va a mostrar una advertencia y hay que aceptarla.

## Uso

1. **Cargar cartas:** abajo están solo el botón redondo de cámara y el buscador. Con la cámara, apuntá el recuadro verde al passcode (8 dígitos abajo a la izquierda, con la carta a unos 15 cm) y confirmá con un toque. También podés escribir el nombre o el passcode.
2. **Mesa:** en Modo Cadena cada carta es el Chain Link siguiente y se ve en zigzag con su número, quién la controla, un icono de desde dónde se activó y, en miniatura, sus cartas de costo y objetivo. **Mantené apretada una carta y arrastrala** para cambiar el orden. Tocá una carta para ver su nivel y editar controlador, efecto, desde dónde se activó (iconos de zona), objetivo y costo (una o varias cartas: de otro link, del contexto o con «Agregar la carta del costo», que abre la cámara y el buscador y vuelve al terminar) y columna. Lo que la app completa sola figura como *(supuesto)*; nunca elige sola las cartas del objetivo ni del costo.
   Debajo de la cadena, **Otras cartas** guarda cartas de contexto (de quién son y dónde están); van al prompt en «Otras cartas relevantes».
3. **Armar prompt:** el asistente pregunta link por link solo lo que falta o lo que la app supuso, después el momento del duelo, otros datos y la pregunta. Cada paso se puede saltar, y «Ver prompt» salta al final.
4. **Pantalla final:** la cadena en orden de resolución, «Incluir borradores» (apagado por defecto: entran solo los rulings revisados), la vista previa y **Copiar prompt**.
5. **Estado del duelo:** también se cambia tocando el chip «Mi turno · Main 1» de arriba.
6. **Historial** (icono del reloj): cada prompt copiado queda en «Últimas 10»; con «Guardar consulta…» la guardás con nombre. Se abren **bloqueadas**: «Desbloquear» para editar, y la app pregunta antes de reemplazar la versión guardada.

**Imágenes:** con `npm run dev`, `dev:phone` o `preview`, el servidor descarga cada imagen de YGOPRODeck la primera vez, la guarda en `data/.cache/images` y la sirve desde ahí (RD-05). `npm run build` copia a `dist/` las que haya en esa caché; `npm run images:fetch` (o `make images`) baja las chicas de todas las cartas. Las que falten se ven como un marco de carta dibujado con CSS.

## Publicar en GitHub Pages

El workflow `.github/workflows/pages.yml` genera la base real, baja imágenes, hace el build y publica en cada push a `main` (también a mano desde Actions y los lunes, para traer cartas nuevas).

1. Instalá y logueate en [GitHub CLI](https://cli.github.com/): `gh auth login`.
2. `make github` (o `make github REPO=otro-nombre`): inicializa git si hace falta, crea el repositorio **público** (Pages gratis lo exige), sube `main` y activa Pages con fuente «GitHub Actions».
   A mano: crear el repo, `git push -u origin main` y en **Settings → Pages → Source** elegir **GitHub Actions**.
3. Mirá la corrida en la pestaña **Actions**. El sitio queda en `https://<usuario>.github.io/<repo>/`; con HTTPS la cámara del teléfono anda sin advertencias.

La primera corrida no alcanza a bajar todas las imágenes (~14.000, tope de 20 minutos); se guardan en la caché de Actions y las siguientes completan el resto. Para ver localmente un build igual al publicado: `make pages-preview`.

### Instalar como app (PWA)

Abrí el sitio publicado en el teléfono:

- **iPhone (Safari):** Compartir → **Agregar a pantalla de inicio**.
- **Android (Chrome):** **Instalar app** (aparece solo, o en el menú ⋮).

La primera visita deja guardadas la app y la base de cartas; Tesseract se guarda la primera vez que abrís la cámara. Desde ahí funciona sin conexión. Cuando se publica una versión nueva aparece «Hay una versión nueva · Actualizar». En `npm run dev` no hay service worker: para probar la PWA usá `npm run build && npm run preview`.

### Caso de prueba: cadena de Aluber

CL1 Aluber the Jester of Despia (yo) → CL2 Infinite Impermanence (oponente, objetivo CL1) → CL3 The Fallen & The Virtuous (yo, objetivo CL1 en el caso principal, CL2 en la variante). Los prompts exactos están en `tests/golden/aluber-principal.txt` y `tests/golden/aluber-variante.txt`; son los que se pegan en el LLM para comprobar los resultados esperados de la sección 6 de `SPEC.md`.

## Tests y verificación

```bash
npm run typecheck
npm test
npm run build
npm run e2e   # opcional, necesita Playwright (ver cabecera de e2e/aluber.cjs)
```

`UPDATE_GOLDEN=1 npm test` regenera los prompts de referencia (revisá el diff antes).

## Estructura

```
SPEC.md           especificación + Apéndice A (decisiones del slice)
AGENTS.md         convenciones para quien edite (persona o LLM)
rules/            un .md por concepto de ruling (revisados contra Yugipedia o borradores)
data/             fixture de prueba y correcciones manuales
scripts/db/       build, update, validate
src/core/         lógica pura, incluido el generador de prompt
src/db, src/ocr   lectura de SQLite (sql.js) y OCR (Tesseract.js)
scripts/ocr/      sirve Tesseract desde la app (/tesseract/), para el modo sin conexión
public/icons/     íconos de la PWA (icon.svg es la fuente)
src/ui            React
tests/            vitest + golden
scripts/images/   caché local de imágenes (plugin de Vite) y descarga para publicar
.github/          workflow de GitHub Pages
e2e/              recorrido en navegador
```

## Límites conocidos

- El OCR real en la app solo se probó con pocas cartas en un iPhone (en el E2E se simula).
- Los textos del fixture no están verificados contra el texto oficial.
- Seis rulings están revisados contra Yugipedia (cadenas, Spell Speeds, PSCT en dos partes, Target, SEGOC, «When» vs «If»). Los demás siguen como borradores y falta revisarlos.
- La PWA (instalación y modo sin conexión) se probó en el navegador de escritorio, todavía no instalada en el teléfono.
