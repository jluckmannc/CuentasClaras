// main.js
// Punto de entrada del wizard /organizar-gastos/.
import { initWizard, irAPaso } from './wizard.js';
import { initPasoParticipantes, mostrarPasoParticipantes } from './pasoParticipantes.js';
import { initPasoGastos, mostrarPasoGastos } from './pasoGastos.js';
import { initPasoReparto, mostrarPasoReparto, repartoEsValido } from './pasoReparto.js';
import { initCalculadora } from './calculadora.js';
import { enviarDatosAGestionar, renderResultados, copiarResultadosTexto } from './resultRenderer.js';

function mostrarResultado() {
  const contenedor = document.getElementById('resultado-contenedor');
  if (contenedor) contenedor.innerHTML = '';
  enviarDatosAGestionar().then((respuesta) => {
    if (respuesta?.resumen) renderResultados(respuesta.resumen);
  });
}

initPasoParticipantes({ alContinuar: () => irAPaso(2) });
initPasoGastos({ alContinuar: () => irAPaso(3), alVolver: () => irAPaso(1) });
initPasoReparto({ alContinuar: () => irAPaso(4), alVolver: () => irAPaso(2) });
initCalculadora();

// Paso 4 (Resultado): se mantiene como estaba; se rediseñará más adelante.
document.getElementById('volver-gastos')?.addEventListener('click', () => irAPaso(2));

const resetModal = document.getElementById('resetModal');
window.copiarResultadosTexto = copiarResultadosTexto;
window.openResetModal = () => resetModal?.classList.remove('hidden');
window.closeResetModal = () => resetModal?.classList.add('hidden');
window.confirmReset = () => {
  window.location.href = '/organizar-gastos/';
};

initWizard({
  alMostrarPaso: {
    1: mostrarPasoParticipantes,
    2: mostrarPasoGastos,
    3: mostrarPasoReparto,
    4: mostrarResultado
  },
  validarResultado: repartoEsValido
});
