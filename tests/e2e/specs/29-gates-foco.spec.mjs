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

import { Key } from 'webdriverio';
import { aceptarTerminos } from '../helpers.mjs';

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
    // La app tiene que estar en marcha: si siguen delante los
    // términos, el consentimiento se montaría detrás de ellos.
    await aceptarTerminos();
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
