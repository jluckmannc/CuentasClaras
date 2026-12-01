// wizard.js
// Navegación entre pasos: secciones visibles, indicador de pasos, URL (#pasoN)
// e historial del navegador (Atrás/Adelante).
import { participantsList, gastosList, wizardDemoActive } from './stateManager.js';
import { preferirMenosMovimiento } from './ui.js';
import { entrarPaso, cancelarModalAbierto } from './animaciones.js';

const TOTAL_PASOS = 4;
const SECCIONES = {
  1: 'step-participants',
  2: 'step-gastos',
  3: 'step-reparto',
  4: 'step-resultados'
};

let pasoActual = 1;
let alMostrar = {};
let puedeIrAlResultado = () => true;
let navegando = false;

// alMostrar: { 1: fn, 2: fn, ... } se ejecuta cada vez que se entra a un paso.
export function initWizard({ alMostrarPaso, validarResultado }) {
  alMostrar = alMostrarPaso;
  puedeIrAlResultado = validarResultado || puedeIrAlResultado;

  window.addEventListener('popstate', alCambiarHistorial);

  // Los pasos ya completados del indicador llevan de vuelta a ese paso.
  document.querySelectorAll('#wizard-progress [data-paso]').forEach((boton) => {
    boton.addEventListener('click', () => {
      const destino = Number(boton.dataset.paso);
      if (destino < pasoActual) irAPaso(destino);
    });
  });

  mostrarPaso(pasoPermitido(pasoDesdeHash()));
}

export function getPasoActual() {
  return pasoActual;
}

// Como irAPaso, pero sin entrar a un paso que no tiene los datos que necesita.
export function irAPasoPermitido(destino) {
  irAPaso(pasoPermitido(destino));
}

export function irAPaso(destino) {
  if (navegando || destino === pasoActual) return;
  navegando = true;

  const avanzar = destino > pasoActual;
  const conectores = [];
  for (let paso = Math.min(pasoActual, destino); paso < Math.max(pasoActual, destino); paso += 1) {
    conectores.push(document.getElementById(`conector-${paso}-${paso + 1}`));
  }
  if (!avanzar) conectores.reverse();

  subirAlInicio(() => {
    animarConectores(conectores, avanzar ? '100%' : '0%', () => {
      navegando = false;
      mostrarPaso(destino, { animar: true });
    });
  });
}

// --- Mostrar un paso ------------------------------------------------------------
function mostrarPaso(paso, { guardarEnHistorial = true, animar = false } = {}) {
  cancelarModalAbierto(); // ningún diálogo queda abierto sobre otro paso
  const direccion = paso >= pasoActual ? 1 : -1;
  pasoActual = paso;

  Object.entries(SECCIONES).forEach(([numero, id]) => {
    document.getElementById(id)?.classList.toggle('hidden', Number(numero) !== paso);
  });

  // En móvil, desde el paso 2 el encabezado (logo + pasos) se compacta.
  document.body.classList.toggle('wizard-compact-header', paso >= 2);

  sincronizarIndicador(paso);
  if (guardarEnHistorial) sincronizarUrl(paso);
  alMostrar[paso]?.();
  if (animar) entrarPaso(document.getElementById(SECCIONES[paso]), direccion);
}

// --- Indicador de pasos -----------------------------------------------------------
const CIRCULO_BASE = 'w-6 h-6 rounded-full flex items-center justify-center text-sm transition-all duration-300';
const CIRCULO = {
  completado: `${CIRCULO_BASE} bg-primary-dark text-white group-hover:ring-4 group-hover:ring-primary/15 group-active:scale-90`,
  actual: `${CIRCULO_BASE} bg-primary-dark text-white ring-4 ring-primary/15`,
  pendiente: `${CIRCULO_BASE} bg-neutral-light text-primary-dark`
};
const ETIQUETA_BASE = 'mt-1 text-[11px] max-[359px]:text-[10px] sm:text-xs font-body whitespace-nowrap transition-colors duration-300';
const ETIQUETA = {
  completado: `${ETIQUETA_BASE} text-primary-dark underline-offset-2 group-hover:underline`,
  actual: `${ETIQUETA_BASE} text-primary-dark font-semibold`,
  pendiente: `${ETIQUETA_BASE} text-neutral-mid`
};
const CHECK_SVG =
  '<svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 10.5l3.2 3.2L15 7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function sincronizarIndicador(actual) {
  for (let paso = 1; paso <= TOTAL_PASOS; paso += 1) {
    const circulo = document.getElementById(`wizard-${paso}`);
    const boton = circulo?.closest('[data-paso]');
    const etiqueta = boton?.querySelector('[data-etiqueta]');
    if (!circulo || !boton || !etiqueta) continue;

    const estado = paso < actual ? 'completado' : paso === actual ? 'actual' : 'pendiente';
    circulo.className = CIRCULO[estado];
    if (estado === 'completado') circulo.innerHTML = CHECK_SVG;
    else circulo.textContent = String(paso);
    etiqueta.className = ETIQUETA[estado];

    boton.disabled = estado !== 'completado';
    boton.title = estado === 'completado' ? `Volver a ${etiqueta.textContent}` : '';
    if (estado === 'actual') boton.setAttribute('aria-current', 'step');
    else boton.removeAttribute('aria-current');
  }

  for (let paso = 1; paso < TOTAL_PASOS; paso += 1) {
    const conector = document.getElementById(`conector-${paso}-${paso + 1}`);
    if (conector) conector.style.width = paso < actual ? '100%' : '0%';
  }
}

function animarConectores(conectores, ancho, alTerminar) {
  const pendientes = conectores.filter(Boolean);
  if (!pendientes.length || preferirMenosMovimiento()) {
    alTerminar();
    return;
  }

  const [conector, ...resto] = pendientes;
  if (conector.style.width === ancho) {
    animarConectores(resto, ancho, alTerminar);
    return;
  }

  let terminado = false;
  const siguiente = () => {
    if (terminado) return;
    terminado = true;
    conector.removeEventListener('transitionend', alTransicionar);
    animarConectores(resto, ancho, alTerminar);
  };
  const alTransicionar = (evento) => {
    if (evento.propertyName === 'width') siguiente();
  };

  conector.addEventListener('transitionend', alTransicionar);
  conector.style.width = ancho;
  window.setTimeout(siguiente, 650);
}

function subirAlInicio(alTerminar) {
  if (window.scrollY < 4 || preferirMenosMovimiento()) {
    window.scrollTo(0, 0);
    alTerminar();
    return;
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
  let listo = false;
  const terminar = () => {
    if (listo) return;
    listo = true;
    window.removeEventListener('scroll', revisar);
    alTerminar();
  };
  const revisar = () => {
    if (window.scrollY < 4) terminar();
  };
  window.addEventListener('scroll', revisar, { passive: true });
  window.setTimeout(terminar, 700);
}

// --- URL e historial ------------------------------------------------------------------
// El estado { ccWizard, paso, demo } sobrevive a una recarga: stateManager.js lo usa
// para no cargar datos de prueba cuando se recarga una sesión real.
function sincronizarUrl(paso) {
  const hash = `#paso${paso}`;
  const estado = window.history.state;
  if (estado?.ccWizard && estado.paso === paso && window.location.hash === hash) return;

  const nuevo = { ...(estado || {}), ccWizard: true, paso, demo: wizardDemoActive };
  const url = `${window.location.pathname}${window.location.search}${hash}`;
  if (estado?.ccWizard) window.history.pushState(nuevo, '', url);
  else window.history.replaceState(nuevo, '', url);
}

function pasoDesdeHash() {
  const coincidencia = /^#paso([1-4])$/.exec(window.location.hash || '');
  return coincidencia ? Number(coincidencia[1]) : 1;
}

// No deja entrar a un paso sin los datos que necesita.
function pasoPermitido(solicitado) {
  const paso = Math.min(Math.max(Number(solicitado) || 1, 1), TOTAL_PASOS);
  if (paso >= 2 && participantsList.length < 2) return 1;
  if (paso >= 3 && gastosList.length === 0) return 2;
  if (paso >= 4 && !puedeIrAlResultado()) return 3;
  return paso;
}

function alCambiarHistorial(evento) {
  const estado = evento.state;
  if (!estado?.ccWizard) return;

  // Con un diálogo abierto, Atrás (o Adelante) solo lo cierra, como en una app:
  // se cancela y se vuelve a la entrada del paso actual, sin cambiar de paso.
  if (cancelarModalAbierto()) {
    window.history.pushState(
      { ...estado, ccWizard: true, paso: pasoActual, demo: wizardDemoActive },
      '',
      `${window.location.pathname}${window.location.search}#paso${pasoActual}`
    );
    return;
  }

  const destino = pasoPermitido(estado.paso);
  if (destino !== estado.paso) {
    window.history.replaceState(
      { ...estado, paso: destino },
      '',
      `${window.location.pathname}${window.location.search}#paso${destino}`
    );
  }

  if (destino === pasoActual) return;
  navegando = false;
  mostrarPaso(destino, { guardarEnHistorial: false, animar: true });
  window.scrollTo(0, 0);
}
