// Pruebas del arranque del servidor MCP (T-083).
//
// El arranque vive en UN solo sitio: `arrancarServidorMcp`, en
// ui/mcp/mcp-state.js. Antes lo hacían `index.js` (al cargar la app,
// si el interruptor estaba activo) y la tarjeta de Ajustes (al mover
// el interruptor), cada uno con sus propias llamadas a la capa
// nativa. Aquí se vigila que:
//
//   * al arrancar se pide el token a la capa nativa y SEGUIDO se
//     arranca el servidor con ese token y el puerto pedido,
//   * sin token no se arranca el servidor (arrancarlo sin token
//     dejaría un servidor que no acepta ninguna petición),
//   * ningún otro fichero del frontend llama a 'mcp_start'.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { arrancarServidorMcp } from '../../ui/mcp/mcp-state.js';

// tests/unit/ → tests/ → raíz del repo.
const RAIZ = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

/** Invoke falso: apunta las llamadas y devuelve un token. */
function invokeFalso(token = 'token-de-prueba') {
  const llamadas = [];
  const invoke = async (comando, args) => {
    llamadas.push([comando, args]);
    if (comando === 'mcp_token') return token;
    return null;
  };
  return { llamadas, invoke };
}

/** Los ficheros del frontend: `ui/` (con sus carpetas) e `index.js`. */
function ficherosFrontend() {
  const lista = [join(RAIZ, 'index.js')];
  const recorrer = directorio => {
    for (const nombre of readdirSync(directorio)) {
      const ruta = join(directorio, nombre);
      if (statSync(ruta).isDirectory()) recorrer(ruta);
      else lista.push(ruta);
    }
  };
  recorrer(join(RAIZ, 'ui'));
  return lista;
}

// ── El arranque ───────────────────────────────────────────────────────

test('arrancar el servidor pide el token y luego lo pasa a mcp_start', async () => {
  const { llamadas, invoke } = invokeFalso();

  await arrancarServidorMcp(41300, invoke);

  assert.deepEqual(llamadas.map(c => c[0]), ['mcp_token', 'mcp_start'],
    'primero se pide el token a la capa nativa y luego se arranca el servidor');
  assert.deepEqual(llamadas[1][1], { port: 41300, token: 'token-de-prueba' },
    'el servidor arranca con el puerto pedido y con el token de la capa nativa');
});

test('sin token no se arranca el servidor', async () => {
  const { llamadas, invoke } = invokeFalso('');

  await assert.rejects(
    () => arrancarServidorMcp(41300, invoke),
    /token/,
    'sin token hay que avisar, no arrancar un servidor inútil',
  );
  assert.deepEqual(llamadas.map(c => c[0]), ['mcp_token'],
    'sin token no se llama a mcp_start');
});

test('el arranque del servidor está en un solo sitio', () => {
  // Solo ui/mcp/mcp-state.js puede llamar a 'mcp_start': si otro
  // fichero lo hiciera, el arranque volvería a estar duplicado.
  const donde = ficherosFrontend()
    .filter(ruta => readFileSync(ruta, 'utf8').includes("'mcp_start'"))
    .map(ruta => relative(RAIZ, ruta));

  assert.deepEqual(donde, ['ui/mcp/mcp-state.js'],
    "el comando 'mcp_start' solo puede estar en ui/mcp/mcp-state.js");
});
