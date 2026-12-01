// wizard.js
// Navegación entre pasos: secciones visibles, indicador de pasos, URL (#pasoN)
// e historial del navegador (Atrás/Adelante).
import { participantsList, gastosList, wizardDemoActive } from "./stateManager.3693f56b589b.js";
import { preferirMenosMovimiento } from "./ui.c4c69c8d18ea.js";
import { entrarPaso, cancelarModalAbierto } from "./animaciones.51980973b5ef.js";

const TOTAL_PASOS = 4;
const SECCIONES = {
  1: 'step-participants',
  2: 'step-gastos',
  3: 'step-reparto',
  4: 'step-resultados'
};

let pasoActual = 1;
let pasoMaximo = 1; // el paso más avanzado al que se llegó
let alMostrar = {};
let antesDeAvanzar = {};
let puedeIrAlResultado = () => true;
let navegando = false;

// alMostrar: { 1: fn, 2: fn, ... } se ejecuta cada vez que se entra a un paso.
// antesDeAvanzar: { 1: fn, ... } los avisos de Continuar de cada paso (devuelven
// si se puede avanzar); también se usan al avanzar con la barra de pasos.
export function initWizard({ alMostrarPaso, validarResultado, antesDeAvanzar: revisiones = {} }) {
  alMostrar = alMostrarPaso;
  antesDeAvanzar = revisiones;
  puedeIrAlResultado = validarResultado || puedeIrAlResultado;

  window.addEventListener('popstate', alCambiarHistorial);

  // La barra de pasos lleva a los pasos anteriores y, hacia adelante, a los ya
  // visitados (si los datos siguen sirviendo), pasando por los avisos de Continuar.
  document.querySelectorAll('#wizard-progress [data-paso]').forEach((boton) => {
    boton.addEventListener('click', async () => {
      const destino = Number(boton.dataset.paso);
      if (navegando || destino === pasoActual) return;
      if (destino < pasoActual) {
        irAPaso(destino);
        return;
      }
      if (!(await (antesDeAvanzar[pasoActual]?.() ?? true))) return;
      const permitido = pasoPermitido(destino);
      if (permitido > pasoActual) irAPaso(permitido);
    });
  });

  // Si cambian los datos (por ejemplo, se borra el último gasto), la barra se
  // actualiza: un paso adelante solo se ofrece si se puede llegar a él.
  let temporizador = null;
  const revisarBarra = () => {
    window.clearTimeout(temporizador);
    temporizador = window.setTimeout(() => {
      if (!navegando) sincronizarIndicador(pasoActual, { conectores: false });
    }, 200);
  };
  ['click', 'input', 'change'].forEach((evento) => document.addEventListener(evento, revisarBarra, { passive: true }));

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
  pasoMaximo = Math.max(pasoMaximo, paso);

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
// Un paso adelante ya visitado: con número (no está "hecho"), pero se puede tocar.
CIRCULO.disponible = `${CIRCULO_BASE} bg-white text-primary-dark ring-2 ring-primary-dark group-hover:ring-4 group-hover:ring-primary/30 group-active:scale-90`;
ETIQUETA.disponible = `${ETIQUETA_BASE} text-primary-dark underline-offset-2 group-hover:underline`;
const CHECK_SVG =
  '<svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 10.5l3.2 3.2L15 7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function estadoDelPaso(paso, actual) {
  if (paso < actual) return 'completado';
  if (paso === actual) return 'actual';
  return paso <= pasoMaximo && pasoPermitido(paso) === paso ? 'disponible' : 'pendiente';
}

function sincronizarIndicador(actual, { conectores = true } = {}) {
  for (let paso = 1; paso <= TOTAL_PASOS; paso += 1) {
    const circulo = document.getElementById(`wizard-${paso}`);
    const boton = circulo?.closest('[data-paso]');
    const etiqueta = boton?.querySelector('[data-etiqueta]');
    if (!circulo || !boton || !etiqueta) continue;

    const estado = estadoDelPaso(paso, actual);
    if (circulo.className !== CIRCULO[estado]) circulo.className = CIRCULO[estado];
    if (estado === 'completado') {
      if (!circulo.querySelector('svg')) circulo.innerHTML = CHECK_SVG;
    } else if (circulo.textContent !== String(paso)) circulo.textContent = String(paso);
    etiqueta.className = ETIQUETA[estado];

    boton.disabled = estado !== 'completado' && estado !== 'disponible';
    boton.title = estado === 'completado' ? `Volver a ${etiqueta.textContent}` : estado === 'disponible' ? `Ir a ${etiqueta.textContent}` : '';
    if (estado === 'actual') boton.setAttribute('aria-current', 'step');
    else boton.removeAttribute('aria-current');
  }

  if (!conectores) return;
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

  // Adelante pasa por los mismos avisos que Continuar (gasto sin agregar, máximo
  // sin guardar…). Si se elige quedarse, se vuelve a la entrada del paso actual.
  const desde = pasoActual;
  const revisar = estado.paso > desde ? antesDeAvanzar[desde] : null;
  Promise.resolve(revisar ? revisar() : true).then((ok) => {
    if (pasoActual !== desde) return;
    if (ok) irDesdeHistorial(estado);
    else if (window.history.state?.paso === estado.paso) window.history.back();
  });
}

function irDesdeHistorial(estado) {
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
