// T-085: los ficheros que citan los textos legales existen de verdad.
//
// Los documentos de `legal/` nombran ficheros del repositorio: el
// bundle de html2pdf, el módulo con las URL públicas, los textos que
// se guardan por si hay que reactivar la monetización… Si uno de esos
// ficheros no está, el documento miente: el usuario lee que la app
// distribuye un fichero de licencia que no va dentro.
//
// Lo que se comprueba:
//   · Que toda ruta con carpeta citada en `legal/*.md` exista en el
//     repositorio.
//   · Que el fichero de licencia del bundle (`.LICENSE.txt`), que el
//     propio bundle menciona en su cabecera, exista en `vendor/` si un
//     texto legal dice que se distribuye.
//   · Que la comprobación vea de verdad las citas y detecte una ruta
//     inexistente: si no, se iría en verde sin comprobar nada.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// tests/unit/ → tests/ → raíz del repo.
const RAIZ = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const LEGAL = join(RAIZ, 'legal');

/** Carpetas del repo en las que los textos legales buscan ficheros. */
const CARPETAS = ['vendor', 'legal', 'ui', 'back', 'ads', 'src-tauri', 'docs'];

/** Una ruta con carpeta escrita entre comillas invertidas. */
const RUTA = new RegExp(
  '`((?:' + CARPETAS.join('|') + ')/[^`\\s]+)`',
  'g',
);

/**
 * El fichero de licencia del bundle. El bundle de html2pdf lleva en su
 * cabecera «For license information please see
 * html2pdf.bundle.min.js.LICENSE.txt», pero ese fichero no viaja con
 * él: si un texto legal dice que se distribuye, tiene que estar en
 * `vendor/` (junto al bundle). Sin barra: los que la llevan los
 * comprueba la regla de las rutas con carpeta.
 */
const LICENCIA = /`([^`\s/]*LICENSE\.txt)`/gi;

/** Las citas de ficheros de un texto legal. */
function citas(texto) {
  const encontradas = [];
  for (const [, ruta] of texto.matchAll(RUTA)) encontradas.push(ruta);
  for (const [, nombre] of texto.matchAll(LICENCIA)) encontradas.push(nombre);
  return encontradas;
}

/** ¿Está el fichero de licencia del bundle en `vendor/`? */
function existeLicencia(nombre) {
  const sufijo = nombre.replace(/^\./, '');
  const enVendor = readdirSync(join(RAIZ, 'vendor')).some((n) => n.endsWith(sufijo));
  return enVendor || existsSync(join(RAIZ, nombre));
}

/** Las citas de un texto legal que NO están en el repositorio. */
function citasQueFaltan(texto) {
  const faltan = [];
  for (const cita of citas(texto)) {
    const existe = cita.includes('/')
      ? existsSync(join(RAIZ, cita))
      : existeLicencia(cita);
    if (!existe) faltan.push(cita);
  }
  return faltan;
}

// ── 1. Todo fichero citado en legal/ existe ──────────────────────────

test('todos los ficheros que citan los textos legales existen', () => {
  const documentos = readdirSync(LEGAL).filter((n) => n.endsWith('.md'));
  assert.ok(documentos.length > 0, 'legal/ tiene que tener documentos .md');

  const faltan = [];
  for (const nombre of documentos) {
    const texto = readFileSync(join(LEGAL, nombre), 'utf8');
    for (const cita of citasQueFaltan(texto)) {
      faltan.push(`${nombre} cita ${cita}, que no está en el repositorio`);
    }
  }

  assert.deepEqual(
    faltan,
    [],
    'Los textos legales no pueden citar ficheros que no existen:\n  ' + faltan.join('\n  '),
  );
});

// ── 2. La comprobación mira de verdad ────────────────────────────────

test('la comprobación ve las citas de los textos legales', () => {
  const documentos = readdirSync(LEGAL).filter((n) => n.endsWith('.md'));
  const total = documentos.reduce(
    (suma, nombre) => suma + citas(readFileSync(join(LEGAL, nombre), 'utf8')).length,
    0,
  );
  assert.ok(total > 0, 'los textos legales tienen que citar algún fichero del repo');

  // El bundle de html2pdf es el que se distribuye en `vendor/`: si la
  // cita desaparece, la comprobación de arriba ya no vigila nada.
  const licencias = readFileSync(join(LEGAL, 'THIRD_PARTY_LICENSES.md'), 'utf8');
  assert.ok(
    citas(licencias).includes('vendor/html2pdf.bundle.min.js'),
    'THIRD_PARTY_LICENSES.md tiene que citar el bundle de html2pdf',
  );
});

test('la comprobación avisa de una ruta que no existe', () => {
  assert.deepEqual(
    citasQueFaltan('Se distribuye en `vendor/este-fichero-no-existe.js`.'),
    ['vendor/este-fichero-no-existe.js'],
  );
  assert.deepEqual(
    citasQueFaltan('El bundle lleva su licencia en `.LICENSE.txt`.'),
    ['.LICENSE.txt'],
  );
});
