# Estado de MiniMax

> Lo genera `tools/tasks/tasks.mjs estado-md` a partir de la cola
> (`.tasks/tasks.json`) y lo publica `tools/cola.sh`. La evaluación
> de cada tarea (dificultad y delicadeza) la hace MiniMax con
> `tools/minimax/evaluar.sh`. No lo edites a mano: se sobrescribe.

Actualizado: 2026-11-29 14:08 UTC

## Ahora

**T-103 · Una sola función para bloquear la app detrás de una pantalla**

- Estado: Siguiente en la cola · intentos en total: 0 · correcciones recibidas: 0
- Dificultad: 🟢 fácil · Delicadeza: 🟡 media
- Reto: La lógica que deja la app de detrás sin poder recibir el ratón ni el teclado se traslada a un archivo común y la usa la pantalla de consentimiento. Es mover código casi literal; si se olvida alguna parte, el fondo queda interactivo pero no se rompe nada.

## Resumen

- Abiertas: 5 (0 sin evaluar)
- Dificultad: 🟢 2 fácil · 🟡 3 media · 🔴 0 difícil
- Delicadeza: 🟢 0 baja · 🟡 4 media · 🔴 1 alta

**Dificultad**: cuánto trabajo y riesgo de equivocarse tiene la tarea.
**Delicadeza**: cuánto daño haría un error que se colara (datos del
usuario, seguridad, textos legales, lo que ve todo el mundo).

## Cola

| Tarea | Estado | Dificultad | Delicadeza | Intentos | Título |
|---|---|---|---|---|---|
| T-103 | Pendiente | 🟢 fácil | 🟡 media | 0 | Una sola función para bloquear la app detrás de una pantalla |
| T-104 | Pendiente | 🟡 media | 🟡 media | 0 | La pantalla de términos atrapa el foco y bloquea la app de detrás |
| T-106 | Pendiente | 🟢 fácil | 🔴 alta | 0 | PRIVACY.md y DATA_SAFETY.md nombran todos los datos que la app guarda en el dispositivo |
| T-107 | Pendiente | 🟡 media | 🟡 media | 0 | Las sugerencias de contraste del editor cambian el color que falla |
| T-108 | Pendiente | 🟡 media | 🟡 media | 0 | Editar un color con un tema predefinido activo parte de ese tema y aplica el cambio |

## El reto de cada tarea

### T-103 · Una sola función para bloquear la app detrás de una pantalla

🟢 fácil · delicadeza 🟡 media

La lógica que deja la app de detrás sin poder recibir el ratón ni el teclado se traslada a un archivo común y la usa la pantalla de consentimiento. Es mover código casi literal; si se olvida alguna parte, el fondo queda interactivo pero no se rompe nada.

### T-104 · La pantalla de términos atrapa el foco y bloquea la app de detrás

🟡 media · delicadeza 🟡 media

La pantalla de términos atrapa el teclado y bloquea la app de detrás. Es un añadido pequeño, pero si sale mal el foco se pierde y la app queda inservible con el teclado.

### T-106 · PRIVACY.md y DATA_SAFETY.md nombran todos los datos que la app guarda en el dispositivo

🟢 fácil · delicadeza 🔴 alta · sigue a T-067

Solo reescribe dos documentos de privacidad y añade una prueba que los revisa. El trabajo es fácil, pero si el texto queda falso o incompleto, el usuario creería que la app guarda o envía datos que no es así.

### T-107 · Las sugerencias de contraste del editor cambian el color que falla

🟡 media · delicadeza 🟡 media · sigue a T-075

Los botones de sugerencia de contraste pasarán a cambiar el color correcto. Son dos ficheros y una lógica corta, pero hay que traducir el papel del color a su clave real.

### T-108 · Editar un color con un tema predefinido activo parte de ese tema y aplica el cambio

🟡 media · delicadeza 🟡 media · sigue a T-075

Al editar un color con un tema predefinido, el cambio se guardará y partirá de ese tema. Toca cómo se guardan las preferencias y sus pruebas manejan la app real, que son más lentas.

## Últimas terminadas

- T-102 · MCP en Rust: arrancar y parar el servidor por turnos (2026-11-29, 1 intento)
- T-101 · MCP en Rust: rechazar puertos por debajo de 1024 (2026-11-29, 3 intentos)
- T-100 · MCP en Rust: call_frontend usa EntradaPendiente (2026-11-29, 1 intento)
- T-099 · MCP en Rust: una entrada pendiente que se borra sola (EntradaPendiente) (2026-11-29, 1 intento)
- T-098 · La copia de seguridad incluye los temas guardados (2026-11-29, 1 intento)
