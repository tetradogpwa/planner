# Política de Privacidad

**Última actualización:** 29 de noviembre de 2026

**Planificador Semanal** (en adelante, "la Aplicación") es una
aplicación desarrollada por **Gabriel Cat Developer** (en adelante,
"el Desarrollador") que funciona como planificador local de hábitos
y tareas.

Esta política describe qué datos trata la Aplicación y por qué. La
Aplicación está diseñada para funcionar, por defecto, **sin
recopilación de datos personales**: es gratuita, **sin anuncios, sin
compras dentro de la app y 100 % local**.

---

## 1. Datos que la Aplicación NO trata

Por defecto, la Aplicación **no envía datos personales del usuario a
ningún servidor**: ni propio ni de terceros. Concretamente:

- Los datos del planificador se guardan **únicamente en el
  dispositivo del usuario** mediante el almacenamiento local del
  sistema (LocalStorage en navegadores web; en las aplicaciones Tauri
  nativas se utiliza el sistema de archivos del usuario gestionado por
  Tauri). Concretamente, la Aplicación guarda en el dispositivo:
- **Las tareas** del planificador: su nombre, los días y la hora a la
  que aparecen y sus repeticiones.
- **La fecha de inicio** del planificador, de la que dependen las
  semanas que se pintan.
- **Las marcas de «hecho»** de cada día: qué apariciones de tarea has
  completado y en qué fecha.
- **Las preferencias de apariencia**: el tema elegido (claro, oscuro,
  alto contraste o uno creado por ti) y los tamaños de letra de cada
  parte de la interfaz.
- **Los temas de color guardados** por ti.
- Si el **menú lateral** está plegado o desplegado.
- El **estado del servidor MCP local**: si está activado y el puerto en
  el que escucha. El token de acceso no se guarda ahí, sino en un
  fichero del disco (ver la sección 9).
- La Aplicación **no envía** tareas, nombres, descripciones, fechas
  ni configuraciones a ningún servidor.
- La Aplicación **no crea perfiles de usuario**, **no asigna
  identificadores publicitarios propios** y **no comparte el
  contenido del planificador** con terceros.
- La Aplicación **no muestra anuncios** ni integra redes
  publicitarias (AdSense, AdMob, ni otras).
- La Aplicación **no vende ni comparte** información personal del
  usuario, ni siquiera en el sentido de la **CCPA/CPRA**
  ("Do Not Sell or Share My Personal Information").

---

## 2. Permisos del dispositivo

La Aplicación solo solicita permisos del sistema que sean
estrictamente necesarios:

- **Almacenamiento local** (siempre): necesario para guardar tareas,
  hábitos y configuración.

La Aplicación **no solicita** y, por tanto, **no utiliza**: cámara,
micrófono, ubicación, contactos, calendario del sistema, sensores
biométricos, Internet saliente con fines publicitarios, ni ningún
otro permiso sensible. La Aplicación **no abre conexiones de red
salientes** hacia servicios de terceros para mostrar anuncios,
sincronizar datos ni rastrear al usuario.

---

## 3. Copias de seguridad y portabilidad

- Toda la información del usuario se guarda en formato JSON dentro del
  almacenamiento local.
- El usuario puede **exportar** una copia de seguridad en JSON desde
  la sección "Ajustes › Datos → Exportar JSON".
- El JSON exportado contiene las **tareas** del planificador, las
  **marcas de «hecho»** de cada día, la **fecha de inicio** del
  planificador, las **preferencias de apariencia** (tema y tamaños de
  letra) y los **temas de color guardados** por el usuario.
- El usuario puede **importar** un JSON previamente exportado desde
  la misma sección.
- Los JSON exportados **no salen del dispositivo** a menos que el
  propio usuario los comparta por sus propios medios.

---

## 4. Menores de edad

La Aplicación está pensada para uso general. Al no recopilar datos,
no mostrar anuncios y no integrar redes publicitarias, no se aplican
las restricciones específicas de **COPPA**, **UK Age-Appropriate
Design Code** ni la recomendación del RGPD sobre información a niños.
La edad mínima recomendada es de **13 años** en línea con
`ACCEPTABLE_USE.md`.

---

## 5. Derechos del usuario en la Unión Europea (RGPD)

Aunque por defecto la Aplicación no trata datos personales, si en el
futuro se añadiese alguna funcionalidad que lo hiciese, los usuarios
de la UE tendrían los siguientes derechos:

1. **Acceso** — solicitar qué datos trata el Desarrollador (por
   defecto: ninguno).
2. **Rectificación** — corregir datos inexactos.
3. **Supresión** ("derecho al olvido") — solicitar el borrado de tus
   datos.
4. **Limitación** — pedir que el tratamiento se limite en casos
   concretos.
5. **Portabilidad** — recibir tus datos en un formato estructurado y
   de uso común (ya disponible mediante "Exportar JSON").
6. **Oposición** — oponerte al tratamiento basado en interés legítimo
   (en este caso, ninguno).
7. **No ser objeto de decisiones automatizadas** — la app no toma
   decisiones automatizadas sobre ti.

Para ejercerlos, escribe a gabriel.cat.developer+planner@gmail.com. Plazo legal de
respuesta: **1 mes**, ampliable a 2 meses si la solicitud es compleja
(te avisaremos en ese caso). Si no quedas satisfecho, puedes reclamar
ante la **AEPD** (España) o la autoridad de control de tu país
(listadas en `CONTACT.md`).

## 5bis. Derechos del usuario en California (CCPA / CPRA)

Si resides en California, tienes los siguientes derechos:

1. **Derecho a saber** qué datos recoge o comparte la app.
2. **Derecho a borrar** los datos personales que la app trata sobre ti.
3. **Derecho a corregir** datos inexactos.
4. **Derecho a optar por no participar en la venta o el intercambio**
   (*Do Not Sell or Share My Personal Information*).
5. **Derecho a limitar el uso de información personal sensible**.
6. **No discriminación** por ejercer cualquiera de estos derechos.

**Confirmación importante:** el Desarrollador **no vende ni comparte**
información personal identificable del usuario con fines comerciales.
La Aplicación no integra scripts publicitarios de terceros, de modo
que los apartados sobre *Do Not Sell or Share* **no son aplicables**
al estado actual de la Aplicación. Si en un futuro se activase la
monetización, el Desarrollador publicará una versión actualizada de
esta política y, en su caso, un enlace habilitable para ejercer este
derecho.

Para consultas específicas sobre derechos CCPA/CPRA, escribe a
gabriel.cat.developer+planner@gmail.com.

## 5ter. Derechos del usuario en Brasil (LGPD)

Si resides en Brasil, te asisten los derechos análogos del RGPD
(acceso, rectificación, supresión, portabilidad, oposición). Puedes
ejercerlos escribiendo a gabriel.cat.developer+planner@gmail.com. La autoridad de
control es la **ANPD** (`gov.br/anpd`).

## 5 quater. Accesibilidad

El Desarrollador publica una **declaración de accesibilidad** con el
estado de cumplimiento WCAG 2.1 AA en `ACCESSIBILITY.md`. Si
encuentras una barrera, repórtala por los canales indicados en ese
documento (correo único: gabriel.cat.developer+planner@gmail.com).

## 5 quinquies. Ley aplicable (España / LSSI-CE)

En cumplimiento de la **Ley 34/2002, de 11 de julio, de Servicios de
la Sociedad de la Información y de Comercio Electrónico (LSSI-CE)**,
el responsable del servicio se identifica en `CONTACT.md`. La
Aplicación se distribuye como servicio gratuito y no comerciante; en
cuanto se reactive la monetización, esta sección se ampliará con los
datos fiscales exigidos por el artículo 10 de la LSSI-CE.

El Desarrollador se reserva el derecho de suspender el acceso a
usuarios que incumplan la ley o los términos de la Aplicación.

---

## 6. Cambios en esta política

El Desarrollador puede actualizar esta política para reflejar cambios
en la Aplicación o requisitos legales. Se cambiará el plazo "Última
actualización" y se conservará un historial en el repositorio del
proyecto. Si los cambios son materiales, se mostrará un aviso dentro
de la Aplicación.

---

## 7. Contacto

Para cualquier duda sobre privacidad, el usuario puede escribir a la
dirección indicada en `CONTACT.md` (gabriel.cat.developer+planner@gmail.com).

---

## 8. Base legal (RGPD / UK GDPR)

Puesto que la Aplicación, por defecto, **no realiza tratamiento de
datos personales**, no procede hablar de base legal hasta que se
introduzca alguna funcionalidad que sí lo haga:

- **Almacenamiento local de tareas:** ejecución del contrato (la
  Aplicación necesita guardar datos para funcionar).
- En el futuro, si se añadiesen anuncios o compras: la base legal se
  documentaría en la versión actualizada de esta política, con
  consentimiento previo del usuario en los casos exigidos por el
  RGPD/ePrivacy.

El Desarrollador **no realiza transferencias internacionales de
datos** propias.

---

## 9. Control por asistente (servidor MCP local)

La Aplicación incluye, opcionalmente, un servidor local compatible con
[Model Context Protocol (MCP)](https://modelcontextprotocol.io/) para
que un asistente de IA pueda leer y modificar el plan desde
`127.0.0.1`. Este servidor:

- Está **desactivado por defecto** y solo escucha en `127.0.0.1`
  (no es accesible desde Internet ni desde otros dispositivos de la
  red local).
- Si se activa, exige un **token Bearer** aleatorio de 64 caracteres
  generado por la propia Aplicación. La Aplicación no envía ese token
  a ningún servidor externo.
- El token se guarda en un fichero llamado **`mcp-token`** dentro del
  directorio de datos de la Aplicación y es legible **solo por el
  usuario** de la aplicación (permisos 0600). No se guarda en el
  almacenamiento del navegador: en el navegador solo queda si el
  servidor está activado y en qué puerto.
- No abre ningún puerto en Android (la función no está disponible
  en esa plataforma).

**Importante: el Desarrollador no recibe los datos que el asistente
lea.** El servidor MCP de la Aplicación es solo un puente local:
lo que el asistente haga con esos datos depende del proveedor del
asistente (p. ej. Claude de Anthropic, otros modelos), no del
Desarrollador. Cuando el usuario pide a su asistente «qué tengo esta
semana» o «añade esta tarea», el contenido del plan **sale del
dispositivo hacia el proveedor del asistente** como parte del diálogo
con ese asistente. Ese proveedor lo trata según su propia política de
privacidad ([https://www.anthropic.com/privacy](https://www.anthropic.com/privacy)
en el caso de Anthropic), no la del Desarrollador. El Desarrollador
no tiene acceso a esos datos, ni siquiera de forma agregada.

**El token es personal y da acceso total al plan.** Quien conozca el
token puede leer, modificar y borrar todas las tareas y la fecha de
inicio. **No lo compartas**, igual que no compartirías la contraseña
de un servicio. Si sospechas que se ha filtrado, regenera el token desde
**Ajustes › Asistente (MCP)**: el token viejo deja de
funcionar en el siguiente request.

El usuario puede desactivar el servidor en cualquier momento desde
**Ajustes › Asistente (MCP)**. Mientras esté
desactivado, el puerto está cerrado y ninguna herramienta del
asistente puede hablar con la Aplicación.

---

*Este texto es un modelo y no sustituye al asesoramiento jurídico
profesional. El Desarrollador debería revisarlo con un abogado antes
de publicar la app en tiendas.*
