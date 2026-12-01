// pasoReparto.js
// Paso 3: cuánto le toca a cada persona y, si alguien no puede pagar todo,
// cuánto puede pagar como máximo. Lo que falta lo cubren los demás en partes
// iguales, o solo quienes se elijan.
//
// El máximo se ajusta dentro de la fila de la persona (tocando su nombre), y
// mientras se escribe el monto, la lista muestra en vivo cómo queda el reparto.
// En el código se le sigue llamando "tope" (topesReparto en stateManager.js).
import { participantsList, gastosList, topesReparto, cubrenReparto, formaCubrir } from "./stateManager.3693f56b589b.js";
import { formatearPesos, formatearDigitos, enlazarCampoMonto, montoDesdeTexto, marcarProblemaMonto, plural, unirLista } from "./format.a12041e29037.js";
import { h, icono, chip, mostrarMensaje, mostrarAviso, enfocarCampo, barraFlotante, confirmar } from "./ui.c4c69c8d18ea.js";
import { calcularReparto } from "./calculos.037bf797d893.js";
import { transicionarLista, girarFlecha, preferirMenosMovimiento } from "./animaciones.51980973b5ef.js";

let el = {};
let revisarBarra = () => {};
const filasAbiertas = new Set();
// Persona cuyo máximo se está editando ('' si ninguna) y quiénes cubren lo que
// le falta mientras se edita (null = todos los demás, que es lo predeterminado),
// y cómo se reparte entre ellos ('iguales' o 'compartido': según los gastos que
// compartieron con esa persona).
const edicion = { persona: '', cubren: null, forma: 'iguales' };

// Cada opción muestra los montos que resultan (si ya hay monto): así se entiende
// sin explicaciones. Antes de escribir el monto, una frase corta.
const FORMAS = [
  {
    valor: 'iguales',
    titulo: () => 'En partes iguales',
    ayuda: () => 'Todos ponen lo mismo.'
  },
  {
    valor: 'compartido',
    titulo: (persona) => `Según lo que compartieron con ${persona}`,
    ayuda: (persona) => `Lo que falta de cada gasto lo ponen quienes lo compartieron con ${persona}.`
  }
];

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
    cubrenBloque: document.getElementById('r-cubren-bloque'),
    cubren: document.getElementById('r-cubren'),
    formaBloque: document.getElementById('r-forma-bloque'),
    forma: document.getElementById('r-forma'),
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
  el.continuar.addEventListener('click', async () => {
    if (await puedeSalirDeReparto()) alContinuar();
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

// Si el editor del máximo quedó abierto con cambios: lo que muestra la vista
// previa todavía no está guardado (el Resultado usaría el máximo anterior).
function hayCambiosEnEdicion() {
  const persona = edicion.persona;
  const guardado = topesReparto[persona] ?? null;
  if (montoDesdeTexto(el.input.value) !== guardado) return true;
  const cubrenGuardado = cubrenReparto[persona] ? [...cubrenReparto[persona]].sort().join('\u001f') : null;
  const cubrenAhora = edicion.cubren ? [...edicion.cubren].sort().join('\u001f') : null;
  if (cubrenGuardado !== cubrenAhora) return true;
  return edicion.forma !== (formaCubrir[persona] === 'compartido' ? 'compartido' : 'iguales');
}

// Antes de avanzar (con Continuar o la barra de pasos). Con un máximo sin
// guardar, se ofrece guardarlo; si no se puede guardar así, se avisa que se descarta.
export async function puedeSalirDeReparto() {
  const persona = edicion.persona;
  if (persona && !hayCambiosEnEdicion()) cerrarEditor();
  else if (persona) {
    const sim = simulacion();
    if (sim.estado === 'ok') {
      const ok = await confirmar({
        titulo: 'Tienes un máximo sin guardar',
        mensaje: `${persona} pagaría como máximo ${formatearPesos(sim.monto)}, pero todavía no se guarda. ¿Guardarlo y continuar?`,
        textoConfirmar: 'Guardar y continuar'
      });
      if (!ok) return false;
      guardarMaximo();
    } else {
      const ok = await confirmar({
        titulo: 'Tienes cambios sin guardar',
        mensaje: `Los cambios al máximo de ${persona} no se pueden guardar así. Si continúas, se descartan.`,
        textoConfirmar: 'Descartar y continuar'
      });
      if (!ok) return false;
      cerrarEditor();
    }
  }
  return repartoActual().valido;
}

// --- Datos ----------------------------------------------------------------------
function repartoActual(topes = topesReparto, cubren = cubrenReparto, forma = formaCubrir) {
  return calcularReparto({ participantes: participantsList, gastos: gastosList, topes, cubren, forma });
}

// Quienes pueden cubrir lo que no paga `nombre`: los demás que tienen gastos.
function candidatosParaCubrir(nombre) {
  return repartoActual({}, {}).personas.filter((p) => p.nombre !== nombre && p.base > 0).map((p) => p.nombre);
}

// Quita topes de personas que ya no están o que no participan en ningún gasto,
// y de cada elección de quiénes cubren, a quienes ya no pueden cubrir.
function limpiarTopesHuerfanos() {
  const { personas } = repartoActual({}, {});
  Object.keys(topesReparto).forEach((nombre) => {
    const persona = personas.find((p) => p.nombre === nombre);
    if (!persona || persona.base === 0) delete topesReparto[nombre];
  });
  Object.keys(cubrenReparto).forEach((nombre) => {
    const candidatos = new Set(candidatosParaCubrir(nombre));
    const quedan = cubrenReparto[nombre].filter((quien) => candidatos.has(quien));
    if (!(nombre in topesReparto) || !quedan.length || quedan.length === candidatos.size) delete cubrenReparto[nombre];
    else cubrenReparto[nombre] = quedan;
  });
  Object.keys(formaCubrir).forEach((nombre) => {
    if (!(nombre in topesReparto)) delete formaCubrir[nombre];
  });
}

// Elección de quiénes cubren para la simulación: la que se está editando.
function cubrenConEdicion() {
  const cubren = { ...cubrenReparto };
  delete cubren[edicion.persona];
  if (edicion.cubren) cubren[edicion.persona] = [...edicion.cubren];
  return cubren;
}

function formaConEdicion(valor = edicion.forma) {
  const forma = { ...formaCubrir };
  delete forma[edicion.persona];
  if (valor === 'compartido') forma[edicion.persona] = 'compartido';
  return forma;
}

function filaDe(nombre) {
  return el.lista.querySelector(`[data-clave="${CSS.escape(`fila-${nombre}`)}"]`);
}

// --- Editor del máximo (dentro de la fila) -----------------------------------------
function abrirEditor(nombre) {
  edicion.persona = nombre;
  edicion.cubren = cubrenReparto[nombre] ? new Set(cubrenReparto[nombre]) : null;
  edicion.forma = formaCubrir[nombre] === 'compartido' ? 'compartido' : 'iguales';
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
  edicion.cubren = null;
  edicion.forma = 'iguales';
  el.input.value = '';
  marcarProblemaMonto(el.input);
  renderAnimado();
  filaDe(nombre)?.querySelector('[data-accion="maximo"]')?.focus({ preventScroll: true });
}

// Simula el máximo que se está escribiendo, sin guardarlo todavía. `valorForma`
// permite ver cómo quedaría con la otra forma de repartir (para las opciones).
function simulacion(valorForma = edicion.forma) {
  const persona = edicion.persona;
  if (!persona) return { estado: 'sin-persona' };

  // Lo que le tocaría a cada uno si esta persona NO tuviera máximo.
  const cubren = cubrenConEdicion();
  const forma = formaConEdicion(valorForma);
  const sinMaximo = repartoActual({ ...topesReparto, [persona]: undefined }, cubren, forma);
  const montosSinMaximo = new Map(sinMaximo.personas.map((p) => [p.nombre, p.monto]));
  const corresponde = montosSinMaximo.get(persona);
  if (corresponde === undefined) return { estado: 'sin-persona' };

  const monto = montoDesdeTexto(el.input.value);
  if (monto === null) return { estado: 'sin-monto', corresponde };
  if (monto >= corresponde) return { estado: 'sin-efecto', corresponde, monto };

  if (edicion.cubren && !edicion.cubren.size) return { estado: 'sin-cubren', corresponde, monto };

  const topes = { ...topesReparto, [persona]: monto };
  const conMaximo = repartoActual(topes, cubren, forma);
  if (!conMaximo.valido) return { estado: 'invalido', corresponde, monto, motivo: conMaximo.motivo };

  // Cuánto pone cada uno de los que cubren (con montos, para que se pueda comprobar).
  const aportes = conMaximo.personas
    .filter((p) => p.nombre !== persona && p.monto > (montosSinMaximo.get(p.nombre) ?? 0))
    .map((p) => ({ nombre: p.nombre, monto: p.monto - (montosSinMaximo.get(p.nombre) ?? 0) }));
  return { estado: 'ok', corresponde, monto, diferencia: corresponde - monto, aportes, topes, cubren, forma };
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
    // Con dos o más, quién pone cuánto ya se ve en las opciones de "¿Cómo se
    // reparte?": no se repite (con muchas personas el texto sería interminable).
    texto = sim.aportes.length === 1
      ? `${inicio} Faltan ${formatearPesos(sim.diferencia)}: los cubre ${sim.aportes[0].nombre}.`
      : `${inicio} Faltan ${formatearPesos(sim.diferencia)}.`;
  } else if (sim.estado === 'sin-cubren') {
    texto = 'Elige al menos a una persona que cubra lo que falta.';
    error = true;
  }

  el.explicacion.textContent = texto;
  el.explicacion.classList.toggle('text-error', error);
  el.explicacion.classList.toggle('text-neutral-mid', !error);
  el.campo.classList.toggle('cc-campo-error', error);
  el.guardar.disabled = sim.estado !== 'ok';
  actualizarForma();
}

function guardarMaximo() {
  const sim = simulacion();
  if (sim.estado !== 'ok') return;
  const persona = edicion.persona;
  topesReparto[persona] = sim.monto;
  if (edicion.cubren) cubrenReparto[persona] = candidatosParaCubrir(persona).filter((n) => edicion.cubren.has(n));
  else delete cubrenReparto[persona];
  if (edicion.forma === 'compartido') formaCubrir[persona] = 'compartido';
  else delete formaCubrir[persona];
  edicion.persona = '';
  edicion.cubren = null;
  edicion.forma = 'iguales';
  el.input.value = '';
  marcarProblemaMonto(el.input);
  renderAnimado();
  mostrarAviso(`${persona} pagará como máximo ${formatearPesos(sim.monto)}`);
  filaDe(persona)?.querySelector('[data-accion="maximo"]')?.focus({ preventScroll: true });
}

function quitarMaximo(nombre) {
  delete topesReparto[nombre];
  delete cubrenReparto[nombre];
  delete formaCubrir[nombre];
  if (edicion.persona === nombre) edicion.persona = '';
  renderAnimado();
  mostrarAviso(`Listo, ${nombre} ya no tiene máximo`);
}

// --- Quiénes cubren lo que falta ---------------------------------------------------
// Todos marcados al principio. Con una sola persona posible no hay nada que elegir.
function renderCubren() {
  const candidatos = candidatosParaCubrir(edicion.persona);
  el.cubrenBloque.classList.toggle('hidden', candidatos.length < 2);
  el.cubren.replaceChildren(
    ...candidatos.map((nombre) =>
      chip({
        texto: nombre,
        seleccionado: !edicion.cubren || edicion.cubren.has(nombre),
        alTocar: () => alternarCubre(nombre, candidatos)
      })
    )
  );
}

// "En partes iguales" o "Según lo que compartieron con X": solo tiene sentido si
// cubren dos o más. Los botones se crean una vez al abrir el editor y después
// solo se actualizan (así no pierden el foco al elegir).
function renderForma() {
  el.forma.replaceChildren(
    ...FORMAS.map(({ valor, titulo }) =>
      h(
        'button',
        {
          type: 'button',
          role: 'radio',
          class: 'cc-opcion',
          dataset: { valor },
          onClick: () => {
            edicion.forma = valor;
            renderExplicacion();
            actualizarMontos();
          }
        },
        h('span', { class: 'cc-opcion-marca', 'aria-hidden': 'true' }, h('span', { class: 'cc-opcion-punto' })),
        h(
          'span',
          { class: 'min-w-0' },
          h('span', { class: 'block text-sm font-medium text-primary-dark' }, titulo(edicion.persona)),
          h('span', { class: 'block text-xs text-neutral-mid', dataset: { rol: 'vista' } })
        )
      )
    )
  );
  actualizarForma();
}

// "Bruno $5.000 · Carla $5.000" (hasta tres; el resto, "y 2 más").
// Corto aunque cubran muchos: si todos ponen lo mismo (o $1 de diferencia por
// redondeo), "~$4.167 cada uno"; si no, hasta tres nombres y "y N más".
function resumenAportes(aportes) {
  const montos = aportes.map((a) => a.monto);
  const mayor = Math.max(...montos);
  if (aportes.length > 1 && mayor - Math.min(...montos) <= 1) {
    return `${mayor === Math.min(...montos) ? '' : '~'}${formatearPesos(mayor)} cada uno`;
  }
  const visibles = aportes.slice(0, 3).map((a) => `${a.nombre} ${formatearPesos(a.monto)}`).join(' · ');
  return aportes.length > 3 ? `${visibles} y ${aportes.length - 3} más` : visibles;
}

function actualizarForma() {
  if (!edicion.persona) return;
  const candidatos = candidatosParaCubrir(edicion.persona);
  const cuantos = edicion.cubren ? edicion.cubren.size : candidatos.length;
  el.formaBloque.classList.toggle('hidden', cuantos < 2);
  el.forma.querySelectorAll('.cc-opcion').forEach((boton) => {
    const { valor } = boton.dataset;
    boton.setAttribute('aria-checked', String(edicion.forma === valor));
    const sim = simulacion(valor);
    boton.querySelector('[data-rol="vista"]').textContent =
      sim.estado === 'ok' ? resumenAportes(sim.aportes) : FORMAS.find((f) => f.valor === valor).ayuda(edicion.persona);
  });
}

function alternarCubre(nombre, candidatos) {
  const elegidos = edicion.cubren ? new Set(edicion.cubren) : new Set(candidatos);
  if (elegidos.has(nombre)) elegidos.delete(nombre);
  else elegidos.add(nombre);
  // Todos marcados = lo predeterminado (así, si se suma alguien al grupo, también cubre).
  edicion.cubren = elegidos.size === candidatos.length ? null : elegidos;
  el.cubren.querySelectorAll('.cc-chip').forEach((boton) => {
    boton.setAttribute('aria-pressed', String(!edicion.cubren || edicion.cubren.has(boton.dataset.nombre)));
  });
  renderExplicacion();
  actualizarMontos();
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
  const cubren = sim.estado === 'ok' ? sim.cubren : cubrenReparto;
  const forma = sim.estado === 'ok' ? sim.forma : formaCubrir;
  repartoActual(topes, cubren, forma).personas.forEach((persona) => {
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
    renderCubren();
    renderForma();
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
          ? h('button', { type: 'button', class: 'cc-boton-chico', onClick: () => quitarMaximo(persona.nombre) }, 'Quitar máximo')
          : null
      )
  );
}
