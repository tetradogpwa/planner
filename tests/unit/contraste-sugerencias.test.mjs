// Pruebas de las sugerencias de contraste del editor de tema (T-107).
//
// El panel de contraste (ui/settings/contrastPanel.js) pinta un botón
// por cada corrección que propone la app. Ese botón lleva:
//   - `data-target`: la CLAVE del color que hay que cambiar (la usa
//     settings-card.js: `setColor(btn.dataset.target, btn.dataset.value)`),
//   - `data-value`: el color nuevo,
//   - una muestra «Aa» (`.contrast-fix-preview`) con la pareja tal como
//     quedaría si se aplicara ese cambio.
//
// Aquí no hay DOM real: el panel solo escribe HTML en un contenedor, así
// que se le da un contenedor de mentira y se lee el HTML que produce.
// Los dobles de localStorage y de window.matchMedia son los mismos que
// usa tests/unit/preferences.test.mjs: preferences.js los necesita al
// importarse.

import { test } from 'node:test';
import assert from 'node:assert/strict';

// ── Stubs de navegador ────────────────────────────────────────────────

class MemoryStorage {
  constructor() { this.m = new Map(); }
  getItem(k)    { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  clear()       { this.m.clear(); }
  key(i)        { return [...this.m.keys()][i] ?? null; }
  get length()  { return this.m.size; }
}
globalThis.localStorage = new MemoryStorage();

const mediaQuery = {
  matches: false,
  listeners: new Map(),
  addEventListener(tipo, fn) { this.listeners.set(tipo, fn); },
  removeEventListener(tipo, fn) {
    if (this.listeners.get(tipo) === fn) this.listeners.delete(tipo);
  },
};
globalThis.window = { matchMedia: () => mediaQuery };

const { customColors, CONTRAST_CHECKS } = await import('../../ui/settings/preferences.js');
const { renderContrast } = await import('../../ui/settings/contrastPanel.js');

// ── Los casos que se pintan ──────────────────────────────────────────
// 1. Los colores del tema claro con el texto principal muy claro: así
//    fallan varias parejas (texto sobre el fondo, sobre las tarjetas,
//    sobre los campos y sobre el menú) y la app propone oscurecer el
//    texto.
// 2. Con el texto gris y las tarjetas en gris medio: ahora el fondo de
//    la pareja es el color más claro y la app propone aclararlo, o sea
//    cambiar el color de FONDO de esa pareja (que puede ser 'surface',
//    no el fondo de la página).
const CASOS = [
  {
    nombre: 'texto principal demasiado claro',
    colores: { ...customColors({ base: 'light', colors: {} }), text: '#bbbbbb' },
  },
  {
    nombre: 'tarjetas en gris medio',
    colores: { ...customColors({ base: 'light', colors: {} }), text: '#767676', surface: '#a8a8a8' },
  },
];

/** Pinta el panel de contraste en un contenedor de mentira y devuelve
 *  el HTML que se pintó. */
function pintarContraste(colores) {
  const lista = { innerHTML: '' };
  const resumen = { textContent: '' };
  const cont = { querySelector: s => (s === '#contrastList' ? lista : resumen) };
  renderContrast(cont, colores);
  return lista.innerHTML;
}

/** Los botones de sugerencia que hay en el HTML pintado, con la pareja a
 *  la que pertenecen (buscada por su etiqueta). */
function sugerencias(html) {
  const encontradas = [];
  // Cada pareja de la lista es un <li class="contrast-item">.
  for (const bloque of html.split('<li').slice(1)) {
    const etiqueta = (bloque.match(/class="contrast-label">([^<]*)</) ?? [])[1];
    const check = CONTRAST_CHECKS.find(c => c.label === etiqueta);
    const reBoton =
      /<button\b[^>]*?data-target="([^"]*)"[^>]*?data-value="([^"]*)"[^>]*>([\s\S]*?)<\/button>/g;
    for (const m of bloque.matchAll(reBoton)) {
      const estilo = (m[3].match(/class="contrast-fix-preview"[\s\S]*?style="([^"]*)"/) ?? [])[1];
      encontradas.push({ check, etiqueta, target: m[1], valor: m[2], estilo });
    }
  }
  return encontradas;
}

/** Los colores de un `style="background:...;color:..."`. */
function coloresDe(estilo) {
  const salida = {};
  for (const parte of (estilo ?? '').split(';')) {
    const [prop, valor] = parte.split(':').map(s => s.trim());
    if (prop) salida[prop] = valor;
  }
  return salida;
}

/** Comprueba todas las sugerencias de un caso y devuelve la lista de
 *  fallos (vacía si todo está bien). */
function fallosDelCaso({ colores }) {
  const html = pintarContraste(colores);
  const encontradas = sugerencias(html);
  const errores = [];

  if (encontradas.length === 0) {
    return ['no se ha pintado ninguna sugerencia: la prueba no comprobaría nada'];
  }

  for (const s of encontradas) {
    const donde = `«${s.etiqueta}» (data-target="${s.target}", data-value="${s.valor}")`;

    // (1) data-target tiene que ser la CLAVE del color de la pareja, no
    // su papel ('fg' o 'bg'): con 'fg' el color no existe y con 'bg' se
    // cambia el fondo de la página en vez del de la pareja.
    if (s.target !== s.check.fg && s.target !== s.check.bg) {
      errores.push(
        `${donde}: data-target debería ser "${s.check.fg}" o "${s.check.bg}" ` +
        `(la clave del color de la pareja), no "${s.target}"`);
      continue;
    }

    // (2) La muestra «Aa» tiene que enseñar la pareja tal como quedaría:
    // el color nuevo en el lado que se cambia y el otro tal como está.
    const painted = coloresDe(s.estilo);
    if (s.target === s.check.fg) {
      if (painted.color !== s.valor) {
        errores.push(`${donde}: la muestra enseña el texto "${painted.color ?? '?'}" ` +
          `en vez del nuevo "${s.valor}"`);
      }
      if (painted.background !== colores[s.check.bg]) {
        errores.push(`${donde}: la muestra enseña el fondo "${painted.background ?? '?'}" ` +
          `en vez del de la pareja ("${colores[s.check.bg]}")`);
      }
    } else {
      if (painted.background !== s.valor) {
        errores.push(`${donde}: la muestra enseña el fondo "${painted.background ?? '?'}" ` +
          `en vez del nuevo "${s.valor}"`);
      }
      if (painted.color !== colores[s.check.fg]) {
        errores.push(`${donde}: la muestra enseña el texto "${painted.color ?? '?'}" ` +
          `en vez del de la pareja ("${colores[s.check.fg]}")`);
      }
    }
  }
  return errores;
}

// ── Las pruebas ───────────────────────────────────────────────────────

for (const caso of CASOS) {
  test(`las sugerencias de contraste cambian el color que falla (${caso.nombre})`, () => {
    const errores = fallosDelCaso(caso);
    assert.deepEqual(errores, [],
      `hay ${errores.length} sugerencia(s) que no cambian el color que falla:\n` +
      errores.map(e => `  · ${e}`).join('\n'));
  });
}
