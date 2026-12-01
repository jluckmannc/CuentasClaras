// autoguardado.js
// Guarda lo ingresado en este dispositivo después de cada cambio (ver guardado.js).
//
// En vez de avisar desde cada lugar que modifica personas o gastos, se guarda
// poco después de cualquier interacción (tocar, escribir, teclas) y al cambiar
// de paso. Como solo se escribe si algo cambió, es barato. Además se guarda al
// salir o recargar la página y al pasar a otra app en el celular.
import { participantsList, gastosList, wizardDemoActive, copiaDatos } from "./stateManager.0c5eb7f080f8.js";
import { getPasoActual } from "./wizard.ae00baff0662.js";
import { guardarBorrador } from "./guardado.efd797eaa2a8.js";
import { totalDe } from "./calculos.96c137c993cd.js";

const ESPERA_MS = 400;
let temporizador = null;
let detenido = false;

// Para "Empezar de nuevo": que al salir de la página no se vuelva a guardar lo borrado.
export function detenerAutoguardado() {
  detenido = true;
  window.clearTimeout(temporizador);
}

export function guardarAhora() {
  window.clearTimeout(temporizador);
  if (detenido) return;
  // Sin datos no se guarda nada: así no se pisa un borrador anterior que todavía
  // se puede retomar desde el paso 1.
  if (!participantsList.length && !gastosList.length) return;
  guardarBorrador({
    demo: wizardDemoActive,
    datos: copiaDatos(),
    paso: getPasoActual(),
    total: gastosList.reduce((suma, gasto) => suma + totalDe(gasto), 0)
  });
}

export function programarGuardado() {
  window.clearTimeout(temporizador);
  temporizador = window.setTimeout(guardarAhora, ESPERA_MS);
}

export function initAutoguardado() {
  ['click', 'input', 'change', 'keyup'].forEach((evento) =>
    document.addEventListener(evento, programarGuardado, { passive: true })
  );
  window.addEventListener('pagehide', guardarAhora);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') guardarAhora();
  });
}
