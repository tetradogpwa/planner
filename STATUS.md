# Estado de MiniMax

> Lo genera `tools/tasks/tasks.mjs estado-md` a partir de la cola
> (`.tasks/tasks.json`) y lo publica `tools/cola.sh`. La evaluación
> de cada tarea (dificultad y delicadeza) la hace MiniMax con
> `tools/minimax/evaluar.sh`. No lo edites a mano: se sobrescribe.

Actualizado: 2026-11-29 15:23 UTC

## Ahora

**T-107 · Las sugerencias de contraste del editor cambian el color que falla**

- Estado: Siguiente en la cola · intentos en total: 0 · correcciones recibidas: 0
- Dificultad: 🟡 media · Delicadeza: 🟡 media
- Reto: Los botones de sugerencia de contraste pasarán a cambiar el color correcto. Son dos ficheros y una lógica corta, pero hay que traducir el papel del color a su clave real.

## Resumen

- Abiertas: 2 (0 sin evaluar)
- Dificultad: 🟢 0 fácil · 🟡 2 media · 🔴 0 difícil
- Delicadeza: 🟢 0 baja · 🟡 2 media · 🔴 0 alta

**Dificultad**: cuánto trabajo y riesgo de equivocarse tiene la tarea.
**Delicadeza**: cuánto daño haría un error que se colara (datos del
usuario, seguridad, textos legales, lo que ve todo el mundo).

## Cola

| Tarea | Estado | Dificultad | Delicadeza | Intentos | Título |
|---|---|---|---|---|---|
| T-107 | Pendiente | 🟡 media | 🟡 media | 0 | Las sugerencias de contraste del editor cambian el color que falla |
| T-108 | Pendiente | 🟡 media | 🟡 media | 0 | Editar un color con un tema predefinido activo parte de ese tema y aplica el cambio |

## El reto de cada tarea

### T-107 · Las sugerencias de contraste del editor cambian el color que falla

🟡 media · delicadeza 🟡 media · sigue a T-075

Los botones de sugerencia de contraste pasarán a cambiar el color correcto. Son dos ficheros y una lógica corta, pero hay que traducir el papel del color a su clave real.

### T-108 · Editar un color con un tema predefinido activo parte de ese tema y aplica el cambio

🟡 media · delicadeza 🟡 media · sigue a T-075

Al editar un color con un tema predefinido, el cambio se guardará y partirá de ese tema. Toca cómo se guardan las preferencias y sus pruebas manejan la app real, que son más lentas.

## Últimas terminadas

- T-106 · PRIVACY.md y DATA_SAFETY.md nombran todos los datos que la app guarda en el dispositivo (2026-11-29, 1 intento)
- T-104 · La pantalla de términos atrapa el foco y bloquea la app de detrás (2026-11-29, 1 intento)
- T-103 · Una sola función para bloquear la app detrás de una pantalla (2026-11-29, 1 intento)
- T-102 · MCP en Rust: arrancar y parar el servidor por turnos (2026-11-29, 1 intento)
- T-101 · MCP en Rust: rechazar puertos por debajo de 1024 (2026-11-29, 3 intentos)
