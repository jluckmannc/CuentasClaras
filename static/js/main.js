// main.js
// Punto de entrada del wizard /organizar-gastos/.
import { initWizard, irAPaso } from './wizard.js';
import { initPasoParticipantes, mostrarPasoParticipantes } from './pasoParticipantes.js';
import { initPasoGastos, mostrarPasoGastos } from './pasoGastos.js';
import { initPasoReparto, mostrarPasoReparto, repartoEsValido } from './pasoReparto.js';
import { initPasoResultado, mostrarPasoResultado } from './pasoResultado.js';
import { initCalculadora } from './calculadora.js';

initPasoParticipantes({ alContinuar: () => irAPaso(2), alRetomar: () => irAPaso(4) });
initPasoGastos({ alContinuar: () => irAPaso(3), alVolver: () => irAPaso(1) });
initPasoReparto({ alContinuar: () => irAPaso(4), alVolver: () => irAPaso(2) });
initPasoResultado({ alVolver: () => irAPaso(3) });
initCalculadora();

initWizard({
  alMostrarPaso: {
    1: mostrarPasoParticipantes,
    2: mostrarPasoGastos,
    3: mostrarPasoReparto,
    4: mostrarPasoResultado
  },
  validarResultado: repartoEsValido
});
