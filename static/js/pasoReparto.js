// pasoReparto.js
// Paso 3: cuánto le toca a cada persona y, si alguien no puede pagar todo,
// un tope ("paga como máximo $X"). La diferencia la cubre el resto del grupo.
import { participantsList, gastosList, topesReparto } from './stateManager.js';
import { formatearPesos, formatearDigitos, enlazarCampoMonto, montoDesdeTexto, plural, unirLista } from './format.js';
import { h, icono, chip, mostrarMensaje, mostrarAviso, desplazarHasta, enfocarCampo } from './ui.js';
import { calcularReparto } from './calculos.js';

let el = {};
const filasAbiertas = new Set();
const panel = { abierto: false, persona: '' };

export function initPasoReparto({ alContinuar, alVolver }) {
  el = {
    resumen: document.getElementById('r-resumen'),
    lista: document.getElementById('r-lista'),
    cta: document.getElementById('r-tope-cta'),
    abrir: document.getElementById('r-tope-abrir'),
    panel: document.getElementById('r-tope-panel'),
    panelTitulo: document.getElementById('r-tope-titulo'),
    personas: document.getElementById('r-tope-personas'),
    campo: document.getElementById('r-tope-campo'),
    input: document.getElementById('r-tope-input'),
    explicacion: document.getElementById('r-tope-explicacion'),
    cancelar: document.getElementById('r-tope-cancelar'),
    guardar: document.getElementById('r-tope-guardar'),
    total: document.getElementById('r-total'),
    aviso: document.getElementById('r-aviso'),
    continuar: document.getElementById('r-continuar'),
    volver: document.getElementById('r-volver')
  };

  el.abrir.addEventListener('click', () => abrirPanel(''));
  el.cancelar.addEventListener('click', cerrarPanel);
  el.guardar.addEventListener('click', guardarTope);
  enlazarCampoMonto(el.input, renderExplicacion);
  el.input.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      guardarTope();
    } else if (evento.key === 'Escape') {
      cerrarPanel();
    }
  });

  el.volver.addEventListener('click', alVolver);
  el.continuar.addEventListener('click', () => {
    if (!repartoActual().valido) return;
    alContinuar();
  });
}

export function mostrarPasoReparto() {
  limpiarTopesHuerfanos();
  render();
}

export function repartoEsValido() {
  return repartoActual().valido;
}

// --- Datos ----------------------------------------------------------------------
function repartoActual(topes = topesReparto) {
  return calcularReparto({ participantes: participantsList, gastos: gastosList, topes });
}

// Quita topes de personas que ya no están o que no participan en ningún gasto.
function limpiarTopesHuerfanos() {
  const { personas } = repartoActual({});
  Object.keys(topesReparto).forEach((nombre) => {
    const persona = personas.find((p) => p.nombre === nombre);
    if (!persona || persona.base === 0) delete topesReparto[nombre];
  });
}

// --- Panel de tope ----------------------------------------------------------------
function abrirPanel(nombre) {
  panel.abierto = true;
  panel.persona = nombre;
  const tope = topesReparto[nombre];
  el.input.value = tope !== undefined ? formatearDigitos(String(tope)) : '';
  render();
  desplazarHasta(el.panel, 16);
  if (nombre) enfocarCampo(el.input, { preventScroll: true });
  else el.personas.querySelector('button')?.focus({ preventScroll: true });
}

function cerrarPanel() {
  panel.abierto = false;
  panel.persona = '';
  el.input.value = '';
  render();
  el.abrir.focus({ preventScroll: true });
}

// Simula el tope que se está escribiendo, sin guardarlo todavía.
function simulacion() {
  if (!panel.persona) return { estado: 'sin-persona' };

  // Lo que le tocaría a cada uno si esta persona NO tuviera tope.
  const sinEsteTope = repartoActual({ ...topesReparto, [panel.persona]: undefined });
  const montosSinTope = new Map(sinEsteTope.personas.map((p) => [p.nombre, p.monto]));
  const corresponde = montosSinTope.get(panel.persona);
  if (corresponde === undefined) return { estado: 'sin-persona' };

  const monto = montoDesdeTexto(el.input.value);
  if (monto === null) return { estado: 'sin-monto', corresponde };
  if (monto >= corresponde) return { estado: 'sin-efecto', corresponde, monto };

  const conTope = repartoActual({ ...topesReparto, [panel.persona]: monto });
  if (!conTope.valido) return { estado: 'invalido', corresponde, monto, motivo: conTope.motivo };

  const cubren = conTope.personas.filter(
    (p) => p.nombre !== panel.persona && p.monto > (montosSinTope.get(p.nombre) ?? 0)
  ).length;
  return { estado: 'ok', corresponde, monto, diferencia: corresponde - monto, cubren };
}

function renderExplicacion() {
  const sim = simulacion();
  const persona = panel.persona;
  let texto = '';
  let error = false;

  if (sim.estado === 'sin-persona') {
    texto = 'Elige a la persona que no puede pagar todo.';
  } else if (sim.estado === 'sin-monto') {
    texto = `A ${persona} le corresponden ${formatearPesos(sim.corresponde)}. Escribe cuánto puede pagar como máximo (puede ser $0).`;
  } else if (sim.estado === 'sin-efecto') {
    texto = `A ${persona} le corresponden ${formatearPesos(sim.corresponde)}, así que ese tope no cambia nada.`;
    error = true;
  } else if (sim.estado === 'invalido') {
    texto = `Con este tope no alcanza para cubrir el total: ${sim.motivo.charAt(0).toLowerCase()}${sim.motivo.slice(1)}`;
    error = true;
  } else {
    const inicio = sim.monto === 0
      ? `${persona} no pagará nada (le correspondían ${formatearPesos(sim.corresponde)}).`
      : `${persona} pagará ${formatearPesos(sim.monto)} en vez de ${formatearPesos(sim.corresponde)}.`;
    texto = `${inicio} Los ${formatearPesos(sim.diferencia)} restantes los cubren ${sim.cubren === 1 ? 'otra persona' : `las otras ${sim.cubren} personas`}, en proporción a lo que le toca a cada una.`;
  }

  el.explicacion.textContent = texto;
  el.explicacion.classList.toggle('text-error', error);
  el.explicacion.classList.toggle('text-primary-dark', !error);
  el.campo.classList.toggle('cc-campo-error', error && sim.estado !== 'sin-persona');
  el.guardar.disabled = sim.estado !== 'ok';
}

function guardarTope() {
  const sim = simulacion();
  if (sim.estado !== 'ok') return;
  topesReparto[panel.persona] = sim.monto;
  filasAbiertas.add(panel.persona);
  const persona = panel.persona;
  panel.abierto = false;
  panel.persona = '';
  el.input.value = '';
  render();
  mostrarAviso(`Tope guardado para ${persona}`);
}

function quitarTope(nombre) {
  delete topesReparto[nombre];
  render();
  mostrarAviso(`${nombre} vuelve a pagar su parte completa`);
}

// --- Render -----------------------------------------------------------------------
function render() {
  const reparto = repartoActual();
  const conTope = reparto.personas.filter((p) => p.conTope).map((p) => p.nombre);

  el.resumen.replaceChildren(
    ...[
      h('span', { class: 'cc-pastilla' }, plural(gastosList.length, 'gasto')),
      h('span', { class: 'cc-pastilla' }, plural(participantsList.length, 'persona')),
      conTope.length ? h('span', { class: 'cc-pastilla cc-pastilla-acento' }, plural(conTope.length, 'tope')) : null
    ].filter(Boolean)
  );

  el.lista.replaceChildren(...reparto.personas.map((persona) => filaPersona(persona, conTope)));
  el.total.textContent = formatearPesos(reparto.total);

  // Panel y llamado a la acción
  el.cta.classList.toggle('hidden', panel.abierto);
  el.panel.classList.toggle('hidden', !panel.abierto);
  if (panel.abierto) renderPanel(reparto);

  mostrarMensaje(el.aviso, reparto.valido ? '' : `Revisa los topes: ${reparto.motivo.charAt(0).toLowerCase()}${reparto.motivo.slice(1)}`);
  el.continuar.disabled = !reparto.valido;
}

function renderPanel(reparto) {
  const tieneTope = panel.persona && topesReparto[panel.persona] !== undefined;
  el.panelTitulo.textContent = tieneTope ? `Cambiar el tope de ${panel.persona}` : 'Poner un tope';
  el.personas.replaceChildren(
    ...reparto.personas
      .filter((p) => p.base > 0)
      .map((p) =>
        chip({
          texto: p.nombre,
          tipo: 'unico',
          seleccionado: panel.persona === p.nombre,
          alTocar: () => {
            panel.persona = p.nombre;
            const tope = topesReparto[p.nombre];
            el.input.value = tope !== undefined ? formatearDigitos(String(tope)) : '';
            render();
            enfocarCampo(el.input, { preventScroll: true });
          }
        })
      )
  );
  renderExplicacion();
}

function filaPersona(persona, conTope) {
  const abierta = filasAbiertas.has(persona.nombre);
  const tieneTope = topesReparto[persona.nombre] !== undefined;
  const idDetalle = `reparto-${persona.nombre.replace(/\W+/g, '-')}`;
  const sinGastos = persona.base === 0;

  const meta = [];
  if (persona.cupos > 1) meta.push(`paga por ${persona.cupos} personas`);
  meta.push(sinGastos ? 'no participó en gastos' : `en ${plural(persona.detalle.length, 'gasto')}`);

  let cambio = null;
  if (tieneTope && persona.delta !== 0) {
    cambio = h('span', { class: 'block text-[11px] text-neutral-mid line-through' }, formatearPesos(persona.base));
  } else if (persona.delta > 0) {
    cambio = h('span', { class: 'block text-[11px] font-medium text-primary' }, `+${formatearPesos(persona.delta)}`);
  }

  return h(
    'li',
    { class: 'cc-fila' },
    h(
      'button',
      {
        type: 'button',
        class: 'cc-fila-cabecera',
        'aria-expanded': String(abierta),
        'aria-controls': idDetalle,
        disabled: sinGastos,
        onClick: () => {
          if (filasAbiertas.has(persona.nombre)) filasAbiertas.delete(persona.nombre);
          else filasAbiertas.add(persona.nombre);
          render();
        }
      },
      h(
        'span',
        { class: 'min-w-0 flex-1' },
        h(
          'span',
          { class: 'flex flex-wrap items-center gap-x-2 gap-y-1' },
          h('span', { class: 'truncate font-semibold text-primary-dark' }, persona.nombre),
          tieneTope ? h('span', { class: 'cc-etiqueta' }, `Máx. ${formatearPesos(topesReparto[persona.nombre])}`) : null
        ),
        h('span', { class: 'mt-0.5 block text-xs text-neutral-mid' }, meta.join(' · '))
      ),
      h(
        'span',
        { class: 'shrink-0 text-right' },
        h('span', { class: 'block font-semibold text-primary-dark' }, formatearPesos(persona.monto)),
        cambio
      ),
      sinGastos ? h('span', { class: 'w-4' }) : icono('chevron', `h-4 w-4 shrink-0 text-neutral-mid transition-transform duration-200 ${abierta ? 'rotate-180' : ''}`)
    ),
    abierta && !sinGastos ? detallePersona(persona, idDetalle, tieneTope, conTope) : null
  );
}

function detallePersona(persona, idDetalle, tieneTope, conTope) {
  const otrosConTope = conTope.filter((n) => n !== persona.nombre);

  return h(
    'div',
    { id: idDetalle, class: 'cc-fila-detalle' },
    h(
      'ul',
      { class: 'space-y-1' },
      ...persona.detalle.map((item) =>
        h('li', { class: 'flex justify-between gap-3' },
          h('span', { class: 'min-w-0 truncate text-neutral-mid' }, item.gasto),
          h('span', { class: 'shrink-0 text-primary-dark' }, formatearPesos(item.monto)))
      )
    ),
    persona.delta > 0 && otrosConTope.length
      ? h('p', { class: 'mt-2 text-xs text-neutral-mid' },
        `Incluye ${formatearPesos(persona.delta)} para cubrir el tope de ${unirLista(otrosConTope)}.`)
      : null,
    tieneTope
      ? h('p', { class: 'mt-2 text-xs text-neutral-mid' },
        `Paga como máximo ${formatearPesos(topesReparto[persona.nombre])}; le correspondían ${formatearPesos(persona.base)}.`)
      : null,
    h(
      'div',
      { class: 'mt-3 flex flex-wrap gap-2' },
      h('button', { type: 'button', class: 'cc-boton-chico', onClick: () => abrirPanel(persona.nombre) }, tieneTope ? 'Cambiar tope' : 'Poner tope'),
      tieneTope
        ? h('button', { type: 'button', class: 'cc-boton-chico', onClick: () => quitarTope(persona.nombre) }, 'Quitar tope')
        : null
    )
  );
}
