// ────────────────────────────────────────────────────────────────────
// ui/emoji.js
//
// Los emojis (y otros glifos) que salen en la interfaz son
// decorativos: el icono de un botón, el de un título, el de un
// mensaje de estado. No aportan nada a quien usa un lector de
// pantalla, que los pronuncia tal cual ("check mark button",
// "papelera", "sol") y hace que el mensaje suene a máquina.
//
// Este módulo es el ÚNICO sitio donde se decide cómo se esconde un
// glifo decorativo: los HTML, las plantillas que se pintan con
// innerHTML y los mensajes de estado pasan todos por aquí.
// ────────────────────────────────────────────────────────────────────

/** El atributo que aparta el icono del árbol de accesibilidad. */
const OCULTO = 'aria-hidden';

/** Un icono decorativo como texto, para las plantillas que se pintan
 *  con innerHTML: `<button>${iconoOculto('✕')} Quitar</button>`. */
export function iconoOculto(glifo) {
  return `<span ${OCULTO}="true">${glifo}</span>`;
}

/** El mismo icono, como nodo del DOM, para los mensajes de estado
 *  (que se escriben con nodos y nunca con innerHTML, porque el texto
 *  puede llevar datos). */
export function nodoIconoOculto(glifo) {
  const span = document.createElement('span');
  span.setAttribute(OCULTO, 'true');
  span.textContent = glifo;
  return span;
}

/** Escribe un mensaje de estado: el icono (decorativo) va oculto y
 *  el texto en un nodo de texto, para que el lector de pantalla
 *  anuncie solo el texto. `icono` es el nodo que devuelve
 *  `nodoIconoOculto` (o el glifo suelto, que se envuelve aquí). */
export function escribirEstado(el, texto, icono = null) {
  if (!el) return;
  if (!icono) {
    el.textContent = texto;
    return;
  }
  const nodo = typeof icono === 'string' ? nodoIconoOculto(icono) : icono;
  el.replaceChildren(nodo, document.createTextNode(` ${texto}`));
}
