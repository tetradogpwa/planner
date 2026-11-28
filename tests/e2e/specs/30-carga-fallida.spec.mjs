// T-095: si las tareas guardadas no se pueden leer, no se pierden al
// editar y el usuario se entera al arrancar.
//
// Cuando el JSON guardado no se puede leer (una fecha que no existe,
// un guardado a medias), la app arranca con la lista vacía. Antes de
// la primera edición, el texto original se copia a otra clave del
// almacenamiento (Context_TASKS_RESPALDO) y al arrancar sale un aviso
// (una región role="status") que le dice al usuario que sus tareas no
// están donde las dejó.
//
// La prueba maneja la app real: guarda en el almacenamiento un JSON con
// una tarea buena y otra con una fecha que no existe, recarga (como
// quien cierra la app y la vuelve a abrir) y mira lo que ve.

import {
  abrirAppNueva,
  crearTarea,
  nombresDeTareas,
  recargar,
} from '../helpers.mjs';

// Lo que hay guardado: una tarea que se puede leer y otra con una fecha
// que no existe (31 de febrero). La segunda hace que la lectura entera
// falle.
const JSON_GUARDADO = JSON.stringify([
  { className: 'DailyTask', name: 'Agua',     total: 1, startDate: '2026-02-01', nDays: 1, id: 't-agua' },
  { className: 'DailyTask', name: 'Gimnasio', total: 1, startDate: '2026-02-31', nDays: 1, id: 't-gimnasio' },
]);

describe('Carga fallida de las tareas guardadas (T-095)', () => {

  it('al arrancar avisa de que no ha podido leer las tareas y deja una copia', async () => {
    await abrirAppNueva();

    // Con las tareas bien guardadas no sale ningún aviso: el aviso es
    // solo del arranque en el que la carga ha fallado.
    expect(await $('.aviso').isExisting()).toBe(false);

    // Guardamos las tareas que no se pueden leer y recargamos: es lo
    // que pasa si el almacenamiento se guardó a medias.
    await browser.execute((json) => {
      localStorage.setItem('Context_TASKS', json);
    }, JSON_GUARDADO);
    expect(await recargar()).toBe('app');

    // El aviso sale...
    const aviso = $('.aviso');
    await aviso.waitForDisplayed({ timeout: 5_000 });
    expect((await aviso.getText()).trim()).toContain('No se han podido leer tus tareas guardadas');

    // ...es una región role="status" (es lo que anuncia el lector de
    // pantalla)...
    const rol = await browser.execute(
      () => document.querySelector('.aviso')?.getAttribute('role') ?? '',
    );
    expect(rol).toBe('status');

    // ...y el texto original de las tareas está guardado en otra clave:
    // no se ha perdido nada.
    const respaldo = await browser.execute(
      () => localStorage.getItem('Context_TASKS_RESPALDO'),
    );
    expect(respaldo).toBe(JSON_GUARDADO);
  });

  it('la copia de las tareas sobrevive a la edición de la lista', async () => {
    // Editamos la lista como haría una persona: añadimos una tarea.
    await crearTarea('Nueva', 'daily');
    await browser.waitUntil(
      async () => (await $$('#taskListMount .task-row')).length === 1,
      { timeout: 5_000, timeoutMsg: 'La tarea nueva no llegó a la lista' },
    );
    expect(await nombresDeTareas()).toEqual(['Nueva']);

    // La lista guardada ya no es la que había (si no, la prueba no
    // probaría nada).
    const guardada = await browser.execute(
      () => localStorage.getItem('Context_TASKS'),
    );
    expect(guardada).not.toBe(JSON_GUARDADO);

    // Y la copia sigue intacta: las tareas del usuario no se han
    // perdido al editar.
    const respaldo = await browser.execute(
      () => localStorage.getItem('Context_TASKS_RESPALDO'),
    );
    expect(respaldo).toBe(JSON_GUARDADO);
  });

});
