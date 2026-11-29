// ────────────────────────────────────────────────────────────────────
// T-089: cada pestaña de los términos controla su propio panel.
//
// Las tres pestañas de la pantalla de términos apuntaban con
// aria-controls al MISMO panel (#terms-panel) y era ese panel el que
// cambiaba de nombre al cambiar de pestaña. Ahora cada pestaña tiene
// el suyo (terms-panel-TERMS, terms-panel-EULA, terms-panel-PRIVACY):
// solo se ve el de la pestaña elegida y los otros dos van ocultos.
//
// Este bloque va ANTES del del consentimiento a propósito: la pantalla
// de términos solo está en pie hasta que se aceptan.
// ────────────────────────────────────────────────────────────────────

/** Con qué empieza cada documento: comprueba que el panel que se ve
 *  es el de la pestaña elegida. */
const TITULO_DEL_DOC = {
  TERMS:   'Términos de Servicio',
  EULA:    'Contrato de Licencia',
  PRIVACY: 'Política de Privacidad',
};

describe('Términos: cada pestaña tiene su panel (T-089)', () => {

  it('cada pestaña apunta a un panel propio y al activarla solo se ve el suyo', async () => {
    // La pantalla de términos es lo primero que ve la persona en una
    // instalación nueva: aquí sigue en pie.
    expect(await esperarArranque()).toBe('terminos');

    // Cada pestaña apunta a SU panel: un id que existe y que es
    // distinto en las tres.
    const pestanas = await browser.execute(() =>
      [...document.querySelectorAll('.terms-tab')].map(t => ({
        doc: t.dataset.doc,
        panel: t.getAttribute('aria-controls'),
      })));
    expect(pestanas.length).toBe(3);
    expect(new Set(pestanas.map(p => p.panel)).size).toBe(3);
    for (const { panel } of pestanas) {
      const existe = await browser.execute(id => {
        const el = document.getElementById(id);
        return !!el && el.getAttribute('role') === 'tabpanel';
      }, panel);
      expect(existe).toBe(true);
    }

    // Al elegir una pestaña, su panel es el único visible y trae su
    // documento.
    for (const { doc, panel } of pestanas) {
      await $(`#terms-tab-${doc}`).click();
      await browser.waitUntil(
        async () => await browser.execute((id) => {
          const el = document.getElementById(id);
          return !!el && !el.hidden && el.textContent.trim() !== '';
        }, panel),
        { timeout: 10_000, timeoutMsg: `El panel ${panel} no se mostró al elegir ${doc}` },
      );

      // Los otros dos paneles están ocultos.
      const visibles = await browser.execute(() =>
        [...document.querySelectorAll('.terms-gate [role="tabpanel"]')]
          .filter(p => !p.hidden).map(p => p.id));
      expect(visibles).toEqual([panel]);

      // Y el texto es el del documento de esa pestaña.
      const texto = await browser.execute(
        id => document.getElementById(id).textContent, panel);
      expect(texto).toContain(TITULO_DEL_DOC[doc]);
    }
  });

  it('con letra al 200 % en móvil el panel no se sale de la pantalla', async () => {
    await ventanaMovil(390, 844);
    // Letra al 200 %: así lo aplica la app (root.style.fontSize).
    await browser.execute(() => {
      document.documentElement.style.fontSize = '200%';
    });
    // Se elige el documento más largo (el de privacidad) para medirlo.
    await $('#terms-tab-PRIVACY').click();
    await browser.waitUntil(
      async () => await browser.execute(() => {
        const el = document.querySelector('.terms-gate [role="tabpanel"]:not([hidden])');
        return !!el && el.textContent.trim() !== '';
      }),
      { timeout: 10_000, timeoutMsg: 'El panel de privacidad no se pintó' },
    );

    const desborde = await browser.execute(() => {
      const doc = document.documentElement;
      const caja = document.querySelector('.terms-box');
      const panel = document.querySelector('.terms-gate [role="tabpanel"]:not([hidden])');
      return {
        doc:   doc.scrollWidth - doc.clientWidth,
        caja:  caja  ? caja.scrollWidth  - caja.clientWidth  : 0,
        panel: panel ? panel.scrollWidth - panel.clientWidth : 0,
      };
    });
    // Ni la página, ni la caja de los términos, ni el panel se salen
    // de la pantalla.
    expect(desborde.doc).toBeLessThanOrEqual(1);
    expect(desborde.caja).toBeLessThanOrEqual(1);
    expect(desborde.panel).toBeLessThanOrEqual(1);

    // Se deja la ventana como estaba.
    await browser.execute(() => { document.documentElement.style.fontSize = '100%'; });
    await ventanaEscritorio();
  });
});

import { Key } from 'webdriverio';
import {
  abrirAppNueva,
  aceptarTerminos,
  esperarArranque,
  ventanaMovil,
  ventanaEscritorio,
} from '../helpers.mjs';

// ────────────────────────────────────────────────────────────────────
// Foco atrapado en el gate de términos (T-104).
//
// La pantalla de términos se declara como diálogo modal
// (role="dialog" aria-modal="true"), así que el foco NO puede salir de
// ella: ni con Tab ni con Shift+Tab. Y la app que queda detrás se
// declara inerte, para que tampoco se pueda usar con el ratón.
//
// Este bloque va ANTES del del consentimiento a propósito: la pantalla
// de términos solo está en pie hasta que se aceptan, y este bloque los
// acepta al final.

/** ¿Está el foco dentro del gate de términos? */
const focoDentroDelGateDeTerminos = () => browser.execute(() => {
  const gate = document.querySelector('.terms-gate');
  return !!gate && gate.contains(document.activeElement);
});

/** Qué elemento tiene el foco (para comprobar que se va moviendo). */
const elementoConFocoEnTerminos = () => browser.execute(() => {
  const el = document.activeElement;
  if (!el) return '';
  return el.getAttribute('data-action')
      || el.id
      || el.tagName;
});

describe('Gate de términos: el foco no sale de la pantalla (T-104)', () => {

  it('Tab y Shift+Tab no sacan el foco del gate de términos, y al aceptar la app deja de estar inerte', async () => {
    // La pantalla de términos es lo primero que ve la persona en una
    // instalación nueva: aquí sigue en pie.
    expect(await esperarArranque()).toBe('terminos');

    // Se quita la pantalla de arranque (body.booting), que mientras
    // están los términos deja la app de detrás oculta. Sin esto NO
    // habría nada enfocable fuera de la pantalla (todo lo demás está
    // oculto o inerte), así que el Tab no podría salirse ni sin la
    // trampa de foco y la comprobación de abajo no probaría nada. Con
    // la app de detrás a la vista, el Tab sí se saldría si la pantalla
    // no atrapase el foco.
    await browser.execute(() => {
      document.body.classList.remove('booting');
    });

    // Con la pantalla delante, la app que queda detrás no se puede
    // usar: ni con el ratón, ni con el teclado, ni con el lector de
    // pantalla.
    const fondoBloqueado = await browser.execute(() =>
      document.querySelector('.layout')?.inert === true,
    );
    expect(fondoBloqueado).toBe(true);

    // Quince Tabs: el foco sigue dentro de la pantalla...
    const vistos = new Set();
    for (let i = 0; i < 15; i++) {
      await browser.keys([Key.Tab]);
      expect(await focoDentroDelGateDeTerminos()).toBe(true);
      vistos.add(await elementoConFocoEnTerminos());
    }
    // ...y de verdad se va moviendo entre sus controles (si no, la
    // comprobación de arriba no probaría nada).
    expect(vistos.size).toBeGreaterThan(1);

    // Quince Shift+Tabs: tampoco sale.
    for (let i = 0; i < 15; i++) {
      await browser.keys([Key.Shift, Key.Tab]);
      expect(await focoDentroDelGateDeTerminos()).toBe(true);
      vistos.add(await elementoConFocoEnTerminos());
    }
    expect(vistos.size).toBeGreaterThan(1);

    // Al aceptar los términos, la pantalla desaparece y la app vuelve
    // a estar usable (deja de estar inert).
    await aceptarTerminos();
    const fondoLibre = await browser.execute(() =>
      document.querySelector('.layout')?.inert === true,
    );
    expect(fondoLibre).toBe(false);
  });
});

// ────────────────────────────────────────────────────────────────────
// Foco atrapado en el gate de consentimiento (T-087).
//
// La pantalla de consentimiento se declara como diálogo modal
// (role="dialog" aria-modal="true"), así que el foco NO puede salir de
// ella: ni con Tab ni con Shift+Tab. Antes de T-087 declaraba el
// aria-modal pero no atrapaba el foco: el Tab se salía de la pantalla
// y el usuario acababa en la app de detrás.
//
// La build de pruebas no lleva claves de anuncios, así que esta
// pantalla no sale sola (la spec 11 lo comprueba): aquí se monta a
// mano, con la misma clase que usa la app (ui/consent/consent-card.js),
// y se recorre con el teclado real.

/** ¿Está el foco dentro del gate de consentimiento? */
const focoDentroDelGate = () => browser.execute(() => {
  const gate = document.querySelector('.consent-gate');
  return !!gate && gate.contains(document.activeElement);
});

/** Qué elemento tiene el foco (para comprobar que se va moviendo). */
const elementoConFoco = () => browser.execute(() => {
  const el = document.activeElement;
  if (!el) return '';
  return el.getAttribute('data-consent')
      || el.getAttribute('data-action')
      || el.id
      || el.tagName;
});

describe('Gate de consentimiento: el foco no sale de la pantalla (T-087)', () => {

  before(async () => {
    // La app tiene que estar en marcha: si siguen delante los términos,
    // el consentimiento se montaría detrás de ellos. Si otra prueba de
    // este fichero ya aceptó los términos (la del gate de términos),
    // solo hay que esperar a que la app esté pintada.
    await abrirAppNueva();
  });

  afterEach(async () => {
    // Si el gate sigue abierto (la prueba falló a medias), se cierra
    // para no dejar la app bloqueada.
    await browser.execute(() => { window.__gate?.close?.(); });
  });

  it('Tab y Shift+Tab no sacan el foco del gate de consentimiento', async () => {
    // Montamos la pantalla de consentimiento como la monta la app
    // cuando la build sí tiene anuncios.
    await browser.execute(async () => {
      const ruta = new URL('./ui/consent/consent-card.js', document.baseURI).href;
      const { ConsentCard } = await import(ruta);
      const gate = new ConsentCard(document.getElementById('consent-gate'));
      window.__gate = gate;
      // init() no se espera: no resuelve hasta que el gate se cierra.
      void gate.init();
    });
    await $('.consent-gate').waitForDisplayed();

    // Al abrirse, el foco ya está dentro de la pantalla.
    expect(await focoDentroDelGate()).toBe(true);

    // Quince Tabs: el foco sigue dentro del gate...
    const vistos = new Set();
    for (let i = 0; i < 15; i++) {
      await browser.keys([Key.Tab]);
      expect(await focoDentroDelGate()).toBe(true);
      vistos.add(await elementoConFoco());
    }
    // ...y de verdad se va moviendo entre sus botones (si no, la
    // comprobación de arriba no probaría nada).
    expect(vistos.size).toBeGreaterThan(1);

    // Quince Shift+Tabs: tampoco sale.
    for (let i = 0; i < 15; i++) {
      await browser.keys([Key.Shift, Key.Tab]);
      expect(await focoDentroDelGate()).toBe(true);
      vistos.add(await elementoConFoco());
    }

    // Al cerrar el gate, la pantalla desaparece y la app de detrás
    // vuelve a estar usable (deja de estar inert).
    await browser.execute(() => { window.__gate.close(); });
    await browser.waitUntil(
      async () => (await browser.execute(
        () => document.querySelectorAll('.consent-gate').length === 0,
      )) === true,
      { timeout: 3_000, timeoutMsg: 'El gate de consentimiento no se cerró' },
    );
    const fondoBloqueado = await browser.execute(() =>
      document.querySelector('.layout')?.inert === true,
    );
    expect(fondoBloqueado).toBe(false);
  });
});
