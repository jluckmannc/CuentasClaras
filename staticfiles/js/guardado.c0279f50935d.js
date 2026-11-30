// guardado.js
// Guarda en este dispositivo (localStorage) el último resultado y qué
// transferencias ya se marcaron como hechas, para retomarlo después.
// No se envía a ningún servidor.
//
// Las sesiones de prueba (?demo=, #paso4 directo) usan otra clave para no
// pisar lo guardado de una sesión real.

const VERSION = 1;
const claveDe = (demo) => (demo ? 'cc-ultimo-resultado-demo' : 'cc-ultimo-resultado');

function leer(demo) {
  try {
    const valor = JSON.parse(window.localStorage.getItem(claveDe(demo)));
    return valor?.version === VERSION ? valor : null;
  } catch {
    return null;
  }
}

function escribir(demo, valor) {
  try {
    window.localStorage.setItem(claveDe(demo), JSON.stringify(valor));
  } catch {
    // Sin espacio o modo privado: se sigue funcionando, solo que sin guardar.
  }
}

export const claveTransferencia = (t) => [t.deudor, t.acreedor, t.monto].join('\u001f');

// { version, guardado, datos: { participantes, gastos, topes }, total, hechas: [clave] }
export function leerGuardado(demo = false) {
  const valor = leer(demo);
  return valor?.datos?.participantes?.length ? valor : null;
}

export function borrarGuardado(demo = false) {
  try {
    window.localStorage.removeItem(claveDe(demo));
  } catch {
    // nada que hacer
  }
}

// Guarda el resultado actual y devuelve las transferencias ya hechas. Si se
// cambiaron gastos, se conservan las marcas de las transferencias que siguen igual.
export function guardarResultado({ demo, datos, transferencias, total }) {
  const previo = leer(demo);
  const vigentes = new Set(transferencias.map(claveTransferencia));
  const hechas = (previo?.hechas || []).filter((clave) => vigentes.has(clave));
  const mismosDatos = previo && JSON.stringify(previo.datos) === JSON.stringify(datos);

  escribir(demo, {
    version: VERSION,
    guardado: mismosDatos ? previo.guardado : Date.now(),
    datos,
    total,
    hechas
  });
  return new Set(hechas);
}

export function marcarHecha(demo, clave, hecha) {
  const valor = leer(demo);
  if (!valor) return;
  const hechas = new Set(valor.hechas);
  if (hecha) hechas.add(clave);
  else hechas.delete(clave);
  escribir(demo, { ...valor, hechas: [...hechas] });
}
