# Licencias de terceros

**Última actualización:** 19 de octubre de 2026

Este archivo lista todas las dependencias de terceros que el Software
utiliza en tiempo de ejecución o empaqueta en sus binarios, junto con
sus licencias. Se publica para cumplir los requisitos de atribución
de las propias licencias.

---

## 1. Software empaquetado

| Dependencia | Licencia | Fuente | Notas |
|-------------|----------|--------|-------|
| **html2pdf.js** v0.10.1 | MIT | https://github.com/eKoopmans/html2pdf.js | Distribuida en `vendor/html2pdf.bundle.min.js` |
| **Tauri** v2.x | MIT / Apache-2.0 | https://github.com/tauri-apps/tauri | Runtime de la aplicación nativa |
| **WebView2** (Windows) | Microsoft Software License Terms | https://developer.microsoft.com/microsoft-edge/webview2/ | Redistribuido por el propio Tauri |
| **WebKitGTK** (Linux) | LGPL 2.1+ | https://webkitgtk.org/ | Redistribuido por el propio Tauri |
| **AndroidX WebKit** (Android) | Apache-2.0 | https://developer.android.com/ | Redistribuido por el propio Tauri |

### Texto resumido de la licencia MIT (html2pdf.js)

> Copyright (c) 2016-2024 eKoopmans
>
> Por la presente se concede permiso, sin cargo alguno, a cualquier
> persona que obtenga una copia de este software y archivos de
> documentación asociados (el "Software"), a utilizar el Software sin
> restricción, incluyendo sin limitación los derechos de uso, copia,
> modificación, fusión, publicación, distribución, sublicenciamiento
> y/o venta de copias del Software, y a permitir a las personas a las
> que se les proporcione el Software a hacer lo mismo, sujeto a las
> condiciones de la licencia MIT estándar.

El texto completo de la licencia MIT está disponible en:

- https://opensource.org/license/mit/

La aplicación distribuye solo el resumen de la licencia de arriba: el
bundle de html2pdf.js que se empaqueta es `vendor/html2pdf.bundle.min.js`
y no lleva ningún fichero de licencia aparte.

## 2. Servicios externos (carga dinámica)

**La Aplicación no carga servicios externos en tiempo de ejecución.**
No hay scripts de redes publicitarias (AdSense, AdMob, etc.), ni SDK
de analítica ni de seguimiento. Todas las funcionalidades funcionan en
local, sin conexiones de red salientes con fines publicitarios.

> Si en el futuro se añadiesen servicios externos al reactivar la
> monetización, se deben listar en esta sección junto con sus
> términos y licencias.

## 3. Iconos y assets gráficos

| Asset | Licencia | Origen |
|-------|----------|--------|
| `icon-192x192.png` | Propiedad del Desarrollador | A confirmar por el Desarrollador |
| `icon-512x512.png` | Propiedad del Desarrollador | A confirmar por el Desarrollador |

Si en algún momento se usan fuentes de iconos open source (por ejemplo,
Material Symbols, Font Awesome), añadir aquí la licencia correspondiente.

---

*Modelo informativo, no sustituye al asesoramiento jurídico profesional.*
