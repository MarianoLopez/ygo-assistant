// Recorrido de punta a punta en un navegador real: cámara simulada, búsqueda, edición de la cadena de Aluber,
// copia del prompt, historial (guardar, bloquear, desbloquear), arrastrar, costo y contexto con cartas,
// persistencia y Modo Carta.
//
// Requisitos (no son dependencias del proyecto): npm i -D playwright && npx playwright install chromium
// Uso:  necesita la base de PRUEBA dentro de dist/. Sin pisar la base real:
//   npm run db:build:fixture -- --out /tmp/fixture.sqlite && npm run build && cp /tmp/fixture.sqlite dist/cards.sqlite
//   npm run preview   (en otra terminal)   y luego   npm run e2e
//   E2E_URL=http://localhost:4173/  E2E_OUT=carpeta-para-capturas
//
// Tesseract.js real es lento y no determinista: aquí se reemplaza por un OCR falso que "lee" window.__ocrText.
// Por eso este test NO mide la calidad del OCR real; eso se prueba con el teléfono.
const { chromium } = require('playwright');
const OUT = process.env.E2E_OUT || require('os').tmpdir();
const URL = process.env.E2E_URL || 'http://localhost:4173/';
const assert = (c, m) => { if (!c) throw new Error('FALLO: ' + m); console.log('ok  -', m); };

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera', 'clipboard-read', 'clipboard-write'] });
  // Se simula Tesseract con un OCR que "lee" window.__ocrText (el real se sirve desde /tesseract/).
  await ctx.addInitScript(() => {
    window.__ocrText = '';
    window.Tesseract = { createWorker: async () => ({ setParameters: async () => {}, recognize: async () => ({ data: { text: window.__ocrText } }) }) };
  });
  const page = await ctx.newPage();
  globalThis.__page = page;
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const dialogs = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    return d.type() === 'prompt' ? d.accept('Caso Aluber') : d.accept();
  });

  await page.goto(URL);
  await page.getByText('Base de PRUEBA').waitFor();
  assert(await page.getByRole('tab', { name: 'Cadena' }).getAttribute('aria-selected') === 'true', 'arranca en Modo Cadena');

  // Link 1: por nombre parcial ("jest alub")
  const search = page.getByLabel('Buscar carta');
  await search.fill('jest alub');
  await page.getByRole('option', { name: /Aluber the Jester of Despia/ }).click();
  await page.getByText(/Aluber the Jester of Despia → Chain Link 1/).waitFor();
  assert(true, 'link 1 agregado por búsqueda parcial');

  // Link 2: por CÁMARA (OCR simulado lee el passcode), confirmación de un toque, la cámara sigue abierta
  await page.getByRole('button', { name: 'Abrir cámara' }).click();
  await page.locator('video').waitFor({ state: 'visible' });
  await page.evaluate(() => (window.__ocrText = 'ruido 1004 5474 ruido'));
  await page.getByRole('alertdialog', { name: 'Confirmar carta' }).waitFor({ timeout: 15000 });
  assert(await page.getByRole('alertdialog').getByText('Infinite Impermanence').isVisible(), 'la cámara reconoce el passcode y pide confirmación (RF-04)');
  await page.screenshot({ path: OUT + '/1-camara-confirmar.png' });
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();
  await page.getByText(/Infinite Impermanence → Chain Link 2/).waitFor();
  assert(await page.locator('video').isVisible(), 'la cámara queda abierta tras confirmar (RF-35)');

  // Misma carta a la vista: NO debe ofrecerse de nuevo
  await page.waitForTimeout(1200);
  assert(await page.getByRole('alertdialog').count() === 0, 'la misma carta a la vista no se vuelve a ofrecer');
  // Carta nueva por cámara => link 3
  await page.evaluate(() => (window.__ocrText = ''));
  await page.waitForTimeout(1500); // 3 lecturas sin carta rearman el escáner
  await page.evaluate(() => (window.__ocrText = '30271097'));
  await page.getByRole('alertdialog', { name: 'Confirmar carta' }).waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();
  await page.getByText(/The Fallen & The Virtuous → Chain Link 3/).waitFor();
  await page.evaluate(() => (window.__ocrText = ''));
  await page.getByRole('button', { name: 'Cerrar cámara' }).click();
  const links = page.getByRole('button', { name: /^Editar Chain Link/ });
  assert((await links.count()) === 3, 'tres links cargados en la mesa');

  // Defaults visibles y pendientes (RF-38): al costado de cada carta
  const caps = page.locator('.caption');
  const whos = page.locator('.link-card .who');
  const c1 = await caps.nth(0).innerText(), c2 = await caps.nth(1).innerText(), c3 = await caps.nth(2).innerText();
  assert(/yo\?/i.test(await whos.nth(0).innerText()) && /oponente\?/i.test(await whos.nth(1).innerText()), 'controladores alternados y marcados como supuestos');
  assert(/efecto sin elegir/.test(c1) && /efecto sin elegir/.test(c3), 'Aluber y The Fallen quedan con "efecto sin elegir"');
  assert(/efecto 1\/\d\s*\(supuesto\)/.test(c2) && /objetivo sin elegir/.test(c2), 'Impermanence trae su único efecto como supuesto y pide objetivo');
  await page.screenshot({ path: OUT + '/2-mesa.png' });

  // Asistente «Armar prompt»: pregunta link por link
  await page.getByRole('button', { name: 'Armar prompt' }).click();
  await page.getByText('¿Quién activó cada carta?').waitFor();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  // Link 1: efecto y zona
  await page.getByText('Chain Link 1 · Aluber the Jester of Despia').waitFor();
  await page.getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Campo' }).click();
  // Link 2: confirmar efecto, desde la mano (no Set), objetivo Aluber; la columna ya no se pregunta
  await page.getByText('Chain Link 2 · Infinite Impermanence').waitFor();
  await page.getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Mano', exact: true }).click();
  await page.getByText('¿A qué carta apunta?').waitFor();
  await page.getByRole('button', { name: /Objetivo: Aluber/ }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  // Link 3: efecto que destruye, desde la mano, objetivo Aluber, costo del texto
  await page.getByText('Chain Link 3 · The Fallen & The Virtuous').waitFor();
  await page.getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Mano', exact: true }).click();
  await page.getByRole('button', { name: /Objetivo: Aluber/ }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  // Costo con una carta (RF-42): el asistente se oculta, se busca la carta y «Listo» vuelve al mismo paso
  await page.getByRole('button', { name: /Agregar la carta del costo/ }).click();
  await page.getByText(/Costo de Chain Link 3/).waitFor();
  await page.getByLabel('Buscar carta').fill('dark magician');
  await page.getByRole('option', { name: /Dark Magician/ }).click();
  await page.getByText(/1 agregada/).waitFor();
  await page.getByRole('button', { name: 'Listo' }).click();
  await page.getByText('¿Qué costo pagaste?').waitFor();
  assert(/Dark Magician/.test(await page.locator('.ref-row').innerText()), 'la carta del costo se suma desde el asistente y vuelve al paso');
  await page.getByRole('button', { name: /Pagué el costo del texto/ }).click();
  // Estado, extras y pregunta
  await page.getByText('¿En qué momento del duelo?').waitFor();
  await page.getByLabel('N.º de turno (opcional)').fill('1');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByLabel('Otras cartas relevantes').fill('Mi Dark Magician boca arriba en el campo');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: '¿Es válida la cadena?' }).click();
  await page.getByRole('button', { name: '¿Cómo resuelve?' }).click();
  await page.getByRole('button', { name: 'Ver prompt' }).last().click();

  // Pantalla final: orden de resolución, borradores y copiar
  await page.getByRole('heading', { name: 'Resolve', exact: true }).waitFor();
  await page.getByRole('checkbox', { name: /Incluir borradores/ }).check();
  await page.getByText(/Vista previa/).click();
  const preview = await page.getByTestId('preview').innerText();
  assert(preview.includes('Chain Link 3: The Fallen & The Virtuous') && preview.includes('Objetivo: Aluber the Jester of Despia (carta del chain link 1)'), 'el prompt refleja la cadena armada');
  assert(preview.includes('Activada desde: mano · Estaba Set: no · Columna: no aplica'), 'Impermanence desde la mano: sin Set y sin columna');
  assert(preview.includes('# Rulings aplicables') && preview.includes('[borrador, sin revisar]'), 'con "incluir borradores" entran las reglas');
  assert(preview.includes('Turno: 1 de yo ·') && preview.includes('Otras cartas relevantes: Mi Dark Magician boca arriba en el campo'), 'turno confirmado y otras cartas llegan al prompt');
  assert(preview.includes('# Pregunta\n¿Es válida la cadena? ¿Cómo resuelve?'), 'las preguntas sugeridas se suman');
  assert(preview.includes('Costo pagado: Dark Magician (controla: yo (supuesto), Extra Deck (supuesto) → GY (supuesto)); Send 1 monster') && preview.includes('Aparece en: costo del chain link 3'), 'la carta del costo va al prompt, con lo supuesto marcado y su texto');
  await page.getByRole('button', { name: 'Copiar prompt' }).click();
  await page.getByText('Prompt copiado').waitFor();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  assert(clip === preview, 'el portapapeles trae exactamente la vista previa');
  const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('ygo-assistant:history')));
  assert(hist.recent.length === 1 && hist.saved.length === 0, 'copiar deja la consulta en las últimas 10 (RF-44)');
  await page.screenshot({ path: OUT + '/4-prompt.png', fullPage: true });
  await page.getByRole('checkbox', { name: /Incluir borradores/ }).uncheck();
  assert(!(await page.getByTestId('preview').innerText()).includes('[borrador, sin revisar]'), 'sin "incluir borradores" no entra ninguna regla borrador');
  await page.getByRole('checkbox', { name: /Incluir borradores/ }).check();
  await page.getByRole('button', { name: 'Editar cadena' }).click();

  // Miniaturas e iconos en la mesa (RF-42, RF-45)
  assert((await page.locator('.link-card').nth(2).locator('.mini').count()) === 2, 'The Fallen muestra en miniatura su objetivo y su costo');
  assert((await page.locator('.link-card .zone-badge').count()) === 3, 'cada link tiene su icono de zona');

  // Contexto (RF-43): «Agregar» abre el modo elegir carta
  await page.locator('.shelf .ghost-slot').click();
  await page.getByText('Agregando cartas de contexto').waitFor();
  await page.getByLabel('Buscar carta').fill('blue-eyes');
  await page.getByRole('option', { name: /Blue-Eyes/ }).click();
  await page.getByRole('button', { name: 'Listo' }).click();
  await page.getByRole('button', { name: /Contexto: Blue-Eyes/ }).click();
  await page.getByRole('button', { name: 'Cementerio' }).click();
  await page.getByRole('button', { name: 'Del oponente' }).click();
  await page.getByRole('button', { name: 'Listo' }).click();
  assert(/oponente · Cementerio/.test(await page.locator('.shelf').innerText()), 'la carta de contexto muestra de quién es y dónde está');

  // Arrastrar para reordenar (RF-26): con el mouse alcanza con arrastrar
  {
    await page.evaluate(() => scrollTo(0, 0));
    const a = await links.nth(2).boundingBox();
    const b = await links.nth(0).boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 - 20, { steps: 3 });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
    await page.mouse.up();
    assert(/The Fallen/.test(await caps.nth(0).innerText()), 'arrastrar la carta 3 al lugar 1 la vuelve Chain Link 1');
    await page.waitForTimeout(400); // las cartas se acomodan con una transición
    await page.evaluate(() => scrollTo(0, 0));
    const c = await links.nth(0).boundingBox();
    const d = await links.nth(2).boundingBox();
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
    await page.mouse.down();
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2 + 20, { steps: 3 });
    await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    assert(/The Fallen/.test(await caps.nth(2).innerText()), 'y se puede volver a su lugar');
  }

  // Reordenar desde la hoja de la carta
  await links.nth(0).click();
  await page.getByRole('button', { name: '↓ Después' }).click();
  await page.getByRole('button', { name: 'Listo' }).click();
  assert(/Infinite Impermanence/.test(await caps.nth(0).innerText()), 'reordenar mueve la carta en la mesa');
  await links.nth(1).click();
  await page.getByRole('button', { name: '↑ Antes' }).click();
  await page.getByRole('button', { name: 'Listo' }).click();

  // Persistencia (RF-34, RD-06): recargar
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByText(/Base de PRUEBA/).waitFor();
  await links.first().waitFor();
  assert((await links.count()) === 3, 'el escenario se conserva al recargar');

  // Historial: guardar con nombre → bloqueada → desbloquear, editar y guardar con confirmación (RF-44)
  await page.getByRole('button', { name: 'Armar prompt' }).click();
  await page.getByRole('button', { name: 'Ver prompt' }).first().click();
  await page.getByRole('button', { name: /Guardar consulta/ }).click();
  await page.getByRole('button', { name: 'Volver' }).click();
  assert(/Caso Aluber/.test(await page.locator('.lockbar').innerText()) && /Bloqueada/.test(await page.locator('.lockbar').innerText()), 'guardada con nombre y bloqueada');
  await links.nth(0).click();
  assert(await page.getByRole('dialog').count() === 0, 'bloqueada: tocar una carta no abre la hoja');
  await page.getByRole('button', { name: 'Desbloquear' }).click();
  await page.getByRole('button', { name: 'Estado del duelo' }).click();
  await page.getByLabel('N.º de turno (opcional)').fill('2');
  await page.getByRole('button', { name: 'Listo' }).click();
  assert(/cambios sin guardar/.test(await page.locator('.lockbar').innerText()), 'desbloqueada, avisa los cambios sin guardar');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  assert(dialogs.some((m) => /¿Guardar los cambios en «Caso Aluber»\?/.test(m)), 'pregunta antes de reemplazar la versión guardada');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ygo-assistant:history')).saved);
  assert(saved.length === 1 && saved[0].name === 'Caso Aluber' && saved[0].scenario.turnNumber === 2, 'los cambios quedan en la consulta guardada');
  await page.getByRole('button', { name: 'Historial de consultas' }).click();
  assert(/Caso Aluber/.test(await page.getByRole('dialog', { name: 'Historial' }).innerText()), 'el historial lista la guardada');
  await page.getByRole('dialog', { name: 'Historial' }).getByRole('button', { name: 'Listo' }).click();
  await page.screenshot({ path: OUT + '/6-bloqueada.png' });
  await page.getByRole('button', { name: 'Nuevo escenario' }).click();

  // Modo Carta
  await page.getByRole('tab', { name: 'Carta' }).click();
  await page.getByLabel('Buscar carta').fill('ash blossom');
  await page.getByRole('option', { name: /Ash Blossom/ }).click();
  await page.getByRole('button', { name: 'Armar prompt' }).click();
  await page.getByRole('button', { name: 'Ver prompt' }).first().click();
  assert(await page.getByRole('checkbox', { name: /Incluir borradores/ }).isChecked(), 'la preferencia de borradores se conserva');
  await page.getByRole('button', { name: 'Copiar prompt' }).click();
  await page.getByText('Prompt copiado').waitFor();
  const card = await page.evaluate(() => navigator.clipboard.readText());
  assert(!card.includes('# Cadena') && card.includes('## Ash Blossom & Joyous Spring'), 'Modo Carta: prompt sin sección de cadena (RP-03)');
  await page.screenshot({ path: OUT + '/5-modo-carta.png' });
  await page.getByRole('button', { name: 'Editar cadena' }).click();

  // Nuevo
  await page.getByRole('button', { name: 'Nuevo escenario' }).click();
  assert(await page.getByRole('button', { name: 'Armar prompt' }).count() === 0, '"Nuevo" limpia el escenario');

  assert(errors.length === 0, 'sin errores de consola (' + errors.join(' | ') + ')');
  await browser.close();
  console.log('\nE2E OK');
})().catch(async (e) => { console.error(e.message); try { await globalThis.__page?.screenshot({ path: OUT + '/fallo.png', fullPage: true }); } catch {} process.exit(1); });
