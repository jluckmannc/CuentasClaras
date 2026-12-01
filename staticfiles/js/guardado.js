// guardado.js
// Guarda en este dispositivo (localStorage) lo que se lleva ingresado —personas,
// gastos, montos máximos, transferencias ya hechas y en qué paso iba— para
// continuar después. No se envía a ningún servidor.
//
// Se guarda después de cada cambio (ver autoguardado en main.js), no solo al
// llegar al Resultado: así una recarga no hace perder un gasto recién agregado.
//
// Las sesiones de prueba (?demo=, #paso4 directo) usan otra clave para no
// pisar lo guardado de una sesión real.

const VERSION = 3;
const claveDe = (demo) => (demo ? 'cc-ultimo-resultado-demo' : 'cc-ultimo-resultado');

// Versiones 1 y 2 guardaban las transferencias marcadas como "quién|a quién|monto"
// (`hechas`). Ahora son pagos dentro de los datos: se convierten, en el mismo orden.
function pagosDeMarcas(hechas = []) {
  return hechas
    .map((clave) => String(clave).split('\u001f'))
    .map(([deudor, acreedor, monto]) => ({ deudor, acreedor, monto: Number(monto) }))
    .filter((p) => p.deudor && p.acreedor && Number.isInteger(p.monto) && p.monto > 0);
}

// { version, actualizado, paso, datos: { participantes, gastos, topes, cubren, forma, pagos }, total }
function leer(demo) {
  try {
    const valor = JSON.parse(window.localStorage.getItem(claveDe(demo)));
    if (valor?.version === VERSION) return valor;
    if (valor?.version !== 1 && valor?.version !== 2) return null;
    const { hechas, guardado, ...resto } = valor;
    return {
      ...resto,
      version: VERSION,
      // Versión 1: solo se guardaba al llegar al Resultado.
      ...(valor.version === 1 ? { actualizado: guardado, paso: 4 } : {}),
      datos: { ...valor.datos, pagos: valor.datos?.pagos ?? pagosDeMarcas(hechas) }
    };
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

// Guarda lo que se lleva ingresado (incluidas las transferencias hechas).
export function guardarBorrador({ demo, datos, paso, total }) {
  const previo = leer(demo);
  if (previo && previo.paso === paso && JSON.stringify(previo.datos) === JSON.stringify(datos)) return;
  escribir(demo, { version: VERSION, actualizado: Date.now(), paso, datos, total });
}
