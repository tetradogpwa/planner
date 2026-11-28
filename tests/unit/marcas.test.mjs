// Pruebas del almacén de marcas de «hecho» (context.js, T-050).
//
// Una marca dice que una APARICIÓN está hecha: la tarea (por su id
// estable), el día (por su fecha real 'YYYY-MM-DD') y el número de vez
// (para las tareas con más de una vez al día). Se guardan en su propia
// clave del almacenamiento, aparte de las tareas.
//
// Sin DOM: simulamos un localStorage mínimo, como en context.test.mjs.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { recargarApp } from './helpers/recargar-app.mjs';

/** localStorage mínimo basado en Map: suficiente para context.js. */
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

const { Context } = await import('../../context.js');

// ── Marcar y desmarcar ─────────────────────────────────────────────────

test('una marca recién puesta se puede consultar', () => {
  Context.Mark('tarea-1', '2026-11-25', 0);
  assert.equal(Context.IsMarked('tarea-1', '2026-11-25', 0), true);
});

test('lo que no está marcado no aparece como marcado', () => {
  Context.Mark('tarea-1', '2026-11-25', 0);
  assert.equal(Context.IsMarked('tarea-2', '2026-11-25', 0), false);
  assert.equal(Context.IsMarked('tarea-1', '2026-11-26', 0), false);
  assert.equal(Context.IsMarked('tarea-1', '2026-11-25', 1), false);
});

test('desmarcar devuelve la aparición a pendiente', () => {
  Context.Mark('tarea-1', '2026-11-25', 0);
  Context.Unmark('tarea-1', '2026-11-25', 0);
  assert.equal(Context.IsMarked('tarea-1', '2026-11-25', 0), false);
});

test('cada vez de una tarea es una marca distinta', () => {
  Context.Mark('tarea-1', '2026-11-25', 0);
  Context.Mark('tarea-1', '2026-11-25', 1);

  assert.equal(Context.IsMarked('tarea-1', '2026-11-25', 0), true);
  assert.equal(Context.IsMarked('tarea-1', '2026-11-25', 1), true);

  // Desmarcar una no toca la otra.
  Context.Unmark('tarea-1', '2026-11-25', 0);
  assert.equal(Context.IsMarked('tarea-1', '2026-11-25', 0), false);
  assert.equal(Context.IsMarked('tarea-1', '2026-11-25', 1), true);
});

test('marcar dos veces la misma aparición no la duplica', () => {
  Context.Mark('tarea-doble', '2026-11-25', 0);
  Context.Mark('tarea-doble', '2026-11-25', 0);

  // La vez 0 queda guardada UNA sola vez: marcar dos veces lo mismo
  // no puede dejar la marca repetida en la lista del día.
  assert.deepEqual(Context.GetMarks('tarea-doble')['2026-11-25'], [0]);
  assert.equal(Context.IsMarked('tarea-doble', '2026-11-25', 0), true);

  // Y al desmarcar, la aparición vuelve a estar pendiente.
  Context.Unmark('tarea-doble', '2026-11-25', 0);
  assert.equal(Context.IsMarked('tarea-doble', '2026-11-25', 0), false);
});

test('las marcas de un día no se mezclan con las de otro', () => {
  Context.Mark('tarea-1', '2026-11-25', 0);
  assert.equal(Context.IsMarked('tarea-1', '2026-11-26', 0), false);
  Context.Mark('tarea-1', '2026-11-26', 0);
  assert.equal(Context.IsMarked('tarea-1', '2026-11-25', 0), true);
  assert.equal(Context.IsMarked('tarea-1', '2026-11-26', 0), true);
});

test('las marcas de una tarea no tocan las de otra', () => {
  Context.Mark('tarea-1', '2026-11-25', 0);
  Context.Mark('tarea-2', '2026-11-25', 0);
  Context.ClearMarks('tarea-1');
  assert.equal(Context.IsMarked('tarea-1', '2026-11-25', 0), false);
  assert.equal(Context.IsMarked('tarea-2', '2026-11-25', 0), true);
});

// ── Persistencia ───────────────────────────────────────────────────────

test('las marcas se guardan en su propia clave del almacenamiento', () => {
  // Se empieza de cero: esta prueba mira cómo queda lo guardado.
  localStorage.removeItem('Context_MARKS');
  Context.Mark('tarea-9', '2026-11-25', 2);

  const crudo = localStorage.getItem('Context_MARKS');
  assert.ok(crudo, 'las marcas tienen que estar guardadas en Context_MARKS');
  const tareas = localStorage.getItem('Context_TASKS');
  assert.ok(!tareas || !tareas.includes('tarea-9'),
    'las marcas no se guardan dentro de las tareas');

  // La marca se indexa por id de tarea, fecha y número de vez.
  const marcas = JSON.parse(crudo);
  assert.deepEqual(Object.keys(marcas), ['tarea-9']);
  assert.deepEqual(Object.keys(marcas['tarea-9']), ['2026-11-25']);
  assert.deepEqual(marcas['tarea-9']['2026-11-25'], [2]);
});

test('las marcas sobreviven a recargar la app', () => {
  Context.Mark('tarea-3', '2026-12-01', 0);

  // Recargar la app es abrirla en un proceso nuevo: lee el
  // almacenamiento otra vez.
  const recargado = recargarApp(localStorage, `({
    marcada: Context.IsMarked('tarea-3', '2026-12-01', 0),
    otroDia: Context.IsMarked('tarea-3', '2026-12-02', 0),
  })`);

  assert.equal(recargado.marcada, true);
  assert.equal(recargado.otroDia, false);
});

test('un almacenamiento de marcas que no se puede leer no rompe la app', () => {
  localStorage.setItem('Context_MARKS', '{esto no es json');

  const recargado = recargarApp(localStorage, `(() => {
    // Y se puede seguir marcando con normalidad.
    Context.Mark('tarea-4', '2026-12-03', 0);
    return {
      antes: Context.IsMarked('tarea-3', '2026-12-01', 0),
      nueva: Context.IsMarked('tarea-4', '2026-12-03', 0),
    };
  })()`);

  assert.equal(recargado.antes, false);
  assert.equal(recargado.nueva, true);
});

// ── Datos que no valen ────────────────────────────────────────────────

test('una fecha que no existe se rechaza', () => {
  assert.throws(() => Context.Mark('tarea-1', '2026-02-31', 0), /Fecha inválida/);
  assert.throws(() => Context.Mark('tarea-1', '31-12-2026', 0), /Fecha inválida/);
  assert.throws(() => Context.Mark('tarea-1', '', 0), /Fecha inválida/);
});

test('un id de tarea vacío se rechaza', () => {
  assert.throws(() => Context.Mark('', '2026-11-25', 0), /Identificador de tarea inválido/);
  assert.throws(() => Context.Mark(null, '2026-11-25', 0), /Identificador de tarea inválido/);
});

test('un número de vez inválido se rechaza', () => {
  assert.throws(() => Context.Mark('tarea-1', '2026-11-25', -1), /Número de vez inválido/);
  assert.throws(() => Context.Mark('tarea-1', '2026-11-25', 1.5), /Número de vez inválido/);
});

test('consultar una marca con datos que no valen devuelve false (no lanza)', () => {
  assert.equal(Context.IsMarked('tarea-1', '2026-02-31', 0), false);
  assert.equal(Context.IsMarked('', '2026-11-25', 0), false);
});

// ── Todas las marcas (copia de seguridad, T-054) ───────────────────────

test('GetAllMarks devuelve todas las marcas, por id y por fecha', () => {
  Context.ClearAllMarks();
  Context.Mark('tarea-a', '2026-11-25', 0);
  Context.Mark('tarea-a', '2026-11-26', 1);
  Context.Mark('tarea-b', '2026-11-25', 0);

  const marcas = Context.GetAllMarks();
  assert.deepEqual(Object.keys(marcas).sort(), ['tarea-a', 'tarea-b']);
  assert.deepEqual(marcas['tarea-a']['2026-11-25'], [0]);
  assert.deepEqual(marcas['tarea-a']['2026-11-26'], [1]);
  assert.deepEqual(marcas['tarea-b']['2026-11-25'], [0]);
});

test('GetAllMarks devuelve una copia: lo que se guarda no se puede tocar', () => {
  Context.ClearAllMarks();
  Context.Mark('tarea-a', '2026-11-25', 0);

  const marcas = Context.GetAllMarks();
  marcas['tarea-a']['2026-11-25'].push(9);
  delete marcas['tarea-a'];

  assert.equal(Context.IsMarked('tarea-a', '2026-11-25', 0), true);
  assert.deepEqual(Context.GetAllMarks()['tarea-a']['2026-11-25'], [0]);
});

test('SetAllMarks sustituye todas las marcas por las dadas', () => {
  Context.ClearAllMarks();
  Context.Mark('tarea-vieja', '2026-11-25', 0);

  Context.SetAllMarks({
    'tarea-nueva': { '2026-11-27': [0, 1] },
  });

  assert.equal(Context.IsMarked('tarea-vieja', '2026-11-25', 0), false);
  assert.equal(Context.IsMarked('tarea-nueva', '2026-11-27', 0), true);
  assert.equal(Context.IsMarked('tarea-nueva', '2026-11-27', 1), true);
});

test('SetAllMarks con marcas que no valen deja la lista de marcas vacía', () => {
  Context.ClearAllMarks();
  Context.Mark('tarea-a', '2026-11-25', 0);

  Context.SetAllMarks('esto no son marcas');

  assert.deepEqual(Context.GetAllMarks(), {});
});
