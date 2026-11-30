"""
Cálculo del reparto de gastos (funciones puras, sin Django).

Reglas (las mismas que `static/js/calculos.js`, que las usa para la vista
previa del paso 3; ambos deben dar exactamente los mismos montos):

1. Cada gasto se divide entre quienes participaron en él. El monto que llega
   ya incluye la propina (el frontend la suma antes de enviar).
2. Quien "paga por varias personas" (cupos) cuenta como esa cantidad de
   personas en cada gasto donde participa. Ej.: $30.000 entre Pedro (3), Ana
   y Luis = 5 cuotas de $6.000 -> Pedro $18.000, Ana $6.000, Luis $6.000.
3. Topes ("paga como máximo $X"): quien tiene tope paga como máximo ese monto.
   La diferencia la cubre el resto del grupo en proporción a lo que ya le
   tocaba a cada uno.
4. Todo es en pesos enteros y con aritmética exacta. Primero se suma lo que
   le toca a cada uno en todos los gastos como fracción exacta y se redondea
   una sola vez al final, con el método del resto mayor (empate: el que
   aparece primero). Así nadie queda a $1 o más del monto exacto y las sumas
   cuadran sin diferencias. El detalle por gasto se redondea gasto a gasto y
   puede diferir en algunos pesos del total de la persona.
5. Transferencias: primero se emparejan deudas y créditos del mismo monto;
   luego se cruza siempre la deuda más grande con el crédito más grande.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from math import lcm


class RepartoInvalido(ValueError):
    """Los topes no alcanzan para cubrir el total."""


@dataclass
class Persona:
    nombre: str
    cupos: int = 1
    cuota_base: int = 0          # lo que le toca antes de topes
    peso: int = 0                # cuota base exacta multiplicada por un denominador común
    cuota: int = 0               # lo que le toca después de topes
    pagado: int = 0              # lo que pagó de su bolsillo
    tope: int | None = None
    con_tope: bool = False       # el tope efectivamente lo limitó
    detalle: list = field(default_factory=list)  # [(nombre_gasto, monto)]

    @property
    def balance(self) -> int:
        """Positivo: le deben. Negativo: debe."""
        return self.pagado - self.cuota


def repartir_entero(total: int, pesos: list[int]) -> list[int]:
    """Reparte `total` en partes enteras proporcionales a `pesos` que suman exactamente `total`."""
    suma = sum(pesos)
    if suma <= 0 or total <= 0:
        return [0] * len(pesos)

    partes = []
    restos = []
    for indice, peso in enumerate(pesos):
        parte, resto = divmod(total * peso, suma)
        partes.append(parte)
        restos.append((resto, indice))

    faltan = total - sum(partes)
    for _, indice in sorted(restos, key=lambda item: (-item[0], item[1]))[:faltan]:
        partes[indice] += 1
    return partes


def participantes_unicos(gasto: dict) -> list[str]:
    """Participantes del gasto sin repetidos, en el orden en que vienen."""
    return list(dict.fromkeys(gasto["participants"]))


def calcular_reparto(gastos: list[dict], cupos: dict[str, int] | None = None,
                     topes: dict[str, int] | None = None,
                     orden: list[str] | None = None) -> list[Persona]:
    """
    Devuelve una Persona por cada nombre, con su cuota, lo pagado y su balance.

    - `cupos`: {nombre: personas que cubre}; por defecto 1.
    - `topes`: {nombre: monto máximo}.
    - `orden`: orden del grupo (el de la pantalla). Define los desempates del
      redondeo; los nombres que no estén se agregan en el orden en que aparecen
      en los gastos.

    Lanza RepartoInvalido si los topes no alcanzan para cubrir el total.
    """
    cupos = cupos or {}
    topes = topes or {}

    personas: dict[str, Persona] = {}

    def persona(nombre: str) -> Persona:
        if nombre not in personas:
            personas[nombre] = Persona(nombre=nombre, cupos=max(1, int(cupos.get(nombre, 1))))
        return personas[nombre]

    for nombre in orden or []:
        persona(nombre)

    # 1 y 2. Cuota base contando cupos. La parte exacta de cada persona en un
    # gasto es monto * cupos / suma_cupos; con un denominador común (`comun`)
    # todas son enteros y se pueden sumar sin perder nada.
    divisiones = []
    for gasto in gastos:
        nombres = participantes_unicos(gasto)
        divisiones.append((gasto, nombres, sum(persona(n).cupos for n in nombres)))
    comun = lcm(*(suma for _, _, suma in divisiones)) if divisiones else 1

    for gasto, nombres, suma_cupos in divisiones:
        factor = comun // suma_cupos
        montos = repartir_entero(gasto["expense_amount"], [persona(n).cupos for n in nombres])
        for nombre, monto in zip(nombres, montos):
            persona(nombre).peso += gasto["expense_amount"] * persona(nombre).cupos * factor
            persona(nombre).detalle.append((gasto.get("expense_name", ""), monto))

    # Lo pagado se registra después, para que los pagadores que no participan
    # no alteren el orden de desempate del reparto.
    for gasto in gastos:
        persona(gasto["payer"]).pagado += gasto["expense_amount"]

    # Se redondea una sola vez, sobre el total de cada persona.
    total = sum(gasto["expense_amount"] for gasto in gastos)
    lista = list(personas.values())
    for p, monto in zip(lista, repartir_entero(total, [p.peso for p in lista])):
        p.cuota_base = monto

    # 3. Topes.
    for p in lista:
        p.tope = topes.get(p.nombre)
    _aplicar_topes(lista)
    return lista


def _aplicar_topes(personas: list[Persona]) -> None:
    """
    Quien tiene tope menor a lo que le tocaría queda fijo en su tope; el resto
    se reparte entre los demás en proporción a su cuota base exacta (`peso`).
    Se repite hasta que nadie más supere su tope.
    """
    total = sum(p.cuota_base for p in personas)
    fijados: dict[str, int] = {}

    while True:
        receptores = [p for p in personas if p.nombre not in fijados and p.peso > 0]
        restante = total - sum(fijados.values())
        suma_pesos = sum(p.peso for p in receptores)

        if not receptores:
            if restante > 0:
                raise RepartoInvalido("No queda nadie sin tope para cubrir la diferencia.")
            break

        # Lo que le tocaría a p ahora es restante * peso / suma_pesos;
        # se compara sin dividir para que sea exacto.
        nuevos = [
            p for p in receptores
            if p.tope is not None and p.tope * suma_pesos < restante * p.peso
        ]
        if not nuevos:
            break
        for p in nuevos:
            fijados[p.nombre] = p.tope

    restante = total - sum(fijados.values())
    montos = repartir_entero(restante, [p.peso for p in receptores]) if receptores else []
    por_nombre = dict(zip((p.nombre for p in receptores), montos))

    for p in personas:
        if p.nombre in fijados:
            p.cuota = fijados[p.nombre]
            p.con_tope = True
        else:
            p.cuota = por_nombre.get(p.nombre, 0)
            p.con_tope = False


def calcular_transferencias(personas: list[Persona]) -> list[dict]:
    """
    Quién le paga a quién para dejar todos los balances en cero.
    Devuelve [{"deudor", "acreedor", "monto"}].
    """
    posicion = {p.nombre: i for i, p in enumerate(personas)}
    deudores = [[p.nombre, -p.balance] for p in personas if p.balance < 0]
    acreedores = [[p.nombre, p.balance] for p in personas if p.balance > 0]
    transferencias = []

    def ordenar(lista):
        lista.sort(key=lambda item: (-item[1], posicion[item[0]]))

    # Primero, deudas y créditos del mismo monto: una sola transferencia cada uno.
    ordenar(deudores)
    ordenar(acreedores)
    for deudor in deudores:
        for acreedor in acreedores:
            if acreedor[1] == deudor[1] and acreedor[1] > 0:
                transferencias.append({"deudor": deudor[0], "acreedor": acreedor[0], "monto": deudor[1]})
                acreedor[1] = 0
                deudor[1] = 0
                break
    deudores = [d for d in deudores if d[1] > 0]
    acreedores = [a for a in acreedores if a[1] > 0]

    # Luego, la deuda más grande con el crédito más grande.
    while deudores and acreedores:
        ordenar(deudores)
        ordenar(acreedores)
        deudor, acreedor = deudores[0], acreedores[0]
        monto = min(deudor[1], acreedor[1])
        transferencias.append({"deudor": deudor[0], "acreedor": acreedor[0], "monto": monto})
        deudor[1] -= monto
        acreedor[1] -= monto
        deudores = [d for d in deudores if d[1] > 0]
        acreedores = [a for a in acreedores if a[1] > 0]

    return transferencias


def agrupar_por_acreedor(transferencias: list[dict]) -> dict:
    """{acreedor: [{"deudor", "monto"}]} — forma que usa el paso 4."""
    agrupado: dict[str, list] = {}
    for t in transferencias:
        agrupado.setdefault(t["acreedor"], []).append({"deudor": t["deudor"], "monto": t["monto"]})
    return agrupado
