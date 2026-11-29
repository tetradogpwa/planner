// Recorrido de la vista Ajustes y sus pestañas (T-022):
//
//   1. El menú lateral tiene solo "Ajustes" (icono ⚙️ aria-hidden)
//      tras el divisor. Desaparecen "Gestión datos", "Imprimir / PDF",
//      "Apariencia", "Legal y privacidad" y "Accesibilidad".
//
//   2. Al pulsar el botón Ajustes del menú, se abre la pestaña
//      Apariencia y el foco va al encabezado #view-ajustes-heading.
//
//   3. Las pestañas tienen el patrón ARIA tablist: role=tablist en
//      la barra, role=tab con aria-selected en cada pestaña, role=tabpanel
//      con aria-labelledby en cada panel. tabindex itinerante: solo la
//      pestaña activa tiene tabindex=0.
//
//   4. Cada pestaña muestra un contenido distinto: al menos un
//      elemento propio (el selector que comprueba cada pestaña se ha
//      elegido del HTML interno de la tarjeta correspondiente, no del
//      tablist).
//
//   5. Flecha izquierda/derecha, Inicio y Fin cambian de pestaña y
//      mueven el foco al tab nuevo (no al panel).
//
//   6. Alt+4…Alt+8 abren Ajustes directamente en la pestaña correcta
//      y enfocan la pestaña activa (no el encabezado).
//
//   7. PlannerApi.navigate acepta los alias heredados (data, print,
//      legal, accessibility, settings) y abre Ajustes en la pestaña
//      correspondiente. listViews devuelve los nombres canónicos.
//
//   8. La pestaña Asistente (MCP) expone #mcpTitle, #mcpEnabled,
//      #mcpToken y los mismos selectores que la antigua sección de
//      ui/settings; el server sigue funcionando con el mismo flujo.
//
//   9. Editar un color con un tema predefinido activo (T-108): el
//      color editado se guarda, el borrador parte del tema que se
//      estaba viendo y cargar una base con un predefinido activo pasa
//      a «Personalizado» con esa base.

import { Key } from 'webdriverio';
import {
  abrirAppNueva,
  elegirTema,
  esperarPestanaAjustes,
  esperarPintado,
  irAPestanaAjustes,
  navegarVistaAlt,
} from '../helpers.mjs';

describe('Vista Ajustes con pestañas', () => {

  before(async () => {
    await abrirAppNueva();
  });

  // ── 1. Menú lateral: solo Ajustes tras el divisor ──────────────────

  it('el menú lateral tiene "Ajustes" tras el divisor y no las entradas antiguas', async () => {
    const items = await $$('.nav-item[data-view]').map(b => b.getAttribute('data-view'));
    expect(items).toContain('tasks');
    expect(items).toContain('week');
    expect(items).toContain('allWeeks');
    expect(items).toContain('ajustes');
    expect(items).not.toContain('data');
    expect(items).not.toContain('print');
    expect(items).not.toContain('settings');
    expect(items).not.toContain('legal');
    expect(items).not.toContain('accessibility');
    // Icono decorativo.
    const navBtn = await $('button.nav-item[data-view="ajustes"]');
    await expect(navBtn.$('.nav-icon')).toHaveAttribute('aria-hidden', 'true');
    // Etiqueta "Ajustes": el icono lleva aria-hidden y WebdriverIO
    // getText() lo salta, así que leemos el textContent del .nav-label
    // directamente. El botón sigue mostrando "Ajustes" como etiqueta
    // accesible y visual.
    const labelText = await browser.execute(() => {
      const btn = document.querySelector('button.nav-item[data-view="ajustes"]');
      return btn?.querySelector('.nav-label')?.textContent?.trim() ?? '';
    });
    expect(labelText).toBe('Ajustes');
  });

  // ── 2. Abrir Ajustes desde el menú enfoca el encabezado ────────────

  it('abrir Ajustes desde el menú muestra Apariencia y enfoca #view-ajustes-heading', async () => {
    // Volvemos a Tareas para que setView("ajustes") desde el menú
    // sea un cambio real de vista. navegarVistaAlt espera al aviso de
    // pintado de la app ('planner:painted').
    await navegarVistaAlt(1);

    // El clic en Ajustes también espera al pintado: la vista se activa
    // antes de pintarse, así que leer el foco nada más clicar podía
    // leer el estado del pintado anterior.
    await esperarPintado(async () => {
      await $('button.nav-item[data-view="ajustes"]').click();
    });
    await $('#view-ajustes-heading').waitForDisplayed();

    // aria-current="page" en el botón del menú.
    const ariaCurrent = await $('button.nav-item[data-view="ajustes"]')
      .getAttribute('aria-current');
    expect(ariaCurrent).toBe('page');

    // El encabezado de la vista recibe el foco.
    const focusedId = await browser.execute(() => document.activeElement?.id);
    expect(focusedId).toBe('view-ajustes-heading');

    // La pestaña Apariencia está seleccionada por defecto.
    const selected = await browser.execute(() => {
      const tab = document.querySelector('.ajustes-tab[data-tab="appearance"]');
      return tab?.getAttribute('aria-selected');
    });
    expect(selected).toBe('true');
  });

  // ── 3. Patrón ARIA tablist y tabindex itinerante ──────────────────

  it('la barra de pestañas sigue el patrón ARIA tablist', async () => {
    const tablist = await $('[role="tablist"]');
    await expect(tablist).toHaveAttribute('aria-label');

    // Cada pestaña tiene role=tab, aria-selected, aria-controls, tabindex.
    const tabs = await $$('.ajustes-tab');
    expect(tabs.length).toBeGreaterThanOrEqual(4);
    for (const tab of tabs) {
      await expect(tab).toHaveAttribute('role', 'tab');
      const controls = await tab.getAttribute('aria-controls');
      expect(controls).toMatch(/^ajustes-panel-/);
      const sel = await tab.getAttribute('aria-selected');
      expect(['true', 'false']).toContain(sel);
    }

    // Solo la pestaña activa tiene tabindex=0.
    const tabindexes = await browser.execute(() => {
      const tabs = Array.from(document.querySelectorAll('.ajustes-tab'));
      return tabs.map(t => ({
        tab:     t.dataset.tab,
        tabindex: t.getAttribute('tabindex'),
        selected: t.getAttribute('aria-selected'),
      }));
    });
    const activos = tabindexes.filter(t => t.tabindex === '0');
    expect(activos).toHaveLength(1);
    expect(activos[0].selected).toBe('true');

    // Cada panel tiene role=tabpanel y aria-labelledby apuntando a
    // su pestaña.
    const paneles = await browser.execute(() => {
      const ps = Array.from(document.querySelectorAll('.ajustes-panel'));
      return ps.map(p => ({
        id:       p.id,
        labelledby: p.getAttribute('aria-labelledby'),
        hidden:   p.hidden,
      }));
    });
    for (const p of paneles) {
      expect(p.labelledby).toBe(`ajustes-tab-${p.id.replace('ajustes-panel-', '')}`);
    }
    // Solo un panel está visible.
    const visibles = paneles.filter(p => !p.hidden);
    expect(visibles).toHaveLength(1);
  });

  // ── 4. Cada pestaña tiene contenido propio ─────────────────────────

  const checksPestanas = [
    { tab: 'appearance',   marker: 'input[name="theme"]',     titulo: 'Apariencia' },
    { tab: 'accessibility', marker: '#accessibility-shortcuts', titulo: 'Accesibilidad' },
    { tab: 'data',         marker: '#importJsonInput',         titulo: 'Datos' },
    { tab: 'print',        marker: '#printWeekBtn',            titulo: 'Imprimir y PDF' },
    { tab: 'legal',        marker: 'a[data-doc="PRIVACY"]',    titulo: 'Legal' },
  ];

  for (const { tab, marker, titulo } of checksPestanas) {
    it(`la pestaña "${titulo}" muestra su contenido propio`, async () => {
      await navegarVistaAlt(6); // Ajustes › Apariencia
      // Clic sobre la pestaña destino y espera a que su contenido esté
      // montado (el panel se muestra antes de que su tarjeta exista).
      await irAPestanaAjustes(tab);
      // El selector característico existe en el panel.
      const existe = await browser.execute(
        ({ tab, sel }) => document.querySelector(`#ajustes-panel-${tab} ${sel}`) !== null,
        { tab, sel: marker },
      );
      expect(existe).toBe(true);
    });
  }

  it('Borrar tareas está como último bloque de la pestaña Datos', async () => {
    await irAPestanaAjustes('data');
    // El botón #clearAllBtn está dentro del último bloque (.export-row-danger)
    // de la pestaña Datos: comprobamos que viene después de #exportJsonBtn
    // y de #importJsonInput en el orden del DOM.
    const orden = await browser.execute(() => {
      const panel = document.getElementById('ajustes-panel-data');
      const ids = ['importJsonInput', 'exportJsonBtn', 'clearAllBtn'];
      return ids
        .map(id => ({ id, idx: panel.querySelector(`#${id}`)
          ? Array.from(panel.querySelectorAll('*')).indexOf(panel.querySelector(`#${id}`))
          : -1 }));
    });
    expect(orden[0].idx).toBeGreaterThanOrEqual(0);
    expect(orden[1].idx).toBeGreaterThanOrEqual(0);
    expect(orden[2].idx).toBeGreaterThanOrEqual(0);
    expect(orden[0].idx).toBeLessThan(orden[1].idx);
    expect(orden[1].idx).toBeLessThan(orden[2].idx);
  });

  it('la pestaña Accesibilidad contiene los tamaños de letra Y los atajos de teclado', async () => {
    await irAPestanaAjustes('accessibility');
    const tieneEscala = await browser.execute(() =>
      document.querySelectorAll('#ajustes-panel-accessibility input[name="textScale"]').length > 0
    );
    expect(tieneEscala).toBe(true);
    const tienePartes  = await browser.execute(() =>
      !!document.querySelector('#ajustes-panel-accessibility #sizesReset')
    );
    expect(tienePartes).toBe(true);
    const tieneIconos = await browser.execute(() =>
      !!document.querySelector('#ajustes-panel-accessibility #navIconSize')
    );
    expect(tieneIconos).toBe(true);
    const tieneAtajos  = await browser.execute(() =>
      document.querySelectorAll('#ajustes-panel-accessibility kbd').length > 0
    );
    expect(tieneAtajos).toBe(true);
  });

  it('la pestaña Apariencia NO contiene los tamaños de letra ni los atajos', async () => {
    await irAPestanaAjustes('appearance');
    const noEscala = await browser.execute(() =>
      document.querySelectorAll('#ajustes-panel-appearance input[name="textScale"]').length === 0
    );
    expect(noEscala).toBe(true);
    const noAtajos = await browser.execute(() =>
      document.querySelectorAll('#ajustes-panel-appearance kbd').length === 0
    );
    expect(noAtajos).toBe(true);
  });

  // ── 5. Navegación por teclado entre pestañas ───────────────────────

  it('flechas izquierda/derecha, Inicio y Fin cambian de pestaña y mueven el foco', async () => {
    // Empezamos en Apariencia (pestaña por defecto al abrir Ajustes).
    await browser.execute(() => {
      const tab = document.querySelector('.ajustes-tab[data-tab="appearance"]');
      tab?.focus();
    });
    const inicio = await browser.execute(
      () => document.activeElement?.dataset?.tab || '',
    );
    expect(inicio).toBe('appearance');

    // Flecha derecha → Accesibilidad.
    await browser.keys(Key.ArrowRight);
    const trasDerecha = await browser.execute(
      () => document.activeElement?.dataset?.tab || '',
    );
    expect(trasDerecha).toBe('accessibility');
    await expect($('#ajustes-tab-accessibility')).toHaveAttribute('aria-selected', 'true');
    await expect($('#ajustes-panel-accessibility')).toBeDisplayed();

    // Inicio → primera pestaña visible (Apariencia, oculta la
    // Asistente MCP solo en esa build).
    await browser.keys(Key.Home);
    const trasInicio = await browser.execute(
      () => document.activeElement?.dataset?.tab || '',
    );
    expect(trasInicio).toBe('appearance');

    // Fin → última pestaña visible.
    await browser.keys(Key.End);
    const trasFin = await browser.execute(
      () => document.activeElement?.dataset?.tab || '',
    );
    const idxUltima = await browser.execute(() => {
      const tabs = Array.from(document.querySelectorAll('.ajustes-tab')).filter(t => !t.hidden);
      const t = tabs[tabs.length - 1];
      return t?.dataset.tab;
    });
    expect(trasFin).toBe(idxUltima);

    // Flecha izquierda desde la última vuelve hacia atrás.
    await browser.keys(Key.ArrowLeft);
    const trasIzquierda = await browser.execute(
      () => document.activeElement?.dataset?.tab || '',
    );
    expect(trasIzquierda).not.toBe(idxUltima);
  });

  // ── 6. Alt+4…Alt+8 abren la pestaña correcta y enfocan la pestaña ───

  const atajosPestana = [
    { n: 4, tab: 'data' },
    { n: 5, tab: 'print' },
    { n: 6, tab: 'appearance' },
    { n: 7, tab: 'legal' },
    { n: 8, tab: 'accessibility' },
  ];

  for (const { n, tab } of atajosPestana) {
    it(`Alt+${n} abre Ajustes en la pestaña "${tab}" y enfoca la pestaña`, async () => {
      // Volvemos a Tareas para que el atajo mueva de vista.
      // navegarVistaAlt espera al aviso de pintado de la app.
      await navegarVistaAlt(1);
      await navegarVistaAlt(n);

      await browser.waitUntil(
        async () => await browser.execute(
          t => !document.getElementById(`ajustes-panel-${t}`).hidden,
          tab,
        ),
        { timeout: 5_000, timeoutMsg: `Alt+${n} no abrió la pestaña ${tab}` },
      );
      // La pestaña está seleccionada.
      await expect($(`#ajustes-tab-${tab}`)).toHaveAttribute('aria-selected', 'true');
      // El foco está en la pestaña, no en el encabezado de la vista.
      const focusedTab = await browser.execute(t => {
        const tabEl = document.querySelector(`.ajustes-tab[data-tab="${t}"]`);
        return document.activeElement === tabEl;
      }, tab);
      expect(focusedTab).toBe(true);
    });
  }

  // ── 7. PlannerApi.navigate y listViews ─────────────────────────────

  it('PlannerApi.listViews devuelve las 4 vistas canónicas y listAjustesTabs las pestañas', async () => {
    const result = await browser.execute(() => ({
      views: window.PlannerApi.listViews(),
      tabs:  window.PlannerApi.listAjustesTabs(),
    }));
    expect(result.views).toEqual(
      expect.arrayContaining(['tasks', 'week', 'allWeeks', 'ajustes']),
    );
    expect(result.views).not.toContain('accessibility');
    expect(result.views).not.toContain('data');
    expect(result.tabs).toEqual(
      expect.arrayContaining(['data', 'print', 'legal', 'accessibility', 'appearance']),
    );
    expect(result.tabs).not.toContain('ajustes');
  });

  const aliasesNavigate = [
    { alias: 'data',         tab: 'data' },
    { alias: 'print',        tab: 'print' },
    { alias: 'legal',        tab: 'legal' },
    { alias: 'accessibility', tab: 'accessibility' },
    { alias: 'settings',     tab: 'appearance' },
  ];

  for (const { alias, tab } of aliasesNavigate) {
    it(`PlannerApi.navigate("${alias}") abre Ajustes en la pestaña "${tab}"`, async () => {
      // Volvemos a Tareas (esperando al aviso de pintado).
      await esperarPintado(async () => {
        await browser.execute(() => window.PlannerApi.navigate('tasks'));
      });
      await $('#view-tasks-heading').waitForDisplayed();
      // La navegación también espera al pintado, y luego a que el
      // panel de la pestaña esté montado: el panel se muestra antes de
      // que su tarjeta exista.
      await esperarPintado(async () => {
        await browser.execute(a => window.PlannerApi.navigate(a), alias);
      });
      await esperarPestanaAjustes(tab);
      await expect($(`#ajustes-tab-${tab}`)).toHaveAttribute('aria-selected', 'true');
    });
  }

  it('PlannerApi.navigate("ajustes") abre Ajustes en la pestaña Apariencia (defecto)', async () => {
    await esperarPintado(async () => {
      await browser.execute(() => window.PlannerApi.navigate('tasks'));
    });
    await $('#view-tasks-heading').waitForDisplayed();
    await esperarPintado(async () => {
      await browser.execute(() => window.PlannerApi.navigate('ajustes'));
    });
    await esperarPestanaAjustes('appearance');
    await expect($('#ajustes-tab-appearance')).toHaveAttribute('aria-selected', 'true');
  });

  it('PlannerApi.navigate("no-existe") lanza "Vista inválida"', async () => {
    await browser.execute(() => {
      try {
        window.PlannerApi.navigate('no-existe');
        window.__navigateOk = true;
        window.__navigateErr = null;
      } catch (e) {
        window.__navigateOk = false;
        window.__navigateErr = e.message;
      }
    });
    const result = await browser.execute(() => ({
      ok:  window.__navigateOk,
      err: window.__navigateErr,
    }));
    expect(result.ok).toBe(false);
    expect(result.err).toMatch(/Vista inválida/);
  });

  // ── 8. La pestaña Asistente (MCP) expone los mismos controles ──────

  it('la pestaña Asistente (MCP) expone #mcpTitle y los controles del servidor', async () => {
    await irAPestanaAjustes('mcp');
    // #mcpTitle, #mcpEnabled, #mcpToken, #mcpPort existen dentro del panel.
    const ids = ['mcpTitle', 'mcpEnabled', 'mcpToken', 'mcpPort'];
    for (const id of ids) {
      const existe = await browser.execute(i =>
        document.querySelector(`#ajustes-panel-mcp #${i}`) !== null,
        id,
      );
      expect(existe).toBe(true);
    }
    // El comando para conectar está formado con el token y el puerto.
    // El token lo pide la capa nativa (T-033), así que puede tardar un
    // momento en aparecer: esperamos a que tenga el formato completo.
    await browser.waitUntil(
      async () => /^[0-9a-f]{64}$/.test(await $('#mcpToken').getValue()),
      { timeout: 5000, timeoutMsg: 'El token del MCP no apareció en el campo' },
    );
    const port  = await $('#mcpPort').getValue();
    const token = await $('#mcpToken').getValue();
    const cmd   = await $('#mcpCmd').getValue();
    expect(cmd).toContain(`http://127.0.0.1:${port}/mcp`);
    expect(cmd).toContain(token);
  });

  // ── Atajo '?' muestra la ayuda con los nuevos nombres ──────────────

  it('la ayuda "?" empareja cada tecla con su pestaña ("Alt+N" → "Ajustes › …")', async () => {
    // Salimos de Ajustes para que '?' no esté enfocado en una pestaña.
    await browser.execute(() => {
      const btn = document.querySelector('button.nav-item[data-view="tasks"]');
      btn?.focus();
    });
    await browser.keys([Key.Shift, '/']);
    await $('#shortcuts-modal').waitForDisplayed();
    // Emparejamos cada <dt> con su <dd> hermano (dt.nextElementSibling)
    // y comprobamos que "Alt + N" mapea al destino correcto. El
    // textContent del dt incluye espacios y separadores entre <kbd>;
    // los normalizamos para no acoplarnos al formato exacto.
    const pares = await browser.execute(() => {
      const dts = Array.from(document.querySelectorAll('#shortcuts-modal dt'));
      const out = [];
      for (const dt of dts) {
        const dd = dt.nextElementSibling;
        // Normaliza espacios: juntar/rtrim deja el texto en una forma
        // estable independiente de cómo se partan los <kbd>.
        const tecla = (dt.textContent || '').replace(/\s+/g, ' ').trim();
        const desc  = (dd?.textContent || '').replace(/\s+/g, ' ').trim();
        out.push({ tecla, desc });
      }
      return out;
    });
    // Comprobamos las cinco entradas Alt+4..Alt+8 de la sección
    // "Navegación" del diálogo. Usamos matches para que el texto sea
    // robusto a cambios menores en el formato del dt.
    const esperados = [
      { tecla: /Alt\s*\+\s*4\b/, desc: /Ir a Ajustes › Datos\b/ },
      { tecla: /Alt\s*\+\s*5\b/, desc: /Ir a Ajustes › Imprimir y PDF\b/ },
      { tecla: /Alt\s*\+\s*6\b/, desc: /Ir a Ajustes › Apariencia\b/ },
      { tecla: /Alt\s*\+\s*7\b/, desc: /Ir a Ajustes › Legal\b/ },
      { tecla: /Alt\s*\+\s*8\b/, desc: /Ir a Ajustes › Accesibilidad\b/ },
    ];
    for (const { tecla, desc } of esperados) {
      const encontrado = pares.some(p => tecla.test(p.tecla) && desc.test(p.desc));
      expect(encontrado).toBe(true);
    }
    // Cierra el diálogo para no contaminar el resto de la suite.
    await browser.keys(Key.Escape);
    await browser.waitUntil(
      async () => (await browser.execute(
        () => document.getElementById('shortcuts-modal').hidden,
      )) === true,
      { timeout: 3_000, timeoutMsg: 'La ayuda no se cerró con Escape' },
    );
  });

  // ── Limpieza: cerramos cualquier diálogo abierto por si acaso ──────
  afterEach(async () => {
    await browser.execute(() => {
      const help = document.getElementById('shortcuts-modal');
      if (help) help.hidden = true;
      const legal = document.getElementById('legal-modal');
      if (legal) legal.hidden = true;
    });
  });
});

// ── Editar un color con un tema predefinido activo (T-108) ───────────
//
// Con un tema predefinido («Oscuro», «Claro»…) activo, el primer color
// que se edita tiene que:
//   1. quedarse guardado (no perderse al pasar a «Personalizado»),
//   2. dejar el borrador partiendo de ese tema (su base es ese tema).
// Y cargar una base con un predefinido activo tiene que pasar a
// «Personalizado» con esa base.
//
// La app ya está abierta (la abrió el describe de arriba): por eso este
// describe no vuelve a abrirla.

describe('Editar un color con un tema predefinido activo (T-108)', () => {

  // Las preferencias, tal y como quedan guardadas en el navegador.
  const prefsGuardadas = () => browser.execute(
    () => JSON.parse(localStorage.getItem('a11yPrefs')),
  );

  // Centra un elemento en la ventana antes de pulsarlo: la barra
  // superior de la app es fija y lo tapa si el navegador lo deja
  // arriba al hacer scroll (el clic sale "intercepted").
  const verEnCentro = (selector) => browser.execute(
    (sel) => document.querySelector(sel)?.scrollIntoView({ block: 'center' }),
    selector,
  );

  // Elige un tema con un clic real sobre su radio, como haría una
  // persona. Antes se centra el radio en la ventana (la pestaña
  // Apariencia es larga y el scroll lo lleva .content).
  const elegirTemaCentrado = async (valor) => {
    await verEnCentro(`input[name="theme"][value="${valor}"]`);
    await elegirTema(valor);
  };

  // Activa el modo edición (si no lo está). El <input> está
  // visualmente oculto: se pulsa el slider visible que tiene al lado,
  // como haría una persona.
  const activarModoEdicion = async () => {
    const yaEsta = await browser.execute(
      () => document.getElementById('customEditToggle')?.checked === true,
    );
    if (!yaEsta) {
      await verEnCentro('#customEditToggle + .settings-slider');
      const slider = await $('#customEditToggle + .settings-slider');
      await slider.click();
    }
    await browser.waitUntil(
      async () => await browser.execute(
        () => document.getElementById('customEditToggle')?.checked === true,
      ),
      { timeout: 5_000, timeoutMsg: 'No se activó el modo edición' },
    );
  };

  // Elige una opción del desplegable «Empezar desde». El <select> se
  // cambia por script (el clic sobre la <option> de un desplegable
  // cerrado no es fiable) y se avisa con el mismo evento que dispara
  // el ratón al elegirla.
  const elegirBase = async (valor) => {
    await browser.execute((v) => {
      const select = document.querySelector('#customBase');
      if (!select) throw new Error('No existe el desplegable #customBase');
      select.value = v;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }, valor);
    await browser.waitUntil(
      async () => await browser.execute(
        () => document.querySelector('#customBase')?.value ?? '',
      ) === valor,
      { timeout: 5_000, timeoutMsg: `El desplegable no quedó en «${valor}»` },
    );
  };

  // Pulsa «Cargar estos colores» (el botón está junto al desplegable).
  const cargarBase = async () => {
    await verEnCentro('#customBaseApply');
    await $('#customBaseApply').click();
  };

  it('con un predefinido activo, el color editado se guarda y el borrador parte de ese tema', async () => {
    // Tema predefinido «Oscuro».
    await elegirTemaCentrado('dark');
    await activarModoEdicion();

    // Escribimos un color nuevo en el campo hexadecimal del texto
    // principal y avisamos a la app con el mismo evento que dispara
    // el teclado ('input'). Se hace de una sola vez para que la app
    // reciba el cambio una vez, como cuando la persona termina de
    // escribir.
    await browser.execute(() => {
      const campo = document.querySelector('#hex-text');
      if (!campo) throw new Error('No existe el campo #hex-text');
      campo.value = '#ff8800';
      campo.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const prefs = await prefsGuardadas();
    // Ha pasado a «Personalizado»…
    expect(prefs.theme).toBe('custom');
    // …el borrador parte del tema que se estaba viendo…
    expect(prefs.custom.base).toBe('dark');
    // …y el color que se eligió se ha guardado (no se ha perdido).
    expect(prefs.custom.colors.text).toBe('#ff8800');
    // El campo enseña el color que de verdad tiene el tema.
    expect(await $('#hex-text').getValue()).toBe('#ff8800');
  });

  it('cargar una base con un predefinido activo pasa a Personalizado con esa base', async () => {
    await elegirTemaCentrado('dark');
    await activarModoEdicion();

    // En «Empezar desde» elegimos el estilo «Claro» y cargamos sus
    // colores con el botón.
    await elegirBase('light');
    await cargarBase();

    const prefs = await prefsGuardadas();
    expect(prefs.theme).toBe('custom');
    expect(prefs.custom.base).toBe('light');
  });

  it('cargar un tema guardado con un predefinido activo pasa a Personalizado con ese tema', async () => {
    await elegirTemaCentrado('dark');
    await activarModoEdicion();

    // Un borrador que parte del estilo «Claro»…
    await elegirBase('light');
    await cargarBase();

    // …del que se guarda un tema propio («Mi tema»).
    await verEnCentro('#customName');
    await $('#customName').setValue('Mi tema');
    await verEnCentro('#customSave');
    await $('#customSave').click();
    const idTema = await browser.execute(() => {
      const lista = JSON.parse(localStorage.getItem('savedCustomThemes')) ?? [];
      return lista[0]?.id ?? '';
    });
    expect(idTema).not.toBe('');

    // Ahora el borrador parte del estilo «Oscuro»…
    await elegirBase('dark');
    await cargarBase();

    // …y con el predefinido «Oscuro» activo se carga el tema guardado.
    await elegirTemaCentrado('dark');
    await elegirBase(`saved:${idTema}`);
    await cargarBase();

    const prefs = await prefsGuardadas();
    expect(prefs.theme).toBe('custom');
    // La base es la del tema guardado («Claro»), no la del predefinido.
    expect(prefs.custom.base).toBe('light');
  });
});
