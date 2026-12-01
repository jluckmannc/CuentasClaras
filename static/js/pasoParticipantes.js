// pasoParticipantes.js
// Paso 1: quiénes participaron y, opcionalmente, por cuántas personas paga cada uno.
import { participantsList, gastosList, topesReparto, cubrenReparto, formaCubrir, pagosHechos, wizardDemoActive, cargarDatos } from './stateManager.js';
import { normalizarNombre, claveNombre, plural, formatearPesos, unirLista } from './format.js';
import { leerGuardado, borrarGuardado } from './guardado.js';
import { h, icono, marcarCampo, mostrarMensaje, confirmar, mostrarAviso, enfocarCampo } from './ui.js';
import { cuposDe } from './calculos.js';
import { transicionar, transicionarLista, aparecer, desvanecer } from './animaciones.js';

const MIN_PARTICIPANTES = 2;
const MAX_CUPOS = 15;
const MENSAJE_MINIMO = 'Debes agregar al menos 2 participantes para continuar.';

let el = {};
// Persona cuyo "paga por N personas" se está ajustando (o '' si ninguna).
let personaCupos = '';

export function initPasoParticipantes({ alContinuar, alRetomar }) {
  el = {
    retomar: document.getElementById('p-retomar'),
    retomarDetalle: document.getElementById('p-retomar-detalle'),
    retomarVer: document.getElementById('p-retomar-ver'),
    retomarDescartar: document.getElementById('p-retomar-descartar'),
    input: document.getElementById('p-input'),
    agregar: document.getElementById('p-agregar'),
    mensaje: document.getElementById('p-mensaje'),
    lista: document.getElementById('p-lista'),
    cuposBloque: document.getElementById('p-cupos'),
    cuposEditor: document.getElementById('p-cupos-editor'),
    cuposNombre: document.getElementById('p-cupos-nombre'),
    cuposValor: document.getElementById('p-cupos-valor'),
    cuposMenos: document.getElementById('p-cupos-menos'),
    cuposMas: document.getElementById('p-cupos-mas'),
    cuposListo: document.getElementById('p-cupos-listo'),
    continuar: document.getElementById('p-continuar')
  };

  el.agregar.addEventListener('click', agregarDesdeCampo);
  el.input.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      agregarDesdeCampo();
    }
  });
  el.input.addEventListener('input', limpiarError);

  el.cuposMenos.addEventListener('click', () => cambiarCupos(-1));
  el.cuposMas.addEventListener('click', () => cambiarCupos(1));
  el.cuposListo.addEventListener('click', cerrarCupos);
  el.cuposEditor.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape') cerrarCupos();
  });

  el.retomarDescartar.append(icono('cerrar', 'h-3.5 w-3.5'));
  el.retomarVer.addEventListener('click', () => {
    const guardado = leerGuardado();
    if (!guardado) return;
    cargarDatos(guardado.datos);
    render();
    alRetomar(guardado.paso || 1);
  });
  el.retomarDescartar.addEventListener('click', async () => {
    const ok = await confirmar({
      titulo: '¿Descartar lo guardado?',
      mensaje: 'Se borrarán las personas, los gastos y las transferencias marcadas que quedaron guardadas en este dispositivo.',
      textoConfirmar: 'Descartar',
      peligro: true
    });
    if (!ok) return;
    borrarGuardado();
    const limpiar = await desvanecer([el.retomar]);
    el.retomar.classList.add('hidden');
    limpiar();
  });

  el.continuar.addEventListener('click', () => {
    if (participantsList.length < MIN_PARTICIPANTES) {
      mostrarError(MENSAJE_MINIMO);
      enfocarCampo(el.input);
      return;
    }
    alContinuar();
  });

  render();
}

export function mostrarPasoParticipantes() {
  render();
}

// --- Acciones ---------------------------------------------------------------
function agregarDesdeCampo() {
  const nombre = normalizarNombre(el.input.value);

  if (!nombre) {
    el.input.value = '';
    mostrarError('Escribe un nombre para agregarlo.');
    enfocarCampo(el.input);
    return;
  }

  const existente = participantsList.find((p) => claveNombre(p.nombre) === claveNombre(nombre));
  if (existente) {
    mostrarError(`${existente.nombre} ya está en la lista. Si es otra persona, agrega una inicial o apellido.`);
    enfocarCampo(el.input, { seleccionar: true });
    return;
  }

  participantsList.push({ id: Date.now(), nombre, cupos: 1 });
  el.input.value = '';
  enfocarCampo(el.input);
  limpiarError();
  renderAnimado();
}

async function quitarParticipante(nombre) {
  const pagados = gastosList.filter((g) => g.payer === nombre);
  const participa = gastosList.filter((g) => g.payer !== nombre && g.participants.includes(nombre));
  const transferencias = pagosHechos.filter((p) => p.deudor === nombre || p.acreedor === nombre);
  const avisar = pagados.length || participa.length || transferencias.length;

  if (avisar) {
    const partes = [];
    if (pagados.length) partes.push(`se borrará${pagados.length === 1 ? ' el gasto que pagó' : `n los ${pagados.length} gastos que pagó`}`);
    if (participa.length) partes.push(`dejará de contar en ${plural(participa.length, 'gasto')}`);
    if (transferencias.length) {
      partes.push(transferencias.length === 1
        ? 'se borrará una transferencia ya hecha'
        : `se borrarán ${transferencias.length} transferencias ya hechas`);
    }
    const dondeAparece = pagados.length || participa.length ? 'ya aparece en los gastos' : 'ya tiene transferencias hechas';

    const ok = await confirmar({
      titulo: `¿Quitar a ${nombre}?`,
      mensaje: `${nombre} ${dondeAparece}. Si lo quitas, ${unirLista(partes)}.`,
      textoConfirmar: 'Quitar',
      peligro: true
    });
    if (!ok) return;
  }

  // La ficha se desvanece y las demás se deslizan a su lugar.
  const limpiar = await desvanecer(el.lista.querySelector(`[data-clave="${CSS.escape(nombre)}"]`));
  const indice = participantsList.findIndex((p) => p.nombre === nombre);
  if (indice === -1) return limpiar();
  participantsList.splice(indice, 1);

  for (let i = gastosList.length - 1; i >= 0; i -= 1) {
    const gasto = gastosList[i];
    gasto.participants = gasto.participants.filter((p) => p !== nombre);
    if (gasto.payer === nombre || gasto.participants.length === 0) {
      gastosList.splice(i, 1);
    }
  }
  delete topesReparto[nombre];
  delete cubrenReparto[nombre];
  delete formaCubrir[nombre];
  for (let i = pagosHechos.length - 1; i >= 0; i -= 1) {
    if (pagosHechos[i].deudor === nombre || pagosHechos[i].acreedor === nombre) pagosHechos.splice(i, 1);
  }
  Object.keys(cubrenReparto).forEach((otro) => {
    cubrenReparto[otro] = cubrenReparto[otro].filter((quien) => quien !== nombre);
    if (!cubrenReparto[otro].length) delete cubrenReparto[otro];
  });
  if (personaCupos === nombre) personaCupos = '';

  renderAnimado();
  limpiar();
  if (avisar) {
    mostrarAviso(`${nombre} fue quitado del grupo`);
  }
  enfocarCampo(el.input);
}

// Tocar un nombre abre (o cierra) el ajuste "paga por N personas" de esa persona.
function alternarCupos(nombre) {
  personaCupos = personaCupos === nombre ? '' : nombre;
  renderAnimado();
  if (personaCupos) el.cuposMas.focus({ preventScroll: true });
}

function cerrarCupos() {
  const nombre = personaCupos;
  personaCupos = '';
  renderAnimado();
  el.lista.querySelector(`[data-nombre="${CSS.escape(nombre)}"]`)?.focus({ preventScroll: true });
}

function cambiarCupos(diferencia) {
  const participante = participantsList.find((p) => p.nombre === personaCupos);
  if (!participante) return;
  participante.cupos = Math.min(MAX_CUPOS, Math.max(1, cuposDe(participante) + diferencia));
  renderAnimado();
}

// --- Render -------------------------------------------------------------------
// Igual que render(), pero animado: las fichas se deslizan a su nuevo lugar,
// las nuevas aparecen y el bloque "paga por más personas" ajusta su alto suave.
function renderAnimado() {
  const bloqueVisible = !el.cuposBloque.classList.contains('hidden');
  const editorVisible = !el.cuposEditor.classList.contains('hidden');
  transicionarLista(el.lista, () => transicionar(el.cuposBloque, [], render), { modo: 'posicion' });
  if (!bloqueVisible && !el.cuposBloque.classList.contains('hidden')) aparecer(el.cuposBloque);
  else if (!editorVisible && !el.cuposEditor.classList.contains('hidden')) aparecer(el.cuposEditor);
}

// "hoy", "ayer" o "28 nov".
function cuando(marca) {
  const fecha = new Date(marca);
  const dia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((dia(new Date()) - dia(fecha)) / 86400000);
  if (dias === 0) return 'hoy';
  if (dias === 1) return 'ayer';
  return fecha.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
}

// Aviso "Tu última cuenta" (con botón Continuar): solo con el paso 1 vacío y fuera de las pruebas.
function actualizarRetomar() {
  const guardado = !wizardDemoActive && participantsList.length === 0 ? leerGuardado() : null;
  el.retomar.classList.toggle('hidden', !guardado);
  if (!guardado) return;
  const { participantes, gastos } = guardado.datos;
  const partes = [plural(participantes.length, 'persona')];
  if (gastos.length) partes.push(plural(gastos.length, 'gasto'), formatearPesos(guardado.total));
  partes.push(cuando(guardado.actualizado));
  // Espacios que no se cortan: "28 nov" no queda partido en dos líneas.
  el.retomarDetalle.textContent = partes.map((texto) => texto.replace(/ /g, ' ')).join(' · ');
}

function render() {
  actualizarRetomar();
  if (personaCupos && !participantsList.some((p) => p.nombre === personaCupos)) personaCupos = '';
  renderChips();
  renderCupos();
  if (participantsList.length >= MIN_PARTICIPANTES && el.mensaje.textContent === MENSAJE_MINIMO) {
    limpiarError();
  }
}

function renderChips() {
  el.lista.replaceChildren(
    ...participantsList.map((p) => {
      const cupos = cuposDe(p);
      const activa = personaCupos === p.nombre;
      return h(
        'li',
        { class: `cc-persona ${activa ? 'cc-persona-activa' : ''}`, dataset: { clave: p.nombre } },
        h(
          'button',
          {
            type: 'button',
            class: 'cc-persona-nombre',
            'aria-pressed': String(activa),
            'aria-label': `${p.nombre} (paga por ${plural(cupos, 'persona')})`,
            'aria-controls': 'p-cupos-editor',
            dataset: { nombre: p.nombre },
            onClick: () => alternarCupos(p.nombre)
          },
          h('span', { class: 'truncate' }, p.nombre),
          cupos > 1
            ? h('span', { class: 'cc-persona-cupos', 'aria-hidden': 'true' }, icono('personas', 'h-3.5 w-3.5'), String(cupos))
            : null
        ),
        h(
          'button',
          {
            type: 'button',
            class: 'cc-persona-quitar',
            'aria-label': `Quitar a ${p.nombre}`,
            onClick: () => quitarParticipante(p.nombre)
          },
          icono('cerrar', 'h-3.5 w-3.5')
        )
      );
    })
  );
}

function renderCupos() {
  el.cuposBloque.classList.toggle('hidden', participantsList.length === 0);

  const participante = participantsList.find((p) => p.nombre === personaCupos);
  el.cuposEditor.classList.toggle('hidden', !participante);
  if (!participante) return;

  const cupos = cuposDe(participante);
  el.cuposNombre.textContent = participante.nombre;
  el.cuposValor.replaceChildren(h('strong', { class: 'font-semibold' }, String(cupos)), cupos === 1 ? ' persona' : ' personas');
  el.cuposMenos.disabled = cupos <= 1;
  el.cuposMas.disabled = cupos >= MAX_CUPOS;
  el.cuposMenos.setAttribute('aria-label', `Restar una persona a ${participante.nombre}`);
  el.cuposMas.setAttribute('aria-label', `Sumar una persona a ${participante.nombre}`);
  // Si el botón con foco quedó deshabilitado (llegó al límite), el foco pasa al otro.
  if (document.activeElement === el.cuposMenos && el.cuposMenos.disabled) el.cuposMas.focus();
  if (document.activeElement === el.cuposMas && el.cuposMas.disabled) el.cuposMenos.focus();
}

function mostrarError(texto) {
  mostrarMensaje(el.mensaje, texto);
  marcarCampo(el.input, texto !== MENSAJE_MINIMO);
}

function limpiarError() {
  mostrarMensaje(el.mensaje, '');
  marcarCampo(el.input, false);
}
