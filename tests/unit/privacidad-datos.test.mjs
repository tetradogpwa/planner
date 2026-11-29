// T-106: la política de privacidad nombra los datos que guarda la app.
//
// La política decía, de forma genérica, que se guardaban «tareas,
// hábitos, fechas y configuraciones». Eso ya no describe lo que la
// app guarda en el dispositivo: las marcas de «hecho» de cada día, los
// temas de color guardados, el estado del servidor MCP… y tampoco
// decía dónde se guarda el token de acceso del servidor MCP.
//
// Aquí se lee el texto real de `legal/PRIVACY.md` y se comprueba que
// nombra esos datos, que dice dónde se guarda el token y que sigue
// diciendo que la app NO muestra anuncios (la edición gratuita).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// tests/unit/ → tests/ → raíz del repo.
const RAIZ = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const PRIVACY = readFileSync(join(RAIZ, 'legal', 'PRIVACY.md'), 'utf8');

/**
 * El texto tal y como se escribe en el fichero: el Markdown va con
 * líneas cortadas, así que una frase puede partirse entre dos líneas.
 * Para buscar cosas se aplana el espacio en blanco.
 */
function normalizar(texto) {
  return texto.replace(/\s+/g, ' ');
}

/**
 * Los datos que la app guarda en el dispositivo (sacados del código:
 * context.js, ui/settings/preferences.js, ui/settings/savedThemes.js,
 * ui/mcp/mcp-state.js) y que la política tiene que nombrar.
 *
 * Cada entrada es [nombre, patrón]: el patrón tiene que aparecer en el
 * texto de la política.
 */
const DATOS = [
  ['las tareas',                     /las tareas/i],
  ['la fecha de inicio',             /fecha de inicio/i],
  ['las marcas de «hecho»',          /marcas de «hecho»/],
  ['las preferencias de apariencia', /preferencias de apariencia/i],
  ['los temas de color guardados',   /temas de color guardados/i],
  ['el menú lateral plegado',        /menú lateral.*plegado/i],
  ['el estado del servidor MCP',     /estado del servidor MCP/i],
];

/** Los datos que la política no nombra. */
function sinNombrar(texto) {
  return DATOS.filter(([, patron]) => !patron.test(normalizar(texto))).map(([nombre]) => nombre);
}

// ── 1. Los datos que la app guarda, nombrados uno a uno ───────────────

test('la política nombra los datos que la app guarda en el dispositivo', () => {
  assert.deepEqual(
    sinNombrar(PRIVACY),
    [],
    'PRIVACY.md tiene que nombrar los datos que la app guarda en el dispositivo:\n  '
      + sinNombrar(PRIVACY).join('\n  '),
  );
});

// ── 2. Dónde se guarda el token del servidor MCP ──────────────────────

test('la política dice dónde se guarda el token del servidor MCP', () => {
  const texto = normalizar(PRIVACY);

  assert.match(texto, /mcp-token/,
    'PRIVACY.md tiene que nombrar el fichero donde se guarda el token del servidor MCP');
  assert.match(texto, /directorio de datos/i,
    'PRIVACY.md tiene que decir que el token vive en el directorio de datos de la app');
  assert.match(texto, /solo por el usuario/i,
    'PRIVACY.md tiene que decir que el token solo lo puede leer el usuario');
});

// ── 3. La edición gratuita sigue sin anuncios ─────────────────────────

test('la política sigue diciendo que la app no muestra anuncios', () => {
  assert.match(normalizar(PRIVACY), /no muestra anuncios/i,
    'PRIVACY.md tiene que seguir diciendo que la Aplicación no muestra anuncios');
});

// ── 4. La comprobación mira de verdad ────────────────────────────────

test('la comprobación detecta una política que no nombra las marcas de «hecho»', () => {
  const sinMarcas = normalizar(PRIVACY).replace(/marcas de «hecho»/g, 'lo ya completado');

  assert.doesNotMatch(sinMarcas, /marcas de «hecho»/,
    'el texto de prueba sigue teniendo las marcas: el replace no ha hecho nada');
  assert.deepEqual(
    sinNombrar(sinMarcas),
    ['las marcas de «hecho»'],
    'una política sin las marcas de «hecho» tiene que verse como incompleta',
  );
});
