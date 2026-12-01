// pasoReparto.js
// Paso 3: cuánto le toca a cada persona y, si alguien no puede pagar todo,
// cuánto puede pagar como máximo. La diferencia la cubre el resto del grupo.
//
// El máximo se ajusta dentro de la fila de la persona (tocando su nombre), y
// mientras se escribe el monto, la lista muestra en vivo cómo queda el reparto.
// En el código se le sigue llamando "tope" (topesReparto en stateManager.js).
import { participantsList, gastosList, topesReparto } from './stateManager.js';
import { formatearPesos, formatearDigitos, enlazarCampoMonto, montoDesdeTexto, marcarProblemaMonto, plural, unirLista } from './format.js';
import { h, icono, mostrarMensaje, mostrarAviso, enfocarCampo, barraFlotante } from './ui.js';
import { calcularReparto } from './calculos.js';
import { transicionarLista, girarFlecha, preferirMenosMovimiento } from './animaciones.js';

let el = {};
let revisarBarra = () => {};
const filasAbiertas = new Set();
// Persona cuyo máximo se está editando ('' si ninguna).
const edicion = { persona: '' };

// Igual que render(), pero animado: filas que se abren/cierran y el editor que
// aparece se estiran suave, y lo de abajo los sigue.
function renderAnimado() {
  return transicionarLista(el.seccion, render);
}

export function initPasoReparto({ alContinuar, alVolver }) {
  el = {
    seccion: document.getElementById('step-reparto'),
    resumen: document.getElementById('r-resumen'),
    lista: document.getElementById('r-lista'),
    pista: document.getElementById('r-tope-cta'),
    editor: document.getElementById('r-maximo-editor'),
    etiqueta: document.getElementById('r-maximo-etiqueta'),
    campo: document.getElementById('r-tope-campo'),
    input: document.getElementById('r-tope-input'),
    explicacion: document.getElementById('r-tope-explicacion'),
    cancelar: document.getElementById('r-tope-cancelar'),
    guardar: document.getElementById('r-tope-guardar'),
    total: document.getElementById('r-total'),
    aviso: document.getElementById('r-aviso'),
    continuar: document.getElementById('r-continuar'),
    barra: document.getElementById('r-barra'),
    sensor: document.getElementById('r-sensor'),
    volver: document.getElementById('r-volver')
  };

  el.cancelar.addEventListener('click', cerrarEditor);
  el.guardar.addEventListener('click', guardarMaximo);
  enlazarCampoMonto(el.input, () => {
    renderExplicacion();
    actualizarMontos();
  });
  el.input.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      guardarMaximo();
    } else if (evento.key === 'Escape') {
      cerrarEditor();
    }
  });

  // Total y Continuar quedan a mano mientras se recorre la lista. Mientras se
  // edita un máximo, la barra no flota (en el celular el teclado ya ocupa espacio).
  revisarBarra = barraFlotante(el.barra, el.sensor, { puedeFlotar: () => el.editor.classList.contains('hidden') });

  el.volver.addEventListener('click', alVolver);
  el.continuar.addEventListener('click', () => {
    if (!repartoActual().valido) return;
    alContinuar();
  });
}

export function mostrarPasoReparto() {
  limpiarTopesHuerfanos();
  if (edicion.persona && !participantsList.some((p) => p.nombre === edicion.persona)) edicion.persona = '';
  render();
  revisarBarra();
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

function filaDe(nombre) {
  return el.lista.querySelector(`[data-clave="${CSS.escape(`fila-${nombre}`)}"]`);
}

// --- Editor del máximo (dentro de la fila) -----------------------------------------
function abrirEditor(nombre) {
  edicion.persona = nombre;
  filasAbiertas.add(nombre);
  const tope = topesReparto[nombre];
  el.input.value = tope !== undefined ? formatearDigitos(String(tope)) : '';
  marcarProblemaMonto(el.input);
  renderAnimado();
  enfocarCampo(el.input, { preventScroll: true });
  // Que el editor quede a la vista cuando termine de abrirse.
  window.setTimeout(() => {
    el.editor.scrollIntoView({ block: 'nearest', behavior: preferirMenosMovimiento() ? 'auto' : 'smooth' });
  }, 340);
}

function cerrarEditor() {
  const nombre = edicion.persona;
  edicion.persona = '';
  el.input.value = '';
  marcarProblemaMonto(el.input);
  renderAnimado();
  filaDe(nombre)?.querySelector('[data-accion="maximo"]')?.focus({ preventScroll: true });
}

// Simula el máximo que se está escribiendo, sin guardarlo todavía.
function simulacion() {
  const persona = edicion.persona;
  if (!persona) return { estado: 'sin-persona' };

  // Lo que le tocaría a cada uno si esta persona NO tuviera máximo.
  const sinMaximo = repartoActual({ ...topesReparto, [persona]: undefined });
  const montosSinMaximo = new Map(sinMaximo.personas.map((p) => [p.nombre, p.monto]));
  const corresponde = montosSinMaximo.get(persona);
  if (corresponde === undefined) return { estado: 'sin-persona' };

  const monto = montoDesdeTexto(el.input.value);
  if (monto === null) return { estado: 'sin-monto', corresponde };
  if (monto >= corresponde) return { estado: 'sin-efecto', corresponde, monto };

  const topes = { ...topesReparto, [persona]: monto };
  const conMaximo = repartoActual(topes);
  if (!conMaximo.valido) return { estado: 'invalido', corresponde, monto, motivo: conMaximo.motivo };

  const cubren = conMaximo.personas.filter(
    (p) => p.nombre !== persona && p.monto > (montosSinMaximo.get(p.nombre) ?? 0)
  ).length;
  return { estado: 'ok', corresponde, monto, diferencia: corresponde - monto, cubren, topes };
}

function minuscula(texto) {
  return `${texto.charAt(0).toLowerCase()}${texto.slice(1)}`;
}

function renderExplicacion() {
  const sim = simulacion();
  const persona = edicion.persona;
  let texto = '';
  let error = false;

  if (sim.estado === 'sin-monto') {
    texto = `Le corresponden ${formatearPesos(sim.corresponde)}. Puede ser $0 si no paga nada.`;
  } else if (sim.estado === 'sin-efecto') {
    texto = `Le corresponden ${formatearPesos(sim.corresponde)}, así que con ese máximo paga lo mismo.`;
    error = true;
  } else if (sim.estado === 'invalido') {
    texto = `No alcanza para cubrir el total: ${minuscula(sim.motivo)}`;
    error = true;
  } else if (sim.estado === 'ok') {
    const inicio = sim.monto === 0
      ? `${persona} no pagará nada (le correspondían ${formatearPesos(sim.corresponde)}).`
      : `${persona} pagará ${formatearPesos(sim.monto)} en vez de ${formatearPesos(sim.corresponde)}.`;
    texto = `${inicio} Los ${formatearPesos(sim.diferencia)} que faltan los cubren ${sim.cubren === 1 ? 'otra persona' : `las otras ${sim.cubren} personas`}.`;
  }

  el.explicacion.textContent = texto;
  el.explicacion.classList.toggle('text-error', error);
  el.explicacion.classList.toggle('text-neutral-mid', !error);
  el.campo.classList.toggle('cc-campo-error', error);
  el.guardar.disabled = sim.estado !== 'ok';
}

function guardarMaximo() {
  const sim = simulacion();
  if (sim.estado !== 'ok') return;
  const persona = edicion.persona;
  topesReparto[persona] = sim.monto;
  edicion.persona = '';
  el.input.value = '';
  marcarProblemaMonto(el.input);
  renderAnimado();
  mostrarAviso(`${persona} pagará como máximo ${formatearPesos(sim.monto)}`);
  filaDe(persona)?.querySelector('[data-accion="maximo"]')?.focus({ preventScroll: true });
}

function quitarMaximo(nombre) {
  delete topesReparto[nombre];
  if (edicion.persona === nombre) edicion.persona = '';
  renderAnimado();
  mostrarAviso(`${nombre} vuelve a pagar su parte completa`);
}

// --- Montos de cada fila (también para la vista previa en vivo) ---------------------
// Debajo del monto: lo que le correspondía tachado (si paga como máximo) o
// "+$X" (si cubre parte de lo que otro no paga).
function cambioDe(persona, topes) {
  if (topes[persona.nombre] !== undefined && persona.delta !== 0) {
    return { texto: formatearPesos(persona.base), clase: 'block text-[11px] text-neutral-mid line-through' };
  }
  if (persona.delta > 0) {
    return { texto: `+${formatearPesos(persona.delta)}`, clase: 'block text-[11px] font-medium text-primary' };
  }
  return { texto: '', clase: 'block text-[11px]' };
}

// Mientras se escribe el máximo, actualiza los montos de la lista sin volver a
// dibujarla (así el campo no pierde el foco).
function actualizarMontos() {
  const sim = simulacion();
  const topes = sim.estado === 'ok' ? sim.topes : topesReparto;
  repartoActual(topes).personas.forEach((persona) => {
    const fila = filaDe(persona.nombre);
    if (!fila) return;
    const monto = fila.querySelector('[data-rol="monto"]');
    const cambio = fila.querySelector('[data-rol="cambio"]');
    const nuevo = formatearPesos(persona.monto);
    if (monto && monto.textContent !== nuevo) {
      monto.textContent = nuevo;
      if (!preferirMenosMovimiento()) {
        monto.animate?.([{ opacity: 0.35 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
      }
    }
    if (cambio) {
      const { texto, clase } = cambioDe(persona, topes);
      cambio.textContent = texto;
      cambio.className = clase;
    }
  });
}

// --- Render -----------------------------------------------------------------------
function render() {
  const reparto = repartoActual();
  const conMaximo = reparto.personas.filter((p) => p.conTope).map((p) => p.nombre);

  el.resumen.replaceChildren(
    ...[
      h('span', { class: 'cc-pastilla' }, plural(gastosList.length, 'gasto')),
      h('span', { class: 'cc-pastilla' }, plural(participantsList.length, 'persona')),
      conMaximo.length ? h('span', { class: 'cc-pastilla cc-pastilla-acento' }, `${conMaximo.length} con máximo`) : null
    ].filter(Boolean)
  );

  // El editor se saca antes de redibujar la lista y se vuelve a poner en la
  // fila que corresponde (es siempre el mismo elemento).
  el.editor.classList.add('hidden');
  el.seccion.querySelector('.cc-tarjeta').append(el.editor);

  el.lista.replaceChildren(...reparto.personas.map((persona) => filaPersona(persona, conMaximo)));
  el.total.textContent = formatearPesos(reparto.total);

  const contenedorEditor = edicion.persona && el.lista.querySelector('[data-rol="editor"]');
  if (contenedorEditor) {
    el.etiqueta.textContent = `¿Cuánto puede pagar ${edicion.persona} como máximo?`;
    contenedorEditor.append(el.editor);
    el.editor.classList.remove('hidden');
    renderExplicacion();
    actualizarMontos();
  }

  mostrarMensaje(el.aviso, reparto.valido ? '' : `Revisa los máximos: ${minuscula(reparto.motivo)}`);
  el.continuar.disabled = !reparto.valido;
}

function filaPersona(persona, conMaximo) {
  const abierta = filasAbiertas.has(persona.nombre);
  const tieneMaximo = topesReparto[persona.nombre] !== undefined;
  const idDetalle = `reparto-${persona.nombre.replace(/\W+/g, '-')}`;
  const sinGastos = persona.base === 0;

  const meta = [];
  if (persona.cupos > 1) meta.push(`paga por ${persona.cupos} personas`);
  meta.push(sinGastos ? 'no participó en gastos' : `en ${plural(persona.detalle.length, 'gasto')}`);

  const cambio = cambioDe(persona, topesReparto);

  return h(
    'li',
    { class: 'cc-fila', dataset: { clave: `fila-${persona.nombre}` } },
    h(
      'button',
      {
        type: 'button',
        class: 'cc-fila-cabecera',
        'aria-expanded': String(abierta),
        'aria-controls': idDetalle,
        disabled: sinGastos,
        onClick: () => alternarFila(persona.nombre)
      },
      h(
        'span',
        { class: 'min-w-0 flex-1' },
        h(
          'span',
          { class: 'flex flex-wrap items-center gap-x-2 gap-y-1' },
          h('span', { class: 'truncate font-semibold text-primary-dark' }, persona.nombre),
          tieneMaximo ? h('span', { class: 'cc-etiqueta' }, `Máx. ${formatearPesos(topesReparto[persona.nombre])}`) : null
        ),
        h('span', { class: 'mt-0.5 block text-xs text-neutral-mid' }, meta.join(' · '))
      ),
      h(
        'span',
        { class: 'shrink-0 text-right' },
        h('span', { class: 'block font-semibold text-primary-dark', dataset: { rol: 'monto' } }, formatearPesos(persona.monto)),
        h('span', { class: cambio.clase, dataset: { rol: 'cambio' } }, cambio.texto)
      ),
      sinGastos ? h('span', { class: 'w-4' }) : icono('chevron', `h-4 w-4 shrink-0 text-neutral-mid transition-transform duration-200 ${abierta ? 'rotate-180' : ''}`)
    ),
    abierta && !sinGastos ? detallePersona(persona, idDetalle, tieneMaximo, conMaximo) : null
  );
}

function alternarFila(nombre) {
  const abrir = !filasAbiertas.has(nombre);
  if (abrir) filasAbiertas.add(nombre);
  else filasAbiertas.delete(nombre);
  if (!abrir && edicion.persona === nombre) {
    edicion.persona = '';
    el.input.value = '';
    marcarProblemaMonto(el.input);
  }
  renderAnimado();
  const fila = filaDe(nombre);
  girarFlecha(fila, abrir);
  fila?.querySelector('.cc-fila-cabecera')?.focus({ preventScroll: true });
}

// Cada gasto se muestra redondeado por separado, pero la cuota se redondea una
// sola vez sobre el total exacto: si difieren en algunos pesos, se muestra.
function filaRedondeo(persona) {
  const sumaDetalle = persona.detalle.reduce((suma, item) => suma + item.monto, 0);
  const diferencia = persona.base - sumaDetalle;
  if (!diferencia) return null;
  return h('li', { class: 'flex justify-between gap-3 text-xs' },
    h('span', { class: 'text-neutral-mid' }, 'Ajuste por redondeo'),
    h('span', { class: 'shrink-0 text-neutral-mid' },
      `${diferencia > 0 ? '+' : '−'}${formatearPesos(Math.abs(diferencia))}`));
}

function detallePersona(persona, idDetalle, tieneMaximo, conMaximo) {
  const otrosConMaximo = conMaximo.filter((n) => n !== persona.nombre);
  const editando = edicion.persona === persona.nombre;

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
      ),
      filaRedondeo(persona)
    ),
    persona.delta > 0 && otrosConMaximo.length
      ? h('p', { class: 'mt-2 text-xs text-neutral-mid' },
        `Incluye ${formatearPesos(persona.delta)} para cubrir lo que no paga ${unirLista(otrosConMaximo)}.`)
      : null,
    tieneMaximo && !editando
      ? h('p', { class: 'mt-2 text-xs text-neutral-mid' },
        `Paga como máximo ${formatearPesos(topesReparto[persona.nombre])}; le correspondían ${formatearPesos(persona.base)}.`)
      : null,
    editando
      ? h('div', { dataset: { rol: 'editor' } })
      : h(
        'div',
        { class: 'mt-3 flex flex-wrap gap-2' },
        h('button', {
          type: 'button',
          class: 'cc-boton-chico',
          dataset: { accion: 'maximo' },
          onClick: () => abrirEditor(persona.nombre)
        }, tieneMaximo ? 'Cambiar máximo' : 'Puede pagar como máximo…'),
        tieneMaximo
          ? h('button', { type: 'button', class: 'cc-boton-chico', onClick: () => quitarMaximo(persona.nombre) }, 'Que pague su parte completa')
          : null
      )
  );
}
