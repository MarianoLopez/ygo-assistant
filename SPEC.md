> Exportada del doc «Especificación: asistente de interacciones Yu-Gi-Oh!» (rev. 25, 2 de diciembre de 2026). Es la fuente de verdad del comportamiento (RDOC-03): todo cambio de comportamiento actualiza este archivo en el mismo cambio. Las decisiones y desvíos de la implementación están en el **Apéndice A**.

# Especificación: asistente de interacciones Yu-Gi-Oh!

2026-12-02 · @mariano

## 1. Propósito y alcance

La app arma, durante un duelo, un prompt completo y preciso sobre una interacción de cartas, listo para pegar en cualquier LLM. En la v1 la app **no decide rulings**: junta el contexto y lo exporta.

| Dentro de la v1 | Fuera de la v1 |
|---|---|
| Buscar por nombre y escanear con cámara | Llamada directa a un LLM con token |
| Consulta de una carta o de una cadena | Motor de reglas que resuelva la cadena |
| Estado del duelo y prompt copiable | Cuentas, sincronización, deck builder |
| Funcionamiento offline | Publicación en tiendas |

Las palabras MUST, MUST NOT, SHOULD, SHOULD NOT y MAY se interpretan según [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119), solo cuando van en mayúsculas. Equivalen a: obligatorio, prohibido, recomendado, desaconsejado y opcional.

## 2. Flujos y requisitos funcionales

Hay dos modos, **Carta** (una pregunta libre sobre 1 o más cartas) y **Cadena** (varios chain links), y ambos terminan en el botón Copiar. Cargar una cadena de 3 links SHOULD tomar menos de 60 segundos, porque se usa en medio de un duelo.

### Recorrido principal

Al abrir la app se elige el modo, y la cámara es la entrada principal en ambos.

| Paso | Modo Carta | Modo Cadena |
|---|---|---|
| 1 | Escanear una carta | Escanear la carta del link 1 |
| 2 | Agregar más cartas, si hace falta | Seguir escaneando: cada carta es el link siguiente |
| 3 | Tocar «Armar prompt»: el asistente pregunta el estado y la pregunta | Tocar una carta para corregirla, o tocar «Armar prompt»: el asistente pregunta link por link lo que falta o se supuso |
| 4 | Copiar el prompt | Ver la cadena en orden de resolución y copiar el prompt |

- **RF-26** El número de chain link MUST asignarse solo, según el orden de carga, y MUST poder reordenarse. En la mesa SHOULD poder reordenarse arrastrando la carta (mantener apretada y mover).
- **RF-27** El turno y la fase SHOULD venir precargados (mi turno, Main 1) y cambiarse con un toque.
- **RF-28** Antes de copiar, la app SHOULD ofrecer agregar otras cartas boca arriba que puedan afectar la jugada.
- **RF-29** Si no se puede separar o elegir el efecto, el usuario MUST poder marcar "no sé" y seguir con el texto completo.
- **RF-34** El escenario en curso MUST conservarse al salir de la app, hasta tocar "Nuevo".
- **RF-35** En Modo Cadena la cámara MUST quedar abierta entre escaneos. Cada carta confirmada (RF-04, con un solo toque y sin salir de la cámara) MUST agregarse como el link siguiente, sin pedir más datos en ese momento.
- **RF-36** Cada link nuevo SHOULD traer valores probables: controlador alternado (el link 1 es del jugador del turno); zona según el tipo (monstruo en campo, Spell desde la mano, Trap colocada en el campo); efecto elegido si la carta tiene uno solo. La app MUST NOT completar sola el objetivo ni el costo.
- **RF-37** Al tocar un link o una carta, la app MUST permitir editar controlador, efecto, zona, si estaba Set, costo, objetivo y columna, además de mover o borrar el link.
- **RF-38** Cada link MUST mostrar a la vista sus valores supuestos y sus datos pendientes (por ejemplo, objetivo o efecto sin elegir).
- **RF-39** La app SHOULD ofrecer un asistente «Armar prompt» que pregunte, link por link, solo lo que falta o lo que la app supuso: controladores, efecto, desde dónde se activó (y si estaba Set), objetivo si el efecto apunta, costo si el texto lo indica y columna si el texto la menciona y la carta pudo estar Set; luego el estado del duelo, otros datos y la pregunta. Cada paso MUST poder saltarse, y el asistente MUST terminar en la cadena en orden de resolución con el botón Copiar. Tocar una opción la confirma: deja de ser «(supuesto)».
- **RF-40** La pantalla principal SHOULD mostrar las cartas (imagen o, si no hay, un marco según el tipo) y la cadena de forma visual, con el número de link a la vista y quién controla cada carta. La entrada queda reducida a la cámara y el buscador.
- **RF-41** Desde dónde se activó un link y dónde está o estaba una carta SHOULD elegirse con iconos de zona: mano, Cementerio, desterrada (boca arriba o abajo), Deck, Extra Deck (boca abajo o arriba), campo y sus zonas (Monstruos, Magias y Trampas, Campo, Péndulo, material Xyz); para Spell/Trap, Set o boca arriba.
- **RF-42** El costo y el objetivo de un link MAY ser varias cartas, cada una con quién la controla, dónde estaba y, si es costo, adónde fue (por ejemplo, Extra Deck → GY). Se suman con la cámara o el buscador desde la hoja del link o desde el asistente, y luego se vuelve a donde se estaba. En la mesa, cada link SHOULD mostrar en miniatura hasta 3 cartas de costo y 3 de objetivo; el resto se ve en la hoja. Los datos de esas cartas que la app deduzca del texto MUST ir marcados «(supuesto)»; la app sigue sin elegir sola qué cartas son (RF-36).
- **RF-43** Debajo de la cadena SHOULD haber una sección «Otras cartas» para cartas de contexto (de quién son y dónde están), que van al prompt en «Otras cartas relevantes» con su texto completo. Esas cartas MAY sumarse con un toque como costo u objetivo de un link.
- **RF-44** Cada vez que se copia un prompt, la consulta MUST quedar en el historial (las últimas 10). El usuario MAY guardarla con nombre, aparte, y renombrarla o borrarla. Las consultas del historial MUST abrirse bloqueadas (se ven y se copian, no se editan); para editar, el usuario las desbloquea, y la app MUST preguntar antes de reemplazar la versión guardada (también si sale con cambios sin guardar).
- **RF-45** Cada carta de la mesa SHOULD llevar un icono que indique su movimiento: desde dónde se activó el link (o si estaba Set), adónde fue cada carta de costo y cuáles son objetivos, para poder leer la jugada mirando la cadena.
- **RF-46** La hoja de una carta SHOULD mostrar su Level (estrellas), Rank o Link, y su ATK/DEF.

### Búsqueda y escaneo

- **RF-01** La app MUST buscar cartas por nombre parcial (tipo `%like%`), ignorando mayúsculas, acentos y signos.
- **RF-02** La app MUST identificar cartas con la cámara, procesando la imagen en el dispositivo.
- **RF-03** El escaneo MUST intentar primero el passcode (número de 8 dígitos abajo a la izquierda) y SHOULD usar el nombre como respaldo.
- **RF-04** La app MUST pedir confirmación de la carta reconocida antes de agregarla.
- **RF-05** Las cartas usadas recientemente SHOULD aparecer primero. El usuario MAY guardar su mazo como acceso rápido.
- **RF-06** La búsqueda MUST mostrar sugerencias mientras se escribe, desde 2 caracteres. Cada palabra puede aparecer en cualquier parte y orden ("jest alub" encuentra a Aluber).
- **RF-07** Cada sugerencia SHOULD mostrar tipo y atributo para distinguir nombres parecidos.
- **RF-08** Si el escaneo falla, la app MUST ofrecer la búsqueda por nombre en la misma pantalla.
- **RF-09** La vista de cámara MUST verse completa sin scrollear, y el recuadro guía MUST marcar exactamente la zona que se lee. El usuario MUST NOT depender de una vista procesada para apuntar.

### Estado del duelo

- **RF-10** El usuario MUST indicar de quién es el turno y la fase: Draw, Standby, Main 1, Battle, Main 2 o End.
- **RF-11** En Battle Phase la app MUST permitir indicar el step, incluido Damage Step.
- **RF-12** La app MUST permitir anotar efectos ya usados este turno (para los "once per turn").
- **RF-13** La app MAY registrar otras cartas relevantes en campo, GY, mano o desterradas.
- **RF-14** Todo dato no cargado MUST figurar como "no especificado". La app MUST NOT presentar como confirmado un valor que el usuario no cargó ni confirmó: los valores por defecto (RF-27, RF-36) MUST verse en pantalla y MUST ir marcados como "(supuesto)" en el prompt.

### Constructor de cadena

- **RF-20** El usuario MUST poder agregar, editar, reordenar y borrar chain links numerados desde 1.
- **RF-21** Cada link MUST registrar: carta, controlador (yo u oponente) y efecto elegido.
- **RF-22** Cada link MUST registrar desde dónde se activa (mano, campo, GY, etc.) y, para Spell/Trap, si estaba Set.
- **RF-23** Si el efecto dice "target" antes del `;`, la app MUST marcar el link como pendiente y pedir el objetivo antes de copiar. El objetivo puede ser una carta de otro link o del campo. El usuario MAY copiar igual, y el objetivo figura como "no especificado".
- **RF-24** La app SHOULD pedir el costo pagado cuando el texto lo tiene, y la columna cuando una carta depende de ella.
- **RF-25** La app SHOULD advertir inconsistencias evidentes (por ejemplo, Spell Speed 1 como link 2 sin ser triggers simultáneos). MUST NOT bloquear la carga.

### Consulta y exportación

- **RF-30** El usuario MUST poder escribir una pregunta libre o elegir una sugerida: "¿Es válida la cadena?", "¿Cómo resuelve?", "¿Qué pasa con el efecto de X?".
- **RF-31** El botón **Copiar** MUST llevar al portapapeles el prompt completo de la sección 5.
- **RF-32** La app SHOULD mostrar una vista previa y MAY ofrecer el menú Compartir del sistema.
- **RF-33** La app SHOULD conservar el escenario para hacer otra pregunta sin recargarlo.

## 3. Datos de cartas

La app trae su propia SQLite, **generada de cero** por un script a partir de la [API v7 de YGOPRODeck](https://ygoprodeck.com/api-guide/). La tabla `card_cache` de `card-tag-main` no se reutiliza: según las columnas que pasaste, le faltan frameType, arquetipo, escala, datos Link y artes alternativos.

| Tabla | Contenido |
|---|---|
| `cards` | passcode, nombre, tipo, frameType, race (incluye Quick-Play, Counter, etc.), atributo, ATK, DEF, level/rank, link, escala, arquetipo, texto original |
| `card_passcodes` | passcodes de artes alternativos → carta |
| `card_effects` | carta, orden, texto, categoría, spell speed, usa target, costo, límite por turno, origen (automático o manual) |
| `concepts` | id, título, texto del ruling, fuente, versión |
| `scenarios` | escenario en curso (IndexedDB) e historial de consultas (localStorage), ver RD-06 |
| `meta` | versión y fecha de la base |

### Requisitos de datos

- **RD-01** El texto en inglés MUST ser la referencia en el prompt, porque los rulings dependen de la redacción exacta.
- **RD-02** El script MUST descargar todo y guardarlo localmente. La API limita a 20 requests por segundo y bloquea 1 hora al excederlo.
- **RD-03** El script SHOULD consultar `checkDBVer.php` y actualizar solo si cambió la versión.
- **RD-04** La app MAY consultar la API cuando una carta no está en la base, y MUST guardar el resultado.
- **RD-05** Las imágenes MUST NOT enlazarse en caliente. Si se muestran, MUST descargarse una vez y cachearse.
- **RD-06** Escenarios y correcciones manuales MUST guardarse aparte de la base de cartas (IndexedDB para el escenario en curso, localStorage para el historial de RF-44), para que una actualización no los borre.
- **RD-07** La base MUST limitarse a cartas TCG (`format=tcg`) y las reglas a las de TCG.

### Scripts de la base

La base se crea desde cero y se puede regenerar en cualquier momento con scripts versionados en el repositorio.

- **RS-01** `db:build` MUST generar la base completa desde la API, sin depender de bases anteriores.
- **RS-02** `db:update` MUST comparar la versión con `checkDBVer.php` y regenerar solo si cambió. MUST permitir forzarlo.
- **RS-03** `db:validate` MUST fallar si la cantidad de cartas cae, faltan campos obligatorios o no están las cartas de la sección 6. En ese caso MUST NOT publicarse.
- **RS-04** Las correcciones manuales de efectos del repositorio MUST aplicarse después de cada generación.
- **RS-05** El `README.md` MUST explicar cómo correr cada script.
- **RS-06** La actualización SHOULD poder ejecutarse con GitHub Actions, a mano o programada.
- **RS-07** La app MUST detectar una versión nueva de la base y descargarla cuando haya conexión.

### Separar los efectos es la parte difícil

La guía de la API documenta un único campo de texto (`desc`), no una lista de efectos.

- **RD-10** El script SHOULD separar efectos usando la puntuación PSCT (`:`, `;`, viñetas ●) e inferir su categoría.
- **RD-11** La app MUST permitir ver el texto completo y corregir efecto y categoría a mano.
- **RD-12** Una categoría inferida MUST marcarse como "inferida" en el prompt. Si no se puede inferir, MUST quedar "sin clasificar".

### Idioma

**La v1 es en inglés.** La API ofrece inglés, francés, alemán, portugués e italiano, no español.

| Soporte para cartas en español | Esfuerzo estimado | Cuándo |
|---|---|---|
| Escanear el passcode y obtener el texto en inglés | ninguno extra | v1 |
| Buscar por nombre en español | bajo a medio: otra fuente y una columna más (fuente sin verificar) | después |
| Texto de cartas en español en el prompt | medio, y poco útil para rulings | no previsto |

## 4. Biblioteca de rulings e inyección de conceptos

Cada concepto es un bloque de texto curado que se agrega al prompt solo cuando una regla determinista lo activa.

| Concepto | Se inyecta cuando |
|---|---|
| Cadenas y resolución LIFO | hay 2 o más links |
| Spell Speeds | hay 2 o más links |
| Tipos de efecto de monstruo | participa un monstruo |
| Spell/Trap: subtipos y restricciones | participa una Spell o Trap |
| PSCT: puntuación y conjunciones | hay algún efecto activado |
| Target | algún texto contiene "target" |
| SEGOC | hay 2 o más Trigger Effects |
| "When" vs "If" (missing timing) | hay un Trigger opcional |
| Negar vs destruir | algún texto contiene "negate" o "destroy" |
| Límites "once per turn" | el texto tiene un límite o hay efectos usados |
| Damage Step | la fase es Damage Step |

- **RC-01** Cada concepto MUST tener fuente verificable y versión. SHOULD apoyarse en Konami o Yugipedia, no en foros ni videos.
- **RC-02** Cada concepto MUST incluirse una sola vez y SHOULD ser breve.
- **RC-03** El usuario MAY activar o desactivar conceptos antes de copiar.
- **RC-04** La app MAY enlazar los rulings por carta de [db.ygoresources.com](https://db.ygoresources.com/). Hay que verificar cuáles aplican a TCG.

### Estructura y carga de las reglas

Cada concepto es un archivo `.md` en el repositorio, venga de donde venga, y `db:build` lo carga en la tabla `concepts`.

| Campo | Contenido |
|---|---|
| `id`, `titulo` | identificador y nombre del concepto |
| `activacion` | condición o palabras clave que lo inyectan |
| `fuente`, `url`, `fecha` | Konami, Yugipedia, Fandom o propia |
| `licencia` | condiciones de reuso y atribución |
| `estado` | borrador o revisado |
| cuerpo | regla en español, con términos del juego en inglés |

- **RC-05** La estructura MUST admitir varias fuentes, incluidas las propias.
- **RC-06** Lo importado de una fuente MUST entrar como borrador y MUST NOT usarse en el prompt hasta estar revisado.
- **RC-07** Como el repositorio es público, cada fuente MUST registrar su licencia. Ante la duda, SHOULD resumirse con palabras propias y enlazar el original.
- **RC-08** El material inicial SHOULD ser los textos ya reunidos y `yugioh_rules_llm_reference.md`, con las correcciones de esta sección.

### Correcciones a los textos de partida

Los borradores de rulings que reuniste necesitan estos ajustes antes de entrar en la app:

- **Responder en cadena:** "igual o mayor Spell Speed" es incompleto. Un efecto de Spell Speed 1 [no puede encadenarse](https://yugioh.fandom.com/wiki/Spell_Speed_1) a otra activación. Para responder se necesita 2 o más, y no menor al link anterior. La excepción son los triggers simultáneos (SEGOC).
- **Quick-Play y Trap colocadas:** falta aclarar que no pueden activarse el mismo turno en que se colocan, salvo que una carta lo permita.
- **"When... you can":** pierde el timing si su evento no fue lo último que ocurrió. Los efectos obligatorios no lo pierden.
- **Citas:** quitar los enlaces numerados a Reddit y YouTube del texto que va al prompt.

Revisión de `yugioh_rules_llm_reference.md` (no cita fuentes ni licencia, así que entra como borrador, RC-06, partido en un archivo por concepto):

- **8.1, error importante:** dice que sin `:` ni `;` no se inicia cadena. Falta la excepción: [activar una Spell o Trap Card siempre inicia una cadena](https://www.yugioh-card.com/en/play/psct/psct-3/), aunque su texto no los tenga.
- **5.7, contradicción:** dice a la vez que los materiales de un Xyz volteado boca abajo van al GY y que quedan debajo. Quedan debajo.
- **4.4 y 8.1, formato roto:** las fórmulas LaTeX están dañadas y ensuciarían el prompt. Pasarlas a texto plano.
- **7.1:** "igual o mayor Spell Speed" necesita la aclaración de arriba sobre Spell Speed 1.
- **7.2:** los Trigger Effects opcionales no se activan automáticamente; el jugador decide.
- **2.2:** la Extra Monster Zone no es solo para Link y Pendulum; también la usan Fusion, Synchro y Xyz invocados desde el Extra Deck.
- **Faltantes:** la conjunción "also, after that", el límite "only once that turn" (el de Aluber) y la diferencia entre negar y destruir.
- **9.3, sin verificar:** que un Trap Monster ocupe también la Spell & Trap Zone. Confirmarlo antes de usarlo.

## 5. Formato del prompt

El prompt es texto plano con secciones fijas, para que funcione igual en cualquier LLM.

```markdown
# Rol
Sos juez de Yu-Gi-Oh! TCG. Respondé en español, con nombres y texto de cartas en inglés.

# Instrucciones
- Usá solo el estado, las cartas y los rulings de abajo; si tu conocimiento los contradice, avisalo.
- Si falta un dato que cambia la respuesta, preguntalo antes de concluir.
- Los datos marcados (supuesto) no fueron confirmados; si cambian la respuesta, preguntalo.
- Respondé: 1) conclusión, 2) resolución link por link, 3) regla aplicada, 4) nivel de certeza.

# Estado del duelo
Turno: {numero} de {yo|oponente} · Fase: {fase} · Step: {step}
Efectos ya usados este turno: {lista|no especificado}
Otras cartas relevantes: {lista|no especificado}

# Cadena (se resuelve del último link al primero)
## Chain Link {n}: {carta} · controla: {yo|oponente}
Activada desde: {zona} · Estaba Set: {sí|no} · Columna: {columna}
Efecto usado: {texto del efecto} · Categoría: {tipo, spell speed}
Costo pagado: {costo} · Objetivo: {carta, controlador, zona}

# Cartas (metadata y texto completo, una vez cada una)
{nombre, passcode, tipo, atributo, race, level/rank/link, ATK/DEF, texto}

# Rulings aplicables
{conceptos activados}

# Pregunta
{pregunta del usuario}
```

- **RP-01** El mismo escenario MUST generar siempre el mismo prompt.
- **RP-02** El prompt MUST incluir el texto completo de cada carta, aunque se use un solo efecto.
- **RP-03** En modo Carta, la sección de cadena MUST omitirse.
- **RP-04** "Yo" y "oponente" MUST usarse de forma consistente en todo el prompt.
- **RP-05** El generador SHOULD ser un módulo puro, separado de la UI, para reutilizarlo en la futura llamada directa.

## 6. Ejemplo de referencia: la cadena de Aluber

Confirmado: **el objetivo del link 3** es el propio Aluber, para que Impermanence se quede sin objetivo. Turno 1, Main Phase 1 del jugador de turno.

| Link | Carta | Controla | Efecto | Spell Speed | Objetivo |
|---|---|---|---|---|---|
| 1 | [Aluber the Jester of Despia](https://ygoprodeck.com/card/aluber-the-jester-of-despia-12157) | Jugador de turno | Trigger al ser Normal Summoned: busca una Spell/Trap "Branded" | 1 | no usa |
| 2 | [Infinite Impermanence](https://ygoprodeck.com/card/infinite-impermanence-9220) (desde la mano o Set) | Oponente | Niega los efectos del monstruo | 2 | Aluber |
| 3 | [The Fallen & The Virtuous](https://ygoprodeck.com/card/the-fallen-amp-the-virtuous-15383) (Quick-Play) | Jugador de turno | Primer efecto: destruir 1 carta boca arriba. Costo: enviar del Extra Deck al GY un monstruo que mencione "Fallen of Albaz" | 2 | Aluber (propio) |

| Caso de prueba | Resultado esperado |
|---|---|
| Principal: link 3 apunta a Aluber | Aluber se destruye. Impermanence queda sin objetivo y resuelve sin efecto. El link 1 resuelve y busca la carta. |
| Variante: link 3 apunta a Impermanence | Se destruye, pero igual niega a Aluber. El link 1 resuelve negado. No hay negación de columna, porque ya no está en el campo. |

Los resultados salen de mi lectura del texto de las cartas y de PSCT. El principal coincide con tu expectativa; ninguno está verificado contra un ruling oficial.

- **"¿Otro Aluber puede activar su efecto este turno?"** No: el texto permite un solo efecto de "Aluber" por turno, una sola vez.
- **Segundo efecto de Aluber:** destruir a Aluber no lo activa, porque requiere que se vaya un Fusion Monster.
- **Columna:** solo importa si Impermanence estaba Set. Activada desde la mano, no aplica.

## 7. Stack, arquitectura y requisitos no funcionales

Recomiendo una **web app instalable (PWA) en TypeScript**: es gratis, no vence cada 7 días y se comparte con un link a iPhone y Android. El riesgo es el OCR en el navegador, que hay que probar primero.

> [Diagrama «arquitectura de la app»: figura del doc original; no se exporta aquí.]

| Pieza | Propuesta |
|---|---|
| App | React, Vite y TypeScript, con service worker para uso offline |
| Base de cartas | Archivo SQLite leído con SQLite WASM |
| Datos del usuario | IndexedDB, pidiendo almacenamiento persistente |
| OCR | Tesseract.js, solo dígitos, sobre un recuadro para el passcode |
| Script de datos | TypeScript |
| Hosting | GitHub Pages, con repositorio público |

| Opción sin pagar | Tu iPhone | iPhone de amigos | Android | OCR |
|---|---|---|---|---|
| PWA (propuesta) | sin vencimiento | link | link | a validar |
| Flutter nativo | reinstalar cada 7 días | no práctico | APK | nativo |

**Plan B:** si el OCR no alcanza, envolver el mismo código con Capacitor para usar OCR nativo, aceptando en iPhone el límite de 7 días.

### Hosting sin servidor

GitHub Pages alcanza: la app y la base son archivos estáticos. Con cuenta gratuita [requiere repositorio público](https://docs.github.com/pages/getting-started-with-github-pages/github-pages-limits), admite sitios de hasta 1 GB y unos 100 GB de tráfico por mes. GitHub Actions es [gratis en repositorios públicos](https://docs.github.com/en/actions/reference/usage-limits-billing-and-administration), pero desactiva las tareas programadas tras 60 días sin actividad. Publicar la base implica republicar texto de cartas de Konami: mantener el proyecto sin fines comerciales.

### Escaneo: cómo se decide

El OCR nativo es la opción técnicamente más fuerte. Antes de pagar su costo en iPhone, se miden tres caminos:

| Camino | A favor | En contra |
|---|---|---|
| "Escanear texto" del iPhone en el buscador | usa el reconocimiento de Apple, casi sin código | pasos manuales; falta probarlo en la PWA |
| Tesseract.js sobre el passcode | igual en iPhone y Android | precisión y velocidad sin medir |
| OCR nativo con Capacitor | el mejor reconocimiento esperado | APK en Android; en iPhone vence a los 7 días |

**Resultado preliminar (3 de diciembre, iPhone 13, pocas cartas):** "Escanear texto" leyó el nombre y el OCR web leyó el passcode rápido. Falta medir las 20 cartas, probar en Android y probar la app instalada.

- **RO-01** El buscador MUST ser un campo de texto estándar, para admitir [texto desde la cámara](https://ios.gadgethacks.com/how-to/enter-text-from-real-world-into-any-search-field-ios-15-0384737/) del sistema.
- **RO-02** La búsqueda SHOULD tolerar errores leves de lectura en el nombre.
- **RO-03** Un camino web se acepta si acierta 18 de 20 cartas y tarda 3 s o menos en la mediana, del toque a la carta agregada.
- **RO-04** Si ninguno lo cumple, MUST evaluarse el OCR nativo. Android MAY usar APK nativo y el iPhone seguir con la PWA.

### No funcionales

- **RNF-01** Tras la primera carga, la app MUST funcionar sin conexión, salvo respaldo y actualizaciones.
- **RNF-02** La app MUST funcionar en Safari de iPhone 13 y en Chrome de Android, instalada en la pantalla de inicio.
- **RNF-03** La búsqueda SHOULD responder en menos de 200 ms; el escaneo, en menos de 3 s.
- **RNF-04** Las imágenes de la cámara MUST NOT salir del dispositivo.
- **RNF-05** La interfaz MUST estar en español y SHOULD usarse con una mano.
- **RNF-06** Una futura API key MUST ingresarla cada usuario, guardarse solo en su dispositivo y MUST NOT venir en el código publicado.
- **RNF-07** La app MUST NOT presentarse como producto oficial de Konami y SHOULD ser sin fines comerciales.

### Documentación para iterar con cualquier LLM

- **RDOC-01** El repositorio MUST incluir `README.md` (cómo correr y publicar), `SPEC.md` (esta especificación) y `AGENTS.md` (convenciones para el LLM que edite).
- **RDOC-02** Los rulings MUST vivir como archivos `.md`, uno por concepto, editables sin tocar código.
- **RDOC-03** Todo cambio de comportamiento MUST actualizar `SPEC.md` en el mismo cambio.
- **RDOC-04** El generador de prompt MUST tener tests, empezando por los dos casos de la sección 6.

### Distribución

- **PWA:** se abre el link y se elige "Agregar a pantalla de inicio". No requiere Xcode ni cuenta de Apple.
- **App nativa en tu iPhone, gratis (plan B):** la instalación [vence a los 7 días](https://developer.apple.com/support/compare-memberships/) y hay que reinstalarla desde la Mac con Xcode.
- **Compartir una app nativa de iOS:** requiere Apple Developer Program, [USD 99 por año](https://expo.dev/blog/apple-developer-program-explained-free-vs-paid).
- **Almacenamiento web en iOS:** la app puede [pedir persistencia](https://webkit.org/updates) para reducir el riesgo de que se borren datos.

## 8. Fases, aceptación y preguntas abiertas

Primero se prueba el OCR, porque define si la PWA alcanza.

1. **Prueba de OCR:** página mínima para medir los caminos web con 20 cartas reales, en tu iPhone y en un Android, contra escribir el nombre.
1. **Datos:** escribir el script y generar la base TCG.
1. **Núcleo:** búsqueda, estado, cadena, generador y Copiar.
1. **Rulings:** biblioteca curada e inyección automática.
1. **Cámara:** integrar el escaneo en la app.
1. **Futuro:** token y llamada directa al LLM.

### Criterios de aceptación de la v1

- La cadena de la sección 6 se carga en menos de 60 s y genera el prompt completo.
- La app pide el objetivo del link 3.
- Con ese prompt, al menos 2 LLMs distintos dan el resultado esperado.
- Todo funciona en modo avión después de la primera carga.
- El escaneo acierta al menos 18 de 20 cartas reales.

### Preguntas abiertas

- ¿Aceptás PWA en TypeScript en lugar de Flutter?
- Repositorio público: confirmado.

---

## Apéndice A. Slice 1: decisiones, desvíos y pendientes

*Agregado al implementar el primer slice (4 de diciembre de 2026). No forma parte del texto original de la spec.*

### A.1 Qué cubre el slice 1

| Área | Estado |
|---|---|
| `db:build`, `db:update`, `db:validate` (RS-01, RS-02, RS-03, RS-04, RS-05), reglas `.md` cargadas a `concepts` (RC-05) | Hecho |
| Búsqueda parcial con sugerencias, passcode por cámara y por texto, confirmación de un toque (RF-01 a RF-09) | Hecho (el OCR real solo se midió en la página de prueba; ver A.4) |
| Modo Carta y Modo Cadena: escanear primero, editar después, valores probables, pendientes, avisos (RF-20 a RF-38) | Hecho |
| Estado del duelo, número de turno y otras cartas relevantes (RF-10 a RF-14) | Hecho (cartas relevantes y usadas, en texto libre) |
| Generador de prompt como módulo puro, con tests de la sección 6 (RP-01 a RP-05, RDOC-04) | Hecho |
| Inyección de conceptos y opción «Incluir borradores» (RC-02, RC-03, RC-06) | Hecho |
| Escenario y preferencias en IndexedDB (RD-06, RF-34) | Hecho |
| Funcionamiento offline, service worker, PWA instalable (RNF-01, RNF-02 instalada) | Hecho (5 de diciembre, ver A.8); falta probarla instalada en el iPhone y en Android |
| GitHub Pages y GitHub Actions (RS-06) | Hecho, sin probar en GitHub (ver A.7) |
| Detección de versión nueva de la base dentro de la app (RS-07) | Pendiente |
| Consulta a la API cuando falta una carta (RD-04) | Pendiente |
| Mesa visual de la cadena, hoja por carta y asistente «Armar prompt» (RF-39, RF-40) | Hecho |
| Imágenes de cartas (RD-05) | Hecho en `dev`/`preview` (caché del servidor local) y en el build: se copian las que estén en la caché (A.7) |
| Arrastrar para reordenar, zonas con iconos, costo/objetivo con varias cartas, contexto, historial, nivel (RF-26, RF-41 a RF-46) | Hecho (5 de diciembre) |
| Mazo guardado como acceso rápido (RF-05, segunda mitad); enlaces a rulings por carta (RC-04) | Pendiente |
| Foto como respaldo del escaneo en vivo (existía en la página de prueba) | No portada; el respaldo es el buscador (RF-08) |

### A.2 Desvíos respecto del texto de la spec

- **SQLite WASM:** se usa `sql.js` (paquete npm) en la app y también en los scripts de base. Así los scripts no dependen de módulos nativos y la base se genera con el mismo motor con que se lee.
- **`card_effects`:** columna extra `section` (`main`, `pendulum`, `monster`, `materials`, `note`) para no ofrecer como efecto una línea de materiales, una nota entre paréntesis o la sección de Péndulo equivocada. Los valores de `category` son `activation`, `ignition`, `trigger_optional`, `trigger_mandatory`, `quick` y `unclassified` (RD-12). `once_per_turn` guarda `soft`, `hard` o `hard+once_that_turn`.
- **`concepts`:** las columnas siguen la sección 4 (`activacion`, `fuente`, `url`, `fecha`, `licencia`, `estado`, cuerpo) más `version` y `orden` (orden fijo de aparición, necesario para RP-01).
- **`scenarios`:** no existe en la SQLite, solo en IndexedDB (clave `state`), como pide RD-06.
- **Escenario:** se agregan `turnNumber` (el `{numero}` de la plantilla, ej. «Turno: 1 de yo») y `others` (el «Otras cartas relevantes» de la plantilla, RF-13 y RF-28), ambos opcionales y en texto libre.
- **Plantilla del prompt:** sigue la sección 5 al pie de la letra. Las cartas de costo, objetivo y contexto (RF-42, RF-43) no agregan secciones: van en las líneas de siempre («Costo pagado», «Objetivo», separadas por «;», y «Otras cartas relevantes» antes del texto libre) y su texto completo entra en «# Cartas», después de las de la cadena, con «Aparece en: costo del chain link 3», etc. Una carta que solo es link conserva el formato «Aparece en: chain link 1 y 3». Si el efecto usado es el texto completo de la carta (cartas de un solo efecto, como Infinite Impermanence en la base real), «# Cartas» pone `Texto: igual al efecto usado en Chain Link N` en lugar de repetirlo: el texto completo sigue apareciendo una vez (RP-02), y con «no sé cuál» o sin efecto elegido no se omite. Medido el 5 de diciembre con la cadena de Aluber y la base real: ahorra 328 caracteres de unos 4.700 (~80 tokens). (Tamaños del prompt con los rulings revisados: ver «Cuándo entra cada ruling».) Detalles que la spec no fijaba: `Step` figura «no aplica» fuera de Battle Phase; `Estaba Set` figura «no aplica» en monstruos; `Columna` figura «no aplica» salvo que el texto de la carta la mencione; `Costo pagado` figura «sin costo (inferido)» si el texto no indica ninguno; el objetivo de otro link se escribe con carta, controlador y zona de ese link.
- **Borradores y revisados (RC-01, RC-06):** los rulings iniciales entraron como `borrador`. El 5 de diciembre se verificaron contra Yugipedia (CC BY-SA, resumidos con palabras propias y enlazados) y pasaron a `revisado` seis: cadenas (Chain), Spell Speeds, PSCT (con el artículo Cost; partido en «puntuación y costos» y «conjunciones»), Target, SEGOC (Simultaneous Effects, TCG) y «When» vs «If». Lo que no se encontró enunciado salió de esos conceptos: «una carta que deja el campo igual resuelve su link» quedó como borrador aparte (`rules/15-carta-fuera-del-campo.md`). Con «Incluir borradores» apagado (valor por defecto) entran solo los revisados y la app avisa cuántos borradores omitió; con la opción encendida entran marcados «[borrador, sin revisar]».
- **Lista de reglas en la pantalla final (RC-03, RC-06):** el check de cada regla dice si entra en el prompt. Un borrador con «Incluir borradores» apagado aparece destildado y bloqueado, con «activá "Incluir borradores" para sumarla». Antes quedaba tildado con «no se incluye», y era confuso. Una regla que el usuario sacó dice «la sacaste».
- **Cuándo entra cada ruling:** para que el prompt no cargue rulings que no vienen al caso, se sumaron dos condiciones de `activacion`: `used_text:<texto>` mira solo los efectos usados en la cadena (no los otros efectos de la misma carta) y `trigger_when` se cumple solo con un Trigger opcional redactado con «When», el único que puede perder el timing. Target y negar vs destruir usan `used_text:`; «When» vs «If» usa `trigger_when` (antes entraba con cualquier Trigger opcional, como el «If ... you can» de Aluber). PSCT se partió en dos: «puntuación y costos» entra con la condición `cost` (algún link pagó o indica un costo) y «conjunciones» solo si el efecto usado dice «then», «and if you do» o «also» (« and » suelto no, porque aparece en casi cualquier texto). Medido el 5 de diciembre con la cadena de Aluber, Albion como costo y la base real: sin borradores el prompt pasa de ~1.130 a ~1.940 tokens, porque entran cadenas, Spell Speeds, las dos partes de PSCT y Target (~820 tokens de rulings); en una cadena sin costos ni conjunciones, PSCT no suma nada. Con borradores queda en ~2.880 tokens.
- **Campo `activacion`:** pequeño lenguaje de condiciones separadas por `|` (ver `rules/README.md`). Una condición desconocida falla en voz alta en vez de ignorarse.
- **OCR:** Tesseract.js 7.0.0, su core y el modelo `eng` (4.0.0_best_int) se sirven desde la propia app en `/tesseract/` (plugin `scripts/ocr/tesseractAssetsPlugin.ts`), ya no desde jsDelivr. Solo se copian las variantes LSTM del core; cada dispositivo baja una sola. Las imágenes de la cámara no salen del dispositivo (RNF-04).
- **Imágenes (RD-05):** el servidor de desarrollo y `preview` sirven `/card-img/{small|full}/{passcode}.jpg` (plugin `scripts/images/cardImagesPlugin.ts`). La primera vez descarga la imagen de YGOPRODeck, la guarda en `data/.cache/images` y desde ahí la sirve; el navegador no enlaza a YGOPRODeck. `vite build` copia a `dist/card-img/` las imágenes que haya en la caché, y `npm run images:fetch` la llena con las chicas de todas las cartas (de a 4 a la vez; se puede cortar y retomar). Si falta la grande se usa la chica, y si no hay ninguna se dibuja un marco de carta con CSS según el `frameType`. Sin conexión se ven las imágenes que el service worker ya guardó (A.8).
- **Columna en el prompt:** figura «no aplica» si la carta se activó sin estar Set (por ejemplo, Impermanence desde la mano), aunque el texto mencione la columna.
- **Escaneo en vivo:** la vista de cámara se dibuja en un `<canvas>` con un recorte «cover» calculado por la app (`src/core/geometry.ts`), y el recuadro guía se traduce a píxeles del video con ese mismo recorte (RF-09). Antes se confiaba en el `object-fit` del `<video>`, pero Safari de iPhone lo mostró con barras negras y se leía una zona más chica que el recuadro, sin el passcode. Cada pasada copia una sola foto del recuadro, la escala a unos 360 px de alto, le estira el contraste, le aplica un umbral local (`src/ocr/prep.ts`) y la lee con Tesseract en modo bloque (psm 6) y disperso (psm 11) a la vez, con dos workers. La foto no es la del momento de leer sino la más nítida (energía del Laplaciano) desde la lectura anterior, y no hay pausa entre lecturas. Si la cámara ofrece linterna (`torch`), aparece un botón para prenderla; Safari de iPhone no la ofrece. Las lecturas se acumulan (`src/core/passcodeVote.ts`): se acepta una coincidencia exacta, el consenso de 3 lecturas parecidas, o una carta a 1 dígito si lo confirman 2 lecturas. Todo pasa por la confirmación (RF-04).
- **Medición del OCR (4 de diciembre):** con 19 cuadros de una grabación de pantalla del iPhone (Aluber, la carta en mano y moviéndose), el preproceso anterior (umbral global Otsu, grises e invertida, psm 11) no acertó ni quedó cerca en ninguno. El nuevo, simulado en orden con el acumulador, ofreció Aluber 6 veces (3 exactas) y ninguna carta equivocada. El error típico fue leer 5 en lugar de 9.
- **Medición del OCR, segunda prueba (4 de diciembre):** con 120 cuadros (4 por segundo) de la grabación donde se leyeron las 3 cartas de la cadena de Aluber, estirar el contraste antes del umbral local subió los cuadros que alcanzan solos para reconocer la carta de 27 a 49, sin ninguna carta equivocada. Elegir el cuadro más nítido del ciclo en vez del último casi no cambió el tiempo en esa grabación (la carta estaba quieta); se deja porque no cuesta lecturas y ayuda cuando la mano tiembla. Leer las dos pasadas a la vez acorta cada ciclo a más o menos la mitad (no medido en el teléfono).

- **Historial en localStorage (RF-44):** el pedido fue usar localStorage; el escenario en curso sigue en IndexedDB. Las dos cosas siguen aparte de la base de cartas (RD-06). Clave `ygo-assistant:history`; la lógica es pura (`src/core/history.ts`) y el guardado está en `src/history.ts`. Una consulta se identifica con un id de sesión: copiar varias veces el mismo escenario actualiza la misma entrada. Mientras se edita una consulta desbloqueada, copiar NO la guarda; solo «Guardar» (con confirmación) la reemplaza. Al guardar con nombre, la consulta sale de las recientes y queda bloqueada.
- **Costo y objetivo con cartas (RF-42):** el objetivo pasó de un solo valor a una lista (`{ kind: 'some', picks, text }`), y el link suma `costCards`. Los escenarios guardados con la forma anterior se convierten al leerlos (`migrateScenario`). Al sumar una carta, la app propone de quién es y por dónde pasó leyendo el texto del efecto elegido (o el texto completo, si no se eligió): «from your Extra Deck» → Extra Deck, «to the GY» → GY, «your opponent controls» → del oponente; todo «(supuesto)».
- **Asistente y cartas (RF-39, RF-42):** el paso a la vista queda fijo hasta tocar «Siguiente», aunque deje de faltar (por ejemplo, al elegir el primer objetivo o sumar una carta de costo), para poder sumar más cartas. Mientras se elige una carta con la cámara o el buscador, el asistente queda oculto sin perder el paso; «Listo» lo vuelve a mostrar y cierra la cámara.
- **Arrastrar (RF-26):** con el dedo hay que mantener apretada la carta unos 0,3 s antes de moverla, para que deslizar siga scrolleando la página; con el mouse alcanza con arrastrar. Las flechas «↑ Antes» y «↓ Después» de la hoja siguen disponibles.
- **Iconos (RF-41, RF-45):** dibujados para esta app (`src/ui/icons.tsx`), con el trazo cian del resto de la interfaz. En la mesa, el icono de arriba a la izquierda es desde dónde se activó (borde punteado amarillo si es supuesto); las miniaturas de abajo a la derecha llevan una mira (objetivo, borde rojo) o el icono de adónde fue (costo, borde dorado).

### A.3 Inferencia de efectos (RD-10)

El separador (`scripts/db/lib/effects.ts`) parte el texto por líneas y viñetas `●`; dentro de un mismo párrafo (la API real a veces trae todos los efectos en uno, como Aluber) corta por oraciones fuera de comillas y paréntesis, y una oración abre un efecto nuevo solo si trae `:` o `;` propios, es una línea de límite o es una nota entre paréntesis (las demás se pegan al efecto anterior). Usa la puntuación PSCT: `:` y `;` fuera de comillas (los nombres de carta con `:` como «Number 39: Utopia» no confunden), `target` solo si aparece antes del `;`, `(Quick Effect)`, `If`/`When`/`During` al inicio de la condición para los Triggers, y «You can» para distinguir opcional de obligatorio. Todo lo que infiere se marca «(inferida)» en el prompt. Las correcciones del repositorio (`data/manual-effects.json`, RS-04) reemplazan los efectos automáticos de una carta y se marcan «corrección manual del repositorio».

Limitaciones conocidas de la heurística: dentro de un párrafo, una oración con `:` o `;` que en realidad continúa el efecto anterior (ej. un efecto diferido «During the End Phase: …») se toma como efecto aparte; clasifica como «sin clasificar» las líneas sin `:` ni `;` en monstruos (puede ser un efecto continuo o una restricción); el costo se detecta solo si empieza con un verbo de costo (Send, Discard, Tribute, Banish, Pay, Detach, etc.).

### A.4 Qué se verificó y qué no

- **Verificado con pruebas automáticas:** separador de efectos, búsqueda y passcode, reglas de activación, carga de rulings, generación y validación de la base (incluidos los casos en que debe fallar, RS-03), los dos casos de la sección 6 con el prompt completo, y un recorrido de punta a punta en navegador (cámara simulada, búsqueda, edición, copia, recarga).
- **Verificado a mano (4 de diciembre):** `db:build` contra la API real (versión 148.13, 14.123 cartas, `db:validate` OK, tras corregir el separador para textos en un solo párrafo). La app en un iPhone por `dev:phone`: carga la base y el escaneo leyó Aluber, pero no The Fallen & The Virtuous; eso llevó a la foto única por pasada y al acumulador de lecturas, que todavía no se probaron en el teléfono.
- **Verificado con el e2e (4 de diciembre):** `e2e/aluber.cjs` recorre el flujo nuevo (mesa, asistente, pantalla final, reordenar, recarga, Modo Carta) contra un build con la base de prueba.
- **No verificado:** la tasa de acierto del OCR en la app con 20 cartas (RO-03); el OCR nuevo en el iPhone (se midió con cuadros del video, con Tesseract de escritorio). Ningún resultado esperado de la sección 6 contra un LLM (criterio de aceptación pendiente).
- **El fixture** (`data/fixtures/cardinfo.fixture.json`) tiene los textos de Aluber y The Fallen & The Virtuous tomados de lecturas parciales de YGOPRODeck/Yugipedia, y los de Infinite Impermanence, Ash Blossom, Dark Magician y Blue-Eyes de memoria. Puede diferir del texto oficial en la puntuación; el passcode de Infinite Impermanence tampoco se confirmó. No sirve para juzgar rulings: solo para probar el código.
- **Diferencia a confirmar con la base real:** la sección 6 describe el primer efecto de Aluber como «Trigger al ser Normal Summoned», pero el texto leído dice «If this card is Normal or Special Summoned». Es probable que el texto real sea el segundo; hay que mirarlo en la base generada.

### A.5 Qué pasó con las correcciones de la sección 4

Aplicadas en los rulings iniciales: Spell Speed 1 no puede encadenarse (salvo SEGOC); Quick-Play y Trap Set no se activan el turno en que se colocan; «When ... you can» pierde el timing y los obligatorios no; activar una Spell/Trap siempre inicia cadena; Triggers opcionales los decide el jugador; faltantes «also, after that», «only once that turn» y negar vs destruir; sin enlaces a Reddit ni YouTube; fórmulas en texto plano.

Sin efecto en este slice porque ningún concepto de la tabla de la sección 4 los usa: 5.7 (materiales Xyz), 2.2 (Extra Monster Zone) y 9.3 (Trap Monster, sin verificar). Quedaron fuera a propósito.

Que las Normal/Quick-Play Spells y Normal Traps «permanezcan en el campo hasta que termine la cadena» (referencia 7.3) se omitió al principio por no estar confirmado. Se confirmó el 5 de diciembre en Yugipedia («Chain») y ya está en `rules/10-cadenas-lifo.md`. «also, after that» también quedó confirmado (Yugipedia, «Problem-Solving Card Text»).

### A.6 Caso de prueba de la sección 6 (cómo reproducirlo)

`tests/prompt.aluber.test.ts` carga la cadena como lo haría la app (tres cartas escaneadas, luego ediciones) y compara el prompt completo con `tests/golden/aluber-principal.txt` y `tests/golden/aluber-variante.txt`. Esos archivos son el texto exacto que se pega en el LLM para los criterios de aceptación; regenerarlos con `UPDATE_GOLDEN=1 npm test` solo después de revisar a mano el cambio.

### A.7 Publicación en GitHub Pages

`.github/workflows/pages.yml` publica en cada push a `main` (y a mano, y los lunes para traer cartas nuevas). Pasos: `npm ci`, tipos y tests (sin red), `db:build` y `db:validate` contra la API real, `images:fetch` con un tope de 20 minutos, `vite build` con `BASE_PATH` igual a la carpeta del sitio, y deploy con `actions/deploy-pages`. `data/.cache` (respuesta de la API e imágenes) se guarda con `actions/cache`, así las imágenes se bajan una sola vez: la primera corrida no llega a bajar las ~14.000 y las siguientes completan el resto. Las chicas pesan unos 25 KB, unos 350 MB en total, dentro del límite de 1 GB de Pages. La base de cartas se genera en cada corrida y no se sube al repositorio. `make github` crea el repositorio público con `gh`, sube `main` y activa Pages con fuente «GitHub Actions»; `make pages-preview` sirve localmente un build igual al publicado. En Pages la app usa HTTPS, así que la cámara del teléfono anda sin certificado autofirmado. Todavía no se corrió en GitHub.

### A.8 PWA y modo sin conexión (RNF-01, RNF-02)

La app se instala desde el navegador: en iPhone, Safari → Compartir → «Agregar a pantalla de inicio»; en Android, Chrome ofrece «Instalar app». Se usa `vite-plugin-pwa` (plugin de Vite, no cambia el stack) con `generateSW`.

- **Manifest:** nombre «YGO Asistente», `display: standalone`, colores del fondo de la app, `start_url` y `scope` relativos (anda en `/ygo-assistant/` de Pages). Íconos propios en `public/icons/` (tres cartas en cadena; sin arte de Konami): 192, 512, 512 maskable y el `apple-touch-icon` de 180. `icon.svg` es la fuente; los PNG se generaron a partir de él.
- **Qué se guarda:** se precachea la app (HTML, JS, CSS, el `.wasm` de sql.js, íconos y manifest, ~1,3 MB). Lo pesado se guarda la primera vez que se usa:
  - **La base:** `cards.sqlite` usa NetworkFirst: con conexión se revalida (304 si no cambió) y sin conexión se usa la guardada. En la primera visita la base se baja antes de que el service worker controle la página; por eso, al quedar lista para usar sin conexión, la app la vuelve a pedir para guardarla (`warmCardsDb` en `src/ui/UpdateBanner.tsx`).
  - **Tesseract:** CacheFirst, se guarda al abrir la cámara por primera vez. Además, Tesseract guarda el modelo en IndexedDB.
  - **Imágenes de cartas:** CacheFirst, hasta 3.000 imágenes por 90 días. Las que no estén se ven con el marco CSS.
- **Actualizaciones:** `registerType: 'prompt'`. Una versión nueva no recarga la página en medio de una cadena: aparece «Hay una versión nueva de la app · Actualizar / Después». Si se ignora, se aplica al cerrar y volver a abrir la app. La primera instalación muestra «Lista para usar sin conexión».
- **En desarrollo** (`npm run dev`) no hay service worker; se prueba con `npm run build` y `vite preview`.
- **Verificado el 5 de diciembre** en el navegador de escritorio con `vite preview`: la primera visita deja guardadas la app y la base. Con el servidor apagado, la app abre con las 14.123 cartas y el OCR lee un passcode. «Actualizar» aplica una versión nueva. **No verificado:** instalada en el iPhone y en Android, ni la cámara en modo instalado.
- **Lo que sigue necesitando conexión:** la primera visita, actualizar la base y las imágenes que nunca se vieron.
