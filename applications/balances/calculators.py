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
   Lo que le falta lo cubren, en partes iguales por persona (contando cupos),
   quienes se eligieron para cubrirlo; si no se eligió a nadie en particular,
   todos los demás que tienen gastos. Ej.: faltan $10.000 y cubren Bruno y
   Carla -> $5.000 cada uno, aunque a Bruno le toque más que a Carla.
   También se puede repartir "según su parte" (proporcional a lo que le toca
   a cada uno): si a Bruno le tocan $40.000 y a Carla $10.000, Bruno pone
   $8.000 y Carla $2.000.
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
                     orden: list[str] | None = None,
                     cubren: dict[str, list[str]] | None = None,
                     proporcional: set[str] | None = None) -> list[Persona]:
    """
    Devuelve una Persona por cada nombre, con su cuota, lo pagado y su balance.

    - `cupos`: {nombre: personas que cubre}; por defecto 1.
    - `topes`: {nombre: monto máximo}.
    - `cubren`: {nombre con tope: [quienes cubren lo que le falta]}; si no
      está, lo cubren todos los demás que tienen gastos.
    - `proporcional`: nombres con tope cuyo faltante se reparte según la parte
      de cada uno, en vez de en partes iguales.
    - `orden`: orden del grupo (el de la pantalla). Define los desempates del
      redondeo; los nombres que no estén se agregan en el orden en que aparecen
      en los gastos.

    Lanza RepartoInvalido si los topes no alcanzan para cubrir el total.
    """
    cupos = cupos or {}
    topes = topes or {}
    cubren = cubren or {}
    proporcional = set(proporcional or ())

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
    _aplicar_topes(lista, cubren, proporcional)
    return lista


def _aplicar_topes(personas: list[Persona], cubren: dict[str, list[str]],
                   proporcional: set[str]) -> None:
    """
    Quien tiene tope menor a su parte queda fijo en su tope. Lo que le falta se
    reparte entre quienes lo cubren —los elegidos en `cubren[nombre]` o, si no
    hay elección, todos los demás que tienen gastos—:
      - en partes iguales por persona (contando cupos), o
      - si `nombre` está en `proporcional`, según la parte exacta de cada uno
        (`peso`): a quien le toca más, pone más.
    Quien ya quedó fijo en su tope no cubre a nadie.

    Si al cubrir alguien supera su propio tope, queda fijo en su tope y lo que
    le sobra lo cubren sus propios cubridores. Se repite hasta que nadie supere
    su tope; siempre en el orden del grupo, para que el resultado sea el mismo
    que en calculos.js.
    """
    for p in personas:
        p.cuota = p.cuota_base
        p.con_tope = False
    fijados: set[str] = set()

    while True:
        excedidos = [
            p for p in personas
            if p.nombre not in fijados and p.tope is not None and p.cuota > p.tope
        ]
        if not excedidos:
            return

        for p in excedidos:
            falta = p.cuota - p.tope
            p.cuota = p.tope
            p.con_tope = True
            fijados.add(p.nombre)

            segun_su_parte = p.nombre in proporcional
            elegidos = cubren.get(p.nombre)
            disponibles = [
                q for q in personas
                if q is not p and q.nombre not in fijados
                and (q.nombre in elegidos if elegidos is not None else q.cuota_base > 0)
                # Según su parte, a quien no tiene gastos no le toca poner nada.
                and (q.peso > 0 if segun_su_parte else True)
            ]
            if not disponibles:
                raise RepartoInvalido(f"No queda nadie para cubrir lo que no paga {p.nombre}.")
            pesos = [q.peso if segun_su_parte else q.cupos for q in disponibles]
            for q, monto in zip(disponibles, repartir_entero(falta, pesos)):
                q.cuota += monto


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
