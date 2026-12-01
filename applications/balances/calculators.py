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
   También se puede repartir "según lo que compartieron con esa persona": lo
   que falta se divide entre los gastos de quien tiene tope (según lo que le
   tocaba en cada uno) y lo de cada gasto lo cubren quienes lo compartieron
   con ella. Ej.: Andrés debe $30.000 de carne (con Bruno) y $10.000 de
   verduras (con Bruno y Carla) y paga como máximo $30.000: de los $10.000
   que faltan, $7.500 son de carne (Bruno) y $2.500 de verduras (Bruno y Carla
   $1.250 cada uno) -> Bruno $8.750 y Carla $1.250.
4. Todo es en pesos enteros y con aritmética exacta. Primero se suma lo que
   le toca a cada uno en todos los gastos como fracción exacta y se redondea
   una sola vez al final, con el método del resto mayor (empate: el que
   aparece primero). Así nadie queda a $1 o más del monto exacto y las sumas
   cuadran sin diferencias. El detalle por gasto se redondea gasto a gasto y
   puede diferir en algunos pesos del total de la persona.
5. Transferencias: primero se emparejan deudas y créditos del mismo monto;
   luego se cruza siempre la deuda más grande con el crédito más grande.
6. Pagos ya hechos (transferencias marcadas como hechas): se descuentan en el
   orden en que se hicieron. Si un pago calza con una transferencia pendiente
   (mismas personas y monto igual o menor), se le resta. Si no calza (porque
   un gasto cambió después de pagar), se recalculan las pendientes sobre los
   saldos que quedan. Así, marcar una transferencia como hecha nunca cambia
   las demás, y si después se corrige un gasto solo queda la diferencia.
   Ej.: Esteban le pasó $1.000 a Camila y luego se corrige un gasto: ahora le
   debía $1.100, así que queda pendiente "Esteban le transfiere $100 a Camila".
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
    pesos_gasto: list = field(default_factory=list)  # [(índice del gasto, parte exacta en ese gasto)]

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
                     compartido: set[str] | None = None) -> list[Persona]:
    """
    Devuelve una Persona por cada nombre, con su cuota, lo pagado y su balance.

    - `cupos`: {nombre: personas que cubre}; por defecto 1.
    - `topes`: {nombre: monto máximo}.
    - `cubren`: {nombre con tope: [quienes cubren lo que le falta]}; si no
      está, lo cubren todos los demás que tienen gastos.
    - `compartido`: nombres con tope cuyo faltante se reparte según los gastos
      que compartieron con esa persona, en vez de en partes iguales.
    - `orden`: orden del grupo (el de la pantalla). Define los desempates del
      redondeo; los nombres que no estén se agregan en el orden en que aparecen
      en los gastos.

    Lanza RepartoInvalido si los topes no alcanzan para cubrir el total.
    """
    cupos = cupos or {}
    topes = topes or {}
    cubren = cubren or {}
    compartido = set(compartido or ())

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

    for indice, (gasto, nombres, suma_cupos) in enumerate(divisiones):
        factor = comun // suma_cupos
        montos = repartir_entero(gasto["expense_amount"], [persona(n).cupos for n in nombres])
        for nombre, monto in zip(nombres, montos):
            parte_exacta = gasto["expense_amount"] * persona(nombre).cupos * factor
            persona(nombre).peso += parte_exacta
            persona(nombre).pesos_gasto.append((indice, parte_exacta))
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
    _aplicar_topes(lista, cubren, compartido, [nombres for _, nombres, _ in divisiones])
    return lista


def _aplicar_topes(personas: list[Persona], cubren: dict[str, list[str]],
                   compartido: set[str], participantes_por_gasto: list[list[str]]) -> None:
    """
    Quien tiene tope menor a su parte queda fijo en su tope. Lo que le falta lo
    cubren los elegidos en `cubren[nombre]` o, si no hay elección, todos los
    demás que tienen gastos. Quien ya quedó fijo en su tope no cubre a nadie.

      - En partes iguales: por persona (contando cupos).
      - Si `nombre` está en `compartido`: lo que falta se divide entre los
        gastos de esa persona según lo que le tocaba en cada uno, y lo de cada
        gasto lo cubren, por partes iguales (contando cupos), quienes lo
        compartieron con ella. Lo de un gasto que nadie compartió con ella (o
        cuyos participantes no cubren) va a todos los que cubren, por igual.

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

            elegidos = cubren.get(p.nombre)
            disponibles = [
                q for q in personas
                if q is not p and q.nombre not in fijados
                and (q.nombre in elegidos if elegidos is not None else q.cuota_base > 0)
            ]

            if p.nombre in compartido and p.pesos_gasto:
                sin_cubrir = 0
                partes = repartir_entero(falta, [peso for _, peso in p.pesos_gasto])
                for (indice, _), parte in zip(p.pesos_gasto, partes):
                    if not parte:
                        continue
                    en_el_gasto = set(participantes_por_gasto[indice])
                    quienes = [q for q in disponibles if q.nombre in en_el_gasto]
                    if not quienes:
                        sin_cubrir += parte
                        continue
                    for q, monto in zip(quienes, repartir_entero(parte, [q.cupos for q in quienes])):
                        q.cuota += monto
                falta = sin_cubrir
                if not falta:
                    continue

            if not disponibles:
                raise RepartoInvalido(f"No queda nadie para cubrir lo que no paga {p.nombre}.")
            for q, monto in zip(disponibles, repartir_entero(falta, [q.cupos for q in disponibles])):
                q.cuota += monto


def calcular_transferencias(personas: list[Persona], pagos: list[dict] = ()) -> list[dict]:
    """
    Quién le paga a quién para dejar todos los balances en cero, descontando
    los pagos ya hechos (regla 6).

    `pagos`: [{"deudor", "acreedor", "monto"}] en el orden en que se hicieron.
    Devuelve las transferencias pendientes: [{"deudor", "acreedor", "monto"}].
    """
    orden = [p.nombre for p in personas]
    saldos = {p.nombre: p.balance for p in personas}
    pendientes = _transferencias_minimas(saldos, orden)
    for pago in pagos:
        saldos[pago["deudor"]] += pago["monto"]
        saldos[pago["acreedor"]] -= pago["monto"]
        calza = next((t for t in pendientes
                      if t["deudor"] == pago["deudor"] and t["acreedor"] == pago["acreedor"]), None)
        if calza and calza["monto"] >= pago["monto"]:
            calza["monto"] -= pago["monto"]
            if not calza["monto"]:
                pendientes.remove(calza)
        else:
            pendientes = _transferencias_minimas(saldos, orden)
    return pendientes


def _transferencias_minimas(saldos: dict[str, int], orden: list[str]) -> list[dict]:
    """Reglas de la 5: pocas transferencias para dejar los saldos en cero (desempate: orden del grupo)."""
    posicion = {nombre: i for i, nombre in enumerate(orden)}
    deudores = [[nombre, -saldo] for nombre, saldo in saldos.items() if saldo < 0]
    acreedores = [[nombre, saldo] for nombre, saldo in saldos.items() if saldo > 0]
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


def filas_por_deudor(personas: list[Persona], pagos: list[dict], pendientes: list[dict]) -> list[tuple[str, list[dict]]]:
    """
    Lo ya pagado y lo pendiente, agrupado por quien transfiere: [(deudor, filas)].
    Cada fila: {"deudor", "acreedor", "monto", "hecha", "pago"} ("pago" es la
    posición en `pagos`; None si está pendiente).

    El orden no cambia al marcar una transferencia: grupos y filas siguen el
    orden de las transferencias sin pagos (las de siempre) y, para lo que no
    está ahí, el orden del grupo. Con la misma persona, lo hecho va antes que
    lo pendiente. Lo replica `filasPorDeudor` en static/js/calculos.js.
    """
    orden = [p.nombre for p in personas]
    posicion = {nombre: i for i, nombre in enumerate(orden)}
    base = _transferencias_minimas({p.nombre: p.balance for p in personas}, orden)
    lugar_par = {(t["deudor"], t["acreedor"]): i for i, t in enumerate(base)}
    lugar_deudor: dict[str, int] = {}
    for t in base:
        lugar_deudor.setdefault(t["deudor"], len(lugar_deudor))

    filas = [{"deudor": p["deudor"], "acreedor": p["acreedor"], "monto": p["monto"], "hecha": True, "pago": i}
             for i, p in enumerate(pagos)]
    filas += [{**t, "hecha": False, "pago": None} for t in pendientes]

    def lugar_fila(fila):
        par = lugar_par.get((fila["deudor"], fila["acreedor"]), len(base) + posicion[fila["acreedor"]])
        return par, 0 if fila["hecha"] else 1

    grupos: dict[str, list[dict]] = {}
    for fila in sorted(filas, key=lugar_fila):  # estable: los pagos quedan en el orden en que se hicieron
        grupos.setdefault(fila["deudor"], []).append(fila)
    return sorted(grupos.items(), key=lambda grupo: lugar_deudor.get(grupo[0], len(base) + posicion[grupo[0]]))


def agrupar_por_acreedor(transferencias: list[dict]) -> dict:
    """{acreedor: [{"deudor", "monto"}]} — forma que usa el paso 4."""
    agrupado: dict[str, list] = {}
    for t in transferencias:
        agrupado.setdefault(t["acreedor"], []).append({"deudor": t["deudor"], "monto": t["monto"]})
    return agrupado
