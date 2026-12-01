// calculos.js
// Cálculo del reparto en el navegador. Funciones puras: no tocan el DOM ni el estado.
//
// Reglas:
// 1. Cada gasto (monto + propina) se divide entre quienes participaron en él.
// 2. Quien "paga por varias personas" (cupos) cuenta como esa cantidad de personas
//    en cada gasto donde participa. Ej.: $30.000 entre Pedro (3), Ana y Luis
//    = 5 cuotas de $6.000 -> Pedro $18.000, Ana $6.000, Luis $6.000.
// 3. Topes: quien tiene tope paga como máximo ese monto. Lo que le falta lo cubren,
//    en partes iguales por persona (contando cupos), quienes se eligieron para
//    cubrirlo; si no se eligió a nadie, todos los demás que tienen gastos.
//    También se puede repartir "según lo compartido": lo que falta de cada gasto lo
//    cubren quienes compartieron ese gasto con la persona que tiene tope.
// 4. Todo se trabaja en pesos enteros con aritmética exacta. Lo que le toca a
//    cada uno en todos los gastos se suma como fracción exacta y se redondea una
//    sola vez al final (método del resto mayor; empate: el que va primero). Así
//    nadie queda a $1 o más del monto exacto y las sumas cuadran. El detalle por
//    gasto se redondea gasto a gasto y puede diferir en algunos pesos del total.
//
// El backend replica exactamente estas reglas en
// applications/balances/calculators.py y es quien calcula el resultado final
// (paso 4). Si cambias una regla aquí, cámbiala allá y agrega el caso a
// applications/balances/casos_reparto.json (lo usan las pruebas).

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
// enteros que suman exactamente `total`. Usa aritmética exacta (BigInt) para
// que el resultado sea idéntico al del backend (calculators.repartir_entero):
// el resto se asigna a los restos más grandes y, en empate, al que va primero.
// `pesos` pueden ser números enteros o BigInt.
const aBigInt = (valor) => (typeof valor === 'bigint' ? valor : BigInt(Math.round(Number(valor) || 0)));

export function repartirEntero(total, pesos) {
  const pesosExactos = pesos.map(aBigInt);
  const S = pesosExactos.reduce((suma, peso) => suma + peso, 0n);
  const totalEntero = Math.round(Number(total) || 0);
  if (S <= 0n || totalEntero <= 0) return pesos.map(() => 0);

  const T = BigInt(totalEntero);
  const partes = [];
  const restos = [];

  pesosExactos.forEach((peso, indice) => {
    const producto = T * peso;
    partes.push(Number(producto / S));
    restos.push({ resto: producto % S, indice });
  });

  const faltan = totalEntero - partes.reduce((suma, valor) => suma + valor, 0);
  restos.sort((a, b) => (a.resto === b.resto ? a.indice - b.indice : b.resto > a.resto ? 1 : -1));
  for (let i = 0; i < faltan; i += 1) {
    partes[restos[i].indice] += 1;
  }

  return partes;
}

// Cuánto le toca a cada participante de un gasto.
export function dividirGasto(gasto, participantes) {
  const cupos = mapaCupos(participantes);
  const nombres = [...new Set(gasto?.participants || [])];
  const pesos = nombres.map((nombre) => cupos.get(nombre) ?? 1);
  const montos = repartirEntero(totalDe(gasto), pesos);

  return nombres.map((nombre, i) => ({ nombre, cupos: pesos[i], monto: montos[i] }));
}

const mcd = (a, b) => (b === 0n ? a : mcd(b, a % b));
const mcm = (a, b) => (a / mcd(a, b)) * b;

// Cuota de cada persona antes de topes, con el detalle por gasto.
// `peso` es la cuota exacta multiplicada por un denominador común (BigInt):
// la parte exacta en un gasto es monto * cupos / suma_cupos.
export function calcularCuotas(participantes, gastos) {
  const personas = new Map(
    participantes.map((p) => [p.nombre, { nombre: p.nombre, cupos: cuposDe(p), base: 0, peso: 0n, pesosGasto: [], detalle: [] }])
  );

  const divisiones = gastos.map((gasto, indice) => {
    const partes = dividirGasto(gasto, participantes);
    partes.forEach(({ nombre }) => {
      if (!personas.has(nombre)) {
        personas.set(nombre, { nombre, cupos: 1, base: 0, peso: 0n, pesosGasto: [], detalle: [] });
      }
    });
    const sumaCupos = BigInt(partes.reduce((suma, parte) => suma + parte.cupos, 0));
    return { gasto, indice, partes, sumaCupos };
  });
  const comun = divisiones.reduce((acc, d) => (d.sumaCupos > 0n ? mcm(acc, d.sumaCupos) : acc), 1n);

  divisiones.forEach(({ gasto, indice, partes, sumaCupos }) => {
    const monto = BigInt(totalDe(gasto));
    partes.forEach((parte) => {
      const persona = personas.get(parte.nombre);
      const parteExacta = monto * BigInt(parte.cupos) * (comun / sumaCupos);
      persona.peso += parteExacta;
      persona.pesosGasto.push({ indice, peso: parteExacta });
      persona.detalle.push({ indice, gasto: gasto.expense_name, monto: parte.monto });
    });
  });

  // Se redondea una sola vez, sobre el total de cada persona.
  const total = gastos.reduce((suma, gasto) => suma + totalDe(gasto), 0);
  const lista = [...personas.values()];
  repartirEntero(total, lista.map((p) => p.peso)).forEach((monto, i) => {
    lista[i].base = monto;
  });
  const participantesPorGasto = divisiones.map(({ partes }) => partes.map((parte) => parte.nombre));
  return { total, personas: lista, participantesPorGasto };
}

// Aplica los topes sobre las cuotas base. Quien tiene tope menor a su parte
// queda fijo en su tope; lo que le falta se reparte entre quienes lo cubren
// (los elegidos en `cubren[nombre]` o, si no hay elección, todos los demás que
// tienen gastos): en partes iguales por persona (contando cupos) o, si
// forma[nombre] === 'compartido', según los gastos que compartieron con ella:
// lo que falta se divide entre sus gastos (según lo que le tocaba en cada uno) y
// lo de cada gasto lo cubren, por igual, quienes lo compartieron con ella. Lo de
// un gasto que nadie compartió con ella va a todos los que cubren, por igual.
// Si al cubrir alguien supera su propio tope, queda fijo y su exceso lo cubren
// sus propios cubridores. Mismo algoritmo y mismo orden que
// calculators._aplicar_topes, para que los montos sean idénticos.
export function aplicarTopes(personas, topes = {}, cubren = {}, forma = {}, participantesPorGasto = []) {
  const topeDe = (p) => {
    const tope = topes[p.nombre];
    return tope === undefined || tope === null ? null : Math.round(Number(tope) || 0);
  };
  const cuota = new Map(personas.map((p) => [p.nombre, p.base]));
  const fijados = new Set();

  for (;;) {
    const excedidos = personas.filter((p) => {
      const tope = topeDe(p);
      return !fijados.has(p.nombre) && tope !== null && cuota.get(p.nombre) > tope;
    });
    if (!excedidos.length) break;

    for (const p of excedidos) {
      const tope = topeDe(p);
      const falta = cuota.get(p.nombre) - tope;
      cuota.set(p.nombre, tope);
      fijados.add(p.nombre);

      const elegidos = Array.isArray(cubren[p.nombre]) ? new Set(cubren[p.nombre]) : null;
      const disponibles = personas.filter(
        (q) => q !== p && !fijados.has(q.nombre) && (elegidos ? elegidos.has(q.nombre) : q.base > 0)
      );
      const sumar = (lista, monto) =>
        repartirEntero(monto, lista.map((q) => q.cupos ?? 1)).forEach((parte, i) => {
          cuota.set(lista[i].nombre, cuota.get(lista[i].nombre) + parte);
        });

      let porCubrir = falta;
      if (forma[p.nombre] === 'compartido' && p.pesosGasto?.length) {
        porCubrir = 0;
        const partes = repartirEntero(falta, p.pesosGasto.map((g) => g.peso));
        p.pesosGasto.forEach(({ indice }, i) => {
          if (!partes[i]) return;
          const enElGasto = new Set(participantesPorGasto[indice] || []);
          const quienes = disponibles.filter((q) => enElGasto.has(q.nombre));
          if (!quienes.length) porCubrir += partes[i];
          else sumar(quienes, partes[i]);
        });
        if (!porCubrir) continue;
      }

      if (!disponibles.length) {
        return {
          valido: false,
          motivo: `No queda nadie para cubrir lo que no paga ${p.nombre}.`,
          personas: personas.map((q) => ({ ...q, monto: q.base, delta: 0, tope: topes[q.nombre] ?? null, conTope: false }))
        };
      }
      sumar(disponibles, porCubrir);
    }
  }

  return {
    valido: true,
    motivo: '',
    personas: personas.map((p) => {
      const monto = cuota.get(p.nombre);
      return {
        ...p,
        monto,
        delta: monto - p.base,
        tope: topes[p.nombre] ?? null,
        conTope: fijados.has(p.nombre)
      };
    })
  };
}

export function calcularReparto({ participantes, gastos, topes = {}, cubren = {}, forma = {} }) {
  const { total, personas, participantesPorGasto } = calcularCuotas(participantes, gastos);
  const resultado = aplicarTopes(personas, topes, cubren, forma, participantesPorGasto);
  return { total, ...resultado };
}
