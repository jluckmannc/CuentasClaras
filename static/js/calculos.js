// calculos.js
// Cálculo del reparto en el navegador. Funciones puras: no tocan el DOM ni el estado.
//
// Reglas:
// 1. Cada gasto (monto + propina) se divide entre quienes participaron en él.
// 2. Quien "paga por varias personas" (cupos) cuenta como esa cantidad de personas
//    en cada gasto donde participa. Ej.: $30.000 entre Pedro (3), Ana y Luis
//    = 5 cuotas de $6.000 -> Pedro $18.000, Ana $6.000, Luis $6.000.
// 3. Topes: quien tiene tope paga como máximo ese monto. La diferencia se reparte
//    entre el resto del grupo en proporción a lo que ya le tocaba a cada uno.
// 4. Todo se trabaja en pesos enteros; los restos de la división se asignan con
//    el método del resto mayor para que las sumas cuadren exactamente.
//
// Importante: el backend (/procesar-gastos/) todavía divide en partes iguales y
// no conoce cupos ni topes. Estas reglas deben replicarse allá antes de usarlas
// en el resultado final.

export const PROPINAS_SUGERIDAS = [5, 10, 15, 20];
export const PROPINA_PREDETERMINADA = 10;

// La propina puede ser un porcentaje del monto (tip_percentage) o un monto fijo
// en pesos (tip_amount). Si tip_amount tiene un número, manda ese monto.
export function propinaEsMonto(gasto) {
  return Boolean(gasto?.tip_enabled) && gasto.tip_amount !== null && gasto.tip_amount !== undefined;
}

export function propinaDe(gasto) {
  if (!gasto?.tip_enabled) return 0;
  if (propinaEsMonto(gasto)) return Math.max(0, Math.round(Number(gasto.tip_amount) || 0));
  const monto = Number(gasto.expense_amount) || 0;
  const porcentaje = Number(gasto.tip_percentage) || 0;
  return Math.round(monto * (porcentaje / 100));
}

export function totalDe(gasto) {
  return (Number(gasto?.expense_amount) || 0) + propinaDe(gasto);
}

export function cuposDe(participante) {
  const cupos = Math.floor(Number(participante?.cupos) || 1);
  return Math.max(1, cupos);
}

function mapaCupos(participantes) {
  return new Map(participantes.map((p) => [p.nombre, cuposDe(p)]));
}

// Reparte un total entero en partes proporcionales a `pesos`, devolviendo
// enteros que suman exactamente `total`.
export function repartirEntero(total, pesos) {
  const sumaPesos = pesos.reduce((suma, peso) => suma + peso, 0);
  if (sumaPesos <= 0 || total <= 0) return pesos.map(() => 0);

  const exactos = pesos.map((peso) => (total * peso) / sumaPesos);
  const enteros = exactos.map(Math.floor);
  let resto = total - enteros.reduce((suma, valor) => suma + valor, 0);

  const orden = exactos
    .map((valor, indice) => ({ indice, fraccion: valor - Math.floor(valor) }))
    .sort((a, b) => b.fraccion - a.fraccion || a.indice - b.indice);

  for (let i = 0; resto > 0 && i < orden.length; i += 1, resto -= 1) {
    enteros[orden[i].indice] += 1;
  }

  return enteros;
}

// Cuánto le toca a cada participante de un gasto.
export function dividirGasto(gasto, participantes) {
  const cupos = mapaCupos(participantes);
  const nombres = [...new Set(gasto?.participants || [])];
  const pesos = nombres.map((nombre) => cupos.get(nombre) ?? 1);
  const montos = repartirEntero(totalDe(gasto), pesos);

  return nombres.map((nombre, i) => ({ nombre, cupos: pesos[i], monto: montos[i] }));
}

// Cuota de cada persona antes de topes, con el detalle por gasto.
export function calcularCuotas(participantes, gastos) {
  const personas = new Map(
    participantes.map((p) => [p.nombre, { nombre: p.nombre, cupos: cuposDe(p), base: 0, detalle: [] }])
  );

  gastos.forEach((gasto, indice) => {
    dividirGasto(gasto, participantes).forEach(({ nombre, monto }) => {
      if (!personas.has(nombre)) {
        personas.set(nombre, { nombre, cupos: 1, base: 0, detalle: [] });
      }
      const persona = personas.get(nombre);
      persona.base += monto;
      persona.detalle.push({ indice, gasto: gasto.expense_name, monto });
    });
  });

  const total = gastos.reduce((suma, gasto) => suma + totalDe(gasto), 0);
  return { total, personas: [...personas.values()] };
}

// Aplica los topes sobre las cuotas base.
export function aplicarTopes(personas, topes = {}) {
  const total = personas.reduce((suma, p) => suma + p.base, 0);
  const montos = new Map(personas.map((p) => [p.nombre, p.base]));
  const fijados = new Set();

  for (let vuelta = 0; vuelta <= personas.length; vuelta += 1) {
    let exceso = 0;

    personas.forEach((p) => {
      const tope = topes[p.nombre];
      if (tope === undefined || tope === null || fijados.has(p.nombre)) return;
      if (montos.get(p.nombre) > tope) {
        exceso += montos.get(p.nombre) - tope;
        montos.set(p.nombre, tope);
        fijados.add(p.nombre);
      }
    });

    if (exceso <= 0.0001) break;

    const receptores = personas.filter((p) => !fijados.has(p.nombre) && p.base > 0);
    const sumaBase = receptores.reduce((suma, p) => suma + p.base, 0);

    if (!receptores.length || sumaBase <= 0) {
      return {
        valido: false,
        motivo: 'No queda nadie sin tope para cubrir la diferencia.',
        personas: personas.map((p) => ({ ...p, monto: p.base, delta: 0, tope: topes[p.nombre] ?? null, conTope: false }))
      };
    }

    receptores.forEach((p) => {
      montos.set(p.nombre, montos.get(p.nombre) + (exceso * p.base) / sumaBase);
    });
  }

  // Redondeo final: los topes quedan exactos y el resto se ajusta con resto mayor.
  const finales = personas.map((p) => (fijados.has(p.nombre) ? montos.get(p.nombre) : Math.floor(montos.get(p.nombre))));
  let resto = Math.round(total - finales.reduce((suma, valor) => suma + valor, 0));
  const orden = personas
    .map((p, indice) => ({ indice, fraccion: fijados.has(p.nombre) ? -1 : montos.get(p.nombre) - Math.floor(montos.get(p.nombre)) }))
    .filter((item) => item.fraccion >= 0)
    .sort((a, b) => b.fraccion - a.fraccion || a.indice - b.indice);

  for (let i = 0; resto > 0 && orden.length; i = (i + 1) % orden.length, resto -= 1) {
    finales[orden[i].indice] += 1;
  }

  return {
    valido: true,
    motivo: '',
    personas: personas.map((p, i) => ({
      ...p,
      monto: finales[i],
      delta: finales[i] - p.base,
      tope: topes[p.nombre] ?? null,
      conTope: fijados.has(p.nombre)
    }))
  };
}

export function calcularReparto({ participantes, gastos, topes = {} }) {
  const { total, personas } = calcularCuotas(participantes, gastos);
  const resultado = aplicarTopes(personas, topes);
  return { total, ...resultado };
}
