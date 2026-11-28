// T-050: marcar las apariciones de una tarea como hechas en la vista
// Semana.
//
// Cada aparición (una tarea en un día, y su número de vez si la tarea
// tiene más de una vez al día) tiene una casilla: al marcarla, la
// tarea queda hecha, el día cuenta cuántas lo están ("2/5 hechas") y
// la hecha se ve tachada. La marca se guarda (sobrevive a recargar la
// app) y se puede quitar.
//
// El recorrido:
//   1. Marcar la casilla del día de hoy: el contador del día sube, la
//      insignia se tacha y el cambio se anuncia en la región global
//      role="status" (#plannerStatus), diciendo el día y sus hechas.
//   2. Recargar la app: la tarea sigue hecha.
//   3. Desmarcar: la tarea vuelve a estar pendiente (y sigue así
//      después de recargar).
//   4. Una tarea con dos veces al día tiene dos casillas y cada una
//      tiene su propia marca.
//   5. La tarea hecha se ve tachada y mantiene el contraste AA en los
//      temas claro, oscuro y de alto contraste.
//   6. Los contadores de día NO son regiones role="status": en
//      «Próximas semanas» se pintan 84 días y no se anuncian a la vez.

import {
  abrirAppNueva,
  aspectoDe,
  crearTarea,
  elegirTema,
  esperarPintado,
  irASemana,
  irATareas,
  recargar,
} from '../helpers.mjs';

/** La celda del día de hoy en la vista Semana. */
const celdaDeHoy = () => $('#view-week .day-cell.is-today');

/** Las casillas de una celda (una por aparición). */
const casillasDe = (celda) => celda.$$('.task-check');

/** El texto del contador de hechas de una celda ("2/5 hechas"). */
const progresoDe = async (celda) => (await celda.$('.day-progress').getText()).trim();

/** Los roles de todos los contadores de día de la app (null si el
 *  elemento no tiene atributo role). */
const rolesDeLosContadores = () => browser.execute(() =>
  Array.from(document.querySelectorAll('.day-progress'))
    .map(el => el.getAttribute('role')),
);

/** El nombre del día de hoy tal como lo pone la app ("Lunes"). Se lee
 *  el textContent y no el texto pintado: el CSS pone el nombre del
 *  día en mayúsculas, pero el aviso lo dice como lo escribe la app. */
const nombreDeHoy = () => browser.execute(() =>
  document.querySelector('#view-week .day-cell.is-today .day-name')
    ?.textContent?.trim() ?? '',
);

/** Lo que la app ha dejado en la región role="status" global. */
const anuncio = () => browser.execute(
  () => document.getElementById('plannerStatus')?.textContent?.trim() ?? '',
);

describe('Marcar las tareas como hechas en la vista Semana (T-050)', () => {

  before(async () => {
    await abrirAppNueva();
    await crearTarea('Leer', 'daily');
  });

  it('la casilla del día marca la tarea como hecha y la cabecera cuenta las hechas', async () => {
    await irASemana();

    const celda = await celdaDeHoy();
    const casillas = await casillasDe(celda);
    expect(casillas.length).toBe(1);

    // Antes de marcar, el día no tiene ninguna hecha.
    expect(await progresoDe(celda)).toBe('0/1 hechas');

    await casillas[0].click();

    await browser.waitUntil(
      async () => (await progresoDe(celda)) === '1/1 hechas',
      { timeout: 5_000, timeoutMsg: 'El día no llegó a "1/1 hechas"' },
    );

    // La casilla está marcada.
    expect(await casillas[0].isSelected()).toBe(true);
  });

  it('la hecha se ve tachada y el cambio se anuncia en la región role="status" global', async () => {
    // El tachón: el estado no depende solo del color.
    const insignia = await aspectoDe('#view-week .day-cell.is-today .task-badge');
    expect(insignia.tachado).toContain('line-through');

    // El contador del día ya NO es una región role="status": en
    // «Próximas semanas» se pintan 84 días y, con un role="status" en
    // cada contador, se anunciaban todos de golpe. Ahora es texto
    // normal, sin región viva.
    const roles = await rolesDeLosContadores();
    expect(roles.length).toBeGreaterThan(0);
    expect(roles.every(r => r === null)).toBe(true);

    // Y la app deja el aviso del cambio en la región role="status"
    // global (lo que lee el lector de pantalla).
    const rolGlobal = await browser.execute(
      () => document.getElementById('plannerStatus')?.getAttribute('role') ?? '',
    );
    expect(rolGlobal).toBe('status');
    await browser.waitUntil(
      async () => (await anuncio()).includes('marcada como hecha'),
      { timeout: 5_000, timeoutMsg: 'El cambio no se ha anunciado en la región role="status"' },
    );

    // El aviso dice también cómo queda el día: "Lunes: 1/1 hechas".
    const nombreDia = await nombreDeHoy();
    await browser.waitUntil(
      async () => (await anuncio()).includes(`${nombreDia}: 1/1 hechas`),
      { timeout: 5_000, timeoutMsg: 'La región role="status" no dijo cuántas hechas quedan' },
    );
  });

  it('pintar «Próximas semanas» no deja regiones vivas ni anuncia nada', async () => {
    // La vista de todas las semanas pinta doce semanas (84 días):
    // ninguno de sus contadores es una región viva y el pintado no
    // escribe en la región global de estado (no anuncia por su cuenta).
    await browser.execute(() => {
      const region = document.getElementById('plannerStatus');
      if (region) region.textContent = '';
    });

    await esperarPintado(async () => {
      await $('button.nav-item[data-view="allWeeks"]').click();
    });
    await browser.waitUntil(
      async () => await browser.execute(() => {
        const vista = document.getElementById('view-allWeeks');
        if (!vista) return false;
        const celdas = vista.querySelectorAll('.day-cell');
        return celdas.length === 84
          && [...celdas].every(c => !!c.querySelector('.day-progress'));
      }),
      { timeout: 30_000, timeoutMsg: '«Próximas semanas» no pintó sus 84 días' },
    );

    // Ningún contador de día es una región viva…
    const roles = await browser.execute(() =>
      Array.from(document.querySelectorAll('#view-allWeeks .day-progress'))
        .map(el => el.getAttribute('role')),
    );
    expect(roles.length).toBe(84);
    expect(roles.every(r => r === null)).toBe(true);

    // …y en toda la vista no queda ninguna región role="status" ni
    // aria-live que se pueda disparar de golpe.
    const vivas = await browser.execute(() =>
      document.querySelectorAll(
        '#view-allWeeks [role="status"], #view-allWeeks [aria-live]',
      ).length,
    );
    expect(vivas).toBe(0);

    // Y el pintado no escribe nada en la región global de estado.
    expect(await anuncio()).toBe('');
  });

  it('la marca sobrevive a recargar la app', async () => {
    expect(await recargar()).toBe('app');
    await irASemana();

    const celda = await celdaDeHoy();
    const casillas = await casillasDe(celda);
    expect(casillas.length).toBe(1);
    expect(await casillas[0].isSelected()).toBe(true);
    expect(await progresoDe(celda)).toBe('1/1 hechas');
  });

  it('desmarcar la devuelve a pendiente (y sigue así tras recargar)', async () => {
    await irASemana();
    const celda = await celdaDeHoy();
    const casillas = await casillasDe(celda);

    await casillas[0].click();
    await browser.waitUntil(
      async () => (await progresoDe(celda)) === '0/1 hechas',
      { timeout: 5_000, timeoutMsg: 'El día no llegó a "0/1 hechas"' },
    );
    expect(await casillas[0].isSelected()).toBe(false);

    // Desmarcar también se anuncia: la región global dice cómo queda
    // el día.
    const nombreDia = await nombreDeHoy();
    await browser.waitUntil(
      async () => (await anuncio()).includes(`${nombreDia}: 0/1 hechas`),
      { timeout: 5_000, timeoutMsg: 'La región role="status" no dijo cuántas hechas quedan' },
    );

    // Y recargar no la vuelve a poner como hecha.
    expect(await recargar()).toBe('app');
    await irASemana();
    const trasRecargar = await celdaDeHoy();
    expect(await (await casillasDe(trasRecargar))[0].isSelected()).toBe(false);
    expect(await progresoDe(trasRecargar)).toBe('0/1 hechas');
  });

  it('borrar la tarea borra también sus marcas', async () => {
    // La marca vive con la tarea: si la tarea no está, su marca tampoco.
    await irASemana();
    let celda = await celdaDeHoy();
    await (await casillasDe(celda))[0].click();
    await browser.waitUntil(
      async () => (await progresoDe(celda)) === '1/1 hechas',
      { timeout: 5_000, timeoutMsg: 'No se pudo marcar la tarea antes de borrarla' },
    );

    // El id de la tarea marcada (para comprobar que su marca se va).
    const id = await browser.execute(() => window.PlannerApi.listTasks()[0]?.id ?? '');
    expect(id).not.toBe('');

    // Se borra la tarea desde la lista de Tareas (con "Gestionar" encendido,
    // que es lo que deja ver el botón de eliminar).
    await irATareas();
    if (!(await $('#editToggle').isSelected())) {
      const slider = await $('#editToggle + .slider');
      await slider.scrollIntoView();
      await slider.click();
    }
    await browser.waitUntil(
      async () => await browser.execute(() => {
        const btn = document.querySelector('#taskListMount .btn-trash');
        return !!btn && getComputedStyle(btn).display !== 'none';
      }),
      { timeout: 5_000, timeoutMsg: 'El botón de eliminar no apareció' },
    );
    await $('#taskListMount .btn-trash').click();

    // La vista Semana solo pinta los siete días si hay tareas: sin
    // ninguna muestra el estado vacío (T-056). Creamos una tarea que
    // cae en otro día (una sola vez, en el futuro) para que la semana
    // siga pintando los días y se pueda comprobar que el de hoy queda
    // vacío.
    await $('#taskName').setValue('Más tarde');
    await $('input[name="repeat"][value="no-repeat"]').click();
    await $('#taskDate').setValue('2099-01-01');
    await $('#addTaskBtn').click();

    // El día ya no tiene esa tarea...
    await irASemana();
    celda = await celdaDeHoy();
    expect((await casillasDe(celda)).length).toBe(0);
    expect(await progresoDe(celda)).toBe('');

    // ...y su marca se ha borrado con ella (si se quedara, la tarea
    // volvería como ya hecha al importarla otra vez).
    const marcas = await browser.execute(() => localStorage.getItem('Context_MARKS'));
    expect(marcas === null || !marcas.includes(id)).toBe(true);
  });

  describe('una tarea con más de una vez al día', () => {
    before(async () => {
      await irATareas();
      await $('#taskName').setValue('Doble');
      await $('#timesPerDay').setValue('2');
      await $('input[name="repeat"][value="daily"]').click();
      await $('#addTaskBtn').click();
    });

    it('cada vez tiene su propia casilla y su propia marca', async () => {
      await irASemana();
      const celda = await celdaDeHoy();
      const casillas = await casillasDe(celda);

      // Dos apariciones de «Doble» (la vez 1/2 y la vez 2/2).
      expect(casillas.length).toBe(2);
      expect(await progresoDe(celda)).toBe('0/2 hechas');

      await casillas[0].click();
      await browser.waitUntil(
        async () => (await progresoDe(celda)) === '1/2 hechas',
        { timeout: 5_000, timeoutMsg: 'El día no llegó a "1/2 hechas"' },
      );

      // La otra vez sigue sin marcar: son marcas distintas.
      expect(await casillas[0].isSelected()).toBe(true);
      expect(await casillas[1].isSelected()).toBe(false);

      // Y tras recargar, la marca de la primera vez sigue ahí.
      expect(await recargar()).toBe('app');
      await irASemana();
      const trasRecargar = await celdaDeHoy();
      const casillas2 = await casillasDe(trasRecargar);
      expect(await casillas2[0].isSelected()).toBe(true);
      expect(await casillas2[1].isSelected()).toBe(false);
      expect(await progresoDe(trasRecargar)).toBe('1/2 hechas');
    });
  });

  describe('la tarea hecha con contraste AA en cada tema', () => {
    const TEMAS = ['dark', 'light', 'contrast-light', 'contrast-dark'];

    for (const tema of TEMAS) {
      it(`la tarea hecha mantiene el contraste AA en el tema "${tema}"`, async () => {
        await elegirTema(tema);
        await irASemana();

        const celda = await celdaDeHoy();
        const casillas = await casillasDe(celda);
        expect(casillas.length).toBeGreaterThan(0);
        if (!(await casillas[0].isSelected())) await casillas[0].click();

        // La insignia de la hecha: tachada y con contraste AA (4.5:1)
        // sobre su fondo real.
        const hecha = await aspectoDe('#view-week .day-cell.is-today .task-item.is-done .task-badge');
        expect(hecha).not.toBeNull();
        expect(hecha.tachado).toContain('line-through');
        expect(hecha.ratio).toBeGreaterThanOrEqual(4.5);
      });
    }
  });
});
