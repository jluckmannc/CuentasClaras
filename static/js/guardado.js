// guardado.js
// Guarda en este dispositivo (localStorage) lo que se lleva ingresado —personas,
// gastos, montos máximos y en qué paso iba— y qué transferencias ya se marcaron
// como hechas, para continuar después. No se envía a ningún servidor.
//
// Se guarda después de cada cambio (ver autoguardado en main.js), no solo al
// llegar al Resultado: así una recarga no hace perder un gasto recién agregado.
//
// Las sesiones de prueba (?demo=, #paso4 directo) usan otra clave para no
// pisar lo guardado de una sesión real.

const VERSION = 2;
const claveDe = (demo) => (demo ? 'cc-ultimo-resultado-demo' : 'cc-ultimo-resultado');

// { version, actualizado, paso, datos: { participantes, gastos, topes }, total, hechas: [clave] }
function leer(demo) {
  try {
    const valor = JSON.parse(window.localStorage.getItem(claveDe(demo)));
    if (valor?.version === VERSION) return valor;
    // Versión 1 (solo se guardaba al llegar al Resultado).
    if (valor?.version === 1) return { ...valor, version: VERSION, actualizado: valor.guardado, paso: 4 };
    return null;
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

// Guarda lo que se lleva ingresado. Conserva las transferencias marcadas: se
// revisan contra el resultado nuevo en guardarResultado().
export function guardarBorrador({ demo, datos, paso, total }) {
  const previo = leer(demo);
  if (previo && previo.paso === paso && JSON.stringify(previo.datos) === JSON.stringify(datos)) return;
  escribir(demo, {
    version: VERSION,
    actualizado: Date.now(),
    paso,
    datos,
    total,
    hechas: previo?.hechas || []
  });
}

// Al calcular el Resultado: devuelve las transferencias ya hechas. Si se
// cambiaron gastos, se conservan las marcas de las transferencias que siguen igual.
export function guardarResultado({ demo, datos, transferencias, total }) {
  const previo = leer(demo);
  const vigentes = new Set(transferencias.map(claveTransferencia));
  const hechas = (previo?.hechas || []).filter((clave) => vigentes.has(clave));
  escribir(demo, { version: VERSION, actualizado: Date.now(), paso: 4, datos, total, hechas });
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
