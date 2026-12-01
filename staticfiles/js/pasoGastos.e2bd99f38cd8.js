// pasoGastos.js
// Paso 2: registrar gastos (qué, cuánto, quién pagó, entre quiénes, propina).
// Un solo formulario sirve para agregar y para editar.
import { participantsList, gastosList } from "./stateManager.3693f56b589b.js";
import { formatearPesos, formatearDigitos, enlazarCampoMonto, montoDesdeTexto, marcarProblemaMonto, unirLista, plural } from "./format.a12041e29037.js";
import { h, icono, chip, marcarCampo, mostrarMensaje, mostrarAviso, confirmar, desplazarHasta, enfocarCampo as enfocarTexto } from "./ui.c4c69c8d18ea.js";
import { transicionar, transicionarLista, aparecer, desvanecer, colapsar, girarFlecha, terminarAnimaciones } from "./animaciones.51980973b5ef.js";
import { PROPINAS_SUGERIDAS, PROPINA_PREDETERMINADA, totalDe, propinaDe, propinaEsMonto, dividirGasto, cuposDe } from "./calculos.037bf797d893.js";

const ETIQUETAS_FALTANTES = {
  nombre: 'qué se pagó',
  monto: 'el monto',
  propina: 'el monto de la propina',
  pagador: 'quién pagó',
  participantes: 'entre quiénes se divide'
};

let el = {};
// propina: null (sin propina), un porcentaje (5, 10, 15, 20) o 'monto' (monto fijo).
const borrador = { pagador: '', participantes: new Set(), propina: null };
let ultimoPorcentaje = PROPINA_PREDETERMINADA; // para volver desde "Otro monto"
let versionPropina = 0; // descarta animaciones viejas si se toca de nuevo a mitad de camino
let editando = null; // gasto (objeto) en edición, o null
const abiertos = new WeakSet(); // tarjetas con el detalle abierto
// Clave estable por gasto (para animar la lista aunque se vuelva a dibujar).
const claves = new WeakMap();
let siguienteClave = 1;
function claveDe(gasto) {
  if (!claves.has(gasto)) claves.set(gasto, `g${siguienteClave++}`);
  return claves.get(gasto);
}

// Aplica un cambio y anima la sección: las tarjetas se abren, cierran,
// aparecen o se van suave, y lo de abajo las sigue.
function conAnimacion(cambio) {
  return transicionarLista(el.seccion, cambio);
}
let camposConError = [];

export function initPasoGastos({ alContinuar, alVolver }) {
  el = {
    seccion: document.getElementById('step-gastos'),
    form: document.getElementById('g-form'),
    titulo: document.getElementById('g-titulo'),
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
    propinaBloque: document.getElementById('g-propina-bloque'),
    propinaToggle: document.getElementById('g-propina-toggle'),
    propinaPanel: document.getElementById('g-propina-panel'),
    propinaOpciones: document.getElementById('g-propina-opciones'),
    propinaResumen: document.getElementById('g-propina-resumen'),
    propinaMontoBloque: document.getElementById('g-propina-monto-bloque'),
    propinaCampo: document.getElementById('g-propina-campo'),
    propinaMonto: document.getElementById('g-propina-monto'),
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
      enfocarTexto(el.monto);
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

  enlazarCampoMonto(el.propinaMonto, () => {
    quitarError('propina');
    renderPropina();
    renderVistaPrevia();
  });
  el.propinaMonto.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      guardar();
    }
  });

  crearChipsPropina();
  el.propinaToggle.addEventListener('click', abrirPropina);
  el.propinaQuitar.addEventListener('click', quitarPropina);

  el.guardar.addEventListener('click', guardar);
  el.cancelarEdicion.addEventListener('click', () => {
    const gasto = editando;
    conAnimacion(reiniciarFormulario);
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
  // Si se borró el gasto que se editaba (por ejemplo, al quitar a quien lo pagó),
  // se descarta la edición: su texto no queda como un gasto nuevo.
  if (editando && !gastosList.includes(editando)) reiniciarFormulario();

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
  ultimoPorcentaje = PROPINA_PREDETERMINADA;
  el.propinaMonto.value = '';
  marcarProblemaMonto(el.monto);
  marcarProblemaMonto(el.propinaMonto);
  mostrarErrores([]);
  renderFormulario();
  renderLista();
}

function cargarEnFormulario(gasto) {
  conAnimacion(() => llenarFormulario(gasto));
  desplazarHasta(el.form, 12);
  enfocarTexto(el.nombre, { preventScroll: true });
}

function llenarFormulario(gasto) {
  editando = gasto;
  el.nombre.value = gasto.expense_name;
  el.monto.value = formatearDigitos(String(gasto.expense_amount));
  borrador.pagador = gasto.payer;
  borrador.participantes = new Set(gasto.participants);
  if (propinaEsMonto(gasto)) {
    borrador.propina = 'monto';
    el.propinaMonto.value = formatearDigitos(String(gasto.tip_amount));
  } else {
    borrador.propina = gasto.tip_enabled ? Number(gasto.tip_percentage) || PROPINA_PREDETERMINADA : null;
    if (borrador.propina !== null) ultimoPorcentaje = borrador.propina;
    el.propinaMonto.value = '';
  }
  marcarProblemaMonto(el.monto);
  marcarProblemaMonto(el.propinaMonto);
  mostrarErrores([]);
  renderFormulario();
  renderLista();
}

function gastoDesdeBorrador() {
  return {
    expense_name: el.nombre.value.trim(),
    expense_amount: montoDesdeTexto(el.monto.value) ?? 0,
    tip_enabled: borrador.propina !== null,
    tip_percentage: typeof borrador.propina === 'number' ? borrador.propina : PROPINA_PREDETERMINADA,
    tip_amount: borrador.propina === 'monto' ? montoDesdeTexto(el.propinaMonto.value) ?? 0 : null,
    payer: borrador.pagador,
    // Se respeta el orden del grupo, no el orden en que se tocaron los chips.
    participants: participantsList.map((p) => p.nombre).filter((n) => borrador.participantes.has(n))
  };
}

function guardar() {
  // Un monto mal escrito ("-1200", "1,500") no se guarda ni se corrige solo:
  // el campo ya muestra el motivo; se lleva el foco ahí.
  if (marcarProblemaMonto(el.monto)) {
    enfocarTexto(el.monto);
    return;
  }
  if (borrador.propina === 'monto' && marcarProblemaMonto(el.propinaMonto)) {
    enfocarTexto(el.propinaMonto);
    return;
  }

  const gasto = gastoDesdeBorrador();
  const faltantes = [];
  if (!gasto.expense_name) faltantes.push('nombre');
  if (!gasto.expense_amount) faltantes.push('monto');
  if (gasto.tip_amount === 0) faltantes.push('propina');
  if (!gasto.payer) faltantes.push('pagador');
  if (!gasto.participants.length) faltantes.push('participantes');

  if (faltantes.length) {
    mostrarErrores(faltantes);
    enfocarCampo(faltantes[0]);
    return;
  }

  if (editando) {
    const original = editando;
    conAnimacion(() => {
      Object.assign(original, gasto);
      reiniciarFormulario();
    });
    mostrarAviso('Cambios guardados');
    resaltarTarjeta(original, { desplazar: true });
    return;
  }

  conAnimacion(() => {
    gastosList.push(gasto);
    reiniciarFormulario();
  });
  mostrarAviso(`Gasto agregado: ${gasto.expense_name}`);
  resaltarTarjeta(gasto);
  enfocarTexto(el.nombre, { preventScroll: true });
}

// El gasto que se está editando (o null): el paso 1 avisa si se va a borrar.
export function gastoEnEdicion() {
  return editando;
}

// Antes de avanzar (con Continuar o la barra de pasos).
export function puedeSalirDeGastos() {
  return puedeSalir();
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
    propina: el.propinaCampo,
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
  if (clave === 'nombre') enfocarTexto(el.nombre);
  else if (clave === 'monto') enfocarTexto(el.monto);
  else if (clave === 'propina') enfocarTexto(el.propinaMonto);
  else if (clave === 'pagador') el.pagador.querySelector('button')?.focus();
  else el.participantes.querySelector('button')?.focus();
}

// --- Render del formulario --------------------------------------------------
function renderFormulario() {
  const enEdicion = Boolean(editando);
  el.form.classList.toggle('cc-form-editando', enEdicion);
  el.cancelarEdicion.classList.toggle('hidden', !enEdicion);
  el.titulo.textContent = enEdicion ? `Editando «${editando.expense_name}»` : '¿Qué gastos realizaron?';
  el.guardar.textContent = enEdicion ? 'Guardar cambios' : 'Agregar gasto';

  renderPagador();
  renderParticipantes();
  renderPropina();
  renderVistaPrevia();
}

function etiquetaCupos(participante) {
  const cupos = cuposDe(participante);
  return cupos > 1 ? `×${cupos}` : null;
}

// true si los chips del contenedor ya corresponden al grupo actual (mismos
// nombres, mismo orden y mismo "×N"); así se actualizan sin volver a crearlos.
function chipsVigentes(contenedor, extra = () => null) {
  const chips = [...contenedor.children];
  return chips.length === participantsList.length && chips.every((c, i) =>
    c.dataset.nombre === participantsList[i].nombre &&
    (c.querySelector('.cc-chip-extra')?.textContent ?? null) === extra(participantsList[i]));
}

function renderPagador() {
  if (chipsVigentes(el.pagador)) {
    [...el.pagador.children].forEach((c) => c.setAttribute('aria-checked', String(c.dataset.nombre === borrador.pagador)));
    return;
  }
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
  if (chipsVigentes(el.participantes, etiquetaCupos)) {
    [...el.participantes.children].forEach((c) => c.setAttribute('aria-pressed', String(borrador.participantes.has(c.dataset.nombre))));
  } else {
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
  }

  const total = participantsList.length;
  const elegidos = participantsList.filter((p) => borrador.participantes.has(p.nombre)).length;
  el.cuenta.textContent = total ? `${elegidos} de ${total}` : '';
  // La casilla muestra el estado; al tocarla, marca a todos o (si ya están todos) a nadie.
  const estado = total > 0 && elegidos === total ? 'todos' : elegidos > 0 ? 'algunos' : 'ninguno';
  const accion = estado === 'todos' ? 'Quitar a todos' : 'Marcar a todos';
  el.todos.dataset.estado = estado;
  el.todos.setAttribute('aria-label', accion);
  el.todos.title = accion;
  el.todos.firstElementChild.replaceChildren(
    estado === 'ninguno' ? '' : icono(estado === 'todos' ? 'check' : 'guion', 'h-3.5 w-3.5')
  );
}

// --- Propina -------------------------------------------------------------------
// Los chips se crean una sola vez (así se pueden animar); renderPropina() solo
// actualiza qué se ve y qué está marcado.
function crearChipsPropina() {
  el.chipsPorcentaje = PROPINAS_SUGERIDAS.map((porcentaje) =>
    chip({ texto: `${porcentaje}%`, tipo: 'unico', alTocar: () => elegirPorcentaje(porcentaje) })
  );
  el.chipOtroMonto = chip({ texto: 'Otro monto', tipo: 'unico', alTocar: alternarOtroMonto });
  el.propinaOpciones.prepend(...el.chipsPorcentaje, el.chipOtroMonto);
}

function elegirPorcentaje(porcentaje) {
  borrador.propina = porcentaje;
  ultimoPorcentaje = porcentaje;
  quitarError('propina');
  renderPropina();
  renderVistaPrevia();
}

// "Otro monto": los porcentajes se desvanecen, el chip se desliza a su lugar y
// el campo $ aparece al lado. Tocarlo de nuevo vuelve a los porcentajes.
async function alternarOtroMonto() {
  const version = ++versionPropina;
  terminarAnimaciones(el.propinaPanel);
  const aMonto = borrador.propina !== 'monto';
  borrador.propina = aMonto ? 'monto' : ultimoPorcentaje;
  if (!aMonto) quitarError('propina');
  renderVistaPrevia();

  const limpiar = await desvanecer(aMonto ? el.chipsPorcentaje : el.propinaMontoBloque);
  if (version !== versionPropina) return limpiar();

  transicionar(el.propinaPanel, [el.chipOtroMonto, el.propinaResumen], () => {
    renderPropina();
    limpiar();
  });
  aparecer(aMonto ? el.propinaMontoBloque : el.chipsPorcentaje, { retraso: 40 });
  if (aMonto) enfocarTexto(el.propinaMonto);
}

function abrirPropina() {
  ++versionPropina;
  terminarAnimaciones(el.propinaBloque);
  borrador.propina = ultimoPorcentaje = PROPINA_PREDETERMINADA;
  transicionar(el.propinaBloque, [], renderPropina);
  aparecer(el.propinaPanel);
  renderVistaPrevia();
}

async function quitarPropina() {
  const version = ++versionPropina;
  terminarAnimaciones(el.propinaBloque);
  borrador.propina = null;
  quitarError('propina');
  renderVistaPrevia();

  const limpiar = await desvanecer(el.propinaPanel);
  if (version !== versionPropina) return limpiar();

  transicionar(el.propinaBloque, [], () => {
    el.propinaMonto.value = '';
    renderPropina();
    limpiar();
  });
  aparecer(el.propinaToggle);
  el.propinaToggle.focus({ preventScroll: true });
}

function renderPropina() {
  const activa = borrador.propina !== null;
  const conMonto = borrador.propina === 'monto';
  el.propinaToggle.classList.toggle('hidden', activa);
  el.propinaPanel.classList.toggle('hidden', !activa);
  if (!activa) return;

  el.chipsPorcentaje.forEach((boton, i) => {
    boton.classList.toggle('hidden', conMonto);
    boton.setAttribute('aria-checked', String(borrador.propina === PROPINAS_SUGERIDAS[i]));
  });
  el.chipOtroMonto.setAttribute('aria-checked', String(conMonto));
  el.chipOtroMonto.title = conMonto ? 'Volver a los porcentajes' : '';
  el.propinaMontoBloque.classList.toggle('hidden', !conMonto);

  const gasto = gastoDesdeBorrador();
  const propina = propinaDe(gasto);
  el.propinaResumen.textContent = gasto.expense_amount && propina
    ? `${formatearPesos(propina)} de propina · total ${formatearPesos(totalDe(gasto))}`
    : '';
}

// "$6.000 por persona" + una línea por quien paga por varias personas.
function renderVistaPrevia() {
  const estabaVisible = !el.vistaPrevia.classList.contains('hidden');
  const gasto = gastoDesdeBorrador();
  const mostrar = Boolean(gasto.expense_amount && gasto.participants.length);
  if (mostrar !== estabaVisible) {
    transicionar(el.form, [], () => llenarVistaPrevia(gasto, mostrar));
    if (mostrar) aparecer(el.vistaPrevia);
  } else if (mostrar) {
    llenarVistaPrevia(gasto, true);
  }
}

function llenarVistaPrevia(gasto, mostrar) {
  if (!mostrar) {
    el.vistaPrevia.classList.add('hidden');
    return;
  }

  const partes = dividirGasto(gasto, participantsList);
  const totalCupos = partes.reduce((suma, p) => suma + p.cupos, 0);
  const porPersona = totalDe(gasto) / totalCupos;
  const exacto = Number.isInteger(porPersona);
  const conVarios = partes.filter((p) => p.cupos > 1);

  el.vistaPrevia.replaceChildren(
    h('strong', { class: 'font-semibold text-primary-dark' }, `${exacto ? '' : '~'}${formatearPesos(porPersona)}`),
    ' por persona',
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
    { class: `cc-gasto ${enEdicion ? 'cc-gasto-editando' : ''}`, dataset: { indice: String(gastosList.indexOf(gasto)), clave: claveDe(gasto) } },
    h(
      'button',
      {
        type: 'button',
        class: 'cc-gasto-cabecera',
        'aria-expanded': String(abierto),
        'aria-controls': idDetalle,
        onClick: () => alternarTarjeta(gasto)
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
          propinaEsMonto(gasto)
            ? `${formatearPesos(gasto.expense_amount)} + propina de ${formatearPesos(propinaDe(gasto))}`
            : `${formatearPesos(gasto.expense_amount)} + propina ${gasto.tip_percentage}% (${formatearPesos(propinaDe(gasto))})`)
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

// Abre o cierra el detalle de una tarjeta (se estira suave y la flecha gira).
function alternarTarjeta(gasto) {
  const abrir = !abiertos.has(gasto);
  if (abrir) abiertos.add(gasto);
  else abiertos.delete(gasto);
  conAnimacion(renderLista);

  const tarjeta = el.lista.querySelector(`[data-clave="${claveDe(gasto)}"]`);
  girarFlecha(tarjeta, abrir);
  tarjeta?.querySelector('.cc-gasto-cabecera')?.focus({ preventScroll: true });
}

async function eliminar(gasto) {
  const indice = gastosList.indexOf(gasto);
  if (indice === -1) return;

  // El aviso con "Deshacer" sale al instante; la tarjeta se encoge y las de
  // abajo suben. Se puede deshacer incluso mientras se está encogiendo.
  let deshecho = false;
  mostrarAviso(`Gasto eliminado: ${gasto.expense_name}`, {
    accion: {
      texto: 'Deshacer',
      alHacer: () => {
        deshecho = true;
        if (gastosList.includes(gasto)) return; // aún no se quitaba: se recupera abajo
        conAnimacion(() => {
          gastosList.splice(Math.min(indice, gastosList.length), 0, gasto);
          renderLista();
        });
        resaltarTarjeta(gasto);
      }
    }
  });

  const limpiar = await colapsar(el.lista.querySelector(`[data-clave="${claveDe(gasto)}"]`));
  if (deshecho) {
    conAnimacion(limpiar); // la tarjeta vuelve a crecer desde donde iba
    resaltarTarjeta(gasto);
    return;
  }
  if (!gastosList.includes(gasto)) return limpiar();
  conAnimacion(() => {
    gastosList.splice(gastosList.indexOf(gasto), 1);
    if (editando === gasto) reiniciarFormulario();
    else renderLista();
  });
  limpiar();
}

function resaltarTarjeta(gasto, { desplazar = false } = {}) {
  const indice = gastosList.indexOf(gasto);
  const tarjeta = el.lista.querySelector(`[data-indice="${indice}"]`);
  if (!tarjeta) return;
  tarjeta.classList.add('cc-gasto-resaltado');
  window.setTimeout(() => tarjeta.classList.remove('cc-gasto-resaltado'), 1600);
  if (desplazar) desplazarHasta(tarjeta, 80);
}
