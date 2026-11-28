// T-090: los emojis decorativos van con aria-hidden="true".
//
// Los emojis (y otros glifos) que solo decoran —el icono de un botón,
// el de un título, el de un mensaje— no aportan nada a quien usa un
// lector de pantalla: si no van marcados con aria-hidden="true", el
// lector los pronuncia ("check mark button", "papelera", "sol") y el
// mensaje suena a máquina.
//
// Aquí no hay DOM: se miran los ficheros que se empaquetan en la app
// (index.html, las tarjetas de ui/ y los .js de ui/, que pintan HTML
// con plantillas) y se comprueba que todo glifo está dentro de un
// elemento con aria-hidden="true" o dentro de un botón con aria-label
// (los botones que son SOLO un icono se nombran con aria-label, y
// entonces el icono no se anuncia: el nombre del botón es el del
// aria-label, no el del icono).
//
// Los glifos que se pintan desde JavaScript se comprueban en el
// propio sitio: ui/emoji.js es el módulo donde se decide que un
// glifo decorativo queda oculto, y todo glifo de un .js tiene que
// pasar por sus ayudantes.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as emojis from '../../ui/emoji.js';

// tests/unit/ → tests/ → raíz del repo.
const RAIZ = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

/** Un glifo decorativo: un emoji o un signo que la interfaz usa de
 *  adorno. `\p{Extended_Pictographic}` no cubre ✓ ✗ ✕ ni las flechas
 *  (↗ ↘ ↺), así que se añaden a mano. */
const GLIFO = /[\p{Extended_Pictographic}\p{Emoji_Presentation}\u2190-\u21FF\u2713-\u2718\uFF0B]/gu;

/** Los ayudantes de ui/emoji.js: el sitio donde se decide que un
 *  glifo decorativo queda oculto para el lector de pantalla. Un
 *  glifo que se les pasa ya va escondido. */
const AYUDANTES = Object.keys(emojis).filter((n) => typeof emojis[n] === 'function');

/** Las etiquetas que no tienen contenido: no se apilan. */
const SIN_CONTENIDO = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

/** Una etiqueta de HTML (con sus atributos) o su cierre. */
const ETIQUETA = /<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)\/?>/g;

// ── Los ficheros que se miran ─────────────────────────────────────────

/** Todos los ficheros de un directorio, recursivamente. */
function ficherosDe(dir, Extension) {
  const encontrados = [];
  const recorrer = (d) => {
    for (const entrada of readdirSync(d, { withFileTypes: true })) {
      const ruta = join(d, entrada.name);
      if (entrada.isDirectory()) recorrer(ruta);
      else if (entrada.name.endsWith(Extension)) encontrados.push(ruta);
    }
  };
  recorrer(dir);
  return encontrados.sort();
}

/** Los HTML que se empaquetan en la app: index.html y las tarjetas. */
function htmlDeLaApp() {
  return [join(RAIZ, 'index.html'), ...ficherosDe(join(RAIZ, 'ui'), '.html')];
}

/** Los .js de la interfaz: los que pintan el HTML de las tarjetas. */
function jsDeLaInterfaz() {
  return ficherosDe(join(RAIZ, 'ui'), '.js');
}

// ── El detector ───────────────────────────────────────────────────────

/** Los comentarios de un HTML, tapados (un emoji dentro de un
 *  comentario no se pinta y no se lee). */
function taparComentariosHtml(fuente) {
  return fuente.replace(/<!--[\s\S]*?-->/g, (comentario) =>
    comentario.replace(/[^\n]/g, ' '));
}

/** Los comentarios de un JS, tapados (y sin tocar los textos, que
 *  pueden llevar // dentro). Los huecos se dejan como espacios para
 *  que los índices y las líneas no cambien. */
function taparComentariosJs(fuente) {
  const out = [...fuente];
  let i = 0;
  while (i < fuente.length) {
    const c = fuente[i];
    if (c === '/' && fuente[i + 1] === '/') {
      while (i < fuente.length && fuente[i] !== '\n') { out[i] = ' '; i++; }
      continue;
    }
    if (c === '/' && fuente[i + 1] === '*') {
      while (i < fuente.length && !(fuente[i] === '*' && fuente[i + 1] === '/')) {
        if (fuente[i] !== '\n') out[i] = ' ';
        i++;
      }
      if (i < fuente.length) { out[i] = ' '; out[i + 1] = ' '; i += 2; }
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      const comilla = c;
      i++;
      while (i < fuente.length) {
        if (fuente[i] === '\\') { i += 2; continue; }
        if (fuente[i] === comilla) { i++; break; }
        i++;
      }
      continue;
    }
    i++;
  }
  return out.join('');
}

/** Cierra el elemento `etiqueta` de la pila (y los que estaban
 *  dentro). Si no está, se quita el de arriba: el HTML puede venir
 *  troceado y no hay que romperse por eso. */
function cerrar(pila, etiqueta) {
  for (let i = pila.length - 1; i >= 0; i--) {
    if (pila[i].etiqueta === etiqueta) { pila.length = i; return; }
  }
  pila.pop();
}

/** ¿Está el glifo dentro de algo que lo esconde? */
function estaOculto(pila) {
  return pila.some(e => e.oculto || e.conNombre || e.opcion);
}

/** La posición en la que empieza cada línea del texto. */
function iniciosDeLinea(texto) {
  const inicios = [0];
  for (let i = 0; i < texto.length; i++) {
    if (texto[i] === '\n') inicios.push(i + 1);
  }
  return inicios;
}

/** La línea en la que está la posición `indice` del texto. */
function lineaDe(inicios, indice) {
  let lo = 0;
  let hi = inicios.length - 1;
  while (lo < hi) {
    const medio = Math.ceil((lo + hi) / 2);
    if (inicios[medio] <= indice) lo = medio;
    else hi = medio - 1;
  }
  return lo + 1;
}

/** ¿Está el glifo en los argumentos de una llamada a un ayudante de
 *  ui/emoji.js? (esos ya se encargan de esconderlo). */
function dentroDeAyudante(texto, indice) {
  for (const nombre of AYUDANTES) {
    const re = new RegExp(`(?<![\\w$.])${nombre}\\s*\\(`, 'g');
    let encontrada;
    while ((encontrada = re.exec(texto)) !== null) {
      let nivel = 0;
      for (let i = encontrada.index + encontrada[0].length - 1; i < texto.length; i++) {
        if (i === indice) return true;
        if (texto[i] === '(') nivel++;
        else if (texto[i] === ')') { nivel--; if (nivel === 0) break; }
      }
    }
  }
  return false;
}

/**
 * Los glifos de un fichero que se leerían en voz alta.
 *
 *  `esJs` cambia la regla: en un .js el glifo puede estar en una
 *  plantilla, y entonces se acepta que se le pase a uno de los
 *  ayudantes de ui/emoji.js (que es quien lo esconde).
 */
function problemasDe(nombre, fuente, { esJs = false } = {}) {
  const texto = esJs ? taparComentariosJs(fuente) : taparComentariosHtml(fuente);
  const inicios = iniciosDeLinea(texto);
  const pila = [];
  const problemas = [];
  let leido = 0;

  const revisar = (trozo, inicio) => {
    for (const glifo of trozo.matchAll(GLIFO)) {
      const indice = inicio + glifo.index;
      if (estaOculto(pila)) continue;
      if (esJs && dentroDeAyudante(texto, indice)) continue;
      problemas.push(
        `${nombre}:${lineaDe(inicios, indice)}: el glifo "${glifo[0]}" no va ` +
        'dentro de un elemento con aria-hidden="true" (ni en un botón con aria-label)');
    }
  };

  for (const etiqueta of texto.matchAll(ETIQUETA)) {
    revisar(texto.slice(leido, etiqueta.index), leido);
    leido = etiqueta.index + etiqueta[0].length;

    const nombre = etiqueta[1].toLowerCase();
    const atributos = etiqueta[2] ?? '';
    if (etiqueta[0].startsWith('</')) { cerrar(pila, nombre); continue; }
    if (etiqueta[0].endsWith('/>') || SIN_CONTENIDO.has(nombre)) continue;

    pila.push({
      etiqueta: nombre,
      oculto: /aria-hidden\s*=\s*["']true["']/i.test(atributos),
      conNombre: nombre === 'button' && /aria-label\s*=\s*["'][^"']+["']/i.test(atributos),
      // Dentro de un <option> el HTML no admite etiquetas: el icono
      // va en el texto y no hay forma de esconderlo.
      opcion: nombre === 'option' || nombre === 'optgroup',
    });
  }
  revisar(texto.slice(leido), leido);

  return problemas;
}

// ── Las pruebas ───────────────────────────────────────────────────────

test('todos los glifos de los HTML de la app están dentro de un aria-hidden', () => {
  const problemas = [];
  for (const fichero of htmlDeLaApp()) {
    problemas.push(...problemasDe(relative(RAIZ, fichero), readFileSync(fichero, 'utf8')));
  }

  assert.deepEqual(
    problemas, [],
    'Estos glifos se leerían en voz alta (el lector de pantalla pronuncia ' +
    'el icono en vez de callárselo). Enciérralos en un ' +
    '<span aria-hidden="true">…</span>:\n' + problemas.join('\n'),
  );
});

test('todos los glifos de los .js de la interfaz están dentro de un aria-hidden', () => {
  const problemas = [];
  for (const fichero of jsDeLaInterfaz()) {
    problemas.push(...problemasDe(
      relative(RAIZ, fichero), readFileSync(fichero, 'utf8'), { esJs: true }));
  }

  assert.deepEqual(
    problemas, [],
    'Estos glifos se leerían en voz alta. Pásalos por los ayudantes de ' +
    'ui/emoji.js (iconoOculto, nodoIconoOculto) o enciérralos en un ' +
    '<span aria-hidden="true">…</span>:\n' + problemas.join('\n'),
  );
});

test('ui/emoji.js: el icono decorativo sale con aria-hidden', () => {
  assert.equal(emojis.iconoOculto('✓'), '<span aria-hidden="true">✓</span>');
});

test('el detector ve un ✓ que no va con aria-hidden', () => {
  const problemas = problemasDe('prueba.html', '<p>✓ Se lee bien</p>');
  assert.equal(problemas.length, 1);
  assert.match(problemas[0], /✓/);
});

test('el detector ve un ✕ de un botón sin aria-label', () => {
  const problemas = problemasDe(
    'prueba.js', 'const b = `<button class="x">✕ Quitar</button>`;', { esJs: true });
  assert.equal(problemas.length, 1);
  assert.match(problemas[0], /✕/);
});

test('el detector no ve un ✓ que sí va con aria-hidden', () => {
  assert.deepEqual(
    problemasDe('prueba.html', '<p><span aria-hidden="true">✓</span> Se lee bien</p>'),
    [],
  );
});

test('el detector no ve un ✕ que va por el ayudante de ui/emoji.js', () => {
  assert.deepEqual(
    problemasDe(
      'prueba.js',
      'const b = `<button class="x">${iconoOculto(\'✕\')} Quitar</button>`;',
      { esJs: true },
    ),
    [],
  );
});
