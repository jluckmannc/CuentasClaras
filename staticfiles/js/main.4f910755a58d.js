// main.js
// Punto de entrada del wizard /organizar-gastos/.
import { initWizard, irAPaso, irAPasoPermitido } from "./wizard.ae00baff0662.js";
import { initPasoParticipantes, mostrarPasoParticipantes } from "./pasoParticipantes.887e93f785ac.js";
import { initPasoGastos, mostrarPasoGastos } from "./pasoGastos.2fa0cb01e64c.js";
import { initPasoReparto, mostrarPasoReparto, repartoEsValido } from "./pasoReparto.d442d22f2e78.js";
import { initPasoResultado, mostrarPasoResultado } from "./pasoResultado.612e1e814662.js";
import { initCalculadora } from "./calculadora.74104208b559.js";
import { initAutoguardado, programarGuardado } from "./autoguardado.860be292938e.js";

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
  validarResultado: repartoEsValido
});
initAutoguardado();
