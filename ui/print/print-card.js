import { GetNWeeks, today } from '../../back/calendar.js';
import { DAY_NAMES } from '../../back/dayNames.js';
import { escapeHtml } from '../html.js';
import { montarTarjeta } from '../base-card.js';
import { slotLabel } from '../slotLabel.js';
import { escribirEstado, nodoIconoOculto } from '../emoji.js';

export class PrintCard {
  constructor(root, context) {
    this.root    = root;
    this.context = context;
  }

  /** Monta la tarjeta. Devuelve false si su HTML o su CSS no se
   *  pudieron cargar: en ese caso la vista ya muestra el aviso. */
  async init() {
    const html = await montarTarjeta(
      this.root,
      './ui/print/print-card.html',
      './ui/print/print-card.css',
    );
    if (!html) return false;
    this.mount();
    return true;
  }

  mount() {
    this.root.querySelector('#printWeekBtn').onclick   = () => this.export(1, 0);
    this.root.querySelector('#printAllBtn').onclick    = () => this.export(12, 0);
    this.root.querySelector('#printCustomBtn').onclick = () => {
      const n     = parseInt(this.root.querySelector('#printWeeks').value) || 4;
      const avoid = parseInt(this.root.querySelector('#printAvoid').value) || 0;
      this.export(n, avoid);
    };
  }

  /** Escribe el mensaje de estado de la impresión.
   *
   *  El icono es decorativo: va en un <span aria-hidden="true"> (lo
   *  pone ui/emoji.js), así que el lector de pantalla no lo pronuncia
   *  y solo anuncia el texto. */
  #setStatus(texto, icono = null) {
    escribirEstado(this.root.querySelector('#printStatus'), texto, icono);
  }

  async export(nWeeks, avoid) {
    this.#setStatus('Generando PDF…', nodoIconoOculto('⏳'));

    // El PDF parte de la semana que contiene hoy (no de la fecha de
    // inicio del planificador).
    const weeks    = GetNWeeks(today(), nWeeks, avoid, this.context.Tasks);
    const fmt      = d => d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
    const fmtAnio  = d => d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });

    const container = document.createElement('div');
    container.style.cssText = 'font-family:system-ui,sans-serif;padding:16px;background:#fff;color:#111;';

    weeks.forEach((week) => {
      const monday = week.mondayTo;
      const sunday = new Date(monday);
      sunday.setDate(sunday.getDate() + 6);

      const grid = DAY_NAMES.map((dayName, di) => {
        const tasks   = week.weekTasks[di] || [];
        const dayDate = new Date(monday);
        dayDate.setDate(dayDate.getDate() + di);

        const badges = tasks.flatMap(t =>
          Array.from({ length: t.Total }, (_, i) => {
            const etiqueta = slotLabel(t.Total, i);
            const slot = etiqueta ? ` (${etiqueta})` : '';
            // El nombre lo escribe el usuario (teclado, importado de un
            // JSON o creado por un asistente): si se mete sin escapar en
            // el HTML, `<img src=x onerror=…>` deja de ser texto y pasa a
            // ser una etiqueta viva con su manejador en línea (el
            // WebView tiene acceso a `window.__TAURI__`).
            return `<div style="background:#ede9fe;color:#4f46e5;font-size:9px;
                                padding:2px 5px;border-radius:4px;margin-bottom:2px;
                                line-height:1.4;">${escapeHtml(t.Name)}${slot}</div>`;
          })
        ).join('');

        return `
          <div style="border:1px solid #e5e7eb;border-radius:6px;padding:6px;min-height:80px;">
            <div style="font-size:9px;font-weight:700;color:#6366f1;margin-bottom:4px;">
              ${dayName} ${fmt(dayDate)}
            </div>
            ${badges || '<div style="color:#ccc;font-size:9px">—</div>'}
          </div>`;
      }).join('');

      container.innerHTML += `
        <div style="margin-bottom:20px;page-break-inside:avoid;">
          <div style="font-size:13px;font-weight:700;color:#4f46e5;margin-bottom:6px;
                      border-bottom:2px solid #e5e7eb;padding-bottom:4px;">
            Semana del ${fmtAnio(monday)} al ${fmtAnio(sunday)}
          </div>
          <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;">
            ${grid}
          </div>
        </div>`;
    });

    document.body.appendChild(container);
    try {
      await html2pdf()
        .set({
          filename:    `planner-${nWeeks}sem.pdf`,
          margin:      [8, 8, 8, 8],
          html2canvas: { scale: 2 },
          jsPDF:       { format: 'a4', orientation: 'landscape', unit: 'mm' },
        })
        .from(container)
        .save();
      this.#setStatus('PDF generado', nodoIconoOculto('✅'));
    } catch (e) {
      console.error(e);
      this.#setStatus('Error al generar PDF', nodoIconoOculto('❌'));
    } finally {
      container.remove();
      setTimeout(() => this.#setStatus(''), 4000);
    }
  }
}
