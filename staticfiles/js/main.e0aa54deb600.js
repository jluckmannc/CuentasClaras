// main.js
// Punto de entrada del wizard /organizar-gastos/.
import { initWizard, irAPaso, irAPasoPermitido } from "./wizard.f573e96dd147.js";
import { initPasoParticipantes, mostrarPasoParticipantes, puedeSalirDeParticipantes } from "./pasoParticipantes.37b29c403907.js";
import { initPasoGastos, mostrarPasoGastos, puedeSalirDeGastos } from "./pasoGastos.e2bd99f38cd8.js";
import { initPasoReparto, mostrarPasoReparto, repartoEsValido, puedeSalirDeReparto } from "./pasoReparto.60b7548670ee.js";
import { initPasoResultado, mostrarPasoResultado } from "./pasoResultado.dc33cbb162c2.js";
import { initCalculadora } from "./calculadora.41222766f380.js";
import { initAutoguardado, programarGuardado } from "./autoguardado.536b188f838d.js";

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
