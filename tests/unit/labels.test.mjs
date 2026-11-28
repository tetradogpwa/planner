// T-091: cada campo de la interfaz tiene su etiqueta con `for`.
//
// Un <label> que envuelve al campo (el "etiquetado implícito") no le
// dice al lector de pantalla a qué campo se refiere: el campo se queda
// sin nombre accesible. Para eso está el `for`, con el id del control.
//
// Aquí se comprueba, en TODOS los .html del frontend (los de ui/ en
// cascada e index.html), que:
//   * cada <label> tiene `for`;
//   * ese `for` apunta a un id que existe en el mismo fichero.
//
// Los ids que salen de una plantilla ({{...}} en el HTML de una
// tarjeta, ${...} en el JavaScript) también valen: el módulo los
// sustituye al montar la tarjeta, pero la etiqueta y el campo llevan
// el mismo marcador, así que se pueden emparejar aquí.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// tests/unit/ → tests/ → raíz del repo.
const RAIZ = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

// ── Lectura de los .html del frontend ──────────────────────────────────

/** Los <label ...> de un fichero, con sus atributos y su línea. */
function labelsDe(html) {
  const etiquetas = [];
  const re = /<label\b([^>]*)>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    etiquetas.push({ atributos: atributosDe(m[1]), linea: lineaDe(html, m.index) });
  }
  return etiquetas;
}

/** Los atributos de una etiqueta: `class="x" for="y"` → Map. */
function atributosDe(texto) {
  const atributos = new Map();
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let m;
  while ((m = re.exec(texto)) !== null) {
    atributos.set(m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? '');
  }
  return atributos;
}

/** Los ids que declara el fichero: el de cada elemento con `id`. */
function idsDe(html) {
  const ids = new Set();
  const re = /<[a-zA-Z][^>]*>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const id = atributosDe(m[0]).get('id');
    if (id) ids.add(id);
  }
  return ids;
}

/** La línea en la que está una posición del texto (para los avisos). */
function lineaDe(html, indice) {
  return html.slice(0, indice).split('\n').length;
}

/** Los marcadores de plantilla ({{...}} o ${...}) de un texto. */
function marcadoresDe(texto) {
  return [...texto.matchAll(/\{\{\s*\w+\s*\}\}|\$\{\s*\w+\s*\}/g)].map(m => m[0]);
}

/**
 * El patrón que tiene que cumplir un id para ser el campo al que
 * apunta una etiqueta cuyo `for` sale de una plantilla: los marcadores
 * valen como comodines (`{{nameId}}` casa con `{{nameId}}` y con
 * `taskName`). Devuelve null si el `for` no lleva ningún marcador.
 */
function patronDe(forId) {
  const SUSTITUTO = '\u0000';
  const marcadores = marcadoresDe(forId);
  if (marcadores.length === 0) return null;

  const conSustituto = forId.replace(/\{\{\s*\w+\s*\}\}|\$\{\s*\w+\s*\}/g, SUSTITUTO);
  const escapado = conSustituto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escapado.replace(new RegExp(SUSTITUTO, 'g'), '(.+?)')}$`);
}

/** ¿El `for` de una etiqueta apunta a algún campo del mismo fichero? */
function apuntaAUnCampo(ids, forId) {
  if (ids.has(forId)) return true;   // id normal: ya está en el fichero.

  // Id generado por una plantilla: el módulo lo sustituye al montar la
  // tarjeta. El campo lleva el mismo marcador, así que se busca con el
  // mismo patrón.
  const patron = patronDe(forId);
  if (!patron) return false;         // id normal que no existe: aviso.
  return [...ids].some(id => patron.test(id));
}

/** Todos los .html del frontend: los de ui/ (en cascada) e index.html. */
function ficherosHtml() {
  const lista = [];
  const recorrer = (dir) => {
    for (const entrada of readdirSync(dir, { withFileTypes: true })) {
      const ruta = join(dir, entrada.name);
      if (entrada.isDirectory()) recorrer(ruta);
      else if (entrada.name.endsWith('.html')) lista.push(ruta);
    }
  };
  recorrer(join(RAIZ, 'ui'));
  lista.push(join(RAIZ, 'index.html'));
  return lista;
}

/** Los .html del frontend con su contenido, y su ruta respecto al repo. */
function htmlDelFrontend() {
  return ficherosHtml().map(ruta => ({
    ruta: relative(RAIZ, ruta),
    html: readFileSync(ruta, 'utf8'),
  }));
}

// ── 1. Cada <label> tiene su `for` ─────────────────────────────────────

test('cada <label> de ui/ e index.html tiene su "for"', () => {
  const ficheros = htmlDelFrontend();
  assert.ok(ficheros.length > 0, 'no se ha encontrado ningún .html del frontend');

  let etiquetasVistas = 0;
  for (const { ruta, html } of ficheros) {
    for (const etiqueta of labelsDe(html)) {
      etiquetasVistas++;
      const forId = etiqueta.atributos.get('for');
      assert.ok(forId !== undefined,
        `${ruta}:${etiqueta.linea}: el <label> no tiene "for": sin él el campo no tiene nombre accesible`);
      assert.ok(forId.trim() !== '',
        `${ruta}:${etiqueta.linea}: el "for" del <label> está vacío`);
    }
  }

  // Que la comprobación no se quede sin hacer nada.
  assert.ok(etiquetasVistas > 0, 'no se ha encontrado ningún <label> que comprobar');
});

// ── 2. El `for` apunta a un campo de verdad del mismo fichero ───────────

test('el "for" de cada <label> apunta a un id del mismo fichero', () => {
  for (const { ruta, html } of htmlDelFrontend()) {
    const ids = idsDe(html);
    for (const etiqueta of labelsDe(html)) {
      const forId = etiqueta.atributos.get('for')?.trim() ?? '';
      if (forId === '') continue;   // el aviso lo da la prueba de arriba.

      assert.ok(apuntaAUnCampo(ids, forId),
        `${ruta}:${etiqueta.linea}: el <label for="${forId}"> no apunta a ningún campo de este fichero`);
    }
  }
});
