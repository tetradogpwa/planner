// ────────────────────────────────────────────────────────────────────
// terms-card.js
//
// Pantalla completa de aceptación de términos. Es lo primero que se
// ve, antes incluso del consentimiento de anuncios:
//
//   aceptar   → se guarda y la app continúa
//   rechazar  → se cierra la app (comando nativo `exit_app`)
//
// La versión aceptada es la fecha de "Última actualización" de los
// documentos: si cambias un texto y su fecha, se vuelve a pedir.
// ────────────────────────────────────────────────────────────────────

import { renderMarkdown } from '../legal/legal-markdown.js';
import { cargarFragmento, montarTarjeta } from '../base-card.js';
import { trapFocus, bloquearFondo } from '../a11y.js';

const STORAGE_KEY = 'termsAccepted';

const DOCS = {
  TERMS:   './legal/TERMS.md',
  EULA:    './legal/EULA.md',
  PRIVACY: './legal/PRIVACY.md',
};
// Documentos que se aceptan (la privacidad solo se informa).
const ACCEPTED_DOCS = ['TERMS', 'EULA'];

// Los documentos y las plantillas se descargan con la base común: se
// comprueba que la descarga sea OK y el texto se guarda en caché (cada
// fichero, una sola vez).

function lastUpdated(markdown) {
  return markdown.match(/\*\*Última actualización:\*\*\s*(.+)/)?.[1].trim() ?? '';
}

async function currentVersion() {
  try {
    const texts = await Promise.all(ACCEPTED_DOCS.map(key => cargarFragmento(DOCS[key])));
    return ACCEPTED_DOCS.map((key, i) => `${key}:${lastUpdated(texts[i])}`).join('|');
  } catch (err) {
    // Sin los documentos no se puede saber qué versión se aceptó: se
    // devuelve una versión vacía. Así la app no se queda bloqueada
    // pidiendo unos términos que no se pueden leer.
    console.warn('[términos] no se ha podido leer la versión de los documentos:', err);
    return '';
  }
}

function readAccepted() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY))?.version ?? null;
  } catch {
    return null;
  }
}

/** `true` si el usuario ya aceptó la versión vigente de los términos. */
export async function termsAccepted() {
  return readAccepted() === await currentVersion();
}

async function exitApp() {
  try {
    await window.__TAURI__.core.invoke('exit_app');
  } catch {
    window.close();   // navegador: solo funciona si la abrió un script
  }
}

export class TermsCard {
  constructor(root) {
    this.root = root;
    this.cache = {};
    this.done = new Promise(resolve => { this.resolveDone = resolve; });
  }

  /** Resuelve cuando el usuario acepta. Si rechaza, la app se cierra.
   *
   *  Si la pantalla no se puede cargar, se resuelve igualmente: la app
   *  no puede quedarse colgada. index.js espera a esta promesa antes de
   *  quitar "booting" del body (index.css): si no se resolviera, la
   *  app entera seguiría invisible. */
  async init() {
    const html = await montarTarjeta(
      this.root,
      './ui/terms/terms-card.html',
      './ui/terms/terms-card.css',
    );
    // Sin la pantalla de términos no se puede aceptar ni rechazar,
    // pero la app tiene que arrancar igualmente: la vista ya avisa de
    // que no se pudo cargar y la promesa se resuelve para que el
    // arranque continúe.
    if (!html) {
      this.resolveDone();
      return this.done;
    }
    this.mount();
    return this.done;
  }

  mount() {
    this.tabs  = [...this.root.querySelectorAll('.terms-tab')];
    // Cada pestaña tiene su propio panel: se busca por el id que la
    // pestaña anuncia en aria-controls (así el vínculo entre la
    // pestaña y su panel no se puede romper por un lado solo).
    this.panels = {};
    for (const tab of this.tabs) {
      const id = tab.getAttribute('aria-controls');
      const panel = id ? this.root.querySelector(`#${id}`) : null;
      if (panel) this.panels[tab.dataset.doc] = panel;
    }
    this.tabs.forEach(tab =>
      tab.addEventListener('click', () => this.showDoc(tab.dataset.doc))
    );
    // Navegación por teclado del tablist: flechas izquierda/derecha e
    // Inicio/Fin cambian de pestaña y mueven el foco. Solo la pestaña
    // seleccionada tiene tabindex=0 (las demás -1).
    this.tablist = this.root.querySelector('[role="tablist"]');
    this.tablist.addEventListener('keydown', (e) => {
      const current = this.tabs.indexOf(document.activeElement);
      if (current < 0) return;
      let target = -1;
      switch (e.key) {
        case 'ArrowLeft':  target = (current - 1 + this.tabs.length) % this.tabs.length; break;
        case 'ArrowRight': target = (current + 1) % this.tabs.length; break;
        case 'Home':       target = 0; break;
        case 'End':        target = this.tabs.length - 1; break;
      }
      if (target < 0) return;
      e.preventDefault();
      const tab = this.tabs[target];
      tab.focus();
      this.showDoc(tab.dataset.doc);
    });
    this.root.querySelector('[data-action="accept"]')
      .addEventListener('click', () => this.accept());
    this.root.querySelector('[data-action="reject"]')
      .addEventListener('click', () => this.reject());

    this.showDoc('TERMS');
    // La pantalla se declara como diálogo modal (aria-modal): el foco
    // no puede salir de ella mientras esté abierta y la app que queda
    // detrás queda inerte (ni el ratón, ni el teclado, ni el lector de
    // pantalla llegan a ella).
    bloquearFondo(true);
    this.soltarFoco = trapFocus(this.root.querySelector('.terms-gate'));
    this.root.querySelector('h2').focus();
  }

  async showDoc(key) {
    // Tabindex itinerante: solo la pestaña activa es la siguiente en
    // el recorrido con Tab (el patrón ARIA tablist).
    this.tabs.forEach(t => {
      const isSelected = t.dataset.doc === key;
      t.setAttribute('aria-selected', String(isSelected));
      t.setAttribute('tabindex', isSelected ? '0' : '-1');
    });
    // Cada pestaña tiene su panel: se muestra el suyo y se ocultan los
    // demás (solo se ve un documento a la vez).
    for (const [doc, panel] of Object.entries(this.panels)) {
      panel.hidden = doc !== key;
    }
    const panel = this.panels[key];
    if (!panel) return;
    try {
      this.cache[key] ??= renderMarkdown(await cargarFragmento(DOCS[key]));
      panel.innerHTML = this.cache[key];
    } catch (err) {
      panel.textContent = `No se ha podido cargar el documento (${err.message}).`;
    }
    panel.scrollTop = 0;
  }

  async accept() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: await currentVersion(),
      acceptedAt: new Date().toISOString(),
    }));
    this.root.innerHTML = '';
    // Se suelta la trampa de foco y se desbloquea la app de detrás:
    // al terminar los términos, la app vuelve a ser usable.
    this.soltarFoco?.();
    bloquearFondo(false);
    this.resolveDone();
  }

  async reject() {
    await exitApp();
    // Si no se ha podido cerrar (navegador), dejamos la app bloqueada.
    this.root.querySelector('.terms-actions').hidden = true;
    this.root.querySelector('.terms-closed').hidden = false;
  }
}
