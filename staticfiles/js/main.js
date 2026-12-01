// main.js
// Punto de entrada del wizard /organizar-gastos/.
import { initWizard, irAPaso, irAPasoPermitido } from './wizard.js';
import { initPasoParticipantes, mostrarPasoParticipantes, puedeSalirDeParticipantes } from './pasoParticipantes.js';
import { initPasoGastos, mostrarPasoGastos, puedeSalirDeGastos } from './pasoGastos.js';
import { initPasoReparto, mostrarPasoReparto, repartoEsValido, puedeSalirDeReparto } from './pasoReparto.js';
import { initPasoResultado, mostrarPasoResultado } from './pasoResultado.js';
import { initCalculadora } from './calculadora.js';
import { initAutoguardado, programarGuardado } from './autoguardado.js';

initPasoParticipantes({ alContinuar: () => irAPaso(2), alRetomar: (paso) => irAPasoPermitido(paso) });
initPasoGastos({ alContinuar: () => irAPaso(3), alVolver: () => irAPaso(1) });
initPasoReparto({ alContinuar: () => irAPaso(4), alVolver: () => irAPaso(2) });
initPasoResultado({ alVolver: () => irAPaso(3) });
initCalculadora();

// Al entrar a cada paso también se guarda (así se recuerda en qué paso se iba).
const conGuardado = (mostrar) => () => {
  mostrar();
  programarGuardado();
};

initWizard({
  alMostrarPaso: {
    1: conGuardado(mostrarPasoParticipantes),
    2: conGuardado(mostrarPasoGastos),
    3: conGuardado(mostrarPasoReparto),
    4: conGuardado(mostrarPasoResultado)
  },
  validarResultado: repartoEsValido,
  // Los mismos avisos de Continuar, también al avanzar con la barra de pasos.
  antesDeAvanzar: {
    1: puedeSalirDeParticipantes,
    2: puedeSalirDeGastos,
    3: puedeSalirDeReparto
  }
});
initAutoguardado();
