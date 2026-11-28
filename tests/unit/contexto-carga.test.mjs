// Pruebas de la carga de las tareas GUARDADAS (context.js).
//
// Si las tareas guardadas no se pueden leer (una fecha que no existe,
// un JSON guardado a medias), la app arranca con la lista vacía, pero el
// texto original NO se puede perder: se copia a otra clave del
// almacenamiento (T-095). Si se dejara donde está, la primera edición
// lo pisaría para siempre y las tareas desaparecerían sin que nadie se
// entere.
//
// Sin DOM: se usa el ayudante `recargar-app.mjs`, que abre la app en
// un proceso nuevo con el almacenamiento que se le pasa (como en
// contexto-migracion.test.mjs y contexto-id.test.mjs): así se ve lo que
// ve quien abre la app.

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

// Lo que hay guardado: una tarea que se puede leer y otra con una
// fecha que no existe (31 de febrero). La segunda hace que la lectura
// entera falle.
const JSON_GUARDADO = JSON.stringify([
  { className: 'DailyTask', name: 'Agua',     total: 1, startDate: '2026-02-01', nDays: 1, id: 't-agua' },
  { className: 'DailyTask', name: 'Gimnasio', total: 1, startDate: '2026-02-31', nDays: 1, id: 't-gimnasio' },
]);

const CLAVE_TAREAS   = 'Context_TASKS';
const CLAVE_RESPALDO = 'Context_TASKS_RESPALDO';

const storage = new MemoryStorage();
storage.setItem(CLAVE_TAREAS, JSON_GUARDADO);
storage.setItem('Context_START_DATE', String(new Date(2026, 10, 23).getTime()));

// La edición del usuario: añade una tarea a la lista. Se usa
// `RestaurarTarea` (la vía que la app usa para deshacer un borrado)
// porque crea una tarea DE VERDAD y la guarda entera: la lista que hay
// en el almacenamiento se pisa, que es justo lo que hay que comprobar.
const EXPRESION_EDICION = `(() => {
  Context.RestaurarTarea({
    json: JSON.stringify([{ className: 'DailyTask', name: 'Nueva', total: 1, startDate: '2026-02-01', id: 't-nueva' }]),
    marcas: {},
    posicion: 0,
  });
  return {
    respaldo: localStorage.getItem('${CLAVE_RESPALDO}'),
    tareas:   localStorage.getItem('${CLAVE_TAREAS}'),
    nombres:  Context.Tasks.map(t => t.Name),
  };
})()`;

test('las tareas guardadas que no se pueden leer se copian a otra clave', () => {
  const respaldo = recargarApp(storage, `localStorage.getItem('${CLAVE_RESPALDO}')`);

  assert.equal(respaldo, JSON_GUARDADO,
    'la copia tiene que ser EXACTAMENTE el texto que había guardado');
});

test('la app sabe que la carga de las tareas falló', () => {
  assert.equal(recargarApp(storage, 'Context.CargaFallida'), true);
});

test('si las tareas se pueden leer, no hay carga fallida', () => {
  // El aviso de index.js solo sale cuando la carga ha fallado: con las
  // tareas bien guardadas no puede salir.
  const storageOk = new MemoryStorage();
  storageOk.setItem(CLAVE_TAREAS, JSON.stringify([
    { className: 'DailyTask', name: 'Agua', total: 1, startDate: '2026-02-01', nDays: 1, id: 't-agua' },
  ]));

  assert.equal(recargarApp(storageOk, 'Context.CargaFallida'), false);
});

test('la copia de las tareas sobrevive a la edición de la lista', () => {
  const resultado = recargarApp(storage, EXPRESION_EDICION);

  // La edición se ha hecho: la lista guardada ya no es la que había.
  assert.deepEqual(resultado.nombres, ['Nueva'], 'la tarea nueva se ha añadido');
  assert.notEqual(resultado.tareas, JSON_GUARDADO,
    'la edición ha pisado la lista guardada (si no, no se probaría nada)');

  // Y la copia sigue ahí, intacta: las tareas del usuario no se han
  // perdido.
  assert.equal(resultado.respaldo, JSON_GUARDADO,
    'la copia tiene que seguir siendo el texto original después de editar');
});
