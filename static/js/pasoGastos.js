// pasoGastos.js
// Paso 2: registrar gastos (qué, cuánto, quién pagó, entre quiénes, propina).
// Un solo formulario sirve para agregar y para editar.
import { participantsList, gastosList } from './stateManager.js';
import { formatearPesos, formatearDigitos, enlazarCampoMonto, montoDesdeTexto, unirLista, plural } from './format.js';
import { h, icono, chip, marcarCampo, mostrarMensaje, mostrarAviso, confirmar, desplazarHasta } from './ui.js';
import { PROPINAS_SUGERIDAS, totalDe, propinaDe, dividirGasto, cuposDe } from './calculos.js';

const ETIQUETAS_FALTANTES = {
  nombre: 'qué se pagó',
  monto: 'el monto',
  pagador: 'quién pagó',
  participantes: 'entre quiénes se divide'
};

let el = {};
const borrador = { pagador: '', participantes: new Set(), propina: null };
let editando = null; // gasto (objeto) en edición, o null
const abiertos = new WeakSet(); // tarjetas con el detalle abierto
let camposConError = [];

export function initPasoGastos({ alContinuar, alVolver }) {
  el = {
    form: document.getElementById('g-form'),
    titulo: document.getElementById('g-titulo'),
    editando: document.getElementById('g-editando'),
    editandoTexto: document.getElementById('g-editando-texto'),
    cancelarEdicion: document.getElementById('g-cancelar-edicion'),
    nombre: document.getElementById('g-nombre'),
    monto: document.getElementById('g-monto'),
    montoCampo: document.getElementById('g-monto-campo'),
    pagadorBloque: document.getElementById('g-pagador-bloque'),
    pagador: document.getElementById('g-pagador'),
    participantesBloque: document.getElementById('g-participantes-bloque'),
    participantes: document.getElementById('g-participantes'),
    todos: document.getElementById('g-todos'),
    cuenta: document.getElementById('g-cuenta'),
    propinaToggle: document.getElementById('g-propina-toggle'),
    propinaPanel: document.getElementById('g-propina-panel'),
    propinaOpciones: document.getElementById('g-propina-opciones'),
    propinaResumen: document.getElementById('g-propina-resumen'),
    propinaQuitar: document.getElementById('g-propina-quitar'),
    vistaPrevia: document.getElementById('g-vista-previa'),
    mensaje: document.getElementById('g-mensaje'),
    guardar: document.getElementById('g-guardar'),
    resumen: document.getElementById('g-resumen'),
    resumenCuenta: document.getElementById('g-resumen-cuenta'),
    resumenTotal: document.getElementById('g-resumen-total'),
    lista: document.getElementById('g-lista'),
    continuar: document.getElementById('g-continuar'),
    volver: document.getElementById('g-volver')
  };

  el.nombre.addEventListener('input', () => quitarError('nombre'));
  el.nombre.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      el.monto.focus();
    }
  });

  enlazarCampoMonto(el.monto, () => {
    quitarError('monto');
    renderPropina();
    renderVistaPrevia();
  });
  el.monto.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      guardar();
    }
  });

  el.todos.addEventListener('click', () => {
    const todos = participantsList.every((p) => borrador.participantes.has(p.nombre));
    borrador.participantes = todos ? new Set() : new Set(participantsList.map((p) => p.nombre));
    if (borrador.participantes.size) quitarError('participantes');
    renderParticipantes();
    renderVistaPrevia();
  });

  el.propinaToggle.addEventListener('click', () => {
    borrador.propina = PROPINAS_SUGERIDAS[0];
    renderPropina();
    renderVistaPrevia();
  });
  el.propinaQuitar.addEventListener('click', () => {
    borrador.propina = null;
    renderPropina();
    renderVistaPrevia();
    el.propinaToggle.focus();
  });

  el.guardar.addEventListener('click', guardar);
  el.cancelarEdicion.addEventListener('click', () => {
    const gasto = editando;
    reiniciarFormulario();
    resaltarTarjeta(gasto);
  });

  el.volver.addEventListener('click', alVolver);
  el.continuar.addEventListener('click', async () => {
    if (await puedeSalir()) alContinuar();
  });
}

export function mostrarPasoGastos() {
  // Quita del borrador a quien ya no esté en el grupo.
  const nombres = new Set(participantsList.map((p) => p.nombre));
  borrador.participantes = new Set([...borrador.participantes].filter((n) => nombres.has(n)));
  if (!nombres.has(borrador.pagador)) borrador.pagador = '';
  if (editando && !gastosList.includes(editando)) editando = null;

  if (!editando && formularioVacio()) {
    borrador.participantes = new Set(nombres);
  }

  renderFormulario();
  renderLista();
}

// --- Formulario -------------------------------------------------------------
function formularioVacio() {
  return !el.nombre.value.trim() && !el.monto.value.trim();
}

function reiniciarFormulario() {
  editando = null;
  el.nombre.value = '';
  el.monto.value = '';
  borrador.pagador = '';
  borrador.participantes = new Set(participantsList.map((p) => p.nombre));
  borrador.propina = null;
  mostrarErrores([]);
  renderFormulario();
  renderLista();
}

function cargarEnFormulario(gasto) {
  editando = gasto;
  el.nombre.value = gasto.expense_name;
  el.monto.value = formatearDigitos(String(gasto.expense_amount));
  borrador.pagador = gasto.payer;
  borrador.participantes = new Set(gasto.participants);
  borrador.propina = gasto.tip_enabled ? Number(gasto.tip_percentage) || PROPINAS_SUGERIDAS[0] : null;
  mostrarErrores([]);
  renderFormulario();
  renderLista();
  desplazarHasta(el.form, 12);
  el.nombre.focus({ preventScroll: true });
}

function gastoDesdeBorrador() {
  return {
    expense_name: el.nombre.value.trim(),
    expense_amount: montoDesdeTexto(el.monto.value) ?? 0,
    tip_enabled: borrador.propina !== null,
    tip_percentage: borrador.propina ?? PROPINAS_SUGERIDAS[0],
    payer: borrador.pagador,
    // Se respeta el orden del grupo, no el orden en que se tocaron los chips.
    participants: participantsList.map((p) => p.nombre).filter((n) => borrador.participantes.has(n))
  };
}

function guardar() {
  const gasto = gastoDesdeBorrador();
  const faltantes = [];
  if (!gasto.expense_name) faltantes.push('nombre');
  if (!gasto.expense_amount) faltantes.push('monto');
  if (!gasto.payer) faltantes.push('pagador');
  if (!gasto.participants.length) faltantes.push('participantes');

  if (faltantes.length) {
    mostrarErrores(faltantes);
    enfocarCampo(faltantes[0]);
    return;
  }

  if (editando) {
    const original = editando;
    Object.assign(original, gasto);
    reiniciarFormulario();
    mostrarAviso('Cambios guardados');
    resaltarTarjeta(original, { desplazar: true });
    return;
  }

  gastosList.push(gasto);
  reiniciarFormulario();
  mostrarAviso(`Gasto agregado: ${gasto.expense_name}`);
  resaltarTarjeta(gasto);
  if (window.matchMedia?.('(pointer: fine)').matches) {
    el.nombre.focus({ preventScroll: true });
  }
}

async function puedeSalir() {
  if (editando) {
    return confirmar({
      titulo: 'Tienes cambios sin guardar',
      mensaje: `Estás editando "${editando.expense_name}". Si continúas, se descartan los cambios.`,
      textoConfirmar: 'Descartar y continuar'
    }).then((ok) => {
      if (ok) reiniciarFormulario();
      return ok;
    });
  }

  if (!formularioVacio()) {
    const nombre = el.nombre.value.trim();
    return confirmar({
      titulo: 'Hay un gasto sin agregar',
      mensaje: `${nombre ? `"${nombre}"` : 'El gasto que estás escribiendo'} todavía no se agrega a la lista. ¿Continuar sin agregarlo?`,
      textoConfirmar: 'Continuar sin agregarlo'
    });
  }

  return true;
}

// --- Errores ------------------------------------------------------------------
function camposDe(clave) {
  return {
    nombre: el.nombre,
    monto: el.montoCampo,
    pagador: el.pagadorBloque,
    participantes: el.participantesBloque
  }[clave];
}

function mostrarErrores(faltantes) {
  camposConError = faltantes;
  Object.keys(ETIQUETAS_FALTANTES).forEach((clave) => marcarCampo(camposDe(clave), faltantes.includes(clave)));
  mostrarMensaje(
    el.mensaje,
    faltantes.length ? `Falta indicar ${unirLista(faltantes.map((c) => ETIQUETAS_FALTANTES[c]))}.` : ''
  );
}

function quitarError(clave) {
  if (!camposConError.includes(clave)) return;
  mostrarErrores(camposConError.filter((c) => c !== clave));
}

function enfocarCampo(clave) {
  if (clave === 'nombre') el.nombre.focus();
  else if (clave === 'monto') el.monto.focus();
  else if (clave === 'pagador') el.pagador.querySelector('button')?.focus();
  else el.participantes.querySelector('button')?.focus();
}

// --- Render del formulario --------------------------------------------------
function renderFormulario() {
  const enEdicion = Boolean(editando);
  el.form.classList.toggle('cc-form-editando', enEdicion);
  el.editando.classList.toggle('hidden', !enEdicion);
  el.editandoTexto.textContent = enEdicion ? `Editando "${editando.expense_name}"` : '';
  el.titulo.textContent = enEdicion ? 'Editar gasto' : '¿Qué gastos realizaron?';
  el.guardar.textContent = enEdicion ? 'Guardar cambios' : 'Agregar Gasto';

  renderPagador();
  renderParticipantes();
  renderPropina();
  renderVistaPrevia();
}

function etiquetaCupos(participante) {
  const cupos = cuposDe(participante);
  return cupos > 1 ? `×${cupos}` : null;
}

function renderPagador() {
  el.pagador.replaceChildren(
    ...participantsList.map((p) =>
      chip({
        texto: p.nombre,
        tipo: 'unico',
        seleccionado: borrador.pagador === p.nombre,
        alTocar: () => {
          borrador.pagador = borrador.pagador === p.nombre ? '' : p.nombre;
          quitarError('pagador');
          renderPagador();
        }
      })
    )
  );
}

function renderParticipantes() {
  el.participantes.replaceChildren(
    ...participantsList.map((p) =>
      chip({
        texto: p.nombre,
        extra: etiquetaCupos(p),
        seleccionado: borrador.participantes.has(p.nombre),
        alTocar: () => {
          if (borrador.participantes.has(p.nombre)) borrador.participantes.delete(p.nombre);
          else borrador.participantes.add(p.nombre);
          if (borrador.participantes.size) quitarError('participantes');
          renderParticipantes();
          renderVistaPrevia();
        }
      })
    )
  );

  const total = participantsList.length;
  const elegidos = participantsList.filter((p) => borrador.participantes.has(p.nombre)).length;
  el.cuenta.textContent = total ? `${elegidos} de ${total}` : '';
  el.todos.textContent = elegidos === total && total > 0 ? 'Ninguno' : 'Todos';
}

function renderPropina() {
  const activa = borrador.propina !== null;
  el.propinaToggle.classList.toggle('hidden', activa);
  el.propinaPanel.classList.toggle('hidden', !activa);
  if (!activa) return;

  el.propinaOpciones.replaceChildren(
    ...PROPINAS_SUGERIDAS.map((porcentaje) =>
      chip({
        texto: `${porcentaje}%`,
        tipo: 'unico',
        seleccionado: borrador.propina === porcentaje,
        alTocar: () => {
          borrador.propina = porcentaje;
          renderPropina();
          renderVistaPrevia();
        }
      })
    )
  );

  const gasto = gastoDesdeBorrador();
  el.propinaResumen.textContent = gasto.expense_amount
    ? `${formatearPesos(propinaDe(gasto))} de propina · total ${formatearPesos(totalDe(gasto))}`
    : '';
}

// "Así se divide: $6.000 por persona · Pedro (4 personas): $24.000"
function renderVistaPrevia() {
  const gasto = gastoDesdeBorrador();
  if (!gasto.expense_amount || !gasto.participants.length) {
    el.vistaPrevia.classList.add('hidden');
    return;
  }

  const partes = dividirGasto(gasto, participantsList);
  const totalCupos = partes.reduce((suma, p) => suma + p.cupos, 0);
  const porPersona = totalDe(gasto) / totalCupos;
  const exacto = Number.isInteger(porPersona);
  const conVarios = partes.filter((p) => p.cupos > 1);

  el.vistaPrevia.replaceChildren(
    h('span', { class: 'text-neutral-mid' }, 'Así se divide: '),
    h('strong', { class: 'font-semibold text-primary-dark' }, `${exacto ? '' : '~'}${formatearPesos(porPersona)}`),
    ` por persona${totalCupos > 1 ? ` (entre ${totalCupos})` : ''}`,
    ...conVarios.map((p) => h('span', { class: 'block text-neutral-mid' }, `${p.nombre} paga por ${p.cupos}: `, h('strong', { class: 'font-semibold text-primary-dark' }, formatearPesos(p.monto))))
  );
  el.vistaPrevia.classList.remove('hidden');
}

// --- Lista de gastos ----------------------------------------------------------
function personasDelGasto(gasto) {
  return gasto.participants.reduce((suma, nombre) => {
    const participante = participantsList.find((p) => p.nombre === nombre);
    return suma + (participante ? cuposDe(participante) : 1);
  }, 0);
}

function renderLista() {
  const cantidad = gastosList.length;
  el.resumen.classList.toggle('hidden', cantidad === 0);
  el.continuar.classList.toggle('hidden', cantidad === 0);
  el.resumenCuenta.textContent = plural(cantidad, 'gasto');
  el.resumenTotal.textContent = formatearPesos(gastosList.reduce((suma, g) => suma + totalDe(g), 0));

  el.lista.replaceChildren(...gastosList.map(tarjetaGasto));
}

function tarjetaGasto(gasto) {
  const abierto = abiertos.has(gasto);
  const enEdicion = editando === gasto;
  const personas = personasDelGasto(gasto);
  const idDetalle = `gasto-detalle-${gastosList.indexOf(gasto)}`;

  const detalleNombres = gasto.participants.map((nombre) => {
    const participante = participantsList.find((p) => p.nombre === nombre);
    const cupos = participante ? cuposDe(participante) : 1;
    return cupos > 1 ? `${nombre} (${cupos} personas)` : nombre;
  });

  return h(
    'li',
    { class: `cc-gasto ${enEdicion ? 'cc-gasto-editando' : ''}`, dataset: { indice: String(gastosList.indexOf(gasto)) } },
    h(
      'button',
      {
        type: 'button',
        class: 'cc-gasto-cabecera',
        'aria-expanded': String(abierto),
        'aria-controls': idDetalle,
        onClick: () => {
          if (abiertos.has(gasto)) abiertos.delete(gasto);
          else abiertos.add(gasto);
          renderLista();
        }
      },
      h(
        'span',
        { class: 'min-w-0 flex-1' },
        h('span', { class: 'block truncate font-semibold text-primary-dark' }, gasto.expense_name),
        h('span', { class: 'mt-0.5 block truncate text-xs text-neutral-mid' }, `Pagó ${gasto.payer} · entre ${plural(personas, 'persona')}`)
      ),
      h(
        'span',
        { class: 'shrink-0 text-right' },
        h('span', { class: 'block font-semibold text-primary-dark' }, formatearPesos(totalDe(gasto))),
        gasto.tip_enabled ? h('span', { class: 'block text-[11px] text-neutral-mid' }, 'con propina') : null
      ),
      icono('chevron', `h-4 w-4 shrink-0 text-neutral-mid transition-transform duration-200 ${abierto ? 'rotate-180' : ''}`)
    ),
    h(
      'div',
      { id: idDetalle, class: `cc-gasto-detalle ${abierto ? '' : 'hidden'}` },
      h('p', {}, h('span', { class: 'text-neutral-mid' }, 'Se divide entre: '), unirLista(detalleNombres), '.'),
      gasto.tip_enabled
        ? h('p', { class: 'mt-1' }, h('span', { class: 'text-neutral-mid' }, 'Monto: '),
          `${formatearPesos(gasto.expense_amount)} + propina ${gasto.tip_percentage}% (${formatearPesos(propinaDe(gasto))})`)
        : null,
      h(
        'div',
        { class: 'mt-3 flex gap-2' },
        h('button', { type: 'button', class: 'cc-boton-chico', onClick: () => cargarEnFormulario(gasto) }, 'Editar'),
        h('button', { type: 'button', class: 'cc-boton-chico cc-boton-chico-peligro', onClick: () => eliminar(gasto) }, 'Eliminar')
      )
    )
  );
}

function eliminar(gasto) {
  const indice = gastosList.indexOf(gasto);
  if (indice === -1) return;

  gastosList.splice(indice, 1);
  if (editando === gasto) {
    reiniciarFormulario();
  } else {
    renderLista();
  }

  mostrarAviso(`Gasto eliminado: ${gasto.expense_name}`, {
    accion: {
      texto: 'Deshacer',
      alHacer: () => {
        gastosList.splice(Math.min(indice, gastosList.length), 0, gasto);
        renderLista();
        resaltarTarjeta(gasto);
      }
    }
  });
}

function resaltarTarjeta(gasto, { desplazar = false } = {}) {
  const indice = gastosList.indexOf(gasto);
  const tarjeta = el.lista.querySelector(`[data-indice="${indice}"]`);
  if (!tarjeta) return;
  tarjeta.classList.add('cc-gasto-resaltado');
  window.setTimeout(() => tarjeta.classList.remove('cc-gasto-resaltado'), 1600);
  if (desplazar) desplazarHasta(tarjeta, 80);
}
