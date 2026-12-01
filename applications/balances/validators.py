"""
Validación del payload de POST /procesar-gastos/.

Forma esperada (people y caps son opcionales, para seguir aceptando el
formato anterior):

{
  "expenses": [
    {"expense_name": "Cena", "expense_amount": 33000,   # ya incluye propina
     "payer": "Camila", "participants": ["Camila", "Pedro"]}
  ],
  "people": [{"name": "Camila", "headcount": 1}, {"name": "Pedro", "headcount": 3}],
  "caps": {"Camila": 5000},
  "covered_by": {"Camila": ["Pedro"]},
  "cover_split": {"Camila": "shared"},
  "payments": [{"from": "Pedro", "to": "Camila", "amount": 10000}]
}

- headcount: cuántas personas cubre (1 a MAX_HEADCOUNT).
- caps: monto máximo que paga esa persona (entero >= 0).
- covered_by (opcional): quiénes cubren lo que no paga cada persona con
  máximo. Si no está, lo cubren todos los demás que tienen gastos.
- cover_split (opcional): cómo se reparte lo que no paga cada persona con
  máximo: "equal" (partes iguales, lo predeterminado) o "shared" (lo de cada
  gasto lo cubren quienes lo compartieron con esa persona).
- tip (opcional, en cada gasto): cuánto de expense_amount es propina. Solo se
  usa para mostrarlo en el PDF; el cálculo usa expense_amount.
- payments (opcional): transferencias ya hechas, en el orden en que se
  hicieron. Se descuentan de lo pendiente (ver regla 6 de calculators.py).
"""

from __future__ import annotations

MAX_GASTOS = 500
MAX_PERSONAS = 200
MAX_HEADCOUNT = 50
MAX_LARGO_NOMBRE = 100
MAX_PAGOS = 1000
MAX_MONTO_PAGO = 10**12


class PayloadInvalido(ValueError):
    pass


def _es_entero(valor) -> bool:
    return isinstance(valor, int) and not isinstance(valor, bool)


def _nombre_valido(valor) -> bool:
    return isinstance(valor, str) and 0 < len(valor.strip()) <= MAX_LARGO_NOMBRE


def validar_payload(datos) -> dict:
    """
    Revisa el payload y devuelve una versión normalizada:
    {"gastos": [...], "cupos": {nombre: n}, "topes": {nombre: monto}, "orden": [nombres]}
    Lanza PayloadInvalido con un mensaje para el usuario si algo no cuadra.
    """
    if not isinstance(datos, dict):
        raise PayloadInvalido("Debes enviar una lista de gastos válida.")

    expenses = datos.get("expenses")
    if not isinstance(expenses, list) or not expenses:
        raise PayloadInvalido("Debes enviar una lista de gastos válida.")
    if len(expenses) > MAX_GASTOS:
        raise PayloadInvalido(f"Se aceptan hasta {MAX_GASTOS} gastos.")

    gastos = []
    for gasto in expenses:
        if not isinstance(gasto, dict):
            raise PayloadInvalido("Debes enviar una lista de gastos válida.")

        monto = gasto.get("expense_amount")
        if not _es_entero(monto) or monto <= 0:
            raise PayloadInvalido("Cada gasto debe tener un monto entero mayor a 0.")

        if not _nombre_valido(gasto.get("payer")):
            raise PayloadInvalido("Cada gasto debe indicar quién pagó.")

        participantes = gasto.get("participants")
        if (not isinstance(participantes, list) or not participantes
                or not all(_nombre_valido(p) for p in participantes)):
            raise PayloadInvalido("Cada gasto debe tener al menos una persona entre quienes se divide.")

        propina = gasto.get("tip", 0)
        if propina is None:
            propina = 0
        if not _es_entero(propina) or not 0 <= propina <= monto:
            raise PayloadInvalido("La propina de cada gasto debe ser un entero entre 0 y el monto del gasto.")

        nombre_gasto = gasto.get("expense_name", "")
        gastos.append({
            "expense_name": nombre_gasto if isinstance(nombre_gasto, str) else "",
            "expense_amount": monto,
            "payer": gasto["payer"],
            "participants": participantes,
            "propina": propina,
        })

    cupos = {}
    orden = []
    people = datos.get("people", [])
    if people is None:
        people = []
    if not isinstance(people, list) or len(people) > MAX_PERSONAS:
        raise PayloadInvalido("La lista de personas no es válida.")
    for p in people:
        if not isinstance(p, dict) or not _nombre_valido(p.get("name")):
            raise PayloadInvalido("La lista de personas no es válida.")
        nombre = p["name"]
        if nombre in cupos:
            raise PayloadInvalido(f"{nombre} aparece repetido en la lista de personas.")
        headcount = p.get("headcount", 1)
        if not _es_entero(headcount) or not 1 <= headcount <= MAX_HEADCOUNT:
            raise PayloadInvalido(f"La cantidad de personas que cubre {nombre} debe ser un entero entre 1 y {MAX_HEADCOUNT}.")
        cupos[nombre] = headcount
        orden.append(nombre)

    caps = datos.get("caps", {})
    if caps is None:
        caps = {}
    if not isinstance(caps, dict):
        raise PayloadInvalido("Los montos máximos no son válidos.")
    topes = {}
    for nombre, tope in caps.items():
        if not _nombre_valido(nombre) or not _es_entero(tope) or tope < 0:
            raise PayloadInvalido("Cada monto máximo debe ser un entero mayor o igual a 0.")
        topes[nombre] = tope

    covered_by = datos.get("covered_by", {})
    if covered_by is None:
        covered_by = {}
    if not isinstance(covered_by, dict):
        raise PayloadInvalido("La lista de quienes cubren los máximos no es válida.")
    cubren = {}
    for nombre, quienes in covered_by.items():
        if not _nombre_valido(nombre) or not isinstance(quienes, list) or not all(_nombre_valido(q) for q in quienes):
            raise PayloadInvalido("La lista de quienes cubren los máximos no es válida.")
        if not quienes:
            raise PayloadInvalido(f"Elige al menos una persona que cubra lo que no paga {nombre}.")
        cubren[nombre] = list(dict.fromkeys(quienes))

    cover_split = datos.get("cover_split", {})
    if cover_split is None:
        cover_split = {}
    if not isinstance(cover_split, dict) or not all(
        _nombre_valido(nombre) and forma in ("equal", "shared") for nombre, forma in cover_split.items()
    ):
        raise PayloadInvalido("La forma de repartir lo que falta no es válida.")
    compartido = {nombre for nombre, forma in cover_split.items() if forma == "shared"}

    return {"gastos": gastos, "cupos": cupos, "topes": topes, "orden": orden, "cubren": cubren,
            "compartido": compartido, "pagos": _validar_pagos(datos.get("payments"), orden, gastos)}


def _validar_pagos(payments, orden: list[str], gastos: list[dict]) -> list[dict]:
    """payments: [{"from", "to", "amount"}] -> [{"deudor", "acreedor", "monto"}], en el mismo orden."""
    if payments is None:
        return []
    if not isinstance(payments, list) or len(payments) > MAX_PAGOS:
        raise PayloadInvalido("La lista de transferencias hechas no es válida.")
    grupo = set(orden)
    for gasto in gastos:
        grupo.add(gasto["payer"])
        grupo.update(gasto["participants"])

    pagos = []
    for pago in payments:
        if not isinstance(pago, dict):
            raise PayloadInvalido("La lista de transferencias hechas no es válida.")
        de, a, monto = pago.get("from"), pago.get("to"), pago.get("amount")
        if not _nombre_valido(de) or not _nombre_valido(a) or de == a:
            raise PayloadInvalido("Cada transferencia hecha debe indicar quién la hizo y a quién.")
        if de not in grupo or a not in grupo:
            raise PayloadInvalido("Hay una transferencia hecha de alguien que no está en el grupo.")
        if not _es_entero(monto) or not 0 < monto <= MAX_MONTO_PAGO:
            raise PayloadInvalido("Cada transferencia hecha debe tener un monto entero mayor a 0.")
        pagos.append({"deudor": de, "acreedor": a, "monto": monto})
    return pagos
