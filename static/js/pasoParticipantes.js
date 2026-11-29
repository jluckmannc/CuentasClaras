// pasoParticipantes.js
// Paso 1: quiénes participaron y, opcionalmente, por cuántas personas paga cada uno.
import { participantsList, gastosList, topesReparto } from './stateManager.js';
import { normalizarNombre, claveNombre, plural } from './format.js';
import { h, icono, marcarCampo, mostrarMensaje, confirmar, mostrarAviso } from './ui.js';
import { cuposDe } from './calculos.js';

const MIN_PARTICIPANTES = 2;
const MAX_CUPOS = 15;
const MENSAJE_MINIMO = 'Debes agregar al menos 2 participantes para continuar.';

let el = {};
let cuposAbierto = false;

export function initPasoParticipantes({ alContinuar }) {
  el = {
    input: document.getElementById('p-input'),
    agregar: document.getElementById('p-agregar'),
    mensaje: document.getElementById('p-mensaje'),
    lista: document.getElementById('p-lista'),
    cuposBloque: document.getElementById('p-cupos'),
    cuposToggle: document.getElementById('p-cupos-toggle'),
    cuposPanel: document.getElementById('p-cupos-panel'),
    cuposLista: document.getElementById('p-cupos-lista'),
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

  el.cuposToggle.addEventListener('click', () => {
    cuposAbierto = !cuposAbierto;
    renderCupos();
  });

  el.continuar.addEventListener('click', () => {
    if (participantsList.length < MIN_PARTICIPANTES) {
      mostrarError(MENSAJE_MINIMO);
      el.input.focus();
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
    el.input.focus();
    return;
  }

  const existente = participantsList.find((p) => claveNombre(p.nombre) === claveNombre(nombre));
  if (existente) {
    mostrarError(`${existente.nombre} ya está en la lista. Si es otra persona, agrega una inicial o apellido.`);
    el.input.focus();
    el.input.select();
    return;
  }

  participantsList.push({ id: Date.now(), nombre, cupos: 1 });
  el.input.value = '';
  el.input.focus();
  limpiarError();
  render();
}

async function quitarParticipante(nombre) {
  const pagados = gastosList.filter((g) => g.payer === nombre);
  const participa = gastosList.filter((g) => g.payer !== nombre && g.participants.includes(nombre));

  if (pagados.length || participa.length) {
    const partes = [];
    if (pagados.length) partes.push(`se borrará${pagados.length === 1 ? ' el gasto que pagó' : `n los ${pagados.length} gastos que pagó`}`);
    if (participa.length) partes.push(`dejará de contar en ${plural(participa.length, 'gasto')}`);

    const ok = await confirmar({
      titulo: `¿Quitar a ${nombre}?`,
      mensaje: `${nombre} ya aparece en los gastos. Si lo quitas, ${partes.join(' y ')}.`,
      textoConfirmar: 'Quitar',
      peligro: true
    });
    if (!ok) return;
  }

  const indice = participantsList.findIndex((p) => p.nombre === nombre);
  if (indice === -1) return;
  participantsList.splice(indice, 1);

  for (let i = gastosList.length - 1; i >= 0; i -= 1) {
    const gasto = gastosList[i];
    gasto.participants = gasto.participants.filter((p) => p !== nombre);
    if (gasto.payer === nombre || gasto.participants.length === 0) {
      gastosList.splice(i, 1);
    }
  }
  delete topesReparto[nombre];

  render();
  if (pagados.length || participa.length) {
    mostrarAviso(`${nombre} fue quitado del grupo`);
  }
  el.input.focus();
}

function cambiarCupos(nombre, diferencia) {
  const participante = participantsList.find((p) => p.nombre === nombre);
  if (!participante) return;
  participante.cupos = Math.min(MAX_CUPOS, Math.max(1, cuposDe(participante) + diferencia));
  render();
}

// --- Render -------------------------------------------------------------------
function render() {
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
      return h(
        'li',
        { class: 'cc-persona' },
        h('span', { class: 'truncate' }, p.nombre),
        cupos > 1
          ? h('span', { class: 'cc-persona-cupos', title: `Paga por ${cupos} personas` }, icono('personas', 'h-3.5 w-3.5'), String(cupos))
          : null,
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
  const hayPersonas = participantsList.length > 0;
  const alguienConCupos = participantsList.some((p) => cuposDe(p) > 1);
  const abierto = hayPersonas && (cuposAbierto || alguienConCupos);

  el.cuposBloque.classList.toggle('hidden', !hayPersonas);
  el.cuposToggle.setAttribute('aria-expanded', String(abierto));
  el.cuposToggle.querySelector('[data-signo]').textContent = abierto ? '−' : '+';
  el.cuposPanel.classList.toggle('hidden', !abierto);

  if (!abierto) return;

  el.cuposLista.replaceChildren(
    ...participantsList.map((p) => {
      const cupos = cuposDe(p);
      return h(
        'li',
        { class: 'flex items-center justify-between gap-3 py-2' },
        h('span', { class: 'min-w-0 truncate text-sm text-primary-dark' }, p.nombre),
        h(
          'div',
          { class: 'flex shrink-0 items-center gap-2' },
          h('button', {
            type: 'button',
            class: 'cc-stepper',
            'aria-label': `Restar una persona a ${p.nombre}`,
            disabled: cupos <= 1,
            onClick: () => cambiarCupos(p.nombre, -1)
          }, '−'),
          h('span', { class: 'w-[5.5rem] text-center text-sm text-primary-dark', 'aria-live': 'polite' },
            h('strong', { class: 'font-semibold' }, String(cupos)), cupos === 1 ? ' persona' : ' personas'),
          h('button', {
            type: 'button',
            class: 'cc-stepper',
            'aria-label': `Sumar una persona a ${p.nombre}`,
            disabled: cupos >= MAX_CUPOS,
            onClick: () => cambiarCupos(p.nombre, 1)
          }, '+')
        )
      );
    })
  );
}

function mostrarError(texto) {
  mostrarMensaje(el.mensaje, texto);
  marcarCampo(el.input, texto !== MENSAJE_MINIMO);
}

function limpiarError() {
  mostrarMensaje(el.mensaje, '');
  marcarCampo(el.input, false);
}
